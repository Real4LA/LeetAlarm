// LeetCode GraphQL Endpoint
const LEETCODE_API_ENDPOINT = 'https://leetcode.com/graphql';

// Queries
const QUERY_DAILY_CHALLENGE = `
  query questionOfToday {
    activeDailyCodingChallengeQuestion {
      link
      question {
        title
      }
    }
  }
`;

const QUERY_RECENT_SUBMISSIONS = `
  query recentAcSubmissionList($username: String!, $limit: Int) {
    recentAcSubmissionList(username: $username, limit: $limit) {
      timestamp
    }
  }
`;

const QUERY_USER_STATS = `
  query getUserStats($username: String!) {
    matchedUser(username: $username) {
      submitStats: submitStatsGlobal {
        acSubmissionNum {
          difficulty
          count
        }
      }
      userCalendar {
        streak
        totalActiveDays
      }
    }
  }
`;

// Alarm Name
const ALARM_NAME = 'leetCodeCheck';

// Snooze/Reset State Locks
let isSnoozing = false;
let isSystemClosing = false; // Lock to prevent window close logic during reset

// Initialize Alarm on Install
chrome.runtime.onInstalled.addListener(() => {
    // Clear any existing/lingering alarms
    chrome.alarms.clearAll(() => {
        // Create an alarm that fires every 2 minutes (Polling Mode)
        chrome.alarms.create(ALARM_NAME, {
            periodInMinutes: 2
        });
        checkLeetCodeStatus('install');
    });
});

chrome.runtime.onStartup.addListener(() => {
    checkLeetCodeStatus('startup');
});

// Listen for storage changes
chrome.storage.onChanged.addListener((changes, namespace) => {
    if (namespace === 'sync' && changes.leetcodeUsername) {
        console.log('Username changed, checking status...');
        checkLeetCodeStatus('settings', true);
    }
});

// Listen for messages
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.action === 'refresh') {
        const resetCallback = async () => {
            // If a check is already running (e.g. from polling), wait for it to finish
            // so we don't have race conditions with storage writes.
            if (currentCheckPromise) {
                await currentCheckPromise;
            }

            // If reset is true -> force is false -> Nag Logic runs.
            // If reset is false -> force is true -> Nag Logic skipped.
            checkLeetCodeStatus('manual-refresh', !request.reset).then(() => {
                sendResponse({ status: 'done' });
            });
        };

        if (request.reset) {
            console.log('Reset flag received. Clearing timers and closing old windows...');

            // Close existing window if any
            chrome.storage.local.get(['reminderWindowId'], (data) => {
                if (data.reminderWindowId) {
                    isSystemClosing = true; // Lock to prevent onRemoved logic
                    chrome.windows.remove(data.reminderWindowId, () => {
                        if (chrome.runtime.lastError) { /* ignore */ }
                        // Release lock after short delay ensuring onRemoved has fired/skipped
                        setTimeout(() => { isSystemClosing = false; }, 1000);
                    });
                }
                // Clear storage and proceed
                chrome.storage.local.remove(['nextPopupTime', 'reminderWindowId'], resetCallback);
            });
        } else {
            resetCallback();
        }
        return true;
    }

    if (request.action === 'snooze') {
        isSnoozing = true;
        console.log('Snooze requested. Locking window actions.');

        // Strict Snooze: 30 minutes
        const nextPopupTime = Date.now() + (30 * 60 * 1000);
        chrome.storage.local.set({ nextPopupTime }, () => {
            console.log('Snoozed. Next popup allowed after:', new Date(nextPopupTime).toLocaleTimeString());
            // Release lock after a delay just in case of weird race conditions
            setTimeout(() => { isSnoozing = false; }, 5000);
        });
    }
});

// Listen for Alarm
chrome.alarms.onAlarm.addListener((alarm) => {
    if (alarm.name === ALARM_NAME) {
        checkLeetCodeStatus('alarm');
    }
});

// Global Lock / Promise Coalescing
let currentCheckPromise = null;

async function checkLeetCodeStatus(source = 'unknown', force = false) {
    // If a check is already running, return the existing promise.
    // This allows multiple triggers (e.g. Save + Alarm) to wait for the same result.
    if (currentCheckPromise) {
        console.log(`Check triggered from ${source}, but joining existing check in progress.`);
        return currentCheckPromise;
    }

    currentCheckPromise = (async () => {
        console.log(`Starting check from ${source}...`);

        try {
            const { leetcodeUsername } = await chrome.storage.sync.get('leetcodeUsername');
            if (!leetcodeUsername) {
                console.log('No username configured.');
                return;
            }

            // 1. Always Fetch User Data & Daily Challenge (to keep stats fresh)
            const [dailyData, submissionData, statsData] = await Promise.all([
                fetchGraphQL(QUERY_DAILY_CHALLENGE),
                fetchGraphQL(QUERY_RECENT_SUBMISSIONS, { username: leetcodeUsername, limit: 1 }),
                fetchGraphQL(QUERY_USER_STATS, { username: leetcodeUsername })
            ]);

            if (!dailyData?.data) { console.error('Failed daily data'); return; }

            // Update Storage (Daily Problem & Stats)
            const dailyQuestion = dailyData.data.activeDailyCodingChallengeQuestion;
            await chrome.storage.local.set({
                dailyProblem: { title: dailyQuestion.question.title, link: dailyQuestion.link }
            });

            if (statsData?.data?.matchedUser) {
                await chrome.storage.local.set({
                    userStats: statsData.data.matchedUser.submitStats.acSubmissionNum,
                    userStreak: statsData.data.matchedUser.userCalendar
                });
            }

            // 2. LOGIC CHECK: Solved Today?
            const submissions = submissionData?.data?.recentAcSubmissionList;
            let solvedToday = false;

            if (submissions && submissions.length > 0) {
                const lastTimestamp = parseInt(submissions[0].timestamp, 10);
                await chrome.storage.local.set({ lastSolvedTimestamp: lastTimestamp });

                // Calculate "Start of Today" (Local Time)
                const now = new Date();
                now.setHours(0, 0, 0, 0);
                const startOfTodayUnix = Math.floor(now.getTime() / 1000);

                if (lastTimestamp >= startOfTodayUnix) {
                    solvedToday = true;
                    console.log('User has solved a problem TODAY. Silence.');
                }
            }

            // 3. Nag Logic
            // Only popup if: NOT Solved Today AND NOT Forced (manual refresh doesn't pop)
            if (!solvedToday && !force) {
                // Check "Nag Timer" (nextPopupTime)
                const { nextPopupTime } = await chrome.storage.local.get('nextPopupTime');
                const nowMs = Date.now();

                if (nextPopupTime && nowMs < nextPopupTime) {
                    console.log(`Nag Timer active until ${new Date(nextPopupTime).toLocaleTimeString()}. Skipping popup.`);
                } else {
                    // Timer expired or doesn't exist -> POPUP!
                    console.log('User has NOT solved today. Nag Timer expired. Opening popup.');
                    sendNotification();
                }
            }

        } catch (error) {
            console.error('Error checking LeetCode status:', error);
        } finally {
            currentCheckPromise = null;
        }
    })();

    return currentCheckPromise;
}

// GraphQL Fetch Helper
async function fetchGraphQL(query, variables = {}) {
    const response = await fetch(LEETCODE_API_ENDPOINT, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
        },
        body: JSON.stringify({
            query: query,
            variables: variables
        })
    });

    if (!response.ok) {
        throw new Error(`GraphQL Network Error: ${response.statusText}`);
    }

    return await response.json();
}

// Concurrency Lock for Window Creation
let isCreatingWindow = false;

// Send Windowed Reminder
function sendNotification() {
    chrome.storage.local.get(['reminderWindowId'], (data) => {
        if (data.reminderWindowId) {
            chrome.windows.get(data.reminderWindowId, (win) => {
                if (chrome.runtime.lastError || !win) {
                    createReminderWindow();
                } else {
                    chrome.windows.update(data.reminderWindowId, { focused: true });
                }
            });
        } else {
            createReminderWindow();
        }
    });
}

function createReminderWindow() {
    if (isCreatingWindow) return;
    isCreatingWindow = true;

    // Default Dimensions (Squared)
    const width = 600;
    const height = 600;

    // Get the last focused window to center the popup over it
    chrome.windows.getLastFocused({ populate: false }, (focusedWindow) => {
        let left = 100;
        let top = 100;

        // Calculate center if focused window exists and is not minimized
        if (focusedWindow && focusedWindow.state !== 'minimized' && focusedWindow.left !== undefined) {
            left = Math.round(focusedWindow.left + (focusedWindow.width - width) / 2);
            top = Math.round(focusedWindow.top + (focusedWindow.height - height) / 2);
        }

        chrome.windows.create({
            url: 'reminder.html',
            type: 'popup',
            width: width,
            height: height,
            left: left,
            top: top,
            focused: true
        }, (window) => {
            isCreatingWindow = false;
            if (window) {
                chrome.storage.local.set({ reminderWindowId: window.id });
            }
        });
    });
}

// Window Close Listener -> Set Nag Timer (10 mins)
chrome.windows.onRemoved.addListener((windowId) => {
    // If we are snoozing or resetting, ignore this close event
    if (isSnoozing || isSystemClosing) {
        console.log('Window closed systemically (Snooze/Reset). Ignoring Nag Timer.');
        return;
    }

    chrome.storage.local.get(['reminderWindowId'], (data) => {
        // Loose comparison (==) just in case of type mismatch
        if (data.reminderWindowId == windowId) {
            chrome.storage.local.remove('reminderWindowId');

            // Set "Next Popup Time" to 10 minutes from now (Nag Mode)
            const nextPopupTime = Date.now() + (10 * 60 * 1000);
            chrome.storage.local.set({ nextPopupTime });

            console.log('Popup closed manually. Nag Timer set for 10 minutes.');
        }
    });
});

document.addEventListener('DOMContentLoaded', () => {
    // Elements
    const mainView = document.getElementById('main-view');
    const settingsView = document.getElementById('settings-view');
    const settingsBtn = document.getElementById('settings-btn');
    const themeToggleBtn = document.getElementById('theme-toggle');
    const cancelBtn = document.getElementById('cancel-btn');
    const saveBtn = document.getElementById('save-btn');
    const setupBtn = document.getElementById('setup-btn');
    const usernameInput = document.getElementById('username');
    const statusContainer = document.getElementById('status-container');
    const emptyState = document.getElementById('empty-state');
    const challengeBox = document.getElementById('daily-challenge');
    const backdrop = document.getElementById('backdrop');

    // View switching
    function showSettings() {
        settingsView.classList.add('active');
        backdrop.classList.add('active');

        // Hide settings button to avoid clutter
        settingsBtn.style.opacity = '0';
        settingsBtn.style.pointerEvents = 'none';
        themeToggleBtn.style.opacity = '0';
        themeToggleBtn.style.pointerEvents = 'none';

        // Pre-fill username
        chrome.storage.sync.get(['leetcodeUsername'], (items) => {
            if (items.leetcodeUsername) {
                usernameInput.value = items.leetcodeUsername;
            }
        });
    }

    function showMain() {
        settingsView.classList.remove('active');
        backdrop.classList.remove('active');

        // Restore buttons
        settingsBtn.style.opacity = '1';
        settingsBtn.style.pointerEvents = 'auto';
        themeToggleBtn.style.opacity = '1';
        themeToggleBtn.style.pointerEvents = 'auto';

        init(); // Refresh data
    }

    // Theme Logic
    function toggleTheme() {
        const isDark = document.body.classList.toggle('dark-theme');
        const theme = isDark ? 'dark' : 'light';
        localStorage.setItem('leetcodeTheme', theme);
    }

    function initTheme() {
        const savedTheme = localStorage.getItem('leetcodeTheme');

        if (savedTheme === 'dark') {
            document.body.classList.add('dark-theme');
        } else if (savedTheme === 'light') {
            document.body.classList.remove('dark-theme');
        } else {
            // Check storage backup (migration) or system
            chrome.storage.sync.get(['leetcodeTheme'], (items) => {
                if (items.leetcodeTheme === 'dark') {
                    document.body.classList.add('dark-theme');
                    localStorage.setItem('leetcodeTheme', 'dark'); // Migrate
                } else if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) {
                    document.body.classList.add('dark-theme');
                }
            });
        }
    }

    // Save Logic
    saveBtn.addEventListener('click', () => {
        const username = usernameInput.value.trim();
        const statusDiv = document.getElementById('save-status');

        if (!username) {
            statusDiv.textContent = 'Please enter a username.';
            statusDiv.style.color = '#e74c3c';
            return;
        }

        saveBtn.disabled = true;
        saveBtn.textContent = 'Saving...';

        // Detect if username changed
        let usernameChanged = false;
        chrome.storage.sync.get(['leetcodeUsername'], (items) => {
            if (items.leetcodeUsername !== username) {
                usernameChanged = true;
            }

            chrome.storage.sync.set({ leetcodeUsername: username }, () => {
                statusDiv.textContent = 'Saved! Updating...';
                statusDiv.style.color = '#2ecc71';

                // Trigger immediate refresh to ensure data is ready when we switch back
                // If username changed, tell background to RESET timers and ALLOW popup
                chrome.runtime.sendMessage({ action: 'refresh', reset: usernameChanged }, () => {
                    saveBtn.disabled = false;
                    saveBtn.textContent = 'Save Changes';
                    statusDiv.textContent = '';

                    // Explicitly load the new data BEFORE switching views
                    loadDataFromStorage();
                    showMain();
                });
            });
        });
    });

    // Main Init
    function init() {
        chrome.storage.sync.get(['leetcodeUsername'], (items) => {
            if (!items.leetcodeUsername) {
                // Show empty state
                statusContainer.style.display = 'none';
                challengeBox.style.display = 'none';
                emptyState.style.display = 'block';
            } else {
                // Show data state
                emptyState.style.display = 'none';
                statusContainer.style.display = 'block';
                // Fetch data if needed, but primarily load what we have
                loadDataFromStorage();
                // Optional: Background refresh if stale (already handled by save for new users)
                // We can be smarter here, but for now let's just ensure we load.
                chrome.runtime.sendMessage({ action: 'refresh' }, () => {
                    loadDataFromStorage();
                });
            }
        });
    }

    // Event Listeners
    settingsBtn.addEventListener('click', showSettings);
    themeToggleBtn.addEventListener('click', toggleTheme);
    setupBtn.addEventListener('click', showSettings);
    cancelBtn.addEventListener('click', showMain);

    // Initialize
    initTheme();
    init();

    // Start Countdown Timer
    setInterval(updateCountdown, 1000);
    updateCountdown();
});

// ... updateCountdown ...
async function updateCountdown() {
    const container = document.getElementById('countdown-container');
    const labelEl = document.getElementById('countdown-label');
    const valueEl = document.getElementById('countdown-value');

    // 1. Check Nag/Snooze Timer
    const { nextPopupTime } = await chrome.storage.local.get('nextPopupTime');
    const now = Date.now();

    if (nextPopupTime && nextPopupTime > now) {
        container.style.display = 'block';
        labelEl.textContent = 'Next check in:';
        valueEl.textContent = formatTimeRemaining(nextPopupTime - now);
        labelEl.style.color = '#e59114'; // Orange for snooze/close delay
        return;
    }

    // 2. Normal Polling Mode -> Hide Counter
    container.style.display = 'none';
}

function formatTimeRemaining(ms) {
    if (ms < 0) return '00:00';
    const totalSeconds = Math.floor(ms / 1000);
    const m = Math.floor(totalSeconds / 60);
    const s = totalSeconds % 60;
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
}

// New Helper: Just load from storage
function loadDataFromStorage() {
    chrome.storage.local.get(['lastSolvedTimestamp', 'dailyProblem', 'userStats', 'userStreak'], (data) => {
        if (data.lastSolvedTimestamp || data.dailyProblem || data.userStats || data.userStreak) {
            updateUI(data.lastSolvedTimestamp, data.dailyProblem, data.userStats, data.userStreak);
        }
    });
}

// Deprecated old fetchData, replaced by loadDataFromStorage + explicit refresh calls
async function fetchData() {
    // Kept for compatibility if called elsewhere, but we moved logic to init()
    loadDataFromStorage();
    chrome.runtime.sendMessage({ action: 'refresh' }, () => {
        loadDataFromStorage();
    });
}

function updateUI(lastSolvedTimestamp, dailyProblem, userStats, userStreak) {
    const lastSolvedElement = document.getElementById('last-solved');
    const statsContainer = document.getElementById('stats-container');
    const streakContainer = document.getElementById('streak-container');

    // ... (Stats Logic)
    if (userStats && Array.isArray(userStats)) {
        statsContainer.style.display = 'block';
        const easy = userStats.find(s => s.difficulty === 'Easy')?.count || 0;
        const medium = userStats.find(s => s.difficulty === 'Medium')?.count || 0;
        const hard = userStats.find(s => s.difficulty === 'Hard')?.count || 0;

        document.getElementById('count-easy').textContent = easy;
        document.getElementById('count-medium').textContent = medium;
        document.getElementById('count-hard').textContent = hard;
    }

    // ... (Streak Logic)
    if (userStreak) {
        streakContainer.style.display = 'block';
        document.getElementById('streak-current-val').textContent = userStreak.streak || 0;
        document.getElementById('streak-total-val').textContent = userStreak.totalActiveDays || 0;
    }

    if (lastSolvedTimestamp) {
        const now = Date.now() / 1000;
        const diffInfo = getTimeDifference(now, lastSolvedTimestamp);
        const solvedTodayIcon = document.getElementById('solved-today-icon');

        lastSolvedElement.textContent = `${diffInfo}`;

        // Check if solved TODAY (Local Midnight)
        const dateNow = new Date();
        dateNow.setHours(0, 0, 0, 0);
        const startOfTodayUnix = Math.floor(dateNow.getTime() / 1000);

        if (lastSolvedTimestamp >= startOfTodayUnix) {
            // Solved Today
            lastSolvedElement.style.color = '#2ecc71'; // Green
            solvedTodayIcon.innerHTML = `<svg viewBox="0 0 24 24" width="24" height="24" stroke="#2ecc71" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>`;
        } else {
            // Not Solved Today
            lastSolvedElement.style.color = '#e74c3c'; // Red
            if (now - lastSolvedTimestamp > 24 * 60 * 60) {
                // > 24h
            }
            solvedTodayIcon.innerHTML = `<svg viewBox="0 0 24 24" width="24" height="24" stroke="#e74c3c" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>`;
        }
    } else {
        lastSolvedElement.textContent = 'No data';
        document.getElementById('solved-today-icon').innerHTML = `<svg viewBox="0 0 24 24" width="24" height="24" stroke="#95a5a6" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"></circle><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"></path><line x1="12" y1="17" x2="12.01" y2="17"></line></svg>`;
    }

    if (dailyProblem) {
        const challengeBox = document.getElementById('daily-challenge');
        const link = document.getElementById('challenge-link');

        challengeBox.style.display = 'block';
        link.textContent = dailyProblem.title;
        link.href = `https://leetcode.com${dailyProblem.link}`;
    }
}

function getTimeDifference(current, previous) {
    const msPerMinute = 60;
    const msPerHour = msPerMinute * 60;
    const msPerDay = msPerHour * 24;

    const elapsed = current - previous;

    if (elapsed < msPerMinute) {
        return 'Just now';
    } else if (elapsed < msPerHour) {
        const mins = Math.round(elapsed / msPerMinute);
        return `${mins} minute${mins > 1 ? 's' : ''} ago`;
    } else if (elapsed < msPerDay) {
        const hours = Math.round(elapsed / msPerHour);
        return `${hours} hour${hours > 1 ? 's' : ''} ago`;
    } else {
        const days = Math.round(elapsed / msPerDay);
        return `${days} day${days > 1 ? 's' : ''} ago`;
    }
}

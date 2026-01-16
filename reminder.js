document.addEventListener('DOMContentLoaded', () => {
    const titleEl = document.getElementById('problem-title');
    const solveBtn = document.getElementById('solve-btn');
    const snoozeBtn = document.getElementById('snooze-btn');

    let problemLink = 'https://leetcode.com/problemset/all/';

    // Initialize Theme
    const savedTheme = localStorage.getItem('leetcodeTheme');
    if (savedTheme === 'dark') {
        document.body.classList.add('dark-theme');
    } else if (savedTheme === 'light') {
        document.body.classList.remove('dark-theme');
    } else {
        // Auto/System
        if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) {
            document.body.classList.add('dark-theme');
        }
    }

    // Listen for real-time theme changes (via LocalStorage event)
    window.addEventListener('storage', (e) => {
        if (e.key === 'leetcodeTheme') {
            const newTheme = e.newValue;
            if (newTheme === 'dark') {
                document.body.classList.add('dark-theme');
            } else if (newTheme === 'light') {
                document.body.classList.remove('dark-theme');
            }
        }
    });

    // Load Data
    chrome.storage.local.get(['dailyProblem'], (data) => {
        if (data.dailyProblem) {
            titleEl.textContent = data.dailyProblem.title;
            problemLink = `https://leetcode.com${data.dailyProblem.link}`;

            // Set link href
            const linkEl = document.getElementById('problem-link');
            if (linkEl) {
                linkEl.href = problemLink;
            }
        } else {
            titleEl.textContent = "Check LeetCode";
        }
    });

    // Elements
    const actionsDefault = document.getElementById('actions-default');
    const actionsSnooze = document.getElementById('actions-snooze');
    const snoozeInput = document.getElementById('snooze-input');
    const confirmSnoozeBtn = document.getElementById('confirm-snooze-btn');
    const cancelSnoozeBtn = document.getElementById('cancel-snooze-btn');

    const REQUIRED_TEXT = "I promise I will solve my daily problem";

    // Actions
    solveBtn.addEventListener('click', () => {
        chrome.tabs.create({ url: problemLink });
        window.close();
    });

    snoozeBtn.addEventListener('click', () => {
        actionsDefault.style.display = 'none';
        actionsSnooze.style.display = 'block';
        snoozeInput.focus();
    });

    cancelSnoozeBtn.addEventListener('click', () => {
        actionsSnooze.style.display = 'none';
        actionsDefault.style.display = 'block';
        snoozeInput.value = '';
        confirmSnoozeBtn.disabled = true;
    });

    snoozeInput.addEventListener('input', () => {
        if (snoozeInput.value === REQUIRED_TEXT) {
            confirmSnoozeBtn.disabled = false;
        } else {
            confirmSnoozeBtn.disabled = true;
        }
    });

    confirmSnoozeBtn.addEventListener('click', () => {
        // Send snooze message to background
        chrome.runtime.sendMessage({ action: 'snooze' });
        window.close();
    });
});

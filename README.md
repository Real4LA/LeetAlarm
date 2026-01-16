# LeetAlarm 🚨

**LeetAlarm** is a Chrome Extension designed to keep you accountable for your daily LeetCode practice. It actively monitors your LeetCode activity and provides persistent reminders ("nags") until you solve a problem for the day.

## Features

- **🔄 Automated Monitoring**: runs quietly in the background, polling LeetCode's API every 2 minutes to check your submission status.
- **📢 Smart Reminders (Nag Mode)**:
  - If you haven't solved a problem today, LeetAlarm opens a reminder window.
  - **Persistent**: Closing the reminder without solving starts a 10-minute timer, after which the reminder reappears.
  - **Snooze**: Need more time? Snooze the reminder for 30 minutes.
- **📊 Personal Dashboard**:
  - **Daily Status**: visual indicator (Green Check/Red X) showing if you've completed a problem today.
  - **Stats Tracking**: view your total solved problems by difficulty (Easy/Medium/Hard).
  - **Streak Counter**: track your current login streak and total active days.
  - **Direct Links**: one-click access to the Daily Coding Challenge.
- **🎨 Theming**: support for both Light and Dark modes.

## Installation

1. Clone or download this repository.
2. Open Chrome and navigate to `chrome://extensions/`.
3. Enable **Developer mode** in the top-right corner.
4. Click **Load unpacked**.
5. Select the folder containing the extension files.

## Configuration

1. Click the LeetAlarm icon in your browser toolbar.
2. Click the **Settings** (gear) icon.
3. Enter your **LeetCode Username**.
4. Save to start tracking!

## Privacy

LeetAlarm communicates directly with `leetcode.com` to fetch your public profile statistics. No personal data is collected or sent to any third-party servers.

## License

MIT

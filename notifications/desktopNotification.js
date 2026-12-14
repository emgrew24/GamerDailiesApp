// Shows reminder notifications using the operating system's own notification system
// (Windows, macOS and Linux each show these in their usual style, and they respect
// Do Not Disturb / Focus modes, so they won't interrupt someone who's busy)
//
// Electron's Notification class is passed in so this can be tested without Electron

const MAX_TRACKED = 50;

function createNotifier({ Notification, icon, onClick = () => {}, log = console }) {
    // Hold on to each notification while it's showing. If nothing references it, it can be
    // cleaned up by JavaScript before the user clicks it, and the click would never be heard
    const showing = new Set();

    // Show a notification: { title, body }
    // Returns true if it was handed to the system
    function show({ title, body = '' }) {
        if (!Notification.isSupported()) {
            log.error('[Notifications] - Desktop notifications are not supported on this system (on Linux this usually means libnotify is missing)');
            return false;
        }

        const notification = new Notification({
            title: title || 'Reminder',
            body,
            icon,
        });

        const forget = () => showing.delete(notification);

        notification.on('click', () => {   // Clicking it brings the app forward
            forget();
            onClick();
        });
        notification.on('show', () => log.log?.(`[Notifications] - Handed "${title}" to the system`));
        notification.on('close', forget);
        notification.on('failed', (event, error) => {
            forget();
            log.error('[Notifications] - Could not show notification: ', error);
        });

        // Don't let this grow forever if a system never reports notifications closing
        if (showing.size >= MAX_TRACKED) showing.delete(showing.values().next().value);
        showing.add(notification);

        notification.show();
        return true;
    }

    return { show };
}

module.exports = { createNotifier };
// Decides WHEN to show a reminder notification and makes sure each one only shows once.
// Runs in Electron's main process (so it keeps working while the window is hidden).
//
// How it works:
//   1. Loads the logged-in user's active reminders from the database
//   2. Works out when each one should next notify (see nextNotification in reminderSchedule.js)
//   3. Checks the clock every few seconds and shows anything that's due
//   4. Re-loads from the database every few minutes, when a reminder is changed,
//      and when the computer wakes up from sleep
//
// It checks a clock instead of using one long timer on purpose: long timers drift or get
// paused when a laptop sleeps, but a short check always catches up as soon as it wakes.

const { nextNotification } = require('../public/shared/reminderSchedule');

const CHECK_MAX_MS = 30 * 1000;        // never wait longer than this between clock checks
const CHECK_MIN_MS = 250;              // ...or check more often than this
const REFRESH_MS = 5 * 60 * 1000;      // re-load reminders from the database this often
const CHANGE_DELAY_MS = 500;           // wait a moment after a change in case several come at once

// If loading fails (e.g. the database is waking up), try again after these waits, then keep
// using the last one. Much sooner than waiting for the next 5 minute reload
const RETRY_DELAYS_MS = [5000, 10000, 20000, 40000, 60000];


// Dependencies are passed in so this can be tested without Electron or a database:
//   fetchReminders(userId) - returns the user's active reminders
//   show({ id, title, description }) - displays one notification
//   loadState() / saveState(state) - remembers what was already shown (survives app restarts)
//   now()                  - the current time
function createScheduler({
    fetchReminders,
    show,
    loadState = () => ({}),
    saveState = () => {},
    now = () => new Date(),
    timers = { setTimeout, clearTimeout },
    log = console,
}) {
    let userId = null;
    let entries = [];            // [{ reminder, next }] next = { at, expiresAt } or null
    let lastShown = {};          // "userId:reminderId" -> time (ms) of the last notification shown
    let checkTimer = null;
    let refreshTimer = null;
    let changeTimer = null;
    let retryTimer = null;
    let failedLoads = 0;         // how many loads in a row have failed
    let generation = 0;          // changes on stop/new user so late database results are ignored

    const keyFor = (reminder) => `${userId}:${reminder.id}`;

    // Print what's going on (shows in the terminal you started the app from)
    const info = (...args) => { if (typeof log.log === 'function') log.log('[Notifications] -', ...args); };

    // When should this reminder notify next, given when it last did?
    function plan(reminder) {
        const last = lastShown[keyFor(reminder)];
        return nextNotification(reminder, { after: last ? new Date(last) : null, now: now() });
    }


    // -- Showing ------------------------------------------------------------
    function showNotification(reminder) {
        info(`Showing "${reminder.title}"`);
        try {
            show({
                id: reminder.id,
                title: reminder.title,
                description: reminder.description || '',
            });
        } catch (err) {
            log.error('[Notifications] - Could not show notification: ', err.message);
        }
    }

    // Show everything that's due, then set up the next check
    function check() {
        clearTimer('check');
        if (userId === null) return;

        const current = now();
        let shownSomething = false;

        for (const entry of entries) {
            if (entry.next && entry.next.at <= current) {
                // Only show it if it isn't too old (the computer may have been asleep for hours)
                if (entry.next.expiresAt > current) {
                    showNotification(entry.reminder);

                    // Remember it, so it won't show again (even after the app restarts)
                    lastShown[keyFor(entry.reminder)] = entry.next.at.getTime();
                    shownSomething = true;
                }

                // Either way, move on to the next time it happens (if there is one)
                entry.next = plan(entry.reminder);
            }
        }

        if (shownSomething) persist();

        // Check again when the next one is due (but at least every 30 seconds)
        const upcoming = entries.filter(e => e.next).map(e => e.next.at.getTime());
        const wait = upcoming.length ? Math.min(...upcoming) - now().getTime() : CHECK_MAX_MS;
        checkTimer = timers.setTimeout(check, Math.min(CHECK_MAX_MS, Math.max(CHECK_MIN_MS, wait)));
    }

    function persist() {
        try {
            saveState(lastShown);
        } catch (err) {
            log.error('[Notifications] - Could not save state: ', err.message);
        }
    }


    // -- Loading ------------------------------------------------------------
    // Load the user's reminders from the database and rebuild the schedule
    async function refresh() {
        if (userId === null) return;

        const thisGeneration = generation;
        const thisUser = userId;
        let reminders;

        try {
            reminders = await fetchReminders(thisUser);
        } catch (err) {
            // Database asleep or offline - keep what we have and try again shortly
            if (thisGeneration === generation) {
                failedLoads++;
                const wait = RETRY_DELAYS_MS[Math.min(failedLoads, RETRY_DELAYS_MS.length) - 1];
                log.error(`[Notifications] - Could not load reminders (${err.message}). Trying again in ${wait / 1000}s`);

                clearTimer('retry');
                retryTimer = timers.setTimeout(() => { retryTimer = null; refresh(); }, wait);
            }
            return;
        }

        failedLoads = 0;
        clearTimer('retry');

        // The user logged out (or someone else logged in) while we were loading
        if (thisGeneration !== generation) return;

        entries = reminders.map(reminder => ({ reminder, next: plan(reminder) }));

        // Say what was found, so it's easy to see why a reminder will (or won't) notify
        info(`Loaded ${reminders.length} active reminder(s) for user ${thisUser}`);
        for (const { reminder, next } of entries.slice(0, 20)) {
            info(next
                ? `  "${reminder.title}" will notify at ${next.at.toLocaleString()}`
                : `  "${reminder.title}" has nothing left to notify (already shown, finished, or too long ago)`);
        }

        // Forget reminders that no longer exist
        const ids = new Set(reminders.map(r => `${thisUser}:${r.id}`));
        let pruned = false;
        for (const key of Object.keys(lastShown)) {
            if (key.startsWith(`${thisUser}:`) && !ids.has(key)) {
                delete lastShown[key];
                pruned = true;
            }
        }
        if (pruned) persist();

        check();
    }

    function scheduleRefresh() {
        clearTimer('refresh');
        refreshTimer = timers.setTimeout(() => {
            refresh();
            scheduleRefresh();
        }, REFRESH_MS);
    }

    function clearTimer(which) {
        if (which === 'check' && checkTimer) { timers.clearTimeout(checkTimer); checkTimer = null; }
        if (which === 'refresh' && refreshTimer) { timers.clearTimeout(refreshTimer); refreshTimer = null; }
        if (which === 'change' && changeTimer) { timers.clearTimeout(changeTimer); changeTimer = null; }
        if (which === 'retry' && retryTimer) { timers.clearTimeout(retryTimer); retryTimer = null; }
    }


    // -- Controls -----------------------------------------------------------
    // Begin watching a user's reminders (does nothing if already watching them)
    function start(id) {
        if (id === userId) return;

        stop();
        userId = id;
        failedLoads = 0;
        lastShown = { ...(loadState() || {}) };
        info(`Started for user ${id}`);
        refresh();
        scheduleRefresh();
    }

    // Stop completely (used when the user logs out)
    function stop() {
        generation++;
        userId = null;
        entries = [];
        clearTimer('check');
        clearTimer('refresh');
        clearTimer('change');
        clearTimer('retry');
        info('Stopped');
    }

    // A user's reminders were changed - reload soon
    function notifyChanged(changedUserId) {
        if (userId === null || changedUserId !== userId) return;

        clearTimer('change');
        changeTimer = timers.setTimeout(() => {
            changeTimer = null;
            refresh();
        }, CHANGE_DELAY_MS);
    }

    const isRunning = () => userId !== null;

    return { start, stop, refresh, notifyChanged, isRunning, check };
}

module.exports = { createScheduler, CHECK_MAX_MS, REFRESH_MS };
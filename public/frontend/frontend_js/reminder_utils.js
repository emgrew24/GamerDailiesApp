// Reminder code that's shared by reminder.js, all_reminders.js and dashboard.js
// (apiFetch comes from common.js and ReminderSchedule from shared/reminderSchedule.js,
// so load both of those before this file)

const ReminderUtils = (() => {

    // -- Requests -----------------------------------------------------------
    // Send a request to the reminders API
    // Returns the response when it worked. Otherwise it throws an error with a message that's
    // ready to show the user. If the login has expired, the user is logged out and the error has
    // unauthorized = true (so the page knows not to show anything)
    async function request(path, options = {}) {
        let res;
        try {
            res = await apiFetch(path, options);
        } catch {
            throw new Error("Couldn't reach the server. Please try again.");
        }

        if (res.status === 401) {
            logout();
            const err = new Error("Not authorized");
            err.unauthorized = true;
            throw err;
        }

        if (!res.ok) {
            const data = await res.json().catch(() => ({}));
            const err = new Error(data.message || `Request failed (${res.status})`);
            err.status = res.status;
            throw err;
        }

        return res;
    }


    // The date and repeat logic lives in shared/reminderSchedule.js (it's also used by the
    // desktop notifications), so it's just passed along from here
    return { request, ...ReminderSchedule };
})();
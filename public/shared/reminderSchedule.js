// Reminder date/time logic that's shared between the pages (browser) and the
// notification scheduler (Electron main process), so both always agree on
// what "Every Wednesday" means and when a reminder happens next.
//
// Works in both places:
//   Browser:  <script src="../shared/reminderSchedule.js"> gives you ReminderSchedule
//   Node:     const ReminderSchedule = require('.../reminderSchedule')

(function (root, factory) {
    if (typeof module === 'object' && module.exports) {
        module.exports = factory();
    } else {
        root.ReminderSchedule = factory();
    }
})(typeof self !== 'undefined' ? self : this, function () {

    // -- Notification Settings --------------------------------------------------
    // All-day reminders have no time of their own, so they notify at this hour (24h clock)
    const ALL_DAY_NOTIFY_HOUR = 9;

    // If the app was closed/asleep at the time, a timed reminder is still shown if it's
    // no more than this many minutes late (after that it's too old to be useful)
    const CATCH_UP_MINUTES = 30;


    // -- Date Helpers -------------------------------------------------------------
    // Dates are handled as local "YYYY-MM-DD" strings (same as reminder.js)
    const pad = n => String(n).padStart(2, "0");
    const toISO = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    const parseISO = s => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };

    const addDays = (date, n) => new Date(date.getFullYear(), date.getMonth(), date.getDate() + n);

    // Add months, staying on the same day of the month where possible
    // (Jan 31 + 1 month = Feb 28/29, since February has no 31st)
    function addMonths(date, n) {
        const first = new Date(date.getFullYear(), date.getMonth() + n, 1);
        const lastDay = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
        return new Date(first.getFullYear(), first.getMonth(), Math.min(date.getDate(), lastDay));
    }

    // Whole days from date a to date b (rounded so daylight saving doesn't throw it off)
    function daysBetween(a, b) {
        const start = new Date(a.getFullYear(), a.getMonth(), a.getDate());
        const end = new Date(b.getFullYear(), b.getMonth(), b.getDate());
        return Math.round((end - start) / 86400000);
    }

    // A date at a time given as "HH:MM"
    function atTime(date, time) {
        const [hours, minutes] = time.split(":").map(Number);
        return new Date(date.getFullYear(), date.getMonth(), date.getDate(), hours, minutes);
    }

    const endOfDay = date => new Date(date.getFullYear(), date.getMonth(), date.getDate(), 23, 59, 59, 999);

    const formatDate = (date, options) => date.toLocaleDateString(undefined, options);

    function ordinal(n) {
        if (n % 100 >= 11 && n % 100 <= 13) return `${n}th`;
        return `${n}${({ 1: "st", 2: "nd", 3: "rd" })[n % 10] || "th"}`;
    }


    // -- Repeat ----------------------------------------------------------------
    // Turn a reminder's repeat value into { every, unit }, or null when it never repeats
    // (repeat is 'never', 'day', 'week', 'month', '2months', 'year' or { every, unit })
    function repeatParts(repeat) {
        if (repeat && typeof repeat === "object") return { every: repeat.every, unit: repeat.unit };

        switch (repeat) {
            case "day":     return { every: 1, unit: "day" };
            case "week":    return { every: 1, unit: "week" };
            case "month":   return { every: 1, unit: "month" };
            case "2months": return { every: 2, unit: "month" };
            case "year":    return { every: 1, unit: "year" };
            default:        return null;
        }
    }


    // -- Display Text ----------------------------------------------------------
    // The "when" line on a reminder card, e.g. "Every Wednesday" or "Thu, Oct 1 - Sat, Oct 31, 2026"
    function describeWhen(r) {
        const start = parseISO(r.startDate);
        const end = parseISO(r.endDate);
        const repeat = repeatParts(r.repeat);

        // Doesn't repeat, so show the date (or range of dates)
        if (!repeat) {
            const short = { weekday: "short", month: "short", day: "numeric" };
            const withYear = { ...short, year: "numeric" };

            if (r.startDate === r.endDate) return formatDate(start, withYear);

            const sameYear = start.getFullYear() === end.getFullYear();
            return `${formatDate(start, sameYear ? short : withYear)} - ${formatDate(end, withYear)}`;
        }

        const { every, unit } = repeat;

        switch (unit) {
            case "day":
                return every === 1 ? "Every day" : `Every ${every} days`;
            case "week": {
                const weekday = formatDate(start, { weekday: "long" });
                return every === 1 ? `Every ${weekday}` : `Every ${every} weeks on ${weekday}`;
            }
            case "month": {
                const day = ordinal(start.getDate());
                return every === 1 ? `Every month on the ${day}` : `Every ${every} months on the ${day}`;
            }
            default: { // year
                const monthDay = formatDate(start, { month: "short", day: "numeric" });
                return every === 1 ? `Every year on ${monthDay}` : `Every ${every} years on ${monthDay}`;
            }
        }
    }

    // The "time" line on a reminder card, e.g. "3:00 pm" or "All day"
    function describeTime(r) {
        if (r.allDay || !r.startTime) return "All day";

        const [hours, minutes] = r.startTime.split(":").map(Number);
        return `${hours % 12 || 12}:${pad(minutes)} ${hours >= 12 ? "pm" : "am"}`;
    }


    // -- Occurrences ------------------------------------------------------------
    // A repeating reminder "happens" many times. This builds a helper for one reminder:
    //   occurrence(k) - the kth time it happens (0 is the original one)
    //   nearIndex(date) - roughly which k is happening around that date (so we never
    //                     have to count up from the very first date)
    function buildOccurrences(r) {
        const start = parseISO(r.startDate);
        const spanDays = daysBetween(start, parseISO(r.endDate));
        const repeat = repeatParts(r.repeat);
        const timed = !r.allDay && !!r.startTime && !!r.endTime;

        const occurrence = (k) => {
            let first = start;
            if (repeat) {
                const { every, unit } = repeat;
                if (unit === "day") first = addDays(start, k * every);
                else if (unit === "week") first = addDays(start, k * every * 7);
                else if (unit === "month") first = addMonths(start, k * every);
                else first = addMonths(start, k * every * 12);
            }
            const last = addDays(first, spanDays);

            return {
                startDate: toISO(first),
                endDate: toISO(last),
                // Start/end moments (all-day reminders cover the whole day)
                start: timed ? atTime(first, r.startTime) : first,
                end: timed ? atTime(last, r.endTime) : endOfDay(last),
                firstDay: first,
            };
        };

        const nearIndex = (date) => {
            if (!repeat) return 0;

            const today = new Date(date.getFullYear(), date.getMonth(), date.getDate());
            const gap = daysBetween(start, today);
            if (gap <= 0) return 0;

            const { every, unit } = repeat;
            if (unit === "day") return Math.floor(gap / every);
            if (unit === "week") return Math.floor(gap / (every * 7));

            const months = (today.getFullYear() - start.getFullYear()) * 12 + (today.getMonth() - start.getMonth());
            return Math.floor(months / (unit === "month" ? every : every * 12));
        };

        return { repeat, timed, occurrence, nearIndex };
    }


    // -- Next Occurrence --------------------------------------------------------
    // Work out when a reminder next happens (or is happening right now)
    // Returns { startDate, endDate } as "YYYY-MM-DD" strings, or null if it's over for good
    // "now" can be passed in for testing
    function nextOccurrence(r, now = new Date()) {
        const { repeat, occurrence, nearIndex } = buildOccurrences(r);
        const strip = (o) => ({ startDate: o.startDate, endDate: o.endDate });

        // Only happens once
        if (!repeat) {
            const only = occurrence(0);
            return only.end >= now ? strip(only) : null;
        }

        // Start a couple early in case a multi-day occurrence is still going on
        let k = Math.max(0, nearIndex(now) - 2);

        for (let i = 0; i < 10; i++, k++) {
            const next = occurrence(k);
            if (next.end >= now) return strip(next);
        }
        return null;
    }


    // -- Next Notification --------------------------------------------------------
    // Work out the next time a notification should show for a reminder.
    //   after - when it was last shown (so it isn't shown twice). Optional
    //   now   - the current time
    //
    // A notification fires at the START of each occurrence (the reminder's start time,
    // or ALL_DAY_NOTIFY_HOUR for all-day ones, on the first day only). If that moment has
    // already passed it's still returned while it's recent enough (see CATCH_UP_MINUTES), which
    // covers the app being closed or the computer asleep at the time.
    //
    // Returns { at, expiresAt } (both Dates), or null if there's nothing left to show
    function nextNotification(r, { after = null, now = new Date() } = {}) {
        const { repeat, timed, occurrence, nearIndex } = buildOccurrences(r);

        const notifyAt = (o) => timed
            ? o.start
            : new Date(o.firstDay.getFullYear(), o.firstDay.getMonth(), o.firstDay.getDate(), ALL_DAY_NOTIFY_HOUR, 0);

        const expiresAt = (o) => timed
            ? new Date(notifyAt(o).getTime() + CATCH_UP_MINUTES * 60000)
            : endOfDay(o.firstDay);   // all-day: only worth showing on the day it starts

        const afterMs = after ? after.getTime() : -Infinity;

        // Is this occurrence one that still needs showing?
        const usable = (o) => notifyAt(o).getTime() > afterMs && expiresAt(o) > now;
        const result = (o) => ({ at: notifyAt(o), expiresAt: expiresAt(o) });

        if (!repeat) {
            const only = occurrence(0);
            return usable(only) ? result(only) : null;
        }

        // Both conditions only get easier to meet as k grows, so start near whichever is later
        const base = new Date(Math.max(afterMs, now.getTime()));
        let k = Math.max(0, nearIndex(base) - 2);

        for (let i = 0; i < 12; i++, k++) {
            const o = occurrence(k);
            if (usable(o)) return result(o);
        }
        return null;
    }


    return {
        ALL_DAY_NOTIFY_HOUR, CATCH_UP_MINUTES,
        toISO, parseISO,
        describeWhen, describeTime,
        nextOccurrence, nextNotification,
    };
});


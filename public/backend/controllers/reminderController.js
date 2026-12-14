// This is where reminder functionality is created
// Includes database interactions

const { getPool, sql } = require('../config/db');
const reminderEvents = require('../services/reminderEvents');


// -- Allowed Values -----------------------------------------------------
// The options the reminder page offers. If the colors/icons in reminder.js
// change later, update these lists too
const COLORS = ['pink', 'orange', 'yellow', 'green', 'teal', 'blue', 'purple'];
const ICONS = [
    'bi-alarm-fill', 'bi-gift-fill', 'bi-star-fill', 'bi-heart-fill',
    'bi-controller', 'bi-trophy-fill', 'bi-calendar-event-fill', 'bi-bell-fill',
];
const REPEAT_UNITS = ['day', 'week', 'month', 'year'];
const MAX_REPEAT_INTERVAL = 999;

// The dropdown choices on the reminder page and what they mean in the database
// (the database stores "every <interval> <unit>", and no unit means it never repeats)
const REPEAT_PRESETS = {
    never:    null,
    day:      { every: 1, unit: 'day' },
    week:     { every: 1, unit: 'week' },
    month:    { every: 1, unit: 'month' },
    '2months':{ every: 2, unit: 'month' },
    year:     { every: 1, unit: 'year' },
};

const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;


// -- Columns To Select --------------------------------------------------
// Dates and times are turned into text here ('2026-10-07' and '15:00') so the
// frontend gets the same strings reminder.js already works with
const LIST_FIELDS = `
    Id AS id, title, color, icon, all_day AS allDay,
    CONVERT(VARCHAR(10), start_date, 23) AS startDate,
    CONVERT(VARCHAR(5),  start_time, 108) AS startTime,
    CONVERT(VARCHAR(10), end_date, 23) AS endDate,
    CONVERT(VARCHAR(5),  end_time, 108) AS endTime,
    repeat_unit AS repeatUnit, repeat_interval AS repeatInterval,
    is_active AS active`;

const FULL_FIELDS = `${LIST_FIELDS}, description`;


// -- Helpers ---------------------------------------------------------

// Will read a reminders ID and determine if it's valid or not
function readId(req, res){
    const id = parseInt(req.params.id, 10);
    if(Number.isNaN(id)){
        res.status(400).json({ message: 'Invalid reminder id' });
        return null;
    };
    return id;
};

// Check that a text date like '2026-10-07' is a real date
function isValidDate(value){
    if(typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const date = new Date(`${value}T00:00:00Z`);
    return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
};

// Turn the repeat value from the page into database values
// The page sends 'never', 'day', 'week', 'month', '2months', 'year' or { every: 3, unit: 'day' }
// Returns { unit, interval } or null if it isn't valid
function readRepeat(value){
    if(typeof value === 'string' && Object.hasOwn(REPEAT_PRESETS, value)){
        const preset = REPEAT_PRESETS[value];
        return preset ? { unit: preset.unit, interval: preset.every } : { unit: null, interval: 1 };
    };

    if(value && typeof value === 'object'){
        const every = Number(value.every);
        if(Number.isInteger(every) && every >= 1 && every <= MAX_REPEAT_INTERVAL
            && REPEAT_UNITS.includes(value.unit)){
            return { unit: value.unit, interval: every };
        };
    };

    return null;
};

// Turn the database values back into what the page uses
function repeatToPage(unit, interval){
    if(!unit) return 'never';

    // If it matches a dropdown choice, use that. Otherwise it's a custom repeat
    for(const [name, preset] of Object.entries(REPEAT_PRESETS)){
        if(preset && preset.unit === unit && preset.every === interval) return name;
    };
    return { every: interval, unit };
};

// Shape a database row into the reminder object the frontend expects
function toReminder(row){
    const { repeatUnit, repeatInterval, ...rest } = row;
    return { ...rest, repeat: repeatToPage(repeatUnit, repeatInterval) };
};

// Find one reminder (only if it belongs to this user)
async function findReminder(id, userId){
    const pool = await getPool();
    const result = await pool.request()
        .input('id', sql.Int, id)
        .input('userId', sql.Int, userId)
        .query(`
            SELECT ${FULL_FIELDS}
            FROM dbo.Reminders WHERE Id = @id AND user_id = @userId
        `);
    return result.recordset[0] ? toReminder(result.recordset[0]) : null;
};


// Get all of a user's active reminders (used by the desktop notification scheduler)
async function getActiveReminders(userId){
    const pool = await getPool();
    const result = await pool.request()
        .input('userId', sql.Int, userId)
        .query(`
            SELECT ${FULL_FIELDS}
            FROM dbo.Reminders
            WHERE user_id = @userId AND is_active = 1
        `);
    return result.recordset.map(toReminder);
};


// -- Read Reminder Body -----------------------------------------------------
// Validate the body that comes from createReminder and updateReminder
// Returns the cleaned values, or sends a 400 and returns null
function readReminderBody(req, res){
    const body = req.body || {};
    const fail = (message) => {
        res.status(400).json({ message });
        return null;
    };

    // Title and description
    const title = typeof body.title === 'string' ? body.title.trim().slice(0, 60) : '';
    if(!title) return fail('Title is required');

    const description = typeof body.description === 'string' ? body.description.trim().slice(0, 300) : '';

    // Color and icon
    const color = body.color ?? 'teal';
    if(!COLORS.includes(color)) return fail('Invalid color');

    const icon = body.icon ?? 'bi-alarm-fill';
    if(!ICONS.includes(icon)) return fail('Invalid icon');

    // Dates and times
    const allDay = body.allDay === true;
    const { startDate, endDate } = body;
    if(!isValidDate(startDate) || !isValidDate(endDate)) return fail('Please enter a valid start and end date');

    // All-day reminders have no times (any that are sent are ignored)
    let startTime = null;
    let endTime = null;
    if(!allDay){
        if(!TIME_PATTERN.test(body.startTime) || !TIME_PATTERN.test(body.endTime)){
            return fail('Please enter a valid start and end time');
        };
        startTime = body.startTime;
        endTime = body.endTime;
    };

    // The end can't be before the start (these are text, but they sort correctly)
    const endsOk = endDate > startDate || (endDate === startDate && (allDay || endTime >= startTime));
    if(!endsOk) return fail('The end must be after the start');

    // Repeat
    const repeat = readRepeat(body.repeat ?? 'never');
    if(!repeat) return fail('Invalid repeat option');

    return {
        title, description, color, icon, allDay,
        startDate, startTime, endDate, endTime,
        repeatUnit: repeat.unit, repeatInterval: repeat.interval,
    };
};

// Add the cleaned values to a database request (used by create and update)
function addReminderInputs(request, userId, data){
    return request
        .input('userId', sql.Int, userId)
        .input('title', sql.NVarChar(60), data.title)
        .input('description', sql.NVarChar(300), data.description)
        .input('color', sql.VarChar(10), data.color)
        .input('icon', sql.VarChar(40), data.icon)
        .input('allDay', sql.Bit, data.allDay)
        .input('startDate', sql.VarChar(10), data.startDate)
        .input('startTime', sql.VarChar(5), data.startTime)
        .input('endDate', sql.VarChar(10), data.endDate)
        .input('endTime', sql.VarChar(5), data.endTime)
        .input('repeatUnit', sql.VarChar(5), data.repeatUnit)
        .input('repeatInterval', sql.Int, data.repeatInterval);
};


// -- Create Reminder -----------------------------------------------------
// Route handler
// Saves a new reminder and adds it to the database
async function createReminder(req, res){
    const data = readReminderBody(req, res);
    if(!data) return;

    try{
        const pool = await getPool();
        console.log('[createReminder] - Connecting to DB...'); // remove

        const result = await addReminderInputs(pool.request(), req.user.id, data)
            .query(`
                INSERT INTO dbo.Reminders
                    (user_id, title, description, color, icon, all_day,
                     start_date, start_time, end_date, end_time, repeat_unit, repeat_interval)
                OUTPUT INSERTED.Id AS id
                VALUES
                    (@userId, @title, @description, @color, @icon, @allDay,
                     CONVERT(DATE, @startDate, 23), CONVERT(TIME(0), @startTime),
                     CONVERT(DATE, @endDate, 23),   CONVERT(TIME(0), @endTime),
                     @repeatUnit, @repeatInterval)
            `);

        const reminder = await findReminder(result.recordset[0].id, req.user.id);
        reminderEvents.emit('changed', req.user.id);
        return res.status(201).json(reminder);
    } catch (err) {
        console.error('[createReminder Error] - ', err.message);
        return res.status(500).json({ message: 'Server error' });
    };
};


// -- Display Reminders -----------------------------------------------------
// Route handler
// Will get all reminders by a user (minus the description, for displaying)
// Optional: ?active=true or ?active=false to only get active/inactive reminders
// Optional: ?limit=5 to only get that many (for the dashboard)
async function displayReminders(req, res){

    const requested = parseInt(req.query.limit, 10);
    const limit = Number.isInteger(requested) && requested > 0
        ? Math.min(requested, 100) : 2147483647; // If no limit is requested then return everything

    try{
        const pool = await getPool();
        console.log('[displayReminders] - Connecting to DB...'); // remove

        const request = pool.request()
            .input('userId', sql.Int, req.user.id)
            .input('limit', sql.Int, limit);

        let activeFilter = '';
        if(req.query.active === 'true' || req.query.active === 'false'){
            request.input('active', sql.Bit, req.query.active === 'true');
            activeFilter = 'AND is_active = @active';
        };

        const result = await request.query(`
            SELECT TOP (@limit) ${LIST_FIELDS}
            FROM dbo.Reminders
            WHERE user_id = @userId ${activeFilter}
            ORDER BY is_active DESC, start_date, start_time
        `);

        return res.json(result.recordset.map(toReminder));
    } catch (err) {
        console.error('[displayReminders Error] - ', err.message);
        return res.status(500).json({ message: 'Server error' });
    };
};


// -- Get Reminder -----------------------------------------------------
// Route handler
// Will get one specific reminder by its id and return all of its data
async function getReminder(req, res){

    const id = readId(req, res);
    if(id === null) return;

    try{
        console.log('[getReminder] - Connecting to DB...'); // remove
        const reminder = await findReminder(id, req.user.id);

        if(!reminder) return res.status(404).json({ message: 'Reminder not found' });
        return res.json(reminder);
    } catch (err) {
        console.error('[getReminder Error] - ', err.message);
        return res.status(500).json({ message: 'Server error' });
    };
};


// -- Update Reminder -----------------------------------------------------
// Route handler
// Will update a reminder after a user edits it on the reminder page and saves
// (this does not change if the reminder is active or not - see patchReminder)
async function updateReminder(req, res){

    const id = readId(req, res);
    if(id === null) return;

    const data = readReminderBody(req, res);
    if(!data) return;

    try{
        const pool = await getPool();
        console.log('[updateReminder] - Connecting to DB...'); // remove

        const result = await addReminderInputs(pool.request().input('id', sql.Int, id), req.user.id, data)
            .query(`
                UPDATE dbo.Reminders
                SET title = @title, description = @description, color = @color, icon = @icon,
                    all_day = @allDay,
                    start_date = CONVERT(DATE, @startDate, 23), start_time = CONVERT(TIME(0), @startTime),
                    end_date = CONVERT(DATE, @endDate, 23),     end_time = CONVERT(TIME(0), @endTime),
                    repeat_unit = @repeatUnit, repeat_interval = @repeatInterval,
                    updated_at = SYSUTCDATETIME()
                WHERE Id = @id AND user_id = @userId
            `);

        if(result.rowsAffected[0] === 0) return res.status(404).json({ message: 'Reminder not found' });

        const reminder = await findReminder(id, req.user.id);
        reminderEvents.emit('changed', req.user.id);
        return res.json(reminder);
    } catch (err) {
        console.error('[updateReminder Error] - ', err.message);
        return res.status(500).json({ message: 'Server error' });
    };
};


// -- Patch Reminder -----------------------------------------------------
// Route handler
// Quick changes from the All Reminders page without sending the whole reminder
// Accepts any of: { active, color, icon, title }
async function patchReminder(req, res){

    const id = readId(req, res);
    if(id === null) return;

    const body = req.body || {};
    const sets = [];   // Only ever filled with the fixed pieces below (never user text)

    // Check each value that was sent, and only change those
    const fail = (message) => res.status(400).json({ message });
    const values = {};

    if('active' in body){
        if(typeof body.active !== 'boolean') return fail('Active must be true or false');
        sets.push('is_active = @active');
        values.active = [sql.Bit, body.active];
    };

    if('color' in body){
        if(!COLORS.includes(body.color)) return fail('Invalid color');
        sets.push('color = @color');
        values.color = [sql.VarChar(10), body.color];
    };

    if('icon' in body){
        if(!ICONS.includes(body.icon)) return fail('Invalid icon');
        sets.push('icon = @icon');
        values.icon = [sql.VarChar(40), body.icon];
    };

    if('title' in body){
        const title = typeof body.title === 'string' ? body.title.trim().slice(0, 60) : '';
        if(!title) return fail('Title is required');
        sets.push('title = @title');
        values.title = [sql.NVarChar(60), title];
    };

    if(sets.length === 0) return fail('Nothing to update');

    try{
        const pool = await getPool();
        console.log('[patchReminder] - Connecting to DB...'); // remove

        const dbRequest = pool.request()
            .input('id', sql.Int, id)
            .input('userId', sql.Int, req.user.id);
        for(const [name, [type, value]] of Object.entries(values)){
            dbRequest.input(name, type, value);
        };

        const result = await dbRequest.query(`
            UPDATE dbo.Reminders
            SET ${sets.join(', ')}, updated_at = SYSUTCDATETIME()
            WHERE Id = @id AND user_id = @userId
        `);

        if(result.rowsAffected[0] === 0) return res.status(404).json({ message: 'Reminder not found' });

        const reminder = await findReminder(id, req.user.id);
        reminderEvents.emit('changed', req.user.id);
        return res.json(reminder);
    } catch (err) {
        console.error('[patchReminder Error] - ', err.message);
        return res.status(500).json({ message: 'Server error' });
    };
};


// -- Delete Reminder -----------------------------------------------------
// Route handler
// Will delete a reminder with its given id
async function deleteReminder(req, res){

    const id = readId(req, res);
    if(id === null) return;

    try{
        const pool = await getPool();
        console.log('[deleteReminder] - Connecting to DB...'); // remove

        const result = await pool.request()
            .input('id', sql.Int, id)
            .input('userId', sql.Int, req.user.id)
            .query(`
                DELETE FROM dbo.Reminders
                WHERE Id = @id AND user_id = @userId
            `);

        if(result.rowsAffected[0] === 0) return res.status(404).json({ message: 'Reminder not found' });
        reminderEvents.emit('changed', req.user.id);
        return res.status(204).end();
    } catch (err) {
        console.error('[deleteReminder Error] - ', err.message);
        return res.status(500).json({ message: 'Server error' });
    };
};


module.exports = { createReminder, displayReminders, getReminder, updateReminder, patchReminder, deleteReminder, getActiveReminders };
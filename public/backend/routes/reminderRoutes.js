// All of the routing for reminder related processes

const express = require('express');
const router = express.Router();

// Import controller functions
const {
    createReminder,       // POST   - Saves the new reminder and adds it to the database
    displayReminders,     // GET    - Gets all of the user's reminders (no descriptions)
    getReminder,          // GET    - Finds one reminder by id and returns all of its data
    updateReminder,       // PUT    - Updates a reminder after it's edited on the reminder page
    patchReminder,        // PATCH  - Quick changes (active, color, icon, title)
    deleteReminder        // DELETE - Deletes a reminder from the database
} = require('../controllers/reminderController');

// Import auth middleware
const { protect } = require('../middleware/authMiddleware');


// --- POST /api/reminders/ ---------------
// Accepts { title, description, color, icon, allDay, startDate,
// startTime, endDate, endTime, repeat } in the req body
router.post('/', protect, createReminder);

// --- GET /api/reminders/ ----------------
// Returns all reminders without descriptions
// Optional query: ?active=true|false and ?limit=number
router.get('/', protect, displayReminders);

// --- GET /api/reminders/:id -------------
// Returns the full data of a reminder
router.get('/:id', protect, getReminder);

// --- PUT /api/reminders/:id -------------
// Accepts the same body as POST
router.put('/:id', protect, updateReminder);

// --- PATCH /api/reminders/:id -----------
// Accepts any of { active, color, icon, title } in the req body
router.patch('/:id', protect, patchReminder);

// --- DELETE /api/reminders/:id ----------
// Deletes selected reminder
router.delete('/:id', protect, deleteReminder);


// Export the router
module.exports = router;
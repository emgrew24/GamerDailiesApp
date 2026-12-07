// All of the routing for list related processes

const express = require('express');
const router = express.Router();

// Import controller functions
const {
    createList,         // POST   - Saves the new list and adds it to the database
    displayLists,       // GET    - Displays the title and dates (no list content is returned)
    getList,            // GET    - Finds one list by id and returns the title and content
    updateList,         // PUT    - Updates the list save in the database with the new content
    deleteList          // DELETE - Deletes a list from the database
} = require('../controllers/listController');

// Import auth middleware
const { protect } = require('../middleware/authMiddleware');


// --- POST /api/lists/ -------------------
// Accepts { title, content } in the req body
router.post('/', protect, createList);

// --- GET /api/lists/ --------------------
// Returns just the title and dates
router.get('/', protect, displayLists);

// --- GET /api/lists/ --------------------
// Returns the full content of a list
router.get('/:id', protect, getList);

// --- PUT /api/lists/ --------------------
// Accepts { title, content } in the req body
router.put('/:id', protect, updateList);

// --- DELETE /api/lists/ -----------------
// Deletes selected list
router.delete('/:id', protect, deleteList);


// Export the router
module.exports = router;
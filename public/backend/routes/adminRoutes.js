// All of the routing for admin related processes
// Every route here requires a logged-in user AND that user to be an admin

const express = require('express');
const router = express.Router();
const { protect, adminOnly } = require('../middleware/authMiddleware');

// Import controller functions
const {
    listUsers,
    addUser,
    updateUser,
    deleteUser
} = require('../controllers/adminController');

// Everything below this is admin-only
router.use(protect, adminOnly);

// --- GET /api/admin/users ---------------
router.get('/users', listUsers);


// --- POST /api/admin/users --------------
// Accepts { email, username, password } in the req body
router.post('/users', addUser);


// --- PUT /api/admin/users ---------------
// Accepts { email, username } in the req body
router.put('/users/:id', updateUser);


// --- DELETE /api/admin/users/:id --------
router.delete('/users/:id', deleteUser);


// Export the router
module.exports = router;
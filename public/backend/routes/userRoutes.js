// All of the routing for user related processes

const express = require('express');
const router = express.Router();

// Import controller functions
const {
    register,        // POST - creates a new user account with a hashed password
    login,           // POST - verifies email and password of existing user
    getUser          // GET  - loads the user details
} = require('../controllers/userController');


// --- POST /api/users/ -------------------
// Accepts { email, username, password } in the req body
router.post('/register', register);

// --- POST /api/users/ -------------------
// Accepts { email, password } in the req body
router.post('/login', login);

// --- GET /api/users/ --------------------
// Accepts { id } in the req body
router.post('/:id', getUser);


// Export the router
module.exports = router;
// All of the routing for user related processes

const express = require('express');
const router = express.Router();

// Import controller functions
const {
    register,        // POST / - creates a new user account with a hashed password
    login
} = require('../controllers/userController');


// --- POST /api/users/ -------------------
// Accepts { email, username, password } in the req body
router.post('/register', register);

// --- POST /api/users/ -------------------
// Accepts { email, password } in the req body
router.post('/login', login);


// Export the router
module.exports = router;
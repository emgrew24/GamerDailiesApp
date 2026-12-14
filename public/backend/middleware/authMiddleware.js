// Used to authenticate a user as they travel through the app (after sign-in) through
// the protected routes and functions

const jwt = require('jsonwebtoken');
const JWT_SECRET = require('../config/jwt');
const { findUserById } = require('../controllers/userController');

async function protect(req, res, next){
    const header = req.headers.authorization;

    if(!header || !header.startsWith('Bearer ')){
        return res.status(401).json({ message: 'Not authorized, no token' });
    }

    try {
        const token = header.split(' ')[1];
        const decoded = jwt.verify(token, JWT_SECRET);

        const user = await findUserById(decoded.id);
        if(!user) return res.status(401).json({ message: 'Not authorized' });

        // Route handlers can trust req.user
        req.user = user;
        next();
    } catch (err) {
        console.error('[protect Error] - ', err.message);
        return res.status(401).json({ message: 'Not authorized' });
    }
};

// Only lets adminns through. Always use AFTER protect so req.user exists
function adminOnly(req, res, next){
    if(!req.user || !req.user.isAdmin){
        return res.status(403).json({ message: 'Admin access required' });
    };
    next();
};

module.exports = { protect, adminOnly };
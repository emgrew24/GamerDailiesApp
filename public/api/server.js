// Build the API link when the app starts up to use
// throughout different functions and routing

const express = require('express');
const crypto = require('node:crypto'); // Use the built in node module
const cors = require('cors');

// Create a new token on each launch of the app for security
const token = crypto.randomBytes(32).toString('hex');
let baseUrl = null;


// Will create the main API link to use in routing throughout the app
// This is NOT connected to the database and only affects the app itself
function start(){
    return new Promise((resolve, reject) => {
        const app = express();

        app.use(cors());
        app.use(express.json());

        // Only things using the launch token can continue
        // Reject anything that doesn't
        app.use('/api', (req, res, next) => {
            if(req.get('x-api-token') !== token){
                return res.status(401).json({ error: 'Unauthorized' });
            }
            next();
        });

        // Tell the program to use the pre-determined API routes (users, lists, reminders)
        app.use('/api/users', require('../backend/routes/userRoutes'));
        app.use('/api/lists', require('../backend/routes/listRoutes'));
        app.use('/api/reminders', require('../backend/routes/reminderRoutes')); 
        app.use('/api/admin', require('../backend/routes/adminRoutes'));

        const listener = app.listen(0, '127.0.0.1', () => {
            baseUrl = `http://127.0.0.1:${listener.address().port}`;
            console.log('[Start] - baseUrl is: ', baseUrl);
            resolve(baseUrl);
        });

        listener.on('error', (err) => {
            console.log('[listener Error] - ', err);
            reject(err);
        });

    });
};

const getBaseUrl = () => baseUrl;

module.exports = { start, getBaseUrl, token};
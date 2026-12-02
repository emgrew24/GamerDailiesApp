// Create a new JWT on each launch of the app

const crypto = require('node:crypto');

// Make a random token each launch
module.exports = crypto.randomBytes(32).toString('hex');
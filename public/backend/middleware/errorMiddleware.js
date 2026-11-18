// Disclaimer: I copied this code from my website project last semester since its useful here too
// Defines the error handler
// Takes 4 parameters which is how express can recognize it
// as an error middleware, not just a regular one

const errorHandler = (err, req, res, next) =>{

    // Check if a status code was sent to the res
    // If not, default to server error (500)
    const statusCode = res.statusCode ? res.statusCode : 500;

    // Set the HTTP status code on the respose
    // This tells the client what kind of error occured
    res.status(statusCode);

    // Send a JSON response with error details
    res.json({
        // The human-readable error message
        message: err.message,

        // The stack trace shows exactly where the error happened
        // Only have it during development for debugging
        stack: process.env.NODE_ENV === 'production' ? null: err.stack
    });

};

// Export as an object
module.exports = {errorHandler};
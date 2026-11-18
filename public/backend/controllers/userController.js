// This is where the user functionality is created
// Includes the database interactions

const bcrypt = require('bcrypt');
const { getPool, sql} = require('../config/server');

// Have a max number of login attempts before the user gets timed out for a short while
const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_MINUTES = 10;


// Inserts a new user in the database after they create an account
// Returns the users public information
async function createUser(username, password, email){

    // Create a hash of the users password for security
    const hash = await bcrypt.hash(password, 12);

    // Start the database connection
    const pool = await getPool(); 
    console.log('[createUser] - Connecting to DB...');  

    // Build the SQL query and insert the new values
    const result = await pool.request()
        .input('username', sql.NVarChar(50), username.trim())
        .input('email', sql.NVarChar(320), email.trim().toLowerCase())
        .input('password_hash', sql.VarChar(255), hash)
        .query(`
            INSERT INTO dbo.Users (username, email, password_hash) 
            OUTPUT INSERTED.Id AS id, INSERTED.username, INSERTED.email,
                INSERTED.profile_picture_url AS profilePictureUrl, INSERTED.is_admin AS isAdmin
            VALUES (@username, @email, @password_hash)
        `);
    console.log('[createUser] - Insert user successful!');
    return result.recordset[0];
};


// Find a user by their email (as long as they arent locked out)
async function getUserByEmail(email){
    const pool = await getPool();
    console.log('[getUserByEmail] - Connecting to DB...');

    // Build the SQL query and search for the users email in the database
    const result = await pool.request()
        .input('email', sql.NVarChar(320), email.trim().toLowerCase())
        .query(`
            SELECT Id, username, email, password_hash, profile_picture_url,
                account_status, failed_login_count, is_admin,
                CASE WHEN lockout_end > SYSUTCDATETIME() THEN 1 ELSE 0 END AS is_locked
            FROM dbo.Users
            WHERE email = @email
        `);
    
    return result.recordset[0] || null;
}

// Have a function that verifies the user


module.exports = {createUser, getUserByEmail};
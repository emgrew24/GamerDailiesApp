// This is where the user functionality is created
// Includes the database interactions

const bcrypt = require('bcryptjs');
const { getPool, sql} = require('../config/db');

// Have a max number of login attempts before the user gets timed out for a short while
// const MAX_FAILED_ATTEMPTS = 5;
// const LOCKOUT_MINUTES = 10;

// -- JWT Token -----------------------------------------------------
const jwt = require('jsonwebtoken');
const JWT_SECRET = require('../config/jwt');

function generateToken(id) {
    return jwt.sign({ id }, JWT_SECRET, { expiresIn: '12h' });
};


// -- Register -----------------------------------------------------
// Route handler
// Inserts a new user in the database after they create an account
async function register(req, res){
    console.log('[register] - Body: ', req.body);  // Test line - need to remove

    const { email, username, password } = req.body;

    // Check if all values were entered before continuing
    if (!email || !username || !password){
        console.log('[REGISTER] - Enter values in all fields');
        return res.status(400).json({ message: 'Please enter all fields' });
    };

    // Create the user and add them to the database
    try{
        const user = await createUser(email, username, password);
        return res.status(201).json({ ...user, token: generateToken(user.id) });
    } catch (err) {
        // Check if there are duplicate values (aka. values already in use by another user)
        if(err.number === 2627 || err.number === 2601) {
            return res.status(409).json({ message: 'Email or username already in use' });
        };
        console.error('[register Error] - ', err.message);
        return res.status(500).json({ message: 'Server error' });
    }
};


// -- Create User ------------------------------------------------------
// Take values from register and add a new user to the database
// Returns the new user
async function createUser(email, username, password) {

    // Create a hash of the users password for security
    const salt = await bcrypt.genSalt(10);
    const hashedpassword = await bcrypt.hash(password, salt);

    // Start the database connection
    const pool = await getPool(); 
    console.log('[register] - Connecting to DB...');  

    // Build the SQL query and insert the new values
    const result = await pool.request()
        .input('username', sql.NVarChar(50), username.trim())
        .input('email', sql.NVarChar(320), email.trim().toLowerCase())
        .input('password_hash', sql.VarChar(255), hashedpassword)
        .query(`
            INSERT INTO dbo.Users (username, email, password_hash) 
            OUTPUT INSERTED.Id AS id, INSERTED.username, INSERTED.email,
                INSERTED.profile_picture_url AS profilePictureUrl, INSERTED.is_admin AS isAdmin
            VALUES (@username, @email, @password_hash)
        `);
    console.log('[register] - User added!');
    console.log('[register] - The results: ', result.recordset[0]);  // remove
    return result.recordset[0];
};



// -- Login ----------------------------------------------------------
// Route handler
// Allow an existing user to login to their account
async function login(req, res){
    console.log('[login] - Body: ', req.body);

    const {email, password} = req.body;

    // Check if all values were entered before continuing
    if (!email || !password){
        console.log('[LOGIN] - Enter values in all fields');
        throw new Error("Please enter all fields");
    };

    // Attempt to verify the user and search for existing account
    try{
        const user = await verifyUser(email, password);

        if (!user) {
            return res.status(401).json({ message: 'Invalid email or password' });
        }

        return res.status(200).json({ ...user, token: generateToken(user.id) });
    } catch (err) {
        console.error('[login Error] - ', err.message);
        return res.status(500).json({ message: 'Server error' });
    };
};



// -- Verify User -----------------------------------------------------
// Authenticate the user attempting to login
// Returns the user if credentials are valid, otherwise returns null
async function verifyUser(email, password){

    // Start the database connection
    const pool = await getPool(); 
    console.log('[login] - Connecting to DB...'); 

    const result = await pool.request()
        .input('email', sql.NVarChar(320), email.trim().toLowerCase())
        .query(`
            SELECT Id AS id, username, email, password_hash,
                profile_picture_url AS profilePictureUrl, is_admin AS isAdmin
            FROM dbo.Users
            WHERE email = @email
        `);
    
    const user = result.recordset[0];

    // If no user is found, return null
    if(!user) return null;

    // Check if passwords match
    const match = await bcrypt.compare(password, user.password_hash);
    if(!match) return null;

    // Be sure to not send the password to frontend
    delete user.password_hash;
    return user;
}



// -- Get User -------------------------------------------------------
// Route handler
// Find the current active user in the database
// Returns username and id
async function getUser(req, res){
    const id = parseInt(req.params.id, 10);

    // Make sure users can only fetch themselves, unless admin
    if(req.user.id !== id && !req.user.isAdmin){
        return res.status(403).json({ message: 'Forbidden' });
    };

    // Check that the id is valid
    if(Number.isNaN(id)){
        return res.status(400).json({ message: 'Invalid user id '});
    }

    // Search for the user in the database
    try{
        const user = await findUserById(id);
        if(!user) return res.status(404).json({ message: 'User not found '});
        
        return res.status(200).json(user);
    } catch (err) {
        console.error('[getUser Error] - ', err.message);
        return res.status(500).json({ message: 'Server error' });
    }
};



// -- Find User (id) --------------------------------------------------
// Find a user by their id
// Returns the users id, username, and email
async function findUserById(id){

    // Start the database connection
    const pool = await getPool();
    console.log('[findUserById] - Searching for user...'); 

    const result = await pool.request()
        .input('id', sql.Int, id)
        .query(`
            SELECT Id AS id, username, email,
                profile_picture_url AS profilePictureUrl, is_admin AS isAdmin
            FROM dbo.Users
            WHERE Id = @id
        `);
    return result.recordset[0] || null;
};


// -- Find User (email) -----------------------------------------------
// Find a user by their email (as long as they arent locked out)
// async function getUserByEmail(req, res){

//     const email = req.body;

//     const pool = await getPool();
//     console.log('[getUserByEmail] - Connecting to DB...');

//     // Build the SQL query and search for the users email in the database
//     const result = await pool.request()
//         .input('email', sql.NVarChar(320), email.trim().toLowerCase())
//         .query(`
//             SELECT Id, username, email, password_hash, profile_picture_url,
//                 account_status, failed_login_count, is_admin,
//                 CASE WHEN lockout_end > SYSUTCDATETIME() THEN 1 ELSE 0 END AS is_locked
//             FROM dbo.Users
//             WHERE email = @email
//         `);
    
//     return result.recordset[0] || null;
// }




module.exports = {register, login, getUser, findUserById, createUser};
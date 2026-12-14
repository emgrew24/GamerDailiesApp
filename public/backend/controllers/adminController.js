// This is where the admin-only user management functionality is created
// Includes the databaes interractions for viewing, searching, adding, editing, and deleting users

const { getPool, sql } = require('../config/db');
const { createUser, findUserById } = require('./userController'); // Reusing register logic

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// SQL Server error numbers for "duplicate value"
const isDuplicateError = (err) => err.number === 2627 || err.number === 2601;

// Make sure the id in the URL is a real number
function parseId(value){
    const id = Number.parseInt(value, 10);
    return Number.isNaN(id) ? null : id;
};

// -- Clean User Fields --------------------------------------------------
// Validate and clean up the email/username set from admin page
function cleanUserFields(body){
    const email = (body.email || '').trim().toLowerCase();
    const username = (body.username || '').trim();

    if(!email || !username) return { error: 'Please enter all fields' };
    if(!EMAIL_PATTERN.test(email) || email.length > 320) return { error: 'Please enter a valid email' };
    if(username.length > 50) return { error: 'Username must be 50 characters or less' };

    return { email, username };
};



// -- List Users --------------------------------------------------
// Route handler
// Allows the admin to view/search through the users
async function listUsers(req, res){
    const search = (req.query.search || '').toString().trim().slice(0, 50);

    try{
        const pool = await getPool();
        const request = pool.request();
        let where = '';

        if(search){
            // Escape the wildcard characters so they are searched for literally
            const escaped = search.replace(/[\\%_\[]/g, '\\$&');
            request.input('like', sql.NVarChar(60), `%${escaped}%`);

            // If the search is a number, also look for a user with that id
            if(/^\d{1,9}$/.test(search)){
                request.input('id', sql.Int, parseInt(search, 10));
                where = `WHERE Id = @id OR username LIKE @like ESCAPE '\\'`;
            } else {
                where = `WHERE username LIKE @like ESCAPE '\\'`;
            }
        }

        const result = await request.query(`
            SELECT Id AS id, username, email,
                profile_picture_url AS profilePictureUrl, is_admin AS isAdmin
            FROM dbo.Users
            ${where}
            ORDER BY Id
        `);

        return res.status(200).json(result.recordset);
    } catch (err) {
        console.error('[listUsers Error] - ', err.message);
        return res.status(500).json({ message: 'Server error' });
    }
};



// -- Add User --------------------------------------------------
// Route handler
// Essentially works the same as registering a new user, but the
// admin stays logged in and no token is sent back
async function addUser(req, res){
    const { password } = req.body;
    const fields = cleanUserFields(req.body);

    if(fields.error || !password){
        return res.status(400).json({ message: fields.error || 'Please enter all fields' });
    };

    try{
        const user = await createUser(fields.email, fields.username, password);
        return res.status(201).json(user);
    } catch (err) {
        if(isDuplicateError(err)){
            return res.status(409).json({ message: 'Email or username already in use' });
        };
        console.error('[addUser Error] - ', err.message);
        return res.status(500).json({ message: 'Server error' });
    }
};



// -- Update User --------------------------------------------------
// Route handler
// Allows the admin to edit a selected user
async function updateUser(req, res){
    const id = parseId(req.params.id);
    if(id === null) return res.status(400).json({ message: 'Invalid user id' });

    const fields = cleanUserFields(req.body);
    if(fields.error) return res.status(400).json({ message: fields.error });

    try{
        const pool = await getPool();
        const result = await pool.request()
            .input('id', sql.Int, id)
            .input('username', sql.NVarChar(50), fields.username)
            .input('email', sql.NVarChar(320), fields.email)
            .query(`
                UPDATE dbo.Users
                SET username = @username, email = @email
                OUTPUT INSERTED.Id AS id, INSERTED.username, INSERTED.email,
                    INSERTED.profile_picture_url AS profilePictureUrl, INSERTED.is_admin AS isAdmin
                WHERE Id = @id
            `);

        if(!result.recordset[0]) return res.status(404).json({ message: 'User not found' });

        return res.status(200).json(result.recordset[0]);
    } catch (err) {
        if(isDuplicateError(err)){
            return res.status(409).json({ message: 'Email or username already in use' });
        };
        console.error('[updateUser Error] - ', err.message);
        return res.status(500).json({ message: 'Server error' });
    }
};



// -- Delete User --------------------------------------------------
// Route handler
// Allows an admin to delete a user and their lists from the database
async function deleteUser(req, res){
    const id = parseId(req.params.id);
    if(id === null) return res.status(400).json({ message: 'Invalid user id' });

    // Stop an admin from accidentally deleting the account they're using
    if(req.user.id === id){
        return res.status(400).json({ message: "You can't delete your own account" });
    };

    try{
        const existing = await findUserById(id);
        if(!existing) return res.status(404).json({ message: 'User not found' });

        const pool = await getPool();
        const transaction = new sql.Transaction(pool);
        await transaction.begin();

        try{
            // The user's lists have to go first since they point at the user
            await new sql.Request(transaction)
                .input('id', sql.Int, id)
                .query('DELETE FROM dbo.Lists WHERE user_id = @id');

            await new sql.Request(transaction)
                .input('id', sql.Int, id)
                .query('DELETE FROM dbo.Users WHERE Id = @id');

            await transaction.commit();
        } catch (err) {
            await transaction.rollback();
            throw err;
        }

        return res.status(200).json({ message: 'User deleted', id });
    } catch (err) {
        // 547 = another table still points at this user (foreign key)
        if(err.number === 547){
            return res.status(409).json({ message: 'This user still has data in another table, so it could not be deleted' });
        };
        console.error('[deleteUser Error] - ', err.message);
        return res.status(500).json({ message: 'Server error' });
    }
};


module.exports = { listUsers, addUser, updateUser, deleteUser};
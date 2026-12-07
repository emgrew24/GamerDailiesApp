// This is where list functionality is created
// Includes database interactions

const bcrypt = require('bcryptjs');
const { getPool, sql} = require('../config/db');
const { sanitizeNote } = require('../middleware/sanitizeList'); // Sanitize list content


// -- Read ID -----------------------------------------------------
// Will read a lists ID and determine if it's valid or not
function readId(req, res){
    const id = parseInt(req.params.id, 10);
    if(Number.isNaN(id)){
        res.status(400).json({ message: 'Invalid list id' });
        return null;
    };
    return id;
};


// -- Create List -----------------------------------------------------
// Route handler
// Saves a new list and adds it to the database
async function createList(req, res){
    const body = readListBody(req, res); 
    if(!body) return;
    
    try{
        const pool = await getPool();
        console.log('[createList] - Connecting to DB...'); // remove

        const result = await pool.request()
            .input('userId', sql.Int, req.user.id)
            .input('title', sql.NVarChar(80), body.title)
            .input('content', sql.NVarChar(sql.MAX), body.content)
            .query(`
                INSERT INTO dbo.Lists (user_id, list_title, list_content)
                OUTPUT INSERTED.Id AS id, INSERTED.list_title AS title, INSERTED.created_at AS createdAt
                VALUES (@userId, @title, @content)
            `);
        
        return res.status(201).json(result.recordset[0]);
    } catch (err) {
        console.error('[createList Error] - ', err.message);
        return res.status(500).json({ message: 'Server error' });
    };
};


// -- Read List Body -----------------------------------------------------
// Validate the body that comes from createList and updateList
function readListBody(req, res){
    const { title, content } = req.body;

    console.log('[readListBody] List contents - ', req.body);  // remove

    // Check that there is actually list content to save
    if(!title || !title.trim()){
        return res.status(400).json({ message: 'Title is required' });
    };

    if(typeof content !== 'string'){
        return res.status(400).json({ message: 'Content is required' });
    };

    // Clean the list before saving
    const clean = sanitizeNote(content);

    return { title: title.trim().slice(0, 80), content: clean};
};


// -- Display Lists (no content) -----------------------------------------------------
// Route handler
// Will get all lists by a user minus the content (for displaying)
async function displayLists(req, res){

    // Check if there is a limit of the number of lists returned 
    // This is because of the dashboard limit of lists
    const requested = parseInt(req.query.limit, 10);
    const limit = Number.isInteger(requested) && requested > 0
        ? Math.min(requested, 100) : 2147483647; // If no limit is requested then return everything
    
    try{
        const pool = await getPool();
        console.log('[displayLists] - Connecting to DB...'); // remove

        const result = await pool.request()
            .input('userId', sql.Int, req.user.id)
            .input('limit', sql.Int, limit)
            .query(`
                SELECT TOP (@limit) Id AS id, list_title AS title, created_at AS createdAt, updated_at AS updatedAt
                FROM dbo.Lists WHERE user_id = @userId ORDER BY updated_at DESC
            `);

        return res.json(result.recordset);
    } catch (err) {
        console.error('[displayLists Error] - ', err.message);
        return res.status(500).json({ message: 'Server error' });
    };
};


// -- Get List -----------------------------------------------------
// Route handler
// Will get one specific list by its id and return the list data
async function getList(req, res){

    // Check that the list has a valid id before proceeding
    const id = readId(req, res);
    if(id === null) return;

    try {
        const pool = await getPool();
        console.log('[getList] - Connecting to DB...'); // remove

        const result = await pool.request()
            .input('id', sql.Int, id)
            .input('userId', sql.Int, req.user.id)
            .query(`
                SELECT Id AS id, list_title AS title, list_content AS content, updated_at AS updatedAt
                FROM dbo.Lists WHERE Id = @id AND user_id = @userId    
            `);

        // If nothing is found obviously we have issues
        if(!result.recordset.length) return res.status(404).json({ message: 'List not found' });
        return res.json(result.recordset[0]);
    } catch (err) {
        console.error('[getList Error] - ', err.message);
        return res.status(500).json({ message: 'Server error' });
    };
};


// -- Update List -----------------------------------------------------
// Route handler
// Will update a list after a user edits some part and saves the changes
async function updateList(req, res){

    // Check that the list has a valid id
    const id = readId(req, res);
    if(id === null) return;

    // Read the list body and make sure it is valid to be updated
    const body = readListBody(req, res);
    if(!body) return;

    try {
        const pool = await getPool();
        console.log('[updateList] - Connecting to DB...'); // remove

        const result = await pool.request()
            .input('id', sql.Int, id)
            .input('userId', sql.Int, req.user.id)
            .input('title', sql.NVarChar(80), body.title)
            .input('content', sql.NVarChar(sql.MAX), body.content)
            .query(`
                UPDATE dbo.Lists
                SET list_title = @title, list_content = @content, updated_at = SYSUTCDATETIME()
                WHERE Id = @id AND user_id = @userId    
            `);

        if(result.rowsAffected[0] === 0) return res.status(404).json({ message: 'List not found'});
        return res.json({ id, title: body.title });
    } catch (err) {
        console.error('[updateList Error] - ', err.message);
        return res.status(500).json({ message: 'Server error' });
    };
};


// -- Delete List -----------------------------------------------------
// Route handler
// Will delete a list with its given id
async function deleteList(req, res){

    // Validate the id
    const id = readId(req, res);
    if(id === null) return;

    try {
        const pool = await getPool();
        console.log('[deleteList] - Connecting to DB...');  // remove

        const result = await pool.request()
            .input('id', sql.Int, id)
            .input('userId', sql.Int, req.user.id)
            .query(`
                DELETE FROM dbo.Lists
                WHERE Id = @id AND user_id = @userId    
            `);

        if(result.rowsAffected[0] === 0) return res.status(404).json({ message: 'List not found' });
        return res.status(204).end();
    } catch (err) {
        console.error('[deleteList Error] - ', err.message);
        return res.status(500).json({ message: 'Server error' });
    };
};


// Add a duplication handler


module.exports = { createList, displayLists, getList, updateList, deleteList };
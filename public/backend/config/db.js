// This file configures and builds the database connection
// to be used as a function in other files

const sql = require('mssql');
require('dotenv').config()

// Configuring connection to Azure
const config = {
    server: process.env.DB_SERVER,
    database: process.env.DB_NAME,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    options: { encrypt: true },
    pool: { max: 10, min: 0, idleTimeoutMillis: 30000}
    // max - number of connections that can be opened at once (10)
    // min - number of connections open while idle (none)
    // idleTimeoutMillis - close connection thats been unused for 30 seconds
};

// Store the Promise so a pool is only created once
let poolPromise = null;

// Connect asynchronously to the database and return a promise 
// Make 1 main connection to the database so that there aren't constant requests slowing down things
function getPool(){
    if(!poolPromise){
        poolPromise = new sql.ConnectionPool(config).connect()
        .then(pool => {
            console.log("[getPool] - DB Connection successful");
            return pool;
        })
        .catch(err => {
            // To allow a retry next time its called
            poolPromise = null;
            // FOR TESTING ONLY REMOVE AFTERWARDS
            console.log("[getPool Error] - " + err);
            throw err;
        });   
    }
    
    return poolPromise;
}

module.exports = {getPool, sql};
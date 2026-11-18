// All of the routing for user related functions

require('dotenv').config();
const express = require('express');
const {createUser} = require('../controllers/userController');

const app = express();
app.use(express.json());

app.post()

// May be switching this over to IPC handlers
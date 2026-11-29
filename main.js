const { app, BrowserWindow, ipcMain } = require('electron'); // Importing electron
const path = require('node:path');
const { getPool } = require('./public/backend/config/db'); // Importing database connection logic
const server = require('./public/api/server'); // Importing API URL logic

// Decide where IPC handlers will live 
// (either here or in a seperate file)

// Handle API URL
ipcMain.handle('config:get', () => ({
  apiBase: server.getBaseUrl(),
  token: server.token,
}));


let win

// Building the window
const createWindow = () => {
  win = new BrowserWindow({
    width: 1220,
    height: 800,
    icon: path.join(__dirname, 'public/assets/images/gamer-dailies-logo.png'), // Change window icon
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,  // For security
      nodeIntegration: false,  // To prevent UI from directly running Node
    },

    // Create a custom top bar of the window (which I will come back to)
  });

  win.setMenuBarVisibility(false); // Hide menu bar thats automatically added

  win.loadFile('public/frontend/profile_select.html'); // Whatever file will load first on startup

};

// Create the window
app.whenReady().then(async () => {
  
  try{
    await server.start();  // Create the API URL
  } catch (err) {
    console.error('[Server Start] - Failed to start API: ', err.message);
  }


  createWindow();

  

  // Start connecting to database
  // NOTE - because my server/database sleeps when not in use, it might take
  // more than one try to get it connected right away. Need to fix this
  // later to compensate for the time it takes to start back up
  getPool()
  .then(pool => pool.request().query('SELECT @@VERSION AS version')) // Can remove after testing
  .then(result => console.log('[DB] - Test query ok: ', result.recordset[0].version)) // Can remove after testing
  .catch(err => console.error('[DB] - Initial DB connection failed: ', err.message));

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    };
  });
});

// Quit the app when all windows are closed
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  };
});
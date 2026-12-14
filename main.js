const { app, BrowserWindow, ipcMain, Tray, Menu, Notification, nativeImage, powerMonitor } = require('electron'); // Importing electron
const path = require('node:path');
const jwt = require('jsonwebtoken');
const { getPool } = require('./public/backend/config/db'); // Importing database connection logic
const server = require('./public/api/server'); // Importing API URL logic

// Reminder notification logic
const JWT_SECRET = require('./public/backend/config/jwt');
const reminderEvents = require('./public/backend/services/reminderEvents');
const { getActiveReminders } = require('./public/backend/controllers/reminderController');
const { createScheduler } = require('./notifications/scheduler');
const { createFileStore } = require('./notifications/stateStore');
const { createNotifier } = require('./notifications/desktopNotification');

const LOGO = path.join(__dirname, 'public/assets/images/gamer-dailies-logo.png');


// When true, closing the window while logged in keeps the app running in the system tray
// so reminders still show up. Set to false if closing the window should always quit the app
const RUN_IN_BACKGROUND = true;


// Handle API URL
ipcMain.handle('config:get', () => ({
  apiBase: server.getBaseUrl(),
  token: server.token,
}));


let win
let scheduler = null;    // Decides when reminder notifications show (created once the app is ready)
let notifier = null;     // Shows the notifications on the desktop
let tray = null;         // The system tray icon (only exists while someone is logged in)
let isQuitting = false;
let trayHintShown = false;


// Handle reminder notifications
// The page tells us when someone logs in (with their login token) or out
ipcMain.handle('notifications:start', (event, loginToken) => {
  if (!scheduler || !win || event.sender !== win.webContents) {
    console.error('[Notifications] - Start request ignored (the app is not ready yet)');
    return false;
  };

  try {
    const { id } = jwt.verify(loginToken, JWT_SECRET);   // Make sure the login is real
    scheduler.start(id);
    createTray();
    return true;
  } catch (err) {
    console.error('[Notifications] - Start request rejected, the login token is not valid: ', err.message);
    return false;
  }
});

ipcMain.handle('notifications:stop', (event) => {
  if (!scheduler || !win || event.sender !== win.webContents) return false;

  scheduler.stop();
  removeTray();
  return true;
});


// Show a test notification, so it's easy to tell whether notifications work on this computer
// (from the tray menu, or by typing notifications.test() in the developer tools console)
const sendTestNotification = () => {
  if (!Notification.isSupported()) {
    dialog.showErrorBox('Notifications not supported', 'This computer does not support desktop notifications.\n\nOn Linux, install libnotify.');
    return false;
  }

  console.log('[Notifications] - Sending a test notification');
  return notifier.show({
    title: 'Test notification',
    body: 'If you can see this, Gamer Dailies reminder notifications are working.',
  });
};

ipcMain.handle('notifications:test', (event) => {
  if (!notifier || !win || event.sender !== win.webContents) return false;
  return sendTestNotification();
});



// Bring the app window back (or make a new one if it's gone)
const showMainWindow = () => {
  if (!win || win.isDestroyed()) {
    createWindow();
    return;
  };

  if (win.isMinimized()) win.restore();
  win.show();
  win.focus();
};

// The little icon by the clock that keeps the app reachable while the window is hidden
const createTray = () => {
  if (tray) return;

  tray = new Tray(nativeImage.createFromPath(LOGO).resize({ width: 16, height: 16 }));
  tray.setToolTip('Gamer Dailies');
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: 'Open Gamer Dailies', click: showMainWindow },
    { label: 'Send test notification', click: sendTestNotification },
    { type: 'separator' },
    { label: 'Quit', click: () => app.quit() },
  ]));
  tray.on('click', showMainWindow);
};

const removeTray = () => {
  if (!tray) return;
  tray.destroy();
  tray = null;
};



// Building the window
const createWindow = () => {
  win = new BrowserWindow({
    width: 1220,
    height: 800,
    icon: LOGO, // Change window icon
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,  // For security
      nodeIntegration: false,  // To prevent UI from directly running Node
    },

    // Create a custom top bar of the window (which I will come back to)
  });

  win.setMenuBarVisibility(false); // Hide menu bar thats automatically added

  win.loadFile('public/frontend/profile_select.html'); // Whatever file will load first on startup

  // Closing the window while logged in hides it instead, so reminders keep showing
  win.on('close', (event) => {
    if (RUN_IN_BACKGROUND && !isQuitting && scheduler && scheduler.isRunning()) {
      event.preventDefault();
      win.hide();

      // Let them know (once) that the app didn't quit
      if (!trayHintShown) {
        trayHintShown = true;
        notifier?.show({
          title: 'Gamer Dailies is still running',
          body: 'Reminders will still appear. Use the tray icon to reopen or quit.',
        });
      };
    };
  });


};


// Only one copy of the app can run (two would show every reminder twice)
// Opening it again just brings the first one forward
const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
};
app.on('second-instance', () => showMainWindow());

app.on('before-quit', () => {
  isQuitting = true;
});



// Create the window
app.whenReady().then(async () => {

  if (!gotLock) return;
  
  try{
    await server.start();  // Create the API URL
  } catch (err) {
    console.error('[Server Start] - Failed to start API: ', err.message);
  }

  // Set up reminder notifications (they begin once someone logs in)
  const store = createFileStore(path.join(app.getPath('userData'), 'notified-reminders.json'));
  notifier = createNotifier({
    Notification,
    icon: nativeImage.createFromPath(LOGO),
    onClick: showMainWindow,   // Clicking a notification opens the app
  });
  scheduler = createScheduler({
    fetchReminders: getActiveReminders,
    show: ({ title, description }) => notifier.show({ title, body: description }),
    loadState: store.load,
    saveState: store.save,
  });

  // Pick up reminder changes right away, and catch up after the computer wakes from sleep
  reminderEvents.on('changed', (userId) => scheduler.notifyChanged(userId));
  powerMonitor.on('resume', () => {
    scheduler.check();
    scheduler.refresh();
  });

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
    showMainWindow();
  });
});

// Quit the app when all windows are closed
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  };
});
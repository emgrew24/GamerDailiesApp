const { contextBridge, ipcRenderer } = require('electron');

// Exposing the config to the rest of the program
contextBridge.exposeInMainWorld('config', {
    get: () => ipcRenderer.invoke('config:get'),
});

// Lets the pages turn reminder notifications on (after login) and off (on logout)
contextBridge.exposeInMainWorld('notifications', {
    start: (loginToken) => ipcRenderer.invoke('notifications:start', loginToken),
    stop: () => ipcRenderer.invoke('notifications:stop'),
    test: () => ipcRenderer.invoke('notifications:test'),   // shows a test notification
});
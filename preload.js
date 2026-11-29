const { contextBridge, ipcRenderer } = require('electron');

// Exposing the config to the rest of the program
contextBridge.exposeInMainWorld('config', {
    get: () => ipcRenderer.invoke('config:get'),
});
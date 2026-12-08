// Exposes a small, explicit API to the renderer. No Node access in the page.
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('desktop', {
  loadData: () => ipcRenderer.invoke('data:load'),
  saveData: (data) => ipcRenderer.invoke('data:save', data),
  savePdf: (html, fileName, open) => ipcRenderer.invoke('pdf:save', { html, fileName, open }),
  showInFolder: (filePath) => ipcRenderer.invoke('pdf:show', filePath),
  exportBackup: (data) => ipcRenderer.invoke('backup:export', data),
  importBackup: () => ipcRenderer.invoke('backup:import'),
  dataPath: () => ipcRenderer.invoke('app:dataPath'),
  appVersion: () => ipcRenderer.invoke('app:version'),
  updates: {
    get: () => ipcRenderer.invoke('update:get'),
    check: () => ipcRenderer.invoke('update:check'),
    install: () => ipcRenderer.invoke('update:install'),
    download: () => ipcRenderer.invoke('update:download'),
    openReleases: () => ipcRenderer.invoke('update:releases'),
    onStatus: (callback) => {
      const listener = (_event, status) => callback(status);
      ipcRenderer.on('update:status', listener);
      return () => ipcRenderer.removeListener('update:status', listener);
    },
  },
});

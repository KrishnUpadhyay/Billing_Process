const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  isElectron: true,
  selectBackupFolder: () => ipcRenderer.invoke('select-backup-folder')
});

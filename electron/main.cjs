const { app, BrowserWindow, dialog, ipcMain } = require('electron');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

let mainWindow = null;
let serverHandle = null;
const PORT = 47821;

async function startBackend() {
  const serverUrl = pathToFileURL(path.resolve(__dirname, '../server/index.js')).href;
  const { createServer } = await import(serverUrl);
  serverHandle = createServer({ port: PORT });
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1360,
    height: 860,
    minWidth: 960,
    minHeight: 640,
    title: 'માઁ મેલડી ગૃહ ઉદ્યોગ | Maa Meldi Billing',
    icon: path.resolve(__dirname, '../build/icon.ico'),
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  const devUrl = process.env.VITE_DEV_SERVER_URL;
  if (devUrl) {
    mainWindow.loadURL(devUrl);
  } else {
    mainWindow.loadURL(`http://127.0.0.1:${PORT}`);
  }
}

ipcMain.handle('select-backup-folder', async () => {
  const res = await dialog.showOpenDialog(mainWindow, {
    properties: ['openDirectory', 'createDirectory'],
    title: 'Select Backup Folder (Another Drive or USB)'
  });
  if (res.canceled || !res.filePaths.length) return null;
  return res.filePaths[0];
});

app.whenReady().then(async () => {
  await startBackend();
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

app.on('will-quit', () => {
  if (serverHandle && typeof serverHandle.close === 'function') {
    serverHandle.close();
  }
});

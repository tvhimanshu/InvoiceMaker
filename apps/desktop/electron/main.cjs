// Electron main process: window, local data file, PDF export, backups.
const { app, BrowserWindow, dialog, ipcMain, shell, Menu } = require('electron');
const fs = require('node:fs');
const fsp = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const { setupUpdater } = require('./updater.cjs');

const DEV_URL = process.env.VITE_DEV_SERVER_URL;
const dataFile = () => path.join(app.getPath('userData'), 'invoicemaker-data.json');
let mainWindow = null;
let lastPdfDir = null;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 1000,
    minHeight: 680,
    title: 'Invoice Maker',
    backgroundColor: '#f4f6f8',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  // Never navigate the app window away; open real links in the browser.
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  mainWindow.webContents.on('will-navigate', (event, url) => {
    if (DEV_URL && url.startsWith(DEV_URL)) return;
    event.preventDefault();
  });

  // The editor blocks unload while there are unsaved changes. Electron cancels
  // the close silently in that case, so ask the user instead.
  mainWindow.webContents.on('will-prevent-unload', (event) => {
    const choice = dialog.showMessageBoxSync(mainWindow, {
      type: 'warning',
      buttons: ['Close without saving', 'Cancel'],
      defaultId: 1,
      cancelId: 1,
      title: 'Unsaved changes',
      message: 'This invoice has unsaved changes.',
      detail: 'If you close now, the changes will be lost.',
    });
    if (choice === 0) event.preventDefault(); // preventDefault here = allow the unload
  });
  mainWindow.on('closed', () => { mainWindow = null; });

  if (DEV_URL) mainWindow.loadURL(DEV_URL);
  else mainWindow.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
}

/** Write to a temp file then rename, so a crash never leaves a half-written data file. */
async function writeFileAtomic(file, contents) {
  await fsp.mkdir(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  await fsp.writeFile(tmp, contents, 'utf8');
  await fsp.rename(tmp, file);
}

ipcMain.handle('data:load', async () => {
  try {
    return JSON.parse(await fsp.readFile(dataFile(), 'utf8'));
  } catch (err) {
    if (err.code === 'ENOENT') return null;
    // Keep the unreadable file aside instead of overwriting it.
    const broken = `${dataFile()}.broken-${Date.now()}`;
    try { fs.copyFileSync(dataFile(), broken); } catch {}
    return null;
  }
});

ipcMain.handle('data:save', async (_event, data) => {
  const file = dataFile();
  // Keep one previous copy as a safety net.
  try { fs.copyFileSync(file, `${file}.bak`); } catch {}
  await writeFileAtomic(file, JSON.stringify(data, null, 2));
  return true;
});

/** Renders the invoice HTML in a hidden window and returns PDF bytes. */
async function htmlToPdf(html) {
  const tmpHtml = path.join(os.tmpdir(), `invoicemaker-${Date.now()}-${Math.random().toString(36).slice(2)}.html`);
  await fsp.writeFile(tmpHtml, html, 'utf8');
  const win = new BrowserWindow({
    show: false,
    webPreferences: { sandbox: true, javascript: false, contextIsolation: true, nodeIntegration: false },
  });
  try {
    await win.loadFile(tmpHtml);
    return await win.webContents.printToPDF({
      pageSize: 'A4',
      printBackground: true,
      preferCSSPageSize: true,
      margins: { top: 0, bottom: 0, left: 0, right: 0 },
    });
  } finally {
    win.destroy();
    fsp.unlink(tmpHtml).catch(() => {});
  }
}

ipcMain.handle('pdf:save', async (_event, { html, fileName, open }) => {
  const dir = lastPdfDir || app.getPath('documents');
  const { canceled, filePath } = await dialog.showSaveDialog(mainWindow, {
    title: 'Save invoice PDF',
    defaultPath: path.join(dir, fileName),
    filters: [{ name: 'PDF', extensions: ['pdf'] }],
  });
  if (canceled || !filePath) return { saved: false };
  const pdf = await htmlToPdf(html);
  await fsp.writeFile(filePath, pdf);
  lastPdfDir = path.dirname(filePath);
  if (open) await shell.openPath(filePath);
  return { saved: true, filePath };
});

ipcMain.handle('pdf:show', async (_event, filePath) => {
  shell.showItemInFolder(filePath);
});

ipcMain.handle('backup:export', async (_event, data) => {
  const stamp = new Date().toISOString().slice(0, 10);
  const { canceled, filePath } = await dialog.showSaveDialog(mainWindow, {
    title: 'Export backup',
    defaultPath: path.join(app.getPath('documents'), `invoicemaker-backup-${stamp}.json`),
    filters: [{ name: 'JSON', extensions: ['json'] }],
  });
  if (canceled || !filePath) return false;
  await writeFileAtomic(filePath, JSON.stringify(data, null, 2));
  return true;
});

ipcMain.handle('backup:import', async () => {
  const { canceled, filePaths } = await dialog.showOpenDialog(mainWindow, {
    title: 'Import backup',
    properties: ['openFile'],
    filters: [{ name: 'JSON', extensions: ['json'] }],
  });
  if (canceled || !filePaths[0]) return null;
  return JSON.parse(await fsp.readFile(filePaths[0], 'utf8'));
});

ipcMain.handle('app:dataPath', () => dataFile());
ipcMain.handle('app:version', () => app.getVersion());

app.whenReady().then(() => {
  if (process.platform !== 'darwin') Menu.setApplicationMenu(null);
  createWindow();
  setupUpdater(() => mainWindow);
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

// Single-window app: closing the window quits on every OS, including macOS.
app.on('window-all-closed', () => app.quit());

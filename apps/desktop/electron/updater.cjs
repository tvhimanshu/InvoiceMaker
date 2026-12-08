// Update checks for the desktop app.
//
// - Installed Windows app (NSIS) and Linux AppImage: electron-updater downloads the new version
//   in the background, then the user clicks "Restart to update".
// - macOS (unsigned, so Squirrel.Mac cannot install) and the Windows portable .exe: we read the
//   release's latest.json and offer a Download button that opens the new installer in the browser.
//
// Checks need internet; when offline they fail quietly and the app keeps working.
const { app, ipcMain, net, shell } = require('electron');

const REPO = { owner: 'tvhimanshu', repo: 'InvoiceMaker' };
const MANIFEST_URL = process.env.INVOICEMAKER_UPDATE_URL || `https://github.com/${REPO.owner}/${REPO.repo}/releases/latest/download/latest.json`;
const RELEASES_URL = `https://github.com/${REPO.owner}/${REPO.repo}/releases/latest`;
const FIRST_CHECK_MS = 8000;
const CHECK_EVERY_MS = 6 * 60 * 60 * 1000;

function platformKey() {
  if (process.platform === 'win32') return process.env.PORTABLE_EXECUTABLE_DIR ? 'winPortable' : 'win';
  if (process.platform === 'darwin') return process.arch === 'arm64' ? 'macArm64' : 'macX64';
  return 'linux';
}

/** 'auto' = electron-updater installs it; 'manual' = we link to the download. */
function updateMode() {
  if (process.env.INVOICEMAKER_UPDATE_URL) return 'manual'; // local testing against a fake feed
  if (!app.isPackaged) return 'off';
  if (process.platform === 'win32' && !process.env.PORTABLE_EXECUTABLE_DIR) return 'auto';
  if (process.platform === 'linux' && process.env.APPIMAGE) return 'auto';
  return 'manual';
}

function compareVersions(a, b) {
  const p = (v) => String(v).replace(/^v/i, '').split(/[-+]/)[0].split('.').map((n) => parseInt(n, 10) || 0);
  const x = p(a), y = p(b);
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    const d = (x[i] || 0) - (y[i] || 0);
    if (d) return d > 0 ? 1 : -1;
  }
  return 0;
}

function notesText(notes) {
  if (!notes) return '';
  if (Array.isArray(notes)) return notes.map((n) => n.note || '').join('\n');
  // GitHub release bodies arrive as HTML from electron-updater; keep the text only.
  return String(notes).replace(/<li>/gi, '• ').replace(/<br\s*\/?>|<\/(p|li|h\d)>/gi, '\n').replace(/<[^>]+>/g, '').replace(/\n{3,}/g, '\n\n').trim();
}

function setupUpdater(getWindow) {
  const mode = updateMode();
  let status = { state: 'idle', mode, current: app.getVersion() };
  let checking = null;
  let autoUpdater = null;

  const send = (patch) => {
    status = { ...status, ...patch, mode, current: app.getVersion() };
    const win = getWindow();
    if (win && !win.isDestroyed()) win.webContents.send('update:status', status);
  };

  if (mode === 'auto') {
    ({ autoUpdater } = require('electron-updater'));
    autoUpdater.autoDownload = true;
    autoUpdater.autoInstallOnAppQuit = true;
    autoUpdater.on('checking-for-update', () => send({ state: 'checking', error: undefined }));
    autoUpdater.on('update-not-available', () => send({ state: 'none', checkedAt: new Date().toISOString() }));
    autoUpdater.on('update-available', (info) => send({ state: 'downloading', version: info.version, notes: notesText(info.releaseNotes), percent: 0 }));
    autoUpdater.on('download-progress', (p) => send({ state: 'downloading', percent: Math.round(p.percent) }));
    autoUpdater.on('update-downloaded', (info) => send({ state: 'ready', version: info.version, notes: notesText(info.releaseNotes) || status.notes, checkedAt: new Date().toISOString() }));
    autoUpdater.on('error', (err) => {
      // A repository with no release yet is not an error for the user.
      if (/404|No published versions|Cannot find latest/i.test(String(err && err.message))) send({ state: 'none', checkedAt: new Date().toISOString() });
      else send({ state: 'error', error: friendlyError(err) });
    });
  }

  async function checkManual() {
    send({ state: 'checking', error: undefined });
    try {
      const res = await net.fetch(MANIFEST_URL, { cache: 'no-store' });
      if (res.status === 404) return send({ state: 'none', checkedAt: new Date().toISOString() }); // no release published yet
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const m = await res.json();
      const url = m && m.files && m.files[platformKey()];
      if (m && typeof m.version === 'string' && compareVersions(m.version, app.getVersion()) > 0 && typeof url === 'string' && /^https?:\/\//.test(url)) {
        send({ state: 'available', version: m.version.replace(/^v/i, ''), notes: typeof m.notes === 'string' ? m.notes : '', url, checkedAt: new Date().toISOString() });
      } else {
        send({ state: 'none', checkedAt: new Date().toISOString() });
      }
    } catch (err) {
      send({ state: 'error', error: friendlyError(err) });
    }
  }

  async function check() {
    if (mode === 'off') return status;
    if (status.state === 'downloading' || status.state === 'ready') return status;
    if (!checking) {
      checking = (mode === 'auto' ? autoUpdater.checkForUpdates().catch((err) => send({ state: 'error', error: friendlyError(err) })) : checkManual())
        .finally(() => { checking = null; });
    }
    await checking;
    return status;
  }

  ipcMain.handle('update:get', () => status);
  ipcMain.handle('update:check', () => check());
  ipcMain.handle('update:install', () => {
    if (mode === 'auto' && status.state === 'ready') {
      // Let the window close normally first so the unsaved-changes prompt can run.
      setImmediate(() => autoUpdater.quitAndInstall(false, true));
      return true;
    }
    return false;
  });
  ipcMain.handle('update:download', () => {
    const url = status.url && /^https:\/\//.test(status.url) ? status.url : RELEASES_URL;
    shell.openExternal(url);
    return true;
  });
  ipcMain.handle('update:releases', () => shell.openExternal(RELEASES_URL));

  if (mode !== 'off') {
    setTimeout(check, FIRST_CHECK_MS);
    setInterval(check, CHECK_EVERY_MS).unref?.();
  }
}

function friendlyError(err) {
  const msg = String((err && err.message) || err || '');
  if (/ENOTFOUND|ERR_INTERNET_DISCONNECTED|ERR_NAME_NOT_RESOLVED|ECONNREFUSED|ETIMEDOUT|net::/i.test(msg)) return 'No internet connection. The app will check again later.';
  if (/404|Cannot find latest|No published versions/i.test(msg)) return 'No release has been published yet.';
  return msg.split('\n')[0].slice(0, 200) || 'Update check failed.';
}

module.exports = { setupUpdater };

import { useEffect, useState } from 'react';
import type { UpdateStatus } from './api';

const OFF: UpdateStatus = { state: 'idle', mode: 'off', current: '' };

/** Live update status from the main process. */
export function useUpdates() {
  const [status, setStatus] = useState<UpdateStatus>(OFF);
  useEffect(() => {
    const bridge = window.desktop?.updates;
    if (!bridge) return;
    bridge.get().then(setStatus);
    return bridge.onStatus(setStatus);
  }, []);
  return {
    status,
    check: () => window.desktop?.updates.check(),
    install: () => window.desktop?.updates.install(),
    download: () => window.desktop?.updates.download(),
    openReleases: () => window.desktop?.updates.openReleases(),
  };
}

/** Small card in the sidebar, shown only when there is something to act on. */
export function UpdateBanner({ updates, onDetails }: { updates: ReturnType<typeof useUpdates>; onDetails(): void }) {
  const { status } = updates;
  if (status.state === 'available') {
    return (
      <div className="update-card">
        <strong>Version {status.version} is available</strong>
        <span>You have {status.current}.</span>
        <div className="update-actions">
          <button className="btn small primary" onClick={updates.download}>Download</button>
          <button className="link small" onClick={onDetails}>What’s new</button>
        </div>
      </div>
    );
  }
  if (status.state === 'downloading') {
    return (
      <div className="update-card">
        <strong>Downloading {status.version}…</strong>
        <div className="update-bar"><span style={{ width: `${status.percent ?? 0}%` }} /></div>
      </div>
    );
  }
  if (status.state === 'ready') {
    return (
      <div className="update-card">
        <strong>Version {status.version} is ready</strong>
        <span>Restart to finish updating. Your invoices are kept.</span>
        <div className="update-actions">
          <button className="btn small primary" onClick={updates.install}>Restart now</button>
          <button className="link small" onClick={onDetails}>What’s new</button>
        </div>
      </div>
    );
  }
  return null;
}

/** "App updates" section for the Settings page. */
export function UpdatesSettings({ updates }: { updates: ReturnType<typeof useUpdates> }) {
  const { status } = updates;
  const when = status.checkedAt ? new Date(status.checkedAt).toLocaleString() : null;
  const line = (() => {
    switch (status.state) {
      case 'checking': return 'Checking for updates…';
      case 'none': return `You have the latest version.${when ? ` Checked ${when}.` : ''}`;
      case 'available': return `Version ${status.version} is available.`;
      case 'downloading': return `Downloading version ${status.version}… ${status.percent ?? 0}%`;
      case 'ready': return `Version ${status.version} is downloaded. Restart to install it.`;
      case 'error': return status.error ?? 'Update check failed.';
      default: return status.mode === 'off' ? 'Updates are checked in the installed app only.' : 'The app checks for updates automatically when it is online.';
    }
  })();
  return (
    <section className="card">
      <header className="card-head">
        <h2>App updates</h2>
        <span className="muted">Version {status.current || '—'}</span>
      </header>
      <div className="updates-body">
        <p className={status.state === 'error' ? 'warn-text' : status.state === 'available' || status.state === 'ready' ? 'strong' : 'muted'}>{line}</p>
        {status.notes && (status.state === 'available' || status.state === 'downloading' || status.state === 'ready') && (
          <pre className="update-notes">{status.notes}</pre>
        )}
        <div className="actions" style={{ marginLeft: 0 }}>
          {status.state === 'available' && <button className="btn primary" onClick={updates.download}>Download version {status.version}</button>}
          {status.state === 'ready' && <button className="btn primary" onClick={updates.install}>Restart and update</button>}
          <button className="btn" disabled={status.mode === 'off' || status.state === 'checking' || status.state === 'downloading'} onClick={updates.check}>Check for updates</button>
          <button className="link small" onClick={updates.openReleases}>All releases</button>
        </div>
        {status.mode === 'manual' && status.state === 'available' && (
          <p className="muted small-text">
            Open the downloaded file and replace the old app. On Mac, drag Invoice Maker into Applications and choose Replace. Your invoices and settings stay on this computer.
          </p>
        )}
      </div>
    </section>
  );
}

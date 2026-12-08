import { normalizeData, type AppData } from '@invoicemaker/core';

interface DesktopBridge {
  loadData(): Promise<unknown>;
  saveData(data: AppData): Promise<boolean>;
  savePdf(html: string, fileName: string, open: boolean): Promise<{ saved: boolean; filePath?: string }>;
  showInFolder(filePath: string): Promise<void>;
  exportBackup(data: AppData): Promise<boolean>;
  importBackup(): Promise<unknown>;
  dataPath(): Promise<string>;
  appVersion(): Promise<string>;
  updates: {
    get(): Promise<UpdateStatus>;
    check(): Promise<UpdateStatus>;
    install(): Promise<boolean>;
    download(): Promise<boolean>;
    openReleases(): Promise<void>;
    onStatus(callback: (status: UpdateStatus) => void): () => void;
  };
}

export interface UpdateStatus {
  state: 'idle' | 'checking' | 'none' | 'available' | 'downloading' | 'ready' | 'error';
  /** auto = installs itself (Windows installer, AppImage); manual = download link (Mac, portable); off = development build */
  mode: 'auto' | 'manual' | 'off';
  current: string;
  version?: string;
  notes?: string;
  percent?: number;
  url?: string;
  error?: string;
  checkedAt?: string;
}

declare global {
  interface Window {
    desktop?: DesktopBridge;
  }
}

const LS_KEY = 'invoicemaker-data';

/**
 * Runs inside Electron through the preload bridge. When the renderer is opened in a
 * plain browser (vite only), falls back to localStorage and the print dialog.
 */
export const api = {
  isDesktop: () => Boolean(window.desktop),

  async load(): Promise<AppData> {
    if (window.desktop) return normalizeData(await window.desktop.loadData());
    const raw = localStorage.getItem(LS_KEY);
    return normalizeData(raw ? JSON.parse(raw) : null);
  },

  async save(data: AppData): Promise<void> {
    if (window.desktop) await window.desktop.saveData(data);
    else localStorage.setItem(LS_KEY, JSON.stringify(data));
  },

  async savePdf(html: string, fileName: string, open = true) {
    if (window.desktop) return window.desktop.savePdf(html, fileName, open);
    const w = window.open('', '_blank');
    if (w) {
      w.document.write(html);
      w.document.close();
      w.focus();
      w.print();
    }
    return { saved: false };
  },

  showInFolder: (filePath: string) => window.desktop?.showInFolder(filePath),
  exportBackup: async (data: AppData) => (window.desktop ? window.desktop.exportBackup(data) : false),
  importBackup: async () => (window.desktop ? window.desktop.importBackup() : null),
  dataPath: async () => (window.desktop ? window.desktop.dataPath() : 'browser localStorage'),
};

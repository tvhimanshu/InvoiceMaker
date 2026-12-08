import { File, Paths } from 'expo-file-system';
import { normalizeData, type AppData } from '@invoicemaker/core';

const FILE_NAME = 'invoicemaker-data.json';

/** All app data lives in one JSON file in the app's private documents folder (offline). */
export async function loadData(): Promise<AppData> {
  const file = new File(Paths.document, FILE_NAME);
  if (!file.exists) return normalizeData(null);
  try {
    return normalizeData(JSON.parse(await file.text()));
  } catch {
    // Keep the unreadable file aside rather than overwrite it.
    try { file.copySync(new File(Paths.document, `${FILE_NAME}.broken-${Date.now()}`)); } catch {}
    return normalizeData(null);
  }
}

export async function saveData(data: AppData): Promise<void> {
  const tmp = new File(Paths.document, `${FILE_NAME}.tmp`);
  if (tmp.exists) tmp.delete();
  tmp.create();
  tmp.writeSync(JSON.stringify(data));
  const target = new File(Paths.document, FILE_NAME);
  if (target.exists) target.delete();
  tmp.moveSync(target);
}

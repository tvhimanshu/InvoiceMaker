// In-app updates for the Android APK (installed outside the Play Store).
//
// The app reads latest.json from the newest GitHub release. When it lists a newer version,
// the user can download the APK here; Android then shows its own "Install update?" screen.
// The update keeps all invoices because it is signed with the same key as the installed app.
import { Linking, Platform } from 'react-native';
import Constants from 'expo-constants';
import { File, Paths } from 'expo-file-system';
import { getContentUriAsync } from 'expo-file-system/legacy';
import { startActivityAsync } from 'expo-intent-launcher';
import { LATEST_MANIFEST_URL, availableUpdate, parseManifest } from '@invoicemaker/core';

export interface MobileUpdate {
  version: string;
  notes: string;
  url: string;
}

export const currentVersion = (): string => Constants.expoConfig?.version ?? '0.0.0';

const CHECK_EVERY_MS = 6 * 60 * 60 * 1000;
let lastCheck = 0;
let lastResult: MobileUpdate | null = null;

/**
 * Returns the newer version for this device, or null. Network problems resolve to null
 * (the app is offline-first) unless `throwOnError` is set for a manual "Check now".
 */
export async function checkForUpdate({ force = false, throwOnError = false } = {}): Promise<MobileUpdate | null> {
  if (Platform.OS !== 'android') return null;
  if (!force && Date.now() - lastCheck < CHECK_EVERY_MS) return lastResult;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  try {
    const res = await fetch(LATEST_MANIFEST_URL, { signal: controller.signal, headers: { 'Cache-Control': 'no-cache' } });
    lastCheck = Date.now();
    if (res.status === 404) return (lastResult = null); // nothing published yet
    if (!res.ok) throw new Error(`Update server answered ${res.status}`);
    lastResult = availableUpdate(parseManifest(await res.json()), currentVersion(), 'android');
    return lastResult;
  } catch (e) {
    if (throwOnError) throw new Error((e as Error).name === 'AbortError' ? 'No internet connection.' : String((e as Error).message || e));
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/** Downloads the APK into the cache and opens Android's installer. */
export async function downloadAndInstall(update: MobileUpdate, onProgress: (fraction: number) => void): Promise<void> {
  const target = new File(Paths.cache, `InvoiceMaker-${update.version}.apk`);
  if (target.exists) target.delete();
  const file = await File.downloadFileAsync(update.url, target, {
    idempotent: true,
    onProgress: ({ bytesWritten, totalBytes }) => totalBytes > 0 && onProgress(bytesWritten / totalBytes),
  });
  onProgress(1);
  const contentUri = await getContentUriAsync(file.uri);
  try {
    await startActivityAsync('android.intent.action.VIEW', {
      data: contentUri,
      type: 'application/vnd.android.package-archive',
      flags: 1, // FLAG_GRANT_READ_URI_PERMISSION
    });
  } catch {
    // Some phones block opening the installer from an app: fall back to the browser download.
    await Linking.openURL(update.url);
  }
}

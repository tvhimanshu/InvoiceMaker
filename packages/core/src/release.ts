/**
 * Update feed shared by the desktop and mobile apps.
 *
 * Every GitHub release carries a `latest.json` asset (written by scripts/release.mjs).
 * GitHub serves the newest release's copy at a fixed URL, so the apps only need this one address.
 */
export const UPDATE_REPO = { owner: 'tvhimanshu', repo: 'InvoiceMaker' };

export const LATEST_MANIFEST_URL = `https://github.com/${UPDATE_REPO.owner}/${UPDATE_REPO.repo}/releases/latest/download/latest.json`;
export const RELEASES_PAGE_URL = `https://github.com/${UPDATE_REPO.owner}/${UPDATE_REPO.repo}/releases/latest`;

export type UpdatePlatform = 'win' | 'winPortable' | 'macX64' | 'macArm64' | 'linux' | 'android';

export interface UpdateManifest {
  version: string;
  /** ISO date of the release. */
  date: string;
  /** Plain-text "what's new", one change per line. */
  notes: string;
  /** Absolute download URL per platform. A platform without a file is not offered the update. */
  files: Partial<Record<UpdatePlatform, string>>;
}

/** Splits "1.2.10" into [1, 2, 10]; ignores a leading "v" and any "-beta" style suffix. */
function parts(version: string): number[] {
  return version.trim().replace(/^v/i, '').split(/[-+]/)[0].split('.').map((p) => parseInt(p, 10) || 0);
}

/** 1 if a is newer, -1 if older, 0 if the same. */
export function compareVersions(a: string, b: string): number {
  const x = parts(a), y = parts(b);
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    const d = (x[i] ?? 0) - (y[i] ?? 0);
    if (d) return d > 0 ? 1 : -1;
  }
  return 0;
}

/** Validates the downloaded JSON; returns null when it is not a usable manifest. */
export function parseManifest(raw: unknown): UpdateManifest | null {
  if (!raw || typeof raw !== 'object') return null;
  const m = raw as Record<string, unknown>;
  if (typeof m.version !== 'string' || !/^\d+(\.\d+)*$/.test(m.version.replace(/^v/i, '').split(/[-+]/)[0])) return null;
  const files: Partial<Record<UpdatePlatform, string>> = {};
  if (m.files && typeof m.files === 'object') {
    for (const [k, v] of Object.entries(m.files as Record<string, unknown>)) {
      if (typeof v === 'string' && /^https?:\/\//.test(v)) files[k as UpdatePlatform] = v;
    }
  }
  return {
    version: m.version.replace(/^v/i, ''),
    date: typeof m.date === 'string' ? m.date : '',
    notes: typeof m.notes === 'string' ? m.notes : '',
    files,
  };
}

/** The download for this platform when the manifest is newer than the running version, else null. */
export function availableUpdate(manifest: UpdateManifest | null, currentVersion: string, platform: UpdatePlatform): { version: string; notes: string; url: string } | null {
  if (!manifest || compareVersions(manifest.version, currentVersion) <= 0) return null;
  const url = manifest.files[platform];
  return url ? { version: manifest.version, notes: manifest.notes, url } : null;
}

import type { DateFormat } from './types';

const pad = (n: number) => String(n).padStart(2, '0');

/** Local date as yyyy-mm-dd */
export function todayIso(now: Date = new Date()): string {
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export function isoToDate(iso: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return null;
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
}

export function dateToIso(date: Date): string {
  return todayIso(date);
}

/** "2026-12-07" → "07/12/2026" or "12/07/2026" */
export function formatDate(iso: string, format: DateFormat): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return iso;
  const [, y, mo, d] = m;
  return format === 'dd/mm/yyyy' ? `${d}/${mo}/${y}` : `${mo}/${d}/${y}`;
}

import { CURRENCIES } from './currency';
import type { CurrencyCode } from './types';

const ONES = [
  '', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten',
  'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen',
];
const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

function below100(n: number): string {
  if (n < 20) return ONES[n];
  const t = TENS[Math.floor(n / 10)];
  const o = ONES[n % 10];
  return o ? `${t} ${o}` : t;
}

function below1000(n: number): string {
  const h = Math.floor(n / 100);
  const r = n % 100;
  const parts: string[] = [];
  if (h) parts.push(`${ONES[h]} Hundred`);
  if (r) parts.push(below100(r));
  return parts.join(' ');
}

/** 12,34,56,789 → "Twelve Crore Thirty Four Lakh Fifty Six Thousand Seven Hundred Eighty Nine" */
function indianWords(n: number): string {
  if (n === 0) return 'Zero';
  const parts: string[] = [];
  const crore = Math.floor(n / 10_000_000);
  n %= 10_000_000;
  const lakh = Math.floor(n / 100_000);
  n %= 100_000;
  const thousand = Math.floor(n / 1000);
  n %= 1000;
  // Crore can exceed 99 (e.g. 1,000 crore), so it is spelled out recursively.
  if (crore) parts.push(`${crore >= 100 ? indianWords(crore) : below100(crore)} Crore`);
  if (lakh) parts.push(`${below100(lakh)} Lakh`);
  if (thousand) parts.push(`${below100(thousand)} Thousand`);
  if (n) parts.push(below1000(n));
  return parts.join(' ');
}

function internationalWords(n: number): string {
  if (n === 0) return 'Zero';
  const scales = ['', 'Thousand', 'Million', 'Billion', 'Trillion'];
  const parts: string[] = [];
  let i = 0;
  while (n > 0 && i < scales.length) {
    const chunk = n % 1000;
    if (chunk) parts.unshift(scales[i] ? `${below1000(chunk)} ${scales[i]}` : below1000(chunk));
    n = Math.floor(n / 1000);
    i++;
  }
  return parts.join(' ');
}

export function numberToWords(n: number, system: 'indian' | 'international' = 'indian'): string {
  const whole = Math.floor(Math.abs(n));
  return system === 'indian' ? indianWords(whole) : internationalWords(whole);
}

/**
 * Minor units → "Fifteen Thousand Rupees and Fifty Paise Only"
 * (same word order as the old site: "<number> <currency> only").
 */
export function amountInWords(minor: number, currency: CurrencyCode): string {
  const info = CURRENCIES[currency];
  const abs = Math.abs(Math.round(minor));
  const major = Math.floor(abs / 100);
  const fraction = abs % 100;
  let text = `${numberToWords(major, info.system)} ${info.major}`;
  if (fraction) text += ` and ${below100(fraction)} ${info.minor}`;
  return `${text} Only`;
}

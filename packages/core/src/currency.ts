import type { CurrencyCode } from './types';

export interface CurrencyInfo {
  code: CurrencyCode;
  label: string;
  symbol: string;
  /** Used in "amount in words", e.g. "US Dollars" */
  major: string;
  minor: string;
  /** Indian (lakh/crore) or international (million/billion) grouping */
  system: 'indian' | 'international';
  locale: string;
}

export const CURRENCIES: Record<CurrencyCode, CurrencyInfo> = {
  INR: { code: 'INR', label: 'Indian Rupee', symbol: '₹', major: 'Rupees', minor: 'Paise', system: 'indian', locale: 'en-IN' },
  USD: { code: 'USD', label: 'US Dollar', symbol: 'US$', major: 'US Dollars', minor: 'Cents', system: 'international', locale: 'en-US' },
  CAD: { code: 'CAD', label: 'Canadian Dollar', symbol: 'CA$', major: 'Canadian Dollars', minor: 'Cents', system: 'international', locale: 'en-US' },
  NZD: { code: 'NZD', label: 'NZ Dollar', symbol: 'NZ$', major: 'New Zealand Dollars', minor: 'Cents', system: 'international', locale: 'en-US' },
};

export const CURRENCY_CODES = Object.keys(CURRENCIES) as CurrencyCode[];

/** Groups an integer string with Indian (12,34,567) or international (1,234,567) separators. */
function group(intPart: string, system: 'indian' | 'international'): string {
  if (system === 'international' || intPart.length <= 3) {
    return intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }
  const last3 = intPart.slice(-3);
  const rest = intPart.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ',');
  return `${rest},${last3}`;
}

/** Formats minor units (paise/cents) as "12,34,567.00" — no symbol. */
export function formatMoney(minor: number, currency: CurrencyCode): string {
  const negative = minor < 0;
  const abs = Math.abs(Math.round(minor));
  const intPart = Math.floor(abs / 100).toString();
  const frac = (abs % 100).toString().padStart(2, '0');
  return `${negative ? '-' : ''}${group(intPart, CURRENCIES[currency].system)}.${frac}`;
}

/** Formats with currency symbol, e.g. "₹ 12,34,567.00" */
export function formatMoneyWithSymbol(minor: number, currency: CurrencyCode): string {
  return `${CURRENCIES[currency].symbol} ${formatMoney(minor, currency)}`;
}

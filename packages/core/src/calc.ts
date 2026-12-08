import { amountInWords } from './words';
import type { Invoice, InvoiceTotals } from './types';

/** "1,50,000.5" → 15000050 (minor units). Empty or invalid → 0. */
export function parseAmount(text: string | number | undefined | null): number {
  if (text === undefined || text === null) return 0;
  const cleaned = String(text).replace(/[,\s]/g, '');
  if (cleaned === '' || cleaned === '.' || cleaned === '-') return 0;
  const value = Number(cleaned);
  if (!Number.isFinite(value)) return 0;
  return Math.round(value * 100);
}

/** "18" → 18, "" → 0 */
export function parsePercent(text: string | undefined | null): number {
  const value = Number(String(text ?? '').replace(/[%\s]/g, ''));
  return Number.isFinite(value) && value > 0 ? value : 0;
}

/** Percentage of a minor-unit amount, rounded half-up to the nearest minor unit. */
export function percentOf(minor: number, percent: number): number {
  return Math.round((minor * percent) / 100);
}

/**
 * Same calculation as the old WordPress form:
 *   gross        = sum of project amounts
 *   service fee  = gross × service %
 *   taxable      = gross + service fee
 *   CGST/SGST/IGST = taxable × rate
 *   grand total  = taxable + taxes
 * Differences: decimals are kept (old form used parseInt + Math.ceil), and only the
 * taxes for the selected tax mode are applied.
 */
export function computeTotals(invoice: Invoice): InvoiceTotals {
  const lineAmounts = invoice.items.map((item) => parseAmount(item.amount));
  const gross = lineAmounts.reduce((sum, value) => sum + value, 0);
  const serviceFee = percentOf(gross, parsePercent(invoice.serviceFeePercent));
  const taxable = gross + serviceFee;

  let cgst = 0;
  let sgst = 0;
  let igst = 0;
  if (invoice.taxMode === 'cgst_sgst') {
    cgst = percentOf(taxable, parsePercent(invoice.cgstPercent));
    sgst = percentOf(taxable, parsePercent(invoice.sgstPercent));
  } else if (invoice.taxMode === 'igst') {
    igst = percentOf(taxable, parsePercent(invoice.igstPercent));
  }

  const grandTotal = taxable + cgst + sgst + igst;
  return {
    lineAmounts,
    gross,
    serviceFee,
    taxable,
    cgst,
    sgst,
    igst,
    grandTotal,
    amountInWords: amountInWords(grandTotal, invoice.currency),
  };
}

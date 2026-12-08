import { computeTotals } from './calc';
import { CURRENCIES, formatMoney } from './currency';
import { formatDate } from './dates';
import type { Invoice, Settings } from './types';

export function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** Escapes and keeps line breaks the user typed. */
const multiline = (value: string) => escapeHtml(value).replace(/\r?\n/g, '<br>');

/** Only allow image data URLs into <img src>. */
const safeImage = (dataUrl: string) => (/^data:image\/(png|jpe?g|gif|webp|svg\+xml);base64,[A-Za-z0-9+/=]+$/.test(dataUrl) ? dataUrl : '');

const safeColor = (color: string) => (/^#[0-9a-fA-F]{3,8}$/.test(color) ? color : '#2ebec6');

/**
 * Full HTML document for the invoice PDF (A4). Layout follows the old
 * WordPress/mPDF template in callback.php. Used by both the desktop app
 * (Electron printToPDF) and the mobile app (expo-print), and as the live preview.
 */
export function renderInvoiceHtml(invoice: Invoice, settings: Settings): string {
  const t = computeTotals(invoice);
  const p = settings.profile;
  const cur = invoice.currency;
  const money = (minor: number) => formatMoney(minor, cur);
  const accent = safeColor(p.accentColor);
  const bank = settings.banks.find((b) => b.id === invoice.bankId) ?? settings.banks[0];
  const logo = safeImage(p.logoDataUrl);
  const sign = safeImage(p.signatureDataUrl);

  const items = invoice.items.filter((item, i) => i === 0 || item.description.trim() || item.amount.trim());
  const itemRows = items
    .map(
      (item, i) => `
        <tr>
          <td class="c">${i + 1}</td>
          <td class="particular">${multiline(item.description)}</td>
          <td class="c">${i === 0 ? escapeHtml(invoice.hsn) : ''}</td>
          <td class="r amt">${item.amount.trim() ? money(t.lineAmounts[invoice.items.indexOf(item)]) : ''}</td>
        </tr>`,
    )
    .join('');

  const bankRows = bank
    ? `
      <table class="bankinfo">
        <tr><th colspan="2">${escapeHtml(bank.bankName || bank.label)}</th></tr>
        ${bank.accountName ? `<tr><td>Account Name</td><td>: ${escapeHtml(bank.accountName)}</td></tr>` : ''}
        <tr><td>Branch</td><td>: ${escapeHtml(bank.branch)}</td></tr>
        <tr><td>Account No.</td><td>: ${escapeHtml(bank.accountNo)}</td></tr>
        <tr><td>IFSC</td><td>: ${escapeHtml(bank.ifsc)}</td></tr>
        <tr><td>Swift code</td><td>: ${escapeHtml(bank.swift)}</td></tr>
        ${bank.routingNo ? `<tr><td>Routing No.<br><small>(for USD transaction only)</small></td><td>: ${escapeHtml(bank.routingNo)}</td></tr>` : ''}
      </table>`
    : '';

  const pct = (value: string) => escapeHtml(value.trim() || '0');
  // Each entry is already-safe HTML.
  const terms = [
    escapeHtml(invoice.terms),
    p.jurisdiction ? `All disputes are subject to ${escapeHtml(p.jurisdiction)} Jurisdiction` : '',
    p.financeEmail ? `For discrepancy contact <b>${escapeHtml(p.financeEmail)}</b>` : '',
  ].filter(Boolean);

  return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Invoice ${escapeHtml(invoice.invoiceNo)}</title>
<style>
  @page { size: A4; margin: 0; }
  * { box-sizing: border-box; }
  html, body { margin: 0; padding: 0; }
  body {
    font-family: "Century Gothic", "Helvetica Neue", Helvetica, Arial, sans-serif;
    font-size: 12px; color: #000; background: #fff;
    -webkit-print-color-adjust: exact; print-color-adjust: exact;
  }
  .page { width: 100%; margin: 0 auto; position: relative; padding-bottom: 4mm; }
  table { border-collapse: collapse; }
  .c { text-align: center; } .r { text-align: right; }
  .copy { position: absolute; top: 8px; right: 10px; font-size: 8px; }
  .logo { padding: 30px 30px 12px; min-height: 40px; }
  .logo img { width: 180px; display: block; }
  .logo .name { font-size: 22px; font-weight: bold; color: ${accent}; }
  .band { background: ${accent}; height: 40px; text-align: right; padding-right: 60px; }
  .band span { display: inline-block; background: #fff; color: ${accent}; font-size: 30px; line-height: 40px; padding: 0 22px; letter-spacing: 2px; font-weight: 500; }
  .info { margin: 15px 30px; padding-bottom: 10px; border-bottom: 1px solid #ccc; }
  .info h1 { margin: 0 0 4px; font-size: 16px; }
  .info td { padding: 2px 25px 2px 2px; }
  .info a { color: #000; text-decoration: none; }
  .bill { margin: 0 30px 10px; width: calc(100% - 60px); }
  .bill > tbody > tr > td { vertical-align: top; padding: 0; }
  table.billtable { border: 1px solid ${accent}; }
  table.billtable th { padding: 8px 10px; text-align: left; background: ${accent}; color: #fff; font-size: 15px; }
  table.billtable td, table.billinfo td { padding: 6px 10px; vertical-align: top; }
  table.billtable tr:nth-child(odd) { background: #effafb; }
  table.billinfo { margin-left: auto; }
  table.billinfo th { font-size: 14px; padding: 6px 30px 6px 0; text-align: left; white-space: nowrap; }
  .upper { text-transform: uppercase; }
  .amounts { margin: 1px 30px 10px; }
  .items { border: 1px solid #000; width: 100%; }
  .items th { padding: 9px; text-transform: uppercase; background: ${accent}; color: #fff; font-size: 14px; border: 1px solid #000; }
  .items td { padding: 6px 8px; border-left: 1px solid #000; border-right: 1px solid #000; vertical-align: top; }
  .items td.particular { line-height: 20px; }
  .items td.amt { font-size: 14px; font-weight: bold; white-space: nowrap; }
  .items tr.note td { padding: 10px 8px 6px; font-size: 12px; text-align: center; }
  .totals { width: 100%; }
  .totals td, .totals th { border: 1px solid #000; font-weight: bold; font-size: 13px; padding: 5px 7px; }
  .totals .label { width: 200px; text-align: left; }
  .totals .value { width: 110px; text-align: right; white-space: nowrap; }
  .totals .grand th { border: 1px solid ${accent}; }
  .bottom { width: 100%; margin-top: 1px; }
  .bottom > tbody > tr > td { vertical-align: top; padding: 0; }
  table.bankinfo { border: 1px solid ${accent}; margin-top: 8px; }
  table.bankinfo tr:nth-child(odd) { background: #effafb; }
  table.bankinfo th, table.bankinfo td { padding: 5px 8px; text-align: left; }
  table.bankinfo small { font-size: 9px; }
  .side { width: 310px; margin-left: auto; }
  .terms { margin: 2px 30px; padding-top: 8px; }
  .terms table { width: 100%; }
  .terms td { vertical-align: top; }
  .terms h2 { font-size: 16px; margin: 0 0 6px; }
  .terms p { margin: 5px 0; position: relative; padding-left: 20px; line-height: 18px; }
  .terms p:before { content: ""; width: 6px; height: 6px; background: ${accent}; position: absolute; border-radius: 50%; left: 4px; top: 6px; }
  .for { text-align: center; font-weight: bold; font-size: 14px; }
  .sign { text-align: center; padding-top: 5px; height: 80px; vertical-align: middle !important; }
  .sign img { max-width: 200px; max-height: 80px; }
  .thanks { color: ${accent}; text-transform: uppercase; font-size: 15px; margin: 10px 0; }
  .rule { height: 6px; background: ${accent}; margin: 6px 0 0; border-top: 2px solid #fff; box-shadow: 0 -2px 0 ${accent}; }
  .foot { margin: 0 30px; width: calc(100% - 60px); }
  .foot td { padding: 6px 0; vertical-align: top; }
  .foot .sig { text-align: center; font-weight: bold; font-size: 14px; padding-right: 40px; white-space: nowrap; }
  tr { page-break-inside: avoid; }
</style>
</head>
<body>
<div class="page">
  <div class="copy">Original for recipient.</div>
  <div class="logo">${logo ? `<img src="${logo}" alt="">` : `<div class="name">${escapeHtml(p.name)}</div>`}</div>
  <div class="band"><span>INVOICE</span></div>

  <div class="info">
    <h1>${escapeHtml(p.name)}</h1>
    <table>
      <tr>
        ${p.cin ? `<td>CIN</td><td>: ${escapeHtml(p.cin)}</td>` : ''}
        ${p.gstin ? `<td>GSTIN</td><td>: ${escapeHtml(p.gstin)}</td>` : ''}
      </tr>
      ${p.website ? `<tr><td>Website</td><td>: ${escapeHtml(p.website)}</td></tr>` : ''}
    </table>
  </div>

  <table class="bill"><tr>
    <td>
      <table class="billtable">
        <tr><th colspan="2">Bill To</th></tr>
        <tr><td>Company</td><td>: ${escapeHtml(invoice.client.company)}</td></tr>
        <tr><td>Address</td><td>: ${multiline(invoice.client.address)}</td></tr>
        <tr><td>GST Number</td><td>: ${escapeHtml(invoice.client.gstin)}</td></tr>
        <tr><td>Client</td><td>: ${escapeHtml(invoice.client.contactName)}</td></tr>
      </table>
    </td>
    <td>
      <table class="billinfo">
        <tr><th>Invoice No.</th><td class="upper">${escapeHtml(invoice.invoiceNo)}</td></tr>
        <tr><th>Ref No.</th><td class="upper">${escapeHtml(invoice.refNo)}</td></tr>
        <tr><th>Date</th><td>${escapeHtml(formatDate(invoice.date, invoice.dateFormat))}</td></tr>
        <tr><th>Mode</th><td>${escapeHtml(invoice.paymentMode)}</td></tr>
        <tr><th>LUT No.</th><td>${invoice.lut && p.lutNo.trim() ? escapeHtml(p.lutNo) : 'NA'}</td></tr>
      </table>
    </td>
  </tr></table>

  <div class="amounts">
    <table class="items">
      <tr>
        <th class="c" style="width:50px">S.No.</th>
        <th>Particular</th>
        <th style="width:90px">HSN/SAC</th>
        <th class="c" style="width:130px">Amount</th>
      </tr>
      ${itemRows}
      ${p.itemsNote ? `<tr class="note"><td></td><td>${escapeHtml(p.itemsNote)}</td><td></td><td></td></tr>` : ''}
    </table>

    <table class="totals">
      <tr>
        <td class="c" rowspan="2"><i>In Words:</i> ${escapeHtml(invoice.amountInWordsOverride?.trim() || t.amountInWords)}</td>
        <td class="label">Gross Amount</td>
        <td class="value">${money(t.gross)}</td>
      </tr>
      <tr>
        <td class="label">Service fees @ ${pct(invoice.serviceFeePercent)}%</td>
        <td class="value">${money(t.serviceFee)}</td>
      </tr>
    </table>

    <table class="bottom"><tr>
      <td>${bankRows}</td>
      <td>
        <table class="totals side">
          <tr><td class="label" style="border-top:0">Total Taxable Value</td><td class="value" style="border-top:0">${money(t.taxable)}</td></tr>
          <tr><td class="label">CGST @ ${invoice.taxMode === 'cgst_sgst' ? pct(invoice.cgstPercent) : '0'}%</td><td class="value">${money(t.cgst)}</td></tr>
          <tr><td class="label">SGST @ ${invoice.taxMode === 'cgst_sgst' ? pct(invoice.sgstPercent) : '0'}%</td><td class="value">${money(t.sgst)}</td></tr>
          <tr><td class="label">IGST @ ${invoice.taxMode === 'igst' ? pct(invoice.igstPercent) : '0'}%</td><td class="value">${money(t.igst)}</td></tr>
          <tr class="grand"><th class="label">Grand Total (${escapeHtml(cur)})</th><th class="value">${escapeHtml(CURRENCIES[cur].symbol)} ${money(t.grandTotal)}</th></tr>
        </table>
      </td>
    </tr></table>
  </div>

  <div class="terms">
    <table>
      <tr>
        <td style="width:60%"><h2>Terms and Condition:</h2></td>
        <td class="for">For ${escapeHtml(p.name)}</td>
      </tr>
      <tr>
        <td>${terms.map((term, i) => `<p>${i + 1}. ${term}</p>`).join('')}</td>
        <td class="sign">${sign ? `<img src="${sign}" alt="">` : ''}</td>
      </tr>
      <tr><td colspan="2"><div class="thanks">Thank you for your business</div></td></tr>
    </table>
  </div>
  <div class="rule"></div>
  <table class="foot"><tr>
    <td><b>Address:</b> ${escapeHtml(p.address)}</td>
    <td class="sig">Authorised signatory</td>
  </tr></table>
</div>
</body>
</html>`;
}

import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  amountInWords,
  availableUpdate,
  compareVersions,
  parseManifest,
  clientDiffers,
  emptyClient,
  findClientByCompany,
  rememberClient,
  removeClient,
  upsertClient,
  validateClient,
  computeTotals,
  defaultData,
  formatDate,
  formatMoney,
  incrementInvoiceNo,
  newInvoice,
  normalizeData,
  parseAmount,
  pdfFileName,
  renderInvoiceHtml,
  upsertInvoice,
  validateInvoice,
} from '../src/index';

test('parseAmount handles commas, decimals and junk', () => {
  assert.equal(parseAmount('1,50,000'), 15000000);
  assert.equal(parseAmount('1500.5'), 150050);
  assert.equal(parseAmount(''), 0);
  assert.equal(parseAmount('abc'), 0);
});

test('formatMoney uses Indian grouping for INR, international otherwise', () => {
  assert.equal(formatMoney(1234567_00, 'INR'), '12,34,567.00');
  assert.equal(formatMoney(1234567_00, 'USD'), '1,234,567.00');
  assert.equal(formatMoney(999_50, 'INR'), '999.50');
});

test('amountInWords', () => {
  assert.equal(amountInWords(15000_00, 'INR'), 'Fifteen Thousand Rupees Only');
  assert.equal(amountInWords(1_23_45_678_00, 'INR'), 'One Crore Twenty Three Lakh Forty Five Thousand Six Hundred Seventy Eight Rupees Only');
  assert.equal(amountInWords(1250_50, 'USD'), 'One Thousand Two Hundred Fifty US Dollars and Fifty Cents Only');
  assert.equal(amountInWords(2_000_000_00, 'CAD'), 'Two Million Canadian Dollars Only');
  assert.equal(amountInWords(0, 'INR'), 'Zero Rupees Only');
  // Old site returned "overflow" above 9 digits
  assert.equal(amountInWords(1000_00_00_000_00, 'INR'), 'One Thousand Crore Rupees Only');
});

test('computeTotals matches the old form math', () => {
  const data = defaultData();
  const inv = newInvoice(data);
  inv.items = [
    { id: 'a', description: 'Dev', amount: '10000' },
    { id: 'b', description: 'QA', amount: '5000' },
    { id: 'c', description: '', amount: '' },
  ];
  inv.serviceFeePercent = '10';
  inv.taxMode = 'cgst_sgst';
  inv.cgstPercent = '9';
  inv.sgstPercent = '9';
  inv.igstPercent = '18';
  const t = computeTotals(inv);
  assert.equal(t.gross, 15000_00);
  assert.equal(t.serviceFee, 1500_00);
  assert.equal(t.taxable, 16500_00);
  assert.equal(t.cgst, 1485_00);
  assert.equal(t.sgst, 1485_00);
  assert.equal(t.igst, 0); // IGST ignored in CGST+SGST mode
  assert.equal(t.grandTotal, 19470_00);
  assert.equal(t.amountInWords, 'Nineteen Thousand Four Hundred Seventy Rupees Only');
});

test('incrementInvoiceNo keeps padding', () => {
  assert.equal(incrementInvoiceNo('TV12/10/0252'), 'TV12/10/0253');
  assert.equal(incrementInvoiceNo('INV-099'), 'INV-100');
  assert.equal(incrementInvoiceNo('ABC'), 'ABC-1');
});

test('new invoice numbers follow the latest invoice', () => {
  let data = defaultData();
  const first = newInvoice(data);
  assert.equal(first.invoiceNo, 'TV12/10/0001');
  first.invoiceNo = 'TV12/10/0252';
  data = upsertInvoice(data, first);
  assert.equal(newInvoice(data).invoiceNo, 'TV12/10/0253');
});

test('validateInvoice catches missing fields and duplicate numbers', () => {
  let data = defaultData();
  const a = newInvoice(data);
  assert.equal(validateInvoice(a, data).length, 2);
  a.client.company = 'Acme';
  a.items[0].description = 'Work';
  data = upsertInvoice(data, a);
  const b = { ...newInvoice(data), invoiceNo: a.invoiceNo, client: { ...a.client }, items: a.items };
  assert.match(validateInvoice(b, data)[0], /already used/);
});

test('normalizeData fills gaps and survives garbage', () => {
  assert.equal(normalizeData(null).invoices.length, 0);
  const d = normalizeData({ settings: { profile: { name: 'X' } }, invoices: [{ id: '1' }, null, 5] });
  assert.equal(d.settings.profile.name, 'X');
  assert.equal(d.settings.profile.cin, 'U72200MP2007PTC020048');
  assert.equal(d.invoices.length, 1);
});

test('dates and file names', () => {
  assert.equal(formatDate('2026-12-07', 'dd/mm/yyyy'), '07/12/2026');
  assert.equal(formatDate('2026-12-07', 'mm/dd/yyyy'), '12/07/2026');
  const inv = newInvoice(defaultData());
  inv.invoiceNo = 'TV12/10/0252';
  inv.client.company = 'Acme Corp';
  assert.equal(pdfFileName(inv), 'Invoice_TV12-10-0252_Acme-Corp.pdf');
});

test('template escapes user input and includes key fields', () => {
  const data = defaultData();
  const inv = newInvoice(data);
  inv.client.company = '<script>alert(1)</script>';
  inv.items[0] = { id: 'x', description: 'Line 1\nLine 2', amount: '1000' };
  const html = renderInvoiceHtml(inv, data.settings);
  assert.ok(!html.includes('<script>alert'));
  assert.ok(html.includes('&lt;script&gt;'));
  assert.ok(html.includes('Line 1<br>Line 2'));
  assert.ok(html.includes('AD230226009059E')); // LUT yes by default
  assert.ok(html.includes('59200005132542')); // HDFC account
  assert.ok(html.includes('One Thousand Rupees Only'));
});

test('manual amount in words overrides the automatic text on the PDF', () => {
  const data = defaultData();
  const inv = newInvoice(data);
  inv.items[0] = { id: 'x', description: 'Work', amount: '1000' };
  assert.ok(renderInvoiceHtml(inv, data.settings).includes('One Thousand Rupees Only'));
  inv.amountInWordsOverride = 'Rupees One Thousand Only';
  const html = renderInvoiceHtml(inv, data.settings);
  assert.ok(html.includes('Rupees One Thousand Only'));
  assert.ok(!html.includes('One Thousand Rupees Only'));
  inv.amountInWordsOverride = '   ';
  assert.ok(renderInvoiceHtml(inv, data.settings).includes('One Thousand Rupees Only'));
});

test('LUT No. shows the number, or NA when off or not set; no Currency row; copy label top-right', () => {
  const data = defaultData();
  const inv = newInvoice(data);
  const lutCell = (html: string) => html.match(/<th>LUT No\.<\/th><td>([^<]*)<\/td>/)?.[1];
  inv.lut = true;
  assert.equal(lutCell(renderInvoiceHtml(inv, data.settings)), data.settings.profile.lutNo);
  inv.lut = false;
  assert.equal(lutCell(renderInvoiceHtml(inv, data.settings)), 'NA');
  inv.lut = true;
  const noLut = { ...data.settings, profile: { ...data.settings.profile, lutNo: '  ' } };
  const html = renderInvoiceHtml(inv, noLut);
  assert.equal(lutCell(html), 'NA');
  assert.ok(!html.includes('<th>Currency</th>'));
  assert.match(html, /\.copy \{[^}]*right: 10px/);
});

test('saved clients: seeded from old data, remembered on save, never silently overwritten', () => {
  const data = defaultData();
  const a = newInvoice(data);
  a.client = { company: 'Acme Ltd', address: 'NZ', contactName: 'Jane', gstin: '' };
  a.updatedAt = '2026-01-01T00:00:00.000Z';
  const b = { ...newInvoice(data), id: 'b', client: { company: ' acme  ltd ', address: 'New NZ', contactName: 'Jane', gstin: '' }, updatedAt: '2026-02-01T00:00:00.000Z' };
  // Old data file without "clients": one entry per company, newest details win
  const old = normalizeData({ settings: data.settings, invoices: [a, b] });
  assert.equal(old.clients.length, 1);
  assert.equal(old.clients[0].address, 'New NZ');
  // Existing "clients" are kept as they are
  assert.equal(normalizeData({ ...old, clients: [] }).clients.length, 0);

  let d = defaultData();
  d = rememberClient(d, { company: 'Beta Corp', address: 'Indore', contactName: 'Ravi', gstin: '23abc' });
  assert.equal(d.clients.length, 1);
  assert.equal(d.clients[0].gstin, '23ABC');
  d = rememberClient(d, { company: 'BETA CORP', address: 'Changed', contactName: '', gstin: '' });
  assert.equal(d.clients.length, 1);
  assert.equal(d.clients[0].address, 'Indore');
  assert.equal(rememberClient(d, emptyClient()).clients.length, 1);

  const saved = findClientByCompany(d, 'beta corp')!;
  assert.ok(!clientDiffers(saved, { company: 'Beta Corp ', address: 'Indore', contactName: 'Ravi', gstin: '23ABC' }));
  assert.ok(clientDiffers(saved, { ...saved, address: 'Bhopal' }));
  d = upsertClient(d, { ...saved, address: 'Bhopal' });
  assert.equal(d.clients[0].address, 'Bhopal');
  assert.deepEqual(validateClient({ ...saved, id: 'other' }, d), ['Beta Corp is already saved.']);
  assert.deepEqual(validateClient({ ...saved, company: ' ' }, d), ['Company is required.']);
  assert.equal(removeClient(d, saved.id).clients.length, 0);
});

test('update feed: version compare, manifest parsing, per-platform pick', () => {
  assert.equal(compareVersions('1.10.0', '1.9.9'), 1);
  assert.equal(compareVersions('v1.2', '1.2.0'), 0);
  assert.equal(compareVersions('1.2.0-beta', '1.2.1'), -1);
  assert.equal(parseManifest({ version: 'abc' }), null);
  assert.equal(parseManifest(null), null);
  const m = parseManifest({
    version: 'v1.1.0', date: '2026-12-09', notes: 'Saved clients',
    files: { win: 'https://x/InvoiceMaker-Setup-1.1.0.exe', android: 'https://x/InvoiceMaker-1.1.0.apk', macX64: 'javascript:alert(1)' },
  })!;
  assert.equal(m.version, '1.1.0');
  assert.equal(m.files.macX64, undefined);
  assert.deepEqual(availableUpdate(m, '1.0.0', 'android'), { version: '1.1.0', notes: 'Saved clients', url: 'https://x/InvoiceMaker-1.1.0.apk' });
  assert.equal(availableUpdate(m, '1.1.0', 'android'), null);
  assert.equal(availableUpdate(m, '1.2.0', 'win'), null);
  assert.equal(availableUpdate(m, '1.0.0', 'macArm64'), null);
});

import { todayIso } from './dates';
import { defaultSettings } from './defaults';
import type { AppData, ClientDetails, Invoice, LineItem, SavedClient, Settings } from './types';

export const DATA_VERSION = 1;

export function uid(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
}

export function emptyLineItem(): LineItem {
  return { id: uid(), description: '', amount: '' };
}

/**
 * Increments the last run of digits, keeping zero padding:
 * "TV12/10/0252" → "TV12/10/0253", "INV-099" → "INV-100". No digits → "<no>-1".
 */
export function incrementInvoiceNo(invoiceNo: string): string {
  const m = /^(.*?)(\d+)(\D*)$/.exec(invoiceNo.trim());
  if (!m) return invoiceNo.trim() ? `${invoiceNo.trim()}-1` : '1';
  const [, before, digits, after] = m;
  const next = String(Number(digits) + 1).padStart(digits.length, '0');
  return `${before}${next}${after}`;
}

/** Suggests the next number from the most recently created invoice. */
export function suggestInvoiceNo(data: AppData): string {
  if (data.invoices.length === 0) return data.settings.invoiceNoStart;
  const latest = [...data.invoices].sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
  return incrementInvoiceNo(latest.invoiceNo);
}

export function newInvoice(data: AppData): Invoice {
  const s = data.settings;
  const now = new Date().toISOString();
  return {
    id: uid(),
    createdAt: now,
    updatedAt: now,
    invoiceNo: suggestInvoiceNo(data),
    refNo: '',
    date: todayIso(),
    dateFormat: s.defaultDateFormat,
    paymentMode: '',
    client: { company: '', address: '', contactName: '', gstin: '' },
    lut: true,
    bankId: s.banks[0]?.id ?? '',
    currency: s.defaultCurrency,
    hsn: s.hsnCodes[0]?.code ?? '',
    items: [emptyLineItem()],
    serviceFeePercent: '',
    taxMode: 'none',
    cgstPercent: '9',
    sgstPercent: '9',
    igstPercent: '18',
    terms: s.termsOptions[0] ?? '',
  };
}

/** Copy of an invoice with a fresh id, number and today's date. */
export function duplicateInvoice(data: AppData, source: Invoice): Invoice {
  const now = new Date().toISOString();
  return {
    ...JSON.parse(JSON.stringify(source)),
    id: uid(),
    createdAt: now,
    updatedAt: now,
    invoiceNo: suggestInvoiceNo(data),
    date: todayIso(),
    items: source.items.map((item) => ({ ...item, id: uid() })),
  };
}

export function defaultData(): AppData {
  return { version: DATA_VERSION, settings: defaultSettings(), invoices: [], clients: [] };
}

/** Fills in anything missing from older or hand-edited data files. */
export function normalizeData(raw: unknown): AppData {
  const base = defaultData();
  if (!raw || typeof raw !== 'object') return base;
  const input = raw as Partial<AppData>;
  const s = (input.settings ?? {}) as Partial<Settings>;
  const settings: Settings = {
    ...base.settings,
    ...s,
    profile: { ...base.settings.profile, ...(s.profile ?? {}) },
    banks: Array.isArray(s.banks) && s.banks.length ? s.banks.map((b) => ({ ...base.settings.banks[0], ...b })) : base.settings.banks,
    hsnCodes: Array.isArray(s.hsnCodes) ? s.hsnCodes : base.settings.hsnCodes,
    termsOptions: Array.isArray(s.termsOptions) ? s.termsOptions : base.settings.termsOptions,
  };
  const invoices = Array.isArray(input.invoices) ? input.invoices.filter((i) => i && typeof i.id === 'string') : [];
  // Data from before saved clients existed: start the list from the clients already invoiced.
  const clients = Array.isArray(input.clients)
    ? input.clients.filter((c) => c && typeof c.id === 'string').map((c) => ({ ...emptyClient(), ...c }))
    : clientsFromInvoices(invoices);
  return { version: DATA_VERSION, settings, invoices, clients };
}

// ---------- Saved clients (Bill To) ----------

export function emptyClient(): ClientDetails {
  return { company: '', address: '', contactName: '', gstin: '' };
}

const clientKey = (company: string) => company.trim().replace(/\s+/g, ' ').toLowerCase();

function cleanClient(c: ClientDetails): ClientDetails {
  return { company: c.company.trim(), address: c.address.trim(), contactName: c.contactName.trim(), gstin: c.gstin.trim().toUpperCase() };
}

/** Saved clients, A–Z by company. */
export function sortedClients(data: AppData): SavedClient[] {
  return [...data.clients].sort((a, b) => a.company.localeCompare(b.company, undefined, { sensitivity: 'base' }));
}

export function findClientByCompany(data: AppData, company: string): SavedClient | undefined {
  const key = clientKey(company);
  return key ? data.clients.find((c) => clientKey(c.company) === key) : undefined;
}

/** True when the invoice's Bill To differs from what is saved for that company. */
export function clientDiffers(saved: ClientDetails, details: ClientDetails): boolean {
  const a = cleanClient(saved), b = cleanClient(details);
  return a.company !== b.company || a.address !== b.address || a.contactName !== b.contactName || a.gstin !== b.gstin;
}

/** Add or replace a saved client (matched by id). */
export function upsertClient(data: AppData, client: SavedClient): AppData {
  const saved: SavedClient = { ...client, ...cleanClient(client), updatedAt: new Date().toISOString() };
  const exists = data.clients.some((c) => c.id === client.id);
  return { ...data, clients: exists ? data.clients.map((c) => (c.id === client.id ? saved : c)) : [...data.clients, saved] };
}

export function removeClient(data: AppData, id: string): AppData {
  return { ...data, clients: data.clients.filter((c) => c.id !== id) };
}

/** Problems that stop a client from being saved. */
export function validateClient(client: SavedClient, data: AppData): string[] {
  const errors: string[] = [];
  if (!client.company.trim()) errors.push('Company is required.');
  const other = findClientByCompany(data, client.company);
  if (other && other.id !== client.id) errors.push(`${other.company} is already saved.`);
  return errors;
}

/**
 * Called when an invoice is saved: a company not seen before is added to the saved clients,
 * so it never has to be typed again. An existing saved client is left as it is (use
 * "Update saved client" to change it on purpose).
 */
export function rememberClient(data: AppData, details: ClientDetails): AppData {
  if (!details.company.trim() || findClientByCompany(data, details.company)) return data;
  return upsertClient(data, { id: uid(), updatedAt: '', ...details });
}

/** Same as saving each invoice once: newest details per company win. */
export function clientsFromInvoices(invoices: Invoice[]): SavedClient[] {
  const seen = new Map<string, SavedClient>();
  for (const inv of [...invoices].sort((a, b) => (b.updatedAt ?? '').localeCompare(a.updatedAt ?? ''))) {
    if (!inv.client) continue;
    const key = clientKey(inv.client.company ?? '');
    if (key && !seen.has(key)) seen.set(key, { ...emptyClient(), ...inv.client, ...cleanClient({ ...emptyClient(), ...inv.client }), id: uid(), updatedAt: inv.updatedAt ?? '' });
  }
  return [...seen.values()];
}

export function upsertInvoice(data: AppData, invoice: Invoice): AppData {
  const saved = { ...invoice, updatedAt: new Date().toISOString() };
  const exists = data.invoices.some((i) => i.id === invoice.id);
  return {
    ...data,
    invoices: exists ? data.invoices.map((i) => (i.id === invoice.id ? saved : i)) : [saved, ...data.invoices],
  };
}

export function removeInvoice(data: AppData, id: string): AppData {
  return { ...data, invoices: data.invoices.filter((i) => i.id !== id) };
}

/** Problems that should stop a PDF from being generated. */
export function validateInvoice(invoice: Invoice, data: AppData): string[] {
  const errors: string[] = [];
  if (!invoice.invoiceNo.trim()) errors.push('Invoice number is required.');
  if (!invoice.client.company.trim()) errors.push('Company (Bill To) is required.');
  if (!invoice.items.some((i) => i.description.trim())) errors.push('Add at least one project with details.');
  const duplicate = data.invoices.find(
    (i) => i.id !== invoice.id && i.invoiceNo.trim().toLowerCase() === invoice.invoiceNo.trim().toLowerCase(),
  );
  if (duplicate) errors.push(`Invoice number ${invoice.invoiceNo} is already used.`);
  return errors;
}

/** "TV12/10/0252" + "Acme" → "Invoice_TV12-10-0252_Acme.pdf" */
export function pdfFileName(invoice: Invoice): string {
  const clean = (s: string) => s.trim().replace(/[\\/:*?"<>|\s]+/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '');
  const parts = ['Invoice', clean(invoice.invoiceNo), clean(invoice.client.company)].filter(Boolean);
  return `${parts.join('_')}.pdf`;
}

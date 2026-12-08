export type CurrencyCode = 'INR' | 'USD' | 'CAD' | 'NZD';

export type DateFormat = 'dd/mm/yyyy' | 'mm/dd/yyyy';

/** none = export / no GST, cgst_sgst = intra-state, igst = inter-state */
export type TaxMode = 'none' | 'cgst_sgst' | 'igst';

export interface LineItem {
  id: string;
  description: string;
  /** Kept as the text the user typed, parsed on calculation. */
  amount: string;
}

export interface ClientDetails {
  company: string;
  address: string;
  contactName: string;
  gstin: string;
}

/** A Bill To entry kept for reuse. Matched to invoices by company name (case-insensitive). */
export interface SavedClient extends ClientDetails {
  id: string;
  updatedAt: string;
}

export interface Invoice {
  id: string;
  createdAt: string;
  updatedAt: string;

  invoiceNo: string;
  refNo: string;
  /** ISO date, yyyy-mm-dd */
  date: string;
  dateFormat: DateFormat;
  paymentMode: string;

  client: ClientDetails;

  lut: boolean;
  bankId: string;
  currency: CurrencyCode;
  hsn: string;

  items: LineItem[];
  serviceFeePercent: string;

  taxMode: TaxMode;
  cgstPercent: string;
  sgstPercent: string;
  igstPercent: string;

  terms: string;
  /** Optional manual wording; empty = automatic (the old form let users edit this field). */
  amountInWordsOverride?: string;
}

export interface BusinessProfile {
  name: string;
  address: string;
  cin: string;
  gstin: string;
  /** Printed when an invoice has LUT = Yes */
  lutNo: string;
  website: string;
  /** "For discrepancy contact ..." */
  financeEmail: string;
  /** "All disputes are subject to ... Jurisdiction" */
  jurisdiction: string;
  /** data:image/...;base64,... */
  logoDataUrl: string;
  signatureDataUrl: string;
  /** Teal brand colour used by the old PDF */
  accentColor: string;
  /** Line printed under the items: "Note: Please pay transaction charges ..." */
  itemsNote: string;
}

export interface BankAccount {
  id: string;
  label: string;
  accountName: string;
  accountNo: string;
  bankName: string;
  branch: string;
  ifsc: string;
  swift: string;
  /** Only for USD transactions (the old Citi Bank layout) */
  routingNo: string;
}

export interface HsnCode {
  code: string;
  description: string;
}

export interface Settings {
  profile: BusinessProfile;
  banks: BankAccount[];
  hsnCodes: HsnCode[];
  termsOptions: string[];
  defaultCurrency: CurrencyCode;
  defaultDateFormat: DateFormat;
  /** Used for the first invoice; later numbers continue from the last invoice. */
  invoiceNoStart: string;
}

export interface AppData {
  version: number;
  settings: Settings;
  invoices: Invoice[];
  clients: SavedClient[];
}

export interface InvoiceTotals {
  /** All amounts in minor units (paise / cents). */
  lineAmounts: number[];
  gross: number;
  serviceFee: number;
  taxable: number;
  cgst: number;
  sgst: number;
  igst: number;
  grandTotal: number;
  amountInWords: string;
}

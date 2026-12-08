import type { BankAccount, HsnCode, Settings } from './types';

/** HSN/SAC codes that were in the old form's dropdown. */
export const DEFAULT_HSN_CODES: HsnCode[] = [
  { code: '998314', description: 'IT design and development services' },
  { code: '998319', description: 'Other IT services n.e.c.' },
  { code: '998313', description: 'IT consulting and support services' },
];

/** Terms that were in the old form's dropdown (printed as term 1). */
export const DEFAULT_TERMS = [
  'Invoice will be due immediately.',
  'Invoice will be due after 15 days from date of Invoice.',
  'Invoice will be due after 30 days from date of Invoice.',
];

/** Bank details that were hardcoded in callback.php. */
export const DEFAULT_BANKS: BankAccount[] = [
  {
    id: 'hdfcbank',
    label: 'HDFC Bank',
    accountName: '',
    accountNo: '59200005132542',
    bankName: 'HDFC BANK',
    branch: 'Indore Main Branch',
    ifsc: 'HDFC0000036',
    swift: 'HDFCINBBIDR',
    routingNo: '',
  },
  {
    // Commented out of the old form's dropdown, but its layout still existed.
    id: 'citibank',
    label: 'Citi Bank',
    accountName: '',
    accountNo: '0005132541',
    bankName: 'CITI BANK',
    branch: 'Ahmedabad',
    ifsc: 'CITI0000007',
    swift: 'CITIINBX',
    routingNo: '021000089',
  },
];

export function defaultSettings(): Settings {
  return {
    profile: {
      name: 'TechValens Software Systems Pvt Ltd.',
      address: '410-OM Gurudev Plaza, Sch. No.54 Indore(M.P.) INDIA',
      cin: 'U72200MP2007PTC020048',
      gstin: '23AACCT9782B1ZC',
      lutNo: 'AD230226009059E',
      website: 'www.techvalens.com',
      financeEmail: 'finance@techvalens.com',
      jurisdiction: 'Indore(M.P.) India',
      logoDataUrl: '',
      signatureDataUrl: '',
      accentColor: '#2ebec6',
      itemsNote: 'Note: Please pay transaction charges (If Any) In addition to the Invoice amount.',
    },
    banks: DEFAULT_BANKS.map((b) => ({ ...b })),
    hsnCodes: DEFAULT_HSN_CODES.map((h) => ({ ...h })),
    termsOptions: [...DEFAULT_TERMS],
    defaultCurrency: 'INR',
    defaultDateFormat: 'dd/mm/yyyy',
    invoiceNoStart: 'TV12/10/0001',
  };
}

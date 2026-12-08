import { useEffect, useMemo, useState } from 'react';
import {
  CURRENCIES,
  CURRENCY_CODES,
  clientDiffers,
  computeTotals,
  findClientByCompany,
  sortedClients,
  emptyLineItem,
  formatMoney,
  pdfFileName,
  renderInvoiceHtml,
  validateInvoice,
  type AppData,
  type ClientDetails,
  type CurrencyCode,
  type DateFormat,
  type Invoice,
  type LineItem,
  type SavedClient,
  type TaxMode,
} from '@invoicemaker/core';
import { api } from '../api';
import { Field, Section, Segmented } from '../components/Field';
import { Preview } from '../components/Preview';

interface Props {
  data: AppData;
  initial: Invoice;
  isNew: boolean;
  onSave(invoice: Invoice): Promise<void>;
  onSaveClient(client: SavedClient): Promise<void>;
  onClose(): void;
  notify(message: string): void;
}

const PREVIEW_KEY = 'invoicemaker-show-preview';

export function InvoiceEditor({ data, initial, isNew, onSave, onSaveClient, onClose, notify }: Props) {
  const [inv, setInv] = useState<Invoice>(initial);
  const [baseline, setBaseline] = useState(isNew ? '' : JSON.stringify(initial));
  const [errors, setErrors] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [lastPdf, setLastPdf] = useState<string | null>(null);
  const [showPreview, setShowPreview] = useState(() => {
    const saved = localStorage.getItem(PREVIEW_KEY);
    return saved === null ? window.innerWidth >= 1180 : saved === '1';
  });
  const togglePreview = () =>
    setShowPreview((v) => {
      localStorage.setItem(PREVIEW_KEY, v ? '0' : '1');
      return !v;
    });

  const settings = data.settings;
  const totals = useMemo(() => computeTotals(inv), [inv]);
  const html = useMemo(() => renderInvoiceHtml(inv, settings), [inv, settings]);
  const clients = useMemo(() => sortedClients(data), [data]);
  const savedClient = findClientByCompany(data, inv.client.company);
  const pickClient = (c: SavedClient) =>
    setInv((v) => ({ ...v, client: { company: c.company, address: c.address, contactName: c.contactName, gstin: c.gstin } }));
  const dirty = JSON.stringify(inv) !== baseline;
  const money = (minor: number) => `${CURRENCIES[inv.currency].symbol} ${formatMoney(minor, inv.currency)}`;

  // Warn before closing the window with unsaved changes.
  useEffect(() => {
    if (!dirty) return;
    const handler = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [dirty]);

  const set = <K extends keyof Invoice>(key: K, value: Invoice[K]) => setInv((v) => ({ ...v, [key]: value }));
  const setClient = (key: keyof ClientDetails, value: string) => setInv((v) => ({ ...v, client: { ...v.client, [key]: value } }));
  const setItem = (id: string, patch: Partial<LineItem>) =>
    setInv((v) => ({ ...v, items: v.items.map((i) => (i.id === id ? { ...i, ...patch } : i)) }));
  const moveItem = (index: number, dir: -1 | 1) =>
    setInv((v) => {
      const items = [...v.items];
      const target = index + dir;
      if (target < 0 || target >= items.length) return v;
      [items[index], items[target]] = [items[target], items[index]];
      return { ...v, items };
    });

  const save = async (): Promise<boolean> => {
    const problems = validateInvoice(inv, data);
    setErrors(problems);
    if (problems.length) return false;
    setBusy(true);
    try {
      await onSave(inv);
      setBaseline(JSON.stringify(inv));
      return true;
    } finally {
      setBusy(false);
    }
  };

  const exportPdf = async () => {
    if (!(await save())) return;
    setBusy(true);
    try {
      const result = await api.savePdf(html, pdfFileName(inv), true);
      if (result.saved && result.filePath) {
        setLastPdf(result.filePath);
        notify('PDF saved');
      }
    } catch (e) {
      setErrors([`PDF export failed: ${e}`]);
    } finally {
      setBusy(false);
    }
  };

  const close = () => {
    if (dirty && !confirm('Discard unsaved changes?')) return;
    onClose();
  };

  const terms = settings.termsOptions.includes(inv.terms) || !inv.terms ? settings.termsOptions : [inv.terms, ...settings.termsOptions];
  const hsnOptions = settings.hsnCodes.some((h) => h.code === inv.hsn) || !inv.hsn ? settings.hsnCodes : [{ code: inv.hsn, description: '' }, ...settings.hsnCodes];

  return (
    <div className={`editor${showPreview ? '' : ' no-preview'}`}>
      <div className="editor-form">
        <header className="page-head sticky">
          <div>
            <button className="link back" onClick={close}>← Invoices</button>
            <h1>{isNew && !baseline ? 'New invoice' : `Invoice ${inv.invoiceNo}`}</h1>
          </div>
          <div className="actions">
            {dirty ? <span className="badge warn">Unsaved</span> : <span className="badge ok">Saved</span>}
            <button className="btn" onClick={togglePreview} aria-pressed={showPreview}>{showPreview ? 'Hide preview' : 'Show preview'}</button>
            <button className="btn" onClick={save} disabled={busy}>Save</button>
            <button className="btn primary" onClick={exportPdf} disabled={busy}>Save &amp; export PDF</button>
          </div>
        </header>

        {errors.length > 0 && (
          <div className="alert">
            {errors.map((e) => <div key={e}>{e}</div>)}
          </div>
        )}
        {lastPdf && (
          <div className="alert ok">
            Saved to {lastPdf} <button className="link" onClick={() => api.showInFolder(lastPdf)}>Show in folder</button>
          </div>
        )}

        <Section
          title="Bill to"
          actions={clients.length > 0 && (
            <select className="client-pick" value="" aria-label="Choose saved client"
              onChange={(e) => { const c = clients.find((x) => x.id === e.target.value); if (c) pickClient(c); }}>
              <option value="">Choose saved client…</option>
              {clients.map((c) => <option key={c.id} value={c.id}>{c.company}{c.contactName ? ` · ${c.contactName}` : ''}</option>)}
            </select>
          )}
        >
          <Field label="Company" span={2}>
            <input list="known-clients" value={inv.client.company} placeholder="Company name"
              onChange={(e) => {
                const value = e.target.value;
                const match = clients.find((c) => c.company === value);
                if (match) pickClient(match);
                else setClient('company', value);
              }} />
            <datalist id="known-clients">{clients.map((c) => <option key={c.id} value={c.company} />)}</datalist>
          </Field>
          <Field label="GST Number" span={2}>
            <input value={inv.client.gstin} placeholder="GST Number" onChange={(e) => setClient('gstin', e.target.value.toUpperCase())} />
          </Field>
          <Field label="Client" span={2}>
            <input value={inv.client.contactName} placeholder="Client name" onChange={(e) => setClient('contactName', e.target.value)} />
          </Field>
          <Field label="Address" span={2}>
            <textarea className="one-line" rows={1} value={inv.client.address} placeholder="Address, country" onChange={(e) => setClient('address', e.target.value)} />
          </Field>
          {inv.client.company.trim() && (
            <div className="client-status span-4">
              {!savedClient ? (
                <span className="muted">New client: saved to Clients when you save this invoice.</span>
              ) : clientDiffers(savedClient, inv.client) ? (
                <>
                  <span className="warn-text">Details differ from the saved client.</span>
                  <button type="button" className="btn small" onClick={async () => {
                    await onSaveClient({ ...savedClient, ...inv.client });
                    notify(`Updated ${savedClient.company}`);
                  }}>Update saved client</button>
                  <button type="button" className="link small" onClick={() => pickClient(savedClient)}>Use saved details</button>
                </>
              ) : (
                <span className="muted">✓ Saved client</span>
              )}
            </div>
          )}
        </Section>

        <Section title="Invoice details">
          <Field label="Invoice No.">
            <input value={inv.invoiceNo} placeholder="TV12/10/0252" onChange={(e) => set('invoiceNo', e.target.value)} />
          </Field>
          <Field label="Ref No.">
            <input value={inv.refNo} placeholder="Ref No." onChange={(e) => set('refNo', e.target.value)} />
          </Field>
          <Field label="Date">
            <input type="date" value={inv.date} onChange={(e) => e.target.value && set('date', e.target.value)} />
          </Field>
          <Field label="Date format">
            <select value={inv.dateFormat} onChange={(e) => set('dateFormat', e.target.value as DateFormat)}>
              <option value="dd/mm/yyyy">DD/MM/YYYY</option>
              <option value="mm/dd/yyyy">MM/DD/YYYY</option>
            </select>
          </Field>
          <Field label="Mode">
            <input value={inv.paymentMode} placeholder="Mode" list="payment-modes" onChange={(e) => set('paymentMode', e.target.value)} />
            <datalist id="payment-modes">
              {['Bank Transfer', 'Wire Transfer', 'NEFT', 'RTGS', 'IMPS', 'UPI', 'Cheque', 'PayPal'].map((m) => <option key={m} value={m} />)}
            </datalist>
          </Field>
          <Field label="LUT No." hint={inv.lut ? settings.profile.lutNo || 'Not set: PDF shows “NA”' : 'PDF shows “NA”'}>
            <Segmented<'yes' | 'no'> value={inv.lut ? 'yes' : 'no'} onChange={(v) => set('lut', v === 'yes')}
              options={[{ value: 'yes', label: 'Yes' }, { value: 'no', label: 'No' }]} />
          </Field>
          <Field label="Bank">
            <select value={inv.bankId} onChange={(e) => set('bankId', e.target.value)}>
              {settings.banks.map((b) => <option key={b.id} value={b.id}>{b.label}</option>)}
            </select>
          </Field>
          <Field label="Currency">
            <select value={inv.currency} onChange={(e) => set('currency', e.target.value as CurrencyCode)}>
              {CURRENCY_CODES.map((c) => <option key={c} value={c}>{CURRENCIES[c].label} ({c})</option>)}
            </select>
          </Field>
          <Field label="HSN/SAC" span={2}>
            <select value={inv.hsn} onChange={(e) => set('hsn', e.target.value)}>
              {hsnOptions.map((h) => <option key={h.code} value={h.code}>{h.code}{h.description ? ` — ${h.description}` : ''}</option>)}
            </select>
          </Field>
        </Section>

        <Section
          title="Projects"
          actions={<button className="btn small" onClick={() => set('items', [...inv.items, emptyLineItem()])}>+ Add project</button>}
        >
          <div className="items span-4">
            {inv.items.map((item, index) => (
              <div className="item" key={item.id}>
                <span className="item-no">{index + 1}</span>
                <textarea rows={3} value={item.description} placeholder="Project details"
                  onChange={(e) => setItem(item.id, { description: e.target.value })} />
                <input className="amount" inputMode="decimal" value={item.amount} placeholder="Amount"
                  onChange={(e) => setItem(item.id, { amount: e.target.value.replace(/[^\d.,]/g, '') })} />
                <div className="item-tools">
                  <button className="icon" title="Move up" disabled={index === 0} onClick={() => moveItem(index, -1)}>↑</button>
                  <button className="icon" title="Move down" disabled={index === inv.items.length - 1} onClick={() => moveItem(index, 1)}>↓</button>
                  <button className="icon danger" title="Remove" disabled={inv.items.length === 1}
                    onClick={() => set('items', inv.items.filter((i) => i.id !== item.id))}>✕</button>
                </div>
              </div>
            ))}
          </div>
        </Section>

        <Section title="Fees & GST">
          <Field label="Service fees %" hint={`= ${money(totals.serviceFee)}`}>
            <input inputMode="decimal" value={inv.serviceFeePercent} placeholder="0" onChange={(e) => set('serviceFeePercent', e.target.value.replace(/[^\d.]/g, ''))} />
          </Field>
          <Field label="GST" span={3} hint="Same state: CGST + SGST · Other state: IGST · Export: No GST">
            <Segmented<TaxMode> value={inv.taxMode} onChange={(v) => set('taxMode', v)}
              options={[{ value: 'none', label: 'No GST' }, { value: 'cgst_sgst', label: 'CGST + SGST' }, { value: 'igst', label: 'IGST' }]} />
          </Field>
          {inv.taxMode === 'cgst_sgst' && (
            <>
              <Field label="CGST %" hint={`= ${money(totals.cgst)}`}><input inputMode="decimal" value={inv.cgstPercent} onChange={(e) => set('cgstPercent', e.target.value.replace(/[^\d.]/g, ''))} /></Field>
              <Field label="SGST %" hint={`= ${money(totals.sgst)}`}><input inputMode="decimal" value={inv.sgstPercent} onChange={(e) => set('sgstPercent', e.target.value.replace(/[^\d.]/g, ''))} /></Field>
            </>
          )}
          {inv.taxMode === 'igst' && (
            <Field label="IGST %" hint={`= ${money(totals.igst)}`}><input inputMode="decimal" value={inv.igstPercent} onChange={(e) => set('igstPercent', e.target.value.replace(/[^\d.]/g, ''))} /></Field>
          )}
          <Field label="Terms and Condition" span={4}>
            <select value={inv.terms} onChange={(e) => set('terms', e.target.value)}>
              {terms.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
          </Field>
        </Section>

        <section className="card totals-card">
          <dl>
            <dt>Gross Amount</dt><dd>{money(totals.gross)}</dd>
            <dt>Service fees</dt><dd>{money(totals.serviceFee)}</dd>
            <dt>Total Taxable Value</dt><dd>{money(totals.taxable)}</dd>
            {inv.taxMode === 'cgst_sgst' && (<><dt>CGST</dt><dd>{money(totals.cgst)}</dd><dt>SGST</dt><dd>{money(totals.sgst)}</dd></>)}
            {inv.taxMode === 'igst' && (<><dt>IGST</dt><dd>{money(totals.igst)}</dd></>)}
            <dt className="grand">Grand Total</dt><dd className="grand">{money(totals.grandTotal)}</dd>
          </dl>
          <div className="words-field">
            <div className="words-head">
              <span className="field-label">Amount in words</span>
              {inv.amountInWordsOverride?.trim() ? (
                <button className="link small" onClick={() => set('amountInWordsOverride', '')}>Use automatic</button>
              ) : (
                <span className="field-hint">Automatic · edit to change wording</span>
              )}
            </div>
            <textarea rows={2} value={inv.amountInWordsOverride?.trim() ? inv.amountInWordsOverride : totals.amountInWords}
              onChange={(e) => set('amountInWordsOverride', e.target.value === totals.amountInWords ? '' : e.target.value)} />
            {inv.amountInWordsOverride?.trim() && inv.amountInWordsOverride.trim() !== totals.amountInWords && (
              <span className="field-hint warn">Manual wording; it won't follow total changes. Automatic: {totals.amountInWords}</span>
            )}
          </div>
        </section>
      </div>

      {showPreview ? (
        <div className="editor-preview">
          <div className="preview-head">
            <span>PDF preview</span>
            <button className="icon" title="Hide preview" aria-label="Hide preview" onClick={togglePreview}>»</button>
          </div>
          <Preview html={html} />
        </div>
      ) : (
        <button className="preview-rail" onClick={togglePreview} title="Show preview" aria-label="Show preview">
          <span>«</span>
          <span className="rail-text">PDF preview</span>
        </button>
      )}
    </div>
  );
}

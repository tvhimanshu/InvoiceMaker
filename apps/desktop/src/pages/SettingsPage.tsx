import { useEffect, useState, type ReactNode } from 'react';
import {
  CURRENCIES,
  CURRENCY_CODES,
  normalizeData,
  uid,
  type AppData,
  type BankAccount,
  type BusinessProfile,
  type CurrencyCode,
  type DateFormat,
  type Settings,
} from '@invoicemaker/core';
import { api } from '../api';
import { Field, Section, Segmented } from '../components/Field';

interface Props {
  data: AppData;
  onSave(settings: Settings): Promise<void>;
  onReplaceData(data: AppData): Promise<void>;
  /** Extra section rendered last (app updates). */
  footer?: ReactNode;
}

const MAX_IMAGE_BYTES = 1024 * 1024;

function readImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith('image/')) return reject(new Error('Please choose an image file.'));
    if (file.size > MAX_IMAGE_BYTES) return reject(new Error('Image is larger than 1 MB. Please use a smaller image.'));
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

function ImageField({ label, value, onChange }: { label: string; value: string; onChange(v: string): void }) {
  const [error, setError] = useState('');
  return (
    <Field label={label} span={2} hint={error || 'PNG or JPG, under 1 MB'}>
      <div className="image-field">
        <div className="image-box">{value ? <img src={value} alt="" /> : <span className="muted">None</span>}</div>
        <span className="btn small file-btn">
          {value ? 'Change…' : 'Choose image…'}
          <input type="file" accept="image/png,image/jpeg,image/webp" onChange={async (e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (!file) return;
            try { setError(''); onChange(await readImage(file)); } catch (err) { setError((err as Error).message); }
          }} />
        </span>
        {value && <button className="btn small danger" type="button" onClick={(e) => { e.preventDefault(); onChange(''); }}>Remove</button>}
      </div>
    </Field>
  );
}

export function SettingsPage({ data, onSave, onReplaceData, footer }: Props) {
  const [s, setS] = useState<Settings>(data.settings);
  const [dataPath, setDataPath] = useState('');
  const dirty = JSON.stringify(s) !== JSON.stringify(data.settings);

  useEffect(() => { api.dataPath().then(setDataPath); }, []);

  const setProfile = (key: keyof BusinessProfile, value: string) => setS((v) => ({ ...v, profile: { ...v.profile, [key]: value } }));
  const setBank = (id: string, patch: Partial<BankAccount>) => setS((v) => ({ ...v, banks: v.banks.map((b) => (b.id === id ? { ...b, ...patch } : b)) }));
  const p = s.profile;

  const text = (key: keyof BusinessProfile, label: string, span: 1 | 2 | 4 = 1, placeholder = '') => (
    <Field label={label} span={span}>
      <input value={p[key]} placeholder={placeholder} onChange={(e) => setProfile(key, e.target.value)} />
    </Field>
  );

  return (
    <div className="page settings">
      <header className="page-head sticky">
        <div>
          <h1>Settings</h1>
          <p className="muted">These details are printed on every invoice.</p>
        </div>
        <div className="actions">
          {dirty && <button className="btn" onClick={() => setS(data.settings)}>Discard</button>}
          <button className="btn primary" disabled={!dirty} onClick={() => onSave(s)}>Save settings</button>
        </div>
      </header>

      <Section title="Your company">
        {text('name', 'Company name', 2)}
        {text('website', 'Website')}
        {text('financeEmail', 'Finance email', 1, 'For discrepancy contact …')}
        {text('cin', 'CIN')}
        {text('gstin', 'GSTIN')}
        {text('lutNo', 'LUT No.')}
        {text('jurisdiction', 'Jurisdiction', 1, 'Indore(M.P.) India')}
        {text('address', 'Address (footer)', 4)}
        {text('itemsNote', 'Note under projects', 4)}
        <ImageField label="Logo" value={p.logoDataUrl} onChange={(v) => setProfile('logoDataUrl', v)} />
        <ImageField label="Signature" value={p.signatureDataUrl} onChange={(v) => setProfile('signatureDataUrl', v)} />
        <Field label="Accent colour" hint={p.accentColor}>
          <input type="color" value={p.accentColor} onChange={(e) => setProfile('accentColor', e.target.value)} />
        </Field>
      </Section>

      <Section
        title="Bank accounts"
        actions={<button className="btn small" onClick={() => setS((v) => ({ ...v, banks: [...v.banks, { id: uid(), label: 'New bank', accountName: '', accountNo: '', bankName: '', branch: '', ifsc: '', swift: '', routingNo: '' }] }))}>+ Add bank</button>}
      >
        {s.banks.map((b) => (
          <div className="sub-card span-4" key={b.id}>
            <div className="grid">
              <Field label="Name in dropdown"><input value={b.label} onChange={(e) => setBank(b.id, { label: e.target.value })} /></Field>
              <Field label="Bank name on PDF"><input value={b.bankName} onChange={(e) => setBank(b.id, { bankName: e.target.value })} /></Field>
              <Field label="Branch"><input value={b.branch} onChange={(e) => setBank(b.id, { branch: e.target.value })} /></Field>
              <Field label="Account name (optional)"><input value={b.accountName} onChange={(e) => setBank(b.id, { accountName: e.target.value })} /></Field>
              <Field label="Account No."><input value={b.accountNo} onChange={(e) => setBank(b.id, { accountNo: e.target.value })} /></Field>
              <Field label="IFSC"><input value={b.ifsc} onChange={(e) => setBank(b.id, { ifsc: e.target.value.toUpperCase() })} /></Field>
              <Field label="SWIFT"><input value={b.swift} onChange={(e) => setBank(b.id, { swift: e.target.value.toUpperCase() })} /></Field>
              <Field label="Routing No. (USD, optional)"><input value={b.routingNo} onChange={(e) => setBank(b.id, { routingNo: e.target.value })} /></Field>
            </div>
            <button className="btn small danger" disabled={s.banks.length === 1}
              onClick={() => confirm(`Remove ${b.label}?`) && setS((v) => ({ ...v, banks: v.banks.filter((x) => x.id !== b.id) }))}>Remove bank</button>
          </div>
        ))}
      </Section>

      <Section
        title="HSN/SAC codes"
        actions={<button className="btn small" onClick={() => setS((v) => ({ ...v, hsnCodes: [...v.hsnCodes, { code: '', description: '' }] }))}>+ Add code</button>}
      >
        {s.hsnCodes.map((h, i) => (
          <div className="row span-4" key={i}>
            <input className="w-code" value={h.code} placeholder="Code" onChange={(e) => setS((v) => ({ ...v, hsnCodes: v.hsnCodes.map((x, j) => (j === i ? { ...x, code: e.target.value } : x)) }))} />
            <input value={h.description} placeholder="Description (not printed)" onChange={(e) => setS((v) => ({ ...v, hsnCodes: v.hsnCodes.map((x, j) => (j === i ? { ...x, description: e.target.value } : x)) }))} />
            <button className="icon danger" title="Remove" onClick={() => setS((v) => ({ ...v, hsnCodes: v.hsnCodes.filter((_, j) => j !== i) }))}>✕</button>
          </div>
        ))}
      </Section>

      <Section
        title="Terms and Condition options"
        actions={<button className="btn small" onClick={() => setS((v) => ({ ...v, termsOptions: [...v.termsOptions, ''] }))}>+ Add option</button>}
      >
        {s.termsOptions.map((t, i) => (
          <div className="row span-4" key={i}>
            <input value={t} placeholder="Invoice will be due …" onChange={(e) => setS((v) => ({ ...v, termsOptions: v.termsOptions.map((x, j) => (j === i ? e.target.value : x)) }))} />
            <button className="icon danger" title="Remove" onClick={() => setS((v) => ({ ...v, termsOptions: v.termsOptions.filter((_, j) => j !== i) }))}>✕</button>
          </div>
        ))}
      </Section>

      <Section title="Defaults for new invoices">
        <Field label="First invoice number" hint="Later invoices continue from the last one">
          <input value={s.invoiceNoStart} onChange={(e) => setS((v) => ({ ...v, invoiceNoStart: e.target.value }))} />
        </Field>
        <Field label="Currency">
          <select value={s.defaultCurrency} onChange={(e) => setS((v) => ({ ...v, defaultCurrency: e.target.value as CurrencyCode }))}>
            {CURRENCY_CODES.map((c) => <option key={c} value={c}>{CURRENCIES[c].label} ({c})</option>)}
          </select>
        </Field>
        <Field label="Date format" span={2}>
          <Segmented<DateFormat> value={s.defaultDateFormat} onChange={(val) => setS((v) => ({ ...v, defaultDateFormat: val }))}
            options={[{ value: 'dd/mm/yyyy', label: 'DD/MM/YYYY' }, { value: 'mm/dd/yyyy', label: 'MM/DD/YYYY' }]} />
        </Field>
      </Section>

      <Section title="Backup">
        <div className="span-4 backup">
          <p className="muted">All data is stored offline at <code>{dataPath}</code>. Export a backup regularly, or to move to another computer.</p>
          <div className="row">
            <button className="btn" onClick={() => api.exportBackup(data)}>Export backup…</button>
            <button className="btn" onClick={async () => {
              let raw: unknown;
              try {
                raw = await api.importBackup();
              } catch {
                alert('That file is not a valid Invoice Maker backup.');
                return;
              }
              if (!raw) return;
              const next = normalizeData(raw);
              if (confirm(`Replace current data with the backup (${next.invoices.length} invoices)? Current data will be overwritten.`)) {
                await onReplaceData(next);
                setS(next.settings);
              }
            }}>Import backup…</button>
          </div>
        </div>
      </Section>

      {footer}
    </div>
  );
}

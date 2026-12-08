import { useMemo, useState } from 'react';
import { emptyClient, sortedClients, uid, validateClient, type AppData, type SavedClient } from '@invoicemaker/core';
import { Field, Section } from '../components/Field';

interface Props {
  data: AppData;
  onSave(client: SavedClient): Promise<void>;
  onDelete(client: SavedClient): Promise<void>;
  onNewInvoice(client: SavedClient): void;
}

export function ClientsPage({ data, onSave, onDelete, onNewInvoice }: Props) {
  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState<SavedClient | null>(null);
  const [errors, setErrors] = useState<string[]>([]);

  const usage = useMemo(() => {
    const count = new Map<string, number>();
    for (const inv of data.invoices) {
      const key = inv.client.company.trim().toLowerCase();
      count.set(key, (count.get(key) ?? 0) + 1);
    }
    return count;
  }, [data.invoices]);

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return sortedClients(data).filter((c) => !q || [c.company, c.contactName, c.gstin, c.address].some((v) => v.toLowerCase().includes(q)));
  }, [data, query]);

  const startNew = () => { setErrors([]); setEditing({ id: uid(), updatedAt: '', ...emptyClient() }); };
  const startEdit = (c: SavedClient) => { setErrors([]); setEditing({ ...c }); };
  const set = (key: keyof SavedClient, value: string) => setEditing((c) => (c ? { ...c, [key]: value } : c));

  const save = async () => {
    if (!editing) return;
    const problems = validateClient(editing, data);
    setErrors(problems);
    if (problems.length) return;
    await onSave(editing);
    setEditing(null);
  };

  const isNew = editing ? !data.clients.some((c) => c.id === editing.id) : false;

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <h1>Clients</h1>
          <p className="muted">Saved Bill To details. Pick one in an invoice instead of typing it again.</p>
        </div>
        <div className="actions">
          {data.clients.length > 0 && (
            <input className="search" placeholder="Search company, client, GST, address…" value={query} onChange={(e) => setQuery(e.target.value)} />
          )}
          <button className="btn primary" onClick={startNew}>+ Add client</button>
        </div>
      </header>

      {editing && (
        <form onSubmit={(e) => { e.preventDefault(); save(); }}>
          <Section
            title={isNew ? 'New client' : `Edit ${editing.company || 'client'}`}
            actions={
              <div className="actions">
                <button type="button" className="btn" onClick={() => setEditing(null)}>Cancel</button>
                <button type="submit" className="btn primary">Save client</button>
              </div>
            }
          >
            {errors.length > 0 && <div className="alert span-4">{errors.map((e) => <span key={e}>{e}</span>)}</div>}
            <Field label="Company" span={2}>
              <input autoFocus value={editing.company} placeholder="Company name" onChange={(e) => set('company', e.target.value)} />
            </Field>
            <Field label="GST Number" span={2}>
              <input value={editing.gstin} placeholder="GST Number" onChange={(e) => set('gstin', e.target.value.toUpperCase())} />
            </Field>
            <Field label="Client" span={2}>
              <input value={editing.contactName} placeholder="Client name" onChange={(e) => set('contactName', e.target.value)} />
            </Field>
            <Field label="Address" span={2}>
              <textarea className="one-line" rows={1} value={editing.address} placeholder="Address, country" onChange={(e) => set('address', e.target.value)} />
            </Field>
          </Section>
        </form>
      )}

      {data.clients.length === 0 ? (
        !editing && (
          <div className="empty">
            <h2>No saved clients yet</h2>
            <p className="muted">Clients are saved automatically when you save an invoice, or add one here.</p>
            <button className="btn primary" onClick={startNew}>+ Add client</button>
          </div>
        )
      ) : (
        <div className="card table-card">
          <table className="table">
            <thead>
              <tr>
                <th>Company</th>
                <th>Client</th>
                <th className="col-client">GST Number</th>
                <th>Address</th>
                <th className="num">Invoices</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {rows.map((c) => (
                <tr key={c.id} onDoubleClick={() => startEdit(c)}>
                  <td className="strong">{c.company}</td>
                  <td>{c.contactName || <span className="muted">—</span>}</td>
                  <td className="col-client">{c.gstin || <span className="muted">—</span>}</td>
                  <td className="muted clip" title={c.address}>{c.address || '—'}</td>
                  <td className="num">{usage.get(c.company.trim().toLowerCase()) ?? 0}</td>
                  <td className="row-actions">
                    <button className="btn small" onClick={() => onNewInvoice(c)}>Invoice</button>
                    <button className="btn small" onClick={() => startEdit(c)}>Edit</button>
                    <button
                      className="btn small danger"
                      onClick={() => {
                        if (confirm(`Remove ${c.company} from saved clients? Existing invoices are not changed.`)) {
                          if (editing?.id === c.id) setEditing(null);
                          onDelete(c);
                        }
                      }}
                    >
                      Delete
                    </button>
                  </td>
                </tr>
              ))}
              {rows.length === 0 && (
                <tr><td colSpan={6} className="muted center">No clients match “{query}”.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

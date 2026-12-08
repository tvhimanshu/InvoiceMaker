import { useMemo, useState } from 'react';
import { computeTotals, formatDate, formatMoneyWithSymbol, type AppData, type Invoice } from '@invoicemaker/core';

interface Props {
  data: AppData;
  onOpen(invoice: Invoice): void;
  onNew(): void;
  onDuplicate(invoice: Invoice): void;
  onDelete(invoice: Invoice): void;
}

export function InvoiceList({ data, onOpen, onNew, onDuplicate, onDelete }: Props) {
  const [query, setQuery] = useState('');

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return [...data.invoices]
      .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt))
      .filter((i) =>
        !q ||
        [i.invoiceNo, i.refNo, i.client.company, i.client.contactName, ...i.items.map((x) => x.description)].some((s) => s.toLowerCase().includes(q)),
      )
      .map((invoice) => ({ invoice, totals: computeTotals(invoice) }));
  }, [data.invoices, query]);

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <h1>Invoices</h1>
          <p className="muted">{data.invoices.length} saved on this computer</p>
        </div>
        <input className="search" placeholder="Search number, company, client, project…" value={query} onChange={(e) => setQuery(e.target.value)} />
      </header>

      {data.invoices.length === 0 ? (
        <div className="empty">
          <h2>No invoices yet</h2>
          <p className="muted">Create your first invoice. Check your company and bank details in Settings first.</p>
          <button className="btn primary" onClick={onNew}>+ New invoice</button>
        </div>
      ) : (
        <div className="card table-card">
          <table className="table">
            <thead>
              <tr>
                <th>Invoice No.</th>
                <th>Date</th>
                <th>Company</th>
                <th className="col-client">Client</th>
                <th className="num">Grand Total</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {rows.map(({ invoice, totals }) => (
                <tr key={invoice.id} onDoubleClick={() => onOpen(invoice)}>
                  <td><button className="link" onClick={() => onOpen(invoice)}>{invoice.invoiceNo}</button></td>
                  <td>{formatDate(invoice.date, invoice.dateFormat)}</td>
                  <td>{invoice.client.company}</td>
                  <td className="muted col-client">{invoice.client.contactName}</td>
                  <td className="num strong">{formatMoneyWithSymbol(totals.grandTotal, invoice.currency)}</td>
                  <td className="row-actions">
                    <button className="btn small" onClick={() => onOpen(invoice)}>Open</button>
                    <button className="btn small" onClick={() => onDuplicate(invoice)}>Duplicate</button>
                    <button
                      className="btn small danger"
                      onClick={() => {
                        if (confirm(`Delete invoice ${invoice.invoiceNo}? This cannot be undone.`)) onDelete(invoice);
                      }}
                    >
                      Delete
                    </button>
                  </td>
                </tr>
              ))}
              {rows.length === 0 && (
                <tr><td colSpan={6} className="muted center">No invoices match “{query}”.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

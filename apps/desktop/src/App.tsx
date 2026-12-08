import { useCallback, useEffect, useState } from 'react';
import {
  duplicateInvoice,
  newInvoice,
  rememberClient,
  removeClient,
  removeInvoice,
  upsertClient,
  upsertInvoice,
  type AppData,
  type Invoice,
  type SavedClient,
  type Settings,
} from '@invoicemaker/core';
import { api } from './api';
import { InvoiceList } from './pages/InvoiceList';
import { InvoiceEditor } from './pages/InvoiceEditor';
import { SettingsPage } from './pages/SettingsPage';
import { ClientsPage } from './pages/ClientsPage';
import { UpdateBanner, UpdatesSettings, useUpdates } from './updates';

type View = { name: 'list' } | { name: 'editor'; invoice: Invoice; isNew: boolean } | { name: 'clients' } | { name: 'settings' };

export default function App() {
  const [data, setData] = useState<AppData | null>(null);
  const [view, setView] = useState<View>({ name: 'list' });
  const [toast, setToast] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const updates = useUpdates();

  useEffect(() => {
    api.load().then(setData).catch((e) => setError(`Could not load data: ${e}`));
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3000);
    return () => clearTimeout(t);
  }, [toast]);

  const persist = useCallback(async (next: AppData) => {
    setData(next);
    try {
      await api.save(next);
    } catch (e) {
      setError(`Could not save: ${e}`);
      throw e;
    }
  }, []);

  if (error) return <div className="fatal">{error}</div>;
  if (!data) return <div className="loading">Loading…</div>;

  const openNew = () => setView({ name: 'editor', invoice: newInvoice(data), isNew: true });
  const openNewFor = (c: SavedClient) => {
    const invoice = newInvoice(data);
    invoice.client = { company: c.company, address: c.address, contactName: c.contactName, gstin: c.gstin };
    setView({ name: 'editor', invoice, isNew: true });
  };

  return (
    <div className="app">
      <aside className="sidebar">
        <div className="brand">
          <span className="brand-mark">IM</span>
          <span>Invoice Maker</span>
        </div>
        <button className="btn primary block" onClick={openNew}>+ New invoice</button>
        <nav>
          <button className={view.name === 'list' ? 'active' : ''} onClick={() => setView({ name: 'list' })}>
            Invoices <span className="count">{data.invoices.length}</span>
          </button>
          <button className={view.name === 'clients' ? 'active' : ''} onClick={() => setView({ name: 'clients' })}>
            Clients <span className="count">{data.clients.length}</span>
          </button>
          <button className={view.name === 'settings' ? 'active' : ''} onClick={() => setView({ name: 'settings' })}>
            Settings
          </button>
        </nav>
        <UpdateBanner updates={updates} onDetails={() => setView({ name: 'settings' })} />
        <div className="sidebar-foot">Works offline · data stays on this computer</div>
      </aside>

      <main className="main">
        {view.name === 'list' && (
          <InvoiceList
            data={data}
            onOpen={(invoice) => setView({ name: 'editor', invoice, isNew: false })}
            onNew={openNew}
            onDuplicate={(invoice) => setView({ name: 'editor', invoice: duplicateInvoice(data, invoice), isNew: true })}
            onDelete={async (invoice) => {
              await persist(removeInvoice(data, invoice.id));
              setToast(`Deleted ${invoice.invoiceNo}`);
            }}
          />
        )}
        {view.name === 'editor' && (
          <InvoiceEditor
            key={view.invoice.id}
            data={data}
            initial={view.invoice}
            isNew={view.isNew}
            onSave={async (invoice) => {
              await persist(rememberClient(upsertInvoice(data, invoice), invoice.client));
              setView({ name: 'editor', invoice, isNew: false });
            }}
            onSaveClient={async (client) => {
              await persist(upsertClient(data, client));
            }}
            onClose={() => setView({ name: 'list' })}
            notify={setToast}
          />
        )}
        {view.name === 'clients' && (
          <ClientsPage
            data={data}
            onSave={async (client) => {
              const isNew = !data.clients.some((c) => c.id === client.id);
              await persist(upsertClient(data, client));
              setToast(isNew ? `Added ${client.company.trim()}` : `Saved ${client.company.trim()}`);
            }}
            onDelete={async (client) => {
              await persist(removeClient(data, client.id));
              setToast(`Removed ${client.company}`);
            }}
            onNewInvoice={openNewFor}
          />
        )}
        {view.name === 'settings' && (
          <SettingsPage
            data={data}
            onSave={async (settings: Settings) => {
              await persist({ ...data, settings });
              setToast('Settings saved');
            }}
            footer={<UpdatesSettings updates={updates} />}
            onReplaceData={async (next) => {
              await persist(next);
              setToast('Backup imported');
            }}
          />
        )}
      </main>
      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}

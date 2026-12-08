import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import type { AppData } from '@invoicemaker/core';
import { loadData, saveData } from './storage';

interface DataState {
  data: AppData | null;
  error: string | null;
  update(next: AppData): Promise<void>;
}

const Ctx = createContext<DataState | null>(null);

export function DataProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<AppData | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Serialise writes so a slow save never overwrites a newer one.
  const queue = useRef(Promise.resolve());

  useEffect(() => {
    loadData().then(setData).catch((e) => setError(String(e)));
  }, []);

  const update = useCallback(async (next: AppData) => {
    setData(next);
    const run = queue.current.then(() => saveData(next));
    queue.current = run.catch(() => {});
    await run;
  }, []);

  return <Ctx.Provider value={{ data, error, update }}>{children}</Ctx.Provider>;
}

export function useData() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useData must be used inside DataProvider');
  return ctx;
}

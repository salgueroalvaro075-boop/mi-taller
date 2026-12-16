import { openDB, type IDBPDatabase } from 'idb';

export const TABLES = [
  'clients', 'trucks', 'work_orders', 'work_order_items',
  'work_order_events', 'payments', 'profiles', 'workshop_settings'
] as const;
export type TableName = (typeof TABLES)[number];

let dbp: Promise<IDBPDatabase> | null = null;
export function db() {
  if (!dbp) {
    dbp = openDB('taller-db', 1, {
      upgrade(d) {
        for (const t of TABLES) d.createObjectStore(t, { keyPath: 'id' });
        d.createObjectStore('outbox', { keyPath: 'id' });
        d.createObjectStore('meta');
      }
    });
  }
  return dbp;
}

export async function getAll<T>(store: string): Promise<T[]> {
  return (await db()).getAll(store) as Promise<T[]>;
}

export async function clearLocalData() {
  const d = await db();
  for (const t of TABLES) await d.clear(t);
  await d.clear('outbox');
  await d.delete('meta', 'me');
  await d.delete('meta', 'lastSync');
  emitChange();
}

const listeners = new Set<() => void>();
export const onChange = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };
export const emitChange = () => listeners.forEach((f) => f());

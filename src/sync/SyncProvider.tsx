import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { runSync, type SyncResult } from './engine';
import { db, getAll, onChange } from '../storage/db';
import type { OutboxOp } from '../types';
import { useUI } from '../components/ui';

interface SyncState {
  online: boolean; syncing: boolean; pending: number; problems: number; lastSync: string | null;
  ops: OutboxOp[]; pendingIds: Set<string>; syncNow(): Promise<SyncResult>;
}
const Ctx = createContext<SyncState>(null as any);
export const useSync = () => useContext(Ctx);

export function SyncProvider({ children }: { children: ReactNode }) {
  const { toast } = useUI();
  const [netOk, setNetOk] = useState(navigator.onLine);
  const [reach, setReach] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [ops, setOps] = useState<OutboxOp[]>([]);
  const [lastSync, setLastSync] = useState<string | null>(null);
  const timer = useRef<number>();

  const refresh = useCallback(async () => {
    setOps(await getAll<OutboxOp>('outbox'));
    setLastSync(((await (await db()).get('meta', 'lastSync')) as string) || null);
  }, []);

  const syncNow = useCallback(async () => {
    setSyncing(true);
    const r = await runSync();
    setSyncing(false);
    setReach(!r.offline);
    if (r.errors > 0) toast(`${r.errors} operación(es) no se pudieron sincronizar. Revísalas en Configuración.`, 'err');
    else if (r.message) toast(r.message, 'err');
    await refresh();
    return r;
  }, [refresh, toast]);

  useEffect(() => {
    refresh();
    const off = onChange(refresh);
    const goOn = () => { setNetOk(true); syncNow(); };
    const goOff = () => setNetOk(false);
    const req = () => { window.clearTimeout(timer.current); timer.current = window.setTimeout(syncNow, 400); };
    const vis = () => { if (document.visibilityState === 'visible') syncNow(); };
    window.addEventListener('online', goOn);
    window.addEventListener('offline', goOff);
    window.addEventListener('sync-request', req);
    document.addEventListener('visibilitychange', vis);
    const iv = window.setInterval(() => { if (navigator.onLine && document.visibilityState === 'visible') syncNow(); }, 30000);
    syncNow();
    return () => {
      off(); window.removeEventListener('online', goOn); window.removeEventListener('offline', goOff);
      window.removeEventListener('sync-request', req); document.removeEventListener('visibilitychange', vis);
      window.clearInterval(iv);
    };
  }, [refresh, syncNow]);

  const value = useMemo<SyncState>(() => ({
    online: netOk && reach, syncing, lastSync, ops, syncNow,
    pending: ops.filter((o) => o.status === 'pending').length,
    problems: ops.filter((o) => o.status !== 'pending').length,
    pendingIds: new Set(ops.map((o) => o.row_id))
  }), [netOk, reach, syncing, lastSync, ops, syncNow]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

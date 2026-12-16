import { supabase } from '../lib/supabase';
import { db, getAll, emitChange, TABLES, type TableName } from '../storage/db';
import type { OutboxOp } from '../types';

const isNet = (e: any) => !e?.code && /fetch|network|load failed|timeout/i.test(String(e?.message || ''));

type PushResult = 'ok' | 'net' | 'conflict' | { error: string };

async function push(op: OutboxOp): Promise<PushResult> {
  try {
    if (op.op === 'insert') {
      // upsert + ignoreDuplicates = un reintento NUNCA duplica el registro
      const { error } = await supabase.from(op.table).upsert(op.payload, { onConflict: 'id', ignoreDuplicates: true });
      return error ? (isNet(error) ? 'net' : { error: error.message }) : 'ok';
    }
    if (op.op === 'update') {
      let q = supabase.from(op.table).update(op.payload).eq('id', op.row_id);
      if (op.base_updated_at) q = q.eq('updated_at', op.base_updated_at); // detecta cambios simultáneos
      const { data, error } = await q.select('id');
      if (error) return isNet(error) ? 'net' : { error: error.message };
      return data && data.length ? 'ok' : 'conflict';
    }
    const { error } = await supabase.from(op.table).delete().eq('id', op.row_id);
    return error ? (isNet(error) ? 'net' : { error: error.message }) : 'ok';
  } catch (e: any) {
    return isNet(e) ? 'net' : { error: e?.message || 'Error desconocido' };
  }
}

async function fetchAll(table: TableName) {
  const out: any[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase.from(table).select('*').order('id').range(from, from + 999);
    if (error) throw error;
    out.push(...(data || []));
    if (!data || data.length < 1000) break;
  }
  return out;
}

async function pull() {
  const d = await db();
  for (const t of TABLES) {
    const remote = await fetchAll(t);
    const tx = d.transaction([t, 'outbox'], 'readwrite');
    const ops = (await tx.objectStore('outbox').getAll()) as OutboxOp[];
    const pending = new Set(ops.filter((o) => o.table === t).map((o) => o.row_id));
    const store = tx.objectStore(t);
    const keys = await store.getAllKeys();
    const remoteIds = new Set(remote.map((r) => r.id));
    for (const r of remote) if (!pending.has(r.id)) await store.put(r);
    for (const k of keys) if (!remoteIds.has(k as string) && !pending.has(k as string)) await store.delete(k);
    await tx.done;
  }
  await d.put('meta', new Date().toISOString(), 'lastSync');
}

export interface SyncResult { ok: boolean; offline?: boolean; pushed: number; errors: number; message?: string }
let running = false;

export async function runSync(): Promise<SyncResult> {
  if (running) return { ok: true, pushed: 0, errors: 0 };
  if (!navigator.onLine) return { ok: false, offline: true, pushed: 0, errors: 0 };
  running = true;
  let pushed = 0, errors = 0;
  try {
    const d = await db();
    const ops = (await getAll<OutboxOp>('outbox')).filter((o) => o.status === 'pending').sort((a, b) => a.seq - b.seq);
    for (const op of ops) {
      const r = await push(op);
      if (r === 'net') return { ok: false, offline: true, pushed, errors };
      if (r === 'ok') { await d.delete('outbox', op.id); pushed++; }
      else {
        errors++;
        await d.put('outbox', {
          ...op,
          status: r === 'conflict' ? 'conflict' : 'error',
          error: r === 'conflict' ? 'Otro administrador modificó este registro antes de sincronizar.' : r.error
        });
      }
    }
    await pull();
    return { ok: errors === 0, pushed, errors };
  } catch (e: any) {
    if (isNet(e)) return { ok: false, offline: true, pushed, errors };
    return { ok: false, pushed, errors, message: e?.message || 'Error de sincronización' };
  } finally {
    running = false;
    emitChange();
  }
}

export const requestSync = () => window.dispatchEvent(new Event('sync-request'));

// Resolver operaciones con problemas
export async function resolveOp(op: OutboxOp, action: 'retry' | 'discard' | 'force') {
  const d = await db();
  if (action === 'discard') {
    await d.delete('outbox', op.id);
  } else {
    let base = op.base_updated_at;
    if (action === 'force') {
      const { data } = await supabase.from(op.table).select('updated_at').eq('id', op.row_id).maybeSingle();
      base = (data as any)?.updated_at ?? base;
    }
    await d.put('outbox', { ...op, status: 'pending', error: undefined, base_updated_at: base });
  }
  emitChange();
  return runSync();
}

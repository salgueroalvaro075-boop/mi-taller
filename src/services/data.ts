import { db, emitChange, type TableName } from '../storage/db';
import { requestSync } from '../sync/engine';
import type { EventKind, OutboxOp } from '../types';
import { nowIso, uuid } from '../utils/format';

let counter = 0;
const nextSeq = () => Date.now() * 1000 + (counter++ % 1000);

/** Guarda en el dispositivo y deja la operación en cola; se sube a Supabase cuando hay Internet. */
export async function insertRow<T extends { id: string }>(table: TableName, row: T) {
  const d = await db();
  const tx = d.transaction([table, 'outbox'], 'readwrite');
  await tx.objectStore(table).put(row);
  const op: OutboxOp = {
    id: uuid(), seq: nextSeq(), table, op: 'insert', row_id: row.id, payload: row,
    base_updated_at: null, status: 'pending', created_at: nowIso()
  };
  await tx.objectStore('outbox').put(op);
  await tx.done;
  emitChange(); requestSync();
}

export async function updateRow(table: TableName, id: string, patch: Record<string, any>) {
  const d = await db();
  const tx = d.transaction([table, 'outbox'], 'readwrite');
  const cur = await tx.objectStore(table).get(id);
  if (!cur) throw new Error('Registro no encontrado');
  const ops = ((await tx.objectStore('outbox').getAll()) as OutboxOp[])
    .filter((o) => o.table === table && o.row_id === id && o.op !== 'delete' && o.status !== 'conflict')
    .sort((a, b) => b.seq - a.seq);
  if (ops[0]) {
    // se fusiona con la operación pendiente de ese mismo registro
    await tx.objectStore('outbox').put({ ...ops[0], payload: { ...ops[0].payload, ...patch }, status: 'pending', error: undefined });
  } else {
    const op: OutboxOp = {
      id: uuid(), seq: nextSeq(), table, op: 'update', row_id: id, payload: patch,
      base_updated_at: cur.updated_at ?? null, status: 'pending', created_at: nowIso()
    };
    await tx.objectStore('outbox').put(op);
  }
  await tx.objectStore(table).put({ ...cur, ...patch });
  await tx.done;
  emitChange(); requestSync();
}

export async function deleteRow(table: TableName, id: string) {
  const d = await db();
  const tx = d.transaction([table, 'outbox'], 'readwrite');
  await tx.objectStore(table).delete(id);
  const ops = ((await tx.objectStore('outbox').getAll()) as OutboxOp[]).filter((o) => o.table === table && o.row_id === id);
  if (ops.some((o) => o.op === 'insert')) {
    for (const o of ops) await tx.objectStore('outbox').delete(o.id); // nunca llegó al servidor
  } else {
    for (const o of ops) await tx.objectStore('outbox').delete(o.id);
    await tx.objectStore('outbox').put({
      id: uuid(), seq: nextSeq(), table, op: 'delete', row_id: id, payload: null,
      base_updated_at: null, status: 'pending', created_at: nowIso()
    } as OutboxOp);
  }
  await tx.done;
  emitChange(); requestSync();
}

export const logEvent = (orderId: string, kind: EventKind, description: string, userId: string) =>
  insertRow('work_order_events', { id: uuid(), order_id: orderId, kind, description, user_id: userId, created_at: nowIso() });

import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useData } from '../modules/DataProvider';
import { useAuth } from '../lib/auth';
import { useSync } from '../sync/SyncProvider';
import { Empty, PageHead, PendingTag, StatusBadge, useUI } from '../components/ui';
import PaymentForm from '../components/PaymentForm';
import { deleteRow, insertRow, logEvent, updateRow } from '../services/data';
import { supabase } from '../lib/supabase';
import { downloadOrderPdf } from '../utils/pdf';
import { ITEM_LABEL, METHOD_LABEL, STATUS_LABEL, fmtDateTime, money, nowIso, orderCode, uuid } from '../utils/format';
import type { ItemStatus, OrderStatus } from '../types';

const NEXT: Record<OrderStatus, OrderStatus[]> = {
  en_reparacion: ['terminado'], terminado: ['entregado', 'en_reparacion'], entregado: ['terminado']
};

export default function OrdenDetalle() {
  const { id } = useParams();
  const d = useData();
  const { profile, isPrincipal } = useAuth();
  const { online, syncNow, pendingIds } = useSync();
  const { toast, confirm } = useUI();
  const [note, setNote] = useState('');
  const [noteKind, setNoteKind] = useState<'avance' | 'observacion'>('avance');
  const [ni, setNi] = useState({ description: '', price: '' });
  const [rep, setRep] = useState<{ d: string; g: string } | null>(null);

  const order = d.orderMap.get(id!);
  if (!d.loaded) return <p>Cargando…</p>;
  if (!order) return <Empty text="Orden no encontrada" />;
  const uid = profile!.id;
  const sum = d.summary.get(order.id) || { total: 0, paid: 0, balance: 0 };
  // Orden cerrada: entregada y sin saldo pendiente => ya no se modifica
  const locked = order.status === 'entregado' && sum.balance <= 0.004;
  const items = d.items.filter((i) => i.order_id === order.id).sort((a, b) => a.created_at.localeCompare(b.created_at));
  const events = d.events.filter((e) => e.order_id === order.id).sort((a, b) => a.created_at.localeCompare(b.created_at));
  const pays = d.payments.filter((p) => p.order_id === order.id).sort((a, b) => b.paid_at.localeCompare(a.paid_at));
  const client = d.clientMap.get(order.client_id), truck = d.truckMap.get(order.truck_id);
  const report = rep ?? { d: order.final_description || '', g: order.final_diagnosis || '' };

  const pdf = async () => {
    try {
      await downloadOrderPdf({ settings: d.settings, order, client, truck, items, events, payments: pays, ...sum, locked, userName: d.userName });
    } catch { toast('No se pudo generar el PDF', 'err'); }
  };
  const setStatus = async (next: OrderStatus) => {
    if (locked) return;
    if (next === 'entregado' && sum.balance > 0.004 &&
      !(await confirm(`La orden tiene un saldo pendiente de ${money(sum.balance)}. ¿Marcarla como entregada de todos modos?`))) return;
    if (next === 'entregado' && sum.balance <= 0.004 &&
      !(await confirm('La orden está cobrada por completo. Al marcarla como entregada quedará CERRADA y ya no se podrá modificar. ¿Continuar?'))) return;
    if (next === 'en_reparacion' && !(await confirm('¿Volver la orden a "En reparación"?'))) return;
    await updateRow('work_orders', order.id, { status: next });
    await logEvent(order.id, 'estado', `Estado: ${STATUS_LABEL[order.status]} → ${STATUS_LABEL[next]}`, uid);
    toast('Estado actualizado');
  };
  const addNote = async () => {
    if (locked || !note.trim()) return;
    await logEvent(order.id, noteKind, note.trim(), uid); setNote(''); toast('Registrado');
  };
  const addItem = async () => {
    if (locked) return;
    if (!ni.description.trim()) return toast('Describa el trabajo', 'err');
    const price = Math.round((parseFloat(ni.price) || 0) * 100) / 100, n = nowIso();
    await insertRow('work_order_items', { id: uuid(), order_id: order.id, description: ni.description.trim(), price, status: 'pendiente', created_at: n, updated_at: n });
    await logEvent(order.id, 'trabajo', `Trabajo agregado: ${ni.description.trim()} (${money(price)})`, uid);
    setNi({ description: '', price: '' });
  };
  const changePrice = async (itemId: string, raw: string) => {
    if (locked) return;
    const it = items.find((i) => i.id === itemId)!;
    const price = Math.round((parseFloat(raw) || 0) * 100) / 100;
    if (price === Number(it.price)) return;
    if (price < 0 || sum.total - Number(it.price) + price < sum.paid - 0.004) { toast('El total no puede quedar por debajo de lo ya pagado', 'err'); return; }
    await updateRow('work_order_items', itemId, { price });
    await logEvent(order.id, 'trabajo', `Precio modificado: ${it.description} ${money(Number(it.price))} → ${money(price)}`, uid);
  };
  const removeItem = async (itemId: string) => {
    if (locked) return;
    const it = items.find((i) => i.id === itemId)!;
    if (sum.total - Number(it.price) < sum.paid - 0.004) return toast('No se puede quitar: el total quedaría por debajo de lo ya pagado', 'err');
    if (!(await confirm(`¿Quitar el trabajo "${it.description}"?`, { danger: true, okText: 'Quitar' }))) return;
    await deleteRow('work_order_items', itemId);
    await logEvent(order.id, 'trabajo', `Trabajo eliminado: ${it.description}`, uid);
  };
  const saveReport = async () => {
    if (locked) return;
    await updateRow('work_orders', order.id, { final_description: report.d.trim() || null, final_diagnosis: report.g.trim() || null });
    await logEvent(order.id, 'informe', 'Informe final de reparación actualizado', uid);
    setRep(null); toast('Informe guardado');
  };
  const voidPay = async (pid: string) => {
    if (locked && !(await confirm('Esta orden está CERRADA. Anular el pago la reabrirá con saldo pendiente. ¿Continuar?', { danger: true }))) return;
    const reason = window.prompt('Motivo de la anulación del pago:');
    if (!reason?.trim()) return;
    const { error } = await supabase.rpc('void_payment', { p_id: pid, p_reason: reason });
    if (error) return toast(error.message, 'err');
    toast('Pago anulado'); syncNow();
  };

  return (
    <>
      <PageHead title={orderCode(order)}>
        <button className="btn" onClick={pdf}>📄 Descargar PDF</button>
        {!locked && NEXT[order.status].map((s) => <button key={s} className={'btn ' + (s === 'en_reparacion' ? '' : 'primary')} onClick={() => setStatus(s)}>
          {s === 'en_reparacion' ? '↩ Reabrir' : s === 'terminado' && order.status === 'entregado' ? '↩ Volver a Terminado' : 'Marcar ' + STATUS_LABEL[s].toLowerCase()}</button>)}
      </PageHead>
      {locked && <div className="banner" style={{ borderRadius: 10, marginBottom: 12 }}>🔒 Orden cerrada: fue entregada y está cobrada por completo. Ya no puede modificarse; solo puedes descargar el PDF.</div>}
      <div className="card">
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <div><b><Link to={'/clientes/' + order.client_id}>{client?.name}</Link></b> · <Link to={'/camiones/' + order.truck_id}>{truck?.plate}</Link> <span className="muted">{truck?.brand} {truck?.model}</span></div>
          <div><StatusBadge s={order.status} /> {locked && <span className="badge">🔒 Cerrada</span>} {pendingIds.has(order.id) && <PendingTag />}</div></div>
        <p style={{ marginBottom: 4 }}><b>Problema reportado:</b> {order.problem}</p>
        <small className="muted">Creada {fmtDateTime(order.created_at)} por {d.userName(order.created_by)}</small>
      </div>

      <div className="grid">
        <div className="stat"><small>Total</small><b>{money(sum.total)}</b></div>
        <div className="stat"><small>Pagado</small><b className="pos">{money(sum.paid)}</b></div>
        <div className="stat" style={{ borderLeftColor: 'var(--err)' }}><small>Saldo pendiente</small><b className={sum.balance ? 'neg' : ''}>{money(sum.balance)}</b></div>
      </div>

      <div className="card"><h3>Trabajos</h3>
        <div className="tablewrap"><table className="table"><thead><tr><th>Descripción</th><th>Estado</th><th className="right">Precio (Bs)</th><th /></tr></thead><tbody>
          {items.map((i) => (
            <tr key={i.id}><td>{i.description} {pendingIds.has(i.id) && <PendingTag />}</td>
              <td><select disabled={locked} value={i.status} onChange={(e) => updateRow('work_order_items', i.id, { status: e.target.value as ItemStatus })}>
                {(Object.keys(ITEM_LABEL) as ItemStatus[]).map((s) => <option key={s} value={s}>{ITEM_LABEL[s]}</option>)}</select></td>
              <td className="right"><input disabled={locked} style={{ width: 110, textAlign: 'right' }} type="number" step="0.01" min="0" defaultValue={Number(i.price)} key={i.id + i.price}
                onBlur={(e) => changePrice(i.id, e.target.value)} /></td>
              <td>{!locked && <button className="btn small" onClick={() => removeItem(i.id)}>✕</button>}</td></tr>))}
        </tbody></table></div>
        {items.length === 0 && <Empty text="Aún no hay trabajos" />}
        {!locked && <div className="row" style={{ marginTop: 10, flexWrap: 'nowrap' }}>
          <input style={{ flex: 3 }} placeholder="Nuevo trabajo" value={ni.description} onChange={(e) => setNi({ ...ni, description: e.target.value })} />
          <input style={{ flex: 1, minWidth: 90 }} type="number" step="0.01" min="0" placeholder="Bs" value={ni.price} onChange={(e) => setNi({ ...ni, price: e.target.value })} />
          <button className="btn primary" onClick={addItem}>Agregar</button></div>}
      </div>

      <div className="grid2">
        <div className="card"><h3>Avances y observaciones</h3>
          {!locked && <>
            <div className="row" style={{ marginBottom: 8 }}>
              <select style={{ width: 150 }} value={noteKind} onChange={(e) => setNoteKind(e.target.value as any)}><option value="avance">Avance</option><option value="observacion">Observación</option></select></div>
            <textarea placeholder="Escriba el avance u observación…" value={note} onChange={(e) => setNote(e.target.value)} />
            <div className="row end" style={{ margin: '8px 0 14px' }}><button className="btn primary" onClick={addNote}>Registrar</button></div></>}
          <div className="timeline">{events.filter((e) => e.kind === 'avance' || e.kind === 'observacion').reverse().map((e) => (
            <div className="tl" key={e.id}><small>{fmtDateTime(e.created_at)} · {d.userName(e.user_id)} · {e.kind === 'avance' ? 'Avance' : 'Observación'}</small><div>{e.description}</div></div>))}</div>
        </div>
        <div className="card"><h3>Informe final de reparación</h3>
          <label className="field"><span>Trabajos realizados</span><textarea disabled={locked} value={report.d} onChange={(e) => setRep({ ...report, d: e.target.value })} /></label>
          <label className="field"><span>Diagnóstico / resultado</span><textarea disabled={locked} value={report.g} onChange={(e) => setRep({ ...report, g: e.target.value })} /></label>
          {!locked && <div className="row end"><button className="btn primary" disabled={!rep} onClick={saveReport}>Guardar informe</button></div>}
        </div>
      </div>

      <div className="card"><h3>Pagos</h3>
        {!locked && <PaymentForm orderId={order.id} balance={sum.balance} />}
        <div className="tablewrap" style={{ marginTop: 12 }}><table className="table"><tbody>{pays.map((p) => (
          <tr key={p.id} style={p.status === 'anulado' ? { opacity: .55, textDecoration: 'line-through' } : undefined}>
            <td>{fmtDateTime(p.paid_at)}</td><td>{METHOD_LABEL[p.method]}</td><td>{d.userName(p.registered_by)} {pendingIds.has(p.id) && <PendingTag />}</td>
            <td className="right"><b>{money(Number(p.amount))}</b></td>
            <td>{p.status === 'anulado' ? <span className="badge err">Anulado</span> :
              isPrincipal && online && !pendingIds.has(p.id) && <button className="btn small" onClick={() => voidPay(p.id)}>Anular</button>}</td></tr>))}</tbody></table>
          {pays.length === 0 && <Empty text="Sin pagos registrados" />}</div>
      </div>

      <div className="card"><h3>Historial de modificaciones</h3>
        <div className="timeline">{events.slice().reverse().map((e) => (
          <div className="tl" key={e.id}><small>{fmtDateTime(e.created_at)} · {d.userName(e.user_id)}</small><div>{e.description}</div></div>))}</div>
      </div>
    </>
  );
}

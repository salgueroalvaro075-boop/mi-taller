import { useState, type FormEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useData } from '../modules/DataProvider';
import { useAuth } from '../lib/auth';
import { Field, PageHead, useUI } from '../components/ui';
import { insertRow, logEvent } from '../services/data';
import { money, nowIso, uuid } from '../utils/format';

export default function OrdenNueva() {
  const [sp] = useSearchParams();
  const nav = useNavigate();
  const { toast } = useUI();
  const { profile } = useAuth();
  const { clients, trucks } = useData();
  const [clientId, setClientId] = useState(sp.get('cliente') || '');
  const [truckId, setTruckId] = useState(sp.get('camion') || '');
  const [problem, setProblem] = useState('');
  const [rows, setRows] = useState([{ description: '', price: '' }]);
  const [busy, setBusy] = useState(false);
  const myTrucks = trucks.filter((t) => t.client_id === clientId);
  const total = rows.reduce((a, r) => a + (parseFloat(r.price) || 0), 0);
  const setRow = (i: number, k: 'description' | 'price', v: string) => setRows(rows.map((r, j) => (j === i ? { ...r, [k]: v } : r)));

  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (!clientId) return toast('Seleccione el cliente', 'err');
    if (!truckId) return toast('Seleccione el camión', 'err');
    if (!problem.trim()) return toast('Describa el problema reportado', 'err');
    const valid = rows.filter((r) => r.description.trim());
    if (valid.some((r) => (parseFloat(r.price) || 0) < 0)) return toast('Los precios no pueden ser negativos', 'err');
    setBusy(true);
    const id = uuid(), n = nowIso();
    await insertRow('work_orders', {
      id, client_id: clientId, truck_id: truckId, problem: problem.trim(), status: 'en_reparacion',
      final_description: null, final_diagnosis: null, created_by: profile!.id, created_at: n, updated_at: n
    });
    for (const r of valid) await insertRow('work_order_items', {
      id: uuid(), order_id: id, description: r.description.trim(), price: Math.round((parseFloat(r.price) || 0) * 100) / 100,
      status: 'pendiente', created_at: n, updated_at: n });
    await logEvent(id, 'creacion', 'Orden creada. Estado: En reparación', profile!.id);
    toast('Orden creada'); nav('/ordenes/' + id);
  };
  return (
    <>
      <PageHead title="Nueva orden de trabajo" />
      <form className="card form" onSubmit={save}>
        <Field label="Cliente *"><select value={clientId} onChange={(e) => { setClientId(e.target.value); setTruckId(''); }}>
          <option value="">— Seleccione —</option>{clients.slice().sort((a, b) => a.name.localeCompare(b.name)).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>
        <Field label="Camión *"><select value={truckId} onChange={(e) => setTruckId(e.target.value)} disabled={!clientId}>
          <option value="">{clientId && myTrucks.length === 0 ? 'Este cliente no tiene camiones' : '— Seleccione —'}</option>
          {myTrucks.map((t) => <option key={t.id} value={t.id}>{t.plate} {t.brand} {t.model}</option>)}</select></Field>
        <div className="full"><Field label="Problema reportado *"><textarea value={problem} onChange={(e) => setProblem(e.target.value)} /></Field></div>
        <div className="full"><h3>Trabajos a realizar</h3>
          {rows.map((r, i) => (
            <div className="row" key={i} style={{ marginBottom: 8, flexWrap: 'nowrap' }}>
              <input style={{ flex: 3 }} placeholder="Descripción del trabajo" value={r.description} onChange={(e) => setRow(i, 'description', e.target.value)} />
              <input style={{ flex: 1, minWidth: 90 }} type="number" step="0.01" min="0" inputMode="decimal" placeholder="Bs" value={r.price} onChange={(e) => setRow(i, 'price', e.target.value)} />
              <button type="button" className="btn small" onClick={() => setRows(rows.filter((_, j) => j !== i))} disabled={rows.length === 1}>✕</button>
            </div>))}
          <button type="button" className="btn small" onClick={() => setRows([...rows, { description: '', price: '' }])}>+ Agregar trabajo</button>
          <p><b>Total: {money(total)}</b></p>
        </div>
        <div className="full row end"><button type="button" className="btn" onClick={() => nav('/ordenes')}>Cancelar</button><button className="btn primary" disabled={busy}>Crear orden</button></div>
      </form>
    </>
  );
}

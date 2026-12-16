import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useData } from '../modules/DataProvider';
import { Empty, Field, PageHead, StatusBadge, useUI } from '../components/ui';
import { insertRow, updateRow } from '../services/data';
import { fmtDate, money, nowIso, orderCode, uuid } from '../utils/format';

export default function CamionPage() {
  const { id } = useParams();
  const [sp] = useSearchParams();
  const nav = useNavigate();
  const { toast } = useUI();
  const { clients, trucks, orders, items, summary, loaded } = useData();
  const existing = id ? trucks.find((t) => t.id === id) : undefined;
  const [f, setF] = useState({ client_id: sp.get('cliente') || '', plate: '', brand: '', model: '' });
  const [loadedId, setLoadedId] = useState('');
  useEffect(() => {
    if (existing && loadedId !== existing.id) {
      setF({ client_id: existing.client_id, plate: existing.plate, brand: existing.brand || '', model: existing.model || '' });
      setLoadedId(existing.id);
    }
  }, [existing, loadedId]);
  if (id && loaded && !existing) return <Empty text="Camión no encontrado" />;

  const save = async (e: FormEvent) => {
    e.preventDefault();
    const plate = f.plate.trim().toUpperCase();
    if (!f.client_id) return toast('Seleccione el cliente propietario', 'err');
    if (!plate) return toast('La placa es obligatoria', 'err');
    if (trucks.some((t) => t.plate.toUpperCase() === plate && t.id !== existing?.id)) return toast('Ya existe un camión con esa placa', 'err');
    const data = { client_id: f.client_id, plate, brand: f.brand.trim() || null, model: f.model.trim() || null };
    if (existing) await updateRow('trucks', existing.id, data);
    else { const n = nowIso(); await insertRow('trucks', { id: uuid(), ...data, created_at: n, updated_at: n }); }
    toast('Camión guardado'); nav('/camiones');
  };
  const hist = existing ? orders.filter((o) => o.truck_id === existing.id).sort((a, b) => b.created_at.localeCompare(a.created_at)) : [];
  return (
    <>
      <PageHead title={existing ? 'Camión ' + existing.plate : 'Nuevo camión'}>
        {existing && <Link className="btn primary" to={`/ordenes/nueva?cliente=${existing.client_id}&camion=${existing.id}`}>+ Orden</Link>}
      </PageHead>
      <form className="card form" onSubmit={save}>
        <Field label="Cliente propietario *"><select value={f.client_id} onChange={(e) => setF({ ...f, client_id: e.target.value })}>
          <option value="">— Seleccione —</option>{clients.slice().sort((a, b) => a.name.localeCompare(b.name)).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>
        <Field label="Placa *"><input value={f.plate} onChange={(e) => setF({ ...f, plate: e.target.value.toUpperCase() })} /></Field>
        <Field label="Marca"><input value={f.brand} onChange={(e) => setF({ ...f, brand: e.target.value })} /></Field>
        <Field label="Modelo"><input value={f.model} onChange={(e) => setF({ ...f, model: e.target.value })} /></Field>
        <div className="full row end"><button type="button" className="btn" onClick={() => nav('/camiones')}>Cancelar</button><button className="btn primary">Guardar</button></div>
      </form>
      {existing && <div className="card"><h3>Historial de reparaciones</h3>
        {hist.length === 0 ? <Empty text="Sin órdenes anteriores" /> : hist.map((o) => (
          <div key={o.id} style={{ padding: '8px 0', borderBottom: '1px solid var(--line)' }}>
            <div className="row" style={{ justifyContent: 'space-between' }}>
              <span><Link to={'/ordenes/' + o.id}><b>{orderCode(o)}</b></Link> · {fmtDate(o.created_at)}</span>
              <span><StatusBadge s={o.status} /> {money(summary.get(o.id)?.total || 0)}</span></div>
            <div className="muted">{o.problem}</div>
            <small>{items.filter((i) => i.order_id === o.id).map((i) => i.description).join(' · ')}</small>
          </div>))}
      </div>}
    </>
  );
}

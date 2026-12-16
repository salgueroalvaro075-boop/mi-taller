import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useData } from '../modules/DataProvider';
import { Empty, Field, PageHead, StatusBadge, useUI } from '../components/ui';
import { insertRow, updateRow } from '../services/data';
import { money, nowIso, orderCode, uuid, fmtDate } from '../utils/format';

export default function ClientePage() {
  const { id } = useParams();
  const nav = useNavigate();
  const { toast } = useUI();
  const { clients, trucks, orders, summary, debtByClient, loaded } = useData();
  const existing = id ? clients.find((c) => c.id === id) : undefined;
  const [f, setF] = useState({ name: '', phone: '', notes: '' });
  const [loadedId, setLoadedId] = useState('');
  useEffect(() => {
    if (existing && loadedId !== existing.id) {
      setF({ name: existing.name, phone: existing.phone || '', notes: existing.notes || '' });
      setLoadedId(existing.id);
    }
  }, [existing, loadedId]);
  if (id && loaded && !existing) return <Empty text="Cliente no encontrado" />;

  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (!f.name.trim()) return toast('El nombre es obligatorio', 'err');
    const data = { name: f.name.trim(), phone: f.phone.trim() || null, notes: f.notes.trim() || null };
    if (existing) await updateRow('clients', existing.id, data);
    else { const n = nowIso(); await insertRow('clients', { id: uuid(), ...data, created_at: n, updated_at: n }); }
    toast('Cliente guardado'); nav('/clientes');
  };
  const myTrucks = existing ? trucks.filter((t) => t.client_id === existing.id) : [];
  const myOrders = existing ? orders.filter((o) => o.client_id === existing.id).sort((a, b) => b.created_at.localeCompare(a.created_at)) : [];
  return (
    <>
      <PageHead title={existing ? 'Cliente' : 'Nuevo cliente'}>
        {existing && <><Link className="btn" to={'/camiones/nuevo?cliente=' + existing.id}>+ Camión</Link>
          <Link className="btn primary" to={'/ordenes/nueva?cliente=' + existing.id}>+ Orden</Link></>}
      </PageHead>
      <form className="card form" onSubmit={save}>
        <Field label="Nombre o razón social *"><input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
        <Field label="Teléfono"><input inputMode="tel" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} /></Field>
        <div className="full"><Field label="Observaciones"><textarea value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} /></Field></div>
        <div className="full row end"><button type="button" className="btn" onClick={() => nav('/clientes')}>Cancelar</button><button className="btn primary">Guardar</button></div>
      </form>
      {existing && (
        <>
          <div className="stat" style={{ marginBottom: 16 }}><small>Deuda total del cliente</small><b className={debtByClient.get(existing.id) ? 'neg' : ''}>{money(debtByClient.get(existing.id) || 0)}</b></div>
          <div className="card"><h3>Camiones</h3>
            {myTrucks.length === 0 ? <Empty text="Sin camiones" /> : myTrucks.map((t) => <div key={t.id}><Link to={'/camiones/' + t.id}><b>{t.plate}</b></Link> <span className="muted">{t.brand} {t.model}</span></div>)}
          </div>
          <div className="card"><h3>Historial de órdenes</h3>
            {myOrders.length === 0 ? <Empty text="Sin órdenes" /> : <div className="tablewrap"><table className="table"><tbody>{myOrders.map((o) => (
              <tr key={o.id}><td><Link to={'/ordenes/' + o.id}>{orderCode(o)}</Link></td><td>{fmtDate(o.created_at)}</td><td><StatusBadge s={o.status} /></td>
                <td className="right">{money(summary.get(o.id)?.total || 0)}</td></tr>))}</tbody></table></div>}
          </div>
        </>
      )}
    </>
  );
}

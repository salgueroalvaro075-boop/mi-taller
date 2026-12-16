import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useData } from '../modules/DataProvider';
import { useSync } from '../sync/SyncProvider';
import { Empty, PageHead, PendingTag } from '../components/ui';
import { fmtDate, money } from '../utils/format';

export default function Clientes() {
  const { clients, trucks, debtByClient } = useData();
  const { pendingIds } = useSync();
  const nav = useNavigate();
  const [q, setQ] = useState('');
  const list = useMemo(() => clients
    .filter((c) => (c.name + ' ' + (c.phone || '')).toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => a.name.localeCompare(b.name)), [clients, q]);
  return (
    <>
      <PageHead title="Clientes"><Link className="btn primary" to="/clientes/nuevo">+ Nuevo cliente</Link></PageHead>
      <div className="card">
        <input placeholder="🔎 Buscar por nombre o teléfono" value={q} onChange={(e) => setQ(e.target.value)} />
        <div className="tablewrap" style={{ marginTop: 12 }}>
          <table className="table"><thead><tr><th>Nombre</th><th>Teléfono</th><th>Camiones</th><th className="right">Deuda</th><th>Registro</th></tr></thead>
            <tbody>{list.map((c) => (
              <tr key={c.id} className="click" onClick={() => nav('/clientes/' + c.id)}>
                <td><b>{c.name}</b> {pendingIds.has(c.id) && <PendingTag />}</td><td>{c.phone || '—'}</td>
                <td>{trucks.filter((t) => t.client_id === c.id).length}</td>
                <td className={'right ' + (debtByClient.get(c.id) ? 'neg' : 'muted')}>{money(debtByClient.get(c.id) || 0)}</td>
                <td>{fmtDate(c.created_at)}</td></tr>))}
            </tbody></table>
          {list.length === 0 && <Empty text="No hay clientes para mostrar" />}
        </div>
      </div>
    </>
  );
}

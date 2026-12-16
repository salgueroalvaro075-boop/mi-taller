import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useData } from '../modules/DataProvider';
import { useSync } from '../sync/SyncProvider';
import { Empty, PageHead, PendingTag } from '../components/ui';

export default function Camiones() {
  const { trucks, clientMap, orders } = useData();
  const { pendingIds } = useSync();
  const nav = useNavigate();
  const [q, setQ] = useState('');
  const list = useMemo(() => trucks.filter((t) =>
    `${t.plate} ${t.brand || ''} ${t.model || ''} ${clientMap.get(t.client_id)?.name || ''}`.toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => a.plate.localeCompare(b.plate)), [trucks, q, clientMap]);
  return (
    <>
      <PageHead title="Camiones"><Link className="btn primary" to="/camiones/nuevo">+ Nuevo camión</Link></PageHead>
      <div className="card">
        <input placeholder="🔎 Buscar por placa, marca o cliente" value={q} onChange={(e) => setQ(e.target.value)} />
        <div className="tablewrap" style={{ marginTop: 12 }}>
          <table className="table"><thead><tr><th>Placa</th><th>Marca / Modelo</th><th>Cliente</th><th>Órdenes</th></tr></thead>
            <tbody>{list.map((t) => (
              <tr key={t.id} className="click" onClick={() => nav('/camiones/' + t.id)}>
                <td><b>{t.plate}</b> {pendingIds.has(t.id) && <PendingTag />}</td><td>{t.brand} {t.model}</td>
                <td>{clientMap.get(t.client_id)?.name}</td><td>{orders.filter((o) => o.truck_id === t.id).length}</td></tr>))}
            </tbody></table>
          {list.length === 0 && <Empty text="No hay camiones para mostrar" />}
        </div>
      </div>
    </>
  );
}

import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useData } from '../modules/DataProvider';
import { useSync } from '../sync/SyncProvider';
import { Empty, PageHead, PendingTag, StatusBadge } from '../components/ui';
import { buildOrdersListPdf, type PdfFile } from '../utils/pdf';
import PdfPreview from '../components/PdfPreview';
import { STATUS_LABEL, fmtDate, money, orderCode } from '../utils/format';
import type { OrderStatus } from '../types';

export default function Ordenes() {
  const { orders, clientMap, truckMap, summary, settings } = useData();
  const { pendingIds } = useSync();
  const nav = useNavigate();
  const [q, setQ] = useState('');
  const [pv, setPv] = useState<PdfFile | null>(null);
  const [st, setSt] = useState<'' | OrderStatus>('');
  const list = useMemo(() => orders.filter((o) => (!st || o.status === st) &&
    `${orderCode(o)} ${clientMap.get(o.client_id)?.name || ''} ${truckMap.get(o.truck_id)?.plate || ''} ${o.problem}`.toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => b.created_at.localeCompare(a.created_at)), [orders, q, st, clientMap, truckMap]);
  const pdf = async () => setPv(await buildOrdersListPdf({
    settings, title: 'Listado de órdenes de trabajo',
    subtitle: `${st ? STATUS_LABEL[st] : 'Todos los estados'}${q ? ' · Búsqueda: ' + q : ''}`,
    rows: list.map((o) => ({ code: orderCode(o), date: fmtDate(o.created_at), client: clientMap.get(o.client_id)?.name || '', truck: truckMap.get(o.truck_id)?.plate || '',
      status: STATUS_LABEL[o.status], total: summary.get(o.id)?.total || 0, balance: summary.get(o.id)?.balance || 0 }))
  }));
  return (
    <>
      <PageHead title="Órdenes de trabajo"><button className="btn" onClick={pdf} disabled={list.length === 0}>👁 Vista previa PDF</button><Link className="btn primary" to="/ordenes/nueva">+ Nueva orden</Link></PageHead>
      <div className="card">
        <div className="row"><input style={{ flex: 1, minWidth: 200 }} placeholder="🔎 N° de orden, cliente, placa…" value={q} onChange={(e) => setQ(e.target.value)} />
          <select style={{ width: 180 }} value={st} onChange={(e) => setSt(e.target.value as any)}>
            <option value="">Todos los estados</option>{(Object.keys(STATUS_LABEL) as OrderStatus[]).map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}</select></div>
        <div className="tablewrap" style={{ marginTop: 12 }}>
          <table className="table"><thead><tr><th>N°</th><th>Fecha</th><th>Cliente</th><th>Camión</th><th>Estado</th><th className="right">Total</th><th className="right">Saldo</th></tr></thead>
            <tbody>{list.map((o) => { const s = summary.get(o.id); return (
              <tr key={o.id} className="click" onClick={() => nav('/ordenes/' + o.id)}>
                <td><b>{orderCode(o)}</b> {pendingIds.has(o.id) && <PendingTag />}</td><td>{fmtDate(o.created_at)}</td>
                <td>{clientMap.get(o.client_id)?.name}</td><td>{truckMap.get(o.truck_id)?.plate}</td><td><StatusBadge s={o.status} /></td>
                <td className="right">{money(s?.total || 0)}</td><td className={'right ' + (s?.balance ? 'neg' : 'muted')}>{money(s?.balance || 0)}</td></tr>); })}
            </tbody></table>
          {list.length === 0 && <Empty text="No hay órdenes para mostrar" />}
        </div>
      </div>
      {pv && <PdfPreview file={pv} onClose={() => setPv(null)} />}
    </>
  );
}

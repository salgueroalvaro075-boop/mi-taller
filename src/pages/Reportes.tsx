import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useData } from '../modules/DataProvider';
import { useSync } from '../sync/SyncProvider';
import { Empty, PageHead, StatusBadge } from '../components/ui';
import { buildOrdersListPdf, type PdfFile } from '../utils/pdf';
import PdfPreview from '../components/PdfPreview';
import { METHOD_LABEL, STATUS_LABEL, fmtDate, fmtDateTime, localDay, money, monthStartStr, orderCode, weekStart } from '../utils/format';
import type { OrderStatus } from '../types';

type Tab = 'ingresos' | 'pagos' | 'deudas' | 'ordenes' | 'camion' | 'trabajos';
const TABS: [Tab, string][] = [['ingresos', 'Ingresos'], ['pagos', 'Historial de pagos'], ['deudas', 'Deudas y saldos'], ['ordenes', 'Órdenes por estado'], ['camion', 'Historial por camión'], ['trabajos', 'Trabajos realizados']];

export default function Reportes() {
  const d = useData();
  const { online, pending } = useSync();
  const [tab, setTab] = useState<Tab>('ingresos');
  const [pv, setPv] = useState<PdfFile | null>(null);
  const [from, setFrom] = useState(monthStartStr());
  const [to, setTo] = useState(localDay(new Date()));
  const [group, setGroup] = useState<'dia' | 'semana' | 'mes'>('dia');
  const [status, setStatus] = useState<OrderStatus>('en_reparacion');
  const [truckId, setTruckId] = useState('');
  const inRange = (iso: string) => { const x = localDay(iso); return x >= from && x <= to; };

  const paid = useMemo(() => d.payments.filter((p) => p.status === 'confirmado' && inRange(p.paid_at)).sort((a, b) => b.paid_at.localeCompare(a.paid_at)), [d.payments, from, to]); // eslint-disable-line
  const grouped = useMemo(() => {
    const m = new Map<string, number>();
    for (const p of paid) {
      const day = localDay(p.paid_at);
      const k = group === 'dia' ? day : group === 'semana' ? 'Semana del ' + weekStart(day) : day.slice(0, 7);
      m.set(k, (m.get(k) || 0) + Number(p.amount));
    }
    return [...m.entries()].sort((a, b) => b[0].localeCompare(a[0]));
  }, [paid, group]);
  const total = paid.reduce((a, p) => a + Number(p.amount), 0);
  const debts = d.orders.filter((o) => (d.summary.get(o.id)?.balance || 0) > 0.004);
  const ords = d.orders.filter((o) => o.status === status && inRange(o.created_at)).sort((a, b) => b.created_at.localeCompare(a.created_at));
  const truckOrders = d.orders.filter((o) => o.truck_id === truckId).sort((a, b) => b.created_at.localeCompare(a.created_at));
  const jobs = d.items.map((i) => ({ i, o: d.orderMap.get(i.order_id)! })).filter((x) => x.o && inRange(x.o.created_at))
    .sort((a, b) => b.o.created_at.localeCompare(a.o.created_at));

  const pdfOrders = async () => setPv(await buildOrdersListPdf({
    settings: d.settings, title: `Órdenes ${STATUS_LABEL[status].toLowerCase()}`, subtitle: `Período: ${from} a ${to}`,
    rows: ords.map((o) => ({ code: orderCode(o), date: fmtDate(o.created_at), client: d.clientMap.get(o.client_id)?.name || '', truck: d.truckMap.get(o.truck_id)?.plate || '',
      status: STATUS_LABEL[o.status], total: d.summary.get(o.id)?.total || 0, balance: d.summary.get(o.id)?.balance || 0 }))
  }));
  return (
    <>
      <PageHead title="Reportes" />
      {(!online || pending > 0) && <div className="banner" style={{ borderRadius: 10, marginBottom: 12 }}>⚠️ Datos locales posiblemente incompletos: {!online ? 'sin conexión.' : `hay ${pending} cambio(s) sin sincronizar.`}</div>}
      <div className="tabs">{TABS.map(([k, l]) => <button key={k} className={'tab ' + (tab === k ? 'on' : '')} onClick={() => setTab(k)}>{l}</button>)}</div>
      {tab !== 'deudas' && tab !== 'camion' && (
        <div className="card row"><label className="field" style={{ margin: 0 }}><span>Desde</span><input type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></label>
          <label className="field" style={{ margin: 0 }}><span>Hasta</span><input type="date" value={to} onChange={(e) => setTo(e.target.value)} /></label>
          {tab === 'ingresos' && <label className="field" style={{ margin: 0 }}><span>Agrupar por</span><select value={group} onChange={(e) => setGroup(e.target.value as any)}>
            <option value="dia">Día</option><option value="semana">Semana</option><option value="mes">Mes</option></select></label>}
          {tab === 'ordenes' && <label className="field" style={{ margin: 0 }}><span>Estado</span><select value={status} onChange={(e) => setStatus(e.target.value as OrderStatus)}>
            {(Object.keys(STATUS_LABEL) as OrderStatus[]).map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}</select></label>}</div>)}
      <div className="card tablewrap">
        {tab === 'ingresos' && <><h3>Total del período: {money(total)}</h3><table className="table"><thead><tr><th>Período</th><th className="right">Ingresos</th></tr></thead>
          <tbody>{grouped.map(([k, v]) => <tr key={k}><td>{k}</td><td className="right">{money(v)}</td></tr>)}</tbody></table>{grouped.length === 0 && <Empty text="Sin ingresos en el período" />}</>}
        {tab === 'pagos' && <><table className="table"><thead><tr><th>Fecha</th><th>Orden</th><th>Cliente</th><th>Método</th><th>Registró</th><th className="right">Importe</th></tr></thead>
          <tbody>{paid.map((p) => { const o = d.orderMap.get(p.order_id); return <tr key={p.id}><td>{fmtDateTime(p.paid_at)}</td><td>{o && <Link to={'/ordenes/' + o.id}>{orderCode(o)}</Link>}</td>
            <td>{o && d.clientMap.get(o.client_id)?.name}</td><td>{METHOD_LABEL[p.method]}</td><td>{d.userName(p.registered_by)}</td><td className="right">{money(Number(p.amount))}</td></tr>; })}</tbody></table>
          {paid.length === 0 && <Empty text="Sin pagos en el período" />}</>}
        {tab === 'deudas' && <><h3>Saldos pendientes: {money([...d.debtByClient.values()].reduce((a, b) => a + b, 0))}</h3>
          <table className="table"><thead><tr><th>Orden</th><th>Cliente</th><th>Camión</th><th className="right">Total</th><th className="right">Pagado</th><th className="right">Saldo</th></tr></thead>
            <tbody>{debts.map((o) => { const s = d.summary.get(o.id)!; return <tr key={o.id}><td><Link to={'/ordenes/' + o.id}>{orderCode(o)}</Link></td><td>{d.clientMap.get(o.client_id)?.name}</td>
              <td>{d.truckMap.get(o.truck_id)?.plate}</td><td className="right">{money(s.total)}</td><td className="right">{money(s.paid)}</td><td className="right neg">{money(s.balance)}</td></tr>; })}</tbody></table>
          {debts.length === 0 && <Empty text="No hay saldos pendientes" />}</>}
        {tab === 'ordenes' && <><div className="row end" style={{ marginBottom: 8 }}><button className="btn" onClick={pdfOrders} disabled={ords.length === 0}>👁 Vista previa PDF</button></div><table className="table"><thead><tr><th>Orden</th><th>Fecha</th><th>Cliente</th><th>Camión</th><th>Problema</th><th className="right">Total</th></tr></thead>
          <tbody>{ords.map((o) => <tr key={o.id}><td><Link to={'/ordenes/' + o.id}>{orderCode(o)}</Link></td><td>{fmtDate(o.created_at)}</td><td>{d.clientMap.get(o.client_id)?.name}</td>
            <td>{d.truckMap.get(o.truck_id)?.plate}</td><td>{o.problem}</td><td className="right">{money(d.summary.get(o.id)?.total || 0)}</td></tr>)}</tbody></table>
          {ords.length === 0 && <Empty text="Sin órdenes en ese estado y período" />}</>}
        {tab === 'camion' && <><label className="field"><span>Camión</span><select value={truckId} onChange={(e) => setTruckId(e.target.value)}>
          <option value="">— Seleccione —</option>{d.trucks.map((t) => <option key={t.id} value={t.id}>{t.plate} · {d.clientMap.get(t.client_id)?.name}</option>)}</select></label>
          {truckOrders.map((o) => <div key={o.id} style={{ padding: '8px 0', borderBottom: '1px solid var(--line)' }}>
            <Link to={'/ordenes/' + o.id}><b>{orderCode(o)}</b></Link> · {fmtDate(o.created_at)} <StatusBadge s={o.status} /> <b style={{ float: 'right' }}>{money(d.summary.get(o.id)?.total || 0)}</b>
            <div className="muted">{o.problem}</div><small>{d.items.filter((i) => i.order_id === o.id).map((i) => i.description).join(' · ')}</small></div>)}
          {truckId && truckOrders.length === 0 && <Empty text="Sin órdenes" />}</>}
        {tab === 'trabajos' && <><table className="table"><thead><tr><th>Fecha</th><th>Orden</th><th>Camión</th><th>Trabajo</th><th>Estado</th><th className="right">Precio</th></tr></thead>
          <tbody>{jobs.map(({ i, o }) => <tr key={i.id}><td>{fmtDate(o.created_at)}</td><td><Link to={'/ordenes/' + o.id}>{orderCode(o)}</Link></td><td>{d.truckMap.get(o.truck_id)?.plate}</td>
            <td>{i.description}</td><td>{i.status}</td><td className="right">{money(Number(i.price))}</td></tr>)}</tbody></table>{jobs.length === 0 && <Empty text="Sin trabajos en el período" />}</>}
      </div>
      {pv && <PdfPreview file={pv} onClose={() => setPv(null)} />}
    </>
  );
}

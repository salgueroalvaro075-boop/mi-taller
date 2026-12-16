import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useData } from '../modules/DataProvider';
import { Empty, PageHead } from '../components/ui';
import PaymentForm from '../components/PaymentForm';
import { METHOD_LABEL, fmtDateTime, money, orderCode } from '../utils/format';

export default function Pagos() {
  const d = useData();
  const [tab, setTab] = useState<'pagos' | 'deudas'>('pagos');
  const [orderId, setOrderId] = useState('');
  const withDebt = useMemo(() => d.orders.filter((o) => (d.summary.get(o.id)?.balance || 0) > 0.004), [d.orders, d.summary]);
  const pays = useMemo(() => d.payments.slice().sort((a, b) => b.paid_at.localeCompare(a.paid_at)).slice(0, 200), [d.payments]);
  const debtors = [...d.debtByClient.entries()].sort((a, b) => b[1] - a[1]);
  return (
    <>
      <PageHead title="Pagos y deudas" />
      <div className="card"><h3>Registrar pago</h3>
        <label className="field"><span>Orden con saldo pendiente</span><select value={orderId} onChange={(e) => setOrderId(e.target.value)}>
          <option value="">— Seleccione una orden —</option>
          {withDebt.map((o) => <option key={o.id} value={o.id}>{orderCode(o)} · {d.clientMap.get(o.client_id)?.name} · {d.truckMap.get(o.truck_id)?.plate} · saldo {money(d.summary.get(o.id)!.balance)}</option>)}</select></label>
        {orderId && <PaymentForm orderId={orderId} balance={d.summary.get(orderId)?.balance || 0} onDone={() => setOrderId('')} />}
      </div>
      <div className="tabs"><button className={'tab ' + (tab === 'pagos' ? 'on' : '')} onClick={() => setTab('pagos')}>Historial de pagos</button>
        <button className={'tab ' + (tab === 'deudas' ? 'on' : '')} onClick={() => setTab('deudas')}>Deudas por cliente</button></div>
      <div className="card tablewrap">
        {tab === 'pagos' ? (<><table className="table"><thead><tr><th>Fecha</th><th>Orden</th><th>Cliente</th><th>Método</th><th>Registró</th><th className="right">Importe</th></tr></thead><tbody>
          {pays.map((p) => { const o = d.orderMap.get(p.order_id); return (
            <tr key={p.id} style={p.status === 'anulado' ? { opacity: .5, textDecoration: 'line-through' } : undefined}>
              <td>{fmtDateTime(p.paid_at)}</td><td>{o && <Link to={'/ordenes/' + o.id}>{orderCode(o)}</Link>}</td><td>{o && d.clientMap.get(o.client_id)?.name}</td>
              <td>{METHOD_LABEL[p.method]}</td><td>{d.userName(p.registered_by)}</td><td className="right">{money(Number(p.amount))}</td></tr>); })}
        </tbody></table>{pays.length === 0 && <Empty text="Sin pagos" />}</>) : (<><table className="table"><thead><tr><th>Cliente</th><th>Teléfono</th><th className="right">Deuda</th></tr></thead><tbody>
          {debtors.map(([cid, v]) => <tr key={cid}><td><Link to={'/clientes/' + cid}>{d.clientMap.get(cid)?.name}</Link></td><td>{d.clientMap.get(cid)?.phone}</td><td className="right neg">{money(v)}</td></tr>)}
        </tbody></table>{debtors.length === 0 && <Empty text="No hay deudas pendientes" />}</>)}
      </div>
    </>
  );
}

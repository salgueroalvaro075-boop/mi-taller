import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useData } from '../modules/DataProvider';
import { BarChart, PageHead } from '../components/ui';
import { STATUS_LABEL, localDay, money } from '../utils/format';

export default function Dashboard() {
  const { clients, trucks, orders, payments, summary, debtByClient, clientMap } = useData();
  const k = useMemo(() => {
    const today = localDay(new Date()), month = today.slice(0, 7);
    const ok = payments.filter((p) => p.status === 'confirmado');
    const days = Array.from({ length: 7 }, (_, i) => { const d = new Date(); d.setDate(d.getDate() - (6 - i)); return localDay(d); });
    return {
      today: ok.filter((p) => localDay(p.paid_at) === today).reduce((a, p) => a + Number(p.amount), 0),
      month: ok.filter((p) => localDay(p.paid_at).startsWith(month)).reduce((a, p) => a + Number(p.amount), 0),
      pend: [...summary.values()].reduce((a, s) => a + s.balance, 0),
      byStatus: (['en_reparacion', 'terminado', 'entregado'] as const).map((s) => orders.filter((o) => o.status === s).length),
      week: days.map((d) => ({ label: d.slice(5), value: ok.filter((p) => localDay(p.paid_at) === d).reduce((a, p) => a + Number(p.amount), 0) }))
    };
  }, [payments, summary, orders]);
  const debtors = [...debtByClient.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5);
  const st = ['en_reparacion', 'terminado', 'entregado'] as const;
  return (
    <>
      <PageHead title="Panel principal"><Link className="btn primary" to="/ordenes/nueva">+ Nueva orden</Link></PageHead>
      <div className="grid">
        <div className="stat"><small>Clientes</small><b>{clients.length}</b></div>
        <div className="stat"><small>Camiones</small><b>{trucks.length}</b></div>
        {st.map((s, i) => <div className="stat" key={s}><small>{STATUS_LABEL[s]}</small><b>{k.byStatus[i]}</b></div>)}
        <div className="stat"><small>Ingresos de hoy</small><b>{money(k.today)}</b></div>
        <div className="stat"><small>Ingresos del mes</small><b>{money(k.month)}</b></div>
        <div className="stat" style={{ borderLeftColor: 'var(--err)' }}><small>Saldos pendientes</small><b>{money(k.pend)}</b></div>
      </div>
      <div className="grid2">
        <div className="card"><h3>Ingresos últimos 7 días</h3><BarChart data={k.week.map((w) => ({ ...w, text: money(w.value) }))} /></div>
        <div className="card"><h3>Órdenes por estado</h3>
          <BarChart data={st.map((s, i) => ({ label: STATUS_LABEL[s].slice(0, 11), value: k.byStatus[i] }))} />
          <h3 style={{ marginTop: 18 }}>Mayores deudas</h3>
          {debtors.length === 0 && <p className="muted">Sin deudas pendientes 🎉</p>}
          {debtors.map(([id, v]) => <div className="row" key={id} style={{ justifyContent: 'space-between' }}>
            <Link to={'/clientes/' + id}>{clientMap.get(id)?.name}</Link><span className="neg">{money(v)}</span></div>)}
        </div>
      </div>
    </>
  );
}

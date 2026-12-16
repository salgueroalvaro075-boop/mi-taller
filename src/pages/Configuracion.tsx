import { useEffect, useState, type FormEvent } from 'react';
import { useData } from '../modules/DataProvider';
import { useAuth } from '../lib/auth';
import { useSync } from '../sync/SyncProvider';
import { Field, PageHead, useUI } from '../components/ui';
import { updateRow } from '../services/data';
import { resolveOp } from '../sync/engine';
import { fmtDateTime } from '../utils/format';

export default function Configuracion() {
  const { settings } = useData();
  const { isPrincipal } = useAuth();
  const { ops, lastSync, syncNow, online, pending } = useSync();
  const { toast } = useUI();
  const [f, setF] = useState({ name: '', phone: '', address: '' });
  const [inst, setInst] = useState<any>(null);
  useEffect(() => { if (settings) setF({ name: settings.name, phone: settings.phone || '', address: settings.address || '' }); }, [settings?.id]); // eslint-disable-line
  useEffect(() => {
    const h = (e: Event) => { e.preventDefault(); setInst(e); };
    window.addEventListener('beforeinstallprompt', h);
    return () => window.removeEventListener('beforeinstallprompt', h);
  }, []);
  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (!settings || !f.name.trim()) return;
    await updateRow('workshop_settings', settings.id, { name: f.name.trim(), phone: f.phone.trim() || null, address: f.address.trim() || null });
    toast('Configuración guardada');
  };
  const problems = ops.filter((o) => o.status !== 'pending');
  return (
    <>
      <PageHead title="Configuración" />
      <form className="card form" onSubmit={save}>
        <div className="full"><h3>Datos del taller {!isPrincipal && <small className="muted">(solo el administrador principal puede modificar)</small>}</h3></div>
        <Field label="Nombre del taller"><input disabled={!isPrincipal} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
        <Field label="Teléfono"><input disabled={!isPrincipal} value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} /></Field>
        <div className="full"><Field label="Dirección"><input disabled={!isPrincipal} value={f.address} onChange={(e) => setF({ ...f, address: e.target.value })} /></Field></div>
        <div className="full muted">Moneda oficial: Boliviano (Bs)</div>
        {isPrincipal && <div className="full row end"><button className="btn primary">Guardar</button></div>}
      </form>
      <div className="card"><h3>Sincronización</h3>
        <p>Estado: <b>{online ? 'Conectado' : 'Sin conexión'}</b> · Pendientes: <b>{pending}</b> · Última sincronización: <b>{lastSync ? fmtDateTime(lastSync) : 'nunca'}</b></p>
        <div className="row"><button className="btn primary" onClick={syncNow}>Sincronizar ahora</button>
          {inst && <button className="btn" onClick={() => { inst.prompt(); setInst(null); }}>📲 Instalar aplicación</button>}</div>
        {problems.length > 0 && <><h3 style={{ marginTop: 18 }}>Operaciones con problemas</h3>
          {problems.map((o) => (
            <div key={o.id} className="card" style={{ background: '#fff8f6' }}>
              <b>{o.status === 'conflict' ? 'Conflicto' : 'Error'}</b> · {o.table} · {o.op}<div className="err-text">{o.error}</div>
              <div className="row">
                {o.status === 'conflict' && <button className="btn small" onClick={() => resolveOp(o, 'force')}>Aplicar mi cambio de todos modos</button>}
                {o.status === 'error' && <button className="btn small" onClick={() => resolveOp(o, 'retry')}>Reintentar</button>}
                <button className="btn small danger" onClick={() => resolveOp(o, 'discard')}>Descartar mi cambio</button></div>
            </div>))}</>}
      </div>
    </>
  );
}

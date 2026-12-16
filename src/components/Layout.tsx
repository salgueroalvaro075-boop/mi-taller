import { useEffect } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '../lib/auth';
import { useSync } from '../sync/SyncProvider';
import { useData } from '../modules/DataProvider';
import { useUI } from './ui';

const NAV = [
  ['/dashboard', '📊', 'Panel'], ['/ordenes', '🛠️', 'Órdenes'], ['/clientes', '👤', 'Clientes'],
  ['/camiones', '🚚', 'Camiones'], ['/pagos', '💵', 'Pagos'], ['/reportes', '📈', 'Reportes'],
  ['/usuarios', '🔐', 'Usuarios'], ['/configuracion', '⚙️', 'Ajustes']
] as const;

export default function Layout() {
  const { profile, isPrincipal, signOut } = useAuth();
  const { online, syncing, pending, problems, syncNow } = useSync();
  const { profiles, settings } = useData();
  const { toast } = useUI();
  const nav = useNavigate();
  const links = NAV.filter((n) => n[0] !== '/usuarios' || isPrincipal);

  useEffect(() => {
    const me = profiles.find((p) => p.id === profile?.id);
    if (me && !me.is_active) { signOut(true).then(() => nav('/login')); }
  }, [profiles, profile, signOut, nav]);

  const out = async () => {
    const err = await signOut();
    if (err) toast(err, 'err'); else nav('/login');
  };
  const state = syncing ? ['info', '🔄 Sincronizando…'] : !online ? ['err', '🔴 Sin conexión'] : problems ? ['warn', `⚠️ ${problems} con problemas`] : ['ok', '🟢 En línea'];

  return (
    <div className="app">
      <aside className="side">
        <div className="brand"><img src="/icons/logo.png" alt="" /><b>{settings?.name || 'Taller'}</b></div>
        {links.map(([to, ic, tx]) => <NavLink key={to} to={to} className="navlink"><span>{ic}</span>{tx}</NavLink>)}
      </aside>
      <div className="main">
        <header className="top">
          <img className="mini" src="/icons/logo.png" alt="" />
          <span className="who">{profile?.full_name || profile?.email}{isPrincipal && ' · Principal'}</span>
          <span className="grow" />
          {pending > 0 && <span className="badge warn">⏳ {pending} pendiente(s)</span>}
          <button className={'badge ' + state[0]} onClick={syncNow} title="Sincronizar ahora">{state[1]}</button>
          <button className="btn small" onClick={out}>Salir</button>
        </header>
        {!online && <div className="banner">Modo sin conexión: tus cambios se guardan en este dispositivo y se enviarán al volver Internet.</div>}
        <main className="content"><Outlet /></main>
      </div>
      <nav className="bottom">
        {links.map(([to, ic, tx]) => <NavLink key={to} to={to} className="bnav"><span>{ic}</span><small>{tx}</small></NavLink>)}
      </nav>
    </div>
  );
}

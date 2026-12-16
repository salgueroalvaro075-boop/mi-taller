import { Navigate, Outlet } from 'react-router-dom';
import { useAuth } from '../lib/auth';
import { SyncProvider } from '../sync/SyncProvider';
import { DataProvider } from '../modules/DataProvider';
import Layout from '../components/Layout';

export function Protected() {
  const { ready, profile } = useAuth();
  if (!ready) return <div className="splash"><img src="/icons/logo.png" alt="" /><p>Cargando…</p></div>;
  if (!profile) return <Navigate to="/login" replace />;
  return <SyncProvider><DataProvider><Layout /></DataProvider></SyncProvider>;
}
export function PrincipalOnly() {
  const { isPrincipal } = useAuth();
  return isPrincipal ? <Outlet /> : <Navigate to="/dashboard" replace />;
}

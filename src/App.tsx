import { Navigate, Route, Routes } from 'react-router-dom';
import { configured } from './lib/supabase';
import { PrincipalOnly, Protected } from './routes/Guards';
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import Clientes from './pages/Clientes';
import ClientePage from './pages/ClientePage';
import Camiones from './pages/Camiones';
import CamionPage from './pages/CamionPage';
import Ordenes from './pages/Ordenes';
import OrdenNueva from './pages/OrdenNueva';
import OrdenDetalle from './pages/OrdenDetalle';
import Pagos from './pages/Pagos';
import Reportes from './pages/Reportes';
import Usuarios from './pages/Usuarios';
import Configuracion from './pages/Configuracion';

export default function App() {
  if (!configured) {
    return (
      <div className="splash"><img src="/icons/logo.png" alt="" />
        <h2>Falta conectar Supabase</h2>
        <p>En Vercel, agregue las variables <b>VITE_SUPABASE_URL</b> y <b>VITE_SUPABASE_ANON_KEY</b> (Settings → Environment Variables) y vuelva a desplegar.</p>
      </div>
    );
  }
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route element={<Protected />}>
        <Route path="/dashboard" element={<Dashboard />} />
        <Route path="/clientes" element={<Clientes />} />
        <Route path="/clientes/nuevo" element={<ClientePage />} />
        <Route path="/clientes/:id" element={<ClientePage />} />
        <Route path="/camiones" element={<Camiones />} />
        <Route path="/camiones/nuevo" element={<CamionPage />} />
        <Route path="/camiones/:id" element={<CamionPage />} />
        <Route path="/ordenes" element={<Ordenes />} />
        <Route path="/ordenes/nueva" element={<OrdenNueva />} />
        <Route path="/ordenes/:id" element={<OrdenDetalle />} />
        <Route path="/pagos" element={<Pagos />} />
        <Route path="/reportes" element={<Reportes />} />
        <Route element={<PrincipalOnly />}><Route path="/usuarios" element={<Usuarios />} /></Route>
        <Route path="/configuracion" element={<Configuracion />} />
      </Route>
      <Route path="*" element={<Navigate to="/dashboard" replace />} />
    </Routes>
  );
}

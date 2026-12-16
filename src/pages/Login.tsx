import { useState, type FormEvent } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { useAuth } from '../lib/auth';

export default function Login() {
  const { profile, signIn, blocked } = useAuth();
  const nav = useNavigate();
  const [email, setEmail] = useState('');
  const [pw, setPw] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  if (profile) return <Navigate to="/dashboard" replace />;
  const submit = async (e: FormEvent) => {
    e.preventDefault(); setBusy(true); setErr(null);
    const r = await signIn(email, pw);
    setBusy(false);
    if (r) setErr(r); else nav('/dashboard');
  };
  return (
    <div className="login">
      <form onSubmit={submit}>
        <img src="/icons/logo.png" alt="Taller" />
        <h2 style={{ textAlign: 'center' }}>Taller de Camiones</h2>
        {(err || blocked) && <p className="err-text">{err || blocked}</p>}
        <label className="field"><span>Correo</span><input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="username" /></label>
        <label className="field"><span>Contraseña</span><input type="password" required value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="current-password" /></label>
        <button className="btn primary" style={{ width: '100%' }} disabled={busy}>{busy ? 'Ingresando…' : 'Ingresar'}</button>
      </form>
    </div>
  );
}

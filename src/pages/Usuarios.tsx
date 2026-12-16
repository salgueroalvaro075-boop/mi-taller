import { useState, type FormEvent } from 'react';
import { useData } from '../modules/DataProvider';
import { useSync } from '../sync/SyncProvider';
import { Field, PageHead, useUI } from '../components/ui';
import { createSignupClient, supabase } from '../lib/supabase';
import { fmtDate } from '../utils/format';

export default function Usuarios() {
  const { profiles } = useData();
  const { online, syncNow } = useSync();
  const { toast, confirm } = useUI();
  const [f, setF] = useState({ name: '', email: '', pw: '' });
  const [busy, setBusy] = useState(false);

  const create = async (e: FormEvent) => {
    e.preventDefault();
    if (!online) return toast('Necesitas conexión a Internet para crear usuarios', 'err');
    if (!f.name.trim() || !f.email.trim()) return toast('Complete nombre y correo', 'err');
    if (f.pw.length < 8) return toast('La contraseña debe tener al menos 8 caracteres', 'err');
    setBusy(true);
    try {
      const email = f.email.trim().toLowerCase();
      // 1) el principal autoriza el correo   2) se registra con un cliente aislado   3) se confirma
      const a = await supabase.rpc('pre_authorize_user', { p_email: email, p_name: f.name.trim() });
      if (a.error) throw a.error;
      const { data, error } = await createSignupClient().auth.signUp({ email, password: f.pw, options: { data: { full_name: f.name.trim() } } });
      if (error) throw error;
      if (data.user && data.user.identities?.length === 0) throw new Error('Ese correo ya está registrado');
      const c = await supabase.rpc('confirm_new_user', { p_email: email });
      if (c.error) throw c.error;
      toast('Administrador creado. Ya puede ingresar con su correo y contraseña.');
      setF({ name: '', email: '', pw: '' });
      await syncNow();
    } catch (err: any) { toast(err.message || 'No se pudo crear el usuario', 'err'); }
    setBusy(false);
  };
  const toggle = async (id: string, active: boolean) => {
    if (!online) return toast('Necesitas conexión a Internet', 'err');
    if (!(await confirm(active ? '¿Activar este administrador?' : '¿Desactivar este administrador? Perderá el acceso inmediatamente.', { danger: !active }))) return;
    const { error } = await supabase.from('profiles').update({ is_active: active }).eq('id', id);
    if (error) return toast(error.message, 'err');
    toast(active ? 'Usuario activado' : 'Usuario desactivado'); syncNow();
  };
  return (
    <>
      <PageHead title="Usuarios administradores" />
      <form className="card form" onSubmit={create}>
        <div className="full"><h3>Crear administrador adicional</h3></div>
        <Field label="Nombre completo"><input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
        <Field label="Correo"><input type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></Field>
        <Field label="Contraseña (mín. 8)"><input type="text" autoComplete="off" value={f.pw} onChange={(e) => setF({ ...f, pw: e.target.value })} /></Field>
        <div className="full row end"><button className="btn primary" disabled={busy}>{busy ? 'Creando…' : 'Crear usuario'}</button></div>
      </form>
      <div className="card tablewrap"><table className="table"><thead><tr><th>Nombre</th><th>Correo</th><th>Rol</th><th>Estado</th><th>Alta</th><th /></tr></thead><tbody>
        {profiles.map((p) => <tr key={p.id}><td>{p.full_name || '—'}</td><td>{p.email}</td><td>{p.role === 'principal' ? 'Principal' : 'Administrador'}</td>
          <td><span className={'badge ' + (p.is_active ? 'ok' : 'err')}>{p.is_active ? 'Activo' : 'Inactivo'}</span></td><td>{fmtDate(p.created_at)}</td>
          <td>{p.role !== 'principal' && <button className="btn small" onClick={() => toggle(p.id, !p.is_active)}>{p.is_active ? 'Desactivar' : 'Activar'}</button>}</td></tr>)}
      </tbody></table></div>
    </>
  );
}

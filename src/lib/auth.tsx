import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { supabase } from './supabase';
import { clearLocalData, db, getAll } from '../storage/db';
import type { OutboxOp, Profile } from '../types';

interface AuthState {
  ready: boolean; profile: Profile | null; isPrincipal: boolean; blocked: string | null;
  signIn(email: string, password: string): Promise<string | null>;
  signOut(force?: boolean): Promise<string | null>;
}
const Ctx = createContext<AuthState>(null as any);
export const useAuth = () => useContext(Ctx);

async function loadProfile(uid: string): Promise<Profile | null> {
  const d = await db();
  const { data, error } = await supabase.from('profiles').select('*').eq('id', uid).maybeSingle();
  if (error) {
    if (error.code) return null; // error del servidor (no es falta de red)
    const cached = (await d.get('meta', 'me')) as Profile | undefined; // sin Internet: perfil guardado
    return cached && cached.id === uid ? cached : null;
  }
  if (data) await d.put('meta', data, 'me');
  return data as Profile | null;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [blocked, setBlocked] = useState<string | null>(null);

  const apply = useCallback(async (uid: string) => {
    const p = await loadProfile(uid);
    if (!p || !p.is_active) {
      setBlocked(p ? 'Tu cuenta está desactivada. Consulta con el administrador principal.' : 'Tu cuenta no tiene acceso al sistema.');
      await supabase.auth.signOut({ scope: 'local' });
      await clearLocalData();
      setProfile(null);
      return false;
    }
    setBlocked(null);
    setProfile(p);
    return true;
  }, []);

  useEffect(() => {
    (async () => {
      const { data } = await supabase.auth.getSession();
      if (data.session) await apply(data.session.user.id);
      else {
        const cached = (await (await db()).get('meta', 'me')) as Profile | undefined;
        if (cached && !navigator.onLine) setProfile(cached); // arranque sin Internet
      }
      setReady(true);
    })();
    const { data: sub } = supabase.auth.onAuthStateChange((ev) => { if (ev === 'SIGNED_OUT') setProfile(null); });
    return () => sub.subscription.unsubscribe();
  }, [apply]);

  const signIn = async (email: string, password: string) => {
    if (!navigator.onLine) return 'Necesitas conexión a Internet para iniciar sesión.';
    const { data, error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    if (error) return /invalid/i.test(error.message) ? 'Correo o contraseña incorrectos.' : error.message;
    return (await apply(data.user.id)) ? null : 'No tienes acceso al sistema.';
  };

  const signOut = async (force = false) => {
    if (!force) {
      const pend = (await getAll<OutboxOp>('outbox')).length;
      if (pend > 0) return `Hay ${pend} cambio(s) sin sincronizar. Conéctate a Internet y espera a que se sincronicen antes de salir.`;
    }
    await supabase.auth.signOut({ scope: 'local' });
    await clearLocalData();
    setProfile(null);
    return null;
  };

  return (
    <Ctx.Provider value={{ ready, profile, isPrincipal: profile?.role === 'principal', blocked, signIn, signOut }}>
      {children}
    </Ctx.Provider>
  );
}

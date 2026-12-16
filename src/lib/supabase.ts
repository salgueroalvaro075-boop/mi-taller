import { createClient } from '@supabase/supabase-js';

// Solo se usan estas dos variables (se configuran en Vercel > Environment Variables)
const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const configured = Boolean(url && key);

export const supabase = createClient(url || 'https://placeholder.supabase.co', key || 'placeholder');

// Cliente independiente SOLO para crear usuarios nuevos:
// no guarda sesión, así no reemplaza la sesión del administrador principal.
export function createSignupClient() {
  return createClient(url!, key!, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storageKey: 'sb-signup-aislado' }
  });
}

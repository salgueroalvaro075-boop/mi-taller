-- =====================================================================
--  CONVERTIR AL USUARIO QUE CREÓ EN "Authentication" EN ADMINISTRADOR PRINCIPAL
--
--  1) Cambie el correo de la línea de abajo por el SUYO (el mismo que creó
--     en Supabase > Authentication > Users > Add user).
--  2) Pegue este archivo en SQL Editor y presione "Run".
-- =====================================================================
do $$
declare v_email text := 'CAMBIE_ESTE_CORREO@ejemplo.com';   -- <<< SOLO CAMBIE ESTO
begin
  update auth.users set email_confirmed_at = coalesce(email_confirmed_at, now())
  where lower(email) = lower(v_email);

  update public.profiles
     set role = 'principal', is_active = true,
         full_name = case when full_name = '' then 'Administrador principal' else full_name end
   where lower(email) = lower(v_email);

  if not found then
    raise exception 'No se encontró ese correo. Primero créelo en Authentication > Users > Add user.';
  end if;
end $$;

-- Verificación: debe aparecer su correo con rol "principal" y activo = true
select email, role, is_active from public.profiles order by created_at;

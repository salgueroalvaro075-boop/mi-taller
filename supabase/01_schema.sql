-- =====================================================================
--  TALLER DE CAMIONES - INSTALACION DE LA BASE DE DATOS
--  Pegue TODO este archivo en Supabase > SQL Editor > botón "Run".
--  Se ejecuta una sola vez (si lo repite, no pasa nada: es seguro).
-- =====================================================================

create sequence if not exists public.work_order_seq start 1;

create or replace function public.set_updated_at() returns trigger
language plpgsql as $$
begin new.updated_at := now(); return new; end $$;

-- ---------------------------------------------------------------------
--  TABLAS
-- ---------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  full_name text not null default '',
  role text not null default 'admin' check (role in ('principal','admin')),
  is_active boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
-- Solo puede existir UN administrador principal
create unique index if not exists one_principal on public.profiles(role) where role = 'principal';

-- Correos autorizados por el administrador principal para crear usuarios nuevos
create table if not exists public.allowed_emails (
  email text primary key,
  full_name text not null default '',
  created_at timestamptz not null default now()
);

create table if not exists public.clients (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) > 0),
  phone text,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists clients_name_idx on public.clients (lower(name));
create index if not exists clients_phone_idx on public.clients (phone);

create table if not exists public.trucks (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete restrict,
  plate text not null check (length(trim(plate)) > 0),
  brand text,
  model text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists trucks_plate_uidx on public.trucks (upper(trim(plate)));
create index if not exists trucks_client_idx on public.trucks (client_id);

create table if not exists public.work_orders (
  id uuid primary key default gen_random_uuid(),
  order_number bigint not null unique default nextval('public.work_order_seq'),
  client_id uuid not null references public.clients(id) on delete restrict,
  truck_id uuid not null references public.trucks(id) on delete restrict,
  problem text not null check (length(trim(problem)) > 0),
  status text not null default 'en_reparacion' check (status in ('en_reparacion','terminado','entregado')),
  final_description text,
  final_diagnosis text,
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists orders_client_idx on public.work_orders (client_id);
create index if not exists orders_truck_idx on public.work_orders (truck_id);
create index if not exists orders_status_idx on public.work_orders (status);

create table if not exists public.work_order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.work_orders(id) on delete cascade,
  description text not null check (length(trim(description)) > 0),
  price numeric(12,2) not null default 0 check (price >= 0),
  status text not null default 'pendiente' check (status in ('pendiente','en_proceso','terminado')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists items_order_idx on public.work_order_items (order_id);

create table if not exists public.work_order_events (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.work_orders(id) on delete cascade,
  kind text not null check (kind in ('creacion','estado','avance','observacion','informe','trabajo','pago')),
  description text not null,
  user_id uuid not null references public.profiles(id),
  created_at timestamptz not null default now()
);
create index if not exists events_order_idx on public.work_order_events (order_id, created_at);

create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.work_orders(id) on delete restrict,
  amount numeric(12,2) not null check (amount > 0),
  method text not null check (method in ('efectivo','transferencia','qr')),
  status text not null default 'confirmado' check (status in ('confirmado','anulado')),
  paid_at timestamptz not null default now(),
  registered_by uuid not null references public.profiles(id),
  notes text,
  void_reason text,
  voided_by uuid references public.profiles(id),
  voided_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists payments_order_idx on public.payments (order_id);
create index if not exists payments_paid_at_idx on public.payments (paid_at);

create table if not exists public.workshop_settings (
  id uuid primary key default gen_random_uuid(),
  name text not null default 'Taller Mecánico',
  phone text,
  address text,
  currency text not null default 'Bs',
  updated_at timestamptz not null default now()
);
insert into public.workshop_settings (name)
select 'Taller Mecánico' where not exists (select 1 from public.workshop_settings);

-- ---------------------------------------------------------------------
--  FECHA DE MODIFICACION AUTOMATICA
-- ---------------------------------------------------------------------
do $$ declare t text; begin
  foreach t in array array['profiles','clients','trucks','work_orders','work_order_items','workshop_settings'] loop
    execute format('drop trigger if exists %1$s_updated on public.%1$I', t);
    execute format('create trigger %1$s_updated before insert or update on public.%1$I for each row execute function public.set_updated_at()', t);
  end loop;
end $$;

-- ---------------------------------------------------------------------
--  FUNCIONES DE SEGURIDAD
-- ---------------------------------------------------------------------
create or replace function public.is_active_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and is_active)
$$;

create or replace function public.is_principal() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and is_active and role = 'principal')
$$;

-- Perfil automático al crear un usuario en Authentication.
-- Si el correo fue autorizado por el principal => queda activo.
-- Si NO fue autorizado (alguien se registró por su cuenta) => queda INACTIVO y sin acceso a nada.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_name text; v_ok boolean;
begin
  select full_name into v_name from public.allowed_emails where lower(email) = lower(new.email);
  v_ok := found;
  insert into public.profiles (id, email, full_name, role, is_active)
  values (new.id, new.email, coalesce(nullif(v_name,''), coalesce(new.raw_user_meta_data->>'full_name','')), 'admin', v_ok);
  if v_ok then delete from public.allowed_emails where lower(email) = lower(new.email); end if;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
for each row execute function public.handle_new_user();

-- Nadie puede cambiar roles ni desactivar al principal desde la aplicación
create or replace function public.protect_profiles() returns trigger
language plpgsql as $$
begin
  if auth.uid() is not null then
    if new.id <> old.id or new.email <> old.email then raise exception 'No se puede modificar la identidad del usuario'; end if;
    if new.role <> old.role then raise exception 'Los roles no se pueden cambiar desde la aplicación'; end if;
    if old.role = 'principal' and not new.is_active then raise exception 'No se puede desactivar al administrador principal'; end if;
  end if;
  return new;
end $$;
drop trigger if exists profiles_protect on public.profiles;
create trigger profiles_protect before update on public.profiles
for each row execute function public.protect_profiles();

-- Un pago no puede superar el saldo pendiente
create or replace function public.check_payment() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_total numeric; v_paid numeric;
begin
  new.status := 'confirmado'; new.void_reason := null; new.voided_by := null; new.voided_at := null;
  select coalesce(sum(price),0) into v_total from public.work_order_items where order_id = new.order_id;
  select coalesce(sum(amount),0) into v_paid from public.payments where order_id = new.order_id and status = 'confirmado';
  if new.amount > (v_total - v_paid) + 0.005 then
    raise exception 'El pago (%) supera el saldo pendiente (%)', new.amount, (v_total - v_paid);
  end if;
  return new;
end $$;
drop trigger if exists payments_check on public.payments;
create trigger payments_check before insert on public.payments
for each row execute function public.check_payment();

-- El total de la orden nunca puede quedar por debajo de lo ya pagado
create or replace function public.check_total_vs_paid() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_order uuid; v_total numeric; v_paid numeric;
begin
  if tg_op = 'DELETE' then v_order := old.order_id; else v_order := new.order_id; end if;
  select coalesce(sum(price),0) into v_total from public.work_order_items where order_id = v_order;
  select coalesce(sum(amount),0) into v_paid from public.payments where order_id = v_order and status = 'confirmado';
  if v_total + 0.005 < v_paid then raise exception 'El total de la orden no puede ser menor a lo ya pagado'; end if;
  return null;
end $$;
drop trigger if exists items_total_check on public.work_order_items;
create trigger items_total_check after update or delete on public.work_order_items
for each row execute function public.check_total_vs_paid();

-- ---------------------------------------------------------------------
--  FUNCIONES PARA LA PANTALLA "USUARIOS" (solo administrador principal)
-- ---------------------------------------------------------------------
create or replace function public.pre_authorize_user(p_email text, p_name text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_principal() then raise exception 'Solo el administrador principal puede crear usuarios'; end if;
  if p_email is null or position('@' in p_email) = 0 then raise exception 'Correo inválido'; end if;
  if exists (select 1 from public.profiles where lower(email) = lower(p_email)) then
    raise exception 'Ya existe un usuario con ese correo';
  end if;
  insert into public.allowed_emails (email, full_name) values (lower(trim(p_email)), coalesce(trim(p_name),''))
  on conflict (email) do update set full_name = excluded.full_name;
end $$;

create or replace function public.confirm_new_user(p_email text) returns void
language plpgsql security definer set search_path = public, auth as $$
begin
  if not public.is_principal() then raise exception 'Solo el administrador principal puede crear usuarios'; end if;
  update auth.users u set email_confirmed_at = coalesce(u.email_confirmed_at, now())
  where lower(u.email) = lower(p_email)
    and exists (select 1 from public.profiles p where p.id = u.id and p.is_active);
end $$;

create or replace function public.void_payment(p_id uuid, p_reason text) returns void
language plpgsql security definer set search_path = public as $$
declare v_order uuid;
begin
  if not public.is_principal() then raise exception 'Solo el administrador principal puede anular pagos'; end if;
  if coalesce(trim(p_reason),'') = '' then raise exception 'Debe indicar el motivo de la anulación'; end if;
  update public.payments set status = 'anulado', void_reason = trim(p_reason), voided_by = auth.uid(), voided_at = now()
  where id = p_id and status = 'confirmado' returning order_id into v_order;
  if v_order is null then raise exception 'Pago no encontrado o ya anulado'; end if;
  insert into public.work_order_events (order_id, kind, description, user_id)
  values (v_order, 'pago', 'Pago anulado. Motivo: ' || trim(p_reason), auth.uid());
end $$;

revoke execute on function public.pre_authorize_user(text,text) from public, anon;
revoke execute on function public.confirm_new_user(text) from public, anon;
revoke execute on function public.void_payment(uuid,text) from public, anon;
grant execute on function public.pre_authorize_user(text,text) to authenticated;
grant execute on function public.confirm_new_user(text) to authenticated;
grant execute on function public.void_payment(uuid,text) to authenticated;

-- ---------------------------------------------------------------------
--  SEGURIDAD POR FILAS (RLS): sin sesión activa no se ve NADA
-- ---------------------------------------------------------------------
alter table public.profiles          enable row level security;
alter table public.allowed_emails    enable row level security;  -- sin políticas: solo vía funciones
alter table public.clients           enable row level security;
alter table public.trucks            enable row level security;
alter table public.work_orders       enable row level security;
alter table public.work_order_items  enable row level security;
alter table public.work_order_events enable row level security;
alter table public.payments          enable row level security;
alter table public.workshop_settings enable row level security;

do $$ declare t text; begin
  foreach t in array array['clients','trucks','work_orders','work_order_items'] loop
    execute format('drop policy if exists "%1$s_select" on public.%1$I', t);
    execute format('drop policy if exists "%1$s_insert" on public.%1$I', t);
    execute format('drop policy if exists "%1$s_update" on public.%1$I', t);
    execute format('create policy "%1$s_select" on public.%1$I for select to authenticated using (public.is_active_admin())', t);
    execute format('create policy "%1$s_insert" on public.%1$I for insert to authenticated with check (public.is_active_admin())', t);
    execute format('create policy "%1$s_update" on public.%1$I for update to authenticated using (public.is_active_admin()) with check (public.is_active_admin())', t);
  end loop;
end $$;

drop policy if exists "work_order_items_delete" on public.work_order_items;
create policy "work_order_items_delete" on public.work_order_items for delete to authenticated using (public.is_active_admin());

-- Historial y pagos: se pueden crear y leer, nunca editar ni borrar
drop policy if exists "events_select" on public.work_order_events;
drop policy if exists "events_insert" on public.work_order_events;
create policy "events_select" on public.work_order_events for select to authenticated using (public.is_active_admin());
create policy "events_insert" on public.work_order_events for insert to authenticated
  with check (public.is_active_admin() and user_id = auth.uid());

drop policy if exists "payments_select" on public.payments;
drop policy if exists "payments_insert" on public.payments;
create policy "payments_select" on public.payments for select to authenticated using (public.is_active_admin());
create policy "payments_insert" on public.payments for insert to authenticated
  with check (public.is_active_admin() and registered_by = auth.uid());

-- Perfiles: cada uno ve el suyo; los administradores activos ven todos; solo el principal modifica
drop policy if exists "profiles_select" on public.profiles;
drop policy if exists "profiles_update" on public.profiles;
create policy "profiles_select" on public.profiles for select to authenticated
  using (id = auth.uid() or public.is_active_admin());
create policy "profiles_update" on public.profiles for update to authenticated
  using (public.is_principal()) with check (public.is_principal());

-- Configuración del taller
drop policy if exists "settings_select" on public.workshop_settings;
drop policy if exists "settings_update" on public.workshop_settings;
create policy "settings_select" on public.workshop_settings for select to authenticated using (public.is_active_admin());
create policy "settings_update" on public.workshop_settings for update to authenticated
  using (public.is_principal()) with check (public.is_principal());

-- Sin sesión (anon) no hay acceso a ninguna tabla
revoke all on all tables in schema public from anon;
revoke all on all sequences in schema public from anon;

-- ---------------------------------------------------------------------
--  PERMISOS DE ACCESO (necesarios en proyectos nuevos de Supabase)
--  La seguridad real la siguen dando las políticas RLS de arriba.
-- ---------------------------------------------------------------------
grant usage on schema public to authenticated;
grant select, insert, update, delete on public.clients, public.trucks, public.work_orders, public.work_order_items to authenticated;
grant select, insert on public.work_order_events, public.payments to authenticated;
grant select, update on public.profiles, public.workshop_settings to authenticated;
revoke all on public.allowed_emails from authenticated, anon;
grant usage, select on all sequences in schema public to authenticated;

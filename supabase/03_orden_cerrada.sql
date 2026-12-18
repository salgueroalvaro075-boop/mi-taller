-- =====================================================================
--  ACTUALIZACIÓN: ÓRDENES CERRADAS (entregadas y cobradas) NO SE MODIFICAN
--  Pegue TODO este archivo en Supabase > SQL Editor > Run.
--  Es seguro ejecutarlo más de una vez.
-- =====================================================================

-- ¿La orden está entregada y sin saldo pendiente?
create or replace function public.order_is_locked(p_order uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.work_orders o
    where o.id = p_order and o.status = 'entregado'
      and coalesce((select sum(price) from public.work_order_items where order_id = o.id), 0)
        - coalesce((select sum(amount) from public.payments where order_id = o.id and status = 'confirmado'), 0) <= 0.005
  )
$$;

create or replace function public.lock_guard_orders() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if public.order_is_locked(old.id) then
    raise exception 'La orden está cerrada (entregada y cobrada) y ya no se puede modificar';
  end if;
  return new;
end $$;
drop trigger if exists orders_lock_guard on public.work_orders;
create trigger orders_lock_guard before update on public.work_orders
for each row execute function public.lock_guard_orders();

create or replace function public.lock_guard_items() returns trigger
language plpgsql security definer set search_path = public as $$
declare v uuid;
begin
  if tg_op = 'DELETE' then v := old.order_id; else v := new.order_id; end if;
  if public.order_is_locked(v) then
    raise exception 'La orden está cerrada (entregada y cobrada) y ya no se puede modificar';
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end $$;
drop trigger if exists items_lock_guard on public.work_order_items;
create trigger items_lock_guard before insert or update or delete on public.work_order_items
for each row execute function public.lock_guard_items();

-- En el historial siguen permitidos los registros de "estado" y "pago"; el resto se bloquea
create or replace function public.lock_guard_events() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.kind in ('avance','observacion','informe','trabajo') and public.order_is_locked(new.order_id) then
    raise exception 'La orden está cerrada (entregada y cobrada) y ya no se puede modificar';
  end if;
  return new;
end $$;
drop trigger if exists events_lock_guard on public.work_order_events;
create trigger events_lock_guard before insert on public.work_order_events
for each row execute function public.lock_guard_events();

-- Corrección: esta función debe distinguir DELETE de UPDATE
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

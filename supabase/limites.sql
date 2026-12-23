-- =====================================================================
-- RENTCAR MANAGER · Límite de vehículos habilitados por agencia
-- Ejecutar UNA vez en Supabase → SQL Editor. Se puede volver a ejecutar sin problema.
-- max_vehiculos vacío (null) = sin límite. Cuentan los vehículos que NO están en estado "Inactivo".
-- =====================================================================
alter table public.agencies add column if not exists max_vehiculos int;
do $$ begin
  alter table public.agencies add constraint agencies_max_vehiculos_chk check (max_vehiculos is null or max_vehiculos >= 0);
exception when duplicate_object then null; end $$;

create or replace function public.check_limite_vehiculos() returns trigger
language plpgsql security definer set search_path = public as $$
declare lim int; usados int;
begin
  if new.estado <> 'Inactivo' then
    if tg_op = 'INSERT' then
      select max_vehiculos into lim from public.agencies where id = new.agency_id;
      if lim is not null then
        select count(*) into usados from public.vehicles where agency_id = new.agency_id and estado <> 'Inactivo';
        if usados >= lim then raise exception 'Llegaste al límite de vehículos habilitados de tu plan (%). Pedile al administrador ampliar el plan.', lim using errcode = 'P0001'; end if;
      end if;
    else
      if old.estado = 'Inactivo' then
        select max_vehiculos into lim from public.agencies where id = new.agency_id;
        if lim is not null then
          select count(*) into usados from public.vehicles where agency_id = new.agency_id and estado <> 'Inactivo' and id <> new.id;
          if usados >= lim then raise exception 'Llegaste al límite de vehículos habilitados de tu plan (%). Pedile al administrador ampliar el plan.', lim using errcode = 'P0001'; end if;
        end if;
      end if;
    end if;
  end if;
  return new;
end $$;
drop trigger if exists vehicles_limite on public.vehicles;
create trigger vehicles_limite before insert or update of estado on public.vehicles for each row execute function public.check_limite_vehiculos();

drop function if exists public.super_resumen();
create or replace function public.super_resumen() returns table (agency_id uuid, vehiculos bigint, clientes bigint, reservas bigint, usuarios bigint, ultima_actividad timestamptz, vehiculos_habilitados bigint)
language sql stable security definer set search_path = public as $$
  select a.id,
    (select count(*) from public.vehicles v where v.agency_id = a.id),
    (select count(*) from public.clients c where c.agency_id = a.id),
    (select count(*) from public.reservations r where r.agency_id = a.id),
    (select count(*) from public.profiles p where p.agency_id = a.id),
    (select max(l.at) from public.audit_log l where l.agency_id = a.id),
    (select count(*) from public.vehicles v where v.agency_id = a.id and v.estado <> 'Inactivo')
  from public.agencies a where public.is_super_admin()
$$;
revoke all on function public.super_resumen() from public, anon;
grant execute on function public.super_resumen() to authenticated;

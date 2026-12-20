-- =====================================================================
-- MEJORAS: recargos, extensiones, avisos por WhatsApp, multas y siniestros
-- Ejecutar UNA vez en Supabase > SQL Editor. Seguro de volver a ejecutar.
-- (En instalaciones nuevas ya viene incluido al final de schema.sql)
-- =====================================================================

-- Reservas: cargos adicionales, historial de cambios y avisos enviados
alter table public.reservations
  add column if not exists recargos jsonb not null default '[]'::jsonb,
  add column if not exists historial jsonb not null default '[]'::jsonb,
  add column if not exists avisos jsonb not null default '{}'::jsonb;

-- Configuración por agencia: políticas de recargo y mensajes de WhatsApp
alter table public.settings
  add column if not exists politicas jsonb not null default '{}'::jsonb,
  add column if not exists mensajes jsonb not null default '{}'::jsonb;

-- Multas y siniestros
create table if not exists public.incidents (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null default public.current_agency() references public.agencies(id) on delete cascade,
  vehicle_id uuid not null references public.vehicles(id) on delete restrict,
  reservation_id uuid references public.reservations(id) on delete set null,
  client_id uuid references public.clients(id) on delete set null,
  tipo text not null default 'multa' check (tipo in ('multa','siniestro','otro')),
  fecha date not null default current_date,
  descripcion text,
  lugar text,
  monto numeric not null default 0 check (monto >= 0),
  moneda text not null default 'PYG' check (moneda in ('PYG','USD')),
  estado text not null default 'Pendiente' check (estado in ('Pendiente','Cargado al cliente','Descontado de garantía','Absorbido por la agencia','Cerrado')),
  fotos text[] not null default '{}',
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now()
);
create index if not exists incidents_agency_idx on public.incidents (agency_id, fecha desc);

-- Una agencia no puede referenciar datos de otra (se amplía la función para incluir incidentes)
create or replace function public.enforce_same_agency() returns trigger
language plpgsql security definer set search_path = public as $$
declare ag uuid;
begin
  if tg_table_name in ('reservations','expenses','incidents') then
    select agency_id into ag from public.vehicles where id = new.vehicle_id;
    if ag is distinct from new.agency_id then raise exception 'El vehículo no pertenece a esta agencia.'; end if;
  end if;
  if tg_table_name in ('reservations','incidents') then
    if new.client_id is not null then
      select agency_id into ag from public.clients where id = new.client_id;
      if ag is distinct from new.agency_id then raise exception 'El cliente no pertenece a esta agencia.'; end if;
    end if;
  end if;
  if tg_table_name = 'incidents' then
    if new.reservation_id is not null then
      select agency_id into ag from public.reservations where id = new.reservation_id;
      if ag is distinct from new.agency_id then raise exception 'La reserva no pertenece a esta agencia.'; end if;
    end if;
  end if;
  if tg_table_name = 'payments' then
    select agency_id into ag from public.reservations where id = new.reservation_id;
    if ag is distinct from new.agency_id then raise exception 'La reserva no pertenece a esta agencia.'; end if;
  end if;
  return new;
end $$;

drop trigger if exists same_agency_incidents on public.incidents;
create trigger same_agency_incidents before insert or update on public.incidents for each row execute function public.enforce_same_agency();
drop trigger if exists audit_incidents on public.incidents;
create trigger audit_incidents after insert or update or delete on public.incidents for each row execute function public.audit();

alter table public.incidents enable row level security;
drop policy if exists inc_sel on public.incidents;
drop policy if exists inc_ins on public.incidents;
drop policy if exists inc_upd on public.incidents;
drop policy if exists inc_del on public.incidents;
create policy inc_sel on public.incidents for select to authenticated
  using (agency_id = public.current_agency() and (public.has_perm('reservas') or public.has_perm('flota')));
create policy inc_ins on public.incidents for insert to authenticated
  with check (agency_id = public.current_agency() and (public.has_perm('reservas', true) or public.has_perm('flota', true)));
create policy inc_upd on public.incidents for update to authenticated
  using (agency_id = public.current_agency() and (public.has_perm('reservas', true) or public.has_perm('flota', true)))
  with check (agency_id = public.current_agency() and (public.has_perm('reservas', true) or public.has_perm('flota', true)));
create policy inc_del on public.incidents for delete to authenticated
  using (agency_id = public.current_agency() and (public.has_perm('reservas', true) or public.has_perm('flota', true)));

grant select, insert, update, delete on public.incidents to authenticated;
grant all on public.incidents to service_role;

do $$ begin
  begin execute 'alter publication supabase_realtime add table public.incidents'; exception when others then null; end;
end $$;

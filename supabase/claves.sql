-- =====================================================================
-- RENTCAR MANAGER · Solicitud de nueva clave (olvidé mi contraseña)
-- Ejecutar UNA vez en Supabase → SQL Editor. Se puede volver a ejecutar sin problema.
-- =====================================================================
create table if not exists public.clave_solicitudes (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references public.agencies(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  usuario text not null,
  estado text not null default 'Pendiente' check (estado in ('Pendiente', 'Resuelta', 'Descartada')),
  created_at timestamptz not null default now(),
  resuelta_at timestamptz
);
create unique index if not exists clave_pendiente_uk on public.clave_solicitudes (user_id) where estado = 'Pendiente';

alter table public.clave_solicitudes enable row level security;
drop policy if exists clv_sel on public.clave_solicitudes;
drop policy if exists clv_upd on public.clave_solicitudes;
drop policy if exists clv_del on public.clave_solicitudes;
create policy clv_sel on public.clave_solicitudes for select to authenticated
  using (public.is_super_admin() or (agency_id = public.current_agency() and public.has_perm('usuarios')));
create policy clv_upd on public.clave_solicitudes for update to authenticated
  using (public.is_super_admin() or (agency_id = public.current_agency() and public.has_perm('usuarios', true)))
  with check (public.is_super_admin() or (agency_id = public.current_agency() and public.has_perm('usuarios', true)));
create policy clv_del on public.clave_solicitudes for delete to authenticated
  using (public.is_super_admin() or (agency_id = public.current_agency() and public.has_perm('usuarios', true)));
grant select, update, delete on public.clave_solicitudes to authenticated;
grant all on public.clave_solicitudes to service_role;

-- Pública (sin ingresar): registra el pedido. Responde siempre igual para no revelar qué usuarios existen.
create or replace function public.pedir_clave(p_usuario text) returns void
language plpgsql security definer set search_path = public as $$
declare p public.profiles;
begin
  select * into p from public.profiles where usuario = lower(trim(coalesce(p_usuario, ''))) and activo;
  if found and public.agency_ok(p.agency_id) then
    insert into public.clave_solicitudes (agency_id, user_id, usuario) values (p.agency_id, p.id, p.usuario)
    on conflict (user_id) where estado = 'Pendiente' do nothing;
  end if;
end $$;
grant execute on function public.pedir_clave(text) to anon, authenticated;

do $$ begin
  begin execute 'alter publication supabase_realtime add table public.clave_solicitudes'; exception when others then null; end;
end $$;

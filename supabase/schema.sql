-- =====================================================================
-- RENTCAR MANAGER - Esquema multi-agencia (Supabase / PostgreSQL)
-- Pegalo completo en: Supabase > SQL Editor > New query > Run
-- Pensado para una base NUEVA. Es seguro volver a ejecutarlo.
-- =====================================================================

create extension if not exists btree_gist;
create extension if not exists pgcrypto;

do $$ begin
  create type public.app_role as enum ('administrador','gerente','empleado','operador');
exception when duplicate_object then null; end $$;

-- ---------------------------------------------------------------------
-- ADMINISTRADOR GENERAL (dueño de la plataforma)
-- Entra con Google. Para agregar otro, insertá su correo en esta tabla.
-- ---------------------------------------------------------------------
create table if not exists public.super_admins (email text primary key);
insert into public.super_admins (email) values ('mecanicadakar@gmail.com') on conflict do nothing;
alter table public.super_admins enable row level security;

create or replace function public.is_super_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.super_admins s
    where lower(s.email) = lower(coalesce(auth.jwt() ->> 'email', ''))
      and coalesce((auth.jwt() -> 'app_metadata' -> 'providers') ? 'google', false)
  )
$$;

-- ---------------------------------------------------------------------
-- AGENCIAS (cada cliente de la plataforma)
-- ---------------------------------------------------------------------
create table if not exists public.agencies (
  id uuid primary key default gen_random_uuid(),
  nombre text not null,
  slug text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{1,38}$'),
  activa boolean not null default true,       -- el administrador general la habilita / deshabilita
  vence date,                                 -- opcional: pagado hasta. Pasada la fecha, se bloquea sola
  contacto text,
  nota text,
  created_at timestamptz not null default now()
);
alter table public.agencies enable row level security;

create or replace function public.agency_ok(a uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.agencies g where g.id = a and g.activa and (g.vence is null or g.vence >= current_date))
$$;

-- ---------------------------------------------------------------------
-- PERFILES (usuarios de cada agencia) Y PERMISOS POR MÓDULO
-- Los usuarios se crean desde la app (administrador general o administrador de la agencia).
-- ---------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  agency_id uuid not null references public.agencies(id) on delete cascade,
  usuario text not null unique,
  email text,
  nombre text,
  rol public.app_role not null default 'operador',
  activo boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.role_permissions (
  agency_id uuid not null references public.agencies(id) on delete cascade,
  rol public.app_role not null,
  modulo text not null,
  ver boolean not null default false,
  editar boolean not null default false,
  primary key (agency_id, rol, modulo)
);

create or replace function public.my_agency_id() returns uuid
language sql stable security definer set search_path = public as $$
  select agency_id from public.profiles where id = auth.uid()
$$;

-- Agencia del usuario SOLO si su usuario está activo y la agencia está habilitada y al día.
create or replace function public.current_agency() returns uuid
language sql stable security definer set search_path = public as $$
  select p.agency_id from public.profiles p where p.id = auth.uid() and p.activo and public.agency_ok(p.agency_id)
$$;

create or replace function public.my_role() returns public.app_role
language sql stable security definer set search_path = public as $$
  select p.rol from public.profiles p where p.id = auth.uid() and p.activo and public.agency_ok(p.agency_id)
$$;

create or replace function public.has_perm(m text, edit boolean default false) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.profiles p
    join public.role_permissions rp on rp.agency_id = p.agency_id and rp.rol = p.rol
    where p.id = auth.uid() and p.activo and public.agency_ok(p.agency_id) and rp.modulo = m
      and (case when edit then rp.editar else (rp.ver or rp.editar) end)
  )
$$;

-- ---------------------------------------------------------------------
-- CONFIGURACIÓN DE CADA AGENCIA
-- ---------------------------------------------------------------------
create table if not exists public.settings (
  agency_id uuid primary key references public.agencies(id) on delete cascade,
  agencia jsonb not null default '{}'::jsonb,
  tipo_cambio numeric not null default 7300 check (tipo_cambio > 0),
  contrato_plantilla text
);

-- Al crear una agencia: configuración inicial y permisos por defecto.
create or replace function public.seed_agency() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.settings (agency_id, agencia) values (new.id, jsonb_build_object('nombre', new.nombre)) on conflict do nothing;
  insert into public.role_permissions (agency_id, rol, modulo, ver, editar)
  select new.id, r.rol, m.modulo,
    case when r.rol = 'administrador' then true
         when r.rol = 'gerente' then m.modulo <> 'usuarios'
         when r.rol = 'empleado' then m.modulo in ('dashboard','flota','reservas','clientes','caja','mantenimiento','reportes','inspecciones')
         else m.modulo in ('dashboard','flota','reservas','clientes','inspecciones') end,
    case when r.rol = 'administrador' then true
         when r.rol = 'gerente' then m.modulo <> 'usuarios'
         when r.rol = 'empleado' then m.modulo in ('reservas','clientes','caja','inspecciones')
         else m.modulo in ('inspecciones') end
  from (select unnest(enum_range(null::public.app_role)) as rol) r
  cross join (values ('dashboard'),('flota'),('reservas'),('clientes'),('caja'),('mantenimiento'),('reportes'),('usuarios'),('configuracion'),('inspecciones')) as m(modulo)
  on conflict do nothing;
  return new;
end $$;
drop trigger if exists agencies_seed on public.agencies;
create trigger agencies_seed after insert on public.agencies for each row execute function public.seed_agency();

-- ---------------------------------------------------------------------
-- FLOTA
-- ---------------------------------------------------------------------
create table if not exists public.vehicles (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null default public.current_agency() references public.agencies(id) on delete cascade,
  codigo text not null,
  marca text not null,
  modelo text not null,
  anio int,
  matricula text not null,
  color text,
  chasis text,
  motor text,
  combustible text,
  transmision text,
  km int not null default 0 check (km >= 0),
  pasajeros int,
  categoria text,
  precio_dia numeric not null default 0 check (precio_dia >= 0),
  precio_semana numeric check (precio_semana >= 0),
  precio_mes numeric check (precio_mes >= 0),
  seguro_cia text,
  seguro_vence date,
  hab_vence date,
  mant_cada_km int,
  ult_mant_km int default 0,
  estado text not null default 'Disponible' check (estado in ('Disponible','En taller','Inactivo')),
  fotos text[] not null default '{}',
  created_at timestamptz not null default now(),
  constraint vehicles_codigo_unico unique (agency_id, codigo),
  constraint vehicles_matricula_unica unique (agency_id, matricula),
  constraint vehicles_chasis_unico unique (agency_id, chasis)
);

-- ---------------------------------------------------------------------
-- CLIENTES (cédula única por agencia, sin importar puntos ni guiones)
-- ---------------------------------------------------------------------
create table if not exists public.clients (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null default public.current_agency() references public.agencies(id) on delete cascade,
  nombre text not null,
  cedula text not null,
  cedula_norm text generated always as (lower(regexp_replace(cedula, '[^0-9a-zA-Z]', '', 'g'))) stored,
  licencia text,
  lic_vence date,
  telefono text,
  whatsapp text,
  email text,
  direccion text,
  docs text[] not null default '{}',
  obs text,
  created_at timestamptz not null default now(),
  constraint clients_cedula_unica unique (agency_id, cedula_norm)
);

-- ---------------------------------------------------------------------
-- RESERVAS / ALQUILERES / BLOQUEOS
-- ---------------------------------------------------------------------
create table if not exists public.reservations (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null default public.current_agency() references public.agencies(id) on delete cascade,
  numero bigint not null default 0,
  vehicle_id uuid not null references public.vehicles(id) on delete restrict,
  client_id uuid references public.clients(id) on delete restrict,
  tipo text not null default 'alquiler' check (tipo in ('alquiler','bloqueo','mantenimiento')),
  estado text not null default 'Pendiente' check (estado in ('Pendiente','Confirmada','Activa','Finalizada','Cancelada')),
  inicio timestamptz not null,
  fin timestamptz not null,
  moneda text not null default 'PYG' check (moneda in ('PYG','USD')),
  precio_total numeric not null default 0 check (precio_total >= 0),
  garantia_prevista numeric not null default 0 check (garantia_prevista >= 0),
  obs text,
  origen text not null default 'panel',
  solicitante jsonb,
  checkout jsonb,
  checkin jsonb,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  constraint reservations_fechas check (fin > inicio),
  constraint reservations_numero_unico unique (agency_id, numero)
);

-- Numeración de contratos independiente para cada agencia (1, 2, 3, ...)
create or replace function public.reservations_numero() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform pg_advisory_xact_lock(hashtext(new.agency_id::text));
  select coalesce(max(numero), 0) + 1 into new.numero from public.reservations where agency_id = new.agency_id;
  return new;
end $$;
drop trigger if exists reservations_numero_t on public.reservations;
create trigger reservations_numero_t before insert on public.reservations for each row execute function public.reservations_numero();

-- Garantía a nivel de base de datos: un mismo vehículo NO puede tener dos
-- reservas confirmadas/activas que se superpongan (aunque dos usuarios guarden a la vez).
do $$ begin
  alter table public.reservations add constraint reservations_sin_solapamiento
    exclude using gist (vehicle_id with =, tstzrange(inicio, fin, '[)') with &&)
    where (estado in ('Confirmada','Activa'));
exception when duplicate_object or duplicate_table then null; end $$;
create index if not exists reservations_vehicle_idx on public.reservations (vehicle_id, inicio);
create index if not exists reservations_agency_idx on public.reservations (agency_id, inicio desc);

-- ---------------------------------------------------------------------
-- PAGOS Y GASTOS
-- ---------------------------------------------------------------------
create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null default public.current_agency() references public.agencies(id) on delete cascade,
  reservation_id uuid not null references public.reservations(id) on delete restrict,
  tipo text not null check (tipo in ('Seña','Pago','Garantía','Devolución de garantía','Gasto adicional')),
  monto numeric not null check (monto > 0),
  moneda text not null default 'PYG' check (moneda in ('PYG','USD')),
  metodo text not null default 'Efectivo',
  fecha date not null default current_date,
  nota text,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now()
);

create table if not exists public.expenses (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null default public.current_agency() references public.agencies(id) on delete cascade,
  vehicle_id uuid not null references public.vehicles(id) on delete restrict,
  categoria text not null,
  fecha date not null default current_date,
  km int,
  descripcion text,
  repuestos numeric not null default 0 check (repuestos >= 0),
  mano_obra numeric not null default 0 check (mano_obra >= 0),
  moneda text not null default 'PYG' check (moneda in ('PYG','USD')),
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now()
);

-- Una agencia no puede referenciar datos de otra (vehículo, cliente, reserva).
create or replace function public.enforce_same_agency() returns trigger
language plpgsql security definer set search_path = public as $$
declare ag uuid;
begin
  if tg_table_name in ('reservations','expenses') then
    select agency_id into ag from public.vehicles where id = new.vehicle_id;
    if ag is distinct from new.agency_id then raise exception 'El vehículo no pertenece a esta agencia.'; end if;
  end if;
  if tg_table_name = 'reservations' and new.client_id is not null then
    select agency_id into ag from public.clients where id = new.client_id;
    if ag is distinct from new.agency_id then raise exception 'El cliente no pertenece a esta agencia.'; end if;
  end if;
  if tg_table_name = 'payments' then
    select agency_id into ag from public.reservations where id = new.reservation_id;
    if ag is distinct from new.agency_id then raise exception 'La reserva no pertenece a esta agencia.'; end if;
  end if;
  return new;
end $$;
do $$ declare t text; begin
  foreach t in array array['reservations','payments','expenses'] loop
    execute format('drop trigger if exists same_agency_%1$s on public.%1$s', t);
    execute format('create trigger same_agency_%1$s before insert or update on public.%1$s for each row execute function public.enforce_same_agency()', t);
  end loop;
end $$;

-- ---------------------------------------------------------------------
-- AUDITORÍA: quién hizo qué y cuándo
-- ---------------------------------------------------------------------
create table if not exists public.audit_log (
  id bigint generated by default as identity primary key,
  at timestamptz not null default now(),
  agency_id uuid,
  user_id uuid,
  user_email text,
  tabla text not null,
  accion text not null,
  registro_id text,
  datos jsonb
);
create index if not exists audit_agency_idx on public.audit_log (agency_id, at desc);

create or replace function public.audit() returns trigger
language plpgsql security definer set search_path = public as $$
declare d jsonb; ag uuid;
begin
  if tg_op = 'DELETE' then d := to_jsonb(old); else d := to_jsonb(new); end if;
  ag := case when tg_table_name = 'agencies' then (d->>'id')::uuid else (d->>'agency_id')::uuid end;
  d := d - 'checkout' - 'checkin' - 'docs' - 'fotos' - 'contrato_plantilla';
  insert into public.audit_log (agency_id, user_id, user_email, tabla, accion, registro_id, datos)
  values (ag, auth.uid(), coalesce((select usuario from public.profiles where id = auth.uid()), auth.jwt() ->> 'email'), tg_table_name, tg_op, coalesce(d->>'id', d->>'agency_id'), d);
  return null;
end $$;

do $$ declare t text; begin
  foreach t in array array['agencies','vehicles','clients','reservations','payments','expenses','settings','profiles','role_permissions'] loop
    execute format('drop trigger if exists audit_%1$s on public.%1$s', t);
    execute format('create trigger audit_%1$s after insert or update or delete on public.%1$s for each row execute function public.audit()', t);
  end loop;
end $$;

-- ---------------------------------------------------------------------
-- SEGURIDAD A NIVEL DE FILA (RLS): cada agencia ve SOLO lo suyo
-- ---------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.role_permissions enable row level security;
alter table public.settings enable row level security;
alter table public.vehicles enable row level security;
alter table public.clients enable row level security;
alter table public.reservations enable row level security;
alter table public.payments enable row level security;
alter table public.expenses enable row level security;
alter table public.audit_log enable row level security;

do $$ declare p record; begin
  for p in select policyname, tablename from pg_policies where schemaname = 'public' loop
    execute format('drop policy if exists %I on public.%I', p.policyname, p.tablename);
  end loop;
end $$;

-- super administrador
create policy sa_sel on public.super_admins for select to authenticated using (lower(email) = lower(coalesce(auth.jwt() ->> 'email', '')));
create policy agencies_sel on public.agencies for select to authenticated using (public.is_super_admin() or id = public.my_agency_id());
create policy agencies_ins on public.agencies for insert to authenticated with check (public.is_super_admin());
create policy agencies_upd on public.agencies for update to authenticated using (public.is_super_admin()) with check (public.is_super_admin());
create policy agencies_del on public.agencies for delete to authenticated using (public.is_super_admin());

-- perfiles
create policy profiles_sel on public.profiles for select to authenticated
  using (id = auth.uid() or public.is_super_admin() or (agency_id = public.current_agency() and public.has_perm('usuarios')));
create policy profiles_upd on public.profiles for update to authenticated
  using (public.is_super_admin() or (agency_id = public.current_agency() and public.has_perm('usuarios', true)))
  with check (public.is_super_admin() or (agency_id = public.current_agency() and public.has_perm('usuarios', true)));
-- permisos
create policy rp_sel on public.role_permissions for select to authenticated using (agency_id = public.my_agency_id() or public.is_super_admin());
create policy rp_upd on public.role_permissions for update to authenticated
  using (agency_id = public.current_agency() and public.has_perm('usuarios', true)) with check (agency_id = public.current_agency() and public.has_perm('usuarios', true));
-- configuración
create policy settings_sel on public.settings for select to authenticated using (agency_id = public.current_agency());
create policy settings_upd on public.settings for update to authenticated
  using (agency_id = public.current_agency() and public.has_perm('configuracion', true)) with check (agency_id = public.current_agency() and public.has_perm('configuracion', true));
-- flota
create policy vehicles_sel on public.vehicles for select to authenticated using (agency_id = public.current_agency());
create policy vehicles_ins on public.vehicles for insert to authenticated with check (agency_id = public.current_agency() and public.has_perm('flota', true));
create policy vehicles_upd on public.vehicles for update to authenticated
  using (agency_id = public.current_agency() and (public.has_perm('flota', true) or public.has_perm('mantenimiento', true) or public.has_perm('inspecciones', true)))
  with check (agency_id = public.current_agency() and (public.has_perm('flota', true) or public.has_perm('mantenimiento', true) or public.has_perm('inspecciones', true)));
create policy vehicles_del on public.vehicles for delete to authenticated using (agency_id = public.current_agency() and public.has_perm('flota', true));
-- clientes
create policy clients_sel on public.clients for select to authenticated
  using (agency_id = public.current_agency() and (public.has_perm('clientes') or public.has_perm('reservas') or public.has_perm('inspecciones')));
create policy clients_ins on public.clients for insert to authenticated
  with check (agency_id = public.current_agency() and (public.has_perm('clientes', true) or public.has_perm('reservas', true)));
create policy clients_upd on public.clients for update to authenticated
  using (agency_id = public.current_agency() and public.has_perm('clientes', true)) with check (agency_id = public.current_agency() and public.has_perm('clientes', true));
create policy clients_del on public.clients for delete to authenticated using (agency_id = public.current_agency() and public.has_perm('clientes', true));
-- reservas
create policy res_sel on public.reservations for select to authenticated using (agency_id = public.current_agency());
create policy res_ins on public.reservations for insert to authenticated with check (agency_id = public.current_agency() and public.has_perm('reservas', true));
create policy res_upd on public.reservations for update to authenticated
  using (agency_id = public.current_agency() and (public.has_perm('reservas', true) or public.has_perm('inspecciones', true)))
  with check (agency_id = public.current_agency() and (public.has_perm('reservas', true) or public.has_perm('inspecciones', true)));
create policy res_del on public.reservations for delete to authenticated using (agency_id = public.current_agency() and public.has_perm('reservas', true));
-- pagos
create policy pay_sel on public.payments for select to authenticated using (agency_id = public.current_agency() and (public.has_perm('caja') or public.has_perm('reservas')));
create policy pay_ins on public.payments for insert to authenticated
  with check (agency_id = public.current_agency() and (public.has_perm('caja', true) or public.has_perm('reservas', true) or public.has_perm('inspecciones', true)));
create policy pay_upd on public.payments for update to authenticated using (agency_id = public.current_agency() and public.has_perm('caja', true)) with check (agency_id = public.current_agency() and public.has_perm('caja', true));
create policy pay_del on public.payments for delete to authenticated using (agency_id = public.current_agency() and (public.has_perm('caja', true) or public.has_perm('reservas', true)));
-- gastos
create policy exp_sel on public.expenses for select to authenticated
  using (agency_id = public.current_agency() and (public.has_perm('mantenimiento') or public.has_perm('caja') or public.has_perm('reportes') or public.has_perm('dashboard')));
create policy exp_all on public.expenses for all to authenticated
  using (agency_id = public.current_agency() and public.has_perm('mantenimiento', true)) with check (agency_id = public.current_agency() and public.has_perm('mantenimiento', true));
-- auditoría (solo lectura; la escriben los triggers)
create policy audit_sel on public.audit_log for select to authenticated
  using (public.is_super_admin() or (agency_id = public.current_agency() and public.has_perm('usuarios')));

-- Resumen para el panel del administrador general
create or replace function public.super_resumen() returns table (agency_id uuid, vehiculos bigint, clientes bigint, reservas bigint, usuarios bigint, ultima_actividad timestamptz)
language sql stable security definer set search_path = public as $$
  select a.id,
    (select count(*) from public.vehicles v where v.agency_id = a.id),
    (select count(*) from public.clients c where c.agency_id = a.id),
    (select count(*) from public.reservations r where r.agency_id = a.id),
    (select count(*) from public.profiles p where p.agency_id = a.id),
    (select max(l.at) from public.audit_log l where l.agency_id = a.id)
  from public.agencies a where public.is_super_admin()
$$;
revoke all on function public.super_resumen() from public, anon;
grant execute on function public.super_resumen() to authenticated;

-- ---------------------------------------------------------------------
-- PÁGINA PÚBLICA DE RESERVAS DE CADA AGENCIA  (/reservar/<slug>)
-- ---------------------------------------------------------------------
create or replace function public.public_info(p_slug text) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('nombre', coalesce(s.agencia->>'nombre', a.nombre), 'telefono', s.agencia->>'telefono', 'whatsapp', s.agencia->>'whatsapp',
                            'direccion', s.agencia->>'direccion', 'ciudad', s.agencia->>'ciudad', 'tipo_cambio', s.tipo_cambio)
  from public.agencies a join public.settings s on s.agency_id = a.id
  where a.slug = lower(p_slug) and public.agency_ok(a.id)
$$;
grant execute on function public.public_info(text) to anon, authenticated;

create or replace function public.public_vehiculos(p_slug text)
returns table (id uuid, marca text, modelo text, anio int, color text, transmision text, combustible text, pasajeros int, categoria text, precio_dia numeric, precio_semana numeric, precio_mes numeric, fotos text[])
language sql stable security definer set search_path = public as $$
  select v.id, v.marca, v.modelo, v.anio, v.color, v.transmision, v.combustible, v.pasajeros, v.categoria, v.precio_dia, v.precio_semana, v.precio_mes, v.fotos
  from public.vehicles v join public.agencies a on a.id = v.agency_id
  where a.slug = lower(p_slug) and public.agency_ok(a.id) and v.estado = 'Disponible'
  order by v.marca, v.modelo
$$;
grant execute on function public.public_vehiculos(text) to anon, authenticated;

create or replace function public.vehiculo_disponible(p_vehicle uuid, p_inicio timestamptz, p_fin timestamptz) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.vehicles v where v.id = p_vehicle and v.estado = 'Disponible' and public.agency_ok(v.agency_id))
     and not exists (select 1 from public.reservations r
                     where r.vehicle_id = p_vehicle and r.estado in ('Confirmada','Activa')
                       and tstzrange(r.inicio, r.fin, '[)') && tstzrange(p_inicio, p_fin, '[)'))
$$;
grant execute on function public.vehiculo_disponible(uuid, timestamptz, timestamptz) to anon, authenticated;

-- Crea una solicitud PENDIENTE. Nunca confirma sola: el personal la confirma desde el panel.
create or replace function public.solicitar_reserva(
  p_vehicle uuid, p_inicio timestamptz, p_fin timestamptz,
  p_nombre text, p_cedula text, p_telefono text, p_email text, p_obs text
) returns uuid
language plpgsql security definer set search_path = public as $$
declare v public.vehicles; d int; m int; w int; total numeric; nuevo uuid;
begin
  if coalesce(trim(p_nombre), '') = '' or coalesce(trim(p_telefono), '') = '' then raise exception 'Completá tu nombre y teléfono.'; end if;
  if p_fin <= p_inicio then raise exception 'La devolución debe ser posterior a la salida.'; end if;
  if p_inicio < now() - interval '1 hour' then raise exception 'La fecha de salida ya pasó.'; end if;
  if p_fin - p_inicio > interval '90 days' then raise exception 'El período máximo online es de 90 días.'; end if;
  select * into v from public.vehicles where id = p_vehicle and estado = 'Disponible';
  if not found or not public.agency_ok(v.agency_id) then raise exception 'El vehículo no está disponible.'; end if;
  if not public.vehiculo_disponible(p_vehicle, p_inicio, p_fin) then raise exception 'El vehículo no está disponible en esas fechas.'; end if;
  d := ceil(extract(epoch from (p_fin - p_inicio)) / 86400.0)::int;
  m := d / 30; d := d - m * 30; w := d / 7; d := d - w * 7;
  total := m * coalesce(v.precio_mes, v.precio_dia * 30) + w * coalesce(v.precio_semana, v.precio_dia * 7) + d * v.precio_dia;
  insert into public.reservations (agency_id, vehicle_id, tipo, estado, inicio, fin, moneda, precio_total, origen, solicitante, obs, created_by)
  values (v.agency_id, p_vehicle, 'alquiler', 'Pendiente', p_inicio, p_fin, 'PYG', total, 'web',
          jsonb_build_object('nombre', left(trim(p_nombre), 120), 'cedula', left(coalesce(p_cedula,''), 40), 'telefono', left(trim(p_telefono), 40), 'email', left(coalesce(p_email,''), 120)),
          left(coalesce(p_obs,''), 500), null)
  returning id into nuevo;
  return nuevo;
end $$;
grant execute on function public.solicitar_reserva(uuid, timestamptz, timestamptz, text, text, text, text, text) to anon, authenticated;

-- ---------------------------------------------------------------------
-- ALMACENAMIENTO DE FOTOS Y DOCUMENTOS (cada archivo va en la carpeta de su agencia)
--   vehiculos     -> público (fotos para la página de reservas)
--   documentos    -> privado (cédula y licencia de clientes)
--   inspecciones  -> privado (fotos de check-in / check-out)
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public) values ('vehiculos', 'vehiculos', true) on conflict (id) do nothing;
insert into storage.buckets (id, name, public) values ('documentos', 'documentos', false) on conflict (id) do nothing;
insert into storage.buckets (id, name, public) values ('inspecciones', 'inspecciones', false) on conflict (id) do nothing;

do $$ declare p record; begin
  for p in select policyname from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname like 'rcm\_%' loop
    execute format('drop policy if exists %I on storage.objects', p.policyname);
  end loop;
end $$;

create policy rcm_veh_sel on storage.objects for select using (bucket_id = 'vehiculos');
create policy rcm_veh_wr on storage.objects for all to authenticated
  using (bucket_id = 'vehiculos' and (storage.foldername(name))[1] = public.current_agency()::text and public.has_perm('flota', true))
  with check (bucket_id = 'vehiculos' and (storage.foldername(name))[1] = public.current_agency()::text and public.has_perm('flota', true));
create policy rcm_doc_sel on storage.objects for select to authenticated
  using (bucket_id = 'documentos' and (storage.foldername(name))[1] = public.current_agency()::text and (public.has_perm('clientes') or public.has_perm('reservas')));
create policy rcm_doc_wr on storage.objects for all to authenticated
  using (bucket_id = 'documentos' and (storage.foldername(name))[1] = public.current_agency()::text and public.has_perm('clientes', true))
  with check (bucket_id = 'documentos' and (storage.foldername(name))[1] = public.current_agency()::text and public.has_perm('clientes', true));
create policy rcm_ins_sel on storage.objects for select to authenticated
  using (bucket_id = 'inspecciones' and (storage.foldername(name))[1] = public.current_agency()::text);
create policy rcm_ins_wr on storage.objects for insert to authenticated
  with check (bucket_id = 'inspecciones' and (storage.foldername(name))[1] = public.current_agency()::text and (public.has_perm('inspecciones', true) or public.has_perm('reservas', true)));

-- ---------------------------------------------------------------------
-- TIEMPO REAL
-- ---------------------------------------------------------------------
do $$ declare t text; begin
  foreach t in array array['agencies','vehicles','clients','reservations','payments','expenses','settings'] loop
    begin execute format('alter publication supabase_realtime add table public.%I', t);
    exception when duplicate_object then null; when undefined_object then null; end;
  end loop;
end $$;

grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;
revoke insert, update, delete on public.audit_log from authenticated;
revoke all on public.super_admins from authenticated;
grant select on public.super_admins to authenticated;

-- Permisos del rol del servidor (usado por /api/manage con la clave secreta)
grant usage on schema public to service_role;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
grant execute on all functions in schema public to service_role;
alter default privileges in schema public grant all on tables to service_role;
alter default privileges in schema public grant all on sequences to service_role;
-- =====================================================================
-- RASTREO GPS (Traccar) - ejecutar UNA vez en Supabase > SQL Editor
-- Seguro de volver a ejecutar.
-- =====================================================================
alter table public.vehicles
  add column if not exists gps_imei text,
  add column if not exists gps_sim text,
  add column if not exists gps_operadora text;

create unique index if not exists vehicles_gps_imei_uq on public.vehicles (gps_imei) where gps_imei is not null;

-- Datos de conexión al servidor Traccar de cada agencia.
-- Solo lo lee el servidor (clave secreta): ningún usuario de la app puede leer el token.
create table if not exists public.gps_config (
  agency_id uuid primary key references public.agencies(id) on delete cascade,
  url text not null,
  token text not null,
  activo boolean not null default true,
  updated_at timestamptz not null default now()
);
alter table public.gps_config enable row level security;
revoke all on public.gps_config from anon, authenticated;
grant all on public.gps_config to service_role;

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

-- ---- claves.sql ----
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

-- ---- limites.sql ----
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

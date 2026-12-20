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

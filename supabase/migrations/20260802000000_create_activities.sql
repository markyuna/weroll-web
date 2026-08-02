-- Tracking de distancia/velocidad estilo Strava ("actividades"), pensado
-- para patinadores inline que usan WeRoll como entrenamiento cardio.
--
-- A diferencia de "Roll with me" (live_sessions, posición en tiempo real
-- mientras dura la sesión), una actividad se trackea enteramente en el
-- cliente con navigator.geolocation.watchPosition y se guarda de una sola
-- vez al terminar, ya con distancia/ritmo/velocidad calculados — no hay
-- streaming de posición al servidor.
--
-- v1 no otorga XP: el sistema de XP (ver 20260719000000_add_gamification.sql
-- y 20260719080000_extend_gamification.sql) es puramente por asistencia a
-- eventos, creación de spots y sesiones Roll with me; ninguno usa km. No se
-- toca ese sistema aquí para no duplicar ni inventar una tasa XP/km sin que
-- el producto lo haya decidido.
create table if not exists public.activities (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  skate_type text not null check (skate_type in ('inline', 'quad')),
  started_at timestamptz not null,
  ended_at timestamptz,
  duration_seconds integer,
  distance_km numeric,
  avg_pace_min_km numeric,
  max_speed_kmh numeric,
  -- Mismo formato que events.route_polyline: array JSON de [lat, lng],
  -- para reutilizar components/route-display-map.tsx sin adaptadores.
  route_path jsonb,
  spot_id uuid references public.spots (id) on delete set null,
  visibility text not null default 'private' check (visibility in ('private', 'public')),
  created_at timestamptz not null default now()
);

create index if not exists activities_user_id_idx on public.activities (user_id);
create index if not exists activities_started_at_idx on public.activities (started_at desc);

alter table public.activities enable row level security;

-- El dueño lee siempre; el resto solo si la actividad es pública.
create policy "El dueño ve sus actividades, otros solo las públicas"
  on public.activities for select
  using (auth.uid() = user_id or visibility = 'public');

create policy "Un usuario crea sus propias actividades"
  on public.activities for insert to authenticated
  with check (auth.uid() = user_id);

-- Permite editar visibilidad (privada ↔ pública) después de guardar.
create policy "El dueño edita sus propias actividades"
  on public.activities for update to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "El dueño borra sus propias actividades"
  on public.activities for delete to authenticated
  using (auth.uid() = user_id);

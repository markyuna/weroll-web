-- XP por kilómetros patinados (actividades con GPS).
--
-- Reglas (reflejadas en KM_XP_* de lib/gamification.ts para la UI):
--   - 5 XP por km completo de la actividad (floor(distance_km * 5)).
--   - Tope de 100 XP al día (≈ 20 km) por usuario, igual que 'sesion_live'
--     tiene su tope diario: los datos GPS vienen del navegador del usuario y
--     sin tope serían XP ilimitada inventando actividades.
--   - Sin XP si la velocidad media supera 35 km/h (eso es coche o bici, no
--     patines) o si la duración no es positiva.
--   - Badges: 'rodador' (50 km acumulados) e 'incansable' (250 km), contando
--     solo actividades con velocidad media plausible.
--
-- Además, las métricas de una actividad quedan bloqueadas tras guardarla:
-- la policy de UPDATE existía para cambiar la visibilidad, pero permitía
-- reescribir distance_km/duration_seconds y así inflar récords y badges.
--
-- El backfill del final es idempotente (dedupe por reference_id / on
-- conflict): correr la migración dos veces no duplica XP ni badges.

insert into public.badges (id, sort_order) values
  ('rodador', 7),
  ('incansable', 8)
on conflict (id) do nothing;

create index if not exists xp_events_user_action_created_idx
  on public.xp_events (user_id, action, created_at desc);

create index if not exists xp_events_reference_idx
  on public.xp_events (reference_id)
  where reference_id is not null;


-- ── XP + badges al guardar una actividad ────────────────────────────────
create or replace function public.grant_xp_on_activity_insert()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_points integer;
  v_today integer;
  v_total_km numeric;
begin
  if new.distance_km is null or new.distance_km <= 0
    or new.duration_seconds is null or new.duration_seconds <= 0
    or new.distance_km / (new.duration_seconds / 3600.0) > 35
  then
    return new;
  end if;

  v_points := floor(new.distance_km * 5);

  select coalesce(sum(points), 0) into v_today
  from public.xp_events
  where user_id = new.user_id
    and action = 'km_patinados'
    and created_at >= date_trunc('day', now());

  v_points := least(v_points, greatest(0, 100 - v_today));

  if v_points > 0 then
    insert into public.xp_events (user_id, action, points, reference_id)
    values (new.user_id, 'km_patinados', v_points, new.id);
  end if;

  select coalesce(sum(distance_km), 0) into v_total_km
  from public.activities
  where user_id = new.user_id
    and distance_km > 0
    and duration_seconds > 0
    and distance_km / (duration_seconds / 3600.0) <= 35;

  if v_total_km >= 50 then
    insert into public.user_badges (user_id, badge_id)
    values (new.user_id, 'rodador')
    on conflict do nothing;
  end if;

  if v_total_km >= 250 then
    insert into public.user_badges (user_id, badge_id)
    values (new.user_id, 'incansable')
    on conflict do nothing;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_grant_xp_on_activity_insert on public.activities;
create trigger trg_grant_xp_on_activity_insert
  after insert on public.activities
  for each row
  execute function public.grant_xp_on_activity_insert();


-- ── Métricas inmutables tras guardar ────────────────────────────────────
-- Solo visibility y spot_id pueden cambiar. Sin usuario autenticado
-- (service role / SQL editor) no se restringe nada.
create or replace function public.lock_activity_metrics()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if auth.uid() is null then
    return new;
  end if;

  if new.user_id is distinct from old.user_id
    or new.skate_type is distinct from old.skate_type
    or new.started_at is distinct from old.started_at
    or new.ended_at is distinct from old.ended_at
    or new.duration_seconds is distinct from old.duration_seconds
    or new.distance_km is distinct from old.distance_km
    or new.avg_pace_min_km is distinct from old.avg_pace_min_km
    or new.max_speed_kmh is distinct from old.max_speed_kmh
    or new.route_path is distinct from old.route_path
    or new.created_at is distinct from old.created_at
  then
    raise exception 'Las métricas de una actividad no se pueden modificar después de guardarla'
      using errcode = '42501';
  end if;

  return new;
end;
$$;

drop trigger if exists trg_lock_activity_metrics on public.activities;
create trigger trg_lock_activity_metrics
  before update on public.activities
  for each row
  execute function public.lock_activity_metrics();


-- ── Backfill retroactivo idempotente ────────────────────────────────────

-- XP de actividades ya guardadas, con el mismo tope diario (por día de
-- created_at) y fechado en el momento de la actividad para no consumir el
-- tope de hoy.
with base as (
  select a.id, a.user_id, a.created_at, floor(a.distance_km * 5)::integer as raw_points
  from public.activities a
  where a.distance_km > 0
    and a.duration_seconds > 0
    and a.distance_km / (a.duration_seconds / 3600.0) <= 35
    and not exists (
      select 1 from public.xp_events x
      where x.action = 'km_patinados' and x.reference_id = a.id
    )
),
running as (
  -- XP ya otorgada ese día (por el trigger o por una pasada anterior de
  -- este backfill) + la de las actividades previas de esta misma pasada.
  select base.*,
    coalesce(sum(raw_points) over (
      partition by base.user_id, date_trunc('day', base.created_at)
      order by base.created_at, base.id
      rows between unbounded preceding and 1 preceding
    ), 0)
    + coalesce((
      select sum(x.points)
      from public.xp_events x
      where x.user_id = base.user_id
        and x.action = 'km_patinados'
        and date_trunc('day', x.created_at) = date_trunc('day', base.created_at)
    ), 0) as points_before
  from base
)
insert into public.xp_events (user_id, action, points, reference_id, created_at)
select user_id, 'km_patinados', least(raw_points, greatest(0, 100 - points_before)), id, created_at
from running
where least(raw_points, greatest(0, 100 - points_before)) > 0;

-- Badges por km acumulados.
insert into public.user_badges (user_id, badge_id)
select user_id, b.badge_id
from (
  select user_id, sum(distance_km) as total_km
  from public.activities
  where distance_km > 0
    and duration_seconds > 0
    and distance_km / (duration_seconds / 3600.0) <= 35
  group by user_id
) totals
join (values ('rodador', 50), ('incansable', 250)) as b (badge_id, threshold)
  on totals.total_km >= b.threshold
on conflict do nothing;

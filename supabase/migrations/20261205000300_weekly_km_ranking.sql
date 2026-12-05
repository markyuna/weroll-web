-- Ranking semanal de kilómetros patinados (pestaña "Kilómetros" de /retos).
--
-- Semana: lunes 00:00 UTC hasta ahora, igual que el ranking de
-- confirmaciones de app/[locale]/retos/page.tsx. Cuenta por started_at.
--
-- Qué km cuentan (mismas reglas anti-trampa que la XP por km de
-- 20261205000200_add_km_xp.sql):
--   - Solo actividades con duración positiva y velocidad media <= 35 km/h.
--   - Máximo 100 km contados por usuario y día (UTC): los datos GPS vienen
--     del navegador y una actividad inventada no debe dominar el ranking.
--
-- Privacidad: la tabla activities solo deja leer las actividades públicas
-- de otros, así que el ranking se calcula en una función SECURITY DEFINER
-- que expone SOLO el total semanal por usuario (nunca rutas, horas ni
-- actividades individuales). Respeta profiles.hide_from_rankings.
--
-- Devuelve el top p_limit (máx. 50) más la fila de quien consulta, si
-- patinó esta semana, aunque esté fuera del top o se haya ocultado
-- (is_hidden = true, rank null), para poder decirle su posición.

create index if not exists activities_started_at_user_idx
  on public.activities (started_at, user_id);

create or replace function public.weekly_km_ranking(p_limit integer default 10)
returns table (
  rank integer,
  user_id uuid,
  username text,
  display_name text,
  avatar_url text,
  total_km numeric,
  is_hidden boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  with per_day as (
    select a.user_id,
      least(sum(a.distance_km), 100) as km
    from public.activities a
    where a.started_at >= date_trunc('week', now() at time zone 'utc') at time zone 'utc'
      and a.distance_km > 0
      and a.duration_seconds > 0
      and a.distance_km / (a.duration_seconds / 3600.0) <= 35
    group by a.user_id, date_trunc('day', a.started_at at time zone 'utc')
  ),
  totals as (
    select d.user_id, round(sum(d.km), 2) as total_km
    from per_day d
    group by d.user_id
  ),
  ranked as (
    select
      case when p.hide_from_rankings then null
        else (row_number() over (
          partition by p.hide_from_rankings
          order by t.total_km desc, p.username
        ))::integer
      end as rank,
      t.user_id, p.username, p.display_name, p.avatar_url, t.total_km,
      p.hide_from_rankings as is_hidden
    from totals t
    join public.profiles p on p.id = t.user_id
  )
  select r.rank, r.user_id, r.username, r.display_name, r.avatar_url, r.total_km, r.is_hidden
  from ranked r
  where (not r.is_hidden and r.rank <= least(greatest(p_limit, 1), 50))
     or r.user_id = auth.uid()
  order by r.rank nulls last;
$$;

revoke execute on function public.weekly_km_ranking(integer) from public;
grant execute on function public.weekly_km_ranking(integer) to anon, authenticated;

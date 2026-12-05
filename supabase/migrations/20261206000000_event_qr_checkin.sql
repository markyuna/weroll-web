-- Check-in con QR en los eventos.
--
-- El organizador muestra en su móvil un QR (página /eventos/[id]/qr) que
-- cambia cada 2 minutos; cada asistente lo escanea con la cámara, abre
-- /eventos/[id]/checkin?c=CÓDIGO y confirma. Así el check-in demuestra
-- que estabas allí: una foto del QR reenviada caduca en minutos.
--
--   - event_attendees.checked_in existía desde el principio pero nadie lo
--     usaba, y la policy "Un usuario actualiza su propia asistencia" dejaba
--     a cualquiera marcárselo a sí mismo por REST. El trigger
--     protect_event_checkin lo bloquea para los roles de la API (anon /
--     authenticated): solo lo cambian las funciones SECURITY DEFINER de abajo.
--   - event_checkin_secrets: secreto por evento (sin policies: nadie lo lee
--     por la API). Código = 10 primeros hex de sha256(secreto:franja), con
--     franjas de 120 s; se aceptan la actual y las 2 anteriores (4-6 min).
--   - Ventana: desde 1 h antes del inicio hasta 6 h después.
--   - +20 XP por check-in (una vez por evento) y badge "habitual" con 5.
--   - organizer_set_checkin: el organizador marca/desmarca a mano (alguien
--     sin batería), desde 1 h antes hasta 7 días después del inicio.

alter table public.event_attendees
  add column if not exists checked_in_at timestamptz;

insert into public.badges (id, sort_order) values
  ('habitual', 9)
on conflict (id) do nothing;

create index if not exists event_attendees_checked_in_idx
  on public.event_attendees (event_id)
  where checked_in;

-- ---------------------------------------------------------------------------
-- checked_in solo lo tocan las funciones de esta migración
-- ---------------------------------------------------------------------------
-- SECURITY INVOKER a propósito: current_user es el rol de la petición
-- (anon/authenticated por la API) o el dueño de la función SECURITY DEFINER
-- que hace el cambio.
create or replace function public.protect_event_checkin()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if current_user in ('anon', 'authenticated') then
    if tg_op = 'INSERT' then
      new.checked_in := false;
      new.checked_in_at := null;
    else
      new.checked_in := old.checked_in;
      new.checked_in_at := old.checked_in_at;
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_protect_event_checkin on public.event_attendees;
create trigger trg_protect_event_checkin
  before insert or update on public.event_attendees
  for each row execute function public.protect_event_checkin();

-- ---------------------------------------------------------------------------
-- Secretos y códigos
-- ---------------------------------------------------------------------------
create table if not exists public.event_checkin_secrets (
  event_id uuid primary key references public.events (id) on delete cascade,
  secret text not null default (
    replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '')
  ),
  created_at timestamptz not null default now()
);

alter table public.event_checkin_secrets enable row level security;
revoke all on public.event_checkin_secrets from anon, authenticated;

create or replace function public.checkin_code_for_slot(p_secret text, p_slot bigint)
returns text
language sql
immutable
as $$
  select upper(left(encode(sha256(convert_to(p_secret || ':' || p_slot::text, 'UTF8')), 'hex'), 10));
$$;

revoke execute on function public.checkin_code_for_slot(text, bigint) from public, anon, authenticated;

-- XP + badge del check-in (idempotente por evento).
create or replace function public.grant_checkin_xp(p_user_id uuid, p_event_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if exists (
    select 1 from public.xp_events
    where user_id = p_user_id and action = 'check_in' and reference_id = p_event_id
  ) then
    return;
  end if;

  insert into public.xp_events (user_id, action, points, reference_id)
  values (p_user_id, 'check_in', 20, p_event_id);

  if (select count(*) from public.xp_events where user_id = p_user_id and action = 'check_in') >= 5 then
    insert into public.user_badges (user_id, badge_id)
    values (p_user_id, 'habitual')
    on conflict do nothing;
  end if;
end;
$$;

revoke execute on function public.grant_checkin_xp(uuid, uuid) from public, anon, authenticated;

-- Código vigente para el QR. Solo el organizador y dentro de la ventana.
create or replace function public.event_checkin_code(p_event_id uuid)
returns table (code text, expires_at timestamptz)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_event record;
  v_secret text;
  v_slot bigint := floor(extract(epoch from now()) / 120)::bigint;
begin
  select organizer_id, starts_at into v_event from public.events where id = p_event_id;
  if not found or v_event.organizer_id is distinct from auth.uid() then
    raise exception 'checkin_forbidden' using errcode = 'P0001';
  end if;
  if now() < v_event.starts_at - interval '1 hour' or now() > v_event.starts_at + interval '6 hours' then
    raise exception 'checkin_closed' using errcode = 'P0001';
  end if;

  insert into public.event_checkin_secrets (event_id) values (p_event_id)
  on conflict (event_id) do nothing;
  select s.secret into v_secret from public.event_checkin_secrets s where s.event_id = p_event_id;

  code := public.checkin_code_for_slot(v_secret, v_slot);
  expires_at := to_timestamp((v_slot + 1) * 120);
  return next;
end;
$$;

revoke execute on function public.event_checkin_code(uuid) from public, anon;
grant execute on function public.event_checkin_code(uuid) to authenticated;

-- Check-in del asistente con el código del QR. Devuelve un estado en vez
-- de lanzar error para que la app muestre un mensaje concreto.
create or replace function public.check_in_to_event(p_event_id uuid, p_code text)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_event record;
  v_secret text;
  v_code text := upper(btrim(coalesce(p_code, '')));
  v_slot bigint := floor(extract(epoch from now()) / 120)::bigint;
begin
  if v_uid is null then
    return 'not_authenticated';
  end if;

  select organizer_id, starts_at into v_event from public.events where id = p_event_id;
  if not found then
    return 'not_found';
  end if;
  if v_event.organizer_id = v_uid then
    return 'organizer';
  end if;
  if now() < v_event.starts_at - interval '1 hour' or now() > v_event.starts_at + interval '6 hours' then
    return 'closed';
  end if;

  select secret into v_secret from public.event_checkin_secrets where event_id = p_event_id;
  if v_secret is null or v_code not in (
    public.checkin_code_for_slot(v_secret, v_slot),
    public.checkin_code_for_slot(v_secret, v_slot - 1),
    public.checkin_code_for_slot(v_secret, v_slot - 2)
  ) then
    return 'invalid_code';
  end if;

  if exists (
    select 1 from public.event_attendees
    where event_id = p_event_id and profile_id = v_uid and checked_in
  ) then
    return 'already';
  end if;

  -- Si no había confirmado asistencia, el check-in la confirma (y el
  -- trigger de RSVP da sus XP habituales, sin duplicar).
  insert into public.event_attendees (event_id, profile_id, status, checked_in, checked_in_at)
  values (p_event_id, v_uid, 'asistire', true, now())
  on conflict (event_id, profile_id) do update
    set status = 'asistire', checked_in = true, checked_in_at = now();

  perform public.grant_checkin_xp(v_uid, p_event_id);
  return 'ok';
end;
$$;

revoke execute on function public.check_in_to_event(uuid, text) from public, anon;
grant execute on function public.check_in_to_event(uuid, text) to authenticated;

-- Check-in manual del organizador sobre alguien que ya respondió al evento.
create or replace function public.organizer_set_checkin(p_event_id uuid, p_profile_id uuid, p_checked boolean)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_event record;
begin
  select organizer_id, starts_at into v_event from public.events where id = p_event_id;
  if not found or v_event.organizer_id is distinct from auth.uid() then
    return 'forbidden';
  end if;
  if now() < v_event.starts_at - interval '1 hour' or now() > v_event.starts_at + interval '7 days' then
    return 'closed';
  end if;

  update public.event_attendees
  set checked_in = p_checked,
      checked_in_at = case when p_checked then now() else null end,
      status = case when p_checked then 'asistire' else status end
  where event_id = p_event_id and profile_id = p_profile_id;
  if not found then
    return 'not_attendee';
  end if;

  if p_checked then
    perform public.grant_checkin_xp(p_profile_id, p_event_id);
  else
    delete from public.xp_events
    where user_id = p_profile_id and action = 'check_in' and reference_id = p_event_id;
  end if;
  return 'ok';
end;
$$;

revoke execute on function public.organizer_set_checkin(uuid, uuid, boolean) from public, anon;
grant execute on function public.organizer_set_checkin(uuid, uuid, boolean) to authenticated;

-- Kudos en actividades públicas (feed social de /actividades/feed).
--
-- Un kudos = un "me gusta" de un usuario a una actividad pública de otro.
--   - Solo sobre actividades públicas y nunca sobre las propias.
--   - Lectura: los kudos de una actividad son visibles para quien puede ver
--     esa actividad (la subconsulta sobre activities aplica su propia RLS).
--   - Notificación 'activity_kudos' al dueño desde un trigger SECURITY
--     DEFINER, con deduplicado: quitar y volver a dar kudos no vuelve a
--     notificar.

create table if not exists public.activity_kudos (
  activity_id uuid not null references public.activities (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (activity_id, user_id)
);

create index if not exists activity_kudos_user_idx on public.activity_kudos (user_id);

alter table public.activity_kudos enable row level security;

create policy "Kudos visibles si la actividad es visible"
  on public.activity_kudos for select
  using (exists (select 1 from public.activities a where a.id = activity_kudos.activity_id));

create policy "Dar kudos a una actividad pública ajena"
  on public.activity_kudos for insert to authenticated
  with check (
    auth.uid() = user_id
    and exists (
      select 1 from public.activities a
      where a.id = activity_kudos.activity_id
        and a.visibility = 'public'
        and a.user_id <> auth.uid()
    )
  );

create policy "Quitar mis kudos"
  on public.activity_kudos for delete to authenticated
  using (auth.uid() = user_id);


-- Nuevo tipo de notificación.
alter table public.notifications
  drop constraint if exists notifications_type_check;

alter table public.notifications
  add constraint notifications_type_check check (
    type in (
      'evento_modificado',
      'evento_cancelado',
      'buddy_request',
      'buddy_accepted',
      'event_invite',
      'group_invite',
      'event_left',
      'group_left',
      'invitation_accepted',
      'event_story',
      'activity_kudos'
    )
  );


create or replace function public.notify_activity_kudos()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_owner uuid;
  v_distance numeric;
  v_username text;
  v_display_name text;
begin
  select user_id, distance_km into v_owner, v_distance
  from public.activities where id = new.activity_id;

  if v_owner is null or v_owner = new.user_id then
    return new;
  end if;

  if exists (
    select 1 from public.notifications
    where user_id = v_owner
      and type = 'activity_kudos'
      and payload ->> 'activityId' = new.activity_id::text
      and payload ->> 'fromUserId' = new.user_id::text
  ) then
    return new;
  end if;

  select username, display_name into v_username, v_display_name
  from public.profiles where id = new.user_id;

  insert into public.notifications (user_id, type, payload)
  values (
    v_owner,
    'activity_kudos',
    jsonb_build_object(
      'activityId', new.activity_id,
      'distanceKm', v_distance,
      'fromUserId', new.user_id,
      'fromUsername', coalesce(v_username, ''),
      'fromDisplayName', v_display_name
    )
  );

  return new;
end;
$$;

drop trigger if exists trg_notify_activity_kudos on public.activity_kudos;
create trigger trg_notify_activity_kudos
  after insert on public.activity_kudos
  for each row
  execute function public.notify_activity_kudos();

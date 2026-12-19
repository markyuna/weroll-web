-- Chat, presencia en línea y ubicación en directo de los buddies.
--
-- 1. Chat
--    - conversations: 'direct' (dos buddies aceptados, par normalizado
--      user_a < user_b) o 'event' (una por randonnée). Se crean SOLO con
--      las rpc get_or_create_*_conversation(), que validan el acceso.
--    - Acceso a una conversación 'event': el organizador y quien respondió
--      'asistire' o 'tal_vez'. Se calcula en vivo desde event_attendees, así
--      que apuntarse/desapuntarse da/quita acceso sin mantener otra tabla.
--    - messages: escribir exige ser buddy (direct) o participante (event).
--      created_at lo fija un trigger (el cliente no puede antedatar).
--    - conversation_reads: hasta cuándo ha leído cada uno, para los
--      contadores de no leídos. Se actualiza con mark_conversation_read().
--    - Aviso 'chat_message' en notifications (y por tanto push): como mucho
--      UNO sin leer por conversación y destinatario, y nunca a quien está
--      con el chat abierto (leyó hace menos de 1 minuto).
--
-- 2. Presencia ("en línea")
--    - user_presence: latido cada ~30 s desde la web abierta (heartbeat()),
--      go_offline() al cerrar/ocultar la pestaña. En línea = online y latido
--      de hace menos de 90 s (cubre pestañas que mueren sin avisar).
--    - Solo la ven tus buddies y quien comparte randonnée contigo
--      (get_presence()), y nadie si desactivas social_settings.show_online.
--
-- 3. Ubicación exacta para los buddies
--    - friend_locations: una fila por usuario con su última posición GPS.
--      Solo existe mientras social_settings.share_location = true: al
--      desactivarlo, set_location_sharing(false) BORRA la fila (no queda
--      una posición vieja guardada). Por defecto está desactivado.
--    - La leen solo tus buddies aceptados, y solo si tiene < 12 h.
--
-- Realtime: messages y friend_locations se añaden a supabase_realtime; las
-- policies de SELECT filtran qué cambios recibe cada suscriptor. Ojo: los
-- DELETE de Realtime no pasan por la RLS y solo llevan la clave primaria,
-- así que al ocultar la ubicación los suscriptores reciben el user_id (sin
-- coordenadas) — lo necesario para quitar el marcador al instante.

-- ─── Helpers de autorización ────────────────────────────────────────────

-- ¿Es p_other buddy aceptado del usuario actual? Security definer para
-- poder usarlo dentro de policies de otras tablas sin depender de la RLS
-- de buddy_requests; solo expone relaciones del propio auth.uid().
create or replace function public.is_buddy(p_other uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select auth.uid() is not null
    and p_other is not null
    and exists (
      select 1
      from public.buddy_requests br
      where br.status = 'accepted'
        and least(br.requester_id, br.addressee_id) = least(auth.uid(), p_other)
        and greatest(br.requester_id, br.addressee_id) = greatest(auth.uid(), p_other)
    );
$$;

revoke all on function public.is_buddy(uuid) from public, anon;
grant execute on function public.is_buddy(uuid) to authenticated;

-- ¿Participa el usuario actual en la randonnée? (organiza, va o tal vez).
create or replace function public.is_event_participant(p_event_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select auth.uid() is not null
    and (
      exists (select 1 from public.events e where e.id = p_event_id and e.organizer_id = auth.uid())
      or exists (
        select 1
        from public.event_attendees a
        where a.event_id = p_event_id
          and a.profile_id = auth.uid()
          and a.status in ('asistire', 'tal_vez')
      )
    );
$$;

revoke all on function public.is_event_participant(uuid) from public, anon;
grant execute on function public.is_event_participant(uuid) to authenticated;


-- ─── 1. Chat ────────────────────────────────────────────────────────────

create table if not exists public.conversations (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('direct', 'event')),
  event_id uuid references public.events (id) on delete cascade,
  user_a uuid references public.profiles (id) on delete cascade,
  user_b uuid references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  last_message_at timestamptz,
  constraint conversations_shape_check check (
    (kind = 'event' and event_id is not null and user_a is null and user_b is null)
    or (kind = 'direct' and event_id is null and user_a is not null and user_b is not null and user_a < user_b)
  )
);

create unique index if not exists conversations_event_unique_idx
  on public.conversations (event_id) where kind = 'event';
create unique index if not exists conversations_direct_unique_idx
  on public.conversations (user_a, user_b) where kind = 'direct';
create index if not exists conversations_user_b_idx
  on public.conversations (user_b) where kind = 'direct';

alter table public.conversations enable row level security;

create or replace function public.can_access_conversation(p_conversation_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.conversations c
    where c.id = p_conversation_id
      and (
        (c.kind = 'direct' and auth.uid() in (c.user_a, c.user_b))
        or (c.kind = 'event' and public.is_event_participant(c.event_id))
      )
  );
$$;

revoke all on function public.can_access_conversation(uuid) from public, anon;
grant execute on function public.can_access_conversation(uuid) to authenticated;

-- Leer el historial de un chat directo sigue permitido aunque ya no seáis
-- buddies; escribir, no (ver can_send_to_conversation).
create or replace function public.can_send_to_conversation(p_conversation_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.conversations c
    where c.id = p_conversation_id
      and (
        (
          c.kind = 'direct'
          and auth.uid() in (c.user_a, c.user_b)
          and public.is_buddy(case when c.user_a = auth.uid() then c.user_b else c.user_a end)
        )
        or (c.kind = 'event' and public.is_event_participant(c.event_id))
      )
  );
$$;

revoke all on function public.can_send_to_conversation(uuid) from public, anon;
grant execute on function public.can_send_to_conversation(uuid) to authenticated;

create policy "Cada uno ve las conversaciones a las que tiene acceso"
  on public.conversations for select to authenticated
  using (
    (kind = 'direct' and auth.uid() in (user_a, user_b))
    or (kind = 'event' and public.is_event_participant(event_id))
  );

create or replace function public.get_or_create_direct_conversation(p_other uuid)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me uuid := auth.uid();
  v_id uuid;
begin
  if v_me is null then
    raise exception 'No autenticado' using errcode = '42501';
  end if;
  if p_other is null or p_other = v_me then
    raise exception 'Conversación no válida' using errcode = '22023';
  end if;

  select id into v_id
  from public.conversations
  where kind = 'direct' and user_a = least(v_me, p_other) and user_b = greatest(v_me, p_other);
  if v_id is not null then
    return v_id;
  end if;

  if not public.is_buddy(p_other) then
    raise exception 'Solo puedes chatear con tus buddies' using errcode = '42501';
  end if;

  insert into public.conversations (kind, user_a, user_b)
  values ('direct', least(v_me, p_other), greatest(v_me, p_other))
  on conflict (user_a, user_b) where kind = 'direct' do nothing
  returning id into v_id;

  if v_id is null then
    select id into v_id
    from public.conversations
    where kind = 'direct' and user_a = least(v_me, p_other) and user_b = greatest(v_me, p_other);
  end if;
  return v_id;
end;
$$;

revoke all on function public.get_or_create_direct_conversation(uuid) from public, anon;
grant execute on function public.get_or_create_direct_conversation(uuid) to authenticated;

create or replace function public.get_or_create_event_conversation(p_event_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
begin
  if auth.uid() is null then
    raise exception 'No autenticado' using errcode = '42501';
  end if;
  if not public.is_event_participant(p_event_id) then
    raise exception 'Solo los participantes pueden entrar al chat de la randonnée' using errcode = '42501';
  end if;

  insert into public.conversations (kind, event_id)
  values ('event', p_event_id)
  on conflict (event_id) where kind = 'event' do nothing
  returning id into v_id;

  if v_id is null then
    select id into v_id from public.conversations where kind = 'event' and event_id = p_event_id;
  end if;
  return v_id;
end;
$$;

revoke all on function public.get_or_create_event_conversation(uuid) from public, anon;
grant execute on function public.get_or_create_event_conversation(uuid) to authenticated;

create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  sender_id uuid not null references public.profiles (id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 2000),
  created_at timestamptz not null default now()
);

-- event_attendees solo tiene PK (event_id, profile_id): para "mis
-- randonnées" (my_conversations, get_presence) hace falta buscar por perfil.
create index if not exists event_attendees_profile_status_idx
  on public.event_attendees (profile_id, status);

create index if not exists messages_conversation_created_idx
  on public.messages (conversation_id, created_at desc);

alter table public.messages enable row level security;

create policy "Los participantes leen los mensajes de su conversación"
  on public.messages for select to authenticated
  using (public.can_access_conversation(conversation_id));

create policy "Un participante escribe como sí mismo"
  on public.messages for insert to authenticated
  with check (sender_id = auth.uid() and public.can_send_to_conversation(conversation_id));

-- Sin UPDATE ni DELETE: los mensajes son inmutables (y así Realtime no
-- tiene que propagar borrados, cuyo payload no pasa por la RLS).

create table if not exists public.conversation_reads (
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  last_read_at timestamptz not null default now(),
  primary key (conversation_id, user_id)
);

create index if not exists conversation_reads_user_idx on public.conversation_reads (user_id);

alter table public.conversation_reads enable row level security;

create policy "Cada uno ve hasta dónde ha leído"
  on public.conversation_reads for select to authenticated
  using (user_id = auth.uid());

-- Marca la conversación como leída y, de paso, sus avisos 'chat_message'.
create or replace function public.mark_conversation_read(p_conversation_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null or not public.can_access_conversation(p_conversation_id) then
    raise exception 'Sin acceso a la conversación' using errcode = '42501';
  end if;

  insert into public.conversation_reads (conversation_id, user_id, last_read_at)
  values (p_conversation_id, auth.uid(), now())
  on conflict (conversation_id, user_id) do update set last_read_at = excluded.last_read_at;

  update public.notifications
  set read_at = now()
  where user_id = auth.uid()
    and type = 'chat_message'
    and read_at is null
    and payload ->> 'conversationId' = p_conversation_id::text;
end;
$$;

revoke all on function public.mark_conversation_read(uuid) from public, anon;
grant execute on function public.mark_conversation_read(uuid) to authenticated;

-- Hora del servidor siempre: el cliente no puede antedatar ni posdatar.
create or replace function public.set_message_created_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.created_at := now();
  new.body := btrim(new.body);
  return new;
end;
$$;

drop trigger if exists trg_set_message_created_at on public.messages;
create trigger trg_set_message_created_at
  before insert on public.messages
  for each row
  execute function public.set_message_created_at();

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
      'activity_kudos',
      'event_created',
      'buddy_live',
      'chat_message'
    )
  );

create index if not exists notifications_chat_unread_idx
  on public.notifications (user_id, (payload ->> 'conversationId'))
  where type = 'chat_message' and read_at is null;

-- Tras cada mensaje: actualiza last_message_at y avisa a los demás
-- participantes (con el anti-spam descrito arriba).
create or replace function public.after_message_insert()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_conv public.conversations%rowtype;
  v_username text;
  v_display_name text;
  v_event_title text;
begin
  update public.conversations
  set last_message_at = new.created_at
  where id = new.conversation_id
  returning * into v_conv;

  select username, display_name into v_username, v_display_name
  from public.profiles where id = new.sender_id;

  if v_conv.kind = 'event' then
    select title into v_event_title from public.events where id = v_conv.event_id;
  end if;

  insert into public.notifications (user_id, type, event_id, payload)
  select
    r.recipient_id,
    'chat_message',
    null,
    jsonb_strip_nulls(jsonb_build_object(
      'conversationId', new.conversation_id,
      'fromUserId', new.sender_id,
      'fromUsername', coalesce(v_username, ''),
      'fromDisplayName', v_display_name,
      'preview', left(new.body, 140),
      'chatTitle', v_event_title
    ))
  from (
    select case when v_conv.user_a = new.sender_id then v_conv.user_b else v_conv.user_a end as recipient_id
    where v_conv.kind = 'direct'
    union
    select e.organizer_id
    from public.events e
    where v_conv.kind = 'event' and e.id = v_conv.event_id
    union
    select a.profile_id
    from public.event_attendees a
    where v_conv.kind = 'event'
      and a.event_id = v_conv.event_id
      and a.status in ('asistire', 'tal_vez')
  ) r
  where r.recipient_id is not null
    and r.recipient_id <> new.sender_id
    and not exists (
      select 1
      from public.notifications n
      where n.user_id = r.recipient_id
        and n.type = 'chat_message'
        and n.read_at is null
        and n.payload ->> 'conversationId' = new.conversation_id::text
    )
    and not exists (
      select 1
      from public.conversation_reads cr
      where cr.conversation_id = new.conversation_id
        and cr.user_id = r.recipient_id
        and cr.last_read_at > now() - interval '1 minute'
    );

  return new;
end;
$$;

drop trigger if exists trg_after_message_insert on public.messages;
create trigger trg_after_message_insert
  after insert on public.messages
  for each row
  execute function public.after_message_insert();

-- Lista de conversaciones del usuario actual con último mensaje y número
-- de no leídos, en una sola llamada (la página /chat y el contador).
create or replace function public.my_conversations()
returns table (
  id uuid,
  kind text,
  event_id uuid,
  event_title text,
  event_starts_at timestamptz,
  other_user_id uuid,
  other_username text,
  other_display_name text,
  other_avatar_url text,
  last_message_body text,
  last_message_sender_id uuid,
  last_message_at timestamptz,
  unread_count integer
)
language sql
stable
security definer
set search_path = public
as $$
  -- Se parte de MIS randonnées (no de todas las conversaciones de evento
  -- de la base): esta función corre en cada página por el globo del header.
  with my_event_ids as (
    select e.id from public.events e where e.organizer_id = auth.uid()
    union
    select a.event_id
    from public.event_attendees a
    where a.profile_id = auth.uid() and a.status in ('asistire', 'tal_vez')
  ),
  mine as (
    select c.*
    from public.conversations c
    where c.kind = 'direct' and (c.user_a = auth.uid() or c.user_b = auth.uid())
    union all
    select c.*
    from public.conversations c
    join my_event_ids me on me.id = c.event_id
    where c.kind = 'event'
  )
  select
    m.id,
    m.kind,
    m.event_id,
    e.title,
    e.starts_at,
    p.id,
    p.username,
    p.display_name,
    p.avatar_url,
    lm.body,
    lm.sender_id,
    m.last_message_at,
    (
      select count(*)::integer
      from public.messages x
      where x.conversation_id = m.id
        and x.sender_id <> auth.uid()
        and x.created_at > coalesce(cr.last_read_at, '-infinity'::timestamptz)
    )
  from mine m
  left join public.events e on e.id = m.event_id
  left join public.profiles p
    on m.kind = 'direct' and p.id = case when m.user_a = auth.uid() then m.user_b else m.user_a end
  left join public.conversation_reads cr on cr.conversation_id = m.id and cr.user_id = auth.uid()
  left join lateral (
    select x.body, x.sender_id
    from public.messages x
    where x.conversation_id = m.id
    order by x.created_at desc
    limit 1
  ) lm on true
  order by m.last_message_at desc nulls last, m.created_at desc;
$$;

revoke all on function public.my_conversations() from public, anon;
grant execute on function public.my_conversations() to authenticated;

-- Número de conversaciones con mensajes sin leer (globo del header).
create or replace function public.unread_conversations_count()
returns integer
language sql
stable
security definer
set search_path = public
as $$
  select count(*)::integer from public.my_conversations() c where c.unread_count > 0;
$$;

revoke all on function public.unread_conversations_count() from public, anon;
grant execute on function public.unread_conversations_count() to authenticated;


-- ─── Ajustes sociales (privacidad) ──────────────────────────────────────

create table if not exists public.social_settings (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  show_online boolean not null default true,
  share_location boolean not null default false,
  updated_at timestamptz not null default now()
);

alter table public.social_settings enable row level security;

create policy "Cada uno ve sus propios ajustes sociales"
  on public.social_settings for select to authenticated
  using (user_id = auth.uid());

create policy "Cada uno crea sus propios ajustes sociales"
  on public.social_settings for insert to authenticated
  with check (user_id = auth.uid());

create policy "Cada uno edita sus propios ajustes sociales"
  on public.social_settings for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());


-- ─── 2. Presencia ───────────────────────────────────────────────────────

create table if not exists public.user_presence (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  online boolean not null default false,
  last_seen_at timestamptz not null default now()
);

alter table public.user_presence enable row level security;
-- Sin policies: solo se lee/escribe con las rpc de abajo.

create or replace function public.heartbeat()
returns void
language sql
security definer
set search_path = public
as $$
  insert into public.user_presence (user_id, online, last_seen_at)
  select auth.uid(), true, now()
  where auth.uid() is not null
  on conflict (user_id) do update set online = true, last_seen_at = now();
$$;

revoke all on function public.heartbeat() from public, anon;
grant execute on function public.heartbeat() to authenticated;

create or replace function public.go_offline()
returns void
language sql
security definer
set search_path = public
as $$
  update public.user_presence
  set online = false, last_seen_at = now()
  where user_id = auth.uid();
$$;

revoke all on function public.go_offline() from public, anon;
grant execute on function public.go_offline() to authenticated;

-- Estado de los usuarios pedidos que el usuario actual puede ver: sus
-- buddies y quien comparte con él una randonnée reciente o futura. Los que
-- ocultan su estado (show_online = false) salen siempre desconectados y
-- sin "visto por última vez".
create or replace function public.get_presence(p_user_ids uuid[])
returns table (user_id uuid, is_online boolean, last_seen_at timestamptz)
language sql
stable
security definer
set search_path = public
as $$
  with requested as (
    select distinct u.id
    from unnest(coalesce(p_user_ids, '{}'::uuid[])) as u(id)
    where auth.uid() is not null and u.id <> auth.uid()
    limit 500
  ),
  my_events as (
    select e.id
    from public.events e
    where e.starts_at > now() - interval '1 day'
      and (
        e.organizer_id = auth.uid()
        or exists (
          select 1 from public.event_attendees a
          where a.event_id = e.id and a.profile_id = auth.uid() and a.status in ('asistire', 'tal_vez')
        )
      )
  ),
  visible as (
    select r.id
    from requested r
    where public.is_buddy(r.id)
      or exists (
        select 1
        from my_events me
        join public.events e on e.id = me.id
        where e.organizer_id = r.id
          or exists (
            select 1 from public.event_attendees a
            where a.event_id = me.id and a.profile_id = r.id and a.status in ('asistire', 'tal_vez')
          )
      )
  )
  select
    v.id,
    coalesce(up.online and up.last_seen_at > now() - interval '90 seconds', false)
      and coalesce(s.show_online, true),
    case when coalesce(s.show_online, true) then up.last_seen_at end
  from visible v
  left join public.user_presence up on up.user_id = v.id
  left join public.social_settings s on s.user_id = v.id;
$$;

revoke all on function public.get_presence(uuid[]) from public, anon;
grant execute on function public.get_presence(uuid[]) to authenticated;


-- ─── 3. Ubicación de los buddies ────────────────────────────────────────

create table if not exists public.friend_locations (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  latitude double precision not null check (latitude between -90 and 90),
  longitude double precision not null check (longitude between -180 and 180),
  accuracy_m real check (accuracy_m >= 0),
  updated_at timestamptz not null default now()
);

alter table public.friend_locations enable row level security;

create or replace function public.is_sharing_location(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce((select s.share_location from public.social_settings s where s.user_id = p_user_id), false);
$$;

revoke all on function public.is_sharing_location(uuid) from public, anon;
grant execute on function public.is_sharing_location(uuid) to authenticated;

create policy "Mi ubicación y la de mis buddies que la comparten"
  on public.friend_locations for select to authenticated
  using (
    user_id = auth.uid()
    or (
      updated_at > now() - interval '12 hours'
      and public.is_sharing_location(user_id)
      and public.is_buddy(user_id)
    )
  );

-- Solo se puede publicar la posición con la opción activada.
create policy "Publico mi ubicación si la comparto"
  on public.friend_locations for insert to authenticated
  with check (user_id = auth.uid() and public.is_sharing_location(auth.uid()));

create policy "Actualizo mi ubicación si la comparto"
  on public.friend_locations for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid() and public.is_sharing_location(auth.uid()));

create policy "Borro mi ubicación"
  on public.friend_locations for delete to authenticated
  using (user_id = auth.uid());

-- Hora del servidor para updated_at (la caducidad de 12 h depende de ella).
create or replace function public.set_friend_location_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists trg_set_friend_location_updated_at on public.friend_locations;
create trigger trg_set_friend_location_updated_at
  before insert or update on public.friend_locations
  for each row
  execute function public.set_friend_location_updated_at();

-- El botón "Compartir / Ocultar mi ubicación". Ocultar borra la posición.
create or replace function public.set_location_sharing(p_enabled boolean)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'No autenticado' using errcode = '42501';
  end if;

  insert into public.social_settings (user_id, share_location, updated_at)
  values (auth.uid(), coalesce(p_enabled, false), now())
  on conflict (user_id) do update
    set share_location = excluded.share_location, updated_at = now();

  if not coalesce(p_enabled, false) then
    delete from public.friend_locations where user_id = auth.uid();
  end if;
end;
$$;

revoke all on function public.set_location_sharing(boolean) from public, anon;
grant execute on function public.set_location_sharing(boolean) to authenticated;

create or replace function public.set_show_online(p_enabled boolean)
returns void
language sql
security definer
set search_path = public
as $$
  insert into public.social_settings (user_id, show_online, updated_at)
  select auth.uid(), coalesce(p_enabled, true), now()
  where auth.uid() is not null
  on conflict (user_id) do update
    set show_online = excluded.show_online, updated_at = now();
$$;

revoke all on function public.set_show_online(boolean) from public, anon;
grant execute on function public.set_show_online(boolean) to authenticated;


-- ─── Realtime ───────────────────────────────────────────────────────────

do $$
declare
  v_table text;
begin
  if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    return;
  end if;
  foreach v_table in array array['messages', 'friend_locations'] loop
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = v_table
    ) then
      execute format('alter publication supabase_realtime add table public.%I', v_table);
    end if;
  end loop;
end $$;

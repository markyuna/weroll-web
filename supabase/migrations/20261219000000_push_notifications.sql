-- Notificaciones push (PWA) + dos tipos nuevos de notificación.
--
-- 1. push_subscriptions: una fila por navegador/dispositivo suscrito a Web
--    Push. El endpoint es único: si en el mismo móvil inicia sesión otra
--    persona, register_push_subscription() mueve la fila al nuevo usuario.
-- 2. Tipos nuevos en notifications:
--      - 'event_created': un buddy o alguien de tu grupo crea una randonnée
--        (lo inserta la Server Action de /eventos/nuevo, que excluye a los
--        invitados para no avisarles dos veces).
--      - 'buddy_live': un buddy empieza una sesión "Roll with me" (está
--        patinando ahora). Trigger sobre live_sessions, más abajo.
-- 3. Cada INSERT en notifications (venga de una Server Action o de un
--    trigger) hace un POST con pg_net a /api/push/dispatch, que envía el
--    push a todos los dispositivos del destinatario. URL y secreto se leen
--    de Supabase Vault; si no están configurados, no se envía nada y las
--    notificaciones siguen funcionando igual dentro de la web.
--
-- Configuración (una vez, en el SQL Editor, con los valores reales):
--   select vault.create_secret('https://TU-DOMINIO/api/push/dispatch', 'push_dispatch_url');
--   select vault.create_secret('EL-MISMO-VALOR-QUE-PUSH_DISPATCH_SECRET', 'push_dispatch_secret');

create extension if not exists pg_net with schema extensions;


-- ─── 1. Suscripciones ───────────────────────────────────────────────────

create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  locale text not null default 'es' check (locale in ('es', 'en', 'fr')),
  -- Zona horaria del dispositivo (p. ej. Europe/Paris): las fechas del
  -- texto del push se formatean en el servidor, que corre en UTC.
  time_zone text,
  user_agent text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists push_subscriptions_user_id_idx on public.push_subscriptions (user_id);

alter table public.push_subscriptions enable row level security;

-- Solo lectura y borrado de las propias. El alta pasa por la rpc de abajo
-- (necesita poder "robar" un endpoint que estaba a nombre de otro usuario).
create policy "Un usuario ve sus propias suscripciones push"
  on public.push_subscriptions for select to authenticated
  using (auth.uid() = user_id);

create policy "Un usuario borra sus propias suscripciones push"
  on public.push_subscriptions for delete to authenticated
  using (auth.uid() = user_id);

create or replace function public.register_push_subscription(
  p_endpoint text,
  p_p256dh text,
  p_auth text,
  p_locale text,
  p_time_zone text default null,
  p_user_agent text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'No autenticado';
  end if;
  if p_endpoint is null or p_endpoint !~ '^https://' or length(p_endpoint) > 2048 then
    raise exception 'Endpoint push inválido';
  end if;

  insert into public.push_subscriptions (user_id, endpoint, p256dh, auth, locale, time_zone, user_agent)
  values (
    auth.uid(),
    p_endpoint,
    p_p256dh,
    p_auth,
    case when p_locale in ('es', 'en', 'fr') then p_locale else 'es' end,
    left(p_time_zone, 64),
    left(p_user_agent, 512)
  )
  on conflict (endpoint) do update
    set user_id = excluded.user_id,
        p256dh = excluded.p256dh,
        auth = excluded.auth,
        locale = excluded.locale,
        time_zone = excluded.time_zone,
        user_agent = excluded.user_agent,
        updated_at = now();
end;
$$;

revoke all on function public.register_push_subscription(text, text, text, text, text, text) from public, anon;
grant execute on function public.register_push_subscription(text, text, text, text, text, text) to authenticated;

-- Baja por endpoint, también SIN sesión: al cerrar sesión (o si caduca) el
-- navegador desvincula su endpoint para no seguir recibiendo los avisos de
-- la última cuenta. El endpoint es una URL larga e impredecible que solo
-- conoce ese navegador, así que funciona como su propia credencial.
create or replace function public.unregister_push_subscription(p_endpoint text)
returns void
language sql
security definer
set search_path = public
as $$
  delete from public.push_subscriptions where endpoint = p_endpoint;
$$;

revoke all on function public.unregister_push_subscription(text) from public;
grant execute on function public.unregister_push_subscription(text) to anon, authenticated;


-- ─── 2. Tipos nuevos ────────────────────────────────────────────────────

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
      'buddy_live'
    )
  );

-- "Tu buddy está patinando ahora": avisa a sus buddies aceptados cuando
-- empieza una sesión en vivo. Como mucho un aviso por buddy cada 2 horas,
-- para que terminar y volver a empezar la sesión no sea spam.
create or replace function public.notify_buddy_live()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_username text;
  v_display_name text;
begin
  select username, display_name into v_username, v_display_name
  from public.profiles where id = new.user_id;

  insert into public.notifications (user_id, type, payload)
  select
    b.buddy_id,
    'buddy_live',
    jsonb_build_object(
      'fromUserId', new.user_id,
      'fromUsername', coalesce(v_username, ''),
      'fromDisplayName', v_display_name,
      'message', new.message
    )
  from (
    select case when br.requester_id = new.user_id then br.addressee_id else br.requester_id end as buddy_id
    from public.buddy_requests br
    where br.status = 'accepted'
      and (br.requester_id = new.user_id or br.addressee_id = new.user_id)
  ) b
  where not exists (
    select 1 from public.notifications n
    where n.user_id = b.buddy_id
      and n.type = 'buddy_live'
      and n.payload ->> 'fromUserId' = new.user_id::text
      and n.created_at > now() - interval '2 hours'
  );

  return new;
end;
$$;

drop trigger if exists trg_notify_buddy_live on public.live_sessions;
create trigger trg_notify_buddy_live
  after insert on public.live_sessions
  for each row
  execute function public.notify_buddy_live();


-- ─── 3. Envío del push ──────────────────────────────────────────────────

-- Trigger por sentencia: un INSERT de N filas (p. ej. avisar a 30 buddies
-- de una randonnée nueva) hace UNA sola llamada HTTP con todos los ids.
-- pg_net encola la petición y la envía tras el commit, sin bloquear.
-- Cualquier fallo se traga con un warning: el push es secundario y nunca
-- debe impedir que se guarde la notificación.
create or replace function public.dispatch_push_notifications()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_url text;
  v_secret text;
  v_ids jsonb;
begin
  select jsonb_agg(id) into v_ids from inserted;
  if v_ids is null then
    return null;
  end if;

  begin
    select decrypted_secret into v_url from vault.decrypted_secrets where name = 'push_dispatch_url' limit 1;
    select decrypted_secret into v_secret from vault.decrypted_secrets where name = 'push_dispatch_secret' limit 1;
    if v_url is null or v_secret is null then
      return null;
    end if;

    perform net.http_post(
      url := v_url,
      body := jsonb_build_object('ids', v_ids),
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'Authorization', 'Bearer ' || v_secret
      ),
      timeout_milliseconds := 10000
    );
  exception when others then
    raise warning 'No se pudo encolar el push: %', sqlerrm;
  end;

  return null;
end;
$$;

drop trigger if exists trg_dispatch_push_notifications on public.notifications;
create trigger trg_dispatch_push_notifications
  after insert on public.notifications
  referencing new table as inserted
  for each statement
  execute function public.dispatch_push_notifications();

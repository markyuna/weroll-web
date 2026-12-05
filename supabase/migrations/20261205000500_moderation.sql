-- Moderación: rol de administrador de la app + denuncias de contenido.
--
--   - app_admins: quién modera. Sin policies de escritura: solo se gestiona
--     desde el SQL editor / service_role (nadie puede auto-nombrarse admin).
--       insert into public.app_admins (user_id)
--       select id from public.profiles where username = 'mi_usuario';
--   - is_app_admin(): SECURITY DEFINER para que RLS y la app pregunten
--     "¿el usuario actual es admin?" sin exponer la tabla.
--   - content_reports: denuncias de perfiles, actividades, eventos y grupos.
--     El denunciante solo ve las suyas; los admins ven y revisan todas.
--     Un trigger fija los campos de revisión, valida el objetivo (existe,
--     es visible para quien denuncia y no es suyo) y limita a 10/hora.
--   - contact_messages.handled_at/handled_by: marcar mensajes atendidos
--     desde el panel (se leen y escriben con service_role tras comprobar
--     is_app_admin en el servidor).

-- ---------------------------------------------------------------------------
-- Administradores
-- ---------------------------------------------------------------------------
create table if not exists public.app_admins (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now()
);

alter table public.app_admins enable row level security;

create policy "Veo si yo soy admin"
  on public.app_admins for select to authenticated
  using (user_id = auth.uid());

create or replace function public.is_app_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.app_admins where user_id = auth.uid());
$$;

revoke execute on function public.is_app_admin() from public, anon;
grant execute on function public.is_app_admin() to authenticated;

-- ---------------------------------------------------------------------------
-- Denuncias
-- ---------------------------------------------------------------------------
create table if not exists public.content_reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references public.profiles (id) on delete cascade,
  target_type text not null check (target_type in ('profile', 'activity', 'event', 'group')),
  target_id uuid not null,
  reason text not null check (reason in ('spam', 'inappropriate', 'harassment', 'fake', 'other')),
  details text check (char_length(details) <= 500),
  status text not null default 'open' check (status in ('open', 'resolved', 'dismissed')),
  resolution_note text check (char_length(resolution_note) <= 500),
  -- Qué hizo el moderador al cerrarla (null = nada sobre el contenido).
  action_taken text check (action_taken in ('content_removed', 'profile_cleared')),
  reviewed_by uuid references public.profiles (id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);

-- Una denuncia abierta por persona y objetivo (repetirla no suma nada).
create unique index if not exists content_reports_one_open_per_reporter
  on public.content_reports (reporter_id, target_type, target_id)
  where status = 'open';

create index if not exists content_reports_status_created_idx
  on public.content_reports (status, created_at desc);

create index if not exists content_reports_target_idx
  on public.content_reports (target_type, target_id);

create index if not exists content_reports_reporter_created_idx
  on public.content_reports (reporter_id, created_at desc);

alter table public.content_reports enable row level security;

create policy "Veo mis denuncias y los admins todas"
  on public.content_reports for select to authenticated
  using (reporter_id = auth.uid() or public.is_app_admin());

create policy "Denuncio en mi nombre"
  on public.content_reports for insert to authenticated
  with check (reporter_id = auth.uid());

create policy "Los admins revisan denuncias"
  on public.content_reports for update to authenticated
  using (public.is_app_admin())
  with check (public.is_app_admin());

-- SECURITY INVOKER a propósito: las comprobaciones de objetivo pasan por
-- RLS del denunciante, así no se puede sondear si existe una actividad
-- privada ajena denunciándola.
create or replace function public.validate_content_report()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_recent integer;
  v_ok boolean;
begin
  if tg_op = 'INSERT' then
    -- Los campos de revisión nunca los pone quien denuncia.
    new.status := 'open';
    new.resolution_note := null;
    new.action_taken := null;
    new.reviewed_by := null;
    new.reviewed_at := null;
    new.created_at := now();
    new.details := nullif(btrim(new.details), '');

    -- service_role (sin auth.uid) puede insertar sin estas reglas.
    if v_uid is null then
      return new;
    end if;

    select count(*) into v_recent
    from public.content_reports
    where reporter_id = v_uid
      and created_at > now() - interval '1 hour';
    if v_recent >= 10 then
      raise exception 'report_rate_limited' using errcode = 'P0001';
    end if;

    v_ok := case new.target_type
      when 'profile' then exists (
        select 1 from public.profiles where id = new.target_id and id <> v_uid)
      when 'activity' then exists (
        select 1 from public.activities
        where id = new.target_id and visibility = 'public' and user_id <> v_uid)
      when 'event' then exists (
        select 1 from public.events where id = new.target_id and organizer_id <> v_uid)
      when 'group' then exists (
        select 1 from public.groups where id = new.target_id and created_by <> v_uid)
      else false
    end;
    if not v_ok then
      raise exception 'report_invalid_target' using errcode = 'P0001';
    end if;

    return new;
  end if;

  -- UPDATE: solo cambia el estado de revisión; el contenido de la denuncia
  -- es inmutable.
  if new.reporter_id is distinct from old.reporter_id
     or new.target_type is distinct from old.target_type
     or new.target_id is distinct from old.target_id
     or new.reason is distinct from old.reason
     or new.details is distinct from old.details
     or new.created_at is distinct from old.created_at then
    raise exception 'report_immutable' using errcode = 'P0001';
  end if;

  if new.status is distinct from old.status then
    if new.status = 'open' then
      new.reviewed_by := null;
      new.reviewed_at := null;
    else
      new.reviewed_by := coalesce(v_uid, new.reviewed_by);
      new.reviewed_at := now();
    end if;
  else
    new.reviewed_by := old.reviewed_by;
    new.reviewed_at := old.reviewed_at;
  end if;

  return new;
end;
$$;

drop trigger if exists validate_content_report on public.content_reports;
create trigger validate_content_report
  before insert or update on public.content_reports
  for each row execute function public.validate_content_report();

-- ---------------------------------------------------------------------------
-- Mensajes de contacto atendidos
-- ---------------------------------------------------------------------------
alter table public.contact_messages
  add column if not exists handled_at timestamptz,
  add column if not exists handled_by uuid references public.profiles (id) on delete set null;

create index if not exists contact_messages_pending_idx
  on public.contact_messages (created_at desc)
  where handled_at is null;

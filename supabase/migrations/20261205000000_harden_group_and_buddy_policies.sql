-- Cierra dos huecos de RLS detectados en la revisión de diciembre 2026.
--
-- 1) group_members: la policy de INSERT solo comprobaba profile_id, así que
--    cualquier usuario podía unirse a CUALQUIER grupo con role = 'admin'
--    (el rol lo manda el cliente) y, con eso, editar el grupo gracias a la
--    policy "Un admin del grupo puede editarlo". Ahora solo se puede entrar
--    como 'member', salvo el creador del grupo, que se añade como 'admin'
--    al crearlo (app/[locale]/grupos/nuevo/actions.ts).
--
-- 2) buddy_requests: la policy de UPDATE permitía al requester poner su
--    propia solicitud en 'accepted' (amistad sin consentimiento), y la de
--    INSERT permitía crearla directamente como 'accepted'. Ahora:
--      - INSERT solo con status = 'pending'.
--      - Un trigger valida las transiciones de UPDATE:
--          pending  -> accepted/declined  solo el addressee, sin tocar el par
--          declined -> pending            quien reenvía pasa a ser requester
--                                         (mismo par de usuarios)
--      - El par de usuarios nunca puede cambiar.
--    Las Server Actions de app/[locale]/buddies/actions.ts ya siguen este
--    flujo, así que no requieren cambios.
--
-- Nota: groups/group_members se crearon fuera de las migraciones del repo.
-- Antes de aplicar, confirma el nombre real de la policy con:
--   select policyname from pg_policies where tablename = 'group_members';
-- Si difiere, bórrala también: las policies permisivas se combinan con OR y
-- la antigua seguiría dejando pasar el role = 'admin'.

-- 1) group_members ---------------------------------------------------------
drop policy if exists "Un usuario puede unirse a un grupo" on public.group_members;

create policy "Un usuario puede unirse a un grupo"
  on public.group_members for insert
  with check (
    auth.uid() = profile_id
    and (
      role = 'member'
      or exists (
        select 1
        from public.groups g
        where g.id = group_members.group_id
          and g.created_by = auth.uid()
      )
    )
  );

-- 2) buddy_requests --------------------------------------------------------
drop policy if exists "Un usuario crea una solicitud como requester" on public.buddy_requests;

create policy "Un usuario crea una solicitud como requester"
  on public.buddy_requests for insert
  with check (auth.uid() = requester_id and status = 'pending');

create or replace function public.enforce_buddy_request_transition()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
begin
  -- Sin usuario autenticado (service role / SQL editor): sin restricciones.
  if uid is null then
    return new;
  end if;

  if least(new.requester_id, new.addressee_id) <> least(old.requester_id, old.addressee_id)
    or greatest(new.requester_id, new.addressee_id) <> greatest(old.requester_id, old.addressee_id)
  then
    raise exception 'No se puede cambiar el par de usuarios de una solicitud de buddy'
      using errcode = '42501';
  end if;

  -- Aceptar o rechazar: solo el destinatario, sin intercambiar roles.
  if old.status = 'pending' and new.status in ('accepted', 'declined') then
    if uid <> old.addressee_id
      or new.requester_id <> old.requester_id
      or new.addressee_id <> old.addressee_id
    then
      raise exception 'Solo el destinatario puede responder la solicitud de buddy'
        using errcode = '42501';
    end if;
    return new;
  end if;

  -- Reenviar tras un rechazo: quien reenvía queda como requester.
  if old.status = 'declined' and new.status = 'pending' then
    if new.requester_id <> uid then
      raise exception 'Quien reenvía la solicitud debe ser el requester'
        using errcode = '42501';
    end if;
    return new;
  end if;

  -- Cualquier otra actualización que no cambie estado ni roles es inocua.
  if new.status = old.status
    and new.requester_id = old.requester_id
    and new.addressee_id = old.addressee_id
  then
    return new;
  end if;

  raise exception 'Transición de solicitud de buddy no permitida (% -> %)', old.status, new.status
    using errcode = '42501';
end;
$$;

drop trigger if exists trg_enforce_buddy_request_transition on public.buddy_requests;
create trigger trg_enforce_buddy_request_transition
  before update on public.buddy_requests
  for each row
  execute function public.enforce_buddy_request_transition();

-- Protección anti-spam del formulario de contacto.
--
-- La policy de INSERT es `with check (true)` (cualquiera, incluso anónimo,
-- puede enviar), y cada envío desde la web dispara un email de confirmación
-- a la dirección indicada. Sin límites, un bot podía llenar la tabla y usar
-- el formulario para mandar emails a terceros.
--
-- 1) Longitudes máximas (iguales a CONTACT_LIMITS en lib/contact-form.ts).
--    NOT VALID: no se revisan las filas antiguas, solo las nuevas.
-- 2) ip_hash: HMAC de la IP calculado en la Server Action (nunca la IP en
--    claro), para limitar por origen.
-- 3) Trigger de límite de envíos: máx. 3 por email y 5 por ip_hash en la
--    última hora. Va en la base (y no solo en la Server Action) porque la
--    anon key permite insertar directamente vía la API REST de Supabase.
--    Lanza 'contact_rate_limited', que la Server Action traduce.
--
-- IMPORTANTE: aplicar esta migración ANTES de desplegar el código que
-- envía ip_hash, o el insert fallará por columna inexistente.

alter table public.contact_messages
  add column if not exists ip_hash text;

alter table public.contact_messages
  drop constraint if exists contact_messages_lengths_check;

alter table public.contact_messages
  add constraint contact_messages_lengths_check check (
    char_length(name) <= 80
    and char_length(email) <= 254
    and (phone is null or char_length(phone) <= 30)
    and char_length(weroll_nickname) <= 40
    and char_length(subject) <= 120
    and char_length(message) <= 5000
    and (ip_hash is null or char_length(ip_hash) <= 128)
  ) not valid;

create index if not exists contact_messages_email_created_idx
  on public.contact_messages (lower(email), created_at desc);

create index if not exists contact_messages_ip_hash_created_idx
  on public.contact_messages (ip_hash, created_at desc)
  where ip_hash is not null;

-- SECURITY DEFINER: quien inserta (anon) no tiene SELECT sobre la tabla, y
-- el trigger necesita contar los envíos recientes.
create or replace function public.enforce_contact_rate_limit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (
    select count(*)
    from public.contact_messages
    where lower(email) = lower(new.email)
      and created_at > now() - interval '1 hour'
  ) >= 3 then
    raise exception 'contact_rate_limited';
  end if;

  if new.ip_hash is not null and (
    select count(*)
    from public.contact_messages
    where ip_hash = new.ip_hash
      and created_at > now() - interval '1 hour'
  ) >= 5 then
    raise exception 'contact_rate_limited';
  end if;

  -- created_at siempre lo pone el servidor: si el cliente pudiera fijarlo
  -- en el pasado, sus filas no contarían para el límite.
  new.created_at := now();
  return new;
end;
$$;

revoke execute on function public.enforce_contact_rate_limit() from public, anon, authenticated;

drop trigger if exists trg_enforce_contact_rate_limit on public.contact_messages;
create trigger trg_enforce_contact_rate_limit
  before insert on public.contact_messages
  for each row
  execute function public.enforce_contact_rate_limit();

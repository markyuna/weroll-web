-- Ajustes del chat tras revisar los avisos de Supabase (Database Advisors).
-- No cambia quién puede ver o hacer qué: solo rendimiento y permisos de
-- funciones internas.
--
-- 1. Las policies de 20261220000000 llamaban a auth.uid() directamente, y
--    Postgres lo reevaluaba por cada fila. Envuelto en (select auth.uid()) se
--    calcula una vez por consulta (aviso auth_rls_initplan). Se usa ALTER
--    POLICY: mismo nombre y misma lógica, solo cambia la expresión.
-- 2. Índice para messages.sender_id (aviso unindexed_foreign_keys): lo usa el
--    borrado en cascada al eliminar un perfil.
-- 3. Las funciones de trigger no deben poder llamarse por la API. Postgres ya
--    impide llamarlas fuera de un trigger, y el permiso EXECUTE solo se
--    comprueba al crear el trigger, no al dispararse, así que quitarlo no
--    afecta a los triggers (aviso anon_security_definer_function_executable).

-- ─── 1. Policies ─────────────────────────────────────────────────────────

alter policy "Cada uno ve las conversaciones a las que tiene acceso"
  on public.conversations
  using (
    (kind = 'direct' and (select auth.uid()) in (user_a, user_b))
    or (kind = 'event' and public.is_event_participant(event_id))
  );

alter policy "Un participante escribe como sí mismo"
  on public.messages
  with check (
    sender_id = (select auth.uid())
    and public.can_send_to_conversation(conversation_id)
  );

alter policy "Cada uno ve hasta dónde ha leído"
  on public.conversation_reads
  using (user_id = (select auth.uid()));

alter policy "Cada uno ve sus propios ajustes sociales"
  on public.social_settings
  using (user_id = (select auth.uid()));

alter policy "Cada uno crea sus propios ajustes sociales"
  on public.social_settings
  with check (user_id = (select auth.uid()));

alter policy "Cada uno edita sus propios ajustes sociales"
  on public.social_settings
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

alter policy "Mi ubicación y la de mis buddies que la comparten"
  on public.friend_locations
  using (
    user_id = (select auth.uid())
    or (
      updated_at > now() - interval '12 hours'
      and public.is_sharing_location(user_id)
      and public.is_buddy(user_id)
    )
  );

alter policy "Publico mi ubicación si la comparto"
  on public.friend_locations
  with check (
    user_id = (select auth.uid())
    and public.is_sharing_location((select auth.uid()))
  );

alter policy "Actualizo mi ubicación si la comparto"
  on public.friend_locations
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and public.is_sharing_location((select auth.uid()))
  );

alter policy "Borro mi ubicación"
  on public.friend_locations
  using (user_id = (select auth.uid()));

-- ─── 2. Índice ───────────────────────────────────────────────────────────

create index if not exists messages_sender_id_idx
  on public.messages (sender_id);

-- ─── 3. Funciones de trigger fuera de la API ─────────────────────────────

revoke all on function public.set_message_created_at() from public, anon, authenticated;
revoke all on function public.after_message_insert() from public, anon, authenticated;
revoke all on function public.set_friend_location_updated_at() from public, anon, authenticated;

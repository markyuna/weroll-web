# Migraciones de la base de datos

Guía rápida para no perderse en `supabase/migrations/`.

## Estado actual

Aplicadas en producción hasta `20261220000000_chat_presence_locations.sql`
(19 de diciembre de 2026). Falta una: ver
[Pendientes de aplicar](#pendientes-de-aplicar).

Cuando se añada una migración nueva, se apunta abajo en
[Pendientes de aplicar](#pendientes-de-aplicar) y se quita de ahí una vez
aplicada.

## ¿Por qué no se borran las antiguas?

Ya están aplicadas, pero son la **receta completa de la base**: con ellas se
puede crear desde cero una base de pruebas, un entorno nuevo o recuperar el
esquema si hiciera falta. Borrarlas no cambia la base real, pero el repo
perdería esa receta. Por eso se quedan, y esta guía dice qué hace cada una.

Reglas:

- **No renombrar, editar ni borrar** una migración ya aplicada. Si algo hay
  que cambiar, se hace con una migración nueva.
- Se aplican **en orden** (el nombre empieza por fecha y hora).
- `spots`, `events`, `groups` y `group_members` se crearon originalmente
  fuera de estas migraciones: antes de cambiar sus policies, comprueba los
  nombres reales con `select policyname from pg_policies where tablename = '…';`.

## Cómo aplicar una migración nueva

1. En Supabase: **SQL Editor → New query**.
2. Pega el contenido completo del archivo `.sql` y pulsa **Run**.
3. Si da error, para y revisa el mensaje antes de seguir con la siguiente.
4. Quítala de [Pendientes de aplicar](#pendientes-de-aplicar).

(Con la CLI, `supabase db push` solo sirve si el historial de migraciones del
proyecto está al día. Aquí varias se aplicaron a mano desde el editor, así
que el método recomendado es el SQL Editor.)

## Pendientes de aplicar

- `20261221000000_chat_advisor_fixes.sql` — corrige los avisos de Supabase
  sobre el chat (rendimiento de las policies, índice de `messages.sender_id`
  y permisos de las funciones de trigger). No cambia quién ve qué; se puede
  aplicar en cualquier momento y volver a ejecutar sin problema.

## Secretos del push en Vault

`20261219000000_push_notifications.sql` (aplicada, con sus dos secretos ya
guardados en producción) lee de Vault la URL y el secreto del webhook. En un
entorno nuevo, tras aplicarla, guárdalos una sola vez con los valores reales;
el secreto debe coincidir con la variable `PUSH_DISPATCH_SECRET` del deploy:

```sql
select vault.create_secret('https://TU-DOMINIO/api/push/dispatch', 'push_dispatch_url');
select vault.create_secret('el-mismo-valor-que-PUSH_DISPATCH_SECRET', 'push_dispatch_secret');
```

Para cambiarlos después: `select vault.update_secret(id, 'nuevo valor')`
con el `id` de `select id, name from vault.secrets;`.

## Qué hace cada migración

### Base (julio 2026)

| Archivo | Qué hace |
| --- | --- |
| `20260718000000_create_profiles.sql` | Perfiles públicos (uno por usuario). |
| `20260718000100_create_events.sql` | Spots, eventos (randonnées) y asistencia (`event_attendees`). |
| `20260718000200_add_delete_policies.sql` | Permite borrar tus propios spots y tu perfil. |
| `20260718000300_add_route_polyline.sql` | Trazado de la ruta del evento y spot de pausa. |
| `20260718000400_create_groups.sql` | Grupos y miembros (documenta tablas creadas fuera del repo). |
| `20260718000500_add_skate_style.sql` | Estilo de patinaje en el perfil. |
| `20260718000600_create_spot_reports.sql` | Avisos de estado de spots (mojado, obras…). |
| `20260719000000_add_gamification.sql` | XP y badges. |
| `20260719020000_create_notifications.sql` | Notificaciones cuando un evento cambia o se cancela. |
| `20260719030000_backfill_gamification.sql` | Rellena XP y badges de datos anteriores (una sola vez). |
| `20260719040000_add_recurring_events.sql` | Eventos recurrentes. |
| `20260719050000_add_buddy_match_checks.sql` | Validaciones de nivel y tipo de patín para Buddy Match. |
| `20260719060000_add_avatar_storage.sql` | Fotos de perfil (bucket `avatars`). |
| `20260719070000_add_live_sessions.sql` | "Roll with me": sesiones en vivo en el mapa. |
| `20260719080000_extend_gamification.sql` | Más badges, XP por sesión en vivo, ocultarse de rankings. |
| `20260722000000_add_event_coordinates.sql` | Eventos con punto en el mapa sin spot. |
| `20260722000100_add_instagram_handle_to_profiles.sql` | Usuario de Instagram en el perfil. |
| `20260722000200_create_buddy_requests.sql` | Solicitudes de buddy. |
| `20260722000300_add_group_invite_notification.sql` | Notificación de invitación a grupo. |
| `20260722000400_add_left_notifications.sql` | Aviso cuando alguien sale de un evento o grupo. |
| `20260722000500_create_invitations.sql` | Invitaciones a eventos y grupos. |
| `20260722000600_create_event_stories.sql` | Historias de evento (caducan en 1 h). |
| `20260722000700_schedule_story_cleanup.sql` | Limpieza automática de historias caducadas (pg_cron). |
| `20260722000800_add_event_story_notification.sql` | Notificación cuando alguien publica una historia. |
| `20260722000900_create_contact_messages.sql` | Mensajes del formulario de contacto. |
| `20260802000000_create_activities.sql` | Actividades con GPS (distancia, ritmo, ruta). |

### Revisión de diciembre 2026

| Archivo | Qué hace |
| --- | --- |
| `20261205000000_harden_group_and_buddy_policies.sql` | Seguridad: nadie se hace admin de un grupo ajeno ni acepta su propia solicitud de buddy. |
| `20261205000100_harden_contact_messages.sql` | Anti-spam del formulario de contacto (límite de envíos). |
| `20261205000200_add_km_xp.sql` | XP por kilómetros patinados y badges Rodador / Incansable. |
| `20261205000300_weekly_km_ranking.sql` | Ranking semanal de km en `/retos`. |
| `20261205000400_activity_kudos.sql` | Kudos en actividades públicas y su notificación. |
| `20261205000500_moderation.sql` | Panel de moderación: admins, denuncias, contacto atendido. |
| `20261206000000_event_qr_checkin.sql` | Check-in con QR en eventos, XP y badge Habitual. |

### Diciembre 2026: app instalable (PWA)

| Archivo | Qué hace |
| --- | --- |
| `20261219000000_push_notifications.sql` | Suscripciones Web Push, avisos "randonnée nueva" y "buddy patinando ahora", y envío del push (pg_net → `/api/push/dispatch`) por cada notificación. |

### Diciembre 2026: chat y amigos en directo

| Archivo | Qué hace |
| --- | --- |
| `20261220000000_chat_presence_locations.sql` | (Aplicada el 19 de diciembre de 2026.) Chat directo entre buddies y chat por randonnée (`conversations`, `messages`, `conversation_reads`, aviso `chat_message`), estado en línea (`user_presence`, `get_presence`) y ubicación exacta para los buddies con botón de ocultar (`social_settings`, `friend_locations`). |
| `20261221000000_chat_advisor_fixes.sql` | Ajustes tras los avisos de Supabase: las policies del chat usan `(select auth.uid())` para evaluarlo una vez por consulta, índice en `messages.sender_id` y las funciones de trigger dejan de poder llamarse por la API. |

## Administradores de moderación

Se nombran a mano desde el SQL Editor:

```sql
insert into public.app_admins (user_id)
select id from public.profiles where username = 'tu_usuario';
```

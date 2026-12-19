# WeRoll

Comunidad de patinaje: eventos y rutas, spots, grupos, buddies, retos con XP y
badges, sesiones en vivo ("Roll with me"), tracking de actividades por GPS y
chat (con buddies y por randonnée) con estado en línea y mapa de amigos en
directo.

Stack: Next.js 16 (App Router) · React 19 · TypeScript · Tailwind CSS 4 ·
Supabase (auth, Postgres con RLS, Storage, Realtime) · next-intl (es/en/fr) ·
Leaflet · Resend.

## Puesta en marcha

1. Instala dependencias:

   ```bash
   npm ci
   ```

2. Copia `.env.local.example` a `.env.local` y rellena las claves de Supabase y
   Resend.

3. Aplica las migraciones de `supabase/migrations/` al proyecto de Supabase
   en orden, pegando cada archivo en el SQL Editor de Supabase. Qué hace cada
   una, cuáles están aplicadas y cuáles faltan: [`supabase/README.md`](supabase/README.md).

4. (Opcional) Nombra a un administrador para el panel `/moderacion`
   (denuncias y mensajes de contacto) desde el SQL editor de Supabase:

   ```sql
   insert into public.app_admins (user_id)
   select id from public.profiles where username = 'tu_usuario';
   ```

5. (Opcional) Notificaciones push en el móvil: ver
   [App instalable y notificaciones push](#app-instalable-y-notificaciones-push).

6. Arranca el servidor de desarrollo:

   ```bash
   npm run dev
   ```

## App instalable y notificaciones push

WeRoll es una PWA: se puede añadir a la pantalla de inicio del móvil y abrir
como una app (Android: botón "Instalar" del banner; iPhone/iPad: Compartir →
"Añadir a pantalla de inicio"). Una vez instalada, cada usuario activa los
avisos push desde el banner o desde `/notificaciones`. Toda fila nueva en
`notifications` se envía también como push a sus dispositivos, incluidas las
nuevas "randonnée creada por un buddy o en tu grupo" y "tu buddy está
patinando ahora" (Roll with me).

Cómo fluye: `insert into notifications` → trigger SQL → `pg_net` hace POST a
`/api/push/dispatch` → `web-push` envía a cada suscripción (`push_subscriptions`)
→ `public/sw.js` muestra la notificación y, al tocarla, abre la página y la
marca como leída.

Para activarlo en un entorno:

1. Genera las claves VAPID una sola vez: `npx web-push generate-vapid-keys`.
2. En el deploy (y en `.env.local`), define `NEXT_PUBLIC_VAPID_PUBLIC_KEY`,
   `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` y `PUSH_DISPATCH_SECRET` (ver
   `.env.local.example`).
3. Aplica `supabase/migrations/20261219000000_push_notifications.sql` y guarda
   en Vault la URL del webhook y el mismo secreto (instrucciones en
   [`supabase/README.md`](supabase/README.md#secretos-del-push-en-vault)).

Notas: requiere HTTPS (en local, `next dev --experimental-https` con
`NEXT_PUBLIC_ENABLE_SW_IN_DEV=1`). En iOS el push solo funciona con la app
añadida a la pantalla de inicio (iOS 16.4 o posterior).

## Iniciar sesión con Google

`/login` y `/registro` tienen un botón "Continuar con Google" (OAuth de
Supabase). Google vuelve a `/api/auth/callback`, que crea la sesión y, la
primera vez, la fila en `profiles` (username generado a partir del email,
nombre y foto de Google) y manda al usuario a `/bienvenida`. No necesita
variables de entorno en la app; se configura en Google y en Supabase:

1. **Google Cloud Console** → APIs y servicios → Pantalla de consentimiento
   OAuth (tipo "Externo", con el nombre y logo de WeRoll), y luego
   Credenciales → Crear credenciales → ID de cliente OAuth → "Aplicación web".
   - Orígenes de JavaScript autorizados: la URL del sitio (y
     `http://localhost:3001` en desarrollo).
   - URI de redireccionamiento autorizados:
     `https://TU-PROYECTO.supabase.co/auth/v1/callback` (la URL de callback
     que muestra Supabase en el paso 2).
2. **Supabase** → Authentication → Sign In / Providers → Google: actívalo y
   pega el Client ID y el Client Secret.
3. **Supabase** → Authentication → URL Configuration → Redirect URLs: añade
   `https://TU-DOMINIO/api/auth/callback` y
   `http://localhost:3001/api/auth/callback`. Sin esto Supabase devuelve al
   usuario a la Site URL en vez de al callback.

Si un usuario ya tenía cuenta con email y contraseña y entra con Google con el
mismo email (verificado), Supabase vincula ambas identidades a la misma cuenta.

## Scripts

- `npm run dev` — servidor de desarrollo (Turbopack)
- `npm run build` / `npm start` — build y servidor de producción
- `npm run lint` — ESLint
- `npx tsx scripts/seed-demo-users.ts [--apply]` — usuarios de demo (sin `--apply` es dry-run; solo para demo/staging)

Más detalles de arquitectura en [`CLAUDE.md`](./CLAUDE.md).

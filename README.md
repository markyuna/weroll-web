# WeRoll

Comunidad de patinaje: eventos y rutas, spots, grupos, buddies, retos con XP y
badges, sesiones en vivo ("Roll with me") y tracking de actividades por GPS.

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

5. Arranca el servidor de desarrollo:

   ```bash
   npm run dev
   ```

## Scripts

- `npm run dev` — servidor de desarrollo (Turbopack)
- `npm run build` / `npm start` — build y servidor de producción
- `npm run lint` — ESLint
- `npx tsx scripts/seed-demo-users.ts [--apply]` — usuarios de demo (sin `--apply` es dry-run; solo para demo/staging)

Más detalles de arquitectura en [`CLAUDE.md`](./CLAUDE.md).

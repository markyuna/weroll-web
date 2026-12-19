# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

@AGENTS.md

## Commands

- `npm run dev` — start the dev server (Turbopack, on by default in Next 16)
- `npm run build` — production build (Turbopack by default; fails if a custom Webpack config is present without `--webpack`)
- `npm start` — run the production build
- `npm run lint` — ESLint via flat config (`eslint.config.mjs`); `next lint` was removed in Next 16, so this is the only lint entry point
- No test suite is configured yet.

## Architecture

- Next.js 16.5.0 App Router, React 19.3, TypeScript (strict), Tailwind CSS 4.
- **i18n**: `next-intl` with locales `es` (default), `en`, `fr` (`i18n/routing.ts`). Every page lives under `app/[locale]/`; translations in `messages/{es,en,fr}.json`. Use `Link`/`redirect` from `@/i18n/navigation`, not `next/link`/`next/navigation`.
- **`proxy.ts`** combines next-intl locale routing with the Supabase session refresh (only one proxy file is allowed).
- **Supabase** (`@supabase/ssr`): `lib/supabase/server.ts` (Server Components/Actions/Route Handlers), `lib/supabase/client.ts` (browser), `lib/supabase/admin.ts` (service role, bypasses RLS — server-only, used for cross-user notifications). Authorization relies on RLS; Server Actions also re-check ownership.
- **Schema**: `supabase/migrations/` — profiles, spots, events (+ recurrence, attendees, stories, QR check-in: `checked_in` only changes through SECURITY DEFINER rpcs), groups, buddy_requests, invitations, notifications, gamification (xp_events/badges via SECURITY DEFINER triggers), live_sessions (Realtime), activities (GPS tracking, kudos), contact_messages, moderation (app_admins + `is_app_admin()`, content_reports), chat (conversations direct/event + messages + conversation_reads; created only via `get_or_create_*_conversation` rpcs), presence (`user_presence` heartbeat + `get_presence`) and live buddy locations (`friend_locations`, gated by `social_settings.share_location`; hiding deletes the row). App admins are seeded by hand in SQL (`insert into app_admins`); the `/moderacion` panel 404s for everyone else. `spots`, `events`, `groups` and `group_members` were originally created outside the migrations, so verify policy names in the real DB before altering them.
- **Domain logic** in `lib/*.ts`; UI in `components/` (Leaflet maps are loaded client-only through `*-loader.tsx` wrappers).
- **Email**: Resend (`lib/notify-*.ts`), best-effort — failures are logged, never thrown.
- `@/*` resolves to the repo root (see `tsconfig.json` `paths`). Env vars are documented in `.env.local.example`.

## Working in this Next.js version

This project pins Next.js 16.5.0, which has real breaking changes relative to older Next.js versions (and likely relative to training data). Full docs are vendored at `node_modules/next/dist/docs/` — check there before assuming an API works as remembered. Notable differences from Next 15 and earlier:

- **`middleware.ts` → `proxy.ts`**: the file convention and exported function are renamed to `proxy`. The `edge` runtime is not supported in `proxy` (it's `nodejs`-only); config flags like `skipMiddlewareUrlNormalize` are renamed too (`skipProxyUrlNormalize`).
- **Turbopack is the default** bundler for both `next dev` and `next build`; the `--turbopack` flag is no longer needed. Top-level `turbopack` config replaces `experimental.turbopack`.
- **`next lint` is removed**; the `eslint` key in `next.config.ts` is also gone. Lint via the ESLint CLI directly.
- Request-time APIs (`cookies()`, `headers()`, `draftMode()`, `params`, `searchParams`) are **async-only** now — the temporary sync compatibility from Next 15 is gone.
- `revalidateTag(tag)` requires a second `cacheLife` profile argument, e.g. `revalidateTag('posts', 'max')`. Use `updateTag` (Server Actions only) for read-your-writes semantics instead of forcing immediate revalidation.
- PPR/`experimental_ppr`, `experimental.dynamicIO`, and `experimental.useCache` are removed — use the top-level `cacheComponents` config flag instead.
- Parallel route slots (`@slot`) now require an explicit `default.js`, or the build fails.
- `serverRuntimeConfig`/`publicRuntimeConfig` are removed — use environment variables (`NEXT_PUBLIC_*` for client-exposed values) instead.

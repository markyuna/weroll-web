"use client";
// Archivo: components/bottom-tab-bar.tsx
// Client component: barra de pestañas inferior en móvil (< md), estilo app
// nativa. Con sesión: Inicio, Eventos, botón central "Rodar" (empezar una
// actividad), Spots y Perfil (con tu avatar). Sin sesión: Inicio, Eventos,
// Spots, Grupos y Entrar. El resto de secciones siguen en la hamburguesa
// del header. Se oculta dentro de una conversación (/chat/[id]), cuyo campo
// de escribir vive abajo del todo.
import { useTranslations } from "next-intl";
import { Link, usePathname } from "@/i18n/navigation";
import { Avatar } from "./avatar";

type IconProps = { active: boolean };

function isActive(pathname: string, href: string, exact = false): boolean {
  if (exact || href === "/") return pathname === href;
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function BottomTabBar({
  signedIn,
  username,
  avatarUrl,
}: {
  signedIn: boolean;
  username: string | null;
  avatarUrl: string | null;
}) {
  const t = useTranslations("Header");
  const pathname = usePathname();

  if (/^\/chat\/[^/]+/.test(pathname)) return null;

  const rideActive = isActive(pathname, "/actividades");

  // Dirección del deslizamiento: hacia la izquierda si vas a una pestaña a la
  // derecha de la actual, y al revés (ver .nav-forward/.nav-back).
  const order = signedIn
    ? ["/", "/eventos", "/actividades", "/spots", "/perfil"]
    : ["/", "/eventos", "/spots", "/grupos", "/login"];
  const current = order.findIndex((href) => isActive(pathname, href) || (href === "/login" && isActive(pathname, "/registro")));
  const typesFor = (href: string): string[] => {
    const target = order.indexOf(href);
    if (current < 0 || target < 0 || target === current) return ["page"];
    return [target > current ? "nav-forward" : "nav-back"];
  };

  return (
    <nav
      aria-label={t("tabsLabel")}
      className="tabbar fixed inset-x-0 bottom-0 z-40 md:hidden"
      style={{ viewTransitionName: "tab-bar" }}
    >
      <ul className="mx-auto grid h-16 max-w-md grid-cols-5 items-stretch px-1">
        <Tab href="/" types={typesFor("/")} label={t("home")} active={isActive(pathname, "/")} Icon={HomeIcon} />
        <Tab href="/eventos" types={typesFor("/eventos")} label={t("eventos")} active={isActive(pathname, "/eventos")} Icon={CalendarIcon} />

        {signedIn ? (
          <li className="flex justify-center">
            <Link
              href="/actividades/nueva"
              transitionTypes={typesFor("/actividades")}
              aria-current={rideActive ? "page" : undefined}
              className="group/ride flex flex-col items-center justify-end gap-0.5 pb-1.5"
            >
              <span
                className={`tabbar-fab bg-gradient-live relative -mt-6 flex h-14 w-14 items-center justify-center rounded-full text-zinc-950 transition duration-300 group-hover/ride:-translate-y-0.5 ${
                  rideActive ? "tabbar-fab-active" : ""
                }`}
              >
                <BoltIcon />
              </span>
              <span
                className={`text-[10px] font-semibold tracking-wide transition ${
                  rideActive ? "text-amber-300" : "text-zinc-300"
                }`}
              >
                {t("ride")}
              </span>
            </Link>
          </li>
        ) : (
          <Tab href="/spots" types={typesFor("/spots")} label={t("spots")} active={isActive(pathname, "/spots")} Icon={PinIcon} />
        )}

        {signedIn ? (
          <>
            <Tab href="/spots" types={typesFor("/spots")} label={t("spots")} active={isActive(pathname, "/spots")} Icon={PinIcon} />
            <ProfileTab
              types={typesFor("/perfil")}
              label={t("profileTab")}
              active={isActive(pathname, "/perfil")}
              username={username}
              avatarUrl={avatarUrl}
            />
          </>
        ) : (
          <>
            <Tab href="/grupos" types={typesFor("/grupos")} label={t("grupos")} active={isActive(pathname, "/grupos")} Icon={GroupIcon} />
            <Tab
              href="/login"
              types={typesFor("/login")}
              label={t("loginTab")}
              active={isActive(pathname, "/login") || isActive(pathname, "/registro")}
              Icon={UserIcon}
            />
          </>
        )}
      </ul>
    </nav>
  );
}

function Tab({
  href,
  types,
  label,
  active,
  Icon,
}: {
  href: string;
  types: string[];
  label: string;
  active: boolean;
  Icon: (props: IconProps) => React.ReactNode;
}) {
  return (
    <li className="flex">
      <Link
        href={href}
        transitionTypes={types}
        aria-current={active ? "page" : undefined}
        className={`tabbar-tab group/tab relative flex flex-1 flex-col items-center justify-center gap-1 rounded-2xl transition-colors duration-300 ${
          active ? "text-amber-300" : "text-zinc-400 hover:text-zinc-100"
        }`}
      >
        <span
          aria-hidden
          className={`absolute top-0 h-[3px] rounded-full bg-gradient-to-r from-amber-300 to-orange-500 transition-all duration-500 ${
            active ? "w-6 opacity-100" : "w-0 opacity-0"
          }`}
        />
        <span
          className={`relative flex h-8 w-12 items-center justify-center rounded-full transition-all duration-300 ${
            active ? "bg-amber-400/10 scale-105" : "group-hover/tab:bg-white/5"
          }`}
        >
          <Icon active={active} />
        </span>
        <span className={`text-[10px] leading-none tracking-wide ${active ? "font-semibold" : "font-medium"}`}>
          {label}
        </span>
      </Link>
    </li>
  );
}

function ProfileTab({
  types,
  label,
  active,
  username,
  avatarUrl,
}: {
  types: string[];
  label: string;
  active: boolean;
  username: string | null;
  avatarUrl: string | null;
}) {
  return (
    <li className="flex">
      <Link
        href="/perfil"
        transitionTypes={types}
        aria-current={active ? "page" : undefined}
        className={`tabbar-tab relative flex flex-1 flex-col items-center justify-center gap-1 rounded-2xl transition-colors duration-300 ${
          active ? "text-amber-300" : "text-zinc-400 hover:text-zinc-100"
        }`}
      >
        <span
          aria-hidden
          className={`absolute top-0 h-[3px] rounded-full bg-gradient-to-r from-amber-300 to-orange-500 transition-all duration-500 ${
            active ? "w-6 opacity-100" : "w-0 opacity-0"
          }`}
        />
        <span className="flex h-8 w-12 items-center justify-center">
          <span
            className={`rounded-full p-[2px] transition duration-300 ${
              active ? "bg-gradient-to-br from-amber-300 to-orange-500 scale-105" : "bg-zinc-700"
            }`}
          >
            <Avatar
              username={username ?? "?"}
              avatarUrl={avatarUrl}
              size={22}
              className="ring-2 ring-zinc-950"
            />
          </span>
        </span>
        <span className={`text-[10px] leading-none tracking-wide ${active ? "font-semibold" : "font-medium"}`}>
          {label}
        </span>
      </Link>
    </li>
  );
}

/* Iconos: trazo cuando la pestaña está inactiva, relleno suave si activa. */

function Svg({ children, active }: { children: React.ReactNode; active: boolean }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill={active ? "currentColor" : "none"}
      fillOpacity={active ? 0.18 : undefined}
      stroke="currentColor"
      strokeWidth={active ? 2 : 1.7}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-[22px] w-[22px]"
      aria-hidden
    >
      {children}
    </svg>
  );
}

function HomeIcon({ active }: IconProps) {
  return (
    <Svg active={active}>
      <path d="M3.75 10.5 12 3.75l8.25 6.75V19.5a.75.75 0 0 1-.75.75h-4.5v-5.25h-6v5.25H4.5a.75.75 0 0 1-.75-.75v-9Z" />
    </Svg>
  );
}

function CalendarIcon({ active }: IconProps) {
  return (
    <Svg active={active}>
      <rect x="3.75" y="5.25" width="16.5" height="15" rx="2.25" />
      <path d="M3.75 9.75h16.5M8.25 3v4.5M15.75 3v4.5" />
      <path d="M8.25 13.5h.01M12 13.5h.01M15.75 13.5h.01M8.25 16.5h.01M12 16.5h.01" strokeWidth={2.4} />
    </Svg>
  );
}

function PinIcon({ active }: IconProps) {
  return (
    <Svg active={active}>
      <path d="M12 21s-6.75-5.4-6.75-11.25a6.75 6.75 0 1 1 13.5 0C18.75 15.6 12 21 12 21Z" />
      <circle cx="12" cy="9.75" r="2.25" />
    </Svg>
  );
}

function GroupIcon({ active }: IconProps) {
  return (
    <Svg active={active}>
      <circle cx="9" cy="8.25" r="3" />
      <path d="M3.75 19.5a5.25 5.25 0 0 1 10.5 0" />
      <path d="M15.75 5.4a3 3 0 0 1 0 5.7M17.25 14.4a5.25 5.25 0 0 1 3 4.85" />
    </Svg>
  );
}

function UserIcon({ active }: IconProps) {
  return (
    <Svg active={active}>
      <circle cx="12" cy="8.25" r="3.75" />
      <path d="M4.5 20.25a7.5 7.5 0 0 1 15 0" />
    </Svg>
  );
}

function BoltIcon() {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="h-7 w-7" aria-hidden>
      <path d="M13.5 2.25 4.5 13.5h6l-1.5 8.25 9-11.25h-6l1.5-8.25Z" />
    </svg>
  );
}

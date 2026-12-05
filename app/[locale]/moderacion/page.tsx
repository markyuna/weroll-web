// Archivo: app/[locale]/moderacion/page.tsx
// Server Component: panel de moderación, solo para admins de la app
// (tabla app_admins, comprobada con la rpc is_app_admin). A cualquier otro
// usuario se le responde 404 para no delatar que la página existe.
//   - ?tab=reports (por defecto): denuncias agrupadas por contenido.
//       &status=closed → historial de las últimas revisadas.
//   - ?tab=contact: mensajes del formulario de contacto.
//       &status=handled → los ya atendidos.
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { Link, redirect } from "@/i18n/navigation";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  TARGET_EMOJI,
  countPendingContactMessages,
  getClosedReports,
  getContactMessages,
  getOpenReports,
  getTargetInfos,
  groupReportsByTarget,
  isAppAdmin,
  type ContactMessageRow,
  type ReportGroup,
  type ReportRow,
  type TargetInfo,
} from "@/lib/moderation";
import { formatRelativeTime } from "@/lib/relative-time";
import { PageHeader, AmberChunk } from "@/components/page-header";
import { FilterChip } from "@/components/filter-chip";
import { EmptyState } from "@/components/empty-state";
import { Card } from "@/components/card";
import { ContactHandledToggle, ModerationTargetActions } from "@/components/moderation-actions";

export const metadata: Metadata = { robots: { index: false, follow: false } };

type Tab = "reports" | "contact";

export default async function ModeracionPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string; status?: string }>;
}) {
  const locale = await getLocale();
  const t = await getTranslations("Moderation");
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect({ href: "/login", locale });
    return;
  }
  if (!(await isAppAdmin(supabase))) {
    notFound();
  }

  const sp = await searchParams;
  const tab: Tab = sp.tab === "contact" ? "contact" : "reports";
  const closed = sp.status === "closed" || sp.status === "handled";

  // Sin clave secreta (SUPABASE_SERVICE_ROLE_KEY o SUPABASE_SECRET_KEY) el panel sigue mostrando las denuncias
  // (RLS), pero no puede resolver objetivos ni leer el contacto.
  let admin: ReturnType<typeof createAdminClient> | null = null;
  try {
    admin = createAdminClient();
  } catch {
    admin = null;
  }

  const [openReports, pendingContact] = await Promise.all([
    getOpenReports(supabase),
    admin ? countPendingContactMessages(admin) : Promise.resolve(0),
  ]);
  const openGroups = groupReportsByTarget(openReports);

  let body: React.ReactNode;
  if (tab === "reports" && !closed) {
    const infos = admin ? await getTargetInfos(admin, openGroups) : new Map<string, TargetInfo>();
    body =
      openGroups.length === 0 ? (
        <EmptyState emoji="✅">
          <p>{t("emptyOpen")}</p>
        </EmptyState>
      ) : (
        <ul className="space-y-4">
          {openGroups.map((group) => (
            <li key={group.key}>
              <OpenReportCard group={group} info={infos.get(group.key) ?? null} locale={locale} canResolve={admin !== null} />
            </li>
          ))}
        </ul>
      );
  } else if (tab === "reports") {
    const closedReports = await getClosedReports(supabase);
    const infos = admin ? await getTargetInfos(admin, closedReports.map(toTarget)) : new Map<string, TargetInfo>();
    body =
      closedReports.length === 0 ? (
        <EmptyState emoji="🗂️">
          <p>{t("emptyClosed")}</p>
        </EmptyState>
      ) : (
        <ul className="space-y-3">
          {closedReports.map((report) => (
            <li key={report.id}>
              <ClosedReportCard
                report={report}
                info={infos.get(`${report.target_type}:${report.target_id}`) ?? null}
                locale={locale}
              />
            </li>
          ))}
        </ul>
      );
  } else if (!admin) {
    body = <p className="text-sm text-red-400">{t("noServiceRole")}</p>;
  } else {
    const messages = await getContactMessages(admin, closed);
    body =
      messages.length === 0 ? (
        <EmptyState emoji="📭">
          <p>{closed ? t("emptyContactHandled") : t("emptyContactPending")}</p>
        </EmptyState>
      ) : (
        <ul className="space-y-4">
          {messages.map((m) => (
            <li key={m.id}>
              <ContactMessageCard message={m} locale={locale} />
            </li>
          ))}
        </ul>
      );
  }

  return (
    <main className="min-h-screen bg-zinc-950 px-4 py-16">
      <div className="mx-auto max-w-2xl">
        <PageHeader title={t.rich("title", { amber: AmberChunk })} subtitle={t("subtitle")} />

        <nav className="-mt-4 mb-3 flex flex-wrap gap-2" aria-label={t("tabsLabel")}>
          <FilterChip active={tab === "reports"} href="/moderacion">
            ⚑ {t("tabReports")}
            {openGroups.length > 0 && <CountBadge value={openGroups.length} />}
          </FilterChip>
          <FilterChip active={tab === "contact"} href={{ pathname: "/moderacion", query: { tab: "contact" } }}>
            ✉️ {t("tabContact")}
            {pendingContact > 0 && <CountBadge value={pendingContact} />}
          </FilterChip>
        </nav>

        <div className="mb-6 flex gap-4 text-xs">
          {tab === "reports" ? (
            <>
              <SubTab active={!closed} href="/moderacion">
                {t("statusOpen")}
              </SubTab>
              <SubTab active={closed} href={{ pathname: "/moderacion", query: { status: "closed" } }}>
                {t("statusClosed")}
              </SubTab>
            </>
          ) : (
            <>
              <SubTab active={!closed} href={{ pathname: "/moderacion", query: { tab: "contact" } }}>
                {t("statusPending")}
              </SubTab>
              <SubTab active={closed} href={{ pathname: "/moderacion", query: { tab: "contact", status: "handled" } }}>
                {t("statusHandled")}
              </SubTab>
            </>
          )}
        </div>

        {body}

        <p className="mt-8 text-xs text-zinc-500">{t("adminNote")}</p>
      </div>
    </main>
  );
}

function toTarget(report: ReportRow) {
  return { targetType: report.target_type, targetId: report.target_id };
}

function CountBadge({ value }: { value: number }) {
  return (
    <span className="ml-1 rounded-full bg-red-500 px-1.5 text-[10px] font-bold leading-4 text-white tabular-nums">
      {value}
    </span>
  );
}

function SubTab({
  active,
  href,
  children,
}: {
  active: boolean;
  href: React.ComponentProps<typeof Link>["href"];
  children: React.ReactNode;
}) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={active ? "font-semibold text-amber-400" : "text-zinc-400 hover:text-white transition"}
    >
      {children}
    </Link>
  );
}

async function TargetHeading({
  targetType,
  info,
}: {
  targetType: ReportGroup["targetType"];
  info: TargetInfo | null;
}) {
  const t = await getTranslations("Moderation");
  return (
    <div className="min-w-0">
      <p className="text-xs uppercase tracking-wide text-zinc-500">
        {TARGET_EMOJI[targetType]} {t(`targetType.${targetType}`)}
        {info?.isPrivate && <span className="ml-2 normal-case text-amber-400/80">· {t("nowPrivate")}</span>}
      </p>
      {info ? (
        <Link href={info.href} className="block truncate font-medium text-white hover:text-amber-400 transition">
          {info.label}
        </Link>
      ) : (
        <p className="font-medium text-zinc-500 italic">{t("targetGone")}</p>
      )}
      {info?.ownerUsername && (
        <p className="text-xs text-zinc-400">
          {t("by")}{" "}
          <Link href={`/u/${info.ownerUsername}`} className="hover:text-amber-400 transition">
            @{info.ownerUsername}
          </Link>
        </p>
      )}
    </div>
  );
}

async function OpenReportCard({
  group,
  info,
  locale,
  canResolve,
}: {
  group: ReportGroup;
  info: TargetInfo | null;
  locale: string;
  canResolve: boolean;
}) {
  const t = await getTranslations("Moderation");
  const tReport = await getTranslations("Report");
  return (
    <Card className="p-5">
      <div className="flex items-start justify-between gap-3">
        <TargetHeading targetType={group.targetType} info={info} />
        <span className="shrink-0 rounded-full bg-red-500/15 px-2.5 py-1 text-xs font-semibold text-red-300">
          {t("reportCount", { count: group.reports.length })}
        </span>
      </div>

      <ul className="mt-4 space-y-3">
        {group.reports.map((r) => (
          <li key={r.id} className="text-sm">
            <p className="text-zinc-300">
              <span className="font-medium text-white">{tReport(`reasons.${r.reason}`)}</span>
              <span className="text-zinc-500">
                {" · "}
                {r.reporter ? `@${r.reporter.username}` : t("unknownUser")}
                {" · "}
                {formatRelativeTime(r.created_at, locale)}
              </span>
            </p>
            {r.details && <p className="mt-1 whitespace-pre-wrap break-words text-zinc-400">“{r.details}”</p>}
          </li>
        ))}
      </ul>

      {canResolve ? (
        <ModerationTargetActions targetType={group.targetType} targetId={group.targetId} targetExists={info !== null} />
      ) : (
        <p className="mt-4 text-xs text-red-400">{t("noServiceRole")}</p>
      )}
    </Card>
  );
}

async function ClosedReportCard({
  report,
  info,
  locale,
}: {
  report: ReportRow;
  info: TargetInfo | null;
  locale: string;
}) {
  const t = await getTranslations("Moderation");
  const tReport = await getTranslations("Report");
  const outcome = report.action_taken
    ? t(`outcome.${report.action_taken}`)
    : t(`outcome.${report.status === "dismissed" ? "dismissed" : "resolved"}`);
  return (
    <Card className="p-4">
      <div className="flex items-start justify-between gap-3">
        <TargetHeading targetType={report.target_type} info={info} />
        <span
          className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-medium ${
            report.status === "dismissed" ? "bg-zinc-800 text-zinc-300" : "bg-emerald-500/15 text-emerald-300"
          }`}
        >
          {outcome}
        </span>
      </div>
      <p className="mt-2 text-xs text-zinc-500">
        {tReport(`reasons.${report.reason}`)} · {report.reporter ? `@${report.reporter.username}` : t("unknownUser")}
        {report.reviewed_at && (
          <>
            {" · "}
            {t("reviewedBy", {
              who: report.reviewer ? `@${report.reviewer.username}` : t("unknownUser"),
              when: formatRelativeTime(report.reviewed_at, locale),
            })}
          </>
        )}
      </p>
      {report.resolution_note && <p className="mt-1 text-sm text-zinc-300">{report.resolution_note}</p>}
    </Card>
  );
}

async function ContactMessageCard({ message, locale }: { message: ContactMessageRow; locale: string }) {
  const t = await getTranslations("Moderation");
  return (
    <Card className="p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-medium text-white break-words">{message.subject}</p>
          <p className="text-xs text-zinc-500">
            {message.name} · @{message.weroll_nickname} · {formatRelativeTime(message.created_at, locale)}
          </p>
        </div>
        <ContactHandledToggle messageId={message.id} handled={message.handled_at !== null} />
      </div>
      <p className="mt-3 whitespace-pre-wrap break-words text-sm text-zinc-300">{message.message}</p>
      <p className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs">
        <a
          href={`mailto:${message.email}?subject=${encodeURIComponent(`Re: ${message.subject}`)}`}
          className="text-amber-400 hover:underline"
        >
          {t("replyByEmail", { email: message.email })}
        </a>
        {message.phone && <span className="text-zinc-400">📞 {message.phone}</span>}
      </p>
    </Card>
  );
}

import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { ChevronUp, LocateFixed, Search, Users } from "lucide-react";
import { cn } from "@/lib/app/cn";
import { useT } from "@/lib/app/i18n";
import { useMe } from "@/lib/app/session";
import { useApi } from "@/lib/use-api";
import { positionOf } from "@/lib/api/app";
import { orgView, type OrgView } from "@/lib/api/app-account";
import { employeeById, type Employee } from "@/mocks/data/employees";
import {
  Avatar,
  Header,
  IconButton,
  Screen,
  ScreenBody,
  Skeleton,
  haptic,
  pillButtonClass,
} from "@/components/mobile";
import { LoadError } from "@/components/mobile/account/bits";
import { PersonSheet } from "@/components/mobile/account/person-sheet";

export const Route = createFileRoute("/app/org/")({
  validateSearch: (s: Record<string, unknown>): { fokus?: string } => ({
    fokus: typeof s.fokus === "string" ? s.fokus : undefined,
  }),
  component: OrgChart,
});

function OrgChart() {
  const me = useMe();
  const { t } = useT();
  const navigate = useNavigate();
  const { fokus } = Route.useSearch();
  const focusId = fokus && employeeById(fokus) ? fokus : me.id;
  const q = useApi(() => orgView(focusId), [focusId]);
  const [sheet, setSheet] = useState<Employee | null>(null);
  const [showChain, setShowChain] = useState(false);

  const recentre = (id: string) => {
    haptic();
    setShowChain(false);
    navigate({ to: "/app/org", search: id === me.id ? {} : { fokus: id }, replace: true });
  };

  const v = q.data?.focus.id === focusId ? q.data : undefined;

  return (
    <Screen
      header={
        <Header
          title={t("screen.org")}
          large
          backTo="/app/menu"
          action={
            <IconButton
              icon={Search}
              label={t("org.search")}
              onClick={() => navigate({ to: "/app/org/rekan-kerja" })}
            />
          }
        />
      }
      footer={
        focusId !== me.id ? (
          <button
            type="button"
            onClick={() => recentre(me.id)}
            className={pillButtonClass({
              variant: "secondary",
              size: "md",
              className: "mx-auto shadow-app-raised",
            })}
          >
            <LocateFixed size={18} />
            {t("org.findMe")}
          </button>
        ) : undefined
      }
    >
      <ScreenBody className="gap-0 pt-0">
        {q.error ? (
          <LoadError onRetry={q.reload} />
        ) : !v ? (
          <div className="flex flex-col items-center gap-6 pt-4">
            <Skeleton className="h-[76px] w-full rounded-app-card" />
            <Skeleton className="h-[120px] w-full rounded-app-card" />
            <Skeleton className="h-[200px] w-full rounded-app-card" />
          </div>
        ) : (
          <Tree
            v={v}
            meId={me.id}
            showChain={showChain}
            onShowChain={() => setShowChain(true)}
            onPick={setSheet}
          />
        )}
      </ScreenBody>
      <PersonSheet person={sheet} onClose={() => setSheet(null)} onFocus={recentre} />
    </Screen>
  );
}

function Connector({ short }: { short?: boolean }) {
  return (
    <div
      aria-hidden
      className={cn("mx-auto w-0.5 rounded-full bg-app-plum/20", short ? "h-4" : "h-6")}
    />
  );
}

function Tree({
  v,
  meId,
  showChain,
  onShowChain,
  onPick,
}: {
  v: OrgView;
  meId: string;
  showChain: boolean;
  onShowChain: () => void;
  onPick: (e: Employee) => void;
}) {
  const { t } = useT();
  const [manager, ...above] = v.chain;
  const top = [...above].reverse();
  return (
    <div className="flex flex-col pt-2">
      {above.length > 0 && !showChain && (
        <>
          <button
            type="button"
            onClick={onShowChain}
            className="app-press mx-auto flex h-9 items-center gap-1.5 rounded-full bg-app-surface px-4 text-[14px] font-semibold text-app-plum shadow-app-card"
          >
            <ChevronUp size={16} strokeWidth={2.4} />
            {t("org.showAbove", { n: above.length })}
          </button>
          <Connector short />
        </>
      )}
      {showChain &&
        top.map((p) => (
          <div key={p.id} className="animate-app-rise">
            <Node p={p} count={v.reportCounts[p.id]} onClick={() => onPick(p)} compact />
            <Connector short />
          </div>
        ))}
      {manager && (
        <>
          <p className="mb-2 px-1 text-[13px] font-semibold text-app-ink-2">{t("org.manager")}</p>
          <Node p={manager} count={v.reportCounts[manager.id]} onClick={() => onPick(manager)} />
          <Connector />
        </>
      )}

      <Focus
        p={v.focus}
        isMe={v.focus.id === meId}
        count={v.reports.length}
        onClick={() => onPick(v.focus)}
      />

      {v.peers.length > 0 && (
        <section className="mt-7">
          <p className="mb-3 flex items-baseline gap-2 px-1 text-app-title3 text-app-ink">
            {v.focus.id === meId ? t("org.peers") : t("org.peersOf", { name: v.focus.firstName })}
            <span className="text-[15px] font-semibold text-app-ink-3">{v.peers.length}</span>
          </p>
          <div className="app-no-scrollbar -mx-5 flex gap-2.5 overflow-x-auto px-5 pb-1">
            {v.peers.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => onPick(p)}
                className="app-press flex w-[104px] shrink-0 flex-col items-center rounded-[22px] bg-app-surface px-2 pt-3.5 pb-3 text-center shadow-app-card"
              >
                <Avatar employee={p} size={52} />
                <span className="mt-2 w-full truncate text-[14px] leading-[18px] font-semibold text-app-ink">
                  {p.firstName}
                </span>
                <span className="w-full truncate text-[12px] leading-4 font-medium text-app-ink-3">
                  {positionOf(p)}
                </span>
              </button>
            ))}
          </div>
        </section>
      )}

      {v.reports.length > 0 && (
        <section className="mt-7">
          <p className="mb-3 flex items-baseline gap-2 px-1 text-app-title3 text-app-ink">
            {v.focus.id === meId ? t("org.myTeam") : t("org.teamOf", { name: v.focus.firstName })}
            <span className="text-[15px] font-semibold text-app-ink-3">{v.reports.length}</span>
          </p>
          <div className="relative flex flex-col gap-2.5 pl-5">
            <span
              aria-hidden
              className="absolute top-0 bottom-8 left-[7px] w-0.5 rounded-full bg-app-plum/15"
            />
            {v.reports.map((p) => (
              <div key={p.id} className="relative">
                <span
                  aria-hidden
                  className="absolute top-1/2 -left-[13px] h-0.5 w-3 rounded-full bg-app-plum/15"
                />
                <Node p={p} count={v.reportCounts[p.id]} onClick={() => onPick(p)} compact />
              </div>
            ))}
          </div>
        </section>
      )}

      {!v.reports.length && !v.peers.length && !manager && (
        <p className="mt-8 flex items-center justify-center gap-2 text-app-callout text-app-ink-2">
          <Users size={18} />
          {t("org.alone")}
        </p>
      )}
    </div>
  );
}

function Node({
  p,
  count,
  onClick,
  compact,
}: {
  p: Employee;
  count?: number;
  onClick: () => void;
  compact?: boolean;
}) {
  const { t } = useT();
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "app-press flex w-full items-center gap-3 rounded-[22px] bg-app-surface text-left shadow-app-card outline-none",
        compact ? "px-3 py-2.5" : "px-4 py-3",
      )}
    >
      <Avatar employee={p} size={compact ? 40 : 46} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[15px] leading-5 font-semibold text-app-ink">
          {p.fullName}
        </span>
        <span className="block truncate text-[14px] leading-5 text-app-ink-2">{positionOf(p)}</span>
      </span>
      {!!count && (
        <span className="flex shrink-0 items-center gap-1 rounded-full bg-app-sunken px-2.5 py-1 text-[12px] font-bold text-app-ink-2">
          <Users size={12} strokeWidth={2.6} />
          {t("org.count", { n: count })}
        </span>
      )}
    </button>
  );
}

function Focus({
  p,
  isMe,
  count,
  onClick,
}: {
  p: Employee;
  isMe: boolean;
  count: number;
  onClick: () => void;
}) {
  const { t } = useT();
  return (
    <button
      type="button"
      onClick={onClick}
      className="app-hero-surface app-press relative isolate flex w-full items-center gap-4 overflow-hidden rounded-app-hero p-5 text-left text-white shadow-app-hero outline-none"
    >
      <span
        aria-hidden
        className="pointer-events-none absolute inset-x-6 top-0 h-px bg-gradient-to-r from-transparent via-white/40 to-transparent"
      />
      <Avatar employee={p} size={64} className="ring-[3px] ring-white/25" />
      <span className="min-w-0 flex-1">
        {isMe && (
          <span className="mb-1 inline-block rounded-full bg-app-amber px-2 py-0.5 text-[12px] font-bold text-app-plum-night">
            {t("org.you")}
          </span>
        )}
        <span className="block truncate text-app-title3 text-white">{p.fullName}</span>
        <span className="block truncate text-[15px] text-white/70">{positionOf(p)}</span>
        {count > 0 && (
          <span className="mt-1 block text-[13px] font-semibold text-white/55">
            {t("org.leads", { n: count })}
          </span>
        )}
      </span>
    </button>
  );
}

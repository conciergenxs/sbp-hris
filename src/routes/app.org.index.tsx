import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { ChevronUp, LocateFixed, Users } from "lucide-react";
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
  ListRow,
  Screen,
  ScreenBody,
  Skeleton,
  haptic,
  pillButtonClass,
} from "@/components/mobile";
import { HistoryGroup, HistoryPanel, LoadError, PlumCard } from "@/components/mobile/requests";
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
      header={<Header title={t("screen.org")} large backTo="/app/org/rekan-kerja" />}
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
      <ScreenBody className="gap-0">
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
            footer={focusId !== me.id}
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
  footer,
  showChain,
  onShowChain,
  onPick,
}: {
  v: OrgView;
  meId: string;
  /** The screen shows "Temukan saya" at the bottom. */
  footer: boolean;
  showChain: boolean;
  onShowChain: () => void;
  onPick: (e: Employee) => void;
}) {
  const { t } = useT();
  const [manager, ...above] = v.chain;
  const top = [...above].reverse();
  const mine = v.focus.id === meId;
  const row = (p: Employee) => (
    <ListRow
      key={p.id}
      leading={<Avatar employee={p} size={40} />}
      title={p.fullName}
      subtitle={positionOf(p)}
      trailing={<Count n={v.reportCounts[p.id]} />}
      onClick={() => onPick(p)}
    />
  );
  return (
    <>
      {/* Up the line: the managers above, then the person in focus. */}
      <div className="flex flex-col">
        {above.length > 0 && !showChain && (
          <>
            <button
              type="button"
              onClick={onShowChain}
              className="app-press mx-auto flex h-9 items-center gap-1.5 rounded-full bg-app-surface px-4 text-[14px] font-semibold text-app-magenta shadow-app-card"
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
        <Focus p={v.focus} isMe={mine} count={v.reports.length} onClick={() => onPick(v.focus)} />
      </div>

      {/* Across and down: peers and the team, as flat rows. */}
      <HistoryPanel noFooter={!footer} className="mt-5">
        {v.reports.length > 0 && (
          <HistoryGroup
            title={`${mine ? t("org.myTeam") : t("org.teamOf", { name: v.focus.firstName })} · ${v.reports.length}`}
          >
            {v.reports.map(row)}
          </HistoryGroup>
        )}
        {v.peers.length > 0 && (
          <HistoryGroup
            title={`${mine ? t("org.peers") : t("org.peersOf", { name: v.focus.firstName })} · ${v.peers.length}`}
          >
            {v.peers.map(row)}
          </HistoryGroup>
        )}
        {!v.reports.length && !v.peers.length && (
          <p className="mt-6 flex items-center justify-center gap-2 text-app-callout text-app-ink-2">
            <Users size={18} />
            {t("org.alone")}
          </p>
        )}
      </HistoryPanel>
    </>
  );
}

function Count({ n }: { n?: number }) {
  const { t } = useT();
  if (!n) return null;
  return (
    <span className="flex shrink-0 items-center gap-1 rounded-full bg-app-sunken px-2.5 py-1 text-[12px] font-bold text-app-ink-2">
      <Users size={12} strokeWidth={2.6} />
      {t("org.count", { n })}
    </span>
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
      <Count n={count} />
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
      className="app-press block w-full rounded-app-card text-left outline-none focus-visible:ring-2 focus-visible:ring-app-magenta"
    >
      <PlumCard className="flex items-center gap-4 p-5">
        <Avatar employee={p} size={64} className="ring-[3px] ring-white/25" />
        <span className="min-w-0 flex-1">
          {isMe && (
            <span className="mb-1 inline-block rounded-full bg-white/16 px-2.5 py-0.5 text-[12.5px] font-bold text-white">
              {t("org.you")}
            </span>
          )}
          <span className="block truncate text-app-title3 text-white">{p.fullName}</span>
          <span className="block truncate text-[15px] text-white/75">{positionOf(p)}</span>
          {count > 0 && (
            <span className="mt-1 block text-[13px] font-semibold text-white/60">
              {t("org.leads", { n: count })}
            </span>
          )}
        </span>
      </PlumCard>
    </button>
  );
}

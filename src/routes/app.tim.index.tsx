import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { CalendarDays, Users } from "lucide-react";
import { cn } from "@/lib/app/cn";
import { useApi, invalidate } from "@/lib/use-api";
import { useT } from "@/lib/app/i18n";
import { useFmt } from "@/lib/app/format";
import { useMe } from "@/lib/app/session";
import { directReports, siteOf } from "@/lib/api/app";
import { teamDay, type TeamStatus } from "@/lib/api/app-team";
import { addDays, day, parseYmd, weekStart, ymd } from "@/mocks/dates";
import {
  EmptyState,
  Header,
  IconButton,
  ListGroup,
  PillButton,
  Screen,
  ScreenBody,
  Skeleton,
  SkeletonList,
  haptic,
} from "@/components/mobile";
import { STATUS_TONE, TeamMemberRow, TeamMemberSheet } from "@/components/mobile/inbox/team";

const FILTERS = ["present", "late", "notIn", "leave", "absent", "off", "scheduled", "review"];

export const Route = createFileRoute("/app/tim/")({
  validateSearch: (s: Record<string, unknown>): { status?: TeamStatus; date?: string } => ({
    status: FILTERS.includes(String(s.status)) ? (s.status as TeamStatus) : undefined,
    date: typeof s.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s.date) ? s.date : undefined,
  }),
  component: TeamToday,
});

/** Groups shown on a day, in order; "review" and "absent" fold into neighbours' cells. */
const GROUPS: TeamStatus[] = [
  "review",
  "late",
  "notIn",
  "absent",
  "present",
  "scheduled",
  "leave",
  "off",
];

function TeamToday() {
  const me = useMe();
  const { t } = useT();
  const f = useFmt();
  const navigate = useNavigate();
  const search = Route.useSearch();
  const date = search.date ?? day(0);
  const filter = search.status ?? null;
  const [open, setOpen] = useState<string | null>(null);
  const team = useMemo(() => directReports(me.id), [me.id]);
  const { data, error, reload } = useApi(() => teamDay(me.id, date), [me.id, date]);

  const today = day(0);
  const kind = date === today ? "today" : date < today ? "past" : "future";
  const cells: { key: TeamStatus; also?: TeamStatus[] }[] =
    kind === "today"
      ? [{ key: "present", also: ["review"] }, { key: "late" }, { key: "notIn" }, { key: "leave" }]
      : kind === "past"
        ? [
            { key: "present", also: ["review"] },
            { key: "late" },
            { key: "absent", also: ["notIn"] },
            { key: "leave" },
          ]
        : [{ key: "scheduled" }, { key: "leave" }, { key: "off" }];

  const setSearch = (next: { status?: TeamStatus | null; date?: string }) =>
    navigate({
      to: "/app/tim",
      search: {
        status: next.status === undefined ? (filter ?? undefined) : (next.status ?? undefined),
        date: (next.date ?? date) === today ? undefined : (next.date ?? date),
      },
      replace: true,
    });

  const inCell = (s: TeamStatus, c: { key: TeamStatus; also?: TeamStatus[] }) =>
    s === c.key || !!c.also?.includes(s);
  const activeCell = filter ? cells.find((c) => inCell(filter, c)) : undefined;
  const members = data?.members.filter((m) => !activeCell || inCell(m.status, activeCell)) ?? [];

  if (!team.length)
    return (
      <Screen header={<Header title={t("screen.tim")} backTo="/app" />}>
        <EmptyState
          icon={Users}
          title={t("team.notManager")}
          body={t("team.notManagerBody")}
          action={
            <PillButton variant="secondary" size="md" onClick={() => navigate({ to: "/app" })}>
              {t("common.backHome")}
            </PillButton>
          }
        />
      </Screen>
    );

  const week = Array.from({ length: 7 }, (_, i) => ymd(addDays(weekStart(), i)));

  return (
    <Screen
      onRefresh={() => invalidate()}
      header={
        <Header
          large
          title={t("screen.tim")}
          subtitle={t("team.subtitle", { n: team.length, site: siteOf(me) })}
          backTo="/app"
          action={
            <IconButton
              icon={CalendarDays}
              label={t("team.calendar")}
              onClick={() => navigate({ to: "/app/tim/kalender" })}
            />
          }
        />
      }
    >
      <ScreenBody className="gap-6 pt-0">
        {/* Week strip */}
        <div className="grid grid-cols-7 gap-1.5">
          {week.map((d) => {
            const active = d === date;
            const isToday = d === today;
            return (
              <button
                key={d}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  haptic();
                  setSearch({ date: d, status: null });
                }}
                className={cn(
                  "app-press relative flex flex-col items-center rounded-[16px] py-2 transition-colors",
                  active
                    ? "bg-app-magenta text-white shadow-[0_8px_18px_-10px_rgb(196_0_122/0.7)]"
                    : "bg-app-surface text-app-ink shadow-app-card",
                )}
              >
                <span
                  className={cn(
                    "text-[12px] leading-4 font-semibold",
                    active ? "text-white/70" : "text-app-ink-3",
                  )}
                >
                  {f.weekdayShort(d)}
                </span>
                <span className="text-[18px] leading-6 font-bold tabular-nums">
                  {parseYmd(d).getDate()}
                </span>
                <span
                  className={cn(
                    "mt-0.5 h-1 w-1 rounded-full",
                    isToday ? (active ? "bg-white" : "bg-app-magenta") : "bg-transparent",
                  )}
                />
              </button>
            );
          })}
        </div>

        {/* Summary cells, tap to filter */}
        {!data ? (
          <Skeleton className="h-[92px] rounded-app-card" />
        ) : (
          <div className="rounded-app-card bg-app-surface p-2 shadow-app-card">
            <div className={cn("grid", cells.length === 4 ? "grid-cols-4" : "grid-cols-3")}>
              {cells.map((c, i) => {
                const n =
                  data.counts[c.key] + (c.also ?? []).reduce((s, k) => s + data.counts[k], 0);
                const active = activeCell?.key === c.key;
                return (
                  <button
                    key={c.key}
                    type="button"
                    aria-pressed={active}
                    onClick={() => {
                      haptic();
                      setSearch({ status: active ? null : c.key });
                    }}
                    className={cn(
                      "app-press flex flex-col items-center rounded-[18px] py-3 transition-colors",
                      active ? "bg-app-plum-tint" : "active:bg-app-sunken",
                      i > 0 &&
                        !active &&
                        "relative before:absolute before:top-4 before:bottom-4 before:left-0 before:w-px before:bg-app-line",
                    )}
                  >
                    <span
                      className={cn(
                        "text-[26px] leading-8 font-[750] tracking-[-0.03em] tabular-nums",
                        n ? STATUS_TONE[c.key].text : "text-app-ink-3",
                      )}
                    >
                      {n}
                    </span>
                    <span
                      className={cn(
                        "mt-0.5 px-0.5 text-center text-[13px] leading-4 font-semibold text-balance",
                        active ? "text-app-magenta" : "text-app-ink-2",
                      )}
                    >
                      {t(`team.s.${c.key}`)}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {error && !data ? (
          <EmptyState
            icon={Users}
            title={t("common.loadFailed")}
            action={
              <PillButton variant="secondary" size="md" onClick={reload}>
                {t("common.retry")}
              </PillButton>
            }
          />
        ) : !data ? (
          <SkeletonList rows={5} />
        ) : members.length === 0 ? (
          <EmptyState
            icon={Users}
            title={t("team.emptyFilter")}
            body={t("team.emptyFilterBody")}
            className="py-4"
            action={
              <PillButton variant="secondary" size="md" onClick={() => setSearch({ status: null })}>
                {t("team.filterAll")}
              </PillButton>
            }
          />
        ) : (
          GROUPS.map((g) => {
            const list = members.filter((m) => m.status === g);
            if (!list.length) return null;
            return (
              <section key={g}>
                <div className="mb-2.5 flex items-center gap-2 px-1">
                  <span className={cn("h-2 w-2 rounded-full", STATUS_TONE[g].dot)} />
                  <h2 className="text-[17px] leading-6 font-bold text-app-ink">
                    {t(`team.s.${g}`)}
                  </h2>
                  <span className="text-[15px] font-semibold text-app-ink-3 tabular-nums">
                    {list.length}
                  </span>
                </div>
                <ListGroup>
                  {list.map((m) => (
                    <TeamMemberRow key={m.employeeId} m={m} onOpen={() => setOpen(m.employeeId)} />
                  ))}
                </ListGroup>
              </section>
            );
          })
        )}
      </ScreenBody>
      <TeamMemberSheet employeeId={open} onOpenChange={(o) => !o && setOpen(null)} />
    </Screen>
  );
}

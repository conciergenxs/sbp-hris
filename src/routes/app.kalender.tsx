import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import {
  Cake,
  CalendarCheck2,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  PartyPopper,
  TreePalm,
} from "lucide-react";
import { cn } from "@/lib/app/cn";
import { useT } from "@/lib/app/i18n";
import { useFmt } from "@/lib/app/format";
import { useMe } from "@/lib/app/session";
import { useApi } from "@/lib/use-api";
import { holidayName } from "@/lib/app/describe";
import {
  myCalendar,
  type CalendarMonth,
  type CalendarEvent,
  type LeaveMark,
} from "@/lib/api/app-account";
import { employeeById } from "@/mocks/data/employees";
import { day, parseYmd, ymd } from "@/mocks/dates";
import {
  Avatar,
  BottomSheet,
  IconTile,
  ListGroup,
  ListRow,
  PillButton,
  RequestStatusPill,
  Screen,
  ScreenBody,
  Header,
  SkeletonList,
  appToast,
  haptic,
  pillButtonClass,
  AppLink,
} from "@/components/mobile";
import { IllustratedTile, type IllustratedKey } from "@/components/mobile/illustrated-icons";
import { HistoryGroup, HistoryPanel, PlumCard } from "@/components/mobile/requests";

export const Route = createFileRoute("/app/kalender")({
  component: CalendarScreen,
});

/** Dot colours, light enough to read on the plum card. */
const DOT = {
  holiday: "bg-[#7ee0b5]",
  event: "bg-[#ffd27a]",
  mine: "bg-[#9cc2ff]",
  // Quiet: a long team leave dots every day of the month.
  team: "bg-white/55",
  birthday: "bg-[#ff9fd6]",
} as const;
type DotKey = keyof typeof DOT;

interface DayAgenda {
  holidays: CalendarEvent[];
  events: CalendarEvent[];
  mine: LeaveMark[];
  team: LeaveMark[];
  birthdays: string[];
}

const within = (d: string, a: string, b: string) => d >= a && d <= b;

function agendaFor(data: CalendarMonth, d: string): DayAgenda {
  return {
    holidays: data.holidays.filter((e) => within(d, e.date, e.endDate)),
    events: data.events.filter((e) => within(d, e.date, e.endDate)),
    mine: data.myLeave.filter((l) => within(d, l.startDate, l.endDate)),
    team: data.teamLeave.filter((l) => within(d, l.startDate, l.endDate)),
    birthdays: data.birthdays.filter((b) => b.date === d).map((b) => b.employeeId),
  };
}

function dotsOf(a: DayAgenda): DotKey[] {
  const out: DotKey[] = [];
  if (a.holidays.length) out.push("holiday");
  if (a.mine.length) out.push("mine");
  if (a.team.length) out.push("team");
  if (a.events.length) out.push("event");
  if (a.birthdays.length) out.push("birthday");
  return out.slice(0, 3);
}

function shiftDays(d: string, n: number) {
  const x = parseYmd(d);
  x.setDate(x.getDate() + n);
  return ymd(x);
}

function shiftMonth(m: string, n: number) {
  const d = parseYmd(`${m}-01`);
  d.setMonth(d.getMonth() + n);
  return ymd(d).slice(0, 7);
}

function CalendarScreen() {
  const me = useMe();
  const { t } = useT();
  const f = useFmt();
  const todayStr = day(0);
  const [month, setMonth] = useState(todayStr.slice(0, 7));
  const [open, setOpen] = useState<string | null>(null);
  const q = useApi(() => myCalendar(me.id, month), [me.id, month]);
  const data = q.data?.month === month ? q.data : undefined;

  const cells = useMemo(() => {
    const first = parseYmd(`${month}-01`);
    const lead = (first.getDay() + 6) % 7;
    const n = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
    const out: (string | null)[] = Array.from({ length: lead }, () => null);
    for (let i = 1; i <= n; i++) out.push(`${month}-${String(i).padStart(2, "0")}`);
    while (out.length % 7) out.push(null);
    return out;
  }, [month]);

  const isThisMonth = month === todayStr.slice(0, 7);
  const entries = useMemo(
    () => (data ? entriesOf(data, isThisMonth ? todayStr : `${month}-01`) : []),
    [data, isThisMonth, todayStr, month],
  );
  // This month: what is on now, this week, next week, then the rest.
  // Another month is one list.
  const groups = useMemo((): [string, Entry[]][] => {
    if (!isThisMonth) return [["", entries]];
    const t0 = parseYmd(todayStr);
    const sunday = ymd(
      new Date(t0.getFullYear(), t0.getMonth(), t0.getDate() + ((7 - t0.getDay()) % 7)),
    );
    const nextSunday = shiftDays(sunday, 7);
    const out: [string, Entry[]][] = [
      [t("cal.g.now"), entries.filter((e) => e.start < todayStr)],
      [t("cal.g.week"), entries.filter((e) => e.start >= todayStr && e.on <= sunday)],
      [
        t("cal.g.next"),
        entries.filter((e) => e.start >= todayStr && e.on > sunday && e.on <= nextSunday),
      ],
      [t("cal.g.later"), entries.filter((e) => e.start >= todayStr && e.on > nextSunday)],
    ];
    return out.filter(([, rows]) => rows.length);
  }, [entries, isThisMonth, todayStr, t]);

  const go = (n: number) => {
    haptic();
    setMonth((m) => shiftMonth(m, n));
  };

  return (
    <Screen
      onRefresh={q.reload}
      header={
        <Header
          title={t("screen.kalender")}
          large
          backTo="/app"
          action={
            !isThisMonth ? (
              <button
                type="button"
                onClick={() => setMonth(todayStr.slice(0, 7))}
                className="app-press h-10 rounded-full bg-app-surface px-4 text-[15px] font-semibold text-app-magenta shadow-app-card"
              >
                {t("common.today")}
              </button>
            ) : undefined
          }
        />
      }
    >
      <ScreenBody>
        <PlumCard className="px-3 pt-4 pb-3">
          <div className="mx-1 flex h-11 items-center justify-between rounded-full bg-white/14 px-1">
            <button
              type="button"
              aria-label={t("fields.prevMonth")}
              onClick={() => go(-1)}
              className="app-press flex h-9 w-9 items-center justify-center rounded-full text-white outline-none"
            >
              <ChevronLeft size={20} strokeWidth={2.4} />
            </button>
            <p className="text-[16px] font-bold text-white">{f.month(month)}</p>
            <button
              type="button"
              aria-label={t("fields.nextMonth")}
              onClick={() => go(1)}
              className="app-press flex h-9 w-9 items-center justify-center rounded-full text-white outline-none"
            >
              <ChevronRight size={20} strokeWidth={2.4} />
            </button>
          </div>
          <div className="mt-3 grid grid-cols-7 text-center">
            {[1, 2, 3, 4, 5, 6, 0].map((i) => (
              <span key={i} className="pb-1.5 text-[13px] font-semibold text-white/55">
                {f.daysShort[i]}
              </span>
            ))}
            {cells.map((d, i) => {
              if (!d) return <span key={`e${i}`} className="h-[50px]" />;
              const a = data ? agendaFor(data, d) : null;
              const dots = a ? dotsOf(a) : [];
              const holiday = !!a?.holidays.length;
              const weekend = [0, 6].includes(parseYmd(d).getDay());
              const isToday = d === todayStr;
              const mineLeave = !!a?.mine.some((l) => l.status === "approved");
              return (
                <button
                  key={d}
                  type="button"
                  onClick={() => {
                    haptic();
                    setOpen(d);
                  }}
                  className="app-press flex h-[50px] flex-col items-center justify-start rounded-[14px] pt-1 outline-none focus-visible:bg-white/10"
                >
                  <span
                    className={cn(
                      "flex h-9 w-9 items-center justify-center rounded-full text-[16px] font-semibold tabular-nums",
                      isToday
                        ? "bg-white font-bold text-app-plum shadow-[0_6px_14px_-6px_rgb(0_0_0/0.5)]"
                        : mineLeave
                          ? "bg-white/20 text-white"
                          : holiday
                            ? "text-[#7ee0b5]"
                            : weekend
                              ? "text-white/50"
                              : "text-white",
                    )}
                  >
                    {parseYmd(d).getDate()}
                  </span>
                  <span className="mt-0.5 flex h-1.5 gap-[3px]">
                    {dots.map((k) => (
                      <span key={k} className={cn("h-1.5 w-1.5 rounded-full", DOT[k])} />
                    ))}
                  </span>
                </button>
              );
            })}
          </div>
          <div className="mt-2 flex flex-wrap justify-center gap-x-4 gap-y-1.5 rounded-[16px] bg-white/10 px-3 py-2.5">
            {(Object.keys(DOT) as DotKey[]).map((k) => (
              <span
                key={k}
                className="flex items-center gap-1.5 text-[13px] font-medium text-white/80"
              >
                <span className={cn("h-2 w-2 rounded-full", DOT[k])} />
                {t(`cal.legend.${k}`)}
              </span>
            ))}
          </div>
        </PlumCard>

        <HistoryPanel noFooter>
          <p className="text-[16px] font-bold text-app-ink">
            {isThisMonth ? t("cal.ahead") : t("cal.thisMonth", { month: f.month(month) })}
            {entries.length > 0 && (
              <span className="font-semibold text-app-ink-3"> · {entries.length}</span>
            )}
          </p>
          {!data ? (
            <SkeletonList rows={4} />
          ) : !entries.length ? (
            <p className="py-6 text-center text-app-callout text-app-ink-2">{t("cal.nothing")}</p>
          ) : (
            groups.map(([title, rows]) => (
              <HistoryGroup key={title || "all"} title={title || undefined}>
                {rows.map((e) => (
                  <AgendaRow key={e.key} e={e} onOpen={() => setOpen(e.on)} />
                ))}
              </HistoryGroup>
            ))
          )}
        </HistoryPanel>
      </ScreenBody>

      <DaySheet date={open} data={data} onClose={() => setOpen(null)} />
    </Screen>
  );
}

// ── Agenda ────────────────────────────────────────────────────────────────

/**
 * One thing on the agenda, listed once however many days it covers (a
 * three-month maternity leave is one row, not thirty "1 rekan cuti" days).
 */
interface EntryBase {
  key: string;
  start: string;
  end: string;
  /** The day its sheet opens on: the start, or the first day still ahead. */
  on: string;
}
type Entry =
  | (EntryBase & { kind: "holiday" | "event"; ev: CalendarEvent })
  | (EntryBase & { kind: "mine" | "team"; leave: LeaveMark })
  | (EntryBase & { kind: "birthday"; employeeId: string });
type NewEntry = Entry extends infer E ? (E extends Entry ? Omit<E, "on"> : never) : never;

function entriesOf(data: CalendarMonth, from: string): Entry[] {
  const out: Entry[] = [];
  const add = (e: NewEntry) => {
    if (e.end >= from) out.push({ ...e, on: e.start < from ? from : e.start } as Entry);
  };
  for (const ev of data.holidays)
    add({ key: ev.id, kind: "holiday", ev, start: ev.date, end: ev.endDate });
  for (const ev of data.events)
    add({ key: ev.id, kind: "event", ev, start: ev.date, end: ev.endDate });
  for (const l of data.myLeave)
    add({ key: l.requestId, kind: "mine", leave: l, start: l.startDate, end: l.endDate });
  for (const l of data.teamLeave)
    add({ key: l.requestId, kind: "team", leave: l, start: l.startDate, end: l.endDate });
  for (const b of data.birthdays)
    add({
      key: `b-${b.employeeId}`,
      kind: "birthday",
      employeeId: b.employeeId,
      start: b.date,
      end: b.date,
    });
  return out.sort((a, b) => a.on.localeCompare(b.on) || a.start.localeCompare(b.start));
}

const HOLIDAY_ART: Record<CalendarEvent["kind"], IllustratedKey> = {
  national: "calendar",
  collective: "leave",
  "company-holiday": "team",
  event: "teamCalendar",
};

function AgendaRow({ e, onOpen }: { e: Entry; onOpen: () => void }) {
  const { t } = useT();
  const f = useFmt();
  const when =
    e.start === e.end
      ? `${f.weekdayShort(e.start)}, ${f.dayMonth(e.start)}`
      : f.range(e.start, e.end);
  if (e.kind === "holiday" || e.kind === "event")
    return (
      <ListRow
        leading={<IllustratedTile name={HOLIDAY_ART[e.ev.kind]} size={40} />}
        title={holidayName(e.ev.name, t)}
        subtitle={`${when} · ${
          e.kind === "event"
            ? t("cal.sec.event")
            : e.ev.kind === "collective"
              ? t("cal.collectiveShort")
              : e.ev.kind === "company-holiday"
                ? t("cal.companyHoliday")
                : t("cal.national")
        }`}
        onClick={onOpen}
      />
    );
  if (e.kind === "mine")
    return (
      <ListRow
        leading={<IllustratedTile name="leave" size={40} />}
        title={t(`policy.${e.leave.policyId}`)}
        subtitle={when}
        meta={<RequestStatusPill status={e.leave.status} />}
        to={`/app/cuti/${e.leave.requestId}`}
      />
    );
  const p = employeeById(
    e.kind === "birthday" ? e.employeeId : "leave" in e ? e.leave.employeeId : undefined,
  );
  if (!p) return null;
  return (
    <ListRow
      leading={<Avatar employee={p} size={40} />}
      title={p.fullName}
      subtitle={`${when} · ${
        e.kind === "team" ? t(`policy.${e.leave.policyId}`) : t("cal.sec.birthday")
      }`}
      onClick={onOpen}
    />
  );
}

function DaySheet({
  date,
  data,
  onClose,
}: {
  date: string | null;
  data: CalendarMonth | undefined;
  onClose: () => void;
}) {
  const { t } = useT();
  const f = useFmt();
  const a = date && data ? agendaFor(data, date) : null;
  const empty = a && !dotsOf(a).length;
  const canWish = (d: string) => d === day(0) || d === day(-1);
  return (
    <BottomSheet
      open={!!date}
      onOpenChange={(o) => !o && onClose()}
      title={date ? f.weekdayDate(date) : ""}
    >
      {a && date && (
        <div className="flex flex-col gap-5 pb-3">
          {empty && (
            <div className="flex flex-col items-center py-6 text-center">
              <IconTile icon={CalendarDays} tone="slate" size="lg" />
              <p className="mt-3 text-app-callout text-app-ink-2">{t("cal.free")}</p>
              {date > day(0) && (
                <AppLink
                  to="/app/cuti/baru"
                  className={pillButtonClass({
                    variant: "secondary",
                    size: "md",
                    className: "mt-4",
                  })}
                >
                  <TreePalm size={18} />
                  {t("cal.requestLeave")}
                </AppLink>
              )}
            </div>
          )}
          {a.holidays.length > 0 && (
            <ListGroup title={t("cal.sec.holiday")}>
              {a.holidays.map((h) => (
                <ListRow
                  key={h.id}
                  icon={PartyPopper}
                  tone="green"
                  title={holidayName(h.name, t)}
                  subtitle={
                    h.kind === "collective"
                      ? t("cal.collective")
                      : h.kind === "company-holiday"
                        ? t("cal.companyHoliday")
                        : t("cal.national")
                  }
                />
              ))}
            </ListGroup>
          )}
          {a.mine.length > 0 && (
            <ListGroup title={t("cal.sec.mine")}>
              {a.mine.map((l) => (
                <ListRow
                  key={l.requestId}
                  icon={TreePalm}
                  tone="blue"
                  title={t(`policy.${l.policyId}`)}
                  subtitle={f.range(l.startDate, l.endDate)}
                  to={`/app/cuti/${l.requestId}`}
                  trailing={<RequestStatusPill status={l.status} />}
                />
              ))}
            </ListGroup>
          )}
          {a.events.length > 0 && (
            <ListGroup title={t("cal.sec.event")}>
              {a.events.map((e) => (
                <ListRow
                  key={e.id}
                  icon={CalendarCheck2}
                  tone="plum"
                  title={holidayName(e.name, t)}
                  subtitle={
                    e.date === e.endDate ? f.weekdayDate(e.date) : f.range(e.date, e.endDate)
                  }
                />
              ))}
            </ListGroup>
          )}
          {a.team.length > 0 && (
            <ListGroup title={t("cal.sec.team")}>
              {a.team.map((l) => {
                const p = employeeById(l.employeeId)!;
                return (
                  <ListRow
                    key={l.requestId}
                    leading={<Avatar employee={p} size={40} />}
                    title={p.fullName}
                    subtitle={`${t(`policy.${l.policyId}`)}, ${f.range(l.startDate, l.endDate)}`}
                    to={`/app/org/${p.id}`}
                  />
                );
              })}
            </ListGroup>
          )}
          {a.birthdays.length > 0 && (
            <ListGroup title={t("cal.sec.birthday")}>
              {a.birthdays.map((id) => {
                const p = employeeById(id)!;
                return (
                  <ListRow
                    key={id}
                    leading={<Avatar employee={p} size={40} />}
                    title={p.fullName}
                    subtitle={t("cal.birthday")}
                    trailing={
                      canWish(date) ? (
                        <PillButton
                          size="sm"
                          variant="secondary"
                          icon={Cake}
                          onClick={() => {
                            haptic("success");
                            appToast.success(t("home.wishSent", { name: p.firstName }));
                          }}
                        >
                          {t("cal.wish")}
                        </PillButton>
                      ) : undefined
                    }
                  />
                );
              })}
            </ListGroup>
          )}
        </div>
      )}
    </BottomSheet>
  );
}

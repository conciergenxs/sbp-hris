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
  IconButton,
  IconTile,
  ListGroup,
  ListRow,
  PillButton,
  RequestStatusPill,
  Screen,
  ScreenBody,
  Header,
  Skeleton,
  appToast,
  haptic,
  pillButtonClass,
  AppLink,
} from "@/components/mobile";

export const Route = createFileRoute("/app/kalender")({
  component: CalendarScreen,
});

const DOT = {
  holiday: "bg-[#12805c]",
  event: "bg-app-plum",
  mine: "bg-[#2a5db0]",
  team: "bg-[#0c7472]",
  birthday: "bg-app-magenta",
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

  const upcoming = useMemo(() => {
    if (!data) return [];
    const from = month === todayStr.slice(0, 7) ? todayStr : `${month}-01`;
    return cells
      .filter((d): d is string => !!d && d >= from)
      .map((d) => ({ d, a: agendaFor(data, d) }))
      .filter(({ a }) => dotsOf(a).length > 0);
  }, [data, cells, month, todayStr]);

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
            month !== todayStr.slice(0, 7) ? (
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
      <ScreenBody className="pt-0">
        <section className="rounded-app-card bg-app-surface px-3 pt-4 pb-3 shadow-app-card">
          <div className="mb-3 flex items-center justify-between px-1">
            <IconButton
              icon={ChevronLeft}
              label={t("fields.prevMonth")}
              tone="plain"
              onClick={() => go(-1)}
            />
            <p className="text-app-headline text-app-ink">{f.month(month)}</p>
            <IconButton
              icon={ChevronRight}
              label={t("fields.nextMonth")}
              tone="plain"
              onClick={() => go(1)}
            />
          </div>
          <div className="grid grid-cols-7 text-center">
            {[1, 2, 3, 4, 5, 6, 0].map((i) => (
              <span key={i} className="pb-2 text-[13px] font-semibold text-app-ink-3">
                {f.daysShort[i]}
              </span>
            ))}
            {cells.map((d, i) => {
              if (!d) return <span key={`e${i}`} className="h-[52px]" />;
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
                  className="app-press flex h-[52px] flex-col items-center justify-start rounded-[14px] pt-1 outline-none focus-visible:bg-app-sunken"
                >
                  <span
                    className={cn(
                      "flex h-9 w-9 items-center justify-center rounded-full text-[16px] font-semibold tabular-nums",
                      isToday
                        ? "bg-app-magenta text-white shadow-[0_6px_14px_-6px_rgb(196_0_122/0.7)]"
                        : mineLeave
                          ? "bg-[#e6eefc] text-[#2a5db0]"
                          : holiday
                            ? "text-[#12805c]"
                            : weekend
                              ? "text-app-ink-3"
                              : "text-app-ink",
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
          <div className="mt-3 flex flex-wrap justify-center gap-x-4 gap-y-1.5 border-t border-app-line px-2 pt-3">
            {(Object.keys(DOT) as DotKey[]).map((k) => (
              <span
                key={k}
                className="flex items-center gap-1.5 text-[13px] font-medium text-app-ink-2"
              >
                <span className={cn("h-2 w-2 rounded-full", DOT[k])} />
                {t(`cal.legend.${k}`)}
              </span>
            ))}
          </div>
        </section>

        <section>
          <h2 className="mb-3 px-1 text-app-title3 text-app-ink">
            {month === todayStr.slice(0, 7)
              ? t("cal.ahead")
              : t("cal.thisMonth", { month: f.month(month) })}
          </h2>
          {!data ? (
            <Skeleton className="h-[180px] rounded-app-card" />
          ) : !upcoming.length ? (
            <div className="rounded-app-card bg-app-surface px-6 py-8 text-center shadow-app-card">
              <p className="text-app-callout text-app-ink-2">{t("cal.nothing")}</p>
            </div>
          ) : (
            <ListGroup>
              {upcoming.slice(0, 12).map(({ d, a }) => (
                <AgendaSummaryRow key={d} d={d} a={a} onOpen={() => setOpen(d)} />
              ))}
            </ListGroup>
          )}
        </section>
      </ScreenBody>

      <DaySheet date={open} data={data} onClose={() => setOpen(null)} />
    </Screen>
  );
}

function AgendaSummaryRow({ d, a, onOpen }: { d: string; a: DayAgenda; onOpen: () => void }) {
  const { t } = useT();
  const f = useFmt();
  const date = parseYmd(d);
  const parts: string[] = [];
  for (const h of a.holidays) parts.push(holidayName(h.name, t));
  for (const l of a.mine) parts.push(t(`policy.${l.policyId}`));
  for (const e of a.events) parts.push(holidayName(e.name, t));
  if (a.team.length) parts.push(t("cal.teamOff", { n: a.team.length }));
  if (a.birthdays.length)
    parts.push(t("cal.birthdayOf", { name: employeeById(a.birthdays[0])?.firstName ?? "" }));
  const tone = a.holidays.length
    ? "text-[#12805c]"
    : a.mine.length
      ? "text-[#2a5db0]"
      : "text-app-ink";
  return (
    <ListRow
      leading={
        <span className="flex h-11 w-11 shrink-0 flex-col items-center justify-center rounded-[14px] bg-app-sunken">
          <span className="text-[11px] leading-3 font-bold text-app-ink-3">
            {f.weekdayShort(d)}
          </span>
          <span className={cn("text-[18px] leading-5 font-[750] tabular-nums", tone)}>
            {date.getDate()}
          </span>
        </span>
      }
      title={parts[0]}
      subtitle={parts.slice(1).join(", ") || f.weekdayDate(d)}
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

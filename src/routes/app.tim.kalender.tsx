import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { CalendarCheck } from "lucide-react";
import { cn } from "@/lib/app/cn";
import { useApi } from "@/lib/use-api";
import { useT } from "@/lib/app/i18n";
import { useFmt } from "@/lib/app/format";
import { useMe } from "@/lib/app/session";
import { holidayName } from "@/lib/app/describe";
import { teamCalendar, type TeamCalendar } from "@/lib/api/app-team";
import { employeeById } from "@/mocks/data/employees";
import { day, monthKey, parseYmd } from "@/mocks/dates";
import {
  Avatar,
  Card,
  Header,
  ListGroup,
  Screen,
  ScreenBody,
  Skeleton,
  StatusPill,
  haptic,
} from "@/components/mobile";
import { MonthSwitcher } from "@/components/mobile/inbox/team";

export const Route = createFileRoute("/app/tim/kalender")({
  component: TeamCalendarScreen,
});

function TeamCalendarScreen() {
  const me = useMe();
  const { t } = useT();
  const [month, setMonth] = useState(monthKey(0));
  const [selected, setSelected] = useState<string>(day(0));
  const { data } = useApi(() => teamCalendar(me.id, month), [me.id, month]);

  return (
    <Screen header={<Header title={t("screen.tim.kalender")} backTo="/app/tim" />}>
      <ScreenBody className="pt-1">
        <MonthSwitcher
          month={month}
          onChange={(m) => {
            setMonth(m);
            setSelected(m === monthKey(0) ? day(0) : `${m}-01`);
          }}
          min={monthKey(-2)}
          max={monthKey(3)}
        />
        {!data || data.month !== month ? (
          <>
            <Skeleton className="h-[360px] rounded-app-card" />
            <Skeleton className="h-[140px] rounded-app-card" />
          </>
        ) : (
          <CalendarBody data={data} selected={selected} onSelect={setSelected} />
        )}
      </ScreenBody>
    </Screen>
  );
}

function CalendarBody({
  data,
  selected,
  onSelect,
}: {
  data: TeamCalendar;
  selected: string;
  onSelect: (d: string) => void;
}) {
  const { t } = useT();
  const f = useFmt();
  const first = parseYmd(`${data.month}-01`);
  const lead = (first.getDay() + 6) % 7;
  const daysIn = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  const holidays = new Map(data.holidays.map((h) => [h.date, h.name]));
  const today = day(0);

  const sel = data.byDate[selected];
  const selEntries = data.entries.filter(
    (e) =>
      e.start <= selected &&
      e.end >= selected &&
      !!sel &&
      (sel.approved.includes(e.employeeId) || sel.pending.includes(e.employeeId)),
  );
  const selHoliday = holidays.get(selected);

  return (
    <>
      <Card className="px-3 pt-4 pb-3">
        <div className="grid grid-cols-7 text-center">
          {[1, 2, 3, 4, 5, 6, 0].map((wd) => (
            <span key={wd} className="pb-2 text-[12px] font-semibold text-app-ink-3">
              {f.daysShort[wd]}
            </span>
          ))}
          {Array.from({ length: lead }, (_, i) => (
            <span key={`l${i}`} />
          ))}
          {Array.from({ length: daysIn }, (_, i) => {
            const date = `${data.month}-${String(i + 1).padStart(2, "0")}`;
            const slot = data.byDate[date];
            const people = [...(slot?.approved ?? []), ...(slot?.pending ?? [])];
            const isSel = date === selected;
            const hol = holidays.has(date);
            const weekend = parseYmd(date).getDay() === 0;
            return (
              <button
                key={date}
                type="button"
                aria-pressed={isSel}
                aria-label={f.weekdayDate(date)}
                onClick={() => {
                  haptic();
                  onSelect(date);
                }}
                className={cn(
                  "app-press relative mx-0.5 my-0.5 flex h-[58px] flex-col items-center rounded-[14px] pt-1.5 transition-colors",
                  isSel ? "bg-app-magenta text-white" : "active:bg-app-sunken",
                )}
              >
                <span
                  className={cn(
                    "text-[15px] leading-5 font-semibold tabular-nums",
                    isSel
                      ? "text-white"
                      : hol || weekend
                        ? "text-app-danger"
                        : date === today
                          ? "text-app-magenta"
                          : "text-app-ink",
                    date === today && !isSel && "font-bold",
                  )}
                >
                  {i + 1}
                </span>
                {people.length > 0 && (
                  <span className="mt-1 flex items-center">
                    {people.slice(0, 2).map((id, k) => {
                      const e = employeeById(id);
                      const pending = slot?.pending.includes(id);
                      return e ? (
                        <Avatar
                          key={id}
                          employee={e}
                          size={18}
                          className={cn(
                            "ring-[1.5px]",
                            isSel ? "ring-app-magenta" : "ring-app-surface",
                            k > 0 && "-ml-1.5",
                            pending && "opacity-50",
                          )}
                        />
                      ) : null;
                    })}
                    {people.length > 2 && (
                      <span
                        className={cn(
                          "-ml-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full px-0.5 text-[10px] font-bold",
                          isSel ? "bg-white/25 text-white" : "bg-app-sunken text-app-ink-2",
                        )}
                      >
                        +{people.length - 2}
                      </span>
                    )}
                  </span>
                )}
                {hol && !people.length && (
                  <span
                    className={cn(
                      "mt-1.5 h-1.5 w-1.5 rounded-full",
                      isSel ? "bg-white" : "bg-app-danger",
                    )}
                  />
                )}
              </button>
            );
          })}
        </div>
        <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 border-t border-app-line px-1 pt-3 text-[12px] font-semibold text-app-ink-2">
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-app-info" />
            {t("team.cal.legendApproved")}
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-app-info/40" />
            {t("team.cal.legendPending")}
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-app-danger" />
            {t("team.cal.legendHoliday")}
          </span>
        </div>
      </Card>

      <section>
        <div className="mb-3 flex items-baseline justify-between gap-3 px-1">
          <h2 className="text-app-title3 text-app-ink">{f.weekdayDate(selected)}</h2>
          {sel && (
            <span className="text-[15px] font-semibold text-app-ink-3">
              {t("team.cal.off", { n: sel.approved.length + sel.pending.length })}
            </span>
          )}
        </div>
        {selHoliday && (
          <p className="mb-3 flex items-center gap-2 px-1 text-app-subhead font-semibold text-app-danger">
            <CalendarCheck size={16} />
            {holidayName(selHoliday, t)}
          </p>
        )}
        {selEntries.length === 0 || !sel ? (
          <Card className="p-4 text-center text-app-callout text-app-ink-2">
            {t("team.cal.none")}
          </Card>
        ) : (
          <ListGroup>
            {selEntries.map((en) => {
              const e = employeeById(en.employeeId)!;
              return (
                <div
                  key={en.requestId}
                  style={{ "--inset": "70px" } as React.CSSProperties}
                  className="relative flex min-h-[64px] items-center gap-3.5 px-4 py-2.5"
                >
                  <Avatar employee={e} size={40} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[16px] leading-[22px] font-semibold text-app-ink">
                      {e.fullName}
                    </p>
                    <p className="truncate text-app-subhead text-app-ink-2">
                      {f.range(en.start, en.end)}, {t(`policy.${en.policyId}`)}
                    </p>
                  </div>
                  {en.status === "pending" && (
                    <StatusPill tone="pending" live>
                      {t("status.pending")}
                    </StatusPill>
                  )}
                </div>
              );
            })}
          </ListGroup>
        )}
      </section>

      <ListGroup title={t("team.cal.monthList")}>
        {data.entries.length === 0 ? (
          <p className="px-4 py-4 text-app-callout text-app-ink-2">{t("team.cal.monthEmpty")}</p>
        ) : (
          data.entries.map((en) => {
            const e = employeeById(en.employeeId)!;
            return (
              <button
                key={en.requestId}
                type="button"
                onClick={() => {
                  haptic();
                  onSelect(en.start < `${data.month}-01` ? `${data.month}-01` : en.start);
                }}
                style={{ "--inset": "70px" } as React.CSSProperties}
                className="app-press-row relative flex min-h-[60px] w-full items-center gap-3.5 px-4 py-2.5 text-left"
              >
                <Avatar
                  employee={e}
                  size={40}
                  className={cn(en.status === "pending" && "opacity-60")}
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[16px] leading-[22px] font-semibold text-app-ink">
                    {e.fullName}
                  </p>
                  <p className="truncate text-app-subhead text-app-ink-2">
                    {t(`policy.${en.policyId}`)}
                  </p>
                </div>
                <span className="shrink-0 text-right">
                  <span className="block text-[15px] font-semibold text-app-ink tabular-nums">
                    {f.range(en.start, en.end)}
                  </span>
                  {en.status === "pending" && (
                    <span className="block text-app-footnote font-semibold text-app-warning">
                      {t("status.pending")}
                    </span>
                  )}
                </span>
              </button>
            );
          })
        )}
      </ListGroup>
    </>
  );
}

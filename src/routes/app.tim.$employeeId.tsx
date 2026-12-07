import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { ShieldAlert, UserX } from "lucide-react";
import { cn } from "@/lib/app/cn";
import { useApi } from "@/lib/use-api";
import { useT } from "@/lib/app/i18n";
import { useFmt } from "@/lib/app/format";
import { useMe } from "@/lib/app/session";
import { positionOf } from "@/lib/api/app";
import { teamMemberMonth, type MemberMonth } from "@/lib/api/app-team";
import { employeeById } from "@/mocks/data/employees";
import { monthKey, parseYmd } from "@/mocks/dates";
import { historyStartMonth } from "@/mocks/time/util";
import {
  Avatar,
  Card,
  EmptyState,
  Header,
  ListGroup,
  PillButton,
  Screen,
  ScreenBody,
  Skeleton,
  SkeletonList,
  StatusPill,
} from "@/components/mobile";
import { MonthSwitcher, STATUS_TONE } from "@/components/mobile/inbox/team";

export const Route = createFileRoute("/app/tim/$employeeId")({
  component: MemberMonthScreen,
});

function MemberMonthScreen() {
  const { employeeId } = Route.useParams();
  const me = useMe();
  const { t } = useT();
  const navigate = useNavigate();
  const [month, setMonth] = useState(monthKey(0));
  const { data, error } = useApi(
    () => teamMemberMonth(me.id, employeeId, month),
    [me.id, employeeId, month],
  );
  const e = employeeById(employeeId);

  if (error && !data)
    return (
      <Screen header={<Header title={t("screen.tim.employeeId")} backTo="/app/tim" />}>
        <EmptyState
          icon={UserX}
          title={t("team.notMember")}
          body={t("team.notMemberBody")}
          action={
            <PillButton variant="secondary" size="md" onClick={() => navigate({ to: "/app/tim" })}>
              {t("screen.tim")}
            </PillButton>
          }
        />
      </Screen>
    );

  return (
    <Screen header={<Header title={t("screen.tim.employeeId")} backTo="/app/tim" />}>
      <ScreenBody className="pt-1">
        {e && (
          <div className="flex items-center gap-3.5 px-1">
            <Avatar employee={e} size={56} className="shadow-app-card" />
            <div className="min-w-0">
              <p className="truncate text-app-title3 text-app-ink">{e.fullName}</p>
              <p className="truncate text-app-subhead text-app-ink-2">{positionOf(e)}</p>
            </div>
          </div>
        )}
        <MonthSwitcher
          month={month}
          onChange={setMonth}
          min={historyStartMonth()}
          max={monthKey(0)}
        />
        {!data || data.month !== month ? (
          <>
            <Skeleton className="h-[96px] rounded-app-card" />
            <Skeleton className="h-[280px] rounded-app-card" />
            <SkeletonList rows={4} />
          </>
        ) : (
          <MonthBody data={data} />
        )}
      </ScreenBody>
    </Screen>
  );
}

function MonthBody({ data }: { data: MemberMonth }) {
  const { t } = useT();
  const f = useFmt();
  const cells: { key: keyof MemberMonth["recap"]; tone: string }[] = [
    { key: "present", tone: "text-app-success" },
    { key: "late", tone: "text-app-warning" },
    { key: "absent", tone: "text-app-danger" },
    { key: "leave", tone: "text-app-info" },
  ];
  const first = parseYmd(`${data.month}-01`);
  const lead = (first.getDay() + 6) % 7;
  const daysIn = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  const byDate = new Map(data.days.map((d) => [d.date, d]));
  const flagged = data.days.some((d) => d.flagged || d.rejected);
  const rows = data.days.filter((d) => d.status !== "off");

  return (
    <>
      <div className="rounded-app-card bg-app-surface p-2 shadow-app-card">
        <div className="grid grid-cols-4">
          {cells.map((c, i) => (
            <div
              key={c.key}
              className={cn(
                "flex flex-col items-center py-3",
                i > 0 &&
                  "relative before:absolute before:top-4 before:bottom-4 before:left-0 before:w-px before:bg-app-line",
              )}
            >
              <span
                className={cn(
                  "text-[26px] leading-8 font-[750] tracking-[-0.03em] tabular-nums",
                  data.recap[c.key] ? c.tone : "text-app-ink-3",
                )}
              >
                {data.recap[c.key]}
              </span>
              <span className="mt-0.5 text-[13px] leading-4 font-semibold text-app-ink-2">
                {t(`team.recap.${c.key}`)}
              </span>
            </div>
          ))}
        </div>
      </div>

      <Card className="p-4">
        <div className="grid grid-cols-7 gap-y-1 text-center">
          {[1, 2, 3, 4, 5, 6, 0].map((wd) => (
            <span key={wd} className="pb-1.5 text-[12px] font-semibold text-app-ink-3">
              {f.daysShort[wd]}
            </span>
          ))}
          {Array.from({ length: lead }, (_, i) => (
            <span key={`l${i}`} />
          ))}
          {Array.from({ length: daysIn }, (_, i) => {
            const date = `${data.month}-${String(i + 1).padStart(2, "0")}`;
            const d = byDate.get(date);
            return (
              <span key={date} className="flex flex-col items-center gap-1 py-1">
                <span
                  className={cn(
                    "text-[15px] leading-5 font-semibold tabular-nums",
                    d ? "text-app-ink" : "text-app-ink-3",
                  )}
                >
                  {i + 1}
                </span>
                <span
                  className={cn(
                    "h-1.5 w-1.5 rounded-full",
                    d && d.status !== "off" ? STATUS_TONE[d.status].dot : "bg-transparent",
                  )}
                />
              </span>
            );
          })}
        </div>
      </Card>

      {rows.length === 0 ? (
        <p className="px-1 text-center text-app-callout text-app-ink-2">{t("team.monthEmpty")}</p>
      ) : (
        <ListGroup footer={flagged ? t("team.hrDecides") : undefined}>
          {rows.map((d) => {
            const tone = STATUS_TONE[d.status];
            const exception =
              d.status === "late" ||
              d.status === "absent" ||
              d.status === "review" ||
              d.status === "leave" ||
              d.status === "notIn";
            return (
              <div
                key={d.date}
                className="relative flex min-h-[64px] items-center gap-3.5 px-4 py-2.5"
              >
                <span className="flex h-11 w-11 shrink-0 flex-col items-center justify-center rounded-[14px] bg-app-sunken">
                  <span className="text-[11px] leading-3 font-bold text-app-ink-3">
                    {f.weekdayShort(d.date)}
                  </span>
                  <span className="text-[17px] leading-5 font-bold text-app-ink tabular-nums">
                    {parseYmd(d.date).getDate()}
                  </span>
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-[16px] leading-[22px] font-semibold text-app-ink tabular-nums">
                    {d.clockIn
                      ? d.clockOut
                        ? t("team.inOut", { in: d.clockIn, out: d.clockOut })
                        : t("team.inOnly", { in: d.clockIn })
                      : d.status === "leave" && d.leavePolicyId
                        ? t(`policy.${d.leavePolicyId}`)
                        : (d.shift && `${d.shift.start}–${d.shift.end}`) || t("team.s.off")}
                  </p>
                  {d.flagged ? (
                    <p className="mt-0.5 flex items-center gap-1 text-app-footnote font-semibold text-app-warning">
                      <ShieldAlert size={13} strokeWidth={2.4} />
                      {t("team.flagNote")}
                    </p>
                  ) : d.rejected ? (
                    <p className="mt-0.5 text-app-footnote font-semibold text-app-danger">
                      {t("team.rejectedHr")}
                    </p>
                  ) : d.status === "late" ? (
                    <p className="mt-0.5 text-app-footnote font-semibold text-app-warning">
                      {t("team.lateBy", { n: d.lateMinutes })}
                    </p>
                  ) : null}
                </div>
                {exception && d.status !== "late" && (
                  <StatusPill tone={tone.pill}>{t(`team.s.${d.status}`)}</StatusPill>
                )}
              </div>
            );
          })}
        </ListGroup>
      )}
    </>
  );
}

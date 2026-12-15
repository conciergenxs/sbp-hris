import { useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { FilePlus2 } from "lucide-react";
import { PageHeader, Segmented } from "@/components/app/page";
import { Button } from "@/components/ui/button";
import { DailyAttendance } from "@/components/time/attendance/daily";
import { RangeRecapView } from "@/components/time/attendance/recap";
import {
  PeriodPicker,
  isSingleDay,
  monthPeriod,
  type Period,
} from "@/components/time/attendance/period-picker";
import { CorrectionsView } from "@/components/time/attendance/corrections";
import { useApi } from "@/lib/use-api";
import { useScope } from "@/lib/session";
import { listCorrections, liveAttendance } from "@/lib/api/time";
import { ClockInReviewView } from "@/components/time/live";
import { day } from "@/mocks/dates";
import { employeeById } from "@/mocks/data/employees";

type Tab = "data" | "corrections" | "review";
const TABS: Tab[] = ["data", "corrections", "review"];
// Older links: daily, clock-ins and monthly recap are all Attendance data now.
const OLD: Record<string, Tab> = {
  daily: "data",
  activity: "data",
  clockins: "data",
  recap: "data",
  absence: "data",
  outside: "review",
};

export const Route = createFileRoute("/_app/time/attendance")({
  validateSearch: (s: Record<string, unknown>): { tab?: string; id?: string } => ({
    tab:
      typeof s.tab === "string" && (TABS.includes(s.tab as Tab) || s.tab in OLD)
        ? s.tab
        : undefined,
    id: typeof s.id === "string" ? s.id : undefined,
  }),
  component: Page,
});

function Page() {
  const search = Route.useSearch();
  const scope = useScope();
  const toTab = (t: string | undefined): Tab => (t ? (OLD[t] ?? (t as Tab)) : "data");
  const [tab, setTab] = useState<Tab>(toTab(search.tab));
  const [newCorrection, setNewCorrection] = useState(false);
  const { data: corrections } = useApi(listCorrections, []);
  const pending = scope.byEmployee(corrections ?? []).filter((c) => c.status === "pending").length;
  // One period for the data tab: a single day lists each employee's day, longer
  // periods show totals per employee. Old recap links open this month.
  const [period, setPeriod] = useState<Period>(() =>
    search.tab === "recap" || search.tab === "absence"
      ? monthPeriod()
      : { from: day(0), to: day(0) },
  );
  // Requests and reviews open on every date, so nothing waiting is hidden.
  const [requestPeriod, setRequestPeriod] = useState<Period | null>(null);
  const [reviewPeriod, setReviewPeriod] = useState<Period | null>(null);
  // Clock-ins and clock-outs outside a site's area waiting for review.
  const { data: live } = useApi(liveAttendance, []);
  const outside = (live?.queue ?? []).filter((q) => {
    const e = employeeById(q.record.employeeId);
    return !!e && scope.visibleEmployee(e);
  }).length;
  useEffect(() => {
    if (search.tab) setTab(toTab(search.tab));
  }, [search.tab]);

  return (
    <div>
      <PageHeader
        title="Attendance"
        actions={
          <Button
            onClick={() => {
              setTab("corrections");
              setNewCorrection(true);
            }}
          >
            <FilePlus2 /> Request attendance
          </Button>
        }
      />
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <Segmented
          variant="pill"
          value={tab}
          onChange={setTab}
          options={[
            { value: "data", label: "Attendance data" },
            { value: "corrections", label: "Attendance requests", count: pending || undefined },
            { value: "review", label: "Needs review", count: outside || undefined },
          ]}
        />
        {tab === "data" ? (
          <PeriodPicker value={period} onChange={setPeriod} min={day(-90)} max={day(14)} />
        ) : tab === "corrections" ? (
          <PeriodPicker
            allowAll
            value={requestPeriod}
            onChange={setRequestPeriod}
            min={day(-90)}
            max={day(14)}
          />
        ) : (
          <PeriodPicker
            allowAll
            value={reviewPeriod}
            onChange={setReviewPeriod}
            min={day(-90)}
            max={day(0)}
          />
        )}
      </div>
      {tab === "data" ? (
        isSingleDay(period) ? (
          <DailyAttendance date={period.from} />
        ) : (
          <RangeRecapView period={period} />
        )
      ) : null}
      {tab === "corrections" ? (
        <CorrectionsView
          focusId={search.id}
          newOpen={newCorrection}
          onNewOpenChange={setNewCorrection}
          period={requestPeriod}
        />
      ) : null}
      {tab === "review" ? <ClockInReviewView period={reviewPeriod} /> : null}
    </div>
  );
}

import { useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { ChartColumn } from "lucide-react";
import { EmptyState, PageHeader, Segmented } from "@/components/app/page";
import { useSession } from "@/lib/session";
import { defaultReportPeriod, type Period } from "@/lib/api/reports";
import type { ModuleKey } from "@/mocks/data/users";
import { WorkforceTab } from "@/components/reports/workforce-tab";
import { ReportDateFilter } from "@/components/reports/date-filter";
import { AttendanceTab } from "@/components/reports/attendance-tab";
import { PayrollTab } from "@/components/reports/payroll-tab";
import { RecruitmentTab } from "@/components/reports/recruitment-tab";

type Tab = "workforce" | "attendance" | "payroll" | "recruitment";

/** Each tab reports on one module; it shows only to roles that can open that module. */
const TABS: { value: Tab; label: string; module: ModuleKey }[] = [
  { value: "workforce", label: "Workforce", module: "employees" },
  { value: "attendance", label: "Attendance and overtime", module: "time" },
  { value: "payroll", label: "Payroll", module: "payroll" },
  { value: "recruitment", label: "Recruitment", module: "recruitment" },
];

export const Route = createFileRoute("/_app/reports")({
  validateSearch: (s: Record<string, unknown>): { tab?: Tab } => ({
    tab: TABS.some((t) => t.value === s.tab) ? (s.tab as Tab) : undefined,
  }),
  component: Page,
});

function Page() {
  const session = useSession();
  const search = Route.useSearch();
  const navigate = useNavigate();
  // One date filter for every tab, so switching tabs keeps the period.
  const [period, setPeriod] = useState<Period>(defaultReportPeriod);
  const filter = { period, onPeriod: setPeriod };
  const tabs = TABS.filter((t) => session.can(t.module));
  const tab = tabs.find((t) => t.value === search.tab)?.value ?? tabs[0]?.value;
  const setTab = (v: Tab) =>
    navigate({ to: "/reports", search: v === tabs[0]?.value ? {} : { tab: v }, replace: true });

  return (
    <>
      <PageHeader title="Reports" />
      {!tab ? (
        <EmptyState
          icon={ChartColumn}
          title="No reports for your role"
          description="Reports follow the modules your role can open."
        />
      ) : (
        <>
          <div className="flex flex-wrap items-end justify-between gap-3">
            <Segmented
              value={tab}
              onChange={setTab}
              options={tabs.map((t) => ({ value: t.value, label: t.label }))}
            />
            <ReportDateFilter {...filter} />
          </div>
          <div className="mt-4">
            {tab === "workforce" ? (
              <WorkforceTab {...filter} />
            ) : tab === "attendance" ? (
              <AttendanceTab {...filter} />
            ) : tab === "payroll" ? (
              <PayrollTab {...filter} />
            ) : (
              <RecruitmentTab {...filter} />
            )}
          </div>
        </>
      )}
    </>
  );
}

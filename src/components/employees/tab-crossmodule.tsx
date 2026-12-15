/**
 * Profile tabs that read other modules: Time (attendance and leave) and
 * Payslips (payroll).
 */
import { TEXT_LINK, TextLinkChevron } from "@/components/home/card";
import { useState } from "react";
import { Link } from "@tanstack/react-router";
import type { ProfileTabContext } from "@/components/employees/profile-shared";
import { Panel, EmptyState, LoadingBlock } from "@/components/app/page";
import { PeriodPicker, monthPeriod, type Period } from "@/components/time/attendance/period-picker";
import { DataTable, type Column } from "@/components/app/data-table";
import { StatStrip } from "@/components/employees/ui";
import { StatusBadge } from "@/components/app/status-badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useApi } from "@/lib/use-api";
import { employeeAttendanceBetween, employeeTimeOffBalances } from "@/lib/api/time";
import { employeePayslips } from "@/lib/api/payroll";
import { fmtDate, fmtDateDay, fmtDuration, fmtTime, idr, num, pct } from "@/lib/format";
import { day } from "@/mocks/dates";
import { titleNode } from "@/lib/title-case";

const ATT_TONE: Record<string, "success" | "warning" | "danger" | "neutral" | "info" | "plum"> = {
  "On time": "success",
  Late: "warning",
  "Early out": "warning",
  Absent: "danger",
  "Time off": "plum",
  "Day off": "neutral",
  Holiday: "neutral",
};

const QUIET = new Set(["On time", "Day off", "Holiday"]);

export function EmployeeTimeTab({ profile }: ProfileTabContext) {
  const id = profile.employee.id;
  const [period, setPeriod] = useState<Period>(() => monthPeriod());
  const att = useApi(
    () => employeeAttendanceBetween(id, period.from, period.to),
    [id, period.from, period.to],
  );
  const bal = useApi(() => employeeTimeOffBalances(id), [id]);

  const today = day(0);
  const days = (att.data?.days ?? [])
    .filter((d) => d.date <= today && d.status !== "Scheduled" && d.status !== "Not clocked in")
    .slice()
    .reverse();
  const rc = att.data?.recap;
  const annual = bal.data?.annual;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <PeriodPicker value={period} onChange={setPeriod} max={day(0)} />
        <Link to="/time/attendance" className={TEXT_LINK}>
          Open attendance
          <TextLinkChevron />
        </Link>
      </div>

      <StatStrip
        items={[
          {
            label: "Present",
            value: rc ? `${num(rc.presentDays)} of ${num(rc.scheduledDays)}` : "-",
            foot: rc ? pct(rc.attendanceRate) : undefined,
          },
          {
            label: "Late",
            value: rc ? num(rc.lateCount) : "-",
            foot: rc && rc.lateMinutes ? fmtDuration(rc.lateMinutes) : undefined,
          },
          {
            label: "Absent",
            value: rc ? num(rc.absentDays) : "-",
            foot: rc && rc.leaveDays ? `${num(rc.leaveDays)} on leave` : undefined,
          },
          { label: "Overtime", value: rc ? fmtDuration(rc.overtimeMinutes) : "-" },
        ]}
      />

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
        <Panel title="Daily attendance" flush>
          {att.loading && !att.data ? (
            <LoadingBlock />
          ) : days.length ? (
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead>Date</TableHead>
                  <TableHead>Shift</TableHead>
                  <TableHead>Clock In</TableHead>
                  <TableHead>Clock Out</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {days.map((d) => (
                  <TableRow key={d.id}>
                    <TableCell className="whitespace-nowrap">{fmtDateDay(d.date)}</TableCell>
                    <TableCell className="whitespace-nowrap text-muted-foreground">
                      {d.scheduleIn
                        ? `${d.shiftName}, ${d.scheduleIn}–${d.scheduleOut}`
                        : d.shiftName}
                    </TableCell>
                    <TableCell className="tabular">
                      {d.clockIn ? fmtTime(d.clockIn.at) : "-"}
                    </TableCell>
                    <TableCell className="tabular">
                      {d.clockOut ? fmtTime(d.clockOut.at) : "-"}
                    </TableCell>
                    <TableCell>
                      {QUIET.has(d.status) ? (
                        <StatusBadge tone={d.status === "On time" ? "success" : "neutral"}>
                          {d.status}
                        </StatusBadge>
                      ) : (
                        <StatusBadge tone={ATT_TONE[d.status] ?? "neutral"}>
                          {d.status === "Late" && d.lateMinutes
                            ? `Late ${d.lateMinutes}m`
                            : d.status}
                        </StatusBadge>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          ) : (
            <EmptyState title="No attendance recorded in this period" />
          )}
        </Panel>

        <div className="space-y-6">
          <Panel title={`Annual leave ${annual?.year ?? ""}`}>
            {annual ? (
              <>
                <div className="flex items-baseline gap-2">
                  <span className="text-3xl font-bold tabular">{num(annual.remaining)}</span>
                  <span className="text-sm text-muted-foreground">days remaining</span>
                </div>
                <div className="mt-3 h-2 overflow-hidden rounded-full bg-muted">
                  <div
                    className="h-full rounded-full bg-primary"
                    style={{
                      width: `${Math.min(100, (annual.taken / Math.max(1, annual.entitlement + annual.carryUsed + annual.adjustments)) * 100)}%`,
                    }}
                  />
                </div>
                <dl className="mt-4 space-y-1.5 text-sm">
                  {[
                    ["Entitlement", annual.entitlement],
                    ["Carried over", annual.carriedOver],
                    ["Adjustments", annual.adjustments],
                    ["Taken", annual.taken],
                    ["Pending approval", annual.pending],
                  ].map(([k, v]) => (
                    <div key={k as string} className="flex justify-between">
                      <dt className="text-muted-foreground">{k}</dt>
                      <dd className="font-medium tabular">{num(v as number)}</dd>
                    </div>
                  ))}
                </dl>
                {!annual.eligible ? (
                  <p className="mt-3 text-xs text-muted-foreground">
                    Eligible for annual leave from {fmtDate(annual.eligibleFrom)}.
                  </p>
                ) : (
                  <p className="mt-3 text-xs text-muted-foreground">
                    Unused days expire on {fmtDate(annual.expiresOn)}.
                  </p>
                )}
              </>
            ) : (
              <LoadingBlock />
            )}
          </Panel>
          <Panel title="Other leave used this year" flush>
            <ul className="divide-y">
              {(bal.data?.others ?? [])
                .filter((o) => o.used > 0 || o.pending > 0)
                .map((o) => (
                  <li
                    key={o.policy.id}
                    className="flex items-center justify-between px-6 py-2.5 text-sm"
                  >
                    <span>{o.policy.name}</span>
                    <span className="tabular text-muted-foreground">
                      {num(o.used)} days{o.pending ? `, ${num(o.pending)} pending` : ""}
                    </span>
                  </li>
                ))}
              {bal.data && !bal.data.others.some((o) => o.used > 0 || o.pending > 0) ? (
                <li className="px-6 py-4 text-sm text-muted-foreground">
                  No other leave taken this year.
                </li>
              ) : null}
            </ul>
          </Panel>
        </div>
      </div>
    </div>
  );
}

type PayslipRow = Awaited<ReturnType<typeof employeePayslips>>[number];

/** One payslip per row; clicking a row opens the payslip. */
const payslipColumns: Column<PayslipRow>[] = [
  {
    key: "period",
    header: "Period",
    cell: (p) => <span className="font-medium">{titleNode(p.label)}</span>,
    sort: (p) => p.month,
    csv: (p) => p.label,
  },
  {
    key: "paid",
    header: "Payment date",
    cell: (p) => fmtDate(p.paymentDate),
    sort: (p) => p.paymentDate,
  },
  {
    key: "earnings",
    header: "Earnings",
    align: "right",
    cell: (p) => idr(p.earnings),
    sort: (p) => p.earnings,
  },
  {
    key: "deductions",
    header: "Deductions",
    align: "right",
    cell: (p) => idr(p.deductions),
    sort: (p) => p.deductions,
  },
  {
    key: "net",
    header: "Net pay",
    align: "right",
    cell: (p) => <span className="font-semibold">{idr(p.net)}</span>,
    sort: (p) => p.net,
  },
  {
    key: "status",
    header: "Status",
    cell: (p) =>
      p.status === "Paid" ? (
        <StatusBadge tone="success">Paid</StatusBadge>
      ) : (
        <StatusBadge>{p.status}</StatusBadge>
      ),
    sort: (p) => p.status,
  },
];

export function EmployeePayslipsTab({ profile }: ProfileTabContext) {
  const id = profile.employee.id;
  const { data, loading } = useApi(() => employeePayslips(id), [id]);
  const ytd = (data ?? []).filter(
    (p) => p.month.startsWith(String(new Date().getFullYear())) && p.status === "Paid",
  );
  return (
    <div className="space-y-6">
      <StatStrip
        items={[
          {
            label: "Net pay, year to date",
            value: idr(ytd.reduce((a, p) => a + p.net, 0)),
            foot: `${num(ytd.length)} months`,
          },
          { label: "PPh 21, year to date", value: idr(ytd.reduce((a, p) => a + p.pph21, 0)) },
          {
            label: "Latest net pay",
            value: data?.[0] ? idr(data[0].net) : "-",
            foot: data?.[0]?.label,
          },
        ]}
      />
      <DataTable
        layout="detached"
        rows={data}
        loading={loading}
        columns={payslipColumns}
        rowKey={(p) => p.runId}
        onRowClick={(p) => window.open(p.pdfPath, "_blank", "noopener")}
        initialSort={{ key: "period", dir: "desc" }}
        emptyTitle="No payslips yet"
        emptyDescription="Payslips appear here after the first payroll run that includes this employee."
      />
    </div>
  );
}

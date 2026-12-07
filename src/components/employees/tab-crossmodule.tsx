/**
 * Profile tabs that read other modules: Time (attendance and leave) and
 * Payslips (payroll).
 */
import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { FileText } from "lucide-react";
import type { ProfileTabContext } from "@/components/employees/profile-shared";
import { Panel, Metric, EmptyState, LoadingBlock, Segmented } from "@/components/app/page";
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
import { employeeAttendance, employeeTimeOffBalances } from "@/lib/api/time";
import { employeePayslips } from "@/lib/api/payroll";
import { fmtDate, fmtDateDay, fmtDuration, fmtMonth, fmtTime, idr, num, pct } from "@/lib/format";
import { day, monthKey } from "@/mocks/dates";
import { cn } from "@/lib/utils";

const ATT_TONE: Record<string, "success" | "warning" | "danger" | "neutral" | "info" | "plum"> = {
  "On time": "success",
  Late: "warning",
  "Early out": "warning",
  Absent: "danger",
  "Time off": "plum",
  "Day off": "neutral",
  Holiday: "neutral",
};

export function EmployeeTimeTab({ profile }: ProfileTabContext) {
  const id = profile.employee.id;
  const months = [monthKey(0), monthKey(-1), monthKey(-2)];
  const [month, setMonth] = useState(months[0]!);
  const att = useApi(() => employeeAttendance(id, month), [id, month]);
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
        <Segmented
          value={month}
          onChange={setMonth}
          options={months.map((m) => ({ value: m, label: fmtMonth(m) }))}
        />
        <Link to="/time/attendance" className="text-sm font-medium text-primary hover:underline">
          Open attendance
        </Link>
      </div>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Metric
          label="Present days"
          value={rc ? `${num(rc.presentDays)} of ${num(rc.scheduledDays)}` : "-"}
          foot={rc ? `${pct(rc.attendanceRate)} attendance` : " "}
        />
        <Metric
          label="Late"
          value={rc ? num(rc.lateCount) : "-"}
          foot={rc ? `${fmtDuration(rc.lateMinutes)} in total` : " "}
          tone={rc && rc.lateCount > 3 ? "warning" : "default"}
        />
        <Metric
          label="Absent"
          value={rc ? num(rc.absentDays) : "-"}
          foot={rc ? `${num(rc.leaveDays)} days on leave` : " "}
          tone={rc && rc.absentDays > 0 ? "danger" : "default"}
        />
        <Metric
          label="Overtime"
          value={rc ? fmtDuration(rc.overtimeMinutes) : "-"}
          foot="Approved overtime"
        />
      </div>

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
                  <TableHead>Clock in</TableHead>
                  <TableHead>Clock out</TableHead>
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
                      <StatusBadge tone={ATT_TONE[d.status] ?? "neutral"}>
                        {d.status === "Late" && d.lateMinutes ? `Late ${d.lateMinutes}m` : d.status}
                      </StatusBadge>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          ) : (
            <EmptyState title="No attendance recorded for this month" />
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
                    className="flex items-center justify-between px-5 py-2.5 text-sm"
                  >
                    <span>{o.policy.name}</span>
                    <span className="tabular text-muted-foreground">
                      {num(o.used)} days{o.pending ? `, ${num(o.pending)} pending` : ""}
                    </span>
                  </li>
                ))}
              {bal.data && !bal.data.others.some((o) => o.used > 0 || o.pending > 0) ? (
                <li className="px-5 py-4 text-sm text-muted-foreground">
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

export function EmployeePayslipsTab({ profile }: ProfileTabContext) {
  const id = profile.employee.id;
  const { data, loading } = useApi(() => employeePayslips(id), [id]);
  const ytd = (data ?? []).filter(
    (p) => p.month.startsWith(String(new Date().getFullYear())) && p.status === "Paid",
  );
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-3">
        <Metric
          label="Net pay, year to date"
          value={idr(ytd.reduce((a, p) => a + p.net, 0))}
          foot={`${num(ytd.length)} paid months`}
        />
        <Metric
          label="PPh 21, year to date"
          value={idr(ytd.reduce((a, p) => a + p.pph21, 0))}
          foot="Withheld through payroll"
        />
        <Metric
          label="Latest net pay"
          value={data?.[0] ? idr(data[0].net) : "-"}
          foot={data?.[0] ? data[0].label : " "}
          className="col-span-2 lg:col-span-1"
        />
      </div>
      <Panel
        title="Payslips"
        description="Published payslips are also visible to the employee in the SBP People app."
        flush
      >
        {loading && !data ? (
          <LoadingBlock />
        ) : data?.length ? (
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead>Period</TableHead>
                <TableHead>Payment date</TableHead>
                <TableHead className="text-right">Earnings</TableHead>
                <TableHead className="text-right">Deductions</TableHead>
                <TableHead className="text-right">Net pay</TableHead>
                <TableHead>Status</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.map((p) => (
                <TableRow key={p.runId}>
                  <TableCell className="font-medium">
                    <Link
                      to="/payroll/run/$runId"
                      params={{ runId: p.runId }}
                      className="hover:text-primary"
                    >
                      {p.label}
                    </Link>
                  </TableCell>
                  <TableCell className="text-muted-foreground">{fmtDate(p.paymentDate)}</TableCell>
                  <TableCell className="text-right tabular">{idr(p.earnings)}</TableCell>
                  <TableCell className="text-right tabular">{idr(p.deductions)}</TableCell>
                  <TableCell className="text-right font-semibold tabular">{idr(p.net)}</TableCell>
                  <TableCell>
                    <StatusBadge>{p.status}</StatusBadge>
                  </TableCell>
                  <TableCell className="text-right">
                    <a
                      href={p.pdfPath}
                      className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline"
                    >
                      <FileText className="h-4 w-4" /> Payslip
                    </a>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        ) : (
          <EmptyState
            title="No payslips yet"
            description="Payslips appear here after the first payroll run that includes this employee."
          />
        )}
      </Panel>
    </div>
  );
}

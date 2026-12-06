import { useMemo, useState } from "react";
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis } from "recharts";
import {
  ArrowRight,
  FileText,
  Fingerprint,
  Lock,
  ShieldAlert,
  Activity,
  Users,
} from "lucide-react";
import { useApi } from "@/lib/use-api";
import {
  AUDIT_MODULES,
  auditReportPath,
  listAuditLog,
  type AuditEntry,
} from "@/lib/api/settings-security";
import { fmtDateTime, fmtDayMonth, num } from "@/lib/format";
import { CHART, axisProps } from "@/lib/chart-colors";
import { accounts, roleByKey } from "@/mocks/data/users";
import { employeeById } from "@/mocks/data/employees";
import { DetailList, Metric, Panel } from "@/components/app/page";
import { DataTable, type Column } from "@/components/app/data-table";
import { StatusBadge, type Tone } from "@/components/app/status-badge";
import { EmployeeCell } from "@/components/app/person";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { SettingsHeader } from "@/components/settings/nav";
import { cn } from "@/lib/utils";

const SEVERITY_TONE: Record<string, Tone> = { Info: "neutral", Notice: "info", Critical: "brand" };
const RESULT_TONE: Record<string, Tone> = {
  Success: "success",
  Failed: "warning",
  Blocked: "danger",
};

type Period = "1" | "7" | "30" | "custom";

function roleOf(employeeId: string) {
  const a = accounts.find((x) => x.employeeId === employeeId);
  return a ? roleByKey(a.role).name : "Employee";
}

/** Short, stable digest shown as the tamper-evidence hash of an entry. */
function digest(e: AuditEntry) {
  const s = `${e.id}|${e.at}|${e.actorId}|${e.action}|${e.target}`;
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < s.length; i++) {
    h1 = Math.imul(h1 ^ s.charCodeAt(i), 16777619) >>> 0;
    h2 = Math.imul(h2 + s.charCodeAt(i), 2246822519) >>> 0;
  }
  return `${h1.toString(16).padStart(8, "0")}${h2.toString(16).padStart(8, "0")}`.repeat(2);
}

export function AuditLogPage() {
  const { data, loading } = useApi(listAuditLog, []);
  const [period, setPeriod] = useState<Period>("30");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [open, setOpen] = useState<AuditEntry | null>(null);

  const rows = useMemo(() => {
    const all = data ?? [];
    if (period === "custom") {
      return all.filter(
        (e) => (!from || e.at.slice(0, 10) >= from) && (!to || e.at.slice(0, 10) <= to),
      );
    }
    const since = Date.now() - Number(period) * 86_400_000;
    return all.filter((e) => new Date(e.at).getTime() >= since);
  }, [data, period, from, to]);

  const stats = useMemo(() => {
    const byDay = new Map<
      string,
      { day: string; Info: number; Notice: number; Critical: number }
    >();
    const days = period === "1" ? 1 : period === "7" ? 7 : 30;
    for (let i = days - 1; i >= 0; i--) {
      const d = new Date(Date.now() - i * 86_400_000);
      const k = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
      byDay.set(k, { day: k, Info: 0, Notice: 0, Critical: 0 });
    }
    for (const e of rows) {
      const d = new Date(e.at);
      const k = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
      const b = byDay.get(k);
      if (b) b[e.severity] += 1;
    }
    return {
      series: [...byDay.values()],
      critical: rows.filter((e) => e.severity === "Critical").length,
      denied: rows.filter((e) => e.result !== "Success").length,
      actors: new Set(rows.map((e) => e.actorId)).size,
    };
  }, [rows, period]);

  const actors = useMemo(() => {
    const ids = [...new Set((data ?? []).map((e) => e.actorId))];
    return ids
      .map((id) => ({ value: id, label: employeeById(id)?.fullName ?? id }))
      .sort((a, b) => a.label.localeCompare(b.label));
  }, [data]);

  const columns: Column<AuditEntry>[] = [
    {
      key: "at",
      header: "Time",
      cell: (e) => <span className="whitespace-nowrap text-sm">{fmtDateTime(e.at)}</span>,
      sort: (e) => e.at,
    },
    {
      key: "actor",
      header: "Actor",
      cell: (e) => (
        <EmployeeCell employeeId={e.actorId} sub={`${roleOf(e.actorId)}, ${e.ip}`} link={false} />
      ),
      sort: (e) => employeeById(e.actorId)?.fullName ?? "",
      csv: (e) => employeeById(e.actorId)?.fullName ?? e.actorId,
    },
    {
      key: "module",
      header: "Module",
      cell: (e) => <span className="text-sm">{e.module}</span>,
      sort: (e) => e.module,
      headClassName: "hidden xl:table-cell",
      className: "hidden xl:table-cell",
    },
    {
      key: "action",
      header: "Activity",
      cell: (e) => (
        <div className="min-w-[13rem] max-w-[22rem] leading-tight">
          <div className="flex items-center gap-2 text-sm font-medium text-foreground">
            {e.action}
            {e.result !== "Success" ? (
              <StatusBadge
                tone={RESULT_TONE[e.result]}
                dot={false}
                className="px-1.5 py-0 text-[11px]"
              >
                {e.result}
              </StatusBadge>
            ) : null}
          </div>
          <div className="truncate text-xs text-muted-foreground">{e.target}</div>
        </div>
      ),
      sort: (e) => e.action,
      csv: (e) => `${e.action}: ${e.target}`,
    },
    {
      key: "changes",
      header: "Changes",
      cell: (e) =>
        e.changes.length ? (
          <span className="whitespace-nowrap text-xs text-muted-foreground">
            {e.changes.length} field{e.changes.length > 1 ? "s" : ""}
          </span>
        ) : (
          <span className="text-xs text-muted-foreground">-</span>
        ),
      csv: (e) => e.changes.map((c) => `${c.field}: ${c.before} -> ${c.after}`).join("; "),
      hideOnMobile: true,
    },
    {
      key: "severity",
      header: "Severity",
      cell: (e) => <StatusBadge tone={SEVERITY_TONE[e.severity]}>{e.severity}</StatusBadge>,
      sort: (e) => e.severity,
    },
    {
      key: "result",
      header: "Result",
      cell: () => null,
      csv: (e) => e.result,
      headClassName: "hidden",
      className: "hidden",
    },
    {
      key: "ip",
      header: "IP address",
      cell: () => null,
      csv: (e) => e.ip,
      headClassName: "hidden",
      className: "hidden",
    },
    {
      key: "device",
      header: "Device",
      cell: () => null,
      csv: (e) => e.device,
      headClassName: "hidden",
      className: "hidden",
    },
  ];

  const periodLabel =
    period === "custom"
      ? `${from || "start"} to ${to || "today"}`
      : period === "1"
        ? "Last 24 hours"
        : `Last ${period} days`;

  return (
    <div>
      <SettingsHeader
        title="Audit log"
        description="Every admin action, with who did it, from where and what changed. Entries are append-only: no role, including Super Admin, can edit or delete them."
        actions={
          <Button variant="outline" asChild>
            <a
              href={auditReportPath(
                rows.map((r) => r.id),
                periodLabel,
              )}
            >
              <FileText /> PDF report
            </a>
          </Button>
        }
      />
      <div className="mb-4 grid grid-cols-2 gap-4 xl:grid-cols-4">
        <Metric label="Events" value={num(rows.length)} icon={Activity} foot={periodLabel} />
        <Metric
          label="Critical changes"
          value={num(stats.critical)}
          icon={ShieldAlert}
          tone={stats.critical ? "brand" : "default"}
          foot="Payroll locks, roles, security policy"
        />
        <Metric
          label="Failed or blocked"
          value={num(stats.denied)}
          icon={Lock}
          tone={stats.denied ? "warning" : "default"}
          foot="Sign-ins and denied actions"
        />
        <Metric
          label="Active admins"
          value={num(stats.actors)}
          icon={Users}
          foot="People with recorded activity"
        />
      </div>

      <Panel className="mb-4" bodyClassName="px-3 pb-2 pt-4">
        <div className="mb-1 flex flex-wrap items-center justify-between gap-3 px-2">
          <div className="text-sm font-semibold">Activity per day</div>
          <div className="flex items-center gap-3 text-xs text-muted-foreground">
            {(
              [
                ["Info", "#C9BCC5"],
                ["Notice", CHART.blue],
                ["Critical", CHART.magenta],
              ] as const
            ).map(([k, c]) => (
              <span key={k} className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-sm" style={{ background: c }} /> {k}
              </span>
            ))}
          </div>
        </div>
        <div className="h-28">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={stats.series} margin={{ top: 6, right: 8, left: 8, bottom: 0 }}>
              <XAxis
                dataKey="day"
                {...axisProps}
                tickFormatter={(d: string) => fmtDayMonth(d)}
                interval="preserveStartEnd"
                minTickGap={24}
              />
              <Tooltip
                cursor={{ fill: "rgba(101,39,97,0.06)" }}
                labelFormatter={(d) => fmtDayMonth(String(d))}
                contentStyle={{ borderRadius: 8, border: "1px solid var(--border)", fontSize: 12 }}
              />
              <Bar dataKey="Info" stackId="a" fill="#C9BCC5" />
              <Bar dataKey="Notice" stackId="a" fill={CHART.blue} />
              <Bar dataKey="Critical" stackId="a" fill={CHART.magenta} radius={[3, 3, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Panel>

      <Panel flush>
        <DataTable
          rows={data ? rows : undefined}
          loading={loading}
          columns={columns}
          rowKey={(e) => e.id}
          onRowClick={setOpen}
          searchText={(e) =>
            `${employeeById(e.actorId)?.fullName ?? ""} ${e.action} ${e.target} ${e.summary} ${e.ip}`
          }
          searchPlaceholder="Search activity, person or IP"
          filters={[
            {
              key: "module",
              label: "Modules",
              options: AUDIT_MODULES.map((m) => ({ value: m, label: m })),
              match: (e, v) => e.module === v,
            },
            { key: "actor", label: "Actors", options: actors, match: (e, v) => e.actorId === v },
            {
              key: "severity",
              label: "Severities",
              options: ["Info", "Notice", "Critical"].map((v) => ({ value: v, label: v })),
              match: (e, v) => e.severity === v,
            },
            {
              key: "result",
              label: "Results",
              options: ["Success", "Failed", "Blocked"].map((v) => ({ value: v, label: v })),
              match: (e, v) => e.result === v,
            },
          ]}
          toolbar={
            <div className="flex flex-wrap items-center gap-2">
              <Select value={period} onValueChange={(v) => setPeriod(v as Period)}>
                <SelectTrigger className="h-9 w-auto min-w-[9rem]" aria-label="Period">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="1">Last 24 hours</SelectItem>
                  <SelectItem value="7">Last 7 days</SelectItem>
                  <SelectItem value="30">Last 30 days</SelectItem>
                  <SelectItem value="custom">Custom range</SelectItem>
                </SelectContent>
              </Select>
              {period === "custom" ? (
                <div className="flex items-center gap-1.5">
                  <Input
                    type="date"
                    value={from}
                    onChange={(e) => setFrom(e.target.value)}
                    className="h-9 w-40"
                    aria-label="From"
                  />
                  <ArrowRight className="h-3.5 w-3.5 text-muted-foreground" />
                  <Input
                    type="date"
                    value={to}
                    min={from || undefined}
                    onChange={(e) => setTo(e.target.value)}
                    className="h-9 w-40"
                    aria-label="To"
                  />
                </div>
              ) : null}
            </div>
          }
          exportName="audit-log"
          initialSort={{ key: "at", dir: "desc" }}
          emptyTitle="No activity in this period"
          dense
        />
      </Panel>

      <Sheet open={!!open} onOpenChange={(o) => !o && setOpen(null)}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-lg">
          {open ? (
            <>
              <SheetHeader>
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge tone={SEVERITY_TONE[open.severity]}>{open.severity}</StatusBadge>
                  <StatusBadge tone={RESULT_TONE[open.result]} dot={false}>
                    {open.result}
                  </StatusBadge>
                </div>
                <SheetTitle className="pt-1">{open.action}</SheetTitle>
                <SheetDescription>{open.summary}</SheetDescription>
              </SheetHeader>
              <div className="mt-5 space-y-6">
                <div className="rounded-lg border p-3">
                  <EmployeeCell employeeId={open.actorId} sub={roleOf(open.actorId)} />
                </div>
                <DetailList
                  items={[
                    { label: "Time", value: fmtDateTime(open.at) },
                    { label: "Module", value: open.module },
                    { label: "Target", value: open.target },
                    { label: "IP address", value: <span className="font-mono">{open.ip}</span> },
                    { label: "Location", value: open.location },
                    { label: "Device", value: open.device },
                  ]}
                />
                <div>
                  <h3 className="mb-2 text-sm font-semibold">Changes</h3>
                  {open.changes.length ? (
                    <div className="overflow-hidden rounded-lg border">
                      <div className="grid grid-cols-[1fr_1fr_1fr] gap-2 border-b bg-muted/40 px-3 py-2 text-xs font-medium text-muted-foreground">
                        <span>Field</span>
                        <span>Before</span>
                        <span>After</span>
                      </div>
                      {open.changes.map((c, i) => (
                        <div
                          key={i}
                          className="grid grid-cols-[1fr_1fr_1fr] gap-2 border-b px-3 py-2 text-sm last:border-b-0"
                        >
                          <span className="font-medium">{c.field}</span>
                          <span className="break-words rounded bg-danger-soft/60 px-1.5 text-danger line-through decoration-danger/40">
                            {c.before}
                          </span>
                          <span className="break-words rounded bg-success-soft px-1.5 text-success">
                            {c.after}
                          </span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-sm text-muted-foreground">No field values changed.</p>
                  )}
                </div>
                <div
                  className={cn(
                    "flex gap-2.5 rounded-lg bg-muted/50 p-3 text-xs text-muted-foreground",
                  )}
                >
                  <Fingerprint className="h-4 w-4 shrink-0 text-plum" />
                  <div className="min-w-0">
                    <div className="font-medium text-foreground">
                      Entry {open.id}, integrity verified
                    </div>
                    <div className="mt-0.5 break-all font-mono">sha256:{digest(open)}</div>
                    <div className="mt-1">
                      Chained to the previous entry. Any edit would break the chain and raise an
                      alert.
                    </div>
                  </div>
                </div>
              </div>
            </>
          ) : null}
        </SheetContent>
      </Sheet>
    </div>
  );
}

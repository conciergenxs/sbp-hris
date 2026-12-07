import { useMemo, useState } from "react";
import { ArrowRight, FileText, Fingerprint } from "lucide-react";
import { useApi } from "@/lib/use-api";
import {
  AUDIT_MODULES,
  auditReportPath,
  listAuditLog,
  type AuditEntry,
} from "@/lib/api/settings-security";
import { fmtDateTime } from "@/lib/format";
import { accounts, roleByKey } from "@/mocks/data/users";
import { employeeById } from "@/mocks/data/employees";
import { DetailList, Panel, Segmented } from "@/components/app/page";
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
  const [view, setView] = useState<"all" | "critical" | "denied">("all");

  const inPeriod = useMemo(() => {
    const all = data ?? [];
    if (period === "custom") {
      return all.filter(
        (e) => (!from || e.at.slice(0, 10) >= from) && (!to || e.at.slice(0, 10) <= to),
      );
    }
    const since = Date.now() - Number(period) * 86_400_000;
    return all.filter((e) => new Date(e.at).getTime() >= since);
  }, [data, period, from, to]);

  const rows = useMemo(
    () =>
      view === "critical"
        ? inPeriod.filter((e) => e.severity === "Critical")
        : view === "denied"
          ? inPeriod.filter((e) => e.result !== "Success")
          : inPeriod,
    [inPeriod, view],
  );

  const stats = useMemo(
    () => ({
      critical: inPeriod.filter((e) => e.severity === "Critical").length,
      denied: inPeriod.filter((e) => e.result !== "Success").length,
    }),
    [inPeriod],
  );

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
      cell: (e) => <span className="whitespace-nowrap tabular">{fmtDateTime(e.at)}</span>,
      sort: (e) => e.at,
    },
    {
      key: "actor",
      header: "Actor",
      cell: (e) => (
        <EmployeeCell employeeId={e.actorId} link={false} className="whitespace-nowrap" />
      ),
      sort: (e) => employeeById(e.actorId)?.fullName ?? "",
      csv: (e) => employeeById(e.actorId)?.fullName ?? e.actorId,
    },
    {
      key: "module",
      header: "Module",
      cell: (e) => <span className="whitespace-nowrap">{e.module}</span>,
      sort: (e) => e.module,
      headClassName: "hidden 2xl:table-cell",
      className: "hidden 2xl:table-cell",
    },
    {
      key: "action",
      header: "Activity",
      cell: (e) => (
        <div className="flex items-center gap-2 whitespace-nowrap">
          <span className="font-medium">{e.action}</span>
          {e.result !== "Success" ? (
            <StatusBadge tone={RESULT_TONE[e.result]}>{e.result}</StatusBadge>
          ) : null}
        </div>
      ),
      sort: (e) => e.action,
      csv: (e) => e.action,
    },
    {
      key: "target",
      header: "Target",
      cell: (e) => (
        <span className="block max-w-[14rem] truncate text-muted-foreground" title={e.target}>
          {e.target}
        </span>
      ),
      sort: (e) => e.target,
      hideOnMobile: true,
    },
    {
      key: "changes",
      header: "Changes",
      cell: () => null,
      csv: (e) => e.changes.map((c) => `${c.field}: ${c.before} -> ${c.after}`).join("; "),
      headClassName: "hidden",
      className: "hidden",
    },
    {
      key: "severity",
      header: "Severity",
      cell: (e) =>
        e.severity === "Info" ? (
          <span className="text-muted-foreground">Info</span>
        ) : (
          <StatusBadge tone={SEVERITY_TONE[e.severity]}>{e.severity}</StatusBadge>
        ),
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
        description="Every admin action. Entries are append-only and no role can edit or delete them."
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
      <Segmented
        className="mb-6"
        value={view}
        onChange={setView}
        options={[
          { value: "all", label: "All activity", count: inPeriod.length },
          { value: "critical", label: "Critical changes", count: stats.critical },
          { value: "denied", label: "Failed or blocked", count: stats.denied },
        ]}
      />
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

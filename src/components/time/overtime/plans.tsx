import { useEffect, useMemo, useState } from "react";
import { Check, Loader2, Users, X } from "lucide-react";
import { toast } from "sonner";
import { Panel, Metric, DetailList, EmptyState, LoadingBlock } from "@/components/app/page";
import { DataTable, type Column } from "@/components/app/data-table";
import { EmployeeCell, PersonAvatar } from "@/components/app/person";
import { StatusBadge } from "@/components/app/status-badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  ApprovalTimeline,
  DateField,
  DecisionDialog,
  FilterSelect,
  MonthSelect,
  RequestBadge,
  ReviewButton,
} from "@/components/time/shared";
import { cn } from "@/lib/utils";
import { fmtDate, fmtDateDay, fmtDuration, idr, idrShort, num } from "@/lib/format";
import { useApi, useMutation } from "@/lib/use-api";
import { useScope, useSession } from "@/lib/session";
import {
  cancelPlanAssignment,
  createPlan,
  decidePlan,
  listOvertimeMonth,
  listPlans,
  type OvertimeMonthRow,
  type OvertimePlan,
} from "@/lib/api/time";
import { branches, branchById, departments } from "@/mocks/data/company";
import { employeeById, employees } from "@/mocks/data/employees";
import { day, monthKey } from "@/mocks/dates";

export function PlansView({
  focusId,
  newOpen,
  onNewOpenChange,
}: {
  focusId?: string;
  newOpen: boolean;
  onNewOpenChange: (o: boolean) => void;
}) {
  const session = useSession();
  const scope = useScope();
  const { data, loading } = useApi(listPlans, []);
  const [openId, setOpenId] = useState<string | null>(focusId ?? null);
  const [decision, setDecision] = useState<"approved" | "rejected" | null>(null);
  const decide = useMutation(decidePlan);
  const cancelOne = useMutation(cancelPlanAssignment);
  useEffect(() => {
    if (focusId) setOpenId(focusId);
  }, [focusId]);
  const rows = useMemo(
    () =>
      (data ?? []).filter((p) => scope.entityIds.includes(branchById(p.branchId)?.entityId ?? "")),
    [data, scope],
  );
  const open = rows.find((p) => p.id === openId) ?? null;

  const columns: Column<OvertimePlan>[] = [
    {
      key: "name",
      header: "Plan",
      cell: (p) => (
        <span className="block max-w-[15rem] truncate font-medium" title={p.name}>
          {p.name}
        </span>
      ),
      sort: (p) => p.name,
      csv: (p) => p.name,
    },
    {
      key: "site",
      header: "Site",
      cell: (p) => <span className="text-muted-foreground">{branchById(p.branchId)?.name}</span>,
      sort: (p) => branchById(p.branchId)?.name,
      hideOnMobile: true,
    },
    { key: "date", header: "Date", cell: (p) => fmtDate(p.date), sort: (p) => p.date },
    {
      key: "time",
      header: "Time",
      cell: (p) => (
        <span className="tabular">
          {p.startTime}
          <span className="text-muted-foreground"> ({fmtDuration(p.minutes)})</span>
        </span>
      ),
      csv: (p) => `${p.startTime}, ${fmtDuration(p.minutes)}`,
      hideOnMobile: true,
    },
    {
      key: "people",
      header: "Employees",
      align: "right",
      cell: (p) => num(p.employeeIds.length),
      sort: (p) => p.employeeIds.length,
    },
    {
      key: "claims",
      header: "Claimed",
      align: "right",
      cell: (p) => {
        const c = Object.values(p.claims);
        const done = c.filter((x) => x !== "Not yet claimed").length;
        return p.status === "approved" ? (
          `${done} of ${c.length}`
        ) : (
          <span className="text-muted-foreground">-</span>
        );
      },
      hideOnMobile: true,
    },
    {
      key: "status",
      header: "Status",
      cell: (p) => <RequestBadge status={p.status} steps={p.steps} />,
      sort: (p) => p.status,
      csv: (p) => p.status,
    },
    {
      key: "actions",
      header: "",
      align: "right",
      cell: (p) =>
        p.status === "pending" ? <ReviewButton onClick={() => setOpenId(p.id)} /> : null,
    },
  ];

  return (
    <>
      <Panel flush>
        <DataTable
          rows={data ? rows : undefined}
          loading={loading}
          columns={columns}
          rowKey={(p) => p.id}
          searchText={(p) => p.name}
          searchPlaceholder="Search plans"
          onRowClick={(p) => setOpenId(p.id)}
          exportName="overtime-plans"
          initialSort={{ key: "date", dir: "desc" }}
          emptyTitle="No overtime plans"
          emptyDescription="Plan overtime for a team ahead of time."
        />
      </Panel>
      <Sheet open={!!open} onOpenChange={(o) => !o && setOpenId(null)}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-xl">
          {open ? (
            <>
              <SheetHeader>
                <SheetTitle>{open.name}</SheetTitle>
                <SheetDescription>{fmtDateDay(open.date)}</SheetDescription>
              </SheetHeader>
              <div className="space-y-5">
                <div className="flex items-center justify-between">
                  <span className="text-sm text-muted-foreground">
                    Planned by{" "}
                    <span className="text-foreground">
                      {employeeById(open.createdBy)?.fullName}
                    </span>
                  </span>
                  <RequestBadge status={open.status} steps={open.steps} />
                </div>
                <DetailList
                  items={[
                    { label: "Site", value: branchById(open.branchId)?.name },
                    { label: "Start", value: open.startTime },
                    { label: "Planned duration", value: fmtDuration(open.minutes) },
                    { label: "Employees", value: open.employeeIds.length },
                    { label: "Reason", value: open.reason },
                  ]}
                />
                <div>
                  <p className="mb-2 text-sm font-semibold">Assigned employees</p>
                  <ul className="divide-y border-y">
                    {open.employeeIds.map((id) => {
                      const e = employeeById(id)!;
                      const claim = open.claims[id] ?? "Not yet claimed";
                      return (
                        <li key={id} className="flex h-12 items-center gap-3">
                          <PersonAvatar name={e.fullName} hue={e.avatarHue} size={28} />
                          <span className="min-w-0 flex-1 truncate text-sm">{e.fullName}</span>
                          {claim === "Claimed" ? (
                            <StatusBadge tone="warning" dot>
                              Claimed, to review
                            </StatusBadge>
                          ) : (
                            <span
                              className={cn(
                                "text-sm",
                                claim !== "Approved" && "text-muted-foreground",
                              )}
                            >
                              {claim}
                            </span>
                          )}
                          {claim === "Not yet claimed" &&
                          open.status !== "rejected" &&
                          open.status !== "cancelled" ? (
                            <Button
                              size="sm"
                              variant="ghost"
                              className="text-muted-foreground"
                              disabled={cancelOne.pending}
                              onClick={async () => {
                                try {
                                  await cancelOne.run(open.id, id);
                                  toast.success(`${e.firstName} removed from the plan`);
                                } catch (err) {
                                  toast.error(
                                    err instanceof Error ? err.message : "Something went wrong",
                                  );
                                }
                              }}
                            >
                              Remove
                            </Button>
                          ) : null}
                        </li>
                      );
                    })}
                  </ul>
                </div>
                <div>
                  <p className="mb-2 text-sm font-semibold">Planning approval</p>
                  <ApprovalTimeline steps={open.steps} submittedAt={open.submittedAt} />
                </div>
                {open.status === "pending" ? (
                  <div className="flex gap-2 border-t bg-background py-4 sticky -bottom-6 -mx-6 -mb-6 px-6">
                    <Button onClick={() => setDecision("approved")}>
                      <Check /> Approve plan
                    </Button>
                    <Button variant="outline" onClick={() => setDecision("rejected")}>
                      <X /> Reject
                    </Button>
                  </div>
                ) : null}
              </div>
            </>
          ) : null}
        </SheetContent>
      </Sheet>
      <DecisionDialog
        open={!!decision}
        onOpenChange={(o) => !o && setDecision(null)}
        decision={decision ?? "approved"}
        title={decision === "rejected" ? "Reject overtime plan" : "Approve overtime plan"}
        description={
          decision === "approved"
            ? "Assigned employees are notified and can claim the overtime after the work is done."
            : undefined
        }
        onConfirm={async (note) => {
          if (!open || !decision) return;
          await decide.run(open.id, session.employee.id, decision, note);
        }}
      />
      <PlanDialog open={newOpen} onOpenChange={onNewOpenChange} />
    </>
  );
}

function PlanDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const session = useSession();
  const scope = useScope();
  const sites = branches.filter((b) => scope.entityIds.includes(b.entityId));
  const [name, setName] = useState("");
  const [site, setSite] = useState(sites[0]?.id ?? "");
  const [date, setDate] = useState(day(2));
  const [start, setStart] = useState("15:30");
  const [minutes, setMinutes] = useState("120");
  const [reason, setReason] = useState("");
  const [dept, setDept] = useState("all");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [error, setError] = useState<string | null>(null);
  const m = useMutation(createPlan);
  useEffect(() => {
    if (open) {
      setName("");
      setDate(day(2));
      setReason("");
      setSelected(new Set());
      setError(null);
    }
  }, [open]);
  const pool = employees.filter(
    (e) =>
      e.active &&
      e.branchId === site &&
      scope.visibleEmployee(e) &&
      (dept === "all" || e.departmentId === dept),
  );
  const submit = async () => {
    try {
      await m.run(
        {
          name,
          date,
          branchId: site,
          startTime: start,
          minutes: Number(minutes),
          employeeIds: [...selected],
          reason,
        },
        session.employee.id,
      );
      toast.success("Overtime plan submitted for approval");
      onOpenChange(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong");
    }
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Plan overtime</DialogTitle>
          <DialogDescription>
            Goes for approval first. Employees claim the hours after the work.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1.5">
            <Label htmlFor="pl-name">Plan name</Label>
            <Input
              id="pl-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Export order, sewing line 2"
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>Site</Label>
              <Select
                value={site}
                onValueChange={(v) => {
                  setSite(v);
                  setSelected(new Set());
                }}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {sites.map((b) => (
                    <SelectItem key={b.id} value={b.id}>
                      {b.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Date</Label>
              <DateField value={date} onChange={setDate} min={day(0)} max={day(60)} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="pl-start">Start</Label>
              <Input
                id="pl-start"
                type="time"
                value={start}
                onChange={(e) => setStart(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Duration</Label>
              <Select value={minutes} onValueChange={setMinutes}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {[60, 90, 120, 150, 180, 240].map((v) => (
                    <SelectItem key={v} value={String(v)}>
                      {fmtDuration(v)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <Label>Employees ({selected.size} selected)</Label>
              <div className="flex items-center gap-2">
                <FilterSelect
                  value={dept}
                  onChange={setDept}
                  allLabel="All departments"
                  options={departments.map((d) => ({ value: d.id, label: d.name }))}
                  className="h-8 min-w-0 text-xs"
                />
                <button
                  type="button"
                  className="cursor-pointer whitespace-nowrap text-xs text-primary hover:underline"
                  onClick={() => setSelected(new Set(pool.map((e) => e.id)))}
                >
                  Select all
                </button>
              </div>
            </div>
            <div className="max-h-48 overflow-y-auto rounded-md border">
              {pool.length === 0 ? (
                <p className="px-3 py-4 text-center text-sm text-muted-foreground">
                  No employees at this site.
                </p>
              ) : null}
              {pool.map((e) => (
                <label
                  key={e.id}
                  className="flex cursor-pointer items-center gap-2.5 border-b px-3 py-1.5 text-sm last:border-b-0 hover:bg-muted/40"
                >
                  <Checkbox
                    checked={selected.has(e.id)}
                    onCheckedChange={(v) =>
                      setSelected((s) => {
                        const n = new Set(s);
                        if (v) n.add(e.id);
                        else n.delete(e.id);
                        return n;
                      })
                    }
                  />
                  <span className="truncate">{e.fullName}</span>
                  <span className="ml-auto text-xs text-muted-foreground">{e.employeeId}</span>
                </label>
              ))}
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="pl-reason">Reason</Label>
            <Textarea
              id="pl-reason"
              rows={2}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          </div>
          {error ? <p className="text-sm text-danger">{error}</p> : null}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={m.pending}>
            {m.pending ? <Loader2 className="animate-spin" /> : null}
            Submit plan
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function MonthlySummaryView() {
  const scope = useScope();
  const [month, setMonth] = useState(monthKey(0));
  const [site, setSite] = useState("all");
  const { data, loading } = useApi(() => listOvertimeMonth(month), [month]);
  const rows = useMemo(
    () =>
      (data ?? []).filter((r) => {
        const e = employeeById(r.employeeId);
        return e && scope.visibleEmployee(e) && (site === "all" || e.branchId === site);
      }),
    [data, scope, site],
  );
  const total = rows.reduce((s, r) => s + r.amount, 0);
  const hours = rows.reduce((s, r) => s + r.hours, 0);
  const bySite = useMemo(() => {
    const m = new Map<string, number>();
    for (const r of rows) {
      const b = employeeById(r.employeeId)!.branchId;
      m.set(b, (m.get(b) ?? 0) + r.amount);
    }
    return [...m.entries()].sort((a, b) => b[1] - a[1]);
  }, [rows]);
  const max = Math.max(1, ...bySite.map(([, v]) => v));
  const nearLimit = rows.filter((r) => r.maxWeekHours > 14).length;

  const columns: Column<OvertimeMonthRow>[] = [
    {
      key: "employee",
      header: "Employee",
      cell: (r) => <EmployeeCell employeeId={r.employeeId} link={false} />,
      sort: (r) => employeeById(r.employeeId)?.fullName,
      className: "min-w-[13rem]",
    },
    {
      key: "site",
      header: "Site",
      cell: (r) => (
        <span className="text-muted-foreground">
          {branchById(employeeById(r.employeeId)?.branchId ?? "")?.name}
        </span>
      ),
      sort: (r) => employeeById(r.employeeId)?.branchId,
      hideOnMobile: true,
    },
    {
      key: "requests",
      header: "Requests",
      cell: () => null,
      csv: (r) => r.requests,
      className: "hidden",
      headClassName: "hidden",
    },
    {
      key: "workday",
      header: "Workday",
      align: "right",
      cell: (r) =>
        r.workdayHours ? (
          `${num(r.workdayHours, 1)} h`
        ) : (
          <span className="text-muted-foreground">-</span>
        ),
      sort: (r) => r.workdayHours,
      csv: (r) => r.workdayHours,
    },
    {
      key: "rest",
      header: "Rest day",
      align: "right",
      cell: (r) =>
        r.restDayHours ? (
          `${num(r.restDayHours, 1)} h`
        ) : (
          <span className="text-muted-foreground">-</span>
        ),
      sort: (r) => r.restDayHours,
      csv: (r) => r.restDayHours,
      hideOnMobile: true,
    },
    {
      key: "holiday",
      header: "Holiday",
      align: "right",
      cell: (r) =>
        r.holidayHours ? (
          `${num(r.holidayHours, 1)} h`
        ) : (
          <span className="text-muted-foreground">-</span>
        ),
      sort: (r) => r.holidayHours,
      csv: (r) => r.holidayHours,
      hideOnMobile: true,
    },
    {
      key: "hours",
      header: "Total",
      align: "right",
      cell: (r) => <span className="font-medium">{num(r.hours, 1)} h</span>,
      sort: (r) => r.hours,
    },
    {
      key: "week",
      header: "Busiest week",
      align: "right",
      cell: (r) =>
        r.maxWeekHours > 14 ? (
          <StatusBadge tone="warning">{`${num(r.maxWeekHours, 1)} h`}</StatusBadge>
        ) : (
          `${num(r.maxWeekHours, 1)} h`
        ),
      sort: (r) => r.maxWeekHours,
      hideOnMobile: true,
    },
    {
      key: "amount",
      header: "Overtime pay",
      align: "right",
      cell: (r) => <span className="font-medium">{idr(r.amount)}</span>,
      sort: (r) => r.amount,
    },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <MonthSelect value={month} onChange={setMonth} back={3} />
        <FilterSelect
          value={site}
          onChange={setSite}
          allLabel="All sites"
          options={branches
            .filter((b) => scope.entityIds.includes(b.entityId))
            .map((b) => ({ value: b.id, label: b.name }))}
        />
      </div>
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
        <div className="grid grid-cols-2 gap-5">
          <Metric label="Overtime pay" value={idrShort(total)} foot="Approved, paid next payroll" />
          <Metric label="Overtime hours" value={`${num(hours, 0)} h`} />
          <Metric label="Employees with overtime" value={num(rows.length)} />
          <Metric
            label="Near the weekly limit"
            value={num(nearLimit)}
            foot="Busiest week over 14 h"
            tone={nearLimit ? "warning" : "default"}
          />
        </div>
        <Panel title="Overtime pay by site">
          {loading && !data ? (
            <LoadingBlock className="py-6" />
          ) : bySite.length === 0 ? (
            <EmptyState title="No approved overtime this month" className="py-6" />
          ) : (
            <ul className="space-y-3">
              {bySite.map(([b, v]) => (
                <li key={b} className="grid grid-cols-[10rem_1fr_5rem] items-center gap-3 text-sm">
                  <span className="truncate">{branchById(b)?.name}</span>
                  <span className="h-2 rounded-full bg-muted">
                    <span
                      className="block h-full rounded-full bg-plum"
                      style={{ width: `${(v / max) * 100}%` }}
                    />
                  </span>
                  <span className="text-right tabular">{idrShort(v)}</span>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
      <Panel flush>
        <DataTable
          rows={data ? rows : undefined}
          loading={loading}
          columns={columns}
          rowKey={(r) => r.employeeId}
          searchText={(r) => employeeById(r.employeeId)?.fullName ?? ""}
          searchPlaceholder="Search employees"
          exportName={`overtime-summary-${month}`}
          initialSort={{ key: "amount", dir: "desc" }}
          emptyTitle="No approved overtime this month"
        />
      </Panel>
    </div>
  );
}

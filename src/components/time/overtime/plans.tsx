/**
 * Talenta's Overtime planning: plans go through planning approval, then each
 * assigned employee claims the overtime after doing it, and the claim goes
 * through approval to payroll. Two views, as in Talenta: by plan, and by
 * employee. Monthly summary is an SBP extra.
 */
import { SheetActions } from "@/components/app/sheet-actions";
import { useEffect, useMemo, useState } from "react";
import { Check, Loader2, Minus, UserPlus, Users, X } from "lucide-react";
import { toast } from "sonner";
import {
  Panel,
  Metric,
  DetailList,
  EmptyState,
  LoadingBlock,
  Segmented,
} from "@/components/app/page";
import { DataTable, type Column } from "@/components/app/data-table";
import { EmployeeCell, PersonAvatar } from "@/components/app/person";
import { StatusBadge, type Tone } from "@/components/app/status-badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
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
  ApprovalTimeline,
  DateField,
  DecisionDialog,
  FilterSelect,
  MonthSelect,
  RequestBadge,
  ReviewButton,
} from "@/components/time/shared";
import { EmployeeMultiPicker } from "@/components/employees/employee-multi-picker";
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
import {
  listPlanAssignments,
  plannedMinutes,
  type ClaimView,
  type PlanAssignment,
} from "@/lib/api/time-overtime";
import { branches, branchById } from "@/mocks/data/company";
import { companyColumn, companyName, companyOptions } from "@/components/app/company";
import { employeeById } from "@/mocks/data/employees";
import { day, monthKey } from "@/mocks/dates";

const CLAIM_TONE: Record<ClaimView, Tone> = {
  "Not yet claimed": "neutral",
  Claimed: "warning",
  Approved: "success",
  Rejected: "danger",
  Cancelled: "neutral",
};

export function ClaimBadge({ claim }: { claim: ClaimView }) {
  return (
    <StatusBadge tone={CLAIM_TONE[claim]} dot={claim === "Claimed"}>
      {claim === "Claimed" ? "Claimed, awaiting approval" : claim}
    </StatusBadge>
  );
}

/** Talenta: an assignment can be cancelled only before it's claimed, or after its claim was rejected. */
const canCancel = (a: { claim: ClaimView; planStatus: string }) =>
  (a.claim === "Not yet claimed" || a.claim === "Rejected") &&
  a.planStatus !== "rejected" &&
  a.planStatus !== "cancelled";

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
  const assignments = useApi(listPlanAssignments, []);
  const [view, setView] = useState<"plans" | "employees">("plans");
  const [openId, setOpenId] = useState<string | null>(focusId ?? null);
  const [decision, setDecision] = useState<"approved" | "rejected" | null>(null);
  const decide = useMutation(decidePlan);
  const cancelOne = useMutation(cancelPlanAssignment);
  useEffect(() => {
    if (focusId) setOpenId(focusId);
  }, [focusId]);
  const inScope = (p: OvertimePlan) =>
    scope.entityIds.includes(branchById(p.branchId)?.entityId ?? "");
  const rows = useMemo(() => (data ?? []).filter(inScope), [data, scope]); // eslint-disable-line react-hooks/exhaustive-deps
  const people = useMemo(
    () => (assignments.data ?? []).filter((a) => inScope(a.plan)),
    [assignments.data, scope], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const open = rows.find((p) => p.id === openId) ?? null;
  const claimsOf = (p: OvertimePlan) => people.filter((a) => a.plan.id === p.id);

  const removeOne = async (planId: string, employeeId: string) => {
    try {
      await cancelOne.run(planId, employeeId);
      toast.success(`${employeeById(employeeId)?.firstName} removed from the plan`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Something went wrong");
    }
  };

  const viewToggle = (
    <Segmented
      variant="pill"
      value={view}
      onChange={setView}
      options={[
        { value: "plans", label: "By plan" },
        { value: "employees", label: "By employee" },
      ]}
    />
  );

  const planColumns: Column<OvertimePlan>[] = [
    {
      key: "name",
      header: "Plan",
      cell: (p) => (
        <span className="block max-w-[17rem] leading-tight">
          <span className="block truncate font-medium" title={p.name}>
            {p.name}
          </span>
          <span className="block text-[12px] text-muted-foreground">
            {companyName(branchById(p.branchId)?.entityId)}
          </span>
        </span>
      ),
      sort: (p) => p.name,
      csv: (p) => p.name,
    },
    {
      key: "date",
      header: "Overtime date",
      cell: (p) => (
        <span className="block leading-tight">
          <span className="whitespace-nowrap">{fmtDate(p.date)}</span>
          <span className="block text-[12px] text-muted-foreground tabular">
            From {p.startTime}
          </span>
        </span>
      ),
      sort: (p) => p.date,
      csv: (p) => p.date,
    },
    {
      key: "people",
      header: "Assigned employees",
      icon: Users,
      align: "right",
      cell: (p) => num(p.employeeIds.length),
      sort: (p) => p.employeeIds.length,
    },
    {
      key: "claims",
      header: "Claimed",
      icon: null,
      cell: (p) => {
        if (p.status !== "approved") return <span className="text-muted-foreground">-</span>;
        const c = claimsOf(p);
        const approved = c.filter((a) => a.claim === "Approved").length;
        const claimed = c.filter((a) => a.claim !== "Not yet claimed").length;
        return (
          <span className="block leading-tight">
            <span className="tabular">
              {claimed} of {c.length}
            </span>
            <span className="block text-[12px] text-muted-foreground">{approved} approved</span>
          </span>
        );
      },
      csv: (p) => claimsOf(p).filter((a) => a.claim !== "Not yet claimed").length,
    },
    {
      key: "status",
      header: "Planning status",
      cell: (p) => <RequestBadge status={p.status} steps={p.steps} />,
      sort: (p) => p.status,
      csv: (p) => p.status,
    },
    {
      key: "actions",
      header: "",
      align: "right",
      className: "w-px",
      cell: (p) =>
        p.status === "pending" ? (
          <ReviewButton onClick={() => setOpenId(p.id)} />
        ) : (
          <ReviewButton label="Details" onClick={() => setOpenId(p.id)} />
        ),
    },
  ];

  const personColumns: Column<PlanAssignment>[] = [
    {
      key: "employee",
      header: "Employee",
      cell: (a) => (
        <EmployeeCell
          employeeId={a.employeeId}
          sub={employeeById(a.employeeId)?.employeeId}
          link={false}
        />
      ),
      sort: (a) => employeeById(a.employeeId)?.fullName,
      csv: (a) => employeeById(a.employeeId)?.fullName,
      className: "max-w-[200px]",
    },
    {
      key: "date",
      header: "Overtime date",
      cell: (a) => (
        <span className="block leading-tight">
          <span className="whitespace-nowrap">{fmtDate(a.plan.date)}</span>
          <span className="block max-w-[14rem] truncate text-[12px] text-muted-foreground">
            {a.plan.name}
          </span>
        </span>
      ),
      sort: (a) => a.plan.date,
      csv: (a) => a.plan.date,
    },
    {
      key: "planned",
      header: "Planned duration",
      cell: (a) => (
        <span className="block leading-tight">
          <span className="whitespace-nowrap">{fmtDuration(a.minutes)}</span>
          <span className="block text-[12px] text-muted-foreground tabular">
            From {a.plan.startTime}
          </span>
        </span>
      ),
      sort: (a) => a.minutes,
      csv: (a) => a.minutes,
    },
    {
      key: "planStatus",
      header: "Planning status",
      cell: (a) => <RequestBadge status={a.plan.status} steps={a.plan.steps} />,
      sort: (a) => a.planStatus,
      csv: (a) => a.planStatus,
    },
    {
      key: "claim",
      header: "Overtime status",
      icon: null,
      cell: (a) => <ClaimBadge claim={a.claim} />,
      sort: (a) => a.claim,
      csv: (a) => a.claim,
    },
    {
      key: "actions",
      header: "",
      align: "right",
      className: "w-px",
      cell: (a) => (
        <span className="flex justify-end gap-1" onClick={(e) => e.stopPropagation()}>
          {canCancel(a) ? (
            <Button
              size="sm"
              variant="outline"
              className="h-7 text-danger hover:text-danger"
              disabled={cancelOne.pending}
              onClick={() => removeOne(a.plan.id, a.employeeId)}
            >
              Cancel
            </Button>
          ) : null}
          <ReviewButton label="Details" onClick={() => setOpenId(a.plan.id)} />
        </span>
      ),
    },
  ];

  const companyOpts = companyOptions(scope.entityIds);

  return (
    <>
      <Panel flush>
        {view === "plans" ? (
          <DataTable
            key="plans"
            rows={data ? rows : undefined}
            loading={loading}
            columns={planColumns}
            rowKey={(p) => p.id}
            searchText={(p) => p.name}
            searchPlaceholder="Search plans"
            filters={[
              {
                key: "status",
                label: "Planning statuses",
                options: [
                  { value: "pending", label: "Waiting for approval" },
                  { value: "approved", label: "Approved" },
                  { value: "rejected", label: "Rejected" },
                  { value: "cancelled", label: "Cancelled" },
                ],
                match: (p, v) => p.status === v,
              },
              ...(companyOpts.length
                ? [
                    {
                      key: "company",
                      label: "Companies",
                      options: companyOpts,
                      match: (p: OvertimePlan, v: string) => branchById(p.branchId)?.entityId === v,
                    },
                  ]
                : []),
            ]}
            toolbar={viewToggle}
            onRowClick={(p) => setOpenId(p.id)}
            exportName="overtime-plans"
            initialSort={{ key: "date", dir: "desc" }}
            emptyTitle="No overtime plans"
            emptyDescription="Plan overtime for a team ahead of time."
          />
        ) : (
          <DataTable
            key="employees"
            rows={assignments.data ? people : undefined}
            loading={assignments.loading}
            columns={personColumns}
            rowKey={(a) => a.key}
            searchText={(a) =>
              `${employeeById(a.employeeId)?.fullName} ${employeeById(a.employeeId)?.employeeId} ${a.plan.name}`
            }
            searchPlaceholder="Search name or ID"
            filters={[
              {
                key: "claim",
                label: "Overtime statuses",
                options: (
                  ["Not yet claimed", "Claimed", "Approved", "Rejected", "Cancelled"] as const
                ).map((v) => ({ value: v, label: v })),
                match: (a, v) => a.claim === v,
              },
              ...(companyOpts.length
                ? [
                    {
                      key: "company",
                      label: "Companies",
                      options: companyOpts,
                      match: (a: PlanAssignment, v: string) =>
                        branchById(a.plan.branchId)?.entityId === v,
                    },
                  ]
                : []),
            ]}
            toolbar={viewToggle}
            onRowClick={(a) => setOpenId(a.plan.id)}
            exportName="overtime-plan-employees"
            initialSort={{ key: "date", dir: "desc" }}
            emptyTitle="Nobody is on an overtime plan"
          />
        )}
      </Panel>

      <Sheet open={!!open} onOpenChange={(o) => !o && setOpenId(null)}>
        <SheetContent className="flex w-full flex-col gap-0 p-0 sm:max-w-xl">
          {open ? (
            <>
              <SheetHeader className="border-b px-6 py-5 text-left">
                <div className="flex items-center gap-2 pr-8">
                  <SheetTitle className="truncate">{open.name}</SheetTitle>
                </div>
                <SheetDescription>
                  {fmtDateDay(open.date)}, {companyName(branchById(open.branchId)?.entityId)}
                </SheetDescription>
                <div className="pt-1">
                  <RequestBadge status={open.status} steps={open.steps} />
                </div>
              </SheetHeader>
              <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-6 py-5">
                <DetailList
                  items={[
                    { label: "Planned by", value: employeeById(open.createdBy)?.fullName },
                    { label: "Starts", value: open.startTime },
                    {
                      label: "Planned duration",
                      value: open.minutesByEmployee
                        ? "Set per employee"
                        : `${fmtDuration(open.minutes)} each`,
                    },
                    {
                      label: "Sent to",
                      value: open.notifyIds?.length
                        ? open.notifyIds.map((id) => employeeById(id)?.fullName).join(", ")
                        : "-",
                    },
                    { label: "Reason", value: open.reason || "-" },
                  ]}
                />
                <div>
                  <p className="mb-2 text-sm font-semibold">
                    Assigned employees{" "}
                    <span className="font-normal text-muted-foreground">
                      {open.employeeIds.length}
                    </span>
                  </p>
                  <ul className="divide-y border-y">
                    {claimsOf(open).map((a) => {
                      const e = employeeById(a.employeeId)!;
                      return (
                        <li key={a.key} className="flex min-h-12 items-center gap-3 py-2">
                          <PersonAvatar id={e.id} name={e.fullName} hue={e.avatarHue} size={28} />
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-sm">{e.fullName}</span>
                            <span className="block text-[12px] text-muted-foreground">
                              {fmtDuration(plannedMinutes(open, e.id))}
                            </span>
                          </span>
                          {open.status === "approved" ? <ClaimBadge claim={a.claim} /> : null}
                          {canCancel(a) ? (
                            <Button
                              size="sm"
                              variant="ghost"
                              className="h-7 text-muted-foreground hover:text-danger"
                              disabled={cancelOne.pending}
                              onClick={() => removeOne(open.id, e.id)}
                            >
                              Cancel
                            </Button>
                          ) : null}
                        </li>
                      );
                    })}
                  </ul>
                  {open.status === "approved" ? (
                    <p className="mt-2 text-[12px] text-muted-foreground">
                      Employees claim the overtime in the app after doing it; each claim goes to
                      their approver and then to payroll.
                    </p>
                  ) : null}
                </div>
                <div>
                  <p className="mb-2 text-sm font-semibold">Planning approval</p>
                  <ApprovalTimeline steps={open.steps} submittedAt={open.submittedAt} />
                </div>
              </div>
              {open.status === "pending" ? (
                <SheetActions>
                  <Button
                    variant="outline"
                    className="text-danger hover:text-danger"
                    onClick={() => setDecision("rejected")}
                  >
                    <X /> Reject
                  </Button>
                  <Button onClick={() => setDecision("approved")}>
                    <Check /> Approve plan
                  </Button>
                </SheetActions>
              ) : null}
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
      <PlanSheet open={newOpen} onOpenChange={onNewOpenChange} />
    </>
  );
}

const PLAN_MINUTES = [30, 60, 90, 120, 150, 180, 210, 240];

/** Talenta's Create overtime plan: date, description, who to tell, and each employee's duration. */
function PlanSheet({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const session = useSession();
  const scope = useScope();
  const sites = branches.filter((b) => scope.entityIds.includes(b.entityId));
  const [name, setName] = useState("");
  const [site, setSite] = useState(sites[0]?.id ?? "");
  const [date, setDate] = useState(day(2));
  const [start, setStart] = useState("15:30");
  const [minutes, setMinutes] = useState(120);
  const [reason, setReason] = useState("");
  const [rows, setRows] = useState<{ id: string; minutes: number }[]>([]);
  const [notify, setNotify] = useState<string[]>([]);
  const [picking, setPicking] = useState<"employees" | "notify" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const m = useMutation(createPlan);
  useEffect(() => {
    if (open) {
      setName("");
      setDate(day(2));
      setReason("");
      setRows([]);
      setNotify([]);
      setError(null);
    }
  }, [open]);

  const submit = async () => {
    setError(null);
    if (notify.length > 5) return setError("Send the plan to at most 5 people.");
    try {
      const byEmployee = Object.fromEntries(rows.map((r) => [r.id, r.minutes]));
      const uniform = rows.every((r) => r.minutes === minutes);
      await m.run(
        {
          name,
          date,
          branchId: site,
          startTime: start,
          minutes,
          employeeIds: rows.map((r) => r.id),
          reason,
          minutesByEmployee: uniform ? undefined : byEmployee,
          notifyIds: notify,
        },
        session.employee.id,
      );
      toast.success("Overtime plan sent for planning approval");
      onOpenChange(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong");
    }
  };

  return (
    <>
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent className="flex w-full flex-col gap-0 p-0 sm:max-w-2xl">
          <SheetHeader className="border-b px-6 py-5 text-left">
            <SheetTitle>Create overtime plan</SheetTitle>
            <SheetDescription>
              Goes to planning approval first. After the work, each employee claims the overtime in
              the app.
            </SheetDescription>
          </SheetHeader>
          <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-6 py-5">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Overtime date</Label>
                <DateField value={date} onChange={setDate} min={day(0)} max={day(60)} />
              </div>
              <div className="space-y-1.5">
                <Label>Site</Label>
                <Select
                  value={site}
                  onValueChange={(v) => {
                    setSite(v);
                    setRows([]);
                  }}
                >
                  <SelectTrigger className="h-9">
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
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="pl-name">Overtime description</Label>
                <Input
                  id="pl-name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Export order, sewing line 2"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="pl-start">Starts at</Label>
                <Input
                  id="pl-start"
                  type="time"
                  value={start}
                  onChange={(e) => setStart(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Default duration</Label>
                <Select
                  value={String(minutes)}
                  onValueChange={(v) => {
                    const n = Number(v);
                    // Rows still on the old default follow the new one.
                    setRows((rs) =>
                      rs.map((r) => (r.minutes === minutes ? { ...r, minutes: n } : r)),
                    );
                    setMinutes(n);
                  }}
                >
                  <SelectTrigger className="h-9">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {PLAN_MINUTES.map((v) => (
                      <SelectItem key={v} value={String(v)}>
                        {fmtDuration(v)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div>
              <div className="mb-2 flex items-center justify-between">
                <p className="text-sm font-semibold">
                  Employees <span className="font-normal text-muted-foreground">{rows.length}</span>
                </p>
                <Button size="sm" variant="outline" onClick={() => setPicking("employees")}>
                  <UserPlus /> {rows.length ? "Add or remove" : "Select employees"}
                </Button>
              </div>
              {rows.length ? (
                <ul className="max-h-72 divide-y overflow-y-auto rounded-lg border">
                  {rows.map((r) => {
                    const e = employeeById(r.id)!;
                    return (
                      <li key={r.id} className="flex items-center gap-3 px-3 py-2">
                        <EmployeeCell
                          employee={e}
                          sub={e.employeeId}
                          link={false}
                          className="flex-1"
                        />
                        <Select
                          value={String(r.minutes)}
                          onValueChange={(v) =>
                            setRows((rs) =>
                              rs.map((x) => (x.id === r.id ? { ...x, minutes: Number(v) } : x)),
                            )
                          }
                        >
                          <SelectTrigger
                            className="h-8 w-28"
                            aria-label={`Duration for ${e.fullName}`}
                          >
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {PLAN_MINUTES.map((v) => (
                              <SelectItem key={v} value={String(v)}>
                                {fmtDuration(v)}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        <button
                          type="button"
                          aria-label={`Remove ${e.fullName}`}
                          onClick={() => setRows((rs) => rs.filter((x) => x.id !== r.id))}
                          className="rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
                        >
                          <Minus className="h-4 w-4" />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <button
                  type="button"
                  onClick={() => setPicking("employees")}
                  className="flex w-full flex-col items-center gap-1 rounded-lg border border-dashed px-4 py-8 text-center text-sm hover:border-primary/40 hover:bg-muted/40"
                >
                  <Users className="h-5 w-5 text-plum" />
                  <span className="font-medium">Select who works the overtime</span>
                  <span className="text-muted-foreground">
                    Each person gets the default duration; change any row after.
                  </span>
                </button>
              )}
            </div>

            <div>
              <div className="mb-2 flex items-center justify-between">
                <p className="text-sm font-semibold">
                  Send plan details to{" "}
                  <span className="font-normal text-muted-foreground">up to 5 people</span>
                </p>
                <Button size="sm" variant="ghost" onClick={() => setPicking("notify")}>
                  {notify.length ? "Change" : "Choose"}
                </Button>
              </div>
              <p className="text-sm text-muted-foreground">
                {notify.length
                  ? notify.map((id) => employeeById(id)?.fullName).join(", ")
                  : "For example the line supervisors. Nobody chosen yet."}
              </p>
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
          <SheetActions>
            <Button variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button onClick={submit} disabled={m.pending}>
              {m.pending ? <Loader2 className="animate-spin" /> : null}
              Submit plan
            </Button>
          </SheetActions>
        </SheetContent>
      </Sheet>
      <EmployeeMultiPicker
        open={picking === "employees"}
        onOpenChange={(v) => !v && setPicking(null)}
        value={rows.map((r) => r.id)}
        onChange={(ids) =>
          setRows((rs) => ids.map((id) => rs.find((r) => r.id === id) ?? { id, minutes }))
        }
        eligible={(e) => e.active && !e.resignDate && e.branchId === site}
        title="Select employees"
        description={`People at ${branchById(site)?.name} who work the overtime.`}
      />
      <EmployeeMultiPicker
        open={picking === "notify"}
        onOpenChange={(v) => !v && setPicking(null)}
        value={notify}
        onChange={(ids) => {
          if (ids.length > 5) toast.error("Choose at most 5 people. The first 5 are kept.");
          setNotify(ids.slice(0, 5));
        }}
        eligible={(e) => e.active && !e.resignDate}
        title="Send plan details to"
        description="Up to 5 people, for example supervisors of the line."
      />
    </>
  );
}

export function MonthlySummaryView() {
  const scope = useScope();
  const [month, setMonth] = useState(monthKey(0));
  const [company, setCompany] = useState("all");
  const { data, loading } = useApi(() => listOvertimeMonth(month), [month]);
  const rows = useMemo(
    () =>
      (data ?? []).filter((r) => {
        const e = employeeById(r.employeeId);
        return e && scope.visibleEmployee(e) && (company === "all" || e.entityId === company);
      }),
    [data, scope, company],
  );
  const total = rows.reduce((s, r) => s + r.amount, 0);
  const hours = rows.reduce((s, r) => s + r.hours, 0);
  const bySite = useMemo(() => {
    const m = new Map<string, number>();
    for (const r of rows) {
      const b = employeeById(r.employeeId)!.entityId;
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
    companyColumn((r) => employeeById(r.employeeId)?.entityId),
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
      cell: (r) => (
        <span className={r.maxWeekHours > 14 ? "font-medium text-warning" : undefined}>
          {`${num(r.maxWeekHours, 1)} h`}
        </span>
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
        {companyOptions(scope.entityIds).length ? (
          <FilterSelect
            value={company}
            onChange={setCompany}
            allLabel="All companies"
            options={companyOptions(scope.entityIds)}
          />
        ) : null}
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
        <Panel title="Overtime pay by company">
          {loading && !data ? (
            <LoadingBlock className="py-6" />
          ) : bySite.length === 0 ? (
            <EmptyState title="No approved overtime this month" className="py-6" />
          ) : (
            <ul className="space-y-3">
              {bySite.map(([b, v]) => (
                <li key={b} className="grid grid-cols-[12rem_1fr_5rem] items-center gap-3 text-sm">
                  <span className="leading-snug">{companyName(b)}</span>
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

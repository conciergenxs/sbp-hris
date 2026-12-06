import { useEffect, useMemo, useState } from "react";
import { Ban, Check, Loader2, Paperclip, X } from "lucide-react";
import { toast } from "sonner";
import { Panel, Metric, DetailList, LoadingBlock } from "@/components/app/page";
import { DataTable, type Column } from "@/components/app/data-table";
import { EmployeeCell } from "@/components/app/person";
import { StatusBadge } from "@/components/app/status-badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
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
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  ApprovalTimeline,
  DateField,
  DecisionDialog,
  EmployeePicker,
  RequestBadge,
  ShiftChip,
  useVisibleEmployees,
} from "@/components/time/shared";
import { CalcBreakdown, LimitBars } from "@/components/time/overtime/calc";
import { fmtDate, fmtDateDay, fmtDuration, fmtRelative, idr, idrShort, num } from "@/lib/format";
import { useApi, useMutation } from "@/lib/use-api";
import { useScope, useSession } from "@/lib/session";
import {
  cancelOvertime,
  createOvertime,
  decideOvertime,
  getOvertime,
  listOvertime,
  previewOvertime,
  type OvertimeRow,
} from "@/lib/api/time";
import { branches, branchById } from "@/mocks/data/company";
import { employeeById } from "@/mocks/data/employees";
import { day, monthKey } from "@/mocks/dates";

export function OvertimeRequestsView({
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
  const { data, loading } = useApi(listOvertime, []);
  const [openId, setOpenId] = useState<string | null>(focusId ?? null);
  const [decision, setDecision] = useState<{ ids: string[]; d: "approved" | "rejected" } | null>(
    null,
  );
  const decide = useMutation(decideOvertime);
  useEffect(() => {
    if (focusId) setOpenId(focusId);
  }, [focusId]);
  const rows = useMemo(() => scope.byEmployee(data ?? []), [data, scope]);
  const mk = monthKey(0);
  const m = useMemo(() => {
    const month = rows.filter((r) => r.date.startsWith(mk) && r.status === "approved");
    return {
      pending: rows.filter((r) => r.status === "pending").length,
      pendingCost: rows.filter((r) => r.status === "pending").reduce((s, r) => s + r.amount, 0),
      hours: month.reduce((s, r) => s + r.minutes, 0) / 60,
      cost: month.reduce((s, r) => s + r.amount, 0),
      people: new Set(month.map((r) => r.employeeId)).size,
    };
  }, [rows, mk]);

  const columns: Column<OvertimeRow>[] = [
    {
      key: "employee",
      header: "Employee",
      cell: (r) => <EmployeeCell employeeId={r.employeeId} link={false} />,
      sort: (r) => employeeById(r.employeeId)?.fullName,
      className: "min-w-[13rem]",
    },
    {
      key: "date",
      header: "Overtime date",
      cell: (r) => fmtDate(r.date),
      sort: (r) => r.date,
      className: "whitespace-nowrap",
    },
    {
      key: "type",
      header: "Day type",
      cell: (r) => (
        <StatusBadge
          tone={r.dayType === "Workday" ? "neutral" : r.dayType === "Rest day" ? "info" : "plum"}
          dot={false}
        >
          {r.dayType}
        </StatusBadge>
      ),
      sort: (r) => r.dayType,
      csv: (r) => r.dayType,
      hideOnMobile: true,
    },
    {
      key: "time",
      header: "Time",
      cell: (r) => (
        <span className="tabular">
          {r.startTime}–{r.endTime}
        </span>
      ),
      csv: (r) => `${r.startTime}-${r.endTime}`,
      className: "whitespace-nowrap",
    },
    {
      key: "duration",
      header: "Duration",
      align: "right",
      cell: (r) => fmtDuration(r.minutes),
      sort: (r) => r.minutes,
      csv: (r) => Math.round((r.minutes / 60) * 100) / 100,
    },
    {
      key: "amount",
      header: "Pay",
      align: "right",
      cell: (r) => idr(r.amount),
      sort: (r) => r.amount,
      className: "whitespace-nowrap",
    },
    {
      key: "submitted",
      header: "Submitted",
      cell: (r) => <span className="text-muted-foreground">{fmtRelative(r.submittedAt)}</span>,
      sort: (r) => r.submittedAt,
      hideOnMobile: true,
      className: "whitespace-nowrap",
    },
    {
      key: "status",
      header: "Status",
      cell: (r) => <RequestBadge status={r.status} steps={r.steps} />,
      sort: (r) => r.status,
      csv: (r) => r.status,
    },
    {
      key: "actions",
      header: "",
      align: "right",
      cell: (r) =>
        r.status === "pending" ? (
          <div className="flex justify-end gap-1" onClick={(e) => e.stopPropagation()}>
            <Button
              size="sm"
              variant="outline"
              onClick={() => setDecision({ ids: [r.id], d: "rejected" })}
            >
              Reject
            </Button>
            <Button size="sm" onClick={() => setDecision({ ids: [r.id], d: "approved" })}>
              Approve
            </Button>
          </div>
        ) : null,
    },
  ];

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Metric
          label="Waiting for approval"
          value={num(m.pending)}
          tone={m.pending ? "warning" : "default"}
          foot={`${idr(m.pendingCost)} if approved`}
        />
        <Metric
          label="Approved hours this month"
          value={`${num(m.hours, 1)} h`}
          foot={`${num(m.people)} employees`}
        />
        <Metric
          label="Overtime cost this month"
          value={idrShort(m.cost)}
          tone="brand"
          foot="Paid with the next payroll"
        />
        <Metric
          label="Average per employee"
          value={m.people ? `${num(m.hours / m.people, 1)} h` : "-"}
          foot="Limit 18 h a week"
        />
      </div>
      <Panel flush>
        <DataTable
          rows={data ? rows : undefined}
          loading={loading}
          columns={columns}
          rowKey={(r) => r.id}
          searchText={(r) => {
            const e = employeeById(r.employeeId);
            return `${e?.fullName} ${e?.employeeId} ${r.reason}`;
          }}
          searchPlaceholder="Search employee or reason"
          filters={[
            {
              key: "status",
              label: "Statuses",
              options: [
                { value: "pending", label: "Pending" },
                { value: "approved", label: "Approved" },
                { value: "rejected", label: "Rejected" },
                { value: "cancelled", label: "Cancelled" },
              ],
              match: (r, v) => r.status === v,
            },
            {
              key: "type",
              label: "Day types",
              options: ["Workday", "Rest day", "Public holiday"].map((v) => ({
                value: v,
                label: v,
              })),
              match: (r, v) => r.dayType === v,
            },
            {
              key: "site",
              label: "Sites",
              options: branches
                .filter((b) => scope.entityIds.includes(b.entityId))
                .map((b) => ({ value: b.id, label: b.name })),
              match: (r, v) => employeeById(r.employeeId)?.branchId === v,
            },
          ]}
          onRowClick={(r) => setOpenId(r.id)}
          selectable
          bulkActions={(sel, clear) => {
            const pend = sel.filter((r) => r.status === "pending");
            return (
              <Button
                size="sm"
                disabled={!pend.length}
                onClick={() => {
                  setDecision({ ids: pend.map((r) => r.id), d: "approved" });
                  clear();
                }}
              >
                <Check /> Approve {pend.length ? num(pend.length) : ""} pending
              </Button>
            );
          }}
          exportName="overtime-requests"
          initialSort={{ key: "submitted", dir: "desc" }}
          emptyTitle="No overtime requests"
        />
      </Panel>
      <OvertimeSheet
        id={openId}
        onClose={() => setOpenId(null)}
        onDecide={(d) => openId && setDecision({ ids: [openId], d })}
      />
      <DecisionDialog
        open={!!decision}
        onOpenChange={(o) => !o && setDecision(null)}
        decision={decision?.d ?? "approved"}
        title={
          decision?.d === "rejected"
            ? "Reject overtime"
            : decision && decision.ids.length > 1
              ? `Approve ${decision.ids.length} overtime requests`
              : "Approve overtime"
        }
        description={
          decision?.d === "approved"
            ? "Approved overtime is paid in the next payroll run at the PP 35/2021 rates shown."
            : undefined
        }
        onConfirm={async (note) => {
          if (!decision) return;
          for (const id of decision.ids)
            await decide.run(id, session.employee.id, decision.d, note);
        }}
      />
      <RequestOvertimeDialog open={newOpen} onOpenChange={onNewOpenChange} />
    </div>
  );
}

function OvertimeSheet({
  id,
  onClose,
  onDecide,
}: {
  id: string | null;
  onClose: () => void;
  onDecide: (d: "approved" | "rejected") => void;
}) {
  const { data, loading } = useApi(() => (id ? getOvertime(id) : Promise.resolve(null)), [id]);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const cancel = useMutation(cancelOvertime);
  const r = data?.request;
  const e = r ? employeeById(r.employeeId) : undefined;
  return (
    <Sheet open={!!id} onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-xl">
        <SheetHeader>
          <SheetTitle>Overtime request</SheetTitle>
          <SheetDescription>{r ? fmtDateDay(r.date) : ""}</SheetDescription>
        </SheetHeader>
        {loading && !data ? (
          <LoadingBlock />
        ) : r && e && data ? (
          <div className="space-y-5">
            <div className="flex items-center justify-between gap-3">
              <EmployeeCell
                employee={e}
                sub={`${e.employeeId}, ${branchById(e.branchId)?.name ?? ""}`}
                size={40}
              />
              <RequestBadge status={r.status} steps={r.steps} />
            </div>
            <DetailList
              items={[
                {
                  label: "Time",
                  value: `${r.startTime} to ${r.endTime}${r.breakMinutes ? `, ${r.breakMinutes} min break` : ""}`,
                },
                { label: "Duration", value: fmtDuration(r.minutes) },
                { label: "Compensation", value: r.compensation },
                { label: "Day type", value: r.dayType },
                { label: "Reason", value: r.reason },
                ...(r.attachmentName
                  ? [
                      {
                        label: "Attachment",
                        value: (
                          <span className="inline-flex items-center gap-1 text-primary">
                            <Paperclip className="h-3.5 w-3.5" />
                            {r.attachmentName}
                          </span>
                        ),
                      },
                    ]
                  : []),
              ]}
            />
            <CalcBreakdown calc={data.calc} />
            <div>
              <p className="mb-2 text-sm font-semibold">Overtime limits</p>
              <LimitBars
                dayTotal={data.limits.dayTotal}
                weekTotal={data.limits.weekTotal}
                applies={data.limits.applies}
              />
            </div>
            <div>
              <p className="mb-2 text-sm font-semibold">Approval</p>
              <ApprovalTimeline
                steps={r.steps}
                submittedAt={r.submittedAt}
                submittedBy={r.filedBy ? employeeById(r.filedBy)?.fullName : undefined}
              />
            </div>
            {r.status === "pending" ? (
              <div className="flex flex-wrap gap-2 border-t pt-4">
                <Button variant="outline" onClick={() => setConfirmCancel(true)}>
                  <Ban /> Cancel request
                </Button>
                <Button variant="outline" onClick={() => onDecide("rejected")}>
                  <X /> Reject
                </Button>
                <Button onClick={() => onDecide("approved")}>
                  <Check /> Approve
                </Button>
              </div>
            ) : null}
          </div>
        ) : null}
        <AlertDialog open={confirmCancel} onOpenChange={setConfirmCancel}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Cancel this overtime request?</AlertDialogTitle>
              <AlertDialogDescription>
                The request is withdrawn and won't be paid. The employee can submit a new one.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Keep request</AlertDialogCancel>
              <AlertDialogAction
                onClick={async () => {
                  if (!id) return;
                  try {
                    await cancel.run(id);
                    toast.success("Overtime request cancelled");
                  } catch (err) {
                    toast.error(err instanceof Error ? err.message : "Something went wrong");
                  }
                }}
              >
                Cancel request
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </SheetContent>
    </Sheet>
  );
}

function RequestOvertimeDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
}) {
  const session = useSession();
  const options = useVisibleEmployees();
  const [employeeId, setEmployeeId] = useState("");
  const [date, setDate] = useState(day(0));
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [brk, setBrk] = useState(0);
  const [reason, setReason] = useState("");
  const [approveNow, setApproveNow] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const m = useMutation(createOvertime);
  useEffect(() => {
    if (open) {
      setEmployeeId("");
      setDate(day(0));
      setStart("");
      setEnd("");
      setBrk(0);
      setReason("");
      setApproveNow(false);
      setError(null);
    }
  }, [open]);
  // Default the times from the shift: after shift end on workdays, 09:00 on rest days.
  useEffect(() => {
    const e = employeeById(employeeId);
    if (!e || !date) return;
    const p = previewOvertime(e.id, date, "09:00", "10:00", 0);
    if (!p) return;
    if (p.shift.kind === "work") {
      setStart(p.shift.end);
      const [h, mm] = p.shift.end.split(":").map(Number);
      setEnd(`${String(((h ?? 0) + 2) % 24).padStart(2, "0")}:${String(mm ?? 0).padStart(2, "0")}`);
      setBrk(0);
    } else {
      setStart("09:00");
      setEnd("15:00");
      setBrk(60);
    }
  }, [employeeId, date]);
  const preview = employeeId ? previewOvertime(employeeId, date, start, end, brk) : null;
  const submit = async () => {
    if (!employeeId) return setError("Pick an employee.");
    try {
      await m.run(
        { employeeId, date, startTime: start, endTime: end, breakMinutes: brk, reason, approveNow },
        session.employee.id,
      );
      toast.success(approveNow ? "Overtime recorded and approved" : "Overtime request submitted");
      onOpenChange(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    }
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Request overtime</DialogTitle>
          <DialogDescription>
            On the employee's behalf, with a written order (SPL). Pay is calculated under PP
            35/2021.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-5 md:grid-cols-[1fr_1fr]">
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label>Employee</Label>
              <EmployeePicker value={employeeId} onChange={setEmployeeId} options={options} />
            </div>
            <div className="space-y-1.5">
              <Label>Overtime date</Label>
              <DateField value={date} onChange={setDate} min={day(-7)} max={day(30)} />
              {preview ? (
                <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <ShiftChip code={preview.shift.code} small /> {preview.dayType}
                </p>
              ) : null}
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div className="space-y-1.5">
                <Label htmlFor="ot-start">Start</Label>
                <Input
                  id="ot-start"
                  type="time"
                  value={start}
                  onChange={(ev) => setStart(ev.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="ot-end">End</Label>
                <Input
                  id="ot-end"
                  type="time"
                  value={end}
                  onChange={(ev) => setEnd(ev.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="ot-break">Break (min)</Label>
                <Input
                  id="ot-break"
                  type="number"
                  min={0}
                  max={120}
                  step={15}
                  value={brk}
                  onChange={(ev) => setBrk(Number(ev.target.value))}
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ot-reason">Reason</Label>
              <Textarea
                id="ot-reason"
                rows={3}
                value={reason}
                onChange={(ev) => setReason(ev.target.value)}
                placeholder="For example: export order closes on Friday"
              />
            </div>
            <label className="flex cursor-pointer items-start gap-2 text-sm">
              <Checkbox
                checked={approveNow}
                onCheckedChange={(v) => setApproveNow(!!v)}
                className="mt-0.5"
              />
              <span>
                Approve now
                <span className="block text-xs text-muted-foreground">
                  Skips the manager and HR approval line. Use for overtime already ordered in
                  writing.
                </span>
              </span>
            </label>
          </div>
          <div className="space-y-3">
            {preview && preview.minutes > 0 ? (
              <>
                <CalcBreakdown calc={preview.calc} />
                <LimitBars
                  dayTotal={preview.limits.dayTotal}
                  weekTotal={preview.limits.weekTotal}
                  applies={preview.limits.applies}
                />
                {!preview.limits.dailyOk ? (
                  <p className="text-xs font-medium text-danger">Over the 4-hour daily limit.</p>
                ) : null}
                {!preview.limits.weeklyOk ? (
                  <p className="text-xs font-medium text-danger">Over the 18-hour weekly limit.</p>
                ) : null}
                {preview.minutes >= 240 ? (
                  <p className="text-xs text-muted-foreground">
                    4 hours or more: the company must provide a meal of at least 1,400 kcal.
                  </p>
                ) : null}
              </>
            ) : (
              <div className="flex h-full min-h-40 items-center justify-center rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
                Pick an employee, date and times to see the pay calculation.
              </div>
            )}
          </div>
        </div>
        {error ? <p className="text-sm text-danger">{error}</p> : null}
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={m.pending}>
            {m.pending ? <Loader2 className="animate-spin" /> : null}
            {approveNow ? "Save and approve" : "Submit request"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

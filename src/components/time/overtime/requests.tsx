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
  QueueToggle,
  ReviewButton,
  ShiftChip,
  useQueue,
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
  const all = useMemo(() => scope.byEmployee(data ?? []), [data, scope]);
  const { queue, setQueue, rows, pending } = useQueue(all, !!data);
  const pendingCost = all.filter((r) => r.status === "pending").reduce((s, r) => s + r.amount, 0);

  const columns: Column<OvertimeRow>[] = [
    {
      key: "employee",
      header: "Employee",
      cell: (r) => <EmployeeCell employeeId={r.employeeId} link={false} />,
      sort: (r) => employeeById(r.employeeId)?.fullName,
      className: "min-w-[12rem]",
    },
    {
      key: "date",
      header: "Date",
      cell: (r) => fmtDate(r.date),
      sort: (r) => r.date,
      className: "whitespace-nowrap",
    },
    {
      key: "type",
      header: "Day type",
      cell: (r) =>
        r.dayType === "Workday" ? (
          <span className="text-muted-foreground">Workday</span>
        ) : (
          r.dayType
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
          <span className="text-muted-foreground"> ({fmtDuration(r.minutes)})</span>
        </span>
      ),
      sort: (r) => r.minutes,
      csv: (r) => `${r.startTime}-${r.endTime}`,
    },
    {
      key: "duration",
      header: "Hours",
      cell: () => null,
      csv: (r) => Math.round((r.minutes / 60) * 100) / 100,
      className: "hidden",
      headClassName: "hidden",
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
        r.status === "pending" ? <ReviewButton onClick={() => setOpenId(r.id)} /> : null,
    },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <QueueToggle value={queue} onChange={setQueue} pending={pending} />
        {queue === "review" && pending ? (
          <span className="text-sm text-muted-foreground">
            {idr(pendingCost)} if all are approved
          </span>
        ) : null}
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
          searchPlaceholder="Search employees"
          filters={[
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
                <Check /> Approve {pend.length ? num(pend.length) : ""}{" "}
                {pend.length === 1 ? "request" : "requests"}
              </Button>
            );
          }}
          exportName="overtime-requests"
          initialSort={{ key: "submitted", dir: "desc" }}
          emptyTitle={
            queue === "review" ? "No overtime waiting for review" : "No overtime requests"
          }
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
              <div className="flex flex-wrap items-center gap-2 border-t bg-background py-4 sticky -bottom-6 -mx-6 -mb-6 px-6">
                <Button onClick={() => onDecide("approved")}>
                  <Check /> Approve overtime
                </Button>
                <Button variant="outline" onClick={() => onDecide("rejected")}>
                  <X /> Reject
                </Button>
                <Button
                  variant="ghost"
                  className="ml-auto text-muted-foreground"
                  onClick={() => setConfirmCancel(true)}
                >
                  <Ban /> Cancel request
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

export function RequestOvertimeDialog({
  open,
  onOpenChange,
  defaultEmployeeId,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  defaultEmployeeId?: string;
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
      setEmployeeId(defaultEmployeeId ?? "");
      setDate(day(0));
      setStart("");
      setEnd("");
      setBrk(0);
      setReason("");
      setApproveNow(false);
      setError(null);
    }
  }, [open, defaultEmployeeId]);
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
            Needs a written order (SPL). Pay follows PP 35/2021.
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
                  Skips the approval line, for overtime already ordered in writing.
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
              <div className="flex h-full min-h-40 items-center justify-center rounded-lg bg-muted/50 p-6 text-center text-sm text-muted-foreground">
                Pick an employee and times to see the pay.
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

import { useEffect, useMemo, useState } from "react";
import { ArrowRight, Check, Loader2, X } from "lucide-react";
import { toast } from "sonner";
import { Panel, DetailList } from "@/components/app/page";
import { DataTable, type Column } from "@/components/app/data-table";
import { EmployeeCell } from "@/components/app/person";
import { Button } from "@/components/ui/button";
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
  EmployeePicker,
  RequestBadge,
  ShiftChip,
  useVisibleEmployees,
} from "@/components/time/shared";
import { fmtDate, fmtDateDay, fmtRelative } from "@/lib/format";
import { useApi, useMutation } from "@/lib/use-api";
import { useScope, useSession } from "@/lib/session";
import {
  createShiftChange,
  decideShiftChange,
  listShiftChanges,
  listShifts,
  shiftOn,
  type ShiftChangeRequest,
} from "@/lib/api/time";
import { employeeById, employees } from "@/mocks/data/employees";
import { day } from "@/mocks/dates";

export function ShiftRequestsView({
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
  const { data, loading } = useApi(listShiftChanges, []);
  const [openId, setOpenId] = useState<string | null>(focusId ?? null);
  const [decision, setDecision] = useState<{ id: string; d: "approved" | "rejected" } | null>(null);
  const decide = useMutation(decideShiftChange);
  useEffect(() => {
    if (focusId) setOpenId(focusId);
  }, [focusId]);
  const rows = useMemo(() => scope.byEmployee(data ?? []), [data, scope]);
  const open = rows.find((r) => r.id === openId) ?? null;

  const columns: Column<ShiftChangeRequest>[] = [
    {
      key: "employee",
      header: "Employee",
      cell: (r) => <EmployeeCell employeeId={r.employeeId} link={false} />,
      sort: (r) => employeeById(r.employeeId)?.fullName,
      className: "min-w-[13rem]",
    },
    { key: "date", header: "Date", cell: (r) => fmtDate(r.date), sort: (r) => r.date },
    {
      key: "change",
      header: "Change",
      cell: (r) => (
        <span className="inline-flex items-center gap-1.5">
          <ShiftChip code={r.fromShift} small />
          <ArrowRight className="h-3.5 w-3.5 text-muted-foreground" />
          <ShiftChip code={r.toShift} small />
        </span>
      ),
      csv: (r) => `${r.fromShift} to ${r.toShift}`,
    },
    {
      key: "swap",
      header: "Swap with",
      cell: (r) =>
        r.swapWithId ? (
          employeeById(r.swapWithId)?.fullName
        ) : (
          <span className="text-muted-foreground">-</span>
        ),
      hideOnMobile: true,
      csv: (r) => employeeById(r.swapWithId)?.fullName ?? "",
    },
    {
      key: "submitted",
      header: "Submitted",
      cell: (r) => <span className="text-muted-foreground">{fmtRelative(r.submittedAt)}</span>,
      sort: (r) => r.submittedAt,
      hideOnMobile: true,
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
              onClick={() => setDecision({ id: r.id, d: "rejected" })}
            >
              Reject
            </Button>
            <Button size="sm" onClick={() => setDecision({ id: r.id, d: "approved" })}>
              Approve
            </Button>
          </div>
        ) : null,
    },
  ];

  return (
    <>
      <Panel flush>
        <DataTable
          rows={data ? rows : undefined}
          loading={loading}
          columns={columns}
          rowKey={(r) => r.id}
          searchText={(r) => employeeById(r.employeeId)?.fullName ?? ""}
          searchPlaceholder="Search employee"
          filters={[
            {
              key: "status",
              label: "Statuses",
              options: [
                { value: "pending", label: "Pending" },
                { value: "approved", label: "Approved" },
                { value: "rejected", label: "Rejected" },
              ],
              match: (r, v) => r.status === v,
            },
          ]}
          onRowClick={(r) => setOpenId(r.id)}
          exportName="change-shift-requests"
          initialSort={{ key: "submitted", dir: "desc" }}
          emptyTitle="No change-shift requests"
        />
      </Panel>
      <Sheet open={!!open} onOpenChange={(o) => !o && setOpenId(null)}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-lg">
          {open ? (
            <>
              <SheetHeader>
                <SheetTitle>Change shift</SheetTitle>
                <SheetDescription>{fmtDateDay(open.date)}</SheetDescription>
              </SheetHeader>
              <div className="space-y-5">
                <div className="flex items-center justify-between gap-3">
                  <EmployeeCell employeeId={open.employeeId} size={40} />
                  <RequestBadge status={open.status} steps={open.steps} />
                </div>
                <DetailList
                  items={[
                    { label: "Current shift", value: <ShiftChip code={open.fromShift} /> },
                    { label: "Requested shift", value: <ShiftChip code={open.toShift} /> },
                    {
                      label: "Swap with",
                      value: open.swapWithId ? employeeById(open.swapWithId)?.fullName : "No swap",
                    },
                    { label: "Reason", value: open.reason },
                  ]}
                />
                <div>
                  <p className="mb-2 text-sm font-semibold">Approval</p>
                  <ApprovalTimeline
                    steps={open.steps}
                    submittedAt={open.submittedAt}
                    submittedBy={open.filedBy ? employeeById(open.filedBy)?.fullName : undefined}
                  />
                </div>
                {open.status === "pending" ? (
                  <div className="flex gap-2 border-t pt-4">
                    <Button
                      variant="outline"
                      onClick={() => setDecision({ id: open.id, d: "rejected" })}
                    >
                      <X /> Reject
                    </Button>
                    <Button onClick={() => setDecision({ id: open.id, d: "approved" })}>
                      <Check /> Approve and update roster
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
        decision={decision?.d ?? "approved"}
        title={decision?.d === "rejected" ? "Reject shift change" : "Approve shift change"}
        description={
          decision?.d === "approved"
            ? "The roster is updated for that day, including the swap partner if there is one."
            : undefined
        }
        onConfirm={async (note) => {
          if (!decision) return;
          await decide.run(decision.id, session.employee.id, decision.d, note);
        }}
      />
      <NewShiftChangeDialog open={newOpen} onOpenChange={onNewOpenChange} />
    </>
  );
}

function NewShiftChangeDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
}) {
  const session = useSession();
  const options = useVisibleEmployees();
  const { data: shifts } = useApi(listShifts, []);
  const [employeeId, setEmployeeId] = useState("");
  const [date, setDate] = useState(day(1));
  const [toShift, setToShift] = useState("");
  const [swap, setSwap] = useState("none");
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const m = useMutation(createShiftChange);
  useEffect(() => {
    if (open) {
      setEmployeeId("");
      setDate(day(1));
      setToShift("");
      setSwap("none");
      setReason("");
      setError(null);
    }
  }, [open]);
  const e = employeeById(employeeId);
  const current = e ? shiftOn(e, date) : null;
  const swapOptions = useMemo(() => {
    if (!e || !toShift) return [];
    return employees
      .filter(
        (x) =>
          x.active &&
          x.id !== e.id &&
          x.branchId === e.branchId &&
          shiftOn(x, date).code === toShift,
      )
      .slice(0, 40);
  }, [e, toShift, date]);
  const submit = async () => {
    if (!employeeId) return setError("Pick an employee.");
    if (!toShift) return setError("Pick the new shift.");
    try {
      await m.run(
        { employeeId, date, toShift, reason, swapWithId: swap === "none" ? null : swap },
        session.employee.id,
      );
      toast.success("Change-shift request submitted");
      onOpenChange(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    }
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Request shift change</DialogTitle>
          <DialogDescription>
            Filed on the employee's behalf. It goes to their manager, then HR.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1.5">
            <Label>Employee</Label>
            <EmployeePicker value={employeeId} onChange={setEmployeeId} options={options} />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>Date</Label>
              <DateField value={date} onChange={setDate} min={day(0)} max={day(60)} />
            </div>
            <div className="space-y-1.5">
              <Label>Current shift</Label>
              <div className="flex h-9 items-center">
                {current ? (
                  <ShiftChip code={current.code} />
                ) : (
                  <span className="text-sm text-muted-foreground">Pick an employee</span>
                )}
              </div>
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>New shift</Label>
              <Select
                value={toShift}
                onValueChange={(v) => {
                  setToShift(v);
                  setSwap("none");
                }}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select shift" />
                </SelectTrigger>
                <SelectContent>
                  {(shifts ?? [])
                    .filter((s) => s.active && s.kind !== "holiday")
                    .map((s) => (
                      <SelectItem key={s.code} value={s.code}>
                        {s.name}
                        {s.kind === "work" ? `, ${s.start}–${s.end}` : ""}
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Swap with (optional)</Label>
              <Select value={swap} onValueChange={setSwap} disabled={!swapOptions.length}>
                <SelectTrigger>
                  <SelectValue placeholder="No swap" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">No swap</SelectItem>
                  {swapOptions.map((x) => (
                    <SelectItem key={x.id} value={x.id}>
                      {x.fullName}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="scr-reason">Reason</Label>
            <Textarea
              id="scr-reason"
              rows={3}
              value={reason}
              onChange={(ev) => setReason(ev.target.value)}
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
            Submit request
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

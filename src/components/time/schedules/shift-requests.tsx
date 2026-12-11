import { useEffect, useMemo, useState } from "react";
import { SheetActions } from "@/components/app/sheet-actions";
import { ApprovalSteps } from "@/components/employees/approval-steps";
import {
  Banner,
  DetailBody,
  DetailHeader,
  Section,
  type BannerTone,
} from "@/components/time/detail-sheet";
import { ArrowRight, Check, Loader2, X } from "lucide-react";
import { toast } from "sonner";
import { Panel } from "@/components/app/page";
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
import { Sheet, SheetContent } from "@/components/ui/sheet";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DateField,
  DecisionDialog,
  EmployeePicker,
  RequestBadge,
  ReviewButton,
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
import { eligibleShifts } from "@/lib/api/app-attendance";
import { employeeById } from "@/mocks/data/employees";
import { shiftByCode } from "@/mocks/time/shifts";
import { day } from "@/mocks/dates";

export function ShiftRequestsView({
  focusId,
  newOpen,
  onNewOpenChange,
  newFor,
}: {
  focusId?: string;
  newOpen: boolean;
  onNewOpenChange: (o: boolean) => void;
  /** Employee the new request starts with. */
  newFor?: string;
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
  const all = useMemo(() => scope.byEmployee(data ?? []), [data, scope]);
  const pending = all.filter((r) => r.status === "pending").length;
  const [filterValues, setFilterValues] = useState<Record<string, string>>({});
  const effectiveFilters = useMemo(
    () =>
      filterValues.status === undefined && data
        ? { ...filterValues, status: pending ? "pending" : "__all" }
        : filterValues,
    [filterValues, pending, data],
  );
  const open = all.find((r) => r.id === openId) ?? null;
  // Super Admin decides any request; anyone else only on their own turn.
  const canDecide = (r: ShiftChangeRequest) =>
    r.status === "pending" &&
    (session.role.key === "super-admin" ||
      r.steps.find((x) => x.status === "waiting")?.approverId === session.employee.id);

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
      // Current shift over the requested one, so the column stays narrow.
      cell: (r) => (
        <span className="flex flex-col gap-0.5">
          <ShiftChip code={r.fromShift} className="opacity-70" />
          <span className="inline-flex items-center gap-1.5">
            <ArrowRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
            <ShiftChip code={r.toShift} className="font-medium" />
          </span>
        </span>
      ),
      csv: (r) =>
        `${shiftByCode(r.fromShift)?.name ?? r.fromShift} to ${shiftByCode(r.toShift)?.name ?? r.toShift}`,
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
      cell: (r) => (
        <ReviewButton label={canDecide(r) ? "Review" : "Details"} onClick={() => setOpenId(r.id)} />
      ),
      className: "w-px",
    },
  ];

  return (
    <div className="space-y-4">
      <Panel flush>
        <DataTable
          rows={data ? all : undefined}
          loading={loading}
          columns={columns}
          rowKey={(r) => r.id}
          searchText={(r) => employeeById(r.employeeId)?.fullName ?? ""}
          searchPlaceholder="Search employees"
          filters={[
            {
              key: "status",
              label: "Status",
              options: [
                { value: "pending", label: "Waiting for approval" },
                { value: "approved", label: "Approved" },
                { value: "rejected", label: "Rejected" },
                { value: "cancelled", label: "Cancelled" },
              ],
              match: (r, v) => r.status === v,
            },
          ]}
          filterValues={effectiveFilters}
          onFilterValuesChange={setFilterValues}
          onRowClick={(r) => setOpenId(r.id)}
          exportName="change-shift-requests"
          initialSort={{ key: "submitted", dir: "desc" }}
          emptyTitle="No shift change requests"
        />
      </Panel>
      <Sheet open={!!open} onOpenChange={(o) => !o && setOpenId(null)}>
        <SheetContent className="flex w-full flex-col gap-0 p-0 sm:max-w-xl">
          {open ? (
            <ShiftChangeDetail
              r={open}
              canDecide={canDecide(open)}
              onDecide={(d) => setDecision({ id: open.id, d })}
            />
          ) : null}
        </SheetContent>
      </Sheet>
      <DecisionDialog
        open={!!decision}
        onOpenChange={(o) => !o && setDecision(null)}
        decision={decision?.d ?? "approved"}
        title={decision?.d === "rejected" ? "Reject shift change" : "Approve shift change"}
        description={
          decision?.d === "approved" ? "The schedule is updated for that day." : undefined
        }
        onConfirm={async (note) => {
          if (!decision) return;
          await decide.run(decision.id, session.employee.id, decision.d, note);
        }}
      />
      <NewShiftChangeDialog
        open={newOpen}
        onOpenChange={onNewOpenChange}
        defaultEmployeeId={newFor}
      />
    </div>
  );
}

function ShiftChangeDetail({
  r,
  canDecide,
  onDecide,
}: {
  r: ShiftChangeRequest;
  canDecide: boolean;
  onDecide: (d: "approved" | "rejected") => void;
}) {
  const session = useSession();
  const waitingFor = employeeById(
    r.steps.find((x) => x.status === "waiting" || x.status === "pending")?.approverId,
  );
  const rejectNote = r.steps.find((x) => x.status === "rejected")?.note;
  const banner: { tone: BannerTone; text: string } =
    r.status === "pending"
      ? canDecide
        ? { tone: "action", text: "Your approval is needed. Approving updates the schedule." }
        : { tone: "wait", text: `Waiting for ${waitingFor?.fullName ?? "the approver"}.` }
      : r.status === "approved"
        ? { tone: "done", text: `Approved. The schedule for ${fmtDateDay(r.date)} is updated.` }
        : r.status === "rejected"
          ? { tone: "bad", text: `Rejected${rejectNote ? `: ${rejectNote}` : "."}` }
          : { tone: "off", text: "Cancelled. The schedule stays as it was." };
  return (
    <>
      <DetailHeader
        employeeId={r.employeeId}
        badges={
          <>
            <RequestBadge status={r.status} steps={r.steps} />
            <span className="text-[13px] text-muted-foreground">
              Shift change, {fmtDateDay(r.date)}
            </span>
          </>
        }
      />
      <DetailBody>
        <Banner tone={banner.tone}>{banner.text}</Banner>
        <Section title="What changes" aside={fmtDateDay(r.date)}>
          <div className="overflow-hidden rounded-lg border">
            <div className="grid grid-cols-[minmax(0,1fr)_20px_minmax(0,1fr)] gap-x-3 border-b bg-muted/45 px-4 py-2 text-[12px] font-medium text-muted-foreground">
              <span>Current shift</span>
              <span />
              <span>Requested shift</span>
            </div>
            <div className="grid grid-cols-[minmax(0,1fr)_20px_minmax(0,1fr)] items-center gap-x-3 px-4 py-3 text-sm">
              <ShiftChip code={r.fromShift} className="flex-wrap" />
              <ArrowRight className="h-3.5 w-3.5 text-muted-foreground" />
              <ShiftChip code={r.toShift} className="flex-wrap font-semibold" />
            </div>
          </div>
        </Section>
        <Section title="Reason">
          <p className="text-sm leading-relaxed">{r.reason}</p>
        </Section>
        <Section title="Approval">
          <ApprovalSteps
            steps={r.steps}
            submittedAt={r.submittedAt}
            submittedById={r.filedBy ?? r.employeeId}
            me={session.employee.id}
          />
        </Section>
      </DetailBody>
      {canDecide ? (
        <SheetActions>
          <Button
            variant="outline"
            className="text-danger hover:text-danger"
            onClick={() => onDecide("rejected")}
          >
            <X /> Reject
          </Button>
          <Button onClick={() => onDecide("approved")}>
            <Check /> Approve
          </Button>
        </SheetActions>
      ) : null}
    </>
  );
}

function NewShiftChangeDialog({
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
  const { data: shifts } = useApi(listShifts, []);
  const [employeeId, setEmployeeId] = useState("");
  const [date, setDate] = useState(day(1));
  const [toShift, setToShift] = useState("");
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const m = useMutation(createShiftChange);
  useEffect(() => {
    if (open) {
      setEmployeeId(defaultEmployeeId ?? "");
      setDate(day(1));
      setToShift("");
      setReason("");
      setError(null);
    }
  }, [open, defaultEmployeeId]);
  const e = employeeById(employeeId);
  const current = e ? shiftOn(e, date) : null;
  // HR changing someone else's shift needs no approval; your own request does.
  const onBehalf = !!employeeId && employeeId !== session.employee.id;
  // Same choices as the employee app: the shifts of the employee's schedule
  // (and a day off), minus the one they already have that day.
  const choices = e
    ? eligibleShifts(e)
        .filter((c) => c !== current?.code)
        .map((c) => (shifts ?? []).find((s) => s.code === c))
        .filter((s): s is NonNullable<typeof s> => !!s)
    : [];
  const submit = async () => {
    if (!employeeId) return setError("Pick an employee.");
    if (!toShift) return setError("Pick the new shift.");
    try {
      await m.run({ employeeId, date, toShift, reason, swapWithId: null }, session.employee.id, {
        approveNow: onBehalf,
      });
      toast.success(
        onBehalf
          ? `Shift changed for ${employeeById(employeeId)?.firstName} on ${fmtDate(date)}`
          : "Change-shift request submitted",
      );
      onOpenChange(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    }
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{onBehalf ? "Change shift" : "Request shift change"}</DialogTitle>
          <DialogDescription>
            {onBehalf
              ? "Recorded by HR, so it applies to the schedule right away. Requests employees send from the app go through their approval line."
              : "Goes through your approval line before the schedule changes."}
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
          <div className="space-y-1.5">
            <Label>New shift</Label>
            <Select value={toShift} onValueChange={setToShift} disabled={!e}>
              <SelectTrigger>
                <SelectValue placeholder={e ? "Select shift" : "Pick an employee first"} />
              </SelectTrigger>
              <SelectContent>
                {choices.map((s) => (
                  <SelectItem key={s.code} value={s.code}>
                    {s.name}
                    {s.kind === "work" ? `, ${s.start}–${s.end}` : ""}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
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
            {onBehalf ? "Change shift" : "Submit request"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

import { useEffect, useMemo, useState } from "react";
import { ArrowRight, Check, Loader2, Paperclip, X } from "lucide-react";
import { toast } from "sonner";
import { Panel } from "@/components/app/page";
import { DataTable, type Column } from "@/components/app/data-table";
import { EmployeeCell } from "@/components/app/person";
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
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { DetailList } from "@/components/app/page";
import {
  ApprovalTimeline,
  DateField,
  DecisionDialog,
  EmployeePicker,
  QueueToggle,
  RequestBadge,
  ReviewButton,
  useQueue,
  useVisibleEmployees,
} from "@/components/time/shared";
import { fmtDate, fmtDateDay, fmtRelative } from "@/lib/format";
import { useApi, useMutation } from "@/lib/use-api";
import { useScope, useSession } from "@/lib/session";
import {
  createCorrection,
  decideCorrection,
  listCorrections,
  shiftOn,
  type CorrectionRequest,
} from "@/lib/api/time";
import { employeeById } from "@/mocks/data/employees";
import { day } from "@/mocks/dates";

function punchSpan(a: string | null | undefined, b: string | null | undefined) {
  if (a && b) return `${a}–${b}`;
  if (a) return `${a}, no out`;
  if (b) return `No in, ${b}`;
  return "No punches";
}

export function CorrectionsView({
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
  const { data, loading } = useApi(listCorrections, []);
  const [openId, setOpenId] = useState<string | null>(focusId ?? null);
  const [decision, setDecision] = useState<{ id: string; d: "approved" | "rejected" } | null>(null);
  const decide = useMutation(decideCorrection);
  useEffect(() => {
    if (focusId) setOpenId(focusId);
  }, [focusId]);
  const all = useMemo(() => scope.byEmployee(data ?? []), [data, scope]);
  const { queue, setQueue, rows, pending } = useQueue(all, !!data);
  const open = all.find((r) => r.id === openId) ?? null;

  const columns: Column<CorrectionRequest>[] = [
    {
      key: "employee",
      header: "Employee",
      cell: (r) => <EmployeeCell employeeId={r.employeeId} link={false} />,
      sort: (r) => employeeById(r.employeeId)?.fullName,
      className: "min-w-[13rem]",
    },
    {
      key: "date",
      header: "Date",
      cell: (r) => fmtDate(r.date),
      sort: (r) => r.date,
    },
    {
      key: "category",
      header: "Type",
      cell: (r) => r.category,
      sort: (r) => r.category,
      hideOnMobile: true,
    },
    {
      key: "change",
      header: "Recorded → requested",
      cell: (r) => (
        <span className="inline-flex items-center gap-2 tabular">
          <span className="text-muted-foreground">{punchSpan(r.originalIn, r.originalOut)}</span>
          <ArrowRight className="h-3.5 w-3.5 text-muted-foreground" />
          <span>{punchSpan(r.clockIn, r.clockOut)}</span>
        </span>
      ),
      csv: (r) =>
        `${r.originalIn ?? ""}-${r.originalOut ?? ""} to ${r.clockIn ?? ""}-${r.clockOut ?? ""}`,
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
        r.status === "pending" ? <ReviewButton onClick={() => setOpenId(r.id)} /> : null,
    },
  ];

  return (
    <div className="space-y-4">
      <QueueToggle value={queue} onChange={setQueue} pending={pending} />
      <Panel flush>
        <DataTable
          rows={data ? rows : undefined}
          loading={loading}
          columns={columns}
          rowKey={(r) => r.id}
          searchText={(r) => employeeById(r.employeeId)?.fullName ?? ""}
          searchPlaceholder="Search employees"
          onRowClick={(r) => setOpenId(r.id)}
          exportName="attendance-corrections"
          initialSort={{ key: "submitted", dir: "desc" }}
          emptyTitle={
            queue === "review" ? "No corrections waiting for review" : "No correction requests"
          }
        />
      </Panel>

      <Sheet open={!!open} onOpenChange={(o) => !o && setOpenId(null)}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-lg">
          {open ? (
            <>
              <SheetHeader>
                <SheetTitle>Attendance correction</SheetTitle>
                <SheetDescription>{open.category}</SheetDescription>
              </SheetHeader>
              <div className="space-y-5">
                <div className="flex items-center justify-between gap-3">
                  <EmployeeCell
                    employeeId={open.employeeId}
                    sub={employeeById(open.employeeId)?.employeeId}
                    size={40}
                  />
                  <RequestBadge status={open.status} steps={open.steps} />
                </div>
                <DetailList
                  items={[
                    { label: "Attendance date", value: fmtDateDay(open.date) },
                    {
                      label: "Shift",
                      value: (() => {
                        const e = employeeById(open.employeeId);
                        const s = e ? shiftOn(e, open.date) : null;
                        return s ? `${s.name}, ${s.start}–${s.end}` : "-";
                      })(),
                    },
                    {
                      label: "Recorded",
                      value: `${open.originalIn ?? "-"} to ${open.originalOut ?? "-"}`,
                    },
                    {
                      label: "Requested",
                      value: `${open.clockIn ?? "-"} to ${open.clockOut ?? "-"}`,
                    },
                    { label: "Reason", value: open.reason },
                    ...(open.attachmentName
                      ? [
                          {
                            label: "Attachment",
                            value: (
                              <span className="inline-flex items-center gap-1 text-primary">
                                <Paperclip className="h-3.5 w-3.5" />
                                {open.attachmentName}
                              </span>
                            ),
                          },
                        ]
                      : []),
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
                  <div className="flex gap-2 border-t bg-background py-4 sticky -bottom-6 -mx-6 -mb-6 px-6">
                    <Button onClick={() => setDecision({ id: open.id, d: "approved" })}>
                      <Check /> Approve correction
                    </Button>
                    <Button
                      variant="outline"
                      onClick={() => setDecision({ id: open.id, d: "rejected" })}
                    >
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
        decision={decision?.d ?? "approved"}
        title={decision?.d === "rejected" ? "Reject correction" : "Approve correction"}
        description={
          decision?.d === "approved"
            ? "The attendance record takes the requested times. This settles every remaining approval step."
            : "The recorded punches stay as they are."
        }
        onConfirm={async (note) => {
          if (!decision) return;
          await decide.run(decision.id, session.employee.id, decision.d, note);
        }}
      />
      <NewCorrectionDialog open={newOpen} onOpenChange={onNewOpenChange} />
    </div>
  );
}

const CATEGORIES: CorrectionRequest["category"][] = [
  "Forgot to clock out",
  "Forgot to clock in",
  "Clock-in rejected",
  "Machine offline",
  "Wrong time recorded",
];

function NewCorrectionDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
}) {
  const session = useSession();
  const options = useVisibleEmployees();
  const [employeeId, setEmployeeId] = useState("");
  const [date, setDate] = useState(day(-1));
  const [clockIn, setClockIn] = useState("");
  const [clockOut, setClockOut] = useState("");
  const [category, setCategory] = useState<CorrectionRequest["category"]>("Forgot to clock out");
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const m = useMutation(createCorrection);
  useEffect(() => {
    if (open) {
      setEmployeeId("");
      setDate(day(-1));
      setClockIn("");
      setClockOut("");
      setReason("");
      setError(null);
    }
  }, [open]);
  const e = employeeById(employeeId);
  const shift = e ? shiftOn(e, date) : null;
  const submit = async () => {
    if (!employeeId) return setError("Pick an employee.");
    try {
      await m.run(
        {
          employeeId,
          date,
          clockIn: clockIn || null,
          clockOut: clockOut || null,
          reason,
          category,
        },
        session.employee.id,
      );
      toast.success("Correction request submitted");
      onOpenChange(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    }
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Request attendance correction</DialogTitle>
          <DialogDescription>Goes to the employee's manager, then HR.</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1.5">
            <Label>Employee</Label>
            <EmployeePicker value={employeeId} onChange={setEmployeeId} options={options} />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>Attendance date</Label>
              <DateField value={date} onChange={setDate} min={day(-30)} max={day(0)} />
            </div>
            <div className="space-y-1.5">
              <Label>What happened</Label>
              <Select
                value={category}
                onValueChange={(v) => setCategory(v as CorrectionRequest["category"])}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {CATEGORIES.map((c) => (
                    <SelectItem key={c} value={c}>
                      {c}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          {shift ? (
            <p className="text-xs text-muted-foreground">
              {shift.kind === "work"
                ? `Scheduled: ${shift.name}, ${shift.start} to ${shift.end}`
                : `${shift.name} on this date`}
            </p>
          ) : null}
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="cor-in">Correct clock in</Label>
              <Input
                id="cor-in"
                type="time"
                value={clockIn}
                onChange={(ev) => setClockIn(ev.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="cor-out">Correct clock out</Label>
              <Input
                id="cor-out"
                type="time"
                value={clockOut}
                onChange={(ev) => setClockOut(ev.target.value)}
              />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="cor-reason">Details</Label>
            <Textarea
              id="cor-reason"
              rows={3}
              value={reason}
              onChange={(ev) => setReason(ev.target.value)}
              placeholder="For example: phone battery died before clocking out"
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
            Submit correction
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

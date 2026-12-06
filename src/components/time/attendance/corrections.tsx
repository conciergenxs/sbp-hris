import { useEffect, useMemo, useState } from "react";
import { Check, Loader2, Paperclip, X } from "lucide-react";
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
  RequestBadge,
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
  const rows = useMemo(() => scope.byEmployee(data ?? []), [data, scope]);
  const open = rows.find((r) => r.id === openId) ?? null;

  const columns: Column<CorrectionRequest>[] = [
    {
      key: "employee",
      header: "Employee",
      cell: (r) => <EmployeeCell employeeId={r.employeeId} link={false} />,
      sort: (r) => employeeById(r.employeeId)?.fullName,
      className: "min-w-[13rem]",
    },
    { key: "date", header: "Attendance date", cell: (r) => fmtDate(r.date), sort: (r) => r.date },
    {
      key: "category",
      header: "Type",
      cell: (r) => r.category,
      sort: (r) => r.category,
      hideOnMobile: true,
    },
    {
      key: "recorded",
      header: "Recorded",
      cell: (r) => (
        <span className="tabular text-muted-foreground">{`${r.originalIn ?? "-"} – ${r.originalOut ?? "-"}`}</span>
      ),
      csv: (r) => `${r.originalIn ?? ""}-${r.originalOut ?? ""}`,
    },
    {
      key: "requested",
      header: "Requested",
      cell: (r) => (
        <span className="font-medium tabular">{`${r.clockIn ?? "-"} – ${r.clockOut ?? "-"}`}</span>
      ),
      csv: (r) => `${r.clockIn ?? ""}-${r.clockOut ?? ""}`,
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
          exportName="attendance-corrections"
          initialSort={{ key: "submitted", dir: "desc" }}
          emptyTitle="No correction requests"
          emptyDescription="Requests employees file when they miss a punch show up here."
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
                  <EmployeeCell employeeId={open.employeeId} size={40} />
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
                  <div className="flex gap-2 border-t pt-4">
                    <Button
                      variant="outline"
                      onClick={() => setDecision({ id: open.id, d: "rejected" })}
                    >
                      <X /> Reject
                    </Button>
                    <Button onClick={() => setDecision({ id: open.id, d: "approved" })}>
                      <Check /> Approve and update attendance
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
            ? "The attendance record is updated with the requested times. Approving here settles every remaining approval step."
            : "The recorded punches stay as they are."
        }
        onConfirm={async (note) => {
          if (!decision) return;
          await decide.run(decision.id, session.employee.id, decision.d, note);
        }}
      />
      <NewCorrectionDialog open={newOpen} onOpenChange={onNewOpenChange} />
    </>
  );
}

const CATEGORIES: CorrectionRequest["category"][] = [
  "Forgot to clock out",
  "Forgot to clock in",
  "Outside geofence",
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
              <Label>Attendance date</Label>
              <DateField value={date} onChange={setDate} min={day(-30)} max={day(0)} />
            </div>
            <div className="space-y-1.5">
              <Label>Type</Label>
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
            <p className="rounded-md bg-muted px-3 py-2 text-xs text-muted-foreground">
              {shift.kind === "work"
                ? `Scheduled ${shift.name}, ${shift.start} to ${shift.end}`
                : `${shift.name} on this date`}
            </p>
          ) : null}
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="cor-in">Clock in</Label>
              <Input
                id="cor-in"
                type="time"
                value={clockIn}
                onChange={(ev) => setClockIn(ev.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="cor-out">Clock out</Label>
              <Input
                id="cor-out"
                type="time"
                value={clockOut}
                onChange={(ev) => setClockOut(ev.target.value)}
              />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="cor-reason">Reason</Label>
            <Textarea
              id="cor-reason"
              rows={3}
              value={reason}
              onChange={(ev) => setReason(ev.target.value)}
              placeholder="What happened"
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

import { SelfRequester } from "@/components/app/self-requester";
import { inPeriod, type Period } from "@/components/time/attendance/period-picker";
import { useEffect, useMemo, useState } from "react";
import { ArrowRight, Check, Loader2, Paperclip, X } from "lucide-react";
import { toast } from "sonner";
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
import { Sheet, SheetContent } from "@/components/ui/sheet";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { StatusBadge } from "@/components/app/status-badge";
import { ApprovalSteps } from "@/components/employees/approval-steps";
import {
  Banner,
  DetailBody,
  DetailFooter,
  DetailHeader,
  Section,
  type BannerTone,
} from "@/components/time/detail-sheet";
import { cn } from "@/lib/utils";
import { DateField, DecisionDialog, RequestBadge, ReviewButton } from "@/components/time/shared";
import { fmtDate, fmtDateDay, fmtRelative } from "@/lib/format";
import { useApi, useMutation } from "@/lib/use-api";
import { useScope, useSession } from "@/lib/session";
import {
  decideCorrection,
  getAttendance,
  listCorrections,
  shiftOn,
  type CorrectionRequest,
} from "@/lib/api/time";
import { submitCorrection, type CorrectionCategory } from "@/lib/api/app-attendance";
import { guessCorrection } from "@/components/mobile/attendance/status";
import { employeeById } from "@/mocks/data/employees";
import { day } from "@/mocks/dates";
import { titleNode } from "@/lib/title-case";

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
  period = null,
}: {
  focusId?: string;
  newOpen: boolean;
  onNewOpenChange: (o: boolean) => void;
  /** Attendance dates to show; null shows every date. */
  period?: Period | null;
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
  const all = useMemo(
    () => scope.byEmployee(data ?? []).filter((r) => inPeriod(r.date, period)),
    [data, scope, period],
  );
  // Status is a table filter; it opens on the requests waiting for a decision.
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
  const isSuper = session.role.key === "super-admin";
  // The approver whose turn it is decides; a Super Admin can decide for them.
  const canDecide = (r: CorrectionRequest) =>
    r.status === "pending" &&
    (isSuper || r.steps.find((x) => x.status === "waiting")?.approverId === session.employee.id);

  const columns: Column<CorrectionRequest>[] = [
    {
      key: "employee",
      header: "Employee",
      cell: (r) => <EmployeeCell employeeId={r.employeeId} link={false} />,
      sort: (r) => employeeById(r.employeeId)?.fullName,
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
      // Only the requests waiting on me get a button; the rest open from the row.
      cell: (r) =>
        canDecide(r) ? <ReviewButton label="Review" onClick={() => setOpenId(r.id)} /> : null,
    },
  ];

  return (
    <div>
      <DataTable
        layout="detached"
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
            ],
            match: (r, v) => r.status === v,
          },
        ]}
        filterValues={effectiveFilters}
        onFilterValuesChange={setFilterValues}
        onRowClick={(r) => setOpenId(r.id)}
        initialSort={{ key: "submitted", dir: "desc" }}
        emptyTitle="No attendance requests"
      />

      <Sheet open={!!open} onOpenChange={(o) => !o && setOpenId(null)}>
        <SheetContent className="flex w-full flex-col gap-0 p-0 sm:max-w-xl">
          {open ? (
            <RequestDetail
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
        title={
          decision?.d === "rejected" ? "Reject attendance request" : "Approve attendance request"
        }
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

function RequestDetail({
  r,
  canDecide,
  onDecide,
}: {
  r: CorrectionRequest;
  canDecide: boolean;
  onDecide: (d: "approved" | "rejected") => void;
}) {
  const session = useSession();
  const e = employeeById(r.employeeId);
  const shift = e ? shiftOn(e, r.date) : null;
  const waitingFor = employeeById(r.steps.find((x) => x.status === "waiting")?.approverId);
  const rejectNote = r.steps.find((x) => x.status === "rejected")?.note;
  const banner: { tone: BannerTone; text: string } =
    r.status === "pending"
      ? canDecide
        ? {
            tone: "action",
            text: "Your approval is needed. Approving updates the attendance record.",
          }
        : { tone: "wait", text: `Waiting for ${waitingFor?.fullName ?? "the approver"}.` }
      : r.status === "approved"
        ? {
            tone: "done",
            text: `Approved. The attendance record now shows ${punchSpan(r.clockIn, r.clockOut)}.`,
          }
        : r.status === "rejected"
          ? {
              tone: "bad",
              text: `Rejected${rejectNote ? `: ${rejectNote}` : "."} The recorded punches stay.`,
            }
          : { tone: "off", text: "Cancelled. The recorded punches stay." };
  const rows: [string, string | null, string | null][] = [
    ["Clock in", r.originalIn, r.clockIn],
    ["Clock out", r.originalOut, r.clockOut],
  ];
  return (
    <>
      <DetailHeader
        employeeId={r.employeeId}
        badges={
          <>
            <RequestBadge status={r.status} steps={r.steps} />
            <StatusBadge tone="neutral">{r.category}</StatusBadge>
          </>
        }
      />
      <DetailBody>
        <Banner tone={banner.tone}>{banner.text}</Banner>

        <Section
          title="What changes"
          aside={`${fmtDateDay(r.date)}${shift ? `, ${shift.name} ${shift.start}–${shift.end}` : ""}`}
        >
          <div className="overflow-hidden rounded-lg border">
            <div className="grid grid-cols-[6rem_minmax(0,1fr)_20px_minmax(0,1fr)] gap-x-3 border-b bg-muted/45 px-4 py-2 text-[12px] font-medium text-muted-foreground">
              <span />
              <span>Recorded</span>
              <span />
              <span>Requested</span>
            </div>
            <ul className="divide-y">
              {rows.map(([label, from, to]) => (
                <li
                  key={label}
                  className="grid grid-cols-[6rem_minmax(0,1fr)_20px_minmax(0,1fr)] items-center gap-x-3 px-4 py-3 text-sm"
                >
                  <span className="text-muted-foreground">{titleNode(label)}</span>
                  <span className="text-muted-foreground tabular">{from ?? "Not recorded"}</span>
                  <ArrowRight className="h-3.5 w-3.5 text-muted-foreground" />
                  <span className={cn("tabular", from !== to && "font-semibold")}>{to ?? "-"}</span>
                </li>
              ))}
            </ul>
          </div>
        </Section>

        <Section title="Reason">
          <p className="text-sm leading-relaxed">{r.reason}</p>
          {r.attachmentName ? (
            <p className="mt-2 inline-flex items-center gap-1.5 text-sm text-primary">
              <Paperclip className="h-3.5 w-3.5" />
              {r.attachmentName}
            </p>
          ) : null}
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
        <DetailFooter>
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
        </DetailFooter>
      ) : null}
    </>
  );
}

/**
 * The dashboard's attendance request, for the person signed in. Same fields as
 * the app's correction: the day (this month, working days), its shift, the
 * correct clock in and out (prefilled from what was recorded), a reason and
 * optional attachments. What went wrong is worked out from the record.
 */
function NewCorrectionDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
}) {
  const session = useSession();
  const me = session.employee;
  const firstOfMonth = `${day(0).slice(0, 7)}-01`;
  const isWorkday = (d: string) => shiftOn(me, d).kind === "work";
  const lastWorkday = () => {
    for (let i = 0; i < 31; i++) {
      const d = day(-i);
      if (d < firstOfMonth) break;
      if (isWorkday(d)) return d;
    }
    return day(0);
  };
  const [date, setDate] = useState(lastWorkday);
  const [clockIn, setClockIn] = useState("");
  const [clockOut, setClockOut] = useState("");
  const [reason, setReason] = useState("");
  const [files, setFiles] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const m = useMutation(submitCorrection);
  const rec = useApi(
    () => (open ? getAttendance(me.id, date) : Promise.resolve(null)),
    [open, me.id, date],
  );
  const record = rec.data && rec.data.date === date ? rec.data : null;
  const workday = isWorkday(date);
  useEffect(() => {
    if (open) {
      setDate(lastWorkday());
      setReason("");
      setFiles([]);
      setError(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  // Prefill the times from what was recorded that day, like the app.
  useEffect(() => {
    if (!record) return;
    const g = guessCorrection(record);
    setClockIn(g.clockIn);
    setClockOut(g.clockOut);
  }, [record]);

  const submit = async () => {
    setError(null);
    if (!workday || (record && !record.scheduleIn))
      return setError("There's no shift on this day to correct.");
    if (!clockIn && !clockOut) return setError("Fill in the clock in, the clock out or both.");
    if (!reason.trim()) return setError("Write what happened.");
    const category: CorrectionCategory =
      (record ? guessCorrection(record).category : null) ?? "Wrong time recorded";
    try {
      await m.run(
        {
          employeeId: me.id,
          date,
          clockIn: clockIn || null,
          clockOut: clockOut || null,
          reason,
          category,
          attachments: files,
        },
        me.id,
      );
      toast.success("Attendance request sent", {
        description: "It goes to your approver like any other request.",
      });
      onOpenChange(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    }
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Request attendance</DialogTitle>
          <DialogDescription>
            For yourself. Other employees request attendance in their employee app.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1.5">
            <Label>Employee</Label>
            <SelfRequester />
          </div>
          <div className="space-y-1.5">
            <Label>Date</Label>
            <DateField value={date} onChange={setDate} min={firstOfMonth} max={day(0)} />
            <p className="text-xs text-muted-foreground">
              {!workday
                ? "Day off. Pick a working day this month."
                : !record
                  ? "Reading the shift…"
                  : record.scheduleIn
                    ? `Shift: ${record.shiftName ?? "Shift"}, ${record.scheduleIn}–${record.scheduleOut}`
                    : "There's no shift on this day."}
            </p>
          </div>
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
            <Label htmlFor="cor-reason">
              Reason <span className="text-danger">*</span>
            </Label>
            <Textarea
              id="cor-reason"
              rows={3}
              maxLength={200}
              value={reason}
              onChange={(ev) => setReason(ev.target.value)}
              placeholder="Briefly say what happened"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="cor-files">
              Attachment <span className="font-normal text-muted-foreground">(optional)</span>
            </Label>
            <Input
              id="cor-files"
              type="file"
              multiple
              accept=".jpg,.jpeg,.png,.pdf"
              className="h-9 cursor-pointer"
              onChange={(ev) =>
                setFiles(
                  Array.from(ev.target.files ?? [])
                    .filter((f) => f.size <= 5 * 1024 * 1024)
                    .slice(0, 5)
                    .map((f) => f.name),
                )
              }
            />
            <p className="text-xs text-muted-foreground">
              A note from your manager or a supporting photo. Up to 5 files, 5 MB each.
            </p>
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

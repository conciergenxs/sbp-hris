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
import {
  DateField,
  DecisionDialog,
  EmployeePicker,
  RequestBadge,
  ReviewButton,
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
      cell: (r) => (
        <ReviewButton label={canDecide(r) ? "Review" : "Details"} onClick={() => setOpenId(r.id)} />
      ),
    },
  ];

  return (
    <div>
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
              ],
              match: (r, v) => r.status === v,
            },
          ]}
          filterValues={effectiveFilters}
          onFilterValuesChange={setFilterValues}
          onRowClick={(r) => setOpenId(r.id)}
          exportName="attendance-requests"
          initialSort={{ key: "submitted", dir: "desc" }}
          emptyTitle="No attendance requests"
        />
      </Panel>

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

const CATEGORIES: CorrectionRequest["category"][] = [
  "Forgot to clock out",
  "Forgot to clock in",
  "Attendance rejected",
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
      toast.success(`Attendance saved for ${e?.fullName}`, {
        description: "Filed by HR, so it is approved and applied right away.",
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
            On the employee's behalf. Filed by HR, it is approved and applied right away; requests
            employees make in the app go to their manager, then HR.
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
            Save attendance
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

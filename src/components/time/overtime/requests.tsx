/**
 * Talenta's Overtime requests: every request with its approval, a status
 * filter, bulk approve and reject for the ones waiting, and an admin request
 * form that books overtime against the shift and is approved at once.
 */
import { companyColumn, employeeCompanyFilter } from "@/components/app/company";
import { SheetActions } from "@/components/app/sheet-actions";
import { ApprovalSteps } from "@/components/employees/approval-steps";
import {
  Banner,
  DetailBody,
  DetailHeader,
  Facts,
  Section,
  StatGrid,
  type BannerTone,
} from "@/components/time/detail-sheet";
import { useEffect, useMemo, useState } from "react";
import { Check, Loader2, Paperclip, X } from "lucide-react";
import { toast } from "sonner";
import { Panel, LoadingBlock } from "@/components/app/page";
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
import {
  DateField,
  DecisionDialog,
  EmployeePicker,
  RequestBadge,
  ReviewButton,
  ShiftChip,
  useVisibleEmployees,
} from "@/components/time/shared";
import { CalcBreakdown } from "@/components/time/overtime/calc";
import { fmtDate, fmtDateDay, fmtDuration, fmtRelative, idr, num } from "@/lib/format";
import { useApi, useMutation } from "@/lib/use-api";
import { useScope, useSession } from "@/lib/session";
import { decideOvertime, getOvertime, listOvertime, type OvertimeRow } from "@/lib/api/time";
import {
  overtimeLeaveDays,
  previewForm,
  requestOvertimeAsAdmin,
  type Compensation,
  type OvertimeForm,
} from "@/lib/api/time-overtime";
import { employeeById } from "@/mocks/data/employees";
import { day } from "@/mocks/dates";

const STATUS_LABEL: Record<string, string> = {
  pending: "Waiting for approval",
  approved: "Approved",
  rejected: "Rejected",
  cancelled: "Cancelled",
};

const days = (d: number) => (d === 0.5 ? "half a day" : `${num(d, 1)} ${d === 1 ? "day" : "days"}`);

export function CompensationCell({
  r,
}: {
  r: Pick<OvertimeRow, "compensation" | "amount" | "minutes">;
}) {
  return r.compensation === "Overtime leave" ? (
    <span className="block leading-tight">
      <span className="whitespace-nowrap">Overtime leave</span>
      <span className="block text-[12px] text-muted-foreground">
        {days(overtimeLeaveDays(r.minutes))} of leave
      </span>
    </span>
  ) : (
    <span className="block leading-tight">
      <span className="whitespace-nowrap">Paid overtime</span>
      <span className="block text-[12px] text-muted-foreground tabular">{idr(r.amount)}</span>
    </span>
  );
}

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
  const pending = all.filter((r) => r.status === "pending");
  // Open on what needs a decision, as long as there is something to decide.
  const [filters, setFilters] = useState<Record<string, string> | null>(null);
  const filterValues = filters ?? (data && !pending.length ? {} : { status: "pending" });

  const columns: Column<OvertimeRow>[] = [
    {
      key: "employee",
      header: "Employee name",
      cell: (r) => (
        <EmployeeCell
          employeeId={r.employeeId}
          sub={employeeById(r.employeeId)?.employeeId}
          link={false}
        />
      ),
      sort: (r) => employeeById(r.employeeId)?.fullName,
      csv: (r) => employeeById(r.employeeId)?.fullName,
      className: "max-w-[200px]",
    },
    companyColumn((r) => employeeById(r.employeeId)?.entityId, { optional: "hidden" }),
    {
      key: "submitted",
      header: "Requested",
      icon: null,
      cell: (r) => (
        <span className="whitespace-nowrap" title={fmtDate(r.submittedAt)}>
          {fmtRelative(r.submittedAt)}
        </span>
      ),
      sort: (r) => r.submittedAt,
      csv: (r) => r.submittedAt.slice(0, 10),
      hideOnMobile: true,
    },
    {
      key: "date",
      header: "Overtime date",
      icon: null,
      cell: (r) => (
        <span className="block leading-tight">
          <span className="whitespace-nowrap">{fmtDate(r.date)}</span>
          <span className="block text-[12px] text-muted-foreground">
            {r.dayType}
            {r.attachmentName ? (
              <Paperclip className="ml-1 inline h-3 w-3 align-[-2px]" aria-label="Attachment" />
            ) : null}
          </span>
        </span>
      ),
      sort: (r) => r.date,
      csv: (r) => r.date,
    },
    {
      key: "duration",
      header: "Duration",
      icon: null,
      cell: (r) => (
        <span className="block leading-tight">
          <span className="whitespace-nowrap">{fmtDuration(r.minutes)}</span>
          <span className="block text-[12px] text-muted-foreground tabular">
            {r.startTime}–{r.endTime}
          </span>
        </span>
      ),
      sort: (r) => r.minutes,
      csv: (r) => Math.round((r.minutes / 60) * 100) / 100,
    },
    {
      key: "compensation",
      header: "Compensation",
      icon: null,
      cell: (r) => <CompensationCell r={r} />,
      sort: (r) => (r.compensation === "Overtime leave" ? -1 : r.amount),
      csv: (r) =>
        r.compensation === "Overtime leave"
          ? `Overtime leave, ${overtimeLeaveDays(r.minutes)} days`
          : `Paid overtime, ${r.amount}`,
    },
    {
      key: "reason",
      header: "Reason",
      cell: (r) => (
        <span className="block max-w-[220px] truncate text-muted-foreground" title={r.reason}>
          {r.reason}
        </span>
      ),
      csv: (r) => r.reason,
      optional: "hidden",
    },
    {
      key: "status",
      header: "Status",
      cell: (r) => <RequestBadge status={r.status} steps={r.steps} />,
      sort: (r) => r.status,
      csv: (r) => STATUS_LABEL[r.status] ?? r.status,
    },
    {
      key: "actions",
      header: "",
      align: "right",
      cell: (r) =>
        r.status === "pending" ? (
          <ReviewButton onClick={() => setOpenId(r.id)} />
        ) : (
          <ReviewButton label="Details" onClick={() => setOpenId(r.id)} />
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
          searchText={(r) => {
            const e = employeeById(r.employeeId);
            return `${e?.fullName} ${e?.employeeId} ${r.reason}`;
          }}
          searchPlaceholder="Search name or ID"
          filters={[
            {
              key: "status",
              label: "Statuses",
              options: Object.entries(STATUS_LABEL).map(([value, label]) => ({ value, label })),
              match: (r, v) => r.status === v,
            },
            ...employeeCompanyFilter(scope.entityIds),
            {
              key: "compensation",
              label: "Compensations",
              options: ["Paid overtime", "Overtime leave"].map((v) => ({ value: v, label: v })),
              match: (r, v) => r.compensation === v,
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
          ]}
          filterValues={filterValues}
          onFilterValuesChange={setFilters}
          onRowClick={(r) => setOpenId(r.id)}
          selectable
          bulkActions={(sel, clear) => {
            const pend = sel.filter((r) => r.status === "pending");
            if (!pend.length)
              return (
                <span className="text-muted-foreground">
                  Only requests awaiting approval can be approved or rejected.
                </span>
              );
            return (
              <>
                <Button
                  size="sm"
                  onClick={() => {
                    setDecision({ ids: pend.map((r) => r.id), d: "approved" });
                    clear();
                  }}
                >
                  <Check /> Approve {num(pend.length)}
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  className="text-danger hover:text-danger"
                  onClick={() => {
                    setDecision({ ids: pend.map((r) => r.id), d: "rejected" });
                    clear();
                  }}
                >
                  <X /> Reject {num(pend.length)}
                </Button>
              </>
            );
          }}
          exportName="overtime-requests"
          initialSort={{ key: "submitted", dir: "desc" }}
          emptyTitle="No overtime requests"
          emptyDescription="Requests from the app and the ones you record show up here."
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
            ? decision.ids.length > 1
              ? `Reject ${decision.ids.length} overtime requests`
              : "Reject overtime"
            : decision && decision.ids.length > 1
              ? `Approve ${decision.ids.length} overtime requests`
              : "Approve overtime"
        }
        description={
          decision?.d === "approved"
            ? "Paid overtime goes to the next payroll run at the PP 35/2021 rates; overtime leave is added to the leave balance."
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
  const session = useSession();
  const { data, loading } = useApi(() => (id ? getOvertime(id) : Promise.resolve(null)), [id]);
  const r = data?.request;
  const e = r ? employeeById(r.employeeId) : undefined;
  const leave = r?.compensation === "Overtime leave";
  const h = data?.history;
  const waitingFor = employeeById(
    r?.steps.find((x) => x.status === "waiting" || x.status === "pending")?.approverId,
  );
  const mine = waitingFor?.id === session.employee.id || session.role.key === "super-admin";
  const rejectNote = r?.steps.find((x) => x.status === "rejected")?.note;
  const banner: { tone: BannerTone; text: string } | null = !r
    ? null
    : r.status === "pending"
      ? mine
        ? { tone: "action", text: "Your approval is needed." }
        : { tone: "wait", text: `Waiting for ${waitingFor?.fullName ?? "the approver"}.` }
      : r.status === "approved"
        ? {
            tone: "done",
            text: leave
              ? `Approved. ${days(overtimeLeaveDays(r.minutes))} added to annual leave.`
              : `Approved. ${idr(data!.calc.total)} goes into the next payroll.`,
          }
        : r.status === "rejected"
          ? { tone: "bad", text: `Rejected${rejectNote ? `: ${rejectNote}` : "."}` }
          : { tone: "off", text: "Cancelled. Not paid." };

  return (
    <Sheet open={!!id} onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="flex w-full flex-col gap-0 p-0 sm:max-w-xl">
        {loading && !data ? (
          <LoadingBlock />
        ) : r && e && data && h && banner ? (
          <>
            <DetailHeader
              employeeId={r.employeeId}
              badges={
                <>
                  <RequestBadge status={r.status} steps={r.steps} />
                  <span className="text-[13px] text-muted-foreground">
                    Overtime, {fmtDateDay(r.date)}
                  </span>
                </>
              }
            />
            <DetailBody>
              <Banner tone={banner.tone}>{banner.text}</Banner>

              <Facts
                items={[
                  {
                    label: "Time",
                    value: `${r.startTime}–${r.endTime}${r.breakMinutes ? `, ${r.breakMinutes} min break` : ""}`,
                  },
                  { label: "Duration", value: fmtDuration(r.minutes) },
                  { label: "Day type", value: r.dayType },
                  {
                    label: "Compensation",
                    value: leave
                      ? `Overtime leave, ${days(overtimeLeaveDays(r.minutes))}`
                      : `Paid, ${idr(data.calc.total)}`,
                  },
                  { label: "Reason", value: r.reason, wide: true },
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
                          wide: true,
                        },
                      ]
                    : []),
                ]}
              />

              <Section title="Overtime history" aside={`Since ${fmtDate(h.since)}`}>
                <StatGrid
                  items={[
                    {
                      label: "Requests",
                      value: num(h.submitted),
                      foot: `${num(h.approved)} approved, ${num(h.rejected)} rejected`,
                    },
                    {
                      label: "Approved hours",
                      value: h.approvedMinutes ? fmtDuration(h.approvedMinutes) : "None",
                      foot: h.approved
                        ? `${fmtDuration(Math.round(h.approvedMinutes / h.approved))} per request`
                        : "None yet",
                    },
                    {
                      label: "This month",
                      value: h.thisMonthMinutes ? fmtDuration(h.thisMonthMinutes) : "None",
                      foot: "Approved, not counting this one",
                    },
                    { label: "Paid out", value: idr(h.approvedPay), foot: "For approved overtime" },
                  ]}
                />
                {h.recent.length ? (
                  <ul className="mt-3 divide-y rounded-lg border">
                    {h.recent.map((x) => (
                      <li key={x.id} className="flex items-center gap-3 px-4 py-2.5 text-sm">
                        <span className="w-24 shrink-0 tabular">{fmtDate(x.date)}</span>
                        <span className="w-16 shrink-0 tabular">{fmtDuration(x.minutes)}</span>
                        <span className="min-w-0 flex-1 truncate text-muted-foreground">
                          {x.compensation === "Overtime leave" ? "Overtime leave" : idr(x.amount)}
                          {x.dayType !== "Workday" ? `, ${x.dayType.toLowerCase()}` : ""}
                        </span>
                        <RequestBadge status={x.status} steps={x.steps} />
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-3 text-sm text-muted-foreground">
                    No other overtime requests from {e.firstName}.
                  </p>
                )}
              </Section>

              {leave ? null : (
                <Section title="Pay">
                  <CalcBreakdown calc={data.calc} />
                </Section>
              )}

              <Section title="Approval">
                <ApprovalSteps
                  steps={r.steps}
                  submittedAt={r.submittedAt}
                  submittedById={r.filedBy ?? r.employeeId}
                  me={session.employee.id}
                />
              </Section>
            </DetailBody>
            {r.status === "pending" ? (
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
        ) : null}
      </SheetContent>
    </Sheet>
  );
}

const DURATIONS = [0, 30, 60, 90, 120, 150, 180, 210, 240];
const BREAKS = [0, 15, 30, 45, 60];

function MinuteSelect({
  value,
  onChange,
  options,
  id,
}: {
  value: number;
  onChange: (n: number) => void;
  options: number[];
  id?: string;
}) {
  return (
    <Select value={String(value)} onValueChange={(v) => onChange(Number(v))}>
      <SelectTrigger id={id} className="h-9">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {options.map((m) => (
          <SelectItem key={m} value={String(m)}>
            {m ? fmtDuration(m) : "None"}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

const blankForm = (employeeId = ""): OvertimeForm => ({
  employeeId,
  date: day(0),
  compensation: "Paid overtime",
  reason: "",
  before: 0,
  breakBefore: 0,
  after: 120,
  breakAfter: 0,
  scheduleIn: "08:00",
  scheduleOut: "14:00",
  breakMinutes: 60,
  attachmentName: null,
});

/**
 * Talenta's admin "Request overtime": the shift is read from the schedule;
 * on a workday overtime is booked before and/or after it, on a day off as a
 * schedule. Saved as approved, since an admin records overtime already
 * ordered in writing (SPL).
 */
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
  const [f, setF] = useState<OvertimeForm>(blankForm());
  const [error, setError] = useState<string | null>(null);
  const m = useMutation(requestOvertimeAsAdmin);
  useEffect(() => {
    if (open) {
      setF(blankForm(defaultEmployeeId ?? ""));
      setError(null);
    }
  }, [open, defaultEmployeeId]);
  const set = (patch: Partial<OvertimeForm>) => setF((x) => ({ ...x, ...patch }));
  const preview = f.employeeId ? previewForm(f) : null;
  const workday = preview?.dayType === "Workday" && preview.shift.kind === "work";

  const submit = async () => {
    if (!f.employeeId) return setError("Pick an employee.");
    if (!f.reason.trim()) return setError("Add the reason for the overtime.");
    try {
      await m.run(f, session.employee.id);
      toast.success(
        f.compensation === "Overtime leave"
          ? "Overtime recorded and approved. The leave days are added to the balance."
          : "Overtime recorded and approved. It's paid in the next payroll run.",
      );
      onOpenChange(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>Request overtime</DialogTitle>
          <DialogDescription>
            For overtime already ordered in writing (SPL). Saved as approved, so it skips the
            approval line.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-6 md:grid-cols-[minmax(0,1fr)_minmax(0,0.9fr)]">
          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label>Employee</Label>
              <EmployeePicker
                value={f.employeeId}
                onChange={(v) => set({ employeeId: v })}
                options={options}
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Overtime date</Label>
                <DateField
                  value={f.date}
                  onChange={(v) => set({ date: v })}
                  min={day(-30)}
                  max={day(30)}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Compensation</Label>
                <Select
                  value={f.compensation}
                  onValueChange={(v) => set({ compensation: v as Compensation })}
                >
                  <SelectTrigger className="h-9">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Paid overtime">Paid overtime</SelectItem>
                    <SelectItem value="Overtime leave">Overtime leave</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            {preview ? (
              <p className="flex flex-wrap items-center gap-1.5 text-[13px] text-muted-foreground">
                Shift that day: <ShiftChip code={preview.shift.code} small /> {preview.dayType}
              </p>
            ) : null}

            {preview ? (
              workday ? (
                <div className="space-y-3 rounded-lg border p-4">
                  <div>
                    <p className="text-sm font-medium">Before the shift starts</p>
                    <div className="mt-2 grid grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <Label htmlFor="ot-before" className="text-xs text-muted-foreground">
                          Overtime
                        </Label>
                        <MinuteSelect
                          id="ot-before"
                          value={f.before}
                          onChange={(v) => set({ before: v })}
                          options={DURATIONS}
                        />
                      </div>
                      <div className="space-y-1">
                        <Label htmlFor="ot-bb" className="text-xs text-muted-foreground">
                          Break during it
                        </Label>
                        <MinuteSelect
                          id="ot-bb"
                          value={f.breakBefore}
                          onChange={(v) => set({ breakBefore: v })}
                          options={BREAKS}
                        />
                      </div>
                    </div>
                  </div>
                  <div>
                    <p className="text-sm font-medium">After the shift ends</p>
                    <div className="mt-2 grid grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <Label htmlFor="ot-after" className="text-xs text-muted-foreground">
                          Overtime
                        </Label>
                        <MinuteSelect
                          id="ot-after"
                          value={f.after}
                          onChange={(v) => set({ after: v })}
                          options={DURATIONS}
                        />
                      </div>
                      <div className="space-y-1">
                        <Label htmlFor="ot-ba" className="text-xs text-muted-foreground">
                          Break during it
                        </Label>
                        <MinuteSelect
                          id="ot-ba"
                          value={f.breakAfter}
                          onChange={(v) => set({ breakAfter: v })}
                          options={BREAKS}
                        />
                      </div>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-3 gap-3 rounded-lg border p-4">
                  <div className="space-y-1">
                    <Label htmlFor="ot-in" className="text-xs text-muted-foreground">
                      Schedule in
                    </Label>
                    <Input
                      id="ot-in"
                      type="time"
                      value={f.scheduleIn}
                      onChange={(ev) => set({ scheduleIn: ev.target.value })}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="ot-out" className="text-xs text-muted-foreground">
                      Schedule out
                    </Label>
                    <Input
                      id="ot-out"
                      type="time"
                      value={f.scheduleOut}
                      onChange={(ev) => set({ scheduleOut: ev.target.value })}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="ot-brk" className="text-xs text-muted-foreground">
                      Break
                    </Label>
                    <MinuteSelect
                      id="ot-brk"
                      value={f.breakMinutes}
                      onChange={(v) => set({ breakMinutes: v })}
                      options={BREAKS}
                    />
                  </div>
                </div>
              )
            ) : null}

            <div className="space-y-1.5">
              <Label htmlFor="ot-reason">Reason</Label>
              <Textarea
                id="ot-reason"
                rows={2}
                value={f.reason}
                onChange={(ev) => set({ reason: ev.target.value })}
                placeholder="For example: export order closes on Friday"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ot-file">Attachment (optional)</Label>
              <Input
                id="ot-file"
                type="file"
                accept=".jpg,.jpeg,.png,.pdf,.csv,.xlsx"
                onChange={(ev) => set({ attachmentName: ev.target.files?.[0]?.name ?? null })}
                className="h-9 cursor-pointer"
              />
              <p className="text-[12px] text-muted-foreground">
                The signed overtime order (SPL). JPG, PNG, PDF, CSV or XLSX up to 10 MB.
              </p>
            </div>
          </div>

          <div className="space-y-3">
            {preview && preview.minutes > 0 && preview.calc ? (
              <>
                <div className="flex items-baseline justify-between rounded-lg bg-muted/50 px-4 py-3">
                  <span className="text-sm text-muted-foreground">Overtime</span>
                  <span className="font-semibold">
                    {fmtDuration(preview.minutes)}
                    <span className="ml-1.5 text-[13px] font-normal text-muted-foreground tabular">
                      {preview.startTime}–{preview.endTime}
                    </span>
                  </span>
                </div>
                {f.compensation === "Overtime leave" ? (
                  <div className="rounded-lg border px-4 py-3 text-sm">
                    <p className="font-semibold">
                      {preview.leaveDays
                        ? `${days(preview.leaveDays).replace(/^h/, "H")} of leave`
                        : "Not enough for leave yet"}
                    </p>
                    <p className="mt-1 text-muted-foreground">
                      Every 4 hours of overtime becomes half a day, added to the annual leave
                      balance. Not paid in payroll.
                    </p>
                  </div>
                ) : (
                  <CalcBreakdown calc={preview.calc} />
                )}
                {preview.minutes >= 240 ? (
                  <p className="text-xs text-muted-foreground">
                    4 hours or more: the company must provide a meal of at least 1,400 kcal.
                  </p>
                ) : null}
              </>
            ) : (
              <div className="flex h-full min-h-40 items-center justify-center rounded-lg bg-muted/50 p-6 text-center text-sm text-muted-foreground">
                {f.employeeId
                  ? "Set the overtime before or after the shift to see the pay."
                  : "Pick an employee to read their shift and see the pay."}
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
            {m.pending ? <Loader2 className="animate-spin" /> : <Check />}
            Save overtime
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

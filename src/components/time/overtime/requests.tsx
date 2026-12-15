/**
 * Talenta's Overtime requests: every request with its approval, a status
 * filter, bulk approve and reject for the ones waiting, and an admin request
 * form that books overtime against the shift and is approved at once.
 */
import { SelfRequester } from "@/components/app/self-requester";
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
import { Check, Eye, Loader2, Paperclip, X } from "lucide-react";
import { toast } from "sonner";
import { LoadingBlock, Segmented } from "@/components/app/page";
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
import { DateField, DecisionDialog, RequestBadge, ShiftChip } from "@/components/time/shared";
import { CalcBreakdown } from "@/components/time/overtime/calc";
import { fmtDate, fmtDateDay, fmtDuration, fmtRelative, idr, num } from "@/lib/format";
import { useApi, useMutation } from "@/lib/use-api";
import { useScope, useSession } from "@/lib/session";
import { decideOvertime, getOvertime, listOvertime, type OvertimeRow } from "@/lib/api/time";
import { overtimeLeaveDays } from "@/lib/api/time-overtime";
import { OT_LIMITS, fromMin, previewOvertime, shiftOn, toMin } from "@/lib/api/time";
import {
  OVERTIME_AHEAD_DAYS,
  canRequestOvertime,
  requestError,
  submitOvertime,
} from "@/lib/api/app-requests";
import { translate } from "@/lib/app/i18n";
import { employeeById } from "@/mocks/data/employees";
import { day } from "@/mocks/dates";

const STATUS_LABEL = {
  pending: "Waiting for approval",
  approved: "Approved",
  rejected: "Rejected",
  cancelled: "Cancelled",
} as const;

const days = (d: number) => (d === 0.5 ? "half a day" : `${num(d, 1)} ${d === 1 ? "day" : "days"}`);

export function CompensationCell({
  r,
}: {
  r: Pick<OvertimeRow, "compensation" | "amount" | "minutes">;
}) {
  // One line: the amount for paid overtime, the leave for overtime leave.
  return r.compensation === "Overtime leave" ? (
    <span className="whitespace-nowrap first-letter:uppercase" title="Overtime leave">
      {days(overtimeLeaveDays(r.minutes))} of leave
    </span>
  ) : (
    <span className="whitespace-nowrap tabular" title="Paid overtime">
      {idr(r.amount)}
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
  // Status is a tab, opening on what needs a decision.
  const [status, setStatus] = useState<keyof typeof STATUS_LABEL>("pending");
  const statusTabs = (
    <Segmented
      value={status}
      onChange={setStatus}
      options={(Object.keys(STATUS_LABEL) as (keyof typeof STATUS_LABEL)[]).map((k) => ({
        value: k,
        label: STATUS_LABEL[k],
        count: all.filter((r) => r.status === k).length,
      }))}
    />
  );

  const columns: Column<OvertimeRow>[] = [
    {
      key: "employee",
      header: "Employee name",
      cell: (r) => <EmployeeCell employeeId={r.employeeId} link={false} />,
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
        <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
          {fmtDate(r.date)}
          {r.attachmentName ? (
            <Paperclip className="h-3.5 w-3.5 text-muted-foreground" aria-label="Attachment" />
          ) : null}
        </span>
      ),
      sort: (r) => r.date,
      csv: (r) => r.date,
    },
    {
      key: "daytype",
      header: "Day type",
      icon: null,
      cell: (r) => <span className="whitespace-nowrap">{r.dayType}</span>,
      sort: (r) => r.dayType,
      csv: (r) => r.dayType,
    },
    {
      key: "duration",
      header: "Duration",
      icon: null,
      cell: (r) => (
        <span className="whitespace-nowrap tabular" title={`${r.startTime}–${r.endTime}`}>
          {fmtDuration(r.minutes)}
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
  ];

  return (
    <div className="space-y-4">
      <div>
        <DataTable
          layout="detached"
          key={status}
          toolbarStart={statusTabs}
          rows={data ? all.filter((r) => r.status === status) : undefined}
          loading={loading}
          columns={columns}
          rowKey={(r) => r.id}
          searchText={(r) => {
            const e = employeeById(r.employeeId);
            return `${e?.fullName} ${e?.employeeId} ${r.reason}`;
          }}
          searchPlaceholder="Search name or ID"
          filters={[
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
          onRowClick={(r) => setOpenId(r.id)}
          selectable
          bulkActions={(sel, clear) => {
            const pend = sel.filter((r) => r.status === "pending");
            // One row: open it, as the row click does.
            const open1 =
              sel.length === 1 ? (
                <Button size="sm" variant="outline" onClick={() => setOpenId(sel[0]!.id)}>
                  <Eye /> {sel[0]!.status === "pending" ? "Review" : "View details"}
                </Button>
              ) : null;
            if (!pend.length)
              return (
                <>
                  {open1}
                  <span className="text-muted-foreground">
                    Only requests awaiting approval can be approved or rejected.
                  </span>
                </>
              );
            return (
              <>
                {open1}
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
          initialSort={{ key: "submitted", dir: "desc" }}
          emptyTitle="No overtime requests"
          emptyDescription="Requests from the app and the ones you record show up here."
        />
      </div>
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

const BREAKS = [0, 15, 30, 45, 60, 75, 90, 105, 120];

/** Errors from the app's request API come as keys; the dashboard shows them in English. */
const errorText = (err: unknown) => requestError(err, (k, v) => translate("en", k, v), "en");

/**
 * "Request overtime" in the dashboard: for the person signed in only (others
 * request in their employee app). The same fields and rules as the app: the
 * day, before or after the shift, start and end, break, reason, attachment.
 */
export function RequestOvertimeDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  defaultEmployeeId?: string;
}) {
  const session = useSession();
  const me = session.employee;
  const [date, setDate] = useState(day(0));
  const [when, setWhen] = useState<"after" | "before">("after");
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [brk, setBrk] = useState(0);
  const [reason, setReason] = useState("");
  const [attachment, setAttachment] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const m = useMutation(submitOvertime);
  useEffect(() => {
    if (open) {
      setDate(day(0));
      setWhen("after");
      setBrk(0);
      setReason("");
      setAttachment(null);
      setError(null);
    }
  }, [open]);

  const shift = useMemo(() => (date ? shiftOn(me, date) : null), [me, date]);
  const workday = shift?.kind === "work";

  // Default times follow the shift, like the app: after the shift starts at its
  // end, before it ends at its start; two hours, or what's left of the day's limit.
  useEffect(() => {
    if (!open || !shift) return;
    if (shift.kind !== "work") {
      setStart("08:00");
      setEnd("12:00");
      return;
    }
    const probe = previewOvertime(me.id, date, "00:00", "00:30", 0);
    const already = probe?.limits.applies ? probe.limits.dayTotal - probe.minutes : 0;
    const room = OT_LIMITS.dailyMinutes - already;
    const dur = room >= 30 ? Math.min(120, room) : 120;
    if (when === "after") {
      setStart(shift.end);
      setEnd(fromMin((toMin(shift.end) + dur) % 1440));
    } else {
      setStart(fromMin((toMin(shift.start) - dur + 1440) % 1440));
      setEnd(shift.start);
    }
  }, [open, shift, when, me.id, date]);

  const p = start && end ? previewOvertime(me.id, date, start, end, brk) : null;
  const limitProblem =
    p && p.limits.applies && !p.limits.dailyOk
      ? `Over the daily limit: ${fmtDuration(p.limits.dayTotal)} of ${fmtDuration(OT_LIMITS.dailyMinutes)}.`
      : p && p.limits.applies && !p.limits.weeklyOk
        ? `Over the weekly limit: ${fmtDuration(p.limits.weekTotal)} of ${fmtDuration(OT_LIMITS.weeklyMinutes)}.`
        : null;
  const eligible = canRequestOvertime(me.id);

  const submit = async () => {
    setError(null);
    try {
      await m.run({
        employeeId: me.id,
        date,
        startTime: start,
        endTime: end,
        breakMinutes: brk,
        reason,
        attachmentName: attachment,
      });
      toast.success("Overtime requested. It's waiting for approval.");
      onOpenChange(false);
    } catch (err) {
      setError(errorText(err));
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>Request overtime</DialogTitle>
          <DialogDescription>
            For yourself; it goes to your approver. Other employees request overtime in their
            employee app.
          </DialogDescription>
        </DialogHeader>
        {!eligible ? (
          <p className="rounded-lg bg-muted/60 px-4 py-3 text-sm text-muted-foreground">
            Your role isn't eligible for paid overtime, so there's nothing to request.
          </p>
        ) : (
          <div className="grid gap-6 md:grid-cols-[minmax(0,1fr)_minmax(0,0.9fr)]">
            <div className="space-y-4">
              <div className="space-y-1.5">
                <Label>Employee</Label>
                <SelfRequester />
              </div>
              <div className="space-y-1.5">
                <Label>Date</Label>
                <DateField
                  value={date}
                  onChange={setDate}
                  min={day(-30)}
                  max={day(OVERTIME_AHEAD_DAYS)}
                />
                {shift ? (
                  <p className="flex flex-wrap items-center gap-1.5 text-[13px] text-muted-foreground">
                    {workday ? (
                      <>
                        Your shift: <ShiftChip code={shift.code} small /> {shift.start}–{shift.end}
                      </>
                    ) : shift.kind === "holiday" ? (
                      "Public holiday, overtime is paid at the holiday rate"
                    ) : (
                      "Day off, overtime is paid at the rest day rate"
                    )}
                    {date > day(0) ? `. Up to ${OVERTIME_AHEAD_DAYS} days ahead.` : ""}
                  </p>
                ) : null}
              </div>
              <div className="space-y-2">
                <Label>Hours</Label>
                {workday ? (
                  <Segmented
                    value={when}
                    onChange={setWhen}
                    options={[
                      { value: "after", label: "After the shift" },
                      { value: "before", label: "Before the shift" },
                    ]}
                  />
                ) : null}
                <div className="grid grid-cols-3 gap-3">
                  <div className="space-y-1">
                    <Label htmlFor="ot-start" className="text-xs text-muted-foreground">
                      Start
                    </Label>
                    <Input
                      id="ot-start"
                      type="time"
                      value={start}
                      onChange={(ev) => setStart(ev.target.value)}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="ot-end" className="text-xs text-muted-foreground">
                      End
                    </Label>
                    <Input
                      id="ot-end"
                      type="time"
                      value={end}
                      onChange={(ev) => setEnd(ev.target.value)}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="ot-brk" className="text-xs text-muted-foreground">
                      Break (optional)
                    </Label>
                    <Select value={String(brk)} onValueChange={(v) => setBrk(Number(v))}>
                      <SelectTrigger id="ot-brk" className="h-9">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {BREAKS.map((b) => (
                          <SelectItem key={b} value={String(b)}>
                            {b ? `${b} minutes` : "None"}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                {limitProblem ? <p className="text-xs text-danger">{limitProblem}</p> : null}
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="ot-reason">
                  Reason <span className="text-danger">*</span>
                </Label>
                <Textarea
                  id="ot-reason"
                  rows={2}
                  value={reason}
                  onChange={(ev) => setReason(ev.target.value)}
                  placeholder="For example: export order closes on Friday"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="ot-file">
                  Attachment <span className="font-normal text-muted-foreground">(optional)</span>
                </Label>
                <Input
                  id="ot-file"
                  type="file"
                  accept=".jpg,.jpeg,.png,.pdf"
                  onChange={(ev) => setAttachment(ev.target.files?.[0]?.name ?? null)}
                  className="h-9 cursor-pointer"
                />
              </div>
            </div>

            <div className="space-y-3">
              {p && p.minutes > 0 ? (
                <>
                  <div className="flex items-baseline justify-between rounded-lg bg-muted/50 px-4 py-3">
                    <span className="text-sm text-muted-foreground">Overtime</span>
                    <span className="font-semibold">
                      {fmtDuration(p.minutes)}
                      <span className="ml-1.5 text-[13px] font-normal text-muted-foreground tabular">
                        {start}–{end}
                      </span>
                    </span>
                  </div>
                  <CalcBreakdown calc={p.calc} />
                </>
              ) : (
                <div className="flex h-full min-h-40 items-center justify-center rounded-lg bg-muted/50 p-6 text-center text-sm text-muted-foreground">
                  Set the start and end to see the pay.
                </div>
              )}
            </div>
          </div>
        )}
        {error ? <p className="text-sm text-danger">{error}</p> : null}
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          {eligible ? (
            <Button onClick={submit} disabled={m.pending}>
              {m.pending ? <Loader2 className="animate-spin" /> : <Check />}
              Submit request
            </Button>
          ) : null}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

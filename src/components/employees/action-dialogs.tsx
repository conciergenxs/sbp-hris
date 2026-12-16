import { useEffect, useState } from "react";
import { AlertTriangle, Loader2 } from "lucide-react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Field,
  SelectField,
  EmployeePicker,
  MoneyInput,
  errorMessage,
} from "@/components/employees/fields";
import { employeeById, activeSchedules, type ScheduleId } from "@/mocks/data/employees";
import {
  branches,
  entityById,
  EMPLOYMENT_STATUSES,
  jobPositions,
  type EmploymentStatus,
} from "@/mocks/data/company";
import {
  assignManager,
  assignSchedule,
  makePermanent,
  rehireEmployee,
  renewContract,
} from "@/lib/api/employees";
import { useMutation } from "@/lib/use-api";
import { useSession } from "@/lib/session";
import { day, parseYmd, ymd } from "@/mocks/dates";
import { fmtDate } from "@/lib/format";
import { EmployeeCell } from "@/components/app/person";
import { positionName } from "@/mocks/employees/labels";
import { cn } from "@/lib/utils";

function plusMonths(d: string, m: number) {
  const x = parseYmd(d);
  x.setMonth(x.getMonth() + m);
  return ymd(x);
}

// ── Issue reprimand (SP) ──────────────────────────────────────────────────
// Lives in reprimand-dialog.tsx (create and edit, Talenta's form).
export { ReprimandDialog } from "@/components/employees/reprimand-dialog";

// ── Renew contract / make permanent ───────────────────────────────────────

export function ContractActionDialog({
  open,
  onOpenChange,
  employeeId,
  action,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  employeeId: string | null;
  action: "renew" | "permanent";
}) {
  const session = useSession();
  const e = employeeById(employeeId);
  const end = e?.contractEnd ?? e?.probationEnd ?? day(0);
  const dayAfter = ymd(new Date(parseYmd(end).getTime() + 86_400_000));
  const [months, setMonths] = useState("12");
  const [effective, setEffective] = useState(dayAfter);
  const renew = useMutation(renewContract);
  const perm = useMutation(makePermanent);
  useEffect(() => {
    if (open) {
      setMonths("12");
      setEffective(dayAfter);
    }
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!e) return null;
  const pending = renew.pending || perm.pending;
  const probation = e.status === "Probation";
  const daysLeft = Math.round((parseYmd(end).getTime() - parseYmd(day(0)).getTime()) / 86_400_000);
  // PKWT may run at most 5 years in total (PP 35/2021).
  const pkwtMonths =
    e.status === "Contract"
      ? Math.max(
          0,
          Math.round(
            (parseYmd(end).getTime() - parseYmd(e.joinDate).getTime()) / (30.44 * 86_400_000),
          ),
        )
      : 0;
  const pkwtAfter = pkwtMonths + Number(months);
  const newEnd = plusMonths(end, Number(months));
  const years = (m: number) => `${Math.floor(m / 12)}y ${m % 12}m`;

  const submit = async () => {
    try {
      if (action === "renew") {
        await renew.run(e.id, Number(months), session.employee.id);
        toast.success(`Contract renewed until ${fmtDate(newEnd)}`);
      } else {
        await perm.run(e.id, effective, session.employee.id);
        toast.success(`${e.fullName} confirmed as permanent`);
      }
      onOpenChange(false);
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  const title =
    action === "renew" ? (probation ? "Continue on contract" : "Renew contract") : "Make permanent";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="gap-0 p-0 sm:max-w-xl"
        onOpenAutoFocus={(ev) => ev.preventDefault()}
      >
        <DialogHeader className="px-6 pb-4 pt-6 text-left">
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>
            {action === "renew"
              ? "A new PKWT term starts the day after the current one ends."
              : "Moves the employee to PKWTT and removes the end date."}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-5 px-6 pb-6">
          {/* Who, and where they stand today. */}
          <div className="rounded-xl border">
            <div className="px-4 py-3.5">
              <EmployeeCell
                employee={e}
                sub={`${positionName(e.positionId)}, ${e.employeeId}`}
                size={36}
                link={false}
              />
            </div>
            <dl className="grid grid-cols-3 border-t text-sm">
              <div className="px-4 py-3">
                <dt className="text-[12px] text-muted-foreground">Now</dt>
                <dd className="mt-0.5 font-medium">{e.status}</dd>
              </div>
              <div className="border-l px-4 py-3">
                <dt className="text-[12px] text-muted-foreground">Ends</dt>
                <dd className="mt-0.5 font-medium tabular">{fmtDate(end)}</dd>
                <dd
                  className={cn(
                    "text-[12px]",
                    daysLeft <= 7 ? "text-danger" : "text-muted-foreground",
                  )}
                >
                  {daysLeft <= 0
                    ? "Ends today"
                    : `${daysLeft} day${daysLeft === 1 ? "" : "s"} left`}
                </dd>
              </div>
              <div className="border-l px-4 py-3">
                <dt className="text-[12px] text-muted-foreground">On PKWT</dt>
                <dd className="mt-0.5 font-medium tabular">
                  {e.status === "Contract" ? years(pkwtMonths) : "-"}
                </dd>
              </div>
            </dl>
          </div>

          {action === "renew" ? (
            <div>
              <p className="mb-2 text-sm font-medium">New term</p>
              <div className="grid grid-cols-4 gap-2" role="radiogroup" aria-label="New term">
                {["3", "6", "12", "24"].map((m) => {
                  const on = months === m;
                  return (
                    <button
                      key={m}
                      type="button"
                      role="radio"
                      aria-checked={on}
                      onClick={() => setMonths(m)}
                      className={cn(
                        "cursor-pointer rounded-lg border px-3 py-2.5 text-left transition-colors",
                        on
                          ? "border-primary bg-magenta-soft/50 ring-1 ring-primary/40"
                          : "hover:border-foreground/25",
                      )}
                    >
                      <span className="block text-sm font-semibold">{m} months</span>
                      <span className="block whitespace-nowrap text-[12px] text-muted-foreground tabular">
                        to {fmtDate(plusMonths(end, Number(m)))}
                      </span>
                    </button>
                  );
                })}
              </div>
              <div className="mt-4 flex items-center justify-between rounded-lg bg-muted/60 px-4 py-3 text-sm">
                <span className="text-muted-foreground">New contract</span>
                <span className="font-medium tabular">
                  {fmtDate(dayAfter)} to {fmtDate(newEnd)}
                </span>
              </div>
              {e.status === "Contract" && pkwtAfter > 60 ? (
                <p className="mt-3 flex gap-2 rounded-lg bg-warning-soft px-4 py-3 text-[13px] leading-snug text-warning">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>
                    PKWT would reach {years(pkwtAfter)}, past the 5-year limit. Make them permanent
                    instead, or pick a shorter term.
                  </span>
                </p>
              ) : null}
            </div>
          ) : (
            <div className="space-y-4">
              <Field label="Permanent from">
                <Input
                  type="date"
                  value={effective}
                  onChange={(ev) => setEffective(ev.target.value)}
                />
              </Field>
              <div className="flex items-center justify-between rounded-lg bg-muted/60 px-4 py-3 text-sm">
                <span className="text-muted-foreground">After this</span>
                <span className="font-medium">
                  Permanent (PKWTT) from {fmtDate(effective)}, no end date
                </span>
              </div>
            </div>
          )}
        </div>

        <DialogFooter className="border-t px-6 py-4">
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={pending}>
            {pending ? <Loader2 className="animate-spin" /> : null}
            {action === "renew"
              ? probation
                ? "Continue on contract"
                : "Renew contract"
              : "Make permanent"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ── Rehire ────────────────────────────────────────────────────────────────

export function RehireDialog({
  open,
  onOpenChange,
  employeeId,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  employeeId: string | null;
}) {
  const session = useSession();
  const e = employeeById(employeeId);
  const [joinDate, setJoinDate] = useState(day(7));
  const [status, setStatus] = useState<EmploymentStatus>("Contract");
  const [branchId, setBranchId] = useState("");
  const [positionId, setPositionId] = useState("");
  const [salary, setSalary] = useState<number | "">("");
  const [endDate, setEndDate] = useState(plusMonths(day(7), 12));
  const { run, pending } = useMutation(rehireEmployee);
  useEffect(() => {
    if (open && e) {
      setJoinDate(day(7));
      setStatus("Contract");
      setBranchId(e.branchId);
      setPositionId(e.positionId);
      setSalary(e.basicSalary);
      setEndDate(plusMonths(day(7), 12));
    }
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!e) return null;
  const allowed = session.allowedEntities.map((x) => x.id);
  const submit = async () => {
    try {
      await run(e.id, {
        joinDate,
        status,
        branchId,
        positionId,
        basicSalary: salary === "" ? 0 : salary,
        endDate: status === "Permanent" ? null : endDate,
      });
      toast.success(`${e.fullName} rehired`);
      onOpenChange(false);
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Rehire {e.fullName}</DialogTitle>
          <DialogDescription>
            Left on {fmtDate(e.resignDate)}. Their profile, documents and history are kept.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Rehire date" required>
            <Input type="date" value={joinDate} onChange={(ev) => setJoinDate(ev.target.value)} />
          </Field>
          <Field label="Employment status" required>
            <SelectField
              value={status}
              onChange={(v) => setStatus(v as EmploymentStatus)}
              options={EMPLOYMENT_STATUSES.map((s) => ({ value: s, label: s }))}
            />
          </Field>
          <Field label="Site" required>
            <SelectField
              value={branchId}
              onChange={setBranchId}
              options={branches
                .filter((b) => allowed.includes(b.entityId))
                .map((b) => ({
                  value: b.id,
                  label: `${b.name} (${entityById(b.entityId)?.code})`,
                }))}
            />
          </Field>
          <Field label="Job position" required>
            <SelectField
              value={positionId}
              onChange={setPositionId}
              options={jobPositions.map((p) => ({ value: p.id, label: p.name }))}
            />
          </Field>
          <Field label="Basic salary" required>
            <MoneyInput value={salary} onChange={setSalary} />
          </Field>
          {status !== "Permanent" ? (
            <Field label="End date" required>
              <Input type="date" value={endDate} onChange={(ev) => setEndDate(ev.target.value)} />
            </Field>
          ) : null}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={pending}>
            {pending ? <Loader2 className="animate-spin" /> : null}
            Rehire employee
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ── Bulk: assign schedule / manager ───────────────────────────────────────

export function AssignScheduleDialog({
  open,
  onOpenChange,
  employeeIds,
  onDone,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  employeeIds: string[];
  onDone?: () => void;
}) {
  const [scheduleId, setScheduleId] = useState<string>("");
  const { run, pending } = useMutation(assignSchedule);
  useEffect(() => {
    if (open) setScheduleId("");
  }, [open]);
  const submit = async () => {
    if (!scheduleId) return toast.error("Choose a schedule.");
    try {
      const n = await run(employeeIds, scheduleId as ScheduleId);
      toast.success(`Schedule assigned to ${n} employee${n === 1 ? "" : "s"}`);
      onOpenChange(false);
      onDone?.();
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Assign schedule</DialogTitle>
          <DialogDescription>
            Applies to {employeeIds.length} selected employee{employeeIds.length === 1 ? "" : "s"}{" "}
            from the next working day.
          </DialogDescription>
        </DialogHeader>
        <Field label="Work schedule" required>
          <SelectField
            value={scheduleId}
            onChange={setScheduleId}
            options={activeSchedules().map((s) => ({ value: s.id, label: s.name }))}
            placeholder="Select schedule"
          />
        </Field>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={pending}>
            {pending ? <Loader2 className="animate-spin" /> : null}
            Assign schedule
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function AssignManagerDialog({
  open,
  onOpenChange,
  employeeIds,
  onDone,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  employeeIds: string[];
  onDone?: () => void;
}) {
  const [managerId, setManagerId] = useState<string | null>(null);
  const { run, pending } = useMutation(assignManager);
  useEffect(() => {
    if (open) setManagerId(null);
  }, [open]);
  const submit = async () => {
    if (!managerId) return toast.error("Choose a manager.");
    try {
      const n = await run(employeeIds, managerId);
      toast.success(`Manager set for ${n} employee${n === 1 ? "" : "s"}`);
      onOpenChange(false);
      onDone?.();
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Set manager</DialogTitle>
          <DialogDescription>
            Updates the reporting line and approval line for {employeeIds.length} employee
            {employeeIds.length === 1 ? "" : "s"}.
          </DialogDescription>
        </DialogHeader>
        <Field label="Manager" required>
          <EmployeePicker
            value={managerId}
            onChange={setManagerId}
            filter={(e) => !employeeIds.includes(e.id)}
          />
        </Field>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={pending}>
            {pending ? <Loader2 className="animate-spin" /> : null}
            Set manager
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

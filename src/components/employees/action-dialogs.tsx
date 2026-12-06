import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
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
import { Textarea } from "@/components/ui/textarea";
import {
  Field,
  SelectField,
  EmployeePicker,
  MoneyInput,
  errorMessage,
} from "@/components/employees/fields";
import { employeeById, SCHEDULES, type ScheduleId } from "@/mocks/data/employees";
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
  createReprimand,
  makePermanent,
  rehireEmployee,
  renewContract,
  REPRIMAND_TYPES,
  suggestedReprimandType,
  type ReprimandType,
} from "@/lib/api/employees";
import { useMutation } from "@/lib/use-api";
import { useSession } from "@/lib/session";
import { day, parseYmd, ymd } from "@/mocks/dates";
import { fmtDate } from "@/lib/format";
import { Segmented } from "@/components/app/page";

function plusMonths(d: string, m: number) {
  const x = parseYmd(d);
  x.setMonth(x.getMonth() + m);
  return ymd(x);
}

// ── Issue reprimand (SP) ──────────────────────────────────────────────────

export function ReprimandDialog({
  open,
  onOpenChange,
  employeeId: presetId,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  employeeId?: string;
}) {
  const session = useSession();
  const [employeeId, setEmployeeId] = useState<string | null>(presetId ?? null);
  const [type, setType] = useState<ReprimandType>("SP1");
  const [effectiveDate, setEffectiveDate] = useState(day(0));
  const [endDate, setEndDate] = useState(plusMonths(day(0), 6));
  const [reason, setReason] = useState("");
  const [notes, setNotes] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const { run, pending } = useMutation(createReprimand);

  useEffect(() => {
    if (!open) return;
    setEmployeeId(presetId ?? null);
    setEffectiveDate(day(0));
    setReason("");
    setNotes("");
    setErrors({});
  }, [open, presetId]);

  useEffect(() => {
    if (!open) return;
    const t = employeeId ? suggestedReprimandType(employeeId) : "SP1";
    setType(t);
  }, [employeeId, open]);

  useEffect(() => {
    const months = REPRIMAND_TYPES.find((t) => t.type === type)?.months ?? 6;
    setEndDate(plusMonths(effectiveDate || day(0), months));
  }, [type, effectiveDate]);

  const submit = async () => {
    const errs: Record<string, string> = {};
    if (!employeeId) errs.employee = "Choose an employee.";
    if (!reason.trim()) errs.reason = "Describe the violation.";
    if (endDate <= effectiveDate) errs.end = "End date must be after the effective date.";
    setErrors(errs);
    if (Object.keys(errs).length || !employeeId) return;
    try {
      await run({
        employeeId,
        type,
        reason,
        notes,
        effectiveDate,
        endDate,
        issuedById: session.employee.id,
      });
      toast.success(type === "Verbal warning" ? "Verbal warning recorded" : `${type} issued`);
      onOpenChange(false);
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  const suggested = employeeId ? suggestedReprimandType(employeeId) : null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Issue reprimand</DialogTitle>
          <DialogDescription>
            Record a verbal warning or a warning letter (SP). The letter is generated as a PDF.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label="Employee"
            required
            error={errors.employee}
            className="sm:col-span-2"
            hint={
              suggested && suggested !== "Verbal warning"
                ? `Has an active reprimand. Next level: ${suggested}.`
                : undefined
            }
          >
            <EmployeePicker
              value={employeeId}
              onChange={setEmployeeId}
              disabled={!!presetId}
              invalid={!!errors.employee}
            />
          </Field>
          <Field label="Type" required className="sm:col-span-2">
            <SelectField
              value={type}
              onChange={(v) => setType(v as ReprimandType)}
              options={REPRIMAND_TYPES.map((t) => ({
                value: t.type,
                label: `${t.type}: ${t.description.toLowerCase()} (${t.months} months)`,
              }))}
            />
          </Field>
          <Field label="Effective date" required>
            <Input
              type="date"
              value={effectiveDate}
              onChange={(e) => setEffectiveDate(e.target.value)}
            />
          </Field>
          <Field label="Valid until" required error={errors.end}>
            <Input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
          </Field>
          <Field label="Violation" required error={errors.reason} className="sm:col-span-2">
            <Textarea
              rows={2}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="For example: absent without notice for 2 consecutive days"
            />
          </Field>
          <Field label="Notes" className="sm:col-span-2">
            <Textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Coaching agreed, follow-up date"
            />
          </Field>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={pending}>
            {pending ? <Loader2 className="animate-spin" /> : null}
            Issue {type === "Verbal warning" ? "warning" : type}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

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
  const [months, setMonths] = useState("12");
  const [effective, setEffective] = useState(end);
  const renew = useMutation(renewContract);
  const perm = useMutation(makePermanent);
  useEffect(() => {
    if (open) {
      setMonths(e?.status === "Probation" ? "12" : "12");
      setEffective(ymd(new Date(parseYmd(end).getTime() + 86_400_000)));
    }
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!e) return null;
  const pending = renew.pending || perm.pending;
  const submit = async () => {
    try {
      if (action === "renew") {
        await renew.run(e.id, Number(months), session.employee.id);
        toast.success(`Contract renewed until ${fmtDate(plusMonths(end, Number(months)))}`);
      } else {
        await perm.run(e.id, effective, session.employee.id);
        toast.success(`${e.fullName} confirmed as permanent`);
      }
      onOpenChange(false);
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            {action === "renew"
              ? e.status === "Probation"
                ? "Continue on contract"
                : "Renew contract"
              : "Make permanent"}
          </DialogTitle>
          <DialogDescription>
            {e.fullName}, {e.status.toLowerCase()} ending {fmtDate(end)}.{" "}
            {action === "renew"
              ? "A new PKWT term starts the day after the current end date."
              : "The employee moves to PKWTT and the end date is removed."}
          </DialogDescription>
        </DialogHeader>
        {action === "renew" ? (
          <Field
            label="New term"
            hint={`New end date: ${fmtDate(plusMonths(end, Number(months)))}`}
          >
            <Segmented
              value={months}
              onChange={setMonths}
              options={[
                { value: "3", label: "3 months" },
                { value: "6", label: "6 months" },
                { value: "12", label: "12 months" },
                { value: "24", label: "24 months" },
              ]}
            />
          </Field>
        ) : (
          <Field label="Effective date">
            <Input type="date" value={effective} onChange={(ev) => setEffective(ev.target.value)} />
          </Field>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={pending}>
            {pending ? <Loader2 className="animate-spin" /> : null}
            {action === "renew" ? "Renew contract" : "Make permanent"}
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
        <div className="grid gap-4 sm:grid-cols-2">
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
            options={SCHEDULES.map((s) => ({ value: s.id, label: s.name }))}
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

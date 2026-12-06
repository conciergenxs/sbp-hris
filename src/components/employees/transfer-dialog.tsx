import { useEffect, useMemo, useState } from "react";
import { ArrowRight, Loader2 } from "lucide-react";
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
import { Switch } from "@/components/ui/switch";
import {
  Field,
  SelectField,
  EmployeePicker,
  MoneyInput,
  errorMessage,
} from "@/components/employees/fields";
import {
  branches,
  departments,
  EMPLOYMENT_STATUSES,
  entityById,
  jobLevels,
  jobPositions,
  positionById,
  type EmploymentStatus,
} from "@/mocks/data/company";
import { employeeById } from "@/mocks/data/employees";
import {
  approvalChain,
  createTransfer,
  TRANSFER_TYPES,
  type Placement,
  type TransferType,
} from "@/lib/api/employees";
import { placementDiff, personName } from "@/mocks/employees/labels";
import { placementOf } from "@/mocks/employees/store";
import { useMutation } from "@/lib/use-api";
import { useSession } from "@/lib/session";
import { day, parseYmd, ymd } from "@/mocks/dates";

function plusMonths(d: string, m: number) {
  const x = parseYmd(d);
  x.setMonth(x.getMonth() + m);
  return ymd(x);
}

export function TransferDialog({
  open,
  onOpenChange,
  employeeId: presetId,
  defaultType = "Promotion",
  onDone,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  employeeId?: string;
  defaultType?: TransferType;
  onDone?: () => void;
}) {
  const session = useSession();
  const [employeeId, setEmployeeId] = useState<string | null>(presetId ?? null);
  const [type, setType] = useState<TransferType>(defaultType);
  const [effectiveDate, setEffectiveDate] = useState(day(7));
  const [to, setTo] = useState<Placement | null>(null);
  const [reason, setReason] = useState("");
  const [requireApproval, setRequireApproval] = useState(true);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const { run, pending } = useMutation(createTransfer);

  useEffect(() => {
    if (!open) return;
    setEmployeeId(presetId ?? null);
    setType(defaultType);
    setEffectiveDate(day(7));
    setReason("");
    setRequireApproval(true);
    setErrors({});
  }, [open, presetId, defaultType]);

  const employee = employeeById(employeeId);
  useEffect(() => {
    setTo(employee ? placementOf(employee) : null);
  }, [employeeId]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!to || !employee) return;
    if (type === "Status change" && to.status === employee.status) {
      setTo({
        ...to,
        status: employee.status === "Permanent" ? "Contract" : "Permanent",
        contractEnd: employee.status === "Permanent" ? plusMonths(effectiveDate, 12) : null,
      });
    }
  }, [type]); // eslint-disable-line react-hooks/exhaustive-deps

  const allowedEntities = session.allowedEntities.map((e) => e.id);
  const siteOptions = branches
    .filter((b) => type === "Entity transfer" || allowedEntities.includes(b.entityId))
    .map((b) => ({ value: b.id, label: `${b.name} (${entityById(b.entityId)?.code})` }));
  const siteEntity = to ? branches.find((b) => b.id === to.branchId)?.entityId : undefined;
  const deptOptions = departments
    .filter((d) => !siteEntity || d.entityIds.includes(siteEntity))
    .map((d) => ({ value: d.id, label: d.name }));
  const posOptions = jobPositions
    .filter((p) => !to || p.departmentId === to.departmentId)
    .map((p) => ({ value: p.id, label: p.name }));
  const diff = useMemo(
    () => (employee && to ? placementDiff(placementOf(employee), to) : []),
    [employee, to],
  );
  const chain = employeeId ? approvalChain(employeeId) : [];

  const set = (patch: Partial<Placement>) => setTo((t) => (t ? { ...t, ...patch } : t));

  const submit = async () => {
    const errs: Record<string, string> = {};
    if (!employeeId) errs.employee = "Choose an employee.";
    if (!effectiveDate) errs.date = "Choose an effective date.";
    if (to && to.status !== "Permanent" && !to.contractEnd) errs.end = "Set the end date.";
    if (employeeId && diff.length === 0) errs.diff = "Change at least one field.";
    if (type === "Entity transfer" && employee && to && siteEntity === employee.entityId)
      errs.site = "Choose a site in another company.";
    setErrors(errs);
    if (Object.keys(errs).length || !to || !employeeId) return;
    try {
      const t = await run({
        employeeId,
        type,
        effectiveDate,
        to,
        reason,
        requireApproval,
        createdById: session.employee.id,
      });
      toast.success(
        t.status === "pending"
          ? "Transfer submitted for approval"
          : t.applied
            ? "Transfer applied"
            : "Transfer scheduled",
      );
      onOpenChange(false);
      onDone?.();
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>New transfer</DialogTitle>
          <DialogDescription>
            Promote, move, rotate or change the employment status of an employee. Changes apply on
            the effective date.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Employee" required error={errors.employee} className="sm:col-span-2">
              <EmployeePicker
                value={employeeId}
                onChange={setEmployeeId}
                disabled={!!presetId}
                invalid={!!errors.employee}
                filter={(e) => !e.resignDate}
              />
            </Field>
            <Field label="Transfer type" required>
              <SelectField
                value={type}
                onChange={(v) => setType(v as TransferType)}
                options={TRANSFER_TYPES.map((t) => ({ value: t, label: t }))}
              />
            </Field>
            <Field label="Effective date" required error={errors.date} htmlFor="trf-date">
              <Input
                id="trf-date"
                type="date"
                value={effectiveDate}
                onChange={(e) => setEffectiveDate(e.target.value)}
              />
            </Field>
          </div>

          {to && employee ? (
            <>
              <div className="rounded-lg border bg-muted/30 p-4">
                <p className="mb-3 text-sm font-semibold">New placement</p>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Site" error={errors.site}>
                    <SelectField
                      value={to.branchId}
                      onChange={(v) => {
                        const b = branches.find((x) => x.id === v)!;
                        set({ branchId: v, entityId: b.entityId });
                      }}
                      options={siteOptions}
                      invalid={!!errors.site}
                    />
                  </Field>
                  <Field label="Department">
                    <SelectField
                      value={to.departmentId}
                      onChange={(v) => set({ departmentId: v })}
                      options={deptOptions}
                    />
                  </Field>
                  <Field label="Job position">
                    <SelectField
                      value={to.positionId}
                      onChange={(v) => {
                        const p = positionById(v)!;
                        set({ positionId: v, levelId: p.levelId });
                      }}
                      options={posOptions}
                      placeholder="Select position"
                    />
                  </Field>
                  <Field label="Job level">
                    <SelectField
                      value={to.levelId}
                      onChange={(v) => set({ levelId: v })}
                      options={jobLevels.map((l) => ({
                        value: l.id,
                        label: `${l.name} (${l.grade})`,
                      }))}
                    />
                  </Field>
                  <Field label="Employment status">
                    <SelectField
                      value={to.status}
                      onChange={(v) =>
                        set({
                          status: v as EmploymentStatus,
                          contractEnd:
                            v === "Permanent"
                              ? null
                              : (to.contractEnd ??
                                plusMonths(effectiveDate, v === "Probation" ? 3 : 12)),
                        })
                      }
                      options={EMPLOYMENT_STATUSES.map((s) => ({ value: s, label: s }))}
                    />
                  </Field>
                  {to.status !== "Permanent" ? (
                    <Field
                      label={to.status === "Probation" ? "Probation end" : "Contract end"}
                      required
                      error={errors.end}
                    >
                      <Input
                        type="date"
                        value={to.contractEnd ?? ""}
                        onChange={(e) => set({ contractEnd: e.target.value || null })}
                      />
                    </Field>
                  ) : (
                    <div className="hidden sm:block" />
                  )}
                  <Field label="Manager">
                    <EmployeePicker
                      value={to.managerId}
                      onChange={(v) => set({ managerId: v })}
                      filter={(x) => x.id !== employee.id}
                    />
                  </Field>
                  <Field label="Basic salary">
                    <MoneyInput
                      value={to.basicSalary}
                      onChange={(v) => set({ basicSalary: v === "" ? 0 : v })}
                    />
                  </Field>
                </div>
              </div>

              <div className="rounded-lg border p-4">
                <p className="mb-2 text-sm font-semibold">Changes</p>
                {diff.length ? (
                  <ul className="grid gap-1.5 text-sm">
                    {diff.map((d) => (
                      <li key={d.label} className="grid grid-cols-[8.5rem_1fr] items-start gap-2">
                        <span className="text-muted-foreground">{d.label}</span>
                        <span className="flex flex-wrap items-center gap-1.5">
                          <span className="text-muted-foreground line-through decoration-muted-foreground/50">
                            {d.from}
                          </span>
                          <ArrowRight className="h-3.5 w-3.5 text-muted-foreground" />
                          <span className="font-medium">{d.to}</span>
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p
                    className={
                      errors.diff ? "text-sm text-danger" : "text-sm text-muted-foreground"
                    }
                  >
                    {errors.diff ?? "Nothing has changed yet. Update the placement above."}
                  </p>
                )}
              </div>
            </>
          ) : null}

          <Field label="Reason">
            <Textarea
              rows={2}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Why is this transfer happening?"
            />
          </Field>
          <div className="flex items-start justify-between gap-4 rounded-lg border p-3">
            <div>
              <p className="text-sm font-medium">Send for approval</p>
              <p className="text-xs text-muted-foreground">
                {requireApproval
                  ? chain.length
                    ? `Approval line: ${chain.map((id) => personName(id)).join(", then ")}`
                    : "Approval line: Human Capital"
                  : "Recorded as approved. Applies on the effective date."}
              </p>
            </div>
            <Switch
              checked={requireApproval}
              onCheckedChange={setRequireApproval}
              aria-label="Send for approval"
            />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={pending}>
            {pending ? <Loader2 className="animate-spin" /> : null}
            {requireApproval ? "Submit for approval" : "Save transfer"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

import { useEffect, useMemo, useState } from "react";
import { ArrowRight, Building2, Info, Loader2 } from "lucide-react";
import { fmtDate, idr } from "@/lib/format";
import { Checkbox } from "@/components/ui/checkbox";
import { Switch } from "@/components/ui/switch";
import {
  carryOverOptions,
  createCompanyTransfer,
  previewNewEmployeeId,
} from "@/lib/api/employees-company-transfer";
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
import { employeeById, people } from "@/mocks/data/employees";
import {
  transferApproversFor,
  createTransfer,
  TRANSFER_TYPES,
  type Placement,
  type TransferType,
} from "@/lib/api/employees";
import { placementDiff, personName } from "@/mocks/employees/labels";
import { placementOf } from "@/mocks/employees/store";
import { useMutation } from "@/lib/use-api";
import { Segmented } from "@/components/app/page";
import { useSession } from "@/lib/session";
import { day, parseYmd, ymd } from "@/mocks/dates";
import { titleNode } from "@/lib/title-case";

type Reach = "within" | "between";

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
  defaultReach = "within",
  onDone,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  employeeId?: string;
  defaultType?: TransferType;
  /** Which tab opens first: a move inside the current company, or to another company of the group. */
  defaultReach?: Reach;
  onDone?: () => void;
}) {
  const session = useSession();
  const [employeeId, setEmployeeId] = useState<string | null>(presetId ?? null);
  const [reach, setReach] = useState<Reach>(defaultReach);
  const [type, setType] = useState<TransferType>(defaultType);
  const [effectiveDate, setEffectiveDate] = useState(day(7));
  const [to, setTo] = useState<Placement | null>(null);
  const [reason, setReason] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const { run, pending } = useMutation(createTransfer);
  const company = useMutation(createCompanyTransfer);
  // Moves to another company of the group carry extra choices (Talenta's
  // multi company transfer), shown only when the new site is in another PT.
  const [keepJoinDate, setKeepJoinDate] = useState(true);
  const [carryLeave, setCarryLeave] = useState(true);
  const [carryReimb, setCarryReimb] = useState<Set<string>>(new Set());
  const [notifyManager, setNotifyManager] = useState(true);
  const [notifySuperAdmin, setNotifySuperAdmin] = useState(true);

  useEffect(() => {
    if (!open) return;
    setEmployeeId(presetId ?? null);
    setReach(defaultReach);
    setType(defaultReach === "between" ? "Mutation" : defaultType);
    setEffectiveDate(day(7));
    setReason("");
    setErrors({});
    setKeepJoinDate(true);
    setCarryLeave(true);
    setNotifyManager(true);
    setNotifySuperAdmin(true);
  }, [open, presetId, defaultType, defaultReach]);

  const employee = employeeById(employeeId);
  // Switching tabs or employee starts from the current placement again.
  useEffect(() => {
    setTo(employee ? placementOf(employee) : null);
    setErrors({});
  }, [employeeId, reach]); // eslint-disable-line react-hooks/exhaustive-deps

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
  const siteEntity = to ? branches.find((b) => b.id === to.branchId)?.entityId : undefined;
  const crossCompany =
    reach === "between" && !!employee && !!siteEntity && siteEntity !== employee.entityId;
  // Within: sites of the employee's own company. Between: sites of the chosen company.
  const siteCompany = reach === "within" ? employee?.entityId : crossCompany ? siteEntity : null;
  const siteOptions = branches
    .filter((b) => allowedEntities.includes(b.entityId) && b.entityId === siteCompany)
    .map((b) => ({ value: b.id, label: b.name }));
  const companyOptions = session.allowedEntities
    .filter((e) => e.id !== employee?.entityId)
    .map((e) => ({ value: e.id, label: e.legalName }));
  const pickCompany = (entityId: string) => {
    const b = branches.find((x) => x.entityId === entityId);
    if (!b || !to) return;
    const deptOk = departments.some(
      (d) => d.id === to.departmentId && d.entityIds.includes(entityId),
    );
    set({ branchId: b.id, entityId, ...(deptOk ? {} : { departmentId: "", positionId: "" }) });
  };
  const carry = useMemo(
    () => (employee && crossCompany ? carryOverOptions(employee.id) : null),
    [employee, crossCompany],
  );
  useEffect(() => {
    setCarryReimb(new Set(carry?.reimbursement.map((x) => x.policy) ?? []));
  }, [carry]);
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
  const chain = employeeId ? transferApproversFor(employeeId) : [];
  const isSuper = session.role.key === "super-admin";

  const set = (patch: Partial<Placement>) => setTo((t) => (t ? { ...t, ...patch } : t));

  const submit = async () => {
    const errs: Record<string, string> = {};
    if (!employeeId) errs.employee = "Choose an employee.";
    if (!effectiveDate) errs.date = "Choose an effective date.";
    if (reach === "between" && employeeId && !crossCompany)
      errs.company = "Choose the company they move to.";
    if (to && to.status !== "Permanent" && !to.contractEnd) errs.end = "Set the end date.";
    if (employeeId && !errs.company && diff.length === 0) errs.diff = "Change at least one field.";
    if (to && crossCompany && !to.departmentId)
      errs.dept = "Choose a department in the new company.";
    else if (to && !to.departmentId) errs.dept = "Choose a department.";
    if (to && !to.positionId) errs.pos = "Choose a job position.";
    setErrors(errs);
    if (Object.keys(errs).length || !to || !employeeId) return;
    try {
      const base = {
        employeeId,
        type,
        effectiveDate,
        to,
        reason,
        createdById: session.employee.id,
      };
      const t =
        crossCompany && employee && carry
          ? await company.run({
              ...base,
              personal: {
                email: employee.email,
                maritalStatus: employee.maritalStatus,
                religion: employee.religion,
              },
              extras: {
                timeOff:
                  carryLeave && carry.annualLeave > 0
                    ? [
                        {
                          policy: "Annual leave",
                          days: carry.annualLeave,
                          toPolicy: "Annual leave",
                        },
                      ]
                    : [],
                reimbursement: carry.reimbursement
                  .filter((x) => carryReimb.has(x.policy))
                  .map((x) => ({ ...x, toPolicy: x.policy })),
                loanRemaining: carry.loanRemaining,
                notifyManager,
                notifySuperAdmin,
                keepJoinDate,
              },
            })
          : await run({ ...base, requireApproval: true });
      toast.success(
        t.status === "pending"
          ? `Sent to ${personName(t.steps[0]?.approverId)} for approval`
          : t.applied
            ? "Transfer approved and in effect"
            : `Transfer approved. It takes effect on ${fmtDate(t.effectiveDate)}.`,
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
          <DialogTitle>Create transfer</DialogTitle>
          <DialogDescription>
            {reach === "within"
              ? "A promotion, mutation or status change inside the employee's current company."
              : "A move to another company of the group. They get a new employee ID there."}{" "}
            Changes apply on the effective date.
          </DialogDescription>
        </DialogHeader>
        <Segmented
          value={reach}
          onChange={(v) => {
            setReach(v);
            setType(v === "between" ? "Mutation" : defaultType);
          }}
          options={[
            { value: "within", label: "Within a company" },
            { value: "between", label: "Between companies" },
          ]}
        />
        <div className="grid gap-5">
          <div className="grid gap-5 sm:grid-cols-2">
            <Field label="Employee" required error={errors.employee} className="sm:col-span-2">
              <EmployeePicker
                value={employeeId}
                onChange={setEmployeeId}
                disabled={!!presetId}
                invalid={!!errors.employee}
                filter={(e) => !e.resignDate}
              />
            </Field>
            {reach === "between" ? (
              <Field
                label="Move to company"
                required
                error={errors.company}
                className="sm:col-span-2"
              >
                <SelectField
                  value={crossCompany && siteEntity ? siteEntity : ""}
                  onChange={pickCompany}
                  options={companyOptions}
                  placeholder={employee ? "Select company" : "Choose an employee first"}
                  disabled={!employee}
                  invalid={!!errors.company}
                />
                {employee ? (
                  <p className="mt-1.5 text-[13px] text-muted-foreground">
                    Now at {entityById(employee.entityId)?.legalName}
                  </p>
                ) : null}
              </Field>
            ) : null}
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

          {to && employee && (reach === "within" || crossCompany) ? (
            <>
              <div className="border-t pt-4">
                <p className="mb-3 text-[16px] font-semibold">New Placement</p>
                <div className="grid gap-5 sm:grid-cols-2">
                  <Field label="Site" error={errors.site}>
                    <SelectField
                      value={to.branchId}
                      onChange={(v) => {
                        const b = branches.find((x) => x.id === v)!;
                        const deptOk = departments.some(
                          (d) => d.id === to.departmentId && d.entityIds.includes(b.entityId),
                        );
                        set({
                          branchId: v,
                          entityId: b.entityId,
                          ...(deptOk ? {} : { departmentId: "", positionId: "" }),
                        });
                      }}
                      options={siteOptions}
                      invalid={!!errors.site}
                    />
                  </Field>
                  <Field label="Department" error={errors.dept}>
                    <SelectField
                      value={to.departmentId}
                      onChange={(v) => set({ departmentId: v, positionId: "" })}
                      options={deptOptions}
                      invalid={!!errors.dept}
                    />
                  </Field>
                  <Field label="Job position" error={errors.pos}>
                    <SelectField
                      invalid={!!errors.pos}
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

              <div className="rounded-lg bg-muted/40 px-4 py-3">
                <p className="mb-2 text-sm font-semibold">Changes</p>
                {diff.length ? (
                  <ul className="grid gap-1.5 text-sm">
                    {diff.map((d) => (
                      <li key={d.label} className="grid grid-cols-[8.5rem_1fr] items-start gap-2">
                        <span className="text-muted-foreground">{titleNode(d.label)}</span>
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

          {crossCompany && employee && carry && siteEntity ? (
            <section className="rounded-xl border border-plum/20 bg-plum/[0.04] p-4">
              <p className="flex items-center gap-2 text-sm font-semibold">
                <Building2 className="h-4 w-4 text-plum" />
                Moving to {entityById(siteEntity)?.legalName}
              </p>
              <p className="mt-1 text-[13px] text-muted-foreground">
                A move between companies of the group. Run this month's payroll at{" "}
                {entityById(employee.entityId)?.shortName} first so no salary is missed.
              </p>
              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                <div>
                  <p className="text-xs font-medium">New employee ID</p>
                  <p className="mt-1 text-sm">
                    <span className="text-muted-foreground tabular">{employee.employeeId}</span>
                    <ArrowRight className="mx-1.5 inline h-3.5 w-3.5 text-muted-foreground" />
                    <span className="font-semibold tabular">
                      {previewNewEmployeeId(siteEntity)}
                    </span>
                  </p>
                  <p className="mt-0.5 text-[12px] text-muted-foreground">
                    Given when the transfer takes effect.
                  </p>
                </div>
                <label className="flex items-start gap-2.5 text-sm">
                  <Switch
                    checked={keepJoinDate}
                    onCheckedChange={setKeepJoinDate}
                    className="mt-0.5"
                  />
                  <span>
                    Keep the join date
                    <span className="block text-[12px] text-muted-foreground">
                      {keepJoinDate
                        ? `Service counts from ${fmtDate(employee.joinDate)}`
                        : `Service restarts on ${fmtDate(effectiveDate)}`}
                    </span>
                  </span>
                </label>
              </div>
              <p className="mb-2 mt-5 text-xs font-medium">Balances that move with them</p>
              <div className="space-y-2 text-sm">
                {carry.annualLeave > 0 ? (
                  <label className="flex items-center gap-2.5">
                    <Checkbox checked={carryLeave} onCheckedChange={(v) => setCarryLeave(!!v)} />
                    Annual Leave, {carry.annualLeave} days left
                  </label>
                ) : null}
                {carry.reimbursement.map((x) => (
                  <label key={x.policy} className="flex items-center gap-2.5">
                    <Checkbox
                      checked={carryReimb.has(x.policy)}
                      onCheckedChange={(v) =>
                        setCarryReimb((st) => {
                          const n = new Set(st);
                          if (v) n.add(x.policy);
                          else n.delete(x.policy);
                          return n;
                        })
                      }
                    />
                    {x.policy}, {idr(x.remaining)} left
                  </label>
                ))}
                <p className="text-[13px] text-muted-foreground">
                  {carry.loanRemaining
                    ? `Company loan of ${idr(carry.loanRemaining)} continues at the new company.`
                    : "No company loan to move."}
                </p>
              </div>
              <p className="mb-2 mt-5 text-xs font-medium">Notify</p>
              <div className="space-y-2 text-sm">
                <label className="flex items-center gap-2.5">
                  <Checkbox
                    checked={notifyManager}
                    onCheckedChange={(v) => setNotifyManager(!!v)}
                  />
                  Their Manager
                </label>
                <label className="flex items-center gap-2.5">
                  <Checkbox
                    checked={notifySuperAdmin}
                    onCheckedChange={(v) => setNotifySuperAdmin(!!v)}
                  />
                  Super Admin of {entityById(siteEntity)?.shortName}
                </label>
              </div>
            </section>
          ) : null}

          <Field label="Reason">
            <Textarea
              rows={2}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Why is this transfer happening?"
            />
          </Field>
          <div className="flex items-start gap-3 rounded-lg bg-muted/50 px-4 py-3 text-sm">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
            <p>
              {isSuper ? (
                <>You're a Super Admin, so this transfer is approved when you save. </>
              ) : (
                <>
                  Goes to{" "}
                  <span className="font-medium">
                    {personName(chain[0] ?? people.hcManager().id)}
                  </span>{" "}
                  (Super Admin) for approval.{" "}
                </>
              )}
              <span className="text-muted-foreground">
                {effectiveDate && effectiveDate <= day(0)
                  ? "It takes effect as soon as it's approved."
                  : `It takes effect on ${fmtDate(effectiveDate)}; until then the profile keeps the current placement.`}
              </span>
            </p>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={pending || company.pending}>
            {pending || company.pending ? <Loader2 className="animate-spin" /> : null}
            {isSuper ? "Save transfer" : "Submit for approval"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

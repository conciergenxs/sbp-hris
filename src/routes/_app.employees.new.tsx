import { useMemo, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { ArrowLeft, ArrowRight, Check, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { DetailList, PageHeader, Panel } from "@/components/app/page";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import {
  Field,
  SelectField,
  EmployeePicker,
  MoneyInput,
  errorMessage,
} from "@/components/employees/fields";
import { createEmployee, previewEmployeeId, type NewEmployeeInput } from "@/lib/api/employees";
import { useMutation } from "@/lib/use-api";
import { useSession } from "@/lib/session";
import {
  branchById,
  branches,
  departments,
  EMPLOYMENT_STATUSES,
  entityById,
  jobLevels,
  jobPositions,
  levelById,
  positionById,
  type EmploymentStatus,
} from "@/mocks/data/company";
import { employees, SCHEDULES, type Employee, type ScheduleId } from "@/mocks/data/employees";
import {
  branchName,
  departmentName,
  entityName,
  levelName,
  personName,
  positionName,
  scheduleName,
} from "@/mocks/employees/labels";
import { fmtDate, idr } from "@/lib/format";
import { day, parseYmd, ymd } from "@/mocks/dates";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_app/employees/new")({
  component: Page,
});

const STEPS = ["Personal data", "Employment", "Payroll", "Review and invite"] as const;
const RELIGIONS = ["Islam", "Christian", "Catholic", "Hindu", "Buddhist", "Konghucu"];
const BANKS = ["BCA", "Mandiri", "BRI", "BNI", "CIMB Niaga", "Permata", "BTN"];
const PTKP = ["TK/0", "TK/1", "TK/2", "TK/3", "K/0", "K/1", "K/2", "K/3"];
const EDU = ["SD", "SMP", "SMA", "SMK", "D3", "D4", "S1", "S2", "S3"];

type Form = Omit<NewEmployeeInput, "basicSalary" | "children"> & {
  basicSalary: number | "";
  children: number | "";
};

function plusMonths(d: string, m: number) {
  const x = parseYmd(d);
  x.setMonth(x.getMonth() + m);
  return ymd(x);
}

function blank(branchId: string): Form {
  return {
    firstName: "",
    lastName: "",
    email: "",
    phone: "",
    birthPlace: "",
    birthDate: "",
    gender: "Female",
    maritalStatus: "Single",
    children: 0,
    religion: "Islam",
    bloodType: "O",
    nik: "",
    address: "",
    city: "",
    emergencyContact: { name: "", relation: "Parent", phone: "" },
    education: { level: "SMA", institution: "", major: "" },
    branchId,
    departmentId: "",
    positionId: "",
    levelId: "",
    status: "Probation",
    joinDate: day(7),
    endDate: plusMonths(day(7), 3),
    managerId: null,
    scheduleId: "sch-office",
    basicSalary: "",
    ptkp: "TK/0",
    npwp: "",
    bank: { name: "BCA", accountNumber: "", accountHolder: "" },
    bpjsKesehatan: "",
    bpjsKetenagakerjaan: "",
    inviteEss: true,
    setOnboarding: true,
  };
}

function scheduleFor(branchId: string, rank: number): ScheduleId {
  const kind = branchById(branchId)?.kind;
  if (kind === "office") return "sch-office";
  if (kind === "warehouse") return rank <= 7 ? "sch-office-sat" : "sch-wh-2shift";
  return rank <= 7 ? "sch-factory-day" : "sch-factory-3shift";
}

function Page() {
  const session = useSession();
  const navigate = useNavigate();
  const allowedBranches = branches.filter((b) =>
    session.allowedEntities.some((e) => e.id === b.entityId),
  );
  const [step, setStep] = useState(0);
  const [f, setF] = useState<Form>(() => blank(allowedBranches[0]?.id ?? ""));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const { run, pending } = useMutation(createEmployee);
  const set = (patch: Partial<Form>) => {
    setF((x) => ({ ...x, ...patch }));
    // Clear the messages of the fields being edited.
    const keys = Object.keys(patch).flatMap((k) =>
      k === "bank"
        ? ["account", "holder"]
        : k === "bpjsKetenagakerjaan"
          ? ["tk"]
          : k === "bpjsKesehatan"
            ? ["kes"]
            : [k],
    );
    setErrors((e) =>
      keys.some((k) => k in e)
        ? Object.fromEntries(Object.entries(e).filter(([k]) => !keys.includes(k)))
        : e,
    );
  };

  const entityId = branchById(f.branchId)?.entityId;
  const level = levelById(f.levelId);
  const umk = branchById(f.branchId)?.umk ?? 0;
  const idPreview = useMemo(() => previewEmployeeId(f.branchId), [f.branchId]);
  const suggestedManager = useMemo(() => {
    if (!f.departmentId || !level) return null;
    return (
      employees
        .filter(
          (e) =>
            e.active &&
            e.branchId === f.branchId &&
            e.departmentId === f.departmentId &&
            (levelById(e.levelId)?.rank ?? 9) < level.rank,
        )
        .sort((a, b) => (levelById(b.levelId)?.rank ?? 0) - (levelById(a.levelId)?.rank ?? 0))[0] ??
      null
    );
  }, [f.branchId, f.departmentId, level]);

  const validate = (s: number) => {
    const e: Record<string, string> = {};
    if (s === 0) {
      if (!f.firstName.trim()) e.firstName = "First name is required.";
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email)) e.email = "Enter a valid email address.";
      else if (employees.some((x) => x.email.toLowerCase() === f.email.trim().toLowerCase()))
        e.email = "Another employee already uses this email.";
      if (!/^(\+62|0)8\d{7,12}$/.test(f.phone.replace(/[\s-]/g, "")))
        e.phone = "Enter a valid Indonesian mobile number.";
      if (!f.birthDate) e.birthDate = "Birth date is required.";
      else if (f.birthDate > day(-365 * 18))
        e.birthDate = "Employees must be at least 18 years old.";
      if (!/^\d{16}$/.test(f.nik)) e.nik = "NIK must be 16 digits.";
      else if (employees.some((x) => x.nik === f.nik))
        e.nik = "Another employee already has this NIK.";
      if (!f.address.trim()) e.address = "Address is required.";
    }
    if (s === 1) {
      if (!f.branchId) e.branchId = "Choose a site.";
      if (!f.departmentId) e.departmentId = "Choose a department.";
      if (!f.positionId) e.positionId = "Choose a job position.";
      if (!f.joinDate) e.joinDate = "Join date is required.";
      if (f.status !== "Permanent" && !f.endDate) e.endDate = "Set the end date.";
      if (f.status !== "Permanent" && f.endDate && f.endDate <= f.joinDate)
        e.endDate = "End date must be after the join date.";
    }
    if (s === 2) {
      if (f.basicSalary === "") e.basicSalary = "Basic salary is required.";
      else if (f.basicSalary < umk) e.basicSalary = `Can't be below the site UMK of ${idr(umk)}.`;
      if (!/^\d{8,16}$/.test(f.bank.accountNumber))
        e.account = "Account number must be 8 to 16 digits.";
      if (!f.bank.accountHolder.trim()) e.holder = "Account holder is required.";
      if (f.bpjsKetenagakerjaan && !/^\d{11}$/.test(f.bpjsKetenagakerjaan)) e.tk = "11 digits.";
      if (f.bpjsKesehatan && !/^\d{13}$/.test(f.bpjsKesehatan)) e.kes = "13 digits.";
    }
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const next = () => {
    if (!validate(step)) return;
    if (step === 0) {
      const holder = f.bank.accountHolder || `${f.firstName} ${f.lastName}`.trim().toUpperCase();
      const k =
        f.maritalStatus === "Married" ? `K/${Math.min(3, Number(f.children) || 0)}` : "TK/0";
      set({ bank: { ...f.bank, accountHolder: holder }, ptkp: k as Employee["ptkp"] });
    }
    if (step === 1 && f.basicSalary === "" && level)
      set({ basicSalary: Math.max(umk, level.salaryMin) });
    setStep((s) => Math.min(3, s + 1));
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const save = async (another: boolean) => {
    for (let s = 0; s < 3; s++) {
      if (!validate(s)) {
        setStep(s);
        return;
      }
    }
    try {
      const e = await run({
        ...f,
        basicSalary: f.basicSalary as number,
        children: Number(f.children) || 0,
        endDate: f.status === "Permanent" ? null : f.endDate,
      });
      toast.success(`${e.fullName} added as ${e.employeeId}`);
      if (another) {
        setF(blank(f.branchId));
        setStep(0);
      } else navigate({ to: "/employees/$employeeId", params: { employeeId: e.id } });
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader
        title="Add employee"
        breadcrumb={[{ label: "Employees", to: "/employees" }, { label: "Add employee" }]}
        description="Create the employee record, set up payroll and invite them to ESS."
      />

      <ol className="mb-5 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {STEPS.map((s, i) => (
          <li key={s}>
            <button
              type="button"
              onClick={() => (i < step ? setStep(i) : undefined)}
              disabled={i > step}
              className={cn(
                "flex w-full items-center gap-2.5 rounded-lg border px-3 py-2.5 text-left text-sm transition-colors",
                i === step
                  ? "border-primary/40 bg-magenta-soft/50 font-semibold text-foreground"
                  : i < step
                    ? "cursor-pointer bg-card hover:border-primary/30"
                    : "bg-card text-muted-foreground",
              )}
            >
              <span
                className={cn(
                  "flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold",
                  i < step
                    ? "bg-success text-white"
                    : i === step
                      ? "bg-primary text-primary-foreground"
                      : "bg-muted text-muted-foreground",
                )}
              >
                {i < step ? <Check className="h-3.5 w-3.5" /> : i + 1}
              </span>
              {s}
            </button>
          </li>
        ))}
      </ol>

      {step === 0 ? (
        <div className="grid gap-4">
          <Panel title="Personal data" description="As written on the KTP">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="First name" required error={errors.firstName}>
                <Input
                  value={f.firstName}
                  onChange={(e) => set({ firstName: e.target.value })}
                  autoFocus
                />
              </Field>
              <Field label="Last name">
                <Input value={f.lastName} onChange={(e) => set({ lastName: e.target.value })} />
              </Field>
              <Field
                label="Email"
                required
                error={errors.email}
                hint="Used to sign in to ESS and receive payslips."
              >
                <Input
                  type="email"
                  value={f.email}
                  onChange={(e) => set({ email: e.target.value })}
                />
              </Field>
              <Field label="Mobile phone" required error={errors.phone}>
                <Input
                  value={f.phone}
                  onChange={(e) => set({ phone: e.target.value })}
                  placeholder="0812xxxxxxxx"
                />
              </Field>
              <Field label="Place of birth">
                <Input value={f.birthPlace} onChange={(e) => set({ birthPlace: e.target.value })} />
              </Field>
              <Field
                label="Birth date"
                required
                error={errors.birthDate}
                hint="Also the default payslip password."
              >
                <Input
                  type="date"
                  value={f.birthDate}
                  onChange={(e) => set({ birthDate: e.target.value })}
                />
              </Field>
              <Field label="Gender" required hint="Drives maternity leave eligibility.">
                <SelectField
                  value={f.gender}
                  onChange={(v) => set({ gender: v as Employee["gender"] })}
                  options={["Male", "Female"].map((x) => ({ value: x, label: x }))}
                />
              </Field>
              <Field label="Religion" required hint="Drives THR timing.">
                <SelectField
                  value={f.religion}
                  onChange={(v) => set({ religion: v })}
                  options={RELIGIONS.map((x) => ({ value: x, label: x }))}
                />
              </Field>
              <Field label="Marital status" required>
                <SelectField
                  value={f.maritalStatus}
                  onChange={(v) => set({ maritalStatus: v as Employee["maritalStatus"] })}
                  options={["Single", "Married", "Divorced", "Widowed"].map((x) => ({
                    value: x,
                    label: x,
                  }))}
                />
              </Field>
              <Field label="Number of children">
                <Input
                  type="number"
                  min={0}
                  value={f.children}
                  onChange={(e) =>
                    set({
                      children: e.target.value === "" ? "" : Math.max(0, Number(e.target.value)),
                    })
                  }
                />
              </Field>
              <Field label="Blood type">
                <SelectField
                  value={f.bloodType}
                  onChange={(v) => set({ bloodType: v })}
                  options={["A", "B", "AB", "O"].map((x) => ({ value: x, label: x }))}
                />
              </Field>
            </div>
          </Panel>
          <Panel title="Identity and address">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field
                label="NIK (KTP)"
                required
                error={errors.nik}
                hint="16 digits, unique per company."
              >
                <Input
                  inputMode="numeric"
                  value={f.nik}
                  onChange={(e) => set({ nik: e.target.value.replace(/\D/g, "").slice(0, 16) })}
                />
              </Field>
              <Field label="City">
                <Input
                  value={f.city}
                  onChange={(e) => set({ city: e.target.value })}
                  placeholder={branchById(f.branchId)?.city}
                />
              </Field>
              <Field
                label="Residential address"
                required
                error={errors.address}
                className="sm:col-span-2"
              >
                <Textarea
                  rows={2}
                  value={f.address}
                  onChange={(e) => set({ address: e.target.value })}
                />
              </Field>
            </div>
          </Panel>
          <Panel title="Emergency contact and education">
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="Contact name">
                <Input
                  value={f.emergencyContact.name}
                  onChange={(e) =>
                    set({ emergencyContact: { ...f.emergencyContact, name: e.target.value } })
                  }
                />
              </Field>
              <Field label="Relation">
                <SelectField
                  value={f.emergencyContact.relation}
                  onChange={(v) =>
                    set({ emergencyContact: { ...f.emergencyContact, relation: v } })
                  }
                  options={["Spouse", "Parent", "Sibling", "Child", "Relative"].map((x) => ({
                    value: x,
                    label: x,
                  }))}
                />
              </Field>
              <Field label="Contact phone">
                <Input
                  value={f.emergencyContact.phone}
                  onChange={(e) =>
                    set({ emergencyContact: { ...f.emergencyContact, phone: e.target.value } })
                  }
                />
              </Field>
              <Field label="Last education">
                <SelectField
                  value={f.education.level}
                  onChange={(v) => set({ education: { ...f.education, level: v } })}
                  options={EDU.map((x) => ({ value: x, label: x }))}
                />
              </Field>
              <Field label="Institution">
                <Input
                  value={f.education.institution}
                  onChange={(e) =>
                    set({ education: { ...f.education, institution: e.target.value } })
                  }
                />
              </Field>
              <Field label="Field of study">
                <Input
                  value={f.education.major}
                  onChange={(e) => set({ education: { ...f.education, major: e.target.value } })}
                />
              </Field>
            </div>
          </Panel>
        </div>
      ) : null}

      {step === 1 ? (
        <Panel
          title="Employment data"
          description={
            idPreview ? `Employee ID ${idPreview} will be assigned automatically.` : undefined
          }
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              label="Site"
              required
              error={errors.branchId}
              hint={entityId ? entityById(entityId)?.legalName : undefined}
            >
              <SelectField
                value={f.branchId}
                onChange={(v) =>
                  set({
                    branchId: v,
                    departmentId: "",
                    positionId: "",
                    levelId: "",
                    managerId: null,
                  })
                }
                options={allowedBranches.map((b) => ({
                  value: b.id,
                  label: `${b.name} (${entityById(b.entityId)?.code})`,
                }))}
              />
            </Field>
            <Field label="Department" required error={errors.departmentId}>
              <SelectField
                value={f.departmentId}
                onChange={(v) => set({ departmentId: v, positionId: "", levelId: "" })}
                options={departments
                  .filter((d) => !entityId || d.entityIds.includes(entityId))
                  .map((d) => ({ value: d.id, label: d.name }))}
                placeholder="Select department"
                invalid={!!errors.departmentId}
              />
            </Field>
            <Field label="Job position" required error={errors.positionId}>
              <SelectField
                value={f.positionId}
                onChange={(v) => {
                  const p = positionById(v)!;
                  const rank = levelById(p.levelId)?.rank ?? 9;
                  set({
                    positionId: v,
                    levelId: p.levelId,
                    scheduleId: scheduleFor(f.branchId, rank),
                  });
                }}
                options={jobPositions
                  .filter((p) => p.departmentId === f.departmentId)
                  .map((p) => ({ value: p.id, label: p.name }))}
                placeholder={f.departmentId ? "Select position" : "Choose a department first"}
                disabled={!f.departmentId}
                invalid={!!errors.positionId}
              />
            </Field>
            <Field
              label="Job level and grade"
              required
              hint={
                level ? `Salary band ${idr(level.salaryMin)} to ${idr(level.salaryMax)}` : undefined
              }
            >
              <SelectField
                value={f.levelId}
                onChange={(v) => set({ levelId: v })}
                options={jobLevels.map((l) => ({ value: l.id, label: `${l.name} (${l.grade})` }))}
                placeholder="From the position"
              />
            </Field>
            <Field label="Employment status" required>
              <SelectField
                value={f.status}
                onChange={(v) => {
                  const s = v as EmploymentStatus;
                  set({
                    status: s,
                    endDate:
                      s === "Permanent"
                        ? null
                        : plusMonths(
                            f.joinDate,
                            s === "Probation" ? 3 : s === "Internship" ? 6 : 12,
                          ),
                  });
                }}
                options={EMPLOYMENT_STATUSES.map((s) => ({ value: s, label: s }))}
              />
            </Field>
            <Field label="Join date" required error={errors.joinDate}>
              <Input
                type="date"
                value={f.joinDate}
                onChange={(e) =>
                  set({
                    joinDate: e.target.value,
                    endDate:
                      f.status === "Permanent"
                        ? null
                        : plusMonths(
                            e.target.value,
                            f.status === "Probation" ? 3 : f.status === "Internship" ? 6 : 12,
                          ),
                  })
                }
              />
            </Field>
            {f.status !== "Permanent" ? (
              <Field
                label={
                  f.status === "Probation"
                    ? "Probation end"
                    : f.status === "Internship"
                      ? "Internship end"
                      : "Contract end (PKWT)"
                }
                required
                error={errors.endDate}
              >
                <Input
                  type="date"
                  value={f.endDate ?? ""}
                  onChange={(e) => set({ endDate: e.target.value })}
                />
              </Field>
            ) : null}
            <Field label="Work schedule" required>
              <SelectField
                value={f.scheduleId}
                onChange={(v) => set({ scheduleId: v as ScheduleId })}
                options={SCHEDULES.map((s) => ({ value: s.id, label: s.name }))}
              />
            </Field>
            <Field
              label="Manager"
              className="sm:col-span-2"
              hint={
                suggestedManager && f.managerId !== suggestedManager.id ? (
                  <button
                    type="button"
                    className="cursor-pointer text-primary hover:underline"
                    onClick={() => set({ managerId: suggestedManager.id })}
                  >
                    Use {suggestedManager.fullName}, {positionName(suggestedManager.positionId)}
                  </button>
                ) : (
                  "Approves time off, overtime and claims."
                )
              }
            >
              <EmployeePicker value={f.managerId} onChange={(v) => set({ managerId: v })} />
            </Field>
          </div>
        </Panel>
      ) : null}

      {step === 2 ? (
        <div className="grid gap-4">
          <Panel title="Salary and tax">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field
                label="Basic salary (monthly)"
                required
                error={errors.basicSalary}
                hint={`Site UMK ${idr(umk)}${level ? `, band ${idr(level.salaryMin)} to ${idr(level.salaryMax)}` : ""}`}
              >
                <MoneyInput
                  value={f.basicSalary}
                  onChange={(v) => set({ basicSalary: v })}
                  invalid={!!errors.basicSalary}
                />
              </Field>
              <Field label="PTKP status" required hint="Set from marital status and children.">
                <SelectField
                  value={f.ptkp}
                  onChange={(v) => set({ ptkp: v as Employee["ptkp"] })}
                  options={PTKP.map((x) => ({ value: x, label: x }))}
                />
              </Field>
              <Field label="NPWP" hint="Leave empty if the employee uses their NIK as tax ID.">
                <Input
                  value={f.npwp}
                  onChange={(e) => set({ npwp: e.target.value })}
                  placeholder="00.000.000.0-000.000"
                />
              </Field>
            </div>
          </Panel>
          <Panel title="Bank account">
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="Bank" required>
                <SelectField
                  value={f.bank.name}
                  onChange={(v) => set({ bank: { ...f.bank, name: v } })}
                  options={BANKS.map((x) => ({ value: x, label: x }))}
                />
              </Field>
              <Field label="Account number" required error={errors.account}>
                <Input
                  inputMode="numeric"
                  value={f.bank.accountNumber}
                  onChange={(e) =>
                    set({ bank: { ...f.bank, accountNumber: e.target.value.replace(/\D/g, "") } })
                  }
                />
              </Field>
              <Field label="Account holder" required error={errors.holder}>
                <Input
                  value={f.bank.accountHolder}
                  onChange={(e) => set({ bank: { ...f.bank, accountHolder: e.target.value } })}
                />
              </Field>
            </div>
          </Panel>
          <Panel title="BPJS" description="Leave empty to register during onboarding.">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field
                label="BPJS Ketenagakerjaan number"
                error={errors.tk}
                hint={`NPP ${entityById(entityId ?? "")?.npp ?? "-"}, JKK ${entityById(entityId ?? "")?.jkkRate ?? 0}%`}
              >
                <Input
                  inputMode="numeric"
                  value={f.bpjsKetenagakerjaan}
                  onChange={(e) =>
                    set({ bpjsKetenagakerjaan: e.target.value.replace(/\D/g, "").slice(0, 11) })
                  }
                />
              </Field>
              <Field label="BPJS Kesehatan number" error={errors.kes}>
                <Input
                  inputMode="numeric"
                  value={f.bpjsKesehatan}
                  onChange={(e) =>
                    set({ bpjsKesehatan: e.target.value.replace(/\D/g, "").slice(0, 13) })
                  }
                />
              </Field>
            </div>
          </Panel>
        </div>
      ) : null}

      {step === 3 ? (
        <div className="grid gap-4">
          <ReviewCard title="Personal data" onEdit={() => setStep(0)}>
            <DetailList
              columns={3}
              items={[
                { label: "Name", value: `${f.firstName} ${f.lastName}`.trim() },
                { label: "Email", value: f.email },
                { label: "Mobile phone", value: f.phone },
                {
                  label: "Birth",
                  value: `${f.birthPlace ? `${f.birthPlace}, ` : ""}${fmtDate(f.birthDate)}`,
                },
                { label: "Gender and religion", value: `${f.gender}, ${f.religion}` },
                {
                  label: "Marital status",
                  value: `${f.maritalStatus}, ${Number(f.children) || 0} children`,
                },
                { label: "NIK", value: f.nik },
                { label: "Address", value: `${f.address}${f.city ? `, ${f.city}` : ""}` },
              ]}
            />
          </ReviewCard>
          <ReviewCard title="Employment" onEdit={() => setStep(1)}>
            <DetailList
              columns={3}
              items={[
                { label: "Employee ID", value: idPreview },
                { label: "Company", value: entityName(entityId) },
                { label: "Site", value: branchName(f.branchId) },
                { label: "Department", value: departmentName(f.departmentId) },
                { label: "Position", value: positionName(f.positionId) },
                { label: "Level", value: levelName(f.levelId) },
                {
                  label: "Status",
                  value:
                    f.status +
                    (f.endDate && f.status !== "Permanent" ? `, until ${fmtDate(f.endDate)}` : ""),
                },
                { label: "Join date", value: fmtDate(f.joinDate) },
                { label: "Manager", value: personName(f.managerId) },
                { label: "Schedule", value: scheduleName(f.scheduleId) },
              ]}
            />
          </ReviewCard>
          <ReviewCard title="Payroll" onEdit={() => setStep(2)}>
            <DetailList
              columns={3}
              items={[
                { label: "Basic salary", value: idr(f.basicSalary === "" ? 0 : f.basicSalary) },
                { label: "PTKP", value: f.ptkp },
                { label: "NPWP", value: f.npwp || "Uses NIK" },
                { label: "Bank", value: `${f.bank.name} ${f.bank.accountNumber}` },
                { label: "Account holder", value: f.bank.accountHolder },
                {
                  label: "BPJS",
                  value:
                    f.bpjsKetenagakerjaan || f.bpjsKesehatan
                      ? "Numbers recorded"
                      : "Register during onboarding",
                },
              ]}
            />
          </ReviewCard>
          <Panel title="Invite and onboard">
            <div className="grid gap-3">
              <div className="flex items-start gap-2.5">
                <Checkbox
                  id="inv"
                  checked={f.inviteEss}
                  onCheckedChange={(v) => set({ inviteEss: !!v })}
                  className="mt-0.5"
                />
                <Label htmlFor="inv" className="grid gap-0.5 font-normal">
                  <span className="text-sm font-medium">Send ESS invitation</span>
                  <span className="text-xs text-muted-foreground">
                    An activation email goes to {f.email || "the employee"} so they can clock in,
                    request leave and see payslips.
                  </span>
                </Label>
              </div>
              <div className="flex items-start gap-2.5">
                <Checkbox
                  id="onb"
                  checked={f.setOnboarding}
                  onCheckedChange={(v) => set({ setOnboarding: !!v })}
                  className="mt-0.5"
                />
                <Label htmlFor="onb" className="grid gap-0.5 font-normal">
                  <span className="text-sm font-medium">Set up onboarding</span>
                  <span className="text-xs text-muted-foreground">
                    Creates the checklist: contract signing, documents, BPJS registration, ESS
                    account, assets and orientation.
                  </span>
                </Label>
              </div>
            </div>
          </Panel>
        </div>
      ) : null}

      <div className="mt-5 flex flex-wrap items-center justify-between gap-2">
        {step === 0 ? (
          <Button variant="outline" asChild>
            <Link to="/employees">Cancel</Link>
          </Button>
        ) : (
          <Button variant="outline" onClick={() => setStep((s) => s - 1)}>
            <ArrowLeft /> Back
          </Button>
        )}
        {step < 3 ? (
          <Button onClick={next}>
            Next <ArrowRight />
          </Button>
        ) : (
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => save(true)} disabled={pending}>
              Save and add another
            </Button>
            <Button onClick={() => save(false)} disabled={pending}>
              {pending ? <Loader2 className="animate-spin" /> : <Check />} Save employee
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}

function ReviewCard({
  title,
  onEdit,
  children,
}: {
  title: string;
  onEdit: () => void;
  children: React.ReactNode;
}) {
  return (
    <Panel
      title={title}
      actions={
        <Button size="sm" variant="ghost" onClick={onEdit}>
          Edit
        </Button>
      }
    >
      {children}
    </Panel>
  );
}

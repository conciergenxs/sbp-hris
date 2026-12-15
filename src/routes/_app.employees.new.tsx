import { SHOW_SALARY_BAND, SHOW_UMK } from "@/lib/features";
import { useMemo, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { ArrowLeft, ArrowRight, Check, Loader2, Mail } from "lucide-react";
import { UploadBox, type Uploaded } from "@/components/careers/upload";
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
import { fmtDate, fmtPhone, idr } from "@/lib/format";
import { day, parseYmd, ymd } from "@/mocks/dates";
import { cn } from "@/lib/utils";
import { titleCase } from "@/lib/title-case";

export const Route = createFileRoute("/_app/employees/new")({
  component: Page,
});

const STEPS = ["Personal data", "Employment", "Payroll", "Review and invite"] as const;

type DocKey = "agreement" | "ktp" | "kk" | "npwp" | "diploma";

/** What HR can upload on Add employee, named so onboarding can tick them off. */
function hireDocs(status: EmploymentStatus): {
  key: DocKey;
  label: string;
  name: string;
  category: NonNullable<NewEmployeeInput["documents"]>[number]["category"];
}[] {
  const contract = status === "Permanent" || status === "Probation" ? "PKWTT" : "PKWT";
  return [
    {
      key: "agreement",
      label: `Signed employment agreement (${contract})`,
      name: `Employment agreement (${contract}), signed`,
      category: "Contract",
    },
    { key: "ktp", label: "KTP", name: "KTP", category: "Identity" },
    { key: "kk", label: "Family card (KK)", name: "KK", category: "Identity" },
    { key: "npwp", label: "NPWP (if any)", name: "NPWP", category: "Tax" },
    {
      key: "diploma",
      label: "Latest diploma (ijazah)",
      name: "Latest diploma (ijazah)",
      category: "Education",
    },
  ];
}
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
    personalEmail: "",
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
    secondContact: { name: "", relation: "Sibling", phone: "" },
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

/**
 * Demo: nothing in the form blocks Next or Save. Whatever is blank or not
 * quite right gets a plausible value when the employee is saved, so the
 * flow can be shown end to end without typing a full record.
 */
function demoFill(f: Form): Form {
  const br = branchById(f.branchId);
  // A staff-level role: the most junior position in the chosen department, or
  // in any of the company's departments when none was picked.
  const deptIds = f.departmentId
    ? [f.departmentId]
    : departments
        .filter((d) => d.id !== "dep-bod" && (!br || d.entityIds.includes(br.entityId)))
        .map((d) => d.id);
  const rankOf = (levelId: string) => levelById(levelId)?.rank ?? 0;
  const pos =
    positionById(f.positionId) ??
    jobPositions
      .filter((p) => deptIds.includes(p.departmentId))
      .sort((a, b) => rankOf(b.levelId) - rankOf(a.levelId))[0];
  const dept = f.departmentId || pos?.departmentId || "";
  const levelId = f.levelId || pos?.levelId || "";
  const lvl = levelById(levelId);
  const firstName = f.firstName.trim() || "Karyawan";
  const lastName = f.firstName.trim() ? f.lastName : "Baru";
  const tag = String(Date.now()).slice(-6);
  const slug = (x: string) => x.toLowerCase().replace(/[^a-z]/g, "");
  const emailTaken = (x: string) =>
    employees.some((e) => e.email.toLowerCase() === x.trim().toLowerCase());
  const valid = (x: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(x.trim());
  const handle = [slug(firstName), slug(lastName)].filter(Boolean).join(".");
  // The work email is firstname.lastname@sbpgroup.id, numbered when it's taken.
  let email = valid(f.email) && !emailTaken(f.email) ? f.email : `${handle}@sbpgroup.id`;
  for (let n = 2; emailTaken(email); n++) email = `${handle}${n}@sbpgroup.id`;
  const personalEmail = valid(f.personalEmail ?? "")
    ? f.personalEmail!
    : `${slug(firstName)}${tag.slice(-3)}@gmail.com`;
  const nik =
    /^\d{16}$/.test(f.nik) && !employees.some((e) => e.nik === f.nik)
      ? f.nik
      : `3173${String(Date.now()).slice(-12)}`;
  const joinDate = f.joinDate || day(7);
  const endDate =
    f.status !== "Permanent" && (!f.endDate || f.endDate <= joinDate)
      ? plusMonths(joinDate, 3)
      : f.endDate;
  const umk = br?.umk ?? 0;
  const basicSalary =
    f.basicSalary === "" || f.basicSalary < umk
      ? Math.max(umk, lvl?.salaryMin ?? 0)
      : f.basicSalary;
  return {
    ...f,
    firstName,
    lastName,
    email,
    personalEmail,
    phone: /^(\+62|0)8\d{7,12}$/.test(f.phone.replace(/[\s-]/g, "")) ? f.phone : "081234567890",
    birthDate: f.birthDate || "1998-05-12",
    nik,
    address: f.address.trim() || "Jl. Asemka No. 12, Jakarta Barat",
    city: f.city.trim() || br?.city || "",
    departmentId: dept,
    positionId: pos?.id ?? f.positionId,
    levelId,
    joinDate,
    endDate,
    basicSalary,
    bank: {
      ...f.bank,
      accountNumber: /^\d{8,16}$/.test(f.bank.accountNumber) ? f.bank.accountNumber : "1234567890",
      accountHolder: f.bank.accountHolder.trim() || `${firstName} ${lastName}`.trim().toUpperCase(),
    },
    bpjsKetenagakerjaan: /^\d{11}$/.test(f.bpjsKetenagakerjaan) ? f.bpjsKetenagakerjaan : "",
    bpjsKesehatan: /^\d{13}$/.test(f.bpjsKesehatan) ? f.bpjsKesehatan : "",
  };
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
  const [docs, setDocs] = useState<Partial<Record<DocKey, Uploaded | null>>>({});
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

  const next = () => {
    // Demo: never blocks; blanks are filled when the employee is saved.
    setErrors({});
    if (step === 0) {
      const holder = f.bank.accountHolder || `${f.firstName} ${f.lastName}`.trim().toUpperCase();
      const k =
        f.maritalStatus === "Married" ? `K/${Math.min(3, Number(f.children) || 0)}` : "TK/0";
      set({ bank: { ...f.bank, accountHolder: holder }, ptkp: k as Employee["ptkp"] });
    }
    if (step === 1 && f.basicSalary === "" && level)
      set({ basicSalary: Math.max(umk, level.salaryMin) });
    // The review shows exactly what will be saved, blanks already filled.
    if (step === 2) setF((x) => demoFill(x));
    setStep((s) => Math.min(3, s + 1));
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const save = async (another: boolean) => {
    const g = demoFill(f);
    try {
      const e = await run({
        ...g,
        basicSalary: g.basicSalary as number,
        children: Number(g.children) || 0,
        endDate: g.status === "Permanent" ? null : g.endDate,
        documents: hireDocs(g.status).flatMap((d) => {
          const u = docs[d.key];
          return u
            ? [{ name: d.name, fileName: u.name, url: u.url, bytes: u.size, category: d.category }]
            : [];
        }),
      });
      toast.success(`${e.fullName} added as ${e.employeeId}`, {
        description: `ESS invitation sent to ${e.personalEmail ?? e.email}. The onboarding plan is ready to start.`,
      });
      if (another) {
        setF(blank(f.branchId));
        setDocs({});
        setStep(0);
      } else
        // Straight on to their onboarding plan, under Not started.
        navigate({
          to: "/employees/onboarding",
          search: { view: "Not started", open: `onb-${e.id}` },
        });
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader
        title="Add employee"
        breadcrumb={[{ label: "Employee directory", to: "/employees" }, { label: "Add employee" }]}
      />

      <ol className="mb-6 flex flex-wrap items-center gap-x-2 gap-y-2">
        {STEPS.map((s, i) => (
          <li key={s} className="flex items-center gap-2">
            {i > 0 ? <span className="h-px w-6 bg-border sm:w-10" /> : null}
            <button
              type="button"
              onClick={() => (i < step ? setStep(i) : undefined)}
              disabled={i > step}
              className={cn(
                "flex items-center gap-2 text-sm",
                i === step
                  ? "font-semibold text-foreground"
                  : i < step
                    ? "cursor-pointer text-foreground hover:text-primary"
                    : "text-muted-foreground",
              )}
            >
              <span
                className={cn(
                  "flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold",
                  i < step
                    ? "bg-plum text-white"
                    : i === step
                      ? "bg-primary text-primary-foreground"
                      : "border bg-card text-muted-foreground",
                )}
              >
                {i < step ? <Check className="h-3.5 w-3.5" /> : i + 1}
              </span>
              <span className={cn(i !== step && "hidden sm:inline")}>{titleCase(s)}</span>
            </button>
          </li>
        ))}
      </ol>

      {step === 0 ? (
        <div className="grid gap-5">
          <Panel title="Personal data" description="As written on the KTP.">
            <div className="grid gap-5 sm:grid-cols-2">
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
              <Field label="Place of birth">
                <Input value={f.birthPlace} onChange={(e) => set({ birthPlace: e.target.value })} />
              </Field>
              <Field label="Birth date" required error={errors.birthDate}>
                <Input
                  type="date"
                  value={f.birthDate}
                  onChange={(e) => set({ birthDate: e.target.value })}
                />
              </Field>
              <Field label="Gender" required>
                <SelectField
                  value={f.gender}
                  onChange={(v) => set({ gender: v as Employee["gender"] })}
                  options={["Male", "Female"].map((x) => ({ value: x, label: x }))}
                />
              </Field>
              <Field label="Religion" required>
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
          <Panel title="Identity and contact">
            <div className="grid gap-5 sm:grid-cols-2">
              <Field
                label="Personal email"
                required
                error={errors.personalEmail}
                hint="The ESS invitation is sent here."
              >
                <Input
                  type="email"
                  value={f.personalEmail}
                  onChange={(e) => set({ personalEmail: e.target.value })}
                />
              </Field>
              <Field label="Mobile phone" required error={errors.phone}>
                <Input
                  value={f.phone}
                  onChange={(e) => set({ phone: e.target.value })}
                  placeholder="0812xxxxxxxx"
                />
              </Field>
              <Field label="NIK (KTP)" required error={errors.nik}>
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
                  placeholder="For example Bandung"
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
          <Panel title="Emergency contacts">
            <div className="grid gap-6">
              {(
                [
                  ["emergencyContact", "Main contact"],
                  ["secondContact", "Second contact (optional)"],
                ] as const
              ).map(([key, title]) => {
                const c = f[key] ?? { name: "", relation: "Sibling", phone: "" };
                return (
                  <div key={key} className="grid gap-4">
                    <div className="text-sm font-semibold">{title}</div>
                    <div className="grid gap-5 sm:grid-cols-2">
                      <Field label="Contact name">
                        <Input
                          value={c.name}
                          onChange={(e) => set({ [key]: { ...c, name: e.target.value } })}
                        />
                      </Field>
                      <Field label="Relation">
                        <SelectField
                          value={c.relation}
                          onChange={(v) => set({ [key]: { ...c, relation: v } })}
                          options={["Spouse", "Parent", "Sibling", "Child", "Relative"].map(
                            (x) => ({ value: x, label: x }),
                          )}
                        />
                      </Field>
                      <Field label="Contact phone">
                        <Input
                          value={c.phone}
                          onChange={(e) => set({ [key]: { ...c, phone: e.target.value } })}
                        />
                      </Field>
                    </div>
                  </div>
                );
              })}
            </div>
          </Panel>
          <Panel title="Formal education">
            <div className="grid gap-5 sm:grid-cols-2">
              <Field label="Level">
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
          <div className="grid gap-5 sm:grid-cols-2">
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
                  set({
                    positionId: v,
                    levelId: p.levelId,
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
                SHOW_SALARY_BAND && level
                  ? `Salary band ${idr(level.salaryMin)} to ${idr(level.salaryMax)}`
                  : undefined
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
                ) : undefined
              }
            >
              <EmployeePicker value={f.managerId} onChange={(v) => set({ managerId: v })} />
            </Field>
          </div>
        </Panel>
      ) : null}

      {step === 2 ? (
        <div className="grid gap-5">
          <Panel title="Salary and tax">
            <div className="grid gap-5 sm:grid-cols-2">
              <Field
                label="Basic salary (monthly)"
                required
                error={errors.basicSalary}
                hint={
                  [
                    SHOW_UMK ? `Site UMK ${idr(umk)}` : null,
                    SHOW_SALARY_BAND && level
                      ? `band ${idr(level.salaryMin)} to ${idr(level.salaryMax)}`
                      : null,
                  ]
                    .filter(Boolean)
                    .join(", ") || undefined
                }
              >
                <MoneyInput
                  value={f.basicSalary}
                  onChange={(v) => set({ basicSalary: v })}
                  invalid={!!errors.basicSalary}
                />
              </Field>
              <Field label="PTKP status" required>
                <SelectField
                  value={f.ptkp}
                  onChange={(v) => set({ ptkp: v as Employee["ptkp"] })}
                  options={PTKP.map((x) => ({ value: x, label: x }))}
                />
              </Field>
              <Field label="NPWP" hint="Leave empty to use the NIK as tax ID.">
                <Input
                  value={f.npwp}
                  onChange={(e) => set({ npwp: e.target.value })}
                  placeholder="00.000.000.0-000.000"
                />
              </Field>
            </div>
          </Panel>
          <Panel title="Bank account">
            <div className="grid gap-5 sm:grid-cols-2">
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
            <div className="grid gap-5 sm:grid-cols-2">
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
        <div className="grid gap-5">
          <ReviewCard title="Personal data" onEdit={() => setStep(0)}>
            <DetailList
              columns={3}
              items={[
                { label: "Full name", value: `${f.firstName} ${f.lastName}`.trim() },
                { label: "Gender", value: f.gender },
                {
                  label: "Place and date of birth",
                  value: `${f.birthPlace ? `${f.birthPlace}, ` : ""}${fmtDate(f.birthDate)}`,
                },
                { label: "Religion", value: f.religion },
                {
                  label: "Marital status",
                  value: `${f.maritalStatus}${Number(f.children) ? `, ${Number(f.children)} children` : ""}`,
                },
                { label: "Blood type", value: f.bloodType },
                { label: "NIK (KTP)", value: f.nik },
                { label: "Personal email", value: f.personalEmail },
                { label: "Mobile phone", value: fmtPhone(f.phone) },
                { label: "Residential address", value: f.address },
                { label: "City", value: f.city },
                {
                  label: "Formal education",
                  value: f.education.institution
                    ? `${f.education.institution}, ${f.education.level}${f.education.major ? `, ${f.education.major}` : ""}`
                    : "-",
                },
                {
                  label: "Main contact",
                  value: f.emergencyContact.name
                    ? `${f.emergencyContact.name} (${f.emergencyContact.relation}), ${fmtPhone(f.emergencyContact.phone)}`
                    : "-",
                },
                {
                  label: "Second contact",
                  value: f.secondContact?.name
                    ? `${f.secondContact.name} (${f.secondContact.relation}), ${fmtPhone(f.secondContact.phone)}`
                    : "-",
                },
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
          <Panel
            title="Documents"
            description="Optional. Files are kept in their profile and ticked off in the onboarding plan. Anything missing becomes a task for HR."
          >
            <div className="grid gap-4 sm:grid-cols-2">
              {hireDocs(f.status).map((d) => (
                <div key={d.key} className="grid content-start gap-1.5">
                  <Label htmlFor={`doc-${d.key}`}>{d.label}</Label>
                  <UploadBox
                    id={`doc-${d.key}`}
                    value={docs[d.key] ?? null}
                    onChange={(v) => setDocs((x) => ({ ...x, [d.key]: v }))}
                    accept="application/pdf,image/*"
                    hint="PDF or photo, up to 10 MB"
                  />
                </div>
              ))}
            </div>
          </Panel>
          <Panel
            title="ESS account"
            description="Made with the profile. They sign in with their work email once they set a password."
          >
            <div className="grid gap-4">
              <Field
                label="Work email"
                required
                error={errors.email}
                hint="Their ESS username, saved in the profile."
              >
                <Input
                  type="email"
                  value={f.email}
                  onChange={(e) => set({ email: e.target.value })}
                  placeholder="firstname.lastname@sbpgroup.id"
                />
              </Field>
              <div className="flex items-center gap-3 rounded-lg bg-muted/60 px-3.5 py-3">
                <Mail className="h-4 w-4 shrink-0 text-plum" />
                <p className="min-w-0 text-sm">
                  The invitation to set a password goes to{" "}
                  <span className="font-medium">{f.personalEmail}</span>, their personal email,
                  because the work mailbox may not be ready before day one.
                </p>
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
            Next: {STEPS[step + 1]} <ArrowRight />
          </Button>
        ) : (
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => save(true)} disabled={pending}>
              Save and add another
            </Button>
            <Button onClick={() => save(false)} disabled={pending}>
              {pending ? <Loader2 className="animate-spin" /> : <Check />} Add employee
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

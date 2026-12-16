/**
 * Employees module API: directory, profile, add/edit, transfers, contract
 * events, reprimands, onboarding, resignations and offboarding, manpower
 * planning, documents and history.
 *
 * Read helpers other modules use: `contractEvents`, `birthdaysThisMonth`,
 * `newJoiners`, `headcountSummary`, `employeeHistory`. Each takes optional
 * `entityIds` so callers can pass `useScope().entityIds`.
 */
import { blankExtras, onboardingExtras } from "@/mocks/employees/onboarding-extra";
import { ESS_INVITE_TASK, hireTasks } from "@/mocks/employees/hire-tasks";
import { fail, mockRequest, must, newId, sizeLabel } from "@/mocks/runtime";
import { recordSalary } from "@/mocks/payroll/salary";
import { addDays, at, day, parseYmd, today, ymd } from "@/mocks/dates";
import {
  branchById,
  branches,
  departmentById,
  entityById,
  EMPLOYMENT_STATUSES,
  jobLevels,
  jobPositions,
  levelById,
  positionById,
  type EmploymentStatus,
} from "@/mocks/data/company";
import {
  deletedEmployeeIds,
  employeeById,
  employees,
  isBcaAccount,
  people,
  SALARY_BANK,
  SCHEDULES,
  type Employee,
  type ScheduleId,
} from "@/mocks/data/employees";
import {
  applyDue,
  applyTransfer,
  dataChanges,
  educationOf,
  essOf,
  essStatus,
  experienceOf,
  familyOf,
  startBackground,
  hrFor,
  managerOf,
  mppPlans,
  mppRequests,
  nextEmployeeId,
  nextNumber,
  offboardingTasks,
  onboardings,
  onboardingTasks,
  placementOf,
  rankOf,
  removedDocumentIds,
  REPRIMAND_TYPES,
  reprimands,
  reprimandStatus,
  resignations,
  rngFor,
  transferApprovers,
  transfers,
  uploadedDocuments,
  type ChecklistTask,
  type DataChangeRequest,
  type EducationRecord,
  type EmployeeDocument,
  type EssStatus,
  type FamilyMember,
  type MppPlan,
  type MppRequest,
  type OffboardingStatus,
  type Onboarding,
  type Placement,
  type Reprimand,
  type ReprimandType,
  type Resignation,
  type TaskStatus,
  type TransferRecord,
  type TransferType,
  type WorkExperience,
} from "@/mocks/employees/store";
import { accounts } from "@/mocks/data/users";
import "@/mocks/employees/documents";
import { scheduleAssignments } from "@/mocks/time/schedule-history";
import "@/mocks/employees/company-transfers";
import "@/mocks/employees/mpp";
import "@/mocks/employees/reprimand-types";
import { fmtDate } from "@/lib/format";
import { extraContacts, extraContactsOf } from "@/mocks/app/account";
import { markNoPhoto } from "@/mocks/time/photos";
import {
  calculateSeverance,
  reasonByKey,
  type SeveranceResult,
} from "@/lib/api/employees-severance";
import type { InboxStep } from "@/mocks/inbox";

export type {
  ChecklistTask,
  DataChangeRequest,
  EducationRecord,
  EmployeeDocument,
  EssStatus,
  FamilyMember,
  MppPlan,
  MppRequest,
  OffboardingStatus,
  Onboarding,
  Placement,
  Reprimand,
  ReprimandType,
  Resignation,
  TaskStatus,
  TransferRecord,
  TransferType,
  WorkExperience,
};
export { TRANSFER_TYPES, REPRIMAND_TYPES } from "@/mocks/employees/store";

const inScope = (e: Employee, entityIds?: string[]) => !entityIds || entityIds.includes(e.entityId);
const daysUntil = (d: string) =>
  Math.round((parseYmd(d).getTime() - today().getTime()) / 86_400_000);
const daysSince = (d: string) => -daysUntil(d);
const sessionUserId = () => people.hcManager().id;

// ── Directory ─────────────────────────────────────────────────────────────

export interface DirectoryRow extends Employee {
  ess: EssStatus;
  /** Contract, probation or internship end date. */
  endDate: string | null;
  /** Contract employees with more than 5 years of PKWT service. */
  pkwtOver5: boolean;
  /** Resignation approved, last day upcoming. */
  leaving: boolean;
  activeReprimand: ReprimandType | null;
}

function toRow(e: Employee): DirectoryRow {
  const sp = reprimands
    .filter((r) => r.employeeId === e.id && reprimandStatus(r) === "Active")
    .sort((a, b) => b.effectiveDate.localeCompare(a.effectiveDate))[0];
  return {
    ...e,
    ess: essOf(e),
    endDate: e.status === "Probation" ? e.probationEnd : e.contractEnd,
    pkwtOver5: e.active && e.status === "Contract" && daysSince(e.joinDate) > 365 * 5,
    leaving: e.active && !!e.resignDate && e.resignDate >= day(0),
    activeReprimand: sp?.type ?? null,
  };
}

export function listDirectory(): Promise<DirectoryRow[]> {
  return mockRequest(() => {
    applyDue();
    return employees.filter((e) => !deletedEmployeeIds.has(e.id)).map(toRow);
  });
}

// ── Profile ───────────────────────────────────────────────────────────────

export interface EmployeeProfile {
  employee: DirectoryRow;
  manager: Employee | null;
  directReports: Employee[];
  pendingTransfer: TransferRecord | null;
  resignation: Resignation | null;
  pendingDataChanges: DataChangeRequest[];
  onboarding: Onboarding | null;
}

export function getEmployeeProfile(id: string): Promise<EmployeeProfile> {
  return mockRequest(() => {
    applyDue();
    const e = must(employeeById(id), "Employee");
    return {
      employee: toRow(e),
      manager: managerOf(e) ?? null,
      directReports: employees.filter((x) => x.managerId === e.id && x.active),
      pendingTransfer:
        transfers.find(
          (t) =>
            t.employeeId === id &&
            !t.applied &&
            (t.status === "pending" || t.status === "approved"),
        ) ?? null,
      resignation:
        resignations
          .filter(
            (r) =>
              r.employeeId === id &&
              r.offboarding?.status !== "Cancelled" &&
              r.status !== "rejected",
          )
          .sort((a, b) => b.submittedAt.localeCompare(a.submittedAt))[0] ?? null,
      pendingDataChanges: dataChanges.filter((d) => d.employeeId === id && d.status === "pending"),
      onboarding: onboardings.find((o) => o.employeeId === id) ?? null,
    };
  });
}

export type PersonalPatch = Partial<
  Pick<
    Employee,
    | "firstName"
    | "lastName"
    | "email"
    | "phone"
    | "birthPlace"
    | "birthDate"
    | "gender"
    | "maritalStatus"
    | "children"
    | "religion"
    | "bloodType"
    | "nik"
    | "npwp"
    | "address"
    | "city"
    | "emergencyContact"
  >
> & {
  /** The second emergency contact (the app's first extra contact); null removes it. */
  secondContact?: EmergencyContactInfo | null;
};

export type EmergencyContactInfo = Employee["emergencyContact"];

/** The second emergency contact, shared with the employee app (where more can be added). */
export function secondContactOf(e: Employee): EmergencyContactInfo | null {
  const c = extraContactsOf(e)[0];
  return c ? { name: c.name, relation: c.relation, phone: c.phone } : null;
}

function setSecondContact(e: Employee, c: EmergencyContactInfo | null) {
  const rest = extraContactsOf(e).slice(1);
  extraContacts.set(
    e.id,
    c && c.name.trim() ? [{ id: `ec-${e.id}-2`, ...c, name: c.name.trim() }, ...rest] : rest,
  );
}

export type EmploymentPatch = Partial<
  Pick<
    Employee,
    | "branchId"
    | "departmentId"
    | "positionId"
    | "levelId"
    | "status"
    | "joinDate"
    | "contractEnd"
    | "probationEnd"
    | "managerId"
    | "scheduleId"
  >
>;

/** Bank, tax IDs and BPJS numbers. Salary changes go through Payroll › Update Salary. */
export type PayrollPatch = Partial<
  Pick<Employee, "ptkp" | "npwp" | "bpjsKesehatan" | "bpjsKetenagakerjaan" | "bank">
>;

function validEmail(s: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s);
}

export function updatePersonal(id: string, patch: PersonalPatch): Promise<Employee> {
  return mockRequest(() => {
    const e = must(employeeById(id), "Employee");
    if (patch.firstName !== undefined && !patch.firstName.trim()) fail("First name is required.");
    if (patch.email !== undefined) {
      if (!validEmail(patch.email)) fail("Enter a valid email address.");
      if (
        employees.some((x) => x.id !== id && x.email.toLowerCase() === patch.email!.toLowerCase())
      )
        fail("Another employee already uses this email.");
    }
    if (patch.nik !== undefined && !/^\d{16}$/.test(patch.nik)) fail("NIK must be 16 digits.");
    if (patch.nik !== undefined && employees.some((x) => x.id !== id && x.nik === patch.nik))
      fail("Another employee already has this NIK.");
    const { secondContact, ...rest } = patch;
    Object.assign(e, rest);
    if (secondContact !== undefined) setSecondContact(e, secondContact);
    e.fullName = e.lastName ? `${e.firstName} ${e.lastName}` : e.firstName;
    return e;
  });
}

export function updateEmployment(id: string, patch: EmploymentPatch): Promise<Employee> {
  return mockRequest(() => {
    const e = must(employeeById(id), "Employee");
    if (patch.managerId === id) fail("An employee can't report to themselves.");
    if (patch.branchId) {
      const br = must(branchById(patch.branchId), "Site");
      e.entityId = br.entityId;
      e.city = br.city;
    }
    Object.assign(e, patch);
    if (patch.positionId && !patch.levelId)
      e.levelId = positionById(patch.positionId)?.levelId ?? e.levelId;
    e.grade = levelById(e.levelId)?.grade ?? e.grade;
    if (e.status === "Permanent") {
      e.contractEnd = null;
      e.probationEnd = null;
    }
    return e;
  });
}

export function updatePayroll(id: string, patch: PayrollPatch): Promise<Employee> {
  return mockRequest(() => {
    const e = must(employeeById(id), "Employee");
    if (patch.bank?.name !== undefined && patch.bank.name !== SALARY_BANK)
      fail("Salaries are paid to BCA accounts only.");
    if (patch.bank?.accountNumber !== undefined && !isBcaAccount(patch.bank.accountNumber))
      fail("A BCA account number has 10 digits.");
    Object.assign(e, patch);
    return e;
  });
}

// ── Add employee ──────────────────────────────────────────────────────────

export interface NewEmployeeInput {
  firstName: string;
  lastName: string;
  /** Work email: becomes their ESS username. */
  email: string;
  /** Personal email: the ESS invitation is sent here. */
  personalEmail?: string;
  phone: string;
  birthPlace: string;
  birthDate: string;
  gender: Employee["gender"];
  maritalStatus: Employee["maritalStatus"];
  children: number;
  religion: string;
  bloodType: string;
  nik: string;
  address: string;
  city: string;
  emergencyContact: Employee["emergencyContact"];
  /** Optional second emergency contact. */
  secondContact?: EmergencyContactInfo | null;
  education: Employee["education"];
  branchId: string;
  departmentId: string;
  positionId: string;
  levelId: string;
  status: EmploymentStatus;
  joinDate: string;
  endDate: string | null;
  managerId: string | null;
  scheduleId: ScheduleId;
  basicSalary: number;
  ptkp: Employee["ptkp"];
  npwp: string;
  bank: Employee["bank"];
  bpjsKesehatan: string;
  bpjsKetenagakerjaan: string;
  inviteEss: boolean;
  setOnboarding: boolean;
  /**
   * Hired through Recruitment: KTP, NPWP, KK, bank and BPJS came with the
   * employee data form and the ESS invitation went out, so onboarding doesn't
   * ask for them again, and announcing the new joiner becomes a task.
   */
  fromRecruitment?: boolean;
  /** Files HR uploaded on Add employee: the signed agreement, KTP, KK, NPWP, diploma. */
  documents?: {
    name: string;
    fileName: string;
    url: string;
    bytes: number;
    category: EmployeeDocument["category"];
  }[];
}

export function previewEmployeeId(branchId: string): string {
  const br = branchById(branchId);
  return br ? nextEmployeeId(br.entityId) : "";
}

export function createEmployee(input: NewEmployeeInput): Promise<Employee> {
  return mockRequest(() => {
    if (!input.firstName.trim()) fail("First name is required.");
    if (!validEmail(input.email)) fail("Enter a valid work email.");
    if (input.personalEmail && !validEmail(input.personalEmail))
      fail("Enter a valid personal email.");
    if (employees.some((x) => x.email.toLowerCase() === input.email.toLowerCase()))
      fail("Another employee already uses this email.");
    if (input.nik && employees.some((x) => x.nik === input.nik))
      fail("Another employee already has this NIK.");
    if (
      input.status === "Internship" &&
      input.endDate &&
      input.endDate > addMonths(input.joinDate, 12)
    )
      fail("An internship can last at most a year (Permenaker 6/2020).");
    const br = must(branchById(input.branchId), "Site");
    const level = must(levelById(input.levelId), "Job level");
    const fullName = input.lastName.trim()
      ? `${input.firstName.trim()} ${input.lastName.trim()}`
      : input.firstName.trim();
    const e: Employee = {
      id: `emp-${String(employees.length + 1).padStart(3, "0")}`,
      employeeId: nextEmployeeId(br.entityId),
      firstName: input.firstName.trim(),
      lastName: input.lastName.trim(),
      fullName,
      gender: input.gender,
      email: input.email.trim().toLowerCase(),
      personalEmail: input.personalEmail?.trim().toLowerCase() || undefined,
      phone: input.phone,
      birthPlace: input.birthPlace,
      birthDate: input.birthDate,
      maritalStatus: input.maritalStatus,
      children: input.children,
      religion: input.religion,
      bloodType: input.bloodType,
      nik: input.nik,
      npwp: input.npwp,
      ptkp: input.ptkp,
      address: input.address,
      city: input.city || br.city,
      entityId: br.entityId,
      branchId: br.id,
      departmentId: input.departmentId,
      positionId: input.positionId,
      levelId: level.id,
      grade: level.grade,
      status: input.status,
      joinDate: input.joinDate,
      contractEnd:
        input.status === "Contract" || input.status === "Internship" ? input.endDate : null,
      probationEnd: input.status === "Probation" ? input.endDate : null,
      managerId: input.managerId,
      scheduleId: input.scheduleId,
      basicSalary: input.basicSalary,
      bank: input.bank,
      bpjsKesehatan: input.bpjsKesehatan,
      bpjsKetenagakerjaan: input.bpjsKetenagakerjaan,
      education: input.education,
      emergencyContact: input.emergencyContact,
      active: true,
      resignDate: null,
      resignReason: null,
      avatarHue: rngFor(input.email).int(0, 359),
    };
    while (employees.some((x) => x.id === e.id)) e.id = newId("emp");
    employees.push(e);
    setSecondContact(e, input.secondContact ?? null);
    startBackground(e);
    markNoPhoto(e.id);
    recordSalary({
      employeeId: e.id,
      amount: input.basicSalary,
      effectiveMonth: input.joinDate.slice(0, 7),
      reason: "New hire",
      note: "Starting salary per offer letter",
      by: sessionUserId(),
    });
    essStatus.set(e.id, input.inviteEss ? "Invited" : "Not invited");
    if (input.setOnboarding) {
      const now = new Date().toISOString();
      const template = onboardingTasks(e);
      const hrId = template.find((t) => t.category === "BPJS")?.assigneeId ?? e.id;
      template.push({
        id: newId("tsk"),
        title: "Announce the new joiner to all staff",
        category: "Orientation",
        assigneeId: hrId,
        dueDate: e.joinDate,
        status: "To do",
        doneAt: null,
      });
      const docs = input.documents ?? [];
      // A Recruitment hire's list is matched to their data form in linkRecruitmentHire.
      const tasks = input.fromRecruitment
        ? template
        : hireTasks(e, template, {
            source: "manual",
            documents: docs.map((d) => ({ name: d.name, at: now })),
            invitedAt: input.inviteEss ? now : null,
            married: e.maritalStatus === "Married",
            children: e.children,
            bpjsKetenagakerjaan: e.bpjsKetenagakerjaan,
            bpjsKesehatan: e.bpjsKesehatan,
          });
      onboardings.push({
        id: `onb-${e.id}`,
        employeeId: e.id,
        status: "Not started",
        createdAt: now,
        startedAt: null,
        completedAt: null,
        tasks,
      });
      const extras = blankExtras({ employeeId: e.id });
      onboardingExtras.set(
        `onb-${e.id}`,
        input.fromRecruitment
          ? { ...extras, forms: extras.forms.filter((f) => f.formId !== "frm-onb-data") }
          : {
              ...extras,
              // HR typed the data in, so no data form; the agreement is signed
              // on paper and uploaded, not sent for e-signing.
              addedBy: { byId: sessionUserId(), at: now },
              forms: [],
              documents: docs.map((d, i) => ({
                templateId: `hire-${i}`,
                name: d.name,
                status: "Uploaded" as const,
                at: now,
                path: d.url,
              })),
            },
      );
      docs.forEach((d, i) => {
        uploadedDocuments.push({
          id: newId("doc"),
          employeeId: e.id,
          category: d.category,
          name: d.name,
          fileName: d.fileName,
          uploadedAt: now,
          uploadedById: sessionUserId(),
          size: sizeLabel(d.bytes || (180 + ((i * 53) % 170)) * 1024),
          path: d.url,
          generated: false,
        });
      });
    }
    return e;
  }, 350);
}

/** Talenta's Delete: removes records added by mistake. People who leave are resigned instead. */
export function deleteEmployees(ids: string[]): Promise<number> {
  return mockRequest(() => {
    const found = ids.filter((id) => employeeById(id) && !deletedEmployeeIds.has(id));
    if (!found.length) fail("Those employees were already deleted.");
    found.forEach((id) => deletedEmployeeIds.add(id));
    return found.length;
  });
}

export function sendEssInvitations(ids: string[]): Promise<number> {
  return mockRequest(() => {
    let n = 0;
    for (const id of ids) {
      const e = employeeById(id);
      if (e && e.active && essOf(e) !== "Active") {
        essStatus.set(id, "Invited");
        n += 1;
        // Tick the onboarding task to send it, if there is one.
        const now = new Date().toISOString();
        for (const t of onboardings.find((o) => o.employeeId === id)?.tasks ?? []) {
          if (t.title.startsWith(ESS_INVITE_TASK) && t.status !== "Done")
            Object.assign(t, { status: "Done", doneAt: now });
        }
      }
    }
    return n;
  });
}

export function assignSchedule(ids: string[], scheduleId: ScheduleId): Promise<number> {
  return mockRequest(() => {
    if (!SCHEDULES.some((s) => s.id === scheduleId)) fail("Choose a schedule.");
    ids.forEach((id) => {
      const e = employeeById(id);
      if (!e) return;
      e.scheduleId = scheduleId;
      // Keep the Scheduler's history in step (effective today).
      scheduleAssignments.push({
        id: newId("sas"),
        employeeId: id,
        scheduleId,
        effectiveDate: day(0),
        assignedAt: new Date().toISOString(),
        assignedById: people.hcManager().id,
      });
    });
    return ids.length;
  });
}

export function assignManager(ids: string[], managerId: string): Promise<number> {
  return mockRequest(() => {
    must(employeeById(managerId), "Manager");
    if (ids.includes(managerId)) fail("An employee can't report to themselves.");
    ids.forEach((id) => {
      const e = employeeById(id);
      if (e) e.managerId = managerId;
    });
    return ids.length;
  });
}

export function rehireEmployee(
  id: string,
  input: {
    joinDate: string;
    status: EmploymentStatus;
    branchId: string;
    positionId: string;
    basicSalary: number;
    endDate: string | null;
  },
): Promise<Employee> {
  return mockRequest(() => {
    const e = must(employeeById(id), "Employee");
    if (e.active) fail("This employee is still active.");
    const br = must(branchById(input.branchId), "Site");
    const pos = must(positionById(input.positionId), "Job position");
    if (input.basicSalary < br.umk) fail("Basic salary can't be below the site's UMK.");
    if (br.entityId !== e.entityId || !e.employeeId) e.employeeId = nextEmployeeId(br.entityId);
    Object.assign(e, {
      active: true,
      resignDate: null,
      resignReason: null,
      joinDate: input.joinDate,
      status: input.status,
      entityId: br.entityId,
      branchId: br.id,
      city: br.city,
      positionId: pos.id,
      departmentId: pos.departmentId,
      levelId: pos.levelId,
      grade: levelById(pos.levelId)?.grade ?? e.grade,
      contractEnd:
        input.status === "Contract" || input.status === "Internship" ? input.endDate : null,
      probationEnd: input.status === "Probation" ? input.endDate : null,
    });
    recordSalary({
      employeeId: e.id,
      amount: input.basicSalary,
      effectiveMonth: input.joinDate.slice(0, 7),
      reason: "Rehire",
      note: "Salary on rehire",
      by: sessionUserId(),
    });
    essStatus.set(e.id, "Invited");
    onboardings.push({
      id: newId("onb"),
      employeeId: e.id,
      status: "Not started",
      createdAt: new Date().toISOString(),
      startedAt: null,
      completedAt: null,
      tasks: onboardingTasks(e),
    });
    return e;
  });
}

// ── Family, education, experience ─────────────────────────────────────────

export function getBackground(id: string) {
  return mockRequest(() => {
    const e = must(employeeById(id), "Employee");
    return { family: familyOf(e), education: educationOf(e), experience: experienceOf(e) };
  });
}

export function addFamilyMember(id: string, m: Omit<FamilyMember, "id">): Promise<FamilyMember> {
  return mockRequest(() => {
    const e = must(employeeById(id), "Employee");
    if (!m.name.trim()) fail("Name is required.");
    if (!m.birthDate) fail("Birth date is required.");
    const rec = { ...m, id: newId("fam") };
    familyOf(e).push(rec);
    if (m.relation === "Child") e.children += 1;
    return rec;
  });
}

export function removeFamilyMember(id: string, memberId: string): Promise<void> {
  return mockRequest(() => {
    const e = must(employeeById(id), "Employee");
    const list = familyOf(e);
    const i = list.findIndex((x) => x.id === memberId);
    if (i < 0) fail("Family member not found.");
    if (list[i]!.relation === "Child") e.children = Math.max(0, e.children - 1);
    list.splice(i, 1);
  });
}

export function addEducation(id: string, r: Omit<EducationRecord, "id">): Promise<EducationRecord> {
  return mockRequest(() => {
    const e = must(employeeById(id), "Employee");
    if (!r.institution.trim()) fail("Institution is required.");
    if (r.endYear < r.startYear) fail("End year can't be before start year.");
    const rec = { ...r, id: newId("edu") };
    educationOf(e).push(rec);
    return rec;
  });
}

export function addExperience(id: string, r: Omit<WorkExperience, "id">): Promise<WorkExperience> {
  return mockRequest(() => {
    const e = must(employeeById(id), "Employee");
    if (!r.company.trim() || !r.position.trim()) fail("Company and position are required.");
    if (r.to < r.from) fail("End month can't be before start month.");
    const rec = { ...r, id: newId("exp") };
    experienceOf(e).push(rec);
    return rec;
  });
}

// ── Documents ─────────────────────────────────────────────────────────────

function generatedDocuments(e: Employee): EmployeeDocument[] {
  const r = rngFor(e.id, 51);
  const joinIso = `${e.joinDate}T03:00:00.000Z`;
  const hr = hrFor(e).id;
  const docs: EmployeeDocument[] = [];
  const add = (
    id: string,
    category: EmployeeDocument["category"],
    name: string,
    fileName: string,
    uploadedAt: string,
    path: string,
    generated: boolean,
  ) =>
    docs.push({
      id,
      employeeId: e.id,
      category,
      name,
      fileName,
      uploadedAt,
      uploadedById: hr,
      size: sizeLabel(r.int(90, 900) * 1024),
      path,
      generated,
    });
  const pkwt = e.status === "Contract";
  const intern = e.status === "Internship";
  add(
    `${e.id}-contract`,
    "Contract",
    intern
      ? "Internship agreement"
      : pkwt
        ? "Employment agreement (PKWT)"
        : "Employment agreement (PKWTT)",
    `${intern ? "Magang" : pkwt ? "PKWT" : "PKWTT"}_${e.employeeId}.pdf`,
    joinIso,
    `/docs/employee-contract/${e.id}`,
    true,
  );
  if (e.status === "Permanent")
    add(
      `${e.id}-sk`,
      "Decree (SK)",
      "Appointment as permanent employee (SK)",
      `SK_Pengangkatan_${e.employeeId}.pdf`,
      joinIso,
      `/docs/appointment-letter/${e.id}`,
      true,
    );
  add(`${e.id}-ktp`, "Identity", "KTP", `KTP_${e.nik}.pdf`, joinIso, `/docs/ktp/${e.id}`, false);
  add(
    `${e.id}-kk`,
    "Identity",
    "Family card (KK)",
    `KK_${e.employeeId}.pdf`,
    joinIso,
    `/docs/kk/${e.id}`,
    false,
  );
  add(
    `${e.id}-npwp`,
    "Tax",
    "NPWP card",
    `NPWP_${e.employeeId}.pdf`,
    joinIso,
    `/docs/npwp/${e.id}`,
    false,
  );
  add(
    `${e.id}-dip`,
    "Education",
    `Diploma (${e.education.level})`,
    `Ijazah_${e.education.level}_${e.employeeId}.pdf`,
    joinIso,
    `/docs/diploma/${e.id}`,
    false,
  );
  add(
    `${e.id}-bpjs`,
    "Identity",
    "BPJS Kesehatan card",
    `BPJS_KS_${e.employeeId}.pdf`,
    ymd(addDays(parseYmd(e.joinDate), 7)) + "T03:00:00.000Z",
    `/docs/bpjs-card/${e.id}`,
    false,
  );
  for (const t of transfers.filter((x) => x.employeeId === e.id && x.status === "approved")) {
    add(
      `${t.id}-sk`,
      "Decree (SK)",
      `${t.type} decree (SK)`,
      `SK_${t.type.replace(/\s/g, "_")}_${t.number.replace(/\//g, "-")}.pdf`,
      t.steps.at(-1)?.actedAt ?? t.createdAt,
      `/docs/transfer-letter/${t.id}`,
      true,
    );
  }
  for (const s of reprimands.filter((x) => x.employeeId === e.id && !x.cancelled)) {
    add(
      `${s.id}-doc`,
      "Reprimand",
      s.type === "Verbal warning" ? "Verbal warning record" : `Warning letter ${s.type}`,
      `${s.type.replace(/\s/g, "_")}_${s.number.replace(/\//g, "-")}.pdf`,
      s.issuedAt,
      `/docs/reprimand-letter/${s.id}`,
      true,
    );
  }
  const res = resignations.find(
    (x) =>
      x.employeeId === e.id && x.status === "approved" && x.offboarding?.status !== "Cancelled",
  );
  if (res) {
    add(
      `${res.id}-letter`,
      "Other",
      "Resignation letter",
      `Resignation_${e.employeeId}.pdf`,
      res.submittedAt,
      `/docs/resignation-letter/${res.id}`,
      false,
    );
    if (res.offboarding?.status === "Completed")
      add(
        `${res.id}-pak`,
        "Certificate",
        "Work certificate (paklaring)",
        `Paklaring_${e.employeeId}.pdf`,
        res.offboarding.completedAt ?? res.lastDay,
        `/docs/paklaring/${res.id}`,
        true,
      );
  }
  return docs;
}

export function listEmployeeDocuments(id: string): Promise<EmployeeDocument[]> {
  return mockRequest(() => {
    const e = must(employeeById(id), "Employee");
    return [...generatedDocuments(e), ...uploadedDocuments.filter((d) => d.employeeId === id)]
      .filter((d) => !removedDocumentIds.has(d.id))
      .sort((a, b) => b.uploadedAt.localeCompare(a.uploadedAt));
  });
}

export function uploadEmployeeDocument(
  id: string,
  input: {
    name: string;
    category: EmployeeDocument["category"];
    fileName: string;
    bytes: number;
    uploadedById: string;
  },
): Promise<EmployeeDocument> {
  return mockRequest(() => {
    must(employeeById(id), "Employee");
    if (!input.name.trim()) fail("Document name is required.");
    if (!input.fileName) fail("Choose a file to upload.");
    if (input.bytes > 10 * 1024 * 1024) fail("Files can be up to 10 MB.");
    const docId = newId("doc");
    const d: EmployeeDocument = {
      id: docId,
      employeeId: id,
      category: input.category,
      name: input.name.trim(),
      fileName: input.fileName,
      uploadedAt: new Date().toISOString(),
      uploadedById: input.uploadedById,
      size: sizeLabel(input.bytes),
      path: `/docs/employee-upload/${docId}`,
      generated: false,
    };
    uploadedDocuments.push(d);
    return d;
  }, 400);
}

/** Generates a letter from a template and files it to the employee's documents. */
export function generateEmployeeLetter(
  id: string,
  template: "employment-certificate" | "employee-contract",
  byId: string,
): Promise<EmployeeDocument> {
  return mockRequest(() => {
    const e = must(employeeById(id), "Employee");
    const docId = newId("doc");
    const d: EmployeeDocument = {
      id: docId,
      employeeId: id,
      category: template === "employment-certificate" ? "Certificate" : "Contract",
      name:
        template === "employment-certificate"
          ? "Employment certificate (SKK)"
          : "Employment agreement (reissued)",
      fileName: `${template === "employment-certificate" ? "SKK" : "Contract"}_${e.employeeId}_${day(0)}.pdf`,
      uploadedAt: new Date().toISOString(),
      uploadedById: byId,
      size: sizeLabel(rngFor(docId).int(120, 260) * 1024),
      path: `/docs/${template}/${id}`,
      generated: true,
    };
    uploadedDocuments.push(d);
    return d;
  }, 500);
}

export function removeEmployeeDocument(docId: string): Promise<void> {
  return mockRequest(() => {
    removedDocumentIds.add(docId);
  });
}

// ── History ───────────────────────────────────────────────────────────────

export interface HistoryEvent {
  id: string;
  date: string;
  kind:
    "join" | "transfer" | "status" | "contract" | "reprimand" | "resign" | "onboarding" | "data";
  title: string;
  description: string;
  tone: "brand" | "plum" | "success" | "warning" | "danger" | "info" | "neutral";
  href?: string;
}

function historyOf(e: Employee): HistoryEvent[] {
  const ev: HistoryEvent[] = [];
  const firstTransfer = transfers
    .filter((t) => t.employeeId === e.id && t.applied)
    .sort((a, b) => a.effectiveDate.localeCompare(b.effectiveDate))[0];
  const joinPlacement = firstTransfer?.from ?? placementOf(e);
  ev.push({
    id: `${e.id}-join`,
    date: e.joinDate,
    kind: "join",
    title: `Joined ${entityById(joinPlacement.entityId)?.legalName ?? ""}`,
    description: `${positionById(joinPlacement.positionId)?.name ?? ""}, ${branchById(joinPlacement.branchId)?.name ?? ""} as ${joinPlacement.status.toLowerCase()} employee`,
    tone: "brand",
    href: `/docs/employee-contract/${e.id}`,
  });
  // Contract renewals for long-serving contract staff.
  if (e.status === "Contract" && e.contractEnd) {
    const end = parseYmd(e.contractEnd);
    const renewals: string[] = [];
    const d = new Date(end);
    d.setFullYear(d.getFullYear() - 1);
    while (d > parseYmd(e.joinDate) && renewals.length < 6) {
      if (d <= today()) renewals.push(ymd(d));
      d.setFullYear(d.getFullYear() - 1);
    }
    renewals.forEach((r) => {
      const next = parseYmd(r);
      next.setFullYear(next.getFullYear() + 1);
      ev.push({
        id: `${e.id}-ren-${r}`,
        date: r,
        kind: "contract",
        title: "Contract renewed (PKWT)",
        description: `New term until ${fmtDate(ymd(next))}`,
        tone: "info",
      });
    });
  }
  for (const t of transfers.filter((x) => x.employeeId === e.id)) {
    if (t.status === "rejected" || t.status === "cancelled") continue;
    const scheduled = !t.applied;
    ev.push({
      id: t.id,
      date: t.effectiveDate,
      kind: t.type === "Status change" ? "status" : "transfer",
      title: `${t.type}${scheduled ? (t.status === "pending" ? " (waiting approval)" : " (scheduled)") : ""}`,
      description: describeTransfer(t),
      tone:
        t.type === "Promotion"
          ? "success"
          : t.type === "Demotion"
            ? "warning"
            : t.type === "Status change"
              ? "plum"
              : "info",
      href: `/employees/transfers?open=${t.id}`,
    });
  }
  for (const s of reprimands.filter((x) => x.employeeId === e.id)) {
    const st = reprimandStatus(s);
    ev.push({
      id: s.id,
      date: s.effectiveDate,
      kind: "reprimand",
      title: `${/^SP\d$/.test(s.type) ? `Warning letter ${s.type}` : s.type} issued${st === "Cancelled" ? " (cancelled)" : st === "Expired" ? " (expired)" : ""}`,
      description: `${s.reason}. Valid ${fmtDate(s.effectiveDate)} to ${fmtDate(s.endDate)}.`,
      tone: st === "Cancelled" ? "neutral" : "danger",
      href: `/employees/reprimands?open=${s.id}`,
    });
  }
  const onb = onboardings.find((o) => o.employeeId === e.id);
  if (onb?.completedAt)
    ev.push({
      id: onb.id,
      date: onb.completedAt.slice(0, 10),
      kind: "onboarding",
      title: "Onboarding completed",
      description: `${onb.tasks.length} tasks done`,
      tone: "success",
    });
  for (const r of resignations.filter((x) => x.employeeId === e.id)) {
    if (r.offboarding?.status === "Cancelled") {
      ev.push({
        id: `${r.id}-c`,
        date: r.submittedAt.slice(0, 10),
        kind: "resign",
        title: "Resignation withdrawn",
        description: "Resignation cancelled; employment continues.",
        tone: "neutral",
      });
      continue;
    }
    ev.push({
      id: r.id,
      date: r.submittedAt.slice(0, 10),
      kind: "resign",
      title:
        r.status === "pending"
          ? "Resignation submitted (waiting approval)"
          : r.status === "approved"
            ? "Resignation approved"
            : "Resignation rejected",
      description: `Last working date ${fmtDate(r.lastDay)}. ${reasonByKey(r.reasonKey).label}.`,
      tone: "warning",
      href: `/employees/offboarding?open=${r.id}`,
    });
    if (r.status === "approved" && r.lastDay < day(0))
      ev.push({
        id: `${r.id}-left`,
        date: r.lastDay,
        kind: "resign",
        title: "Left the company",
        description: r.note || reasonByKey(r.reasonKey).label,
        tone: "neutral",
      });
  }
  for (const d of dataChanges.filter((x) => x.employeeId === e.id && x.status === "approved")) {
    ev.push({
      id: d.id,
      date: d.submittedAt.slice(0, 10),
      kind: "data",
      title: `${d.kind} updated via ESS`,
      description: d.changes.map((c) => `${c.label}: ${c.to}`).join(", "),
      tone: "neutral",
    });
  }
  return ev.sort((a, b) => b.date.localeCompare(a.date));
}

function describeTransfer(t: TransferRecord): string {
  const parts: string[] = [];
  const f = t.from;
  const to = t.to;
  if (f.positionId !== to.positionId)
    parts.push(`${positionById(f.positionId)?.name} → ${positionById(to.positionId)?.name}`);
  if (f.entityId !== to.entityId)
    parts.push(`${entityById(f.entityId)?.code} → ${entityById(to.entityId)?.code}`);
  if (f.branchId !== to.branchId)
    parts.push(`${branchById(f.branchId)?.name} → ${branchById(to.branchId)?.name}`);
  if (f.departmentId !== to.departmentId)
    parts.push(
      `${departmentById(f.departmentId)?.name} → ${departmentById(to.departmentId)?.name}`,
    );
  if (f.status !== to.status) parts.push(`${f.status} → ${to.status}`);
  else if (f.contractEnd !== to.contractEnd && to.contractEnd)
    parts.push(`Contract extended to ${to.contractEnd}`);
  return parts.join("; ") || t.reason;
}

/** Career timeline for one employee, newest first. */
export function employeeHistory(id: string): Promise<HistoryEvent[]> {
  return mockRequest(() => historyOf(must(employeeById(id), "Employee")));
}

// ── Transfers ─────────────────────────────────────────────────────────────

export function listTransfers(): Promise<TransferRecord[]> {
  return mockRequest(() => {
    applyDue();
    return [...transfers].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  });
}

export interface NewTransferInput {
  employeeId: string;
  type: TransferType;
  effectiveDate: string;
  to: Placement;
  reason: string;
  requireApproval: boolean;
  createdById: string;
}

export function approvalChain(employeeId: string): string[] {
  const e = employeeById(employeeId);
  if (!e) return [];
  return [
    ...new Set(
      [managerOf(e)?.id, people.hcManager().id].filter((x): x is string => !!x && x !== e.id),
    ),
  ];
}

/** Who approves a transfer for this employee (one step, the Super Admin). */
export function transferApproversFor(employeeId: string): string[] {
  const e = employeeById(employeeId);
  return e ? transferApprovers(e) : [];
}

/** A Super Admin's own transfer needs no approval from themself. */
export function createdBySuperAdmin(employeeId: string): boolean {
  return accounts.some((a) => a.employeeId === employeeId && a.role === "super-admin");
}

export function createTransfer(input: NewTransferInput): Promise<TransferRecord> {
  return mockRequest(() => {
    const e = must(employeeById(input.employeeId), "Employee");
    if (!e.active) fail("This employee is no longer active.");
    if (!input.effectiveDate) fail("Choose an effective date.");
    if (transfers.some((t) => t.employeeId === e.id && t.status === "pending"))
      fail(`${e.fullName} already has a transfer waiting for approval.`);
    const from = placementOf(e);
    const to = { ...input.to };
    const br = must(branchById(to.branchId), "Site");
    to.entityId = br.entityId;
    if (to.status !== "Permanent" && !to.contractEnd)
      fail("Set the end date for the new contract or probation.");
    if (to.status === "Permanent") to.contractEnd = null;
    if (to.basicSalary < br.umk) fail(`Basic salary can't be below the ${br.city} UMK.`);
    if (JSON.stringify(from) === JSON.stringify(to)) fail("Change at least one field.");
    const chain = transferApprovers(e);
    const now = new Date().toISOString();
    const needsApproval = input.requireApproval && !createdBySuperAdmin(input.createdById);
    const t: TransferRecord = {
      id: newId("trf"),
      number: nextNumber("TRF", 300),
      employeeId: e.id,
      type: input.type,
      effectiveDate: input.effectiveDate,
      from,
      to,
      reason: input.reason.trim(),
      createdById: input.createdById,
      createdAt: now,
      status: needsApproval ? "pending" : "approved",
      steps: needsApproval
        ? chain.map((approverId) => ({ approverId, status: "waiting" as const }))
        : [
            {
              approverId: input.createdById,
              status: "approved",
              actedAt: now,
              note: createdBySuperAdmin(input.createdById)
                ? "Created by Super Admin, approved on creation"
                : "Recorded by HR without approval",
            },
          ],
      applied: false,
      appliedAt: null,
    };
    transfers.push(t);
    if (t.status === "approved" && t.effectiveDate <= day(0)) applyTransfer(t);
    return t;
  }, 300);
}

export function cancelTransfer(id: string, reason: string): Promise<void> {
  return mockRequest(() => {
    const t = must(
      transfers.find((x) => x.id === id),
      "Transfer",
    );
    if (t.applied) fail("This transfer is already in effect. Create a new transfer to reverse it.");
    if (t.status !== "pending" && t.status !== "approved")
      fail("Only pending or scheduled transfers can be cancelled.");
    t.status = "cancelled";
    t.steps = t.steps.map((s) =>
      s.status === "waiting"
        ? {
            ...s,
            status: "cancelled",
            actedAt: new Date().toISOString(),
            note: reason || undefined,
          }
        : s,
    );
  });
}

// ── Contract and probation events ─────────────────────────────────────────

export interface ContractEvent {
  employeeId: string;
  kind: "Contract" | "Probation" | "Internship";
  endDate: string;
  daysLeft: number;
  /** Months of PKWT service so far (contract staff). */
  pkwtMonths: number;
  /** A status-change transfer is already scheduled or pending. */
  actionTaken: string | null;
}

function contractEventsSync(days: number, entityIds?: string[]): ContractEvent[] {
  const out: ContractEvent[] = [];
  for (const e of employees) {
    if (!e.active || e.resignDate || !inScope(e, entityIds)) continue;
    const end =
      e.status === "Probation"
        ? e.probationEnd
        : e.status === "Contract" || e.status === "Internship"
          ? e.contractEnd
          : null;
    if (!end) continue;
    const left = daysUntil(end);
    if (left < 0 || left > days) continue;
    const pending = transfers.find(
      (t) =>
        t.employeeId === e.id && !t.applied && (t.status === "pending" || t.status === "approved"),
    );
    out.push({
      employeeId: e.id,
      kind: e.status as ContractEvent["kind"],
      endDate: end,
      daysLeft: left,
      pkwtMonths: e.status === "Contract" ? Math.round(daysSince(e.joinDate) / 30.4) : 0,
      actionTaken: pending
        ? `${pending.type} ${pending.status === "pending" ? "waiting approval" : "scheduled"}`
        : null,
    });
  }
  return out.sort((a, b) => a.daysLeft - b.daysLeft);
}

/** Contracts, probations and internships ending within `days`. */
export function contractEvents(days = 30, entityIds?: string[]): Promise<ContractEvent[]> {
  return mockRequest(() => contractEventsSync(days, entityIds));
}

function addMonths(d: string, months: number) {
  const x = parseYmd(d);
  x.setMonth(x.getMonth() + months);
  return ymd(x);
}

/** Renew a contract (PKWT) or extend an internship, recorded as a status change transfer. */
export function renewContract(
  employeeId: string,
  months: number,
  byId: string,
): Promise<TransferRecord> {
  return mockRequest(() => {
    const e = must(employeeById(employeeId), "Employee");
    const end = e.contractEnd ?? e.probationEnd;
    if (!end) fail("This employee has no contract end date.");
    if (e.status === "Internship" && addMonths(end, months) > addMonths(e.joinDate, 12))
      fail("An internship can last at most a year. Offer a contract or permanent role instead.");
    if (daysSince(e.joinDate) + months * 30 > 365 * 5)
      fail("PKWT can't exceed 5 years in total. Convert to permanent instead.");
    const from = placementOf(e);
    const t: TransferRecord = {
      id: newId("trf"),
      number: nextNumber("TRF", 300),
      employeeId,
      type: "Status change",
      effectiveDate: ymd(addDays(parseYmd(end), 1)),
      from,
      to: {
        ...from,
        status: e.status === "Probation" ? "Contract" : e.status,
        contractEnd: addMonths(end, months),
      },
      reason:
        e.status === "Internship"
          ? `Internship extended for ${months} months`
          : `Contract renewed for ${months} months`,
      createdById: byId,
      createdAt: new Date().toISOString(),
      status: "approved",
      steps: [{ approverId: byId, status: "approved", actedAt: new Date().toISOString() }],
      applied: false,
      appliedAt: null,
    };
    transfers.push(t);
    applyTransfer(t);
    return t;
  });
}

/** Confirm a probation or contract employee as permanent (PKWTT). */
export function makePermanent(
  employeeId: string,
  effectiveDate: string,
  byId: string,
): Promise<TransferRecord> {
  return mockRequest(() => {
    const e = must(employeeById(employeeId), "Employee");
    if (e.status === "Permanent") fail("This employee is already permanent.");
    const from = placementOf(e);
    const t: TransferRecord = {
      id: newId("trf"),
      number: nextNumber("TRF", 300),
      employeeId,
      type: "Status change",
      effectiveDate,
      from,
      to: { ...from, status: "Permanent", contractEnd: null },
      reason: e.status === "Probation" ? "Passed probation evaluation" : "Converted to PKWTT",
      createdById: byId,
      createdAt: new Date().toISOString(),
      status: "approved",
      steps: [{ approverId: byId, status: "approved", actedAt: new Date().toISOString() }],
      applied: false,
      appliedAt: null,
    };
    transfers.push(t);
    if (effectiveDate <= day(0)) applyTransfer(t);
    return t;
  });
}

// ── Reprimands ────────────────────────────────────────────────────────────

export interface ReprimandRow extends Reprimand {
  status: "Active" | "Expired" | "Cancelled";
}

export function listReprimands(employeeId?: string): Promise<ReprimandRow[]> {
  return mockRequest(() =>
    reprimands
      .filter((r) => !employeeId || r.employeeId === employeeId)
      .map((r) => ({ ...r, status: reprimandStatus(r) }))
      .sort((a, b) => b.effectiveDate.localeCompare(a.effectiveDate)),
  );
}

export function createReprimand(input: {
  employeeId: string;
  type: ReprimandType;
  reason: string;
  notes: string;
  effectiveDate: string;
  endDate: string;
  issuedById: string;
}): Promise<Reprimand> {
  return mockRequest(() => {
    must(employeeById(input.employeeId), "Employee");
    if (!input.reason.trim()) fail("Describe the violation.");
    if (!input.effectiveDate || !input.endDate) fail("Set the effective and end dates.");
    if (input.endDate <= input.effectiveDate) fail("End date must be after the effective date.");
    const r: Reprimand = {
      id: newId("sp"),
      number: nextNumber(input.type === "Verbal warning" ? "VW" : input.type, 30),
      employeeId: input.employeeId,
      type: input.type,
      reason: input.reason.trim(),
      notes: input.notes.trim(),
      effectiveDate: input.effectiveDate,
      endDate: input.endDate,
      issuedById: input.issuedById,
      issuedAt: new Date().toISOString(),
      cancelled: false,
    };
    reprimands.push(r);
    return r;
  });
}

export function cancelReprimand(id: string, reason: string): Promise<void> {
  return mockRequest(() => {
    const r = must(
      reprimands.find((x) => x.id === id),
      "Reprimand",
    );
    if (reprimandStatus(r) !== "Active") fail("Only active reprimands can be cancelled.");
    if (!reason.trim()) fail("Give a reason for cancelling.");
    r.cancelled = true;
    r.cancelledReason = reason.trim();
  });
}

export function suggestedReprimandType(employeeId: string): ReprimandType {
  const active = reprimands
    .filter((r) => r.employeeId === employeeId && reprimandStatus(r) === "Active")
    .map((r) => r.type);
  if (active.includes("SP2") || active.includes("SP3")) return "SP3";
  if (active.includes("SP1")) return "SP2";
  if (active.includes("Verbal warning")) return "SP1";
  return "Verbal warning";
}

// ── Onboarding ────────────────────────────────────────────────────────────

export interface OnboardingRow extends Onboarding {
  progress: number;
  overdue: number;
}

export function listOnboarding(): Promise<{ plans: OnboardingRow[] }> {
  return mockRequest(() => {
    const plans = onboardings.map((o) => {
      const done = o.tasks.filter((t) => t.status === "Done").length;
      return {
        ...o,
        progress: o.tasks.length ? Math.round((done / o.tasks.length) * 100) : 0,
        overdue:
          o.status === "Completed"
            ? 0
            : o.tasks.filter((t) => t.status !== "Done" && t.dueDate < day(0)).length,
      };
    });
    return { plans };
  });
}

export function startOnboarding(id: string): Promise<void> {
  return mockRequest(() => {
    const o = must(
      onboardings.find((x) => x.id === id),
      "Onboarding",
    );
    if (o.status !== "Not started") fail("Onboarding has already started.");
    o.status = "In progress";
    o.startedAt = new Date().toISOString();
  });
}

export function setOnboardingTaskStatus(
  id: string,
  taskId: string,
  status: TaskStatus,
): Promise<void> {
  return mockRequest(() => {
    const o = must(
      onboardings.find((x) => x.id === id),
      "Onboarding",
    );
    const t = must(
      o.tasks.find((x) => x.id === taskId),
      "Task",
    );
    if (o.status === "Completed") fail("This onboarding is completed.");
    if (o.status === "Not started") {
      o.status = "In progress";
      o.startedAt = new Date().toISOString();
    }
    t.status = status;
    t.doneAt = status === "Done" ? new Date().toISOString() : null;
  });
}

export function addOnboardingTask(
  id: string,
  task: { title: string; category: string; assigneeId: string; dueDate: string },
): Promise<void> {
  return mockRequest(() => {
    const o = must(
      onboardings.find((x) => x.id === id),
      "Onboarding",
    );
    if (!task.title.trim()) fail("Task name is required.");
    if (!task.dueDate) fail("Set a due date.");
    o.tasks.push({
      ...task,
      title: task.title.trim(),
      id: newId("tsk"),
      status: "To do",
      doneAt: null,
    });
  });
}

export function removeOnboardingTask(id: string, taskId: string): Promise<void> {
  return mockRequest(() => {
    const o = must(
      onboardings.find((x) => x.id === id),
      "Onboarding",
    );
    if (o.status !== "Not started") fail("Tasks can only be removed before onboarding starts.");
    o.tasks = o.tasks.filter((t) => t.id !== taskId);
  });
}

export function completeOnboarding(id: string): Promise<void> {
  return mockRequest(() => {
    const o = must(
      onboardings.find((x) => x.id === id),
      "Onboarding",
    );
    if (o.tasks.some((t) => t.status !== "Done"))
      fail("Finish every task before completing onboarding.");
    o.status = "Completed";
    o.completedAt = new Date().toISOString();
  });
}

// ── Resignations and offboarding ──────────────────────────────────────────

export interface ResignationRow extends Resignation {
  severance: SeveranceResult;
}

function severanceFor(r: Resignation): SeveranceResult {
  const e = employeeById(r.employeeId)!;
  let contractStart: string | null = null;
  if (r.reasonKey === "pkwt-end" && e.contractEnd) {
    const s = parseYmd(e.contractEnd);
    s.setFullYear(s.getFullYear() - 1);
    contractStart = ymd(s) < e.joinDate ? e.joinDate : ymd(s);
  }
  return calculateSeverance({
    monthlyWage: e.basicSalary,
    joinDate: e.joinDate,
    lastDay: r.lastDay,
    reasonKey: r.reasonKey,
    leaveBalance: r.leaveBalance,
    contractStart,
    intern: e.status === "Internship",
  });
}

export function listResignations(): Promise<ResignationRow[]> {
  return mockRequest(() => {
    applyDue();
    return resignations
      .map((r) => ({ ...r, severance: severanceFor(r) }))
      .sort((a, b) => b.submittedAt.localeCompare(a.submittedAt));
  });
}

/** Leave balance estimate used when HR starts a resignation. */
export function estimatedLeaveBalance(employeeId: string): number {
  const e = employeeById(employeeId);
  if (!e) return 0;
  return rngFor(e.id, 31).int(0, 10);
}

export function previewSeverance(
  employeeId: string,
  reasonKey: string,
  lastDay: string,
  leaveBalance: number,
): SeveranceResult | null {
  const e = employeeById(employeeId);
  if (!e || !lastDay) return null;
  return severanceFor({ employeeId, reasonKey, lastDay, leaveBalance } as Resignation);
}

export function submitResignation(input: {
  employeeId: string;
  lastDay: string;
  reasonKey: string;
  note: string;
  leaveBalance: number;
  payPeriod: "This period" | "Next period";
  setOffboarding: boolean;
  byId: string;
}): Promise<Resignation> {
  return mockRequest(() => {
    const e = must(employeeById(input.employeeId), "Employee");
    if (!e.active) fail("This employee is no longer active.");
    if (!input.lastDay) fail("Choose the last working date.");
    if (e.resignDate || resignations.some((r) => r.employeeId === e.id && r.status === "pending")) {
      fail(`${e.fullName} already has a resignation in process.`);
    }
    const id = newId("rsg");
    const now = new Date().toISOString();
    const r: Resignation = {
      id,
      number: nextNumber("RSG", 30),
      employeeId: e.id,
      submittedAt: now,
      lastDay: input.lastDay,
      reasonKey: input.reasonKey,
      note: input.note.trim(),
      status: "approved",
      steps: [{ approverId: input.byId, status: "approved", actedAt: now, note: "Recorded by HR" }],
      source: "HR",
      payPeriod: input.payPeriod,
      leaveBalance: input.leaveBalance,
      offboarding: input.setOffboarding
        ? {
            status: "Ready to offboard",
            startedAt: null,
            completedAt: null,
            tasks: offboardingTasks(e, input.lastDay, id),
          }
        : null,
    };
    resignations.push(r);
    e.resignDate = input.lastDay;
    e.resignReason = input.note.trim() || reasonByKey(input.reasonKey).label;
    if (input.lastDay < day(0)) e.active = false;
    // Pending transfers no longer make sense.
    transfers
      .filter((t) => t.employeeId === e.id && t.status === "pending")
      .forEach((t) => (t.status = "cancelled"));
    return r;
  }, 300);
}

export function setOffboarding(resignationId: string): Promise<void> {
  return mockRequest(() => {
    const r = must(
      resignations.find((x) => x.id === resignationId),
      "Resignation",
    );
    const e = must(employeeById(r.employeeId), "Employee");
    if (r.offboarding) fail("Offboarding is already set up.");
    r.offboarding = {
      status: "Ready to offboard",
      startedAt: null,
      completedAt: null,
      tasks: offboardingTasks(e, r.lastDay, r.id),
    };
  });
}

export function startOffboarding(resignationId: string): Promise<void> {
  return mockRequest(() => {
    const r = must(
      resignations.find((x) => x.id === resignationId),
      "Resignation",
    );
    if (!r.offboarding || r.offboarding.status !== "Ready to offboard")
      fail("Offboarding can't be started.");
    r.offboarding.status = "In progress";
    r.offboarding.startedAt = new Date().toISOString();
  });
}

export function setOffboardingTaskStatus(
  resignationId: string,
  taskId: string,
  status: TaskStatus,
): Promise<void> {
  return mockRequest(() => {
    const r = must(
      resignations.find((x) => x.id === resignationId),
      "Resignation",
    );
    const o = r.offboarding;
    if (!o) fail("Offboarding isn't set up.");
    if (o.status === "Completed" || o.status === "Cancelled") fail("This offboarding is closed.");
    if (o.status === "Ready to offboard") {
      o.status = "In progress";
      o.startedAt = new Date().toISOString();
    }
    const t = must(
      o.tasks.find((x) => x.id === taskId),
      "Task",
    );
    t.status = status;
    t.doneAt = status === "Done" ? new Date().toISOString() : null;
  });
}

export function addOffboardingTask(
  resignationId: string,
  task: { title: string; category: string; assigneeId: string; dueDate: string },
): Promise<void> {
  return mockRequest(() => {
    const r = must(
      resignations.find((x) => x.id === resignationId),
      "Resignation",
    );
    if (!r.offboarding) fail("Offboarding isn't set up.");
    if (!task.title.trim()) fail("Task name is required.");
    r.offboarding.tasks.push({
      ...task,
      title: task.title.trim(),
      id: newId("tsk"),
      status: "To do",
      doneAt: null,
    });
  });
}

export function completeOffboarding(resignationId: string): Promise<void> {
  return mockRequest(() => {
    const r = must(
      resignations.find((x) => x.id === resignationId),
      "Resignation",
    );
    if (!r.offboarding) fail("Offboarding isn't set up.");
    if (r.offboarding.tasks.some((t) => t.status !== "Done"))
      fail("Finish every task before completing offboarding.");
    r.offboarding.status = "Completed";
    r.offboarding.completedAt = new Date().toISOString();
    essStatus.set(r.employeeId, "Not invited");
  });
}

export function cancelResignation(resignationId: string, reason: string): Promise<void> {
  return mockRequest(() => {
    const r = must(
      resignations.find((x) => x.id === resignationId),
      "Resignation",
    );
    const e = must(employeeById(r.employeeId), "Employee");
    if (r.offboarding?.status === "Completed")
      fail("Offboarding is completed. Rehire the employee instead.");
    if (r.status === "pending") {
      r.status = "cancelled";
      r.steps = r.steps.map((s) => (s.status === "waiting" ? { ...s, status: "cancelled" } : s));
    } else {
      r.offboarding = r.offboarding
        ? { ...r.offboarding, status: "Cancelled" }
        : { status: "Cancelled", startedAt: null, completedAt: null, tasks: [] };
    }
    r.note = reason ? `${r.note} (withdrawn: ${reason})` : r.note;
    e.resignDate = null;
    e.resignReason = null;
    e.active = true;
  });
}

// ── Manpower planning ─────────────────────────────────────────────────────

export interface MppRow extends MppPlan {
  actual: number;
  /** Annualised payroll run-rate (basic × 13). */
  actualCost: number;
  openRequests: number;
  approvedOpen: number;
}

export function listManpowerPlan(year: number): Promise<MppRow[]> {
  return mockRequest(() =>
    mppPlans
      .filter((p) => p.year === year)
      .map((p) => {
        const members = employees.filter(
          (e) => e.active && e.branchId === p.branchId && e.departmentId === p.departmentId,
        );
        const reqs = mppRequests.filter(
          (r) => r.branchId === p.branchId && r.departmentId === p.departmentId,
        );
        return {
          ...p,
          actual: members.length,
          actualCost: members.reduce((s, e) => s + e.basicSalary * 13, 0),
          openRequests: reqs
            .filter((r) => r.status === "pending")
            .reduce((s, r) => s + r.headcount, 0),
          approvedOpen: reqs
            .filter((r) => r.status === "approved" && r.hiringStatus !== "Filled")
            .reduce((s, r) => s + (r.headcount - r.filled), 0),
        };
      }),
  );
}

export function updatePlan(
  id: string,
  patch: { planned: number; budget: number; note: string },
): Promise<void> {
  return mockRequest(() => {
    const p = must(
      mppPlans.find((x) => x.id === id),
      "Plan",
    );
    if (!Number.isFinite(patch.planned) || patch.planned < 0)
      fail("Planned headcount can't be negative.");
    if (!Number.isFinite(patch.budget) || patch.budget < 0) fail("Budget can't be negative.");
    Object.assign(p, patch);
  });
}

export function listMppRequests(): Promise<MppRequest[]> {
  return mockRequest(() =>
    [...mppRequests].sort((a, b) => b.submittedAt.localeCompare(a.submittedAt)),
  );
}

export function createMppRequest(input: {
  type: MppRequest["type"];
  positionId: string;
  branchId: string;
  employmentStatus: EmploymentStatus;
  headcount: number;
  startMonth: string;
  replacedEmployeeId: string | null;
  justification: string;
  requesterId: string;
}): Promise<MppRequest> {
  return mockRequest(() => {
    const pos = must(positionById(input.positionId), "Job position");
    const br = must(branchById(input.branchId), "Site");
    if (input.headcount < 1) fail("Request at least 1 headcount.");
    if (input.type === "Replacement" && !input.replacedEmployeeId)
      fail("Choose the employee being replaced.");
    if (!input.justification.trim()) fail("Add a justification for the approvers.");
    const requester = must(employeeById(input.requesterId), "Requester");
    const chain = [
      ...new Set([
        people.hcManager().id,
        br.entityId === "ent-sbp" ? people.ceo().id : people.dirOps().id,
      ]),
    ].filter((id) => id !== requester.id);
    const r: MppRequest = {
      ...input,
      id: newId("mpr"),
      number: nextNumber("MPP", 40),
      entityId: br.entityId,
      departmentId: pos.departmentId,
      levelId: pos.levelId,
      justification: input.justification.trim(),
      submittedAt: new Date().toISOString(),
      status: "pending",
      steps: chain.map((approverId): InboxStep => ({ approverId, status: "waiting" })),
      hiringStatus: "Hiring not started",
      filled: 0,
    };
    mppRequests.push(r);
    return r;
  });
}

export function cancelMppRequest(id: string): Promise<void> {
  return mockRequest(() => {
    const r = must(
      mppRequests.find((x) => x.id === id),
      "Request",
    );
    if (r.status !== "pending") fail("Only requests waiting for approval can be cancelled.");
    r.status = "cancelled";
    r.steps = r.steps.map((s) =>
      s.status === "waiting" ? { ...s, status: "cancelled", actedAt: new Date().toISOString() } : s,
    );
  });
}

export function setHiringStatus(id: string, status: MppRequest["hiringStatus"]): Promise<void> {
  return mockRequest(() => {
    const r = must(
      mppRequests.find((x) => x.id === id),
      "Request",
    );
    if (r.status !== "approved") fail("Only approved requests can start hiring.");
    r.hiringStatus = status;
    if (status === "Filled") r.filled = r.headcount;
  });
}

// ── Headcount requests, as Recruitment sees them ──────────────────────────
// Recruitment links a run to an approved request and counts its hires here.
// These are synchronous because they run inside Recruitment's own requests.

export interface MppLink {
  id: string;
  number: string;
  positionId: string;
  branchId: string;
  headcount: number;
  filled: number;
  hiringStatus: MppRequest["hiringStatus"];
}

/** The approved request a recruitment run hires for, or null. */
export function mppLinkOf(id: string | null | undefined): MppLink | null {
  const r = id ? mppRequests.find((x) => x.id === id && x.status === "approved") : undefined;
  if (!r) return null;
  const { number, positionId, branchId, headcount, filled, hiringStatus } = r;
  return { id: r.id, number, positionId, branchId, headcount, filled, hiringStatus };
}

/** A recruitment run was opened for this request: hiring has started. */
export function startMppHiring(id: string): void {
  const r = must(
    mppRequests.find((x) => x.id === id),
    "Headcount request",
  );
  if (r.status !== "approved") fail("Only approved headcount requests can be recruited for.");
  if (r.hiringStatus === "Filled") fail(`${r.number} is already filled.`);
  r.hiringStatus = "Hiring";
}

/** A hire from a linked run joined SBP People. At the requested number, the request is filled. */
export function recordMppHire(id: string): void {
  const r = mppRequests.find((x) => x.id === id);
  if (!r || r.status !== "approved" || r.hiringStatus === "Filled") return;
  r.filled = Math.min(r.headcount, r.filled + 1);
  r.hiringStatus = r.filled >= r.headcount ? "Filled" : "Hiring";
}

// ── Read helpers for other modules ────────────────────────────────────────

export interface BirthdayRow {
  employeeId: string;
  date: string;
  /** Day of the month. */
  day: number;
  age: number;
  isToday: boolean;
}

/** Active employees with a birthday this month, by day. */
export function birthdaysThisMonth(entityIds?: string[]): Promise<BirthdayRow[]> {
  return mockRequest(() => {
    const t = today();
    return employees
      .filter(
        (e) =>
          e.active && inScope(e, entityIds) && parseYmd(e.birthDate).getMonth() === t.getMonth(),
      )
      .map((e) => {
        const b = parseYmd(e.birthDate);
        const date = ymd(new Date(t.getFullYear(), b.getMonth(), b.getDate()));
        return {
          employeeId: e.id,
          date,
          day: b.getDate(),
          age: t.getFullYear() - b.getFullYear(),
          isToday: b.getDate() === t.getDate(),
        };
      })
      .sort((a, b) => a.day - b.day);
  });
}

/** Employees who joined in the last `days` days, newest first. */
export function newJoiners(days = 30, entityIds?: string[]): Promise<Employee[]> {
  return mockRequest(() =>
    employees
      .filter(
        (e) =>
          e.active &&
          inScope(e, entityIds) &&
          daysSince(e.joinDate) >= 0 &&
          daysSince(e.joinDate) <= days,
      )
      .sort((a, b) => b.joinDate.localeCompare(a.joinDate)),
  );
}

export interface HeadcountSummary {
  total: number;
  newThisMonth: number;
  leavingSoon: number;
  leftLast12Months: number;
  byEntity: { id: string; label: string; count: number }[];
  byBranch: { id: string; label: string; count: number }[];
  byDepartment: { id: string; label: string; count: number }[];
  byStatus: { label: EmploymentStatus; count: number }[];
  byGender: { label: string; count: number }[];
  byLevel: { id: string; label: string; count: number }[];
}

function count<T extends string>(rows: Employee[], key: (e: Employee) => T) {
  const m = new Map<T, number>();
  rows.forEach((e) => m.set(key(e), (m.get(key(e)) ?? 0) + 1));
  return m;
}

export function headcountSummarySync(entityIds?: string[]): HeadcountSummary {
  const act = employees.filter((e) => e.active && inScope(e, entityIds));
  const monthStart = ymd(new Date(today().getFullYear(), today().getMonth(), 1));
  const ent = count(act, (e) => e.entityId);
  const br = count(act, (e) => e.branchId);
  const dep = count(act, (e) => e.departmentId);
  const st = count(act, (e) => e.status);
  const gen = count(act, (e) => e.gender);
  const lv = count(act, (e) => e.levelId);
  return {
    total: act.length,
    newThisMonth: act.filter((e) => e.joinDate >= monthStart && e.joinDate <= day(0)).length,
    leavingSoon: act.filter((e) => e.resignDate && e.resignDate >= day(0)).length,
    leftLast12Months: employees.filter(
      (e) => !e.active && inScope(e, entityIds) && e.resignDate && daysSince(e.resignDate) <= 365,
    ).length,
    byEntity: [...ent].map(([id, c]) => ({ id, label: entityById(id)?.code ?? id, count: c })),
    byBranch: [...br]
      .map(([id, c]) => ({ id, label: branchById(id)?.name ?? id, count: c }))
      .sort((a, b) => b.count - a.count),
    byDepartment: [...dep]
      .map(([id, c]) => ({ id, label: departmentById(id)?.name ?? id, count: c }))
      .sort((a, b) => b.count - a.count),
    byStatus: [...st].map(([label, c]) => ({ label, count: c })),
    byGender: [...gen].map(([label, c]) => ({ label, count: c })),
    byLevel: [...lv]
      .map(([id, c]) => ({
        id,
        label: levelById(id)?.name ?? id,
        count: c,
        rank: levelById(id)?.rank ?? 0,
      }))
      .sort((a, b) => a.rank - b.rank)
      .map(({ rank: _r, ...x }) => x),
  };
}

/** Active headcount broken down by company, site, department, status, gender and level. */
export function headcountSummary(entityIds?: string[]): Promise<HeadcountSummary> {
  return mockRequest(() => headcountSummarySync(entityIds));
}

/** Pending items count per employees approval queue, for badges. */
export function employeesPendingCounts(): Promise<{
  transfers: number;
  resignations: number;
  mpp: number;
  dataChanges: number;
}> {
  return mockRequest(() => ({
    transfers: transfers.filter((t) => t.status === "pending").length,
    resignations: resignations.filter((r) => r.status === "pending").length,
    mpp: mppRequests.filter((r) => r.status === "pending").length,
    dataChanges: dataChanges.filter((d) => d.status === "pending").length,
  }));
}

export { jobPositions, branches, SCHEDULES, rankOf, at };

// ── Home: workforce widgets and my tasks ─────────────────────────────────

export interface WorkforceBreakdown {
  total: number;
  byStatus: { label: EmploymentStatus; count: number }[];
  byTenure: { label: string; count: number }[];
  byLevel: { id: string; label: string; count: number }[];
  byGender: { label: string; count: number }[];
}

const TENURE: { label: string; under: number }[] = [
  { label: "< 1 yr", under: 1 },
  { label: "1–3 yr", under: 3 },
  { label: "3–5 yr", under: 5 },
  { label: "5–10 yr", under: 10 },
  { label: "> 10 yr", under: Infinity },
];

/** Active employees by status, length of service, job level and gender (Talenta's Home charts). */
export function workforceBreakdown(
  entityIds?: string[],
  filter: { branchId?: string; departmentId?: string } = {},
): Promise<WorkforceBreakdown> {
  const { branchId, departmentId } = filter;
  // A department includes its sub-departments.
  const inDepartment = (id: string) =>
    id === departmentId || departmentById(id)?.parentId === departmentId;
  return mockRequest(() => {
    const act = employees.filter(
      (e) =>
        e.active &&
        inScope(e, entityIds) &&
        (!branchId || e.branchId === branchId) &&
        (!departmentId || inDepartment(e.departmentId)),
    );
    const st = count(act, (e) => e.status);
    const lv = count(act, (e) => e.levelId);
    const years = (e: Employee) => daysSince(e.joinDate) / 365.25;
    return {
      total: act.length,
      byStatus: EMPLOYMENT_STATUSES.map((label) => ({ label, count: st.get(label) ?? 0 })),
      byTenure: TENURE.map((t, i) => ({
        label: t.label,
        count: act.filter((e) => years(e) >= (TENURE[i - 1]?.under ?? 0) && years(e) < t.under)
          .length,
      })),
      byLevel: [...jobLevels]
        .sort((a, b) => a.rank - b.rank)
        .map((l) => ({ id: l.id, label: l.name, count: lv.get(l.id) ?? 0 }))
        .filter((l) => l.count > 0),
      byGender: (["Female", "Male"] as const).map((label) => ({
        label,
        count: act.filter((e) => e.gender === label).length,
      })),
    };
  });
}

export interface MyTask {
  id: string;
  title: string;
  /** "Onboarding" or "Offboarding". */
  kind: "Onboarding" | "Offboarding";
  /** Onboarding plan id or resignation id. */
  parentId: string;
  /** The employee the checklist is for. */
  employeeId: string;
  dueDate: string;
  status: TaskStatus;
}

/** Open onboarding and offboarding checklist tasks assigned to one person, earliest due first. */
export function myTasks(assigneeId: string): Promise<MyTask[]> {
  return mockRequest(() => {
    const out: MyTask[] = [];
    for (const o of onboardings) {
      if (o.status === "Completed") continue;
      for (const t of o.tasks)
        if (t.assigneeId === assigneeId && t.status !== "Done")
          out.push({
            id: t.id,
            title: t.title,
            kind: "Onboarding",
            parentId: o.id,
            employeeId: o.employeeId,
            dueDate: t.dueDate,
            status: t.status,
          });
    }
    for (const r of resignations) {
      const ob = r.offboarding;
      if (!ob || ob.status === "Completed" || ob.status === "Cancelled") continue;
      for (const t of ob.tasks)
        if (t.assigneeId === assigneeId && t.status !== "Done")
          out.push({
            id: t.id,
            title: t.title,
            kind: "Offboarding",
            parentId: r.id,
            employeeId: r.employeeId,
            dueDate: t.dueDate,
            status: t.status,
          });
    }
    return out.sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  });
}

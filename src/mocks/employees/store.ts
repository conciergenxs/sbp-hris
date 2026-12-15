/**
 * Employees module store: transfers, reprimands (SP), onboarding,
 * resignations and offboarding, manpower planning, employee data change
 * requests, documents, family and education records.
 *
 * Seeded deterministically from the shared roster. Mutations change these
 * arrays (and the shared `employees` objects) in place, so state persists
 * for the session.
 */
import { applyDuePtkp, ptkpAdjustments, schedulePtkp } from "@/mocks/employees/ptkp";
import { preJoinerIds } from "@/mocks/employees/prejoiners";
import { recordSalary } from "@/mocks/payroll/salary";
import { createRng, type Rng } from "@/mocks/rng";
import { applyProfilePhoto } from "@/mocks/time/photos";
import { addDays, at, day, dayOfMonth, monthKey, parseYmd, today, ymd } from "@/mocks/dates";
import {
  branchById,
  branches,
  departmentById,
  entities,
  entityById,
  jobPositions,
  levelById,
  positionById,
  type EmploymentStatus,
} from "@/mocks/data/company";
import { employeeById, employees, people, type Employee } from "@/mocks/data/employees";
import type { InboxStatus, InboxStep } from "@/mocks/inbox";

// ── Shared helpers ─────────────────────────────────────────────────────────

export function hashId(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function rngFor(id: string, salt = 0): Rng {
  return createRng(hashId(id) + salt);
}

export const rankOf = (e: Pick<Employee, "levelId">) => levelById(e.levelId)?.rank ?? 9;

/** HR person who handles an employee's site. */
export function hrFor(e: Employee): Employee {
  if (e.branchId === "br-cikupa") return people.hrDadap();
  if (e.branchId === "br-cikarang") return people.hrBtp();
  return people.hcManager();
}

/** GA / admin person who hands out assets at a site. */
export function gaFor(e: Employee): Employee {
  const ga = employees.find(
    (x) => x.active && x.branchId === e.branchId && x.positionId === "pos-ga-staff",
  );
  return ga ?? employees.find((x) => x.positionId === "pos-ga-spv") ?? hrFor(e);
}

export function managerOf(e: Employee): Employee | undefined {
  return employeeById(e.managerId);
}

export function isFixedPerson(e: Employee) {
  return Object.values(people).some((p) => p().id === e.id);
}

const seqs: Record<string, number> = {};
export function nextNumber(kind: string, start = 1): string {
  seqs[kind] = (seqs[kind] ?? start) + 1;
  const t = today();
  return `${kind}/${t.getFullYear()}/${String(t.getMonth() + 1).padStart(2, "0")}/${String(seqs[kind]).padStart(4, "0")}`;
}

function numberAt(kind: string, date: string, n: number) {
  const [y, m] = date.split("-");
  return `${kind}/${y}/${m}/${String(n).padStart(4, "0")}`;
}

// ── Placement snapshots and transfers ─────────────────────────────────────

export interface Placement {
  entityId: string;
  branchId: string;
  departmentId: string;
  positionId: string;
  levelId: string;
  status: EmploymentStatus;
  contractEnd: string | null;
  managerId: string | null;
  basicSalary: number;
}

export function placementOf(e: Employee): Placement {
  return {
    entityId: e.entityId,
    branchId: e.branchId,
    departmentId: e.departmentId,
    positionId: e.positionId,
    levelId: e.levelId,
    status: e.status,
    contractEnd: e.status === "Probation" ? e.probationEnd : e.contractEnd,
    managerId: e.managerId,
    basicSalary: e.basicSalary,
  };
}

export type TransferType =
  "Promotion" | "Mutation" | "Rotation" | "Demotion" | "Status change" | "Entity transfer";
/** Talenta's transfer types. A move to another company is any of these with a new company. */
export const TRANSFER_TYPES: TransferType[] = [
  "Promotion",
  "Mutation",
  "Rotation",
  "Demotion",
  "Status change",
];

export interface TransferRecord {
  id: string;
  number: string;
  employeeId: string;
  type: TransferType;
  effectiveDate: string;
  from: Placement;
  to: Placement;
  reason: string;
  createdById: string;
  createdAt: string;
  status: InboxStatus;
  steps: InboxStep[];
  applied: boolean;
  appliedAt: string | null;
  /** Employee ID before an entity transfer. */
  previousEmployeeId?: string;
}

export const transfers: TransferRecord[] = [];

export function nextEmployeeId(entityId: string): string {
  const prefix = entityById(entityId)?.employeeIdPrefix ?? "SBP";
  const max = employees
    .filter((e) => e.employeeId.startsWith(prefix + "-"))
    .reduce((m, e) => Math.max(m, Number(e.employeeId.split("-")[1]) || 0), 0);
  return `${prefix}-${String(max + 1).padStart(4, "0")}`;
}

/** Writes a transfer's target placement onto the employee. */
export function applyTransfer(t: TransferRecord) {
  const e = employeeById(t.employeeId);
  if (!e || t.applied) return;
  if (t.to.entityId !== e.entityId) {
    t.previousEmployeeId = e.employeeId;
    e.employeeId = nextEmployeeId(t.to.entityId);
  }
  e.entityId = t.to.entityId;
  e.branchId = t.to.branchId;
  e.departmentId = t.to.departmentId;
  e.positionId = t.to.positionId;
  e.levelId = t.to.levelId;
  e.grade = levelById(t.to.levelId)?.grade ?? e.grade;
  e.status = t.to.status;
  e.managerId = t.to.managerId;
  // Through the salary history, so payroll pays the new salary from the transfer month.
  recordSalary({
    employeeId: e.id,
    amount: t.to.basicSalary,
    effectiveMonth: t.effectiveDate.slice(0, 7),
    reason: "Transfer",
    note: `${t.type}, ${t.number}`,
    by: t.createdById,
  });
  if (t.to.status === "Permanent") {
    e.contractEnd = null;
    e.probationEnd = null;
  } else if (t.to.status === "Probation") {
    e.probationEnd = t.to.contractEnd;
    e.contractEnd = null;
  } else {
    e.contractEnd = t.to.contractEnd;
    e.probationEnd = null;
  }
  const br = branchById(e.branchId);
  if (br) e.city = br.city;
  t.applied = true;
  t.appliedAt = new Date().toISOString();
}

// ── Reprimands (SP) ───────────────────────────────────────────────────────

/** A reprimand type name. The four below are seeded; HR can add more in Type settings. */
export type ReprimandType = string;
export const REPRIMAND_TYPES: { type: ReprimandType; months: number; description: string }[] = [
  { type: "Verbal warning", months: 3, description: "Recorded verbal warning (teguran lisan)" },
  { type: "SP1", months: 6, description: "First warning letter" },
  { type: "SP2", months: 6, description: "Second warning letter" },
  { type: "SP3", months: 6, description: "Third and final warning letter" },
];

export interface Reprimand {
  id: string;
  number: string;
  employeeId: string;
  type: ReprimandType;
  reason: string;
  notes: string;
  effectiveDate: string;
  endDate: string;
  issuedById: string;
  issuedAt: string;
  cancelled: boolean;
  cancelledReason?: string;
}

export const reprimands: Reprimand[] = [];

export function reprimandStatus(r: Reprimand): "Active" | "Expired" | "Cancelled" {
  if (r.cancelled) return "Cancelled";
  return r.endDate < day(0) ? "Expired" : "Active";
}

// ── Onboarding ────────────────────────────────────────────────────────────

export type TaskStatus = "To do" | "In progress" | "Done";
export type OnboardingStatus = "Not started" | "In progress" | "Completed";

export interface ChecklistTask {
  id: string;
  title: string;
  category: string;
  assigneeId: string;
  dueDate: string;
  status: TaskStatus;
  doneAt: string | null;
  /** Generated letter for this task (paklaring, contract). */
  documentPath?: string;
}

export interface Onboarding {
  id: string;
  employeeId: string;
  status: OnboardingStatus;
  createdAt: string;
  startedAt: string | null;
  completedAt: string | null;
  tasks: ChecklistTask[];
}

export const onboardings: Onboarding[] = [];

let taskSeq = 1;
const tid = () => `tsk-${taskSeq++}`;

export function onboardingTasks(e: Employee): ChecklistTask[] {
  const hr = hrFor(e);
  const ga = gaFor(e);
  const mgr = managerOf(e) ?? hr;
  const join = e.joinDate;
  const d = (n: number) => ymd(addDays(parseYmd(join), n));
  const office = rankOf(e) <= 7;
  const contractLabel = e.status === "Permanent" || e.status === "Probation" ? "PKWTT" : "PKWT";
  return [
    {
      title: `Sign employment agreement (${contractLabel})`,
      category: "Documents",
      assigneeId: e.id,
      dueDate: d(0),
    },
    {
      title: "Collect KTP, KK, NPWP and diploma copies",
      category: "Documents",
      assigneeId: hr.id,
      dueDate: d(3),
    },
    { title: "Register BPJS Ketenagakerjaan", category: "BPJS", assigneeId: hr.id, dueDate: d(7) },
    {
      title: "Register BPJS Kesehatan (with family members)",
      category: "BPJS",
      assigneeId: hr.id,
      dueDate: d(7),
    },
    {
      title: "Create ESS account and send invitation",
      category: "Accounts",
      assigneeId: hr.id,
      dueDate: d(1),
    },
    {
      title: "Enroll face and fingerprint for attendance",
      category: "Accounts",
      assigneeId: hr.id,
      dueDate: d(1),
    },
    {
      title: office
        ? "Hand over laptop, ID card and access card"
        : "Hand over uniform, ID card and PPE",
      category: "Assets",
      assigneeId: ga.id,
      dueDate: d(2),
    },
    {
      title: office ? "Company orientation" : "Company orientation and K3 safety induction",
      category: "Orientation",
      assigneeId: hr.id,
      dueDate: d(3),
    },
    {
      title: "Team introduction and buddy assignment",
      category: "Orientation",
      assigneeId: mgr.id,
      dueDate: d(5),
    },
    { title: "Set probation goals", category: "Orientation", assigneeId: mgr.id, dueDate: d(14) },
  ].map((t) => ({ ...t, id: tid(), status: "To do" as TaskStatus, doneAt: null }));
}

// ── Resignations and offboarding ──────────────────────────────────────────

export type OffboardingStatus = "Ready to offboard" | "In progress" | "Completed" | "Cancelled";

export interface Resignation {
  id: string;
  number: string;
  employeeId: string;
  submittedAt: string;
  /** Last working day. */
  lastDay: string;
  /** Key of the PP 35/2021 termination reason. */
  reasonKey: string;
  note: string;
  status: InboxStatus;
  steps: InboxStep[];
  source: "ESS" | "HR";
  payPeriod: "This period" | "Next period";
  leaveBalance: number;
  offboarding: {
    status: OffboardingStatus;
    startedAt: string | null;
    completedAt: string | null;
    tasks: ChecklistTask[];
  } | null;
}

export const resignations: Resignation[] = [];

export function offboardingTasks(
  e: Employee,
  lastDay: string,
  resignationId: string,
): ChecklistTask[] {
  const hr = hrFor(e);
  const ga = gaFor(e);
  const mgr = managerOf(e) ?? hr;
  const d = (n: number) => ymd(addDays(parseYmd(lastDay), n));
  return [
    { title: "Exit interview", category: "Interview", assigneeId: hr.id, dueDate: d(-3) },
    {
      title: "Handover of work and documents",
      category: "Handover",
      assigneeId: mgr.id,
      dueDate: d(-1),
    },
    {
      title:
        rankOf(e) <= 7
          ? "Return laptop, ID card and access card"
          : "Return uniform, ID card and PPE",
      category: "Assets",
      assigneeId: ga.id,
      dueDate: d(0),
    },
    {
      title: "Revoke ESS and system access",
      category: "Accounts",
      assigneeId: hr.id,
      dueDate: d(0),
    },
    {
      title: "Final payroll and severance settlement",
      category: "Payroll",
      assigneeId: people.payroll().id,
      dueDate: d(5),
    },
    {
      title: "Deactivate BPJS Ketenagakerjaan and Kesehatan",
      category: "BPJS",
      assigneeId: hr.id,
      dueDate: d(7),
    },
    {
      title: "Issue work certificate (paklaring)",
      category: "Documents",
      assigneeId: hr.id,
      dueDate: d(1),
      documentPath: `/docs/paklaring/${resignationId}`,
    },
  ].map((t) => ({ ...t, id: tid(), status: "To do" as TaskStatus, doneAt: null }));
}

// ── Manpower planning ─────────────────────────────────────────────────────

export interface MppPlan {
  id: string;
  year: number;
  entityId: string;
  branchId: string;
  departmentId: string;
  planned: number;
  /** Annual salary budget (incl. THR), IDR. */
  budget: number;
  note: string;
}

export type HiringStatus = "Hiring not started" | "Hiring" | "Filled";

export interface MppRequest {
  id: string;
  number: string;
  type: "New headcount" | "Replacement";
  positionId: string;
  entityId: string;
  branchId: string;
  departmentId: string;
  levelId: string;
  employmentStatus: EmploymentStatus;
  headcount: number;
  startMonth: string;
  replacedEmployeeId: string | null;
  justification: string;
  requesterId: string;
  submittedAt: string;
  status: InboxStatus;
  steps: InboxStep[];
  hiringStatus: HiringStatus;
  filled: number;
}

export const mppPlans: MppPlan[] = [];
export const mppRequests: MppRequest[] = [];

// ── Employee data change requests (ESS) ───────────────────────────────────

export type DataChangeKind =
  | "Bank account"
  | "Address"
  | "Marital status"
  | "Phone number"
  | "Emergency contact"
  | "Profile photo"
  | "Personal data";

export interface DataChange {
  field: string;
  label: string;
  from: string;
  to: string;
}

export interface DataChangeRequest {
  id: string;
  employeeId: string;
  kind: DataChangeKind;
  changes: DataChange[];
  note: string;
  submittedAt: string;
  status: InboxStatus;
  steps: InboxStep[];
  attachment: string | null;
}

export const dataChanges: DataChangeRequest[] = [];

/** Writes approved changes onto the employee. */
export function applyDataChange(r: DataChangeRequest) {
  const e = employeeById(r.employeeId);
  if (!e) return;
  for (const c of r.changes) {
    switch (c.field) {
      case "bank.name":
        e.bank.name = c.to;
        break;
      case "bank.accountNumber":
        e.bank.accountNumber = c.to;
        break;
      case "bank.accountHolder":
        e.bank.accountHolder = c.to;
        break;
      case "address":
        e.address = c.to;
        break;
      case "city":
        e.city = c.to;
        break;
      case "maritalStatus":
        e.maritalStatus = c.to as Employee["maritalStatus"];
        break;
      case "ptkp":
        // PTKP follows the status on 1 January: schedule it for next tax year.
        schedulePtkp(e.id, c.to as Employee["ptkp"], people.hcManager().id);
        break;
      case "children":
        e.children = Number(c.to) || 0;
        break;
      case "phone":
        e.phone = c.to;
        break;
      case "firstName":
      case "lastName":
        e[c.field] = c.to;
        e.fullName = `${e.firstName} ${e.lastName}`.trim();
        break;
      case "nik":
      case "npwp":
      case "birthPlace":
      case "birthDate":
      case "religion":
      case "bloodType":
      case "bpjsKesehatan":
      case "bpjsKetenagakerjaan":
        e[c.field] = c.to;
        break;
      case "gender":
        e.gender = c.to as Employee["gender"];
        break;
      case "emergencyContact.name":
        e.emergencyContact.name = c.to;
        break;
      case "emergencyContact.relation":
        e.emergencyContact.relation = c.to;
        break;
      case "emergencyContact.phone":
        e.emergencyContact.phone = c.to;
        break;
      case "photo":
        applyProfilePhoto(e.id, r.id);
        break;
    }
  }
}

// ── Documents, family, education, ESS ─────────────────────────────────────

export interface EmployeeDocument {
  id: string;
  employeeId: string;
  category:
    | "Contract"
    | "Decree (SK)"
    | "Identity"
    | "Tax"
    | "Education"
    | "Reprimand"
    | "Certificate"
    | "Other";
  name: string;
  fileName: string;
  uploadedAt: string;
  uploadedById: string;
  size: string;
  path: string;
  generated: boolean;
}

/** Documents added by HR during the session (the generated ones are derived). */
export const uploadedDocuments: EmployeeDocument[] = [];
export const removedDocumentIds = new Set<string>();

export interface FamilyMember {
  id: string;
  name: string;
  relation: "Spouse" | "Child" | "Father" | "Mother" | "Sibling";
  gender: "Male" | "Female";
  birthDate: string;
  nik: string;
  occupation: string;
  bpjsCovered: boolean;
}

export interface EducationRecord {
  id: string;
  level: string;
  institution: string;
  major: string;
  startYear: number;
  endYear: number;
  gpa: string;
}

export interface WorkExperience {
  id: string;
  company: string;
  position: string;
  from: string;
  to: string;
}

const familyStore = new Map<string, FamilyMember[]>();
const educationStore = new Map<string, EducationRecord[]>();
const experienceStore = new Map<string, WorkExperience[]>();

const KID_M = [
  "Rafa",
  "Arka",
  "Kenzo",
  "Raffi",
  "Dafa",
  "Bima",
  "Alif",
  "Zidan",
  "Farel",
  "Gibran",
];
const KID_F = [
  "Aisyah",
  "Nayla",
  "Keisha",
  "Alya",
  "Zahra",
  "Kirana",
  "Salsabila",
  "Naura",
  "Shakila",
  "Aurel",
];
const SPOUSE_M = [
  "Andi",
  "Budi",
  "Dedi",
  "Fajar",
  "Hadi",
  "Rudi",
  "Yusuf",
  "Teguh",
  "Wahyu",
  "Indra",
];
const SPOUSE_F = ["Ani", "Dewi", "Fitri", "Lia", "Maya", "Novi", "Ratna", "Sari", "Wulan", "Yuni"];
const JOBS = [
  "Private employee",
  "Entrepreneur",
  "Teacher",
  "Housewife",
  "Civil servant",
  "Nurse",
  "Self-employed",
];

export function familyOf(e: Employee): FamilyMember[] {
  const hit = familyStore.get(e.id);
  if (hit) return hit;
  const rng = rngFor(e.id, 11);
  const out: FamilyMember[] = [];
  const birthY = parseYmd(e.birthDate).getFullYear();
  if (e.maritalStatus === "Married") {
    const g = e.gender === "Male" ? "Female" : "Male";
    const drawn = `${rng.pick(g === "Male" ? SPOUSE_M : SPOUSE_F)} ${e.lastName || rng.pick(["Hidayat", "Lestari", "Saputra", "Rahayu"])}`;
    const birth = ymd(new Date(birthY + rng.int(-4, 3), rng.int(0, 11), rng.int(1, 28)));
    const nik = `3${rng.digits(15)}`;
    const job = rng.pick(g === "Male" ? JOBS.filter((j) => j !== "Housewife") : JOBS);
    out.push({
      id: `fam-${e.id}-s`,
      // The spouse named as the emergency contact is the same person here.
      name: e.emergencyContact.relation === "Spouse" ? e.emergencyContact.name : drawn,
      relation: "Spouse",
      gender: g,
      birthDate: birth,
      nik,
      occupation: job,
      bpjsCovered: true,
    });
  }
  const kids = e.maritalStatus === "Single" ? 0 : e.children;
  for (let i = 0; i < kids; i++) {
    const g = rng.chance(0.5) ? "Male" : "Female";
    out.push({
      id: `fam-${e.id}-c${i}`,
      name: `${rng.pick(g === "Male" ? KID_M : KID_F)} ${e.lastName || e.firstName}`,
      relation: "Child",
      gender: g,
      birthDate: ymd(
        new Date(
          Math.min(today().getFullYear() - 1, birthY + 25 + i * rng.int(2, 4)),
          rng.int(0, 11),
          rng.int(1, 28),
        ),
      ),
      nik: `3${rng.digits(15)}`,
      occupation: "Student",
      bpjsCovered: i < 3,
    });
  }
  familyStore.set(e.id, out);
  return out;
}

export function educationOf(e: Employee): EducationRecord[] {
  const hit = educationStore.get(e.id);
  if (hit) return hit;
  const rng = rngFor(e.id, 12);
  const birthY = parseYmd(e.birthDate).getFullYear();
  const out: EducationRecord[] = [];
  const lvl = e.education.level;
  const higher = lvl.startsWith("S") || lvl === "D3";
  if (higher) {
    out.push({
      id: `edu-${e.id}-1`,
      level: "SMA",
      institution: `SMA Negeri ${rng.int(1, 40)} ${rng.pick(["Jakarta", "Tangerang", "Bekasi", "Bandung"])}`,
      major: rng.pick(["IPA", "IPS"]),
      startYear: birthY + 15,
      endYear: birthY + 18,
      gpa: "-",
    });
  }
  out.push({
    id: `edu-${e.id}-2`,
    level: lvl === "S2" ? "S1" : lvl,
    institution:
      lvl === "S2"
        ? rng.pick([
            "Universitas Tarumanagara",
            "Universitas Trisakti",
            "Universitas Bina Nusantara",
          ])
        : e.education.institution,
    major: e.education.major,
    startYear: higher ? birthY + 18 : birthY + 15,
    endYear: higher ? birthY + (lvl === "D3" ? 21 : 22) : birthY + 18,
    gpa: higher ? (rng.int(290, 385) / 100).toFixed(2) : "-",
  });
  if (lvl === "S2") {
    out.push({
      id: `edu-${e.id}-3`,
      level: "S2",
      institution: e.education.institution,
      major: rng.pick([
        "Master of Management",
        "Master of Business Administration",
        e.education.major,
      ]),
      startYear: birthY + 27,
      endYear: birthY + 29,
      gpa: (rng.int(330, 395) / 100).toFixed(2),
    });
  }
  educationStore.set(e.id, out);
  return out;
}

/**
 * Someone added in the dashboard has only what HR typed: no family, no work
 * history, and the education from the form (if any).
 */
export function startBackground(e: Employee) {
  familyStore.set(e.id, []);
  experienceStore.set(e.id, []);
  const ed = e.education;
  educationStore.set(
    e.id,
    ed.institution.trim()
      ? [
          {
            id: `edu-${e.id}-1`,
            level: ed.level,
            institution: ed.institution.trim(),
            major: ed.major.trim(),
            startYear: 0,
            endYear: 0,
            gpa: "-",
          },
        ]
      : [],
  );
}

const PRIOR = [
  "PT Mitra Busana Indah",
  "PT Cahaya Aksesori Mandiri",
  "PT Sinar Garmen Abadi",
  "CV Mutiara Kreasi",
  "PT Gemilang Retail Nusantara",
  "PT Logistik Prima Jaya",
  "PT Duta Plastik Utama",
  "Toko Makmur Jaya",
];

export function experienceOf(e: Employee): WorkExperience[] {
  const hit = experienceStore.get(e.id);
  if (hit) return hit;
  const rng = rngFor(e.id, 13);
  const out: WorkExperience[] = [];
  const n = rankOf(e) <= 5 ? rng.int(1, 2) : rng.int(0, 1);
  let end = addDays(parseYmd(e.joinDate), -rng.int(10, 60));
  for (let i = 0; i < n; i++) {
    const start = addDays(end, -rng.int(400, 1400));
    if (start.getFullYear() < parseYmd(e.birthDate).getFullYear() + 19) break;
    out.push({
      id: `exp-${e.id}-${i}`,
      company: rng.pick(PRIOR),
      position:
        positionById(e.positionId)?.name.replace(/Manager|Director/, "Supervisor") ?? "Staff",
      from: ymd(start).slice(0, 7),
      to: ymd(end).slice(0, 7),
    });
    end = addDays(start, -rng.int(10, 90));
  }
  experienceStore.set(e.id, out);
  return out;
}

export type EssStatus = "Active" | "Invited" | "Not invited";
export const essStatus = new Map<string, EssStatus>();

export function essOf(e: Employee): EssStatus {
  const hit = essStatus.get(e.id);
  if (hit) return hit;
  const r = rngFor(e.id, 14).next();
  const v: EssStatus = !e.active
    ? "Not invited"
    : rankOf(e) <= 7
      ? "Active"
      : r < 0.78
        ? "Active"
        : r < 0.9
          ? "Invited"
          : "Not invited";
  essStatus.set(e.id, v);
  return v;
}

// ── Seed ──────────────────────────────────────────────────────────────────

const rng = createRng(73_01_2026);

function approvedSteps(
  ids: string[],
  daysAgo: number,
  notes: (string | undefined)[] = [],
): InboxStep[] {
  return ids.map((approverId, i) => ({
    approverId,
    status: "approved" as const,
    actedAt: at(-daysAgo + i, 9 + i * 2, 15),
    note: notes[i],
  }));
}

function waitingSteps(ids: string[], approvedFirst = 0, actedDaysAgo = 1): InboxStep[] {
  return ids.map((approverId, i) =>
    i < approvedFirst
      ? { approverId, status: "approved" as const, actedAt: at(-actedDaysAgo, 10, 20) }
      : { approverId, status: "waiting" as const },
  );
}

/**
 * Transfers take one approval: the Super Admin (Human Capital Manager). Their
 * own transfer goes to the President Director instead.
 */
export function transferApprovers(e: Employee): string[] {
  const hc = people.hcManager();
  return [e.id === hc.id ? people.ceo().id : hc.id];
}

const chainFor = transferApprovers;

/** HR Admin who would have keyed a transfer in: site HR for Gudang Dadap, otherwise group HR. */
function transferCreator(employeeId: string): string {
  const e = employeeById(employeeId);
  return e?.branchId === "br-cikupa" ? people.hrDadap().id : people.payroll().id;
}

const active = () => employees.filter((e) => e.active && !e.resignDate);
const daysSinceJoin = (e: Employee) =>
  Math.round((today().getTime() - parseYmd(e.joinDate).getTime()) / 86_400_000);

function seedTransfers() {
  let n = 3;
  const push = (
    t: Omit<TransferRecord, "id" | "number" | "createdById" | "createdAt"> & { createdAt?: string },
  ) => {
    n += 1;
    const created =
      t.createdAt ??
      at(
        -Math.max(
          1,
          Math.round((today().getTime() - parseYmd(t.effectiveDate).getTime()) / 86_400_000),
        ) - 7,
        10,
        0,
      );
    transfers.push({
      ...t,
      id: `trf-${String(n).padStart(4, "0")}`,
      number: numberAt("TRF", created.slice(0, 10), n),
      createdById: transferCreator(t.employeeId),
      createdAt: created,
    });
  };
  const used = new Set<string>();
  const take = (filter: (e: Employee) => boolean, count: number) => {
    const pool = rng
      .shuffle(active().filter((e) => !used.has(e.id) && !isFixedPerson(e) && filter(e)))
      .slice(0, count);
    pool.forEach((e) => used.add(e.id));
    return pool;
  };
  const randomPast = (e: Employee, minAfterJoin: number, maxBeforeToday = 20) => {
    const from = addDays(parseYmd(e.joinDate), minAfterJoin);
    const to = addDays(today(), -maxBeforeToday);
    if (from >= to) return null;
    const span = Math.round((to.getTime() - from.getTime()) / 86_400_000);
    return ymd(addDays(from, rng.int(0, span)));
  };

  // Historical promotions: previous position is a lower one in the same department.
  for (const e of take((x) => rankOf(x) >= 4 && rankOf(x) <= 7 && daysSinceJoin(x) > 900, 14)) {
    const lower = jobPositions.filter(
      (p) => p.departmentId === e.departmentId && (levelById(p.levelId)?.rank ?? 0) > rankOf(e),
    );
    if (!lower.length) continue;
    const prev = rng.pick(lower);
    const eff = randomPast(e, 365, 40);
    if (!eff) continue;
    const to = placementOf(e);
    push({
      employeeId: e.id,
      type: "Promotion",
      effectiveDate: eff,
      from: {
        ...to,
        positionId: prev.id,
        levelId: prev.levelId,
        basicSalary: Math.round((e.basicSalary * 0.84) / 50_000) * 50_000,
        managerId: to.managerId,
      },
      to,
      reason: rng.pick([
        "Annual performance review result A",
        "Filled vacant supervisor position",
        "Consistent performance above target",
        "Succession plan",
      ]),
      status: "approved",
      steps: approvedSteps(
        chainFor(e),
        Math.round((today().getTime() - parseYmd(eff).getTime()) / 86_400_000) + 10,
      ),
      applied: true,
      appliedAt: `${eff}T01:00:00.000Z`,
    });
  }

  // Probation → Permanent for recent permanent hires.
  for (const e of take(
    (x) =>
      x.status === "Permanent" &&
      daysSinceJoin(x) > 100 &&
      daysSinceJoin(x) < 800 &&
      rankOf(x) >= 6,
    12,
  )) {
    const eff = ymd(addDays(parseYmd(e.joinDate), 90));
    const to = placementOf(e);
    push({
      employeeId: e.id,
      type: "Status change",
      effectiveDate: eff,
      from: { ...to, status: "Probation", contractEnd: eff },
      to,
      reason: "Passed probation evaluation",
      status: "approved",
      steps: approvedSteps(chainFor(e), daysSinceJoin(e) - 85),
      applied: true,
      appliedAt: `${eff}T01:00:00.000Z`,
    });
  }

  // Contract → Permanent for long-serving operators.
  for (const e of take(
    (x) => x.status === "Permanent" && rankOf(x) >= 8 && daysSinceJoin(x) > 800,
    12,
  )) {
    const eff = ymd(addDays(parseYmd(e.joinDate), 365 * rng.int(1, 2)));
    const to = placementOf(e);
    push({
      employeeId: e.id,
      type: "Status change",
      effectiveDate: eff,
      from: {
        ...to,
        status: "Contract",
        contractEnd: eff,
        basicSalary: Math.round((e.basicSalary * 0.95) / 25_000) * 25_000,
      },
      to,
      reason: "Converted to PKWTT after contract evaluation",
      status: "approved",
      steps: approvedSteps(
        chainFor(e),
        Math.round((today().getTime() - parseYmd(eff).getTime()) / 86_400_000) + 7,
      ),
      applied: true,
      appliedAt: `${eff}T01:00:00.000Z`,
    });
  }

  // Rotations between production lines on the same site.
  for (const e of take(
    (x) =>
      ["pos-operator", "pos-assembly", "pos-plating"].includes(x.positionId) &&
      daysSinceJoin(x) > 400,
    6,
  )) {
    const alt = rng.pick(
      ["pos-operator", "pos-assembly", "pos-plating"].filter((p) => p !== e.positionId),
    );
    const eff = randomPast(e, 180, 30);
    if (!eff) continue;
    const to = placementOf(e);
    push({
      employeeId: e.id,
      type: "Rotation",
      effectiveDate: eff,
      from: { ...to, positionId: alt },
      to,
      reason: "Line balancing for new product run",
      status: "approved",
      steps: approvedSteps(
        chainFor(e),
        Math.round((today().getTime() - parseYmd(eff).getTime()) / 86_400_000) + 5,
      ),
      applied: true,
      appliedAt: `${eff}T01:00:00.000Z`,
    });
  }

  // Mutations between the two SBP sites.
  for (const e of take(
    (x) =>
      x.entityId === "ent-sbp" &&
      ["pos-hr-staff", "pos-ga-staff", "pos-driver", "pos-wh-admin"].includes(x.positionId) &&
      daysSinceJoin(x) > 500,
    4,
  )) {
    const other = e.branchId === "br-asemka" ? "br-kapuk" : "br-asemka";
    const eff = randomPast(e, 200, 30);
    if (!eff) continue;
    const to = placementOf(e);
    push({
      employeeId: e.id,
      type: "Mutation",
      effectiveDate: eff,
      from: { ...to, branchId: other },
      to,
      reason: "Site staffing need",
      status: "approved",
      steps: approvedSteps(
        chainFor(e),
        Math.round((today().getTime() - parseYmd(eff).getTime()) / 86_400_000) + 6,
      ),
      applied: true,
      appliedAt: `${eff}T01:00:00.000Z`,
    });
  }

  // Entity transfers inside the group.
  for (const e of take(
    (x) =>
      x.entityId === "ent-bka" &&
      ["pos-designer", "pos-merch", "pos-buyer", "pos-ap"].includes(x.positionId) &&
      daysSinceJoin(x) > 500,
    2,
  )) {
    const eff = randomPast(e, 250, 60);
    if (!eff) continue;
    const to = placementOf(e);
    const fromBranch = e.positionId === "pos-buyer" ? "br-cikarang" : "br-kalideres";
    push({
      employeeId: e.id,
      type: "Mutation",
      effectiveDate: eff,
      from: { ...to, entityId: branchById(fromBranch)!.entityId, branchId: fromBranch },
      to,
      reason: "Consolidating design and sourcing team at Gudang Dadap",
      status: "approved",
      steps: approvedSteps(
        chainFor(e),
        Math.round((today().getTime() - parseYmd(eff).getTime()) / 86_400_000) + 10,
      ),
      applied: true,
      appliedAt: `${eff}T01:00:00.000Z`,
      previousEmployeeId: `${entityById(branchById(fromBranch)!.entityId)!.employeeIdPrefix}-0${rng.int(100, 180)}`,
    });
  }

  // One demotion.
  for (const e of take((x) => x.positionId === "pos-line-lead" && daysSinceJoin(x) > 900, 1)) {
    const eff = randomPast(e, 500, 90);
    if (!eff) continue;
    const to = placementOf(e);
    push({
      employeeId: e.id,
      type: "Demotion",
      effectiveDate: eff,
      from: {
        ...to,
        positionId: "pos-prod-spv",
        levelId: "lv-5",
        basicSalary: e.basicSalary + 2_500_000,
      },
      to,
      reason: "Performance improvement plan not met; returned to line leader role at own request",
      status: "approved",
      steps: approvedSteps(
        chainFor(e),
        Math.round((today().getTime() - parseYmd(eff).getTime()) / 86_400_000) + 10,
      ),
      applied: true,
      appliedAt: `${eff}T01:00:00.000Z`,
    });
  }

  const nextMonth1 = dayOfMonth(monthKey(1), 1);

  // ── Pending and scheduled (not yet applied) ──
  const lineLead = take(
    (x) => x.positionId === "pos-line-lead" && x.branchId === "br-cikupa",
    1,
  )[0];
  if (lineLead) {
    const from = placementOf(lineLead);
    push({
      employeeId: lineLead.id,
      type: "Promotion",
      effectiveDate: nextMonth1,
      from,
      to: {
        ...from,
        positionId: "pos-prod-spv",
        levelId: "lv-5",
        basicSalary: 10_750_000,
        managerId: people.prodManagerDadap().id,
      },
      reason: "Replacing production supervisor for line 4 (plating) who resigned",
      status: "pending",
      steps: waitingSteps([people.prodManagerDadap().id, people.hcManager().id], 1, 1),
      applied: false,
      appliedAt: null,
      createdAt: at(-2, 14, 5),
    });
  }
  const contractOp = take(
    (x) =>
      x.status === "Contract" &&
      x.branchId === "br-cikarang" &&
      rankOf(x) >= 8 &&
      !!x.contractEnd &&
      x.contractEnd > day(40),
    1,
  )[0];
  if (contractOp) {
    const from = placementOf(contractOp);
    push({
      employeeId: contractOp.id,
      type: "Status change",
      effectiveDate: day(10),
      from,
      to: {
        ...from,
        status: "Permanent",
        contractEnd: null,
        basicSalary: from.basicSalary + 150_000,
      },
      reason: "Second PKWT ending; strong attendance and output record",
      status: "pending",
      steps: waitingSteps(chainFor(contractOp)),
      applied: false,
      appliedAt: null,
      createdAt: at(0, 8, 40),
    });
  }
  const gaAsemka = take(
    (x) => x.branchId === "br-kapuk" && ["pos-ga-staff", "pos-hr-staff"].includes(x.positionId),
    1,
  )[0];
  if (gaAsemka) {
    const from = placementOf(gaAsemka);
    push({
      employeeId: gaAsemka.id,
      type: "Mutation",
      effectiveDate: nextMonth1,
      from,
      to: { ...from, branchId: "br-asemka" },
      reason: "Head office needs additional support during year-end closing",
      status: "pending",
      steps: waitingSteps(chainFor(gaAsemka)),
      applied: false,
      appliedAt: null,
      createdAt: at(0, 9, 55),
    });
  }
  const designer = take(
    (x) => x.branchId === "br-kalideres" && ["pos-designer", "pos-merch"].includes(x.positionId),
    1,
  )[0];
  if (designer) {
    const from = placementOf(designer);
    const mdMgr = employees.find((x) => x.positionId === "pos-md-mgr");
    push({
      employeeId: designer.id,
      type: "Mutation",
      effectiveDate: nextMonth1,
      from,
      to: {
        ...from,
        entityId: "ent-sbp",
        branchId: "br-asemka",
        managerId: mdMgr?.id ?? from.managerId,
      },
      reason: "Joining the head office merchandising team for the new collection",
      status: "pending",
      steps: waitingSteps(chainFor(designer)),
      applied: false,
      appliedAt: null,
      createdAt: at(-1, 16, 10),
    });
  }
  const rotator = take((x) => x.positionId === "pos-operator" && x.branchId === "br-cikupa", 1)[0];
  if (rotator) {
    const from = placementOf(rotator);
    push({
      employeeId: rotator.id,
      type: "Rotation",
      effectiveDate: day(3),
      from,
      to: { ...from, positionId: "pos-assembly" },
      reason: "Assembly line short-staffed for the hair clip order",
      status: "pending",
      steps: waitingSteps(chainFor(rotator)),
      applied: false,
      appliedAt: null,
      createdAt: at(0, 7, 50),
    });
  }
  // Scheduled: approved, effective next month.
  for (const e of take(
    (x) =>
      x.positionId === "pos-sales-exec" && x.branchId === "br-asemka" && daysSinceJoin(x) > 700,
    1,
  )) {
    const from = placementOf(e);
    push({
      employeeId: e.id,
      type: "Promotion",
      effectiveDate: nextMonth1,
      from,
      to: { ...from, positionId: "pos-sales-spv", levelId: "lv-5", basicSalary: 11_500_000 },
      reason: "Taking over the modern trade key accounts",
      status: "approved",
      steps: approvedSteps(chainFor(e), 6),
      applied: false,
      appliedAt: null,
      createdAt: at(-9, 10, 30),
    });
  }
  for (const e of take(
    (x) =>
      x.status === "Contract" &&
      x.branchId === "br-cikupa" &&
      rankOf(x) === 8 &&
      !!x.contractEnd &&
      x.contractEnd > day(40),
    1,
  )) {
    const from = placementOf(e);
    push({
      employeeId: e.id,
      type: "Status change",
      effectiveDate: nextMonth1,
      from,
      to: { ...from, status: "Permanent", contractEnd: null },
      reason: "Converted to PKWTT",
      status: "approved",
      steps: approvedSteps(chainFor(e), 4),
      applied: false,
      appliedAt: null,
      createdAt: at(-6, 11, 0),
    });
  }
  // Rejected and cancelled.
  for (const e of take((x) => x.positionId === "pos-ecom-spec", 1)) {
    const from = placementOf(e);
    const chain = chainFor(e);
    push({
      employeeId: e.id,
      type: "Promotion",
      effectiveDate: day(-5),
      from,
      to: { ...from, positionId: "pos-ecom-mgr", levelId: "lv-4", basicSalary: 15_500_000 },
      reason: "Leading the TikTok Shop channel",
      status: "rejected",
      steps: chain.map((approverId) => ({
        approverId,
        status: "rejected" as const,
        actedAt: at(-18, 11, 0),
        note: "Hold until the mid-year review; the role is not in this year's manpower plan.",
      })),
      applied: false,
      appliedAt: null,
      createdAt: at(-20, 9, 0),
    });
  }
  for (const e of take((x) => x.positionId === "pos-picker" && x.branchId === "br-kapuk", 1)) {
    const from = placementOf(e);
    push({
      employeeId: e.id,
      type: "Mutation",
      effectiveDate: day(-12),
      from,
      to: {
        ...from,
        branchId: "br-asemka",
        departmentId: "dep-ga",
        positionId: "pos-ga-staff",
        levelId: "lv-7",
      },
      reason: "Request to move closer to home",
      status: "cancelled",
      steps: waitingSteps(chainFor(e)).map((s) => ({
        ...s,
        status: "cancelled" as const,
        actedAt: at(-25, 15, 0),
      })),
      applied: false,
      appliedAt: null,
      createdAt: at(-28, 13, 0),
    });
  }
}

const SP_REASONS = [
  "Late arrival 6 times in one month",
  "Absent without notice for 2 consecutive days",
  "Did not wear PPE in the plating area",
  "Repeated quality defects on assembly line 3",
  "Smoking in the warehouse area",
  "Left the production line without permission",
  "Falsified attendance by asking a colleague to clock in",
];

function seedReprimands() {
  const pool = rng.shuffle(
    active().filter(
      (e) =>
        rankOf(e) >= 8 &&
        ["br-cikupa", "br-cikarang", "br-kapuk", "br-kalideres"].includes(e.branchId) &&
        daysSinceJoin(e) > 200,
    ),
  );
  let n = 0;
  const add = (
    e: Employee,
    type: ReprimandType,
    startOffset: number,
    extra: Partial<Reprimand> = {},
  ) => {
    n += 1;
    const months = REPRIMAND_TYPES.find((t) => t.type === type)!.months;
    const eff = day(startOffset);
    const end = parseYmd(eff);
    end.setMonth(end.getMonth() + months);
    reprimands.push({
      id: `sp-${String(n).padStart(3, "0")}`,
      number: numberAt(type === "Verbal warning" ? "VW" : type, eff, 10 + n),
      employeeId: e.id,
      type,
      reason: rng.pick(SP_REASONS),
      notes:
        "Discussed with the employee and their line supervisor. Further violations will be escalated.",
      effectiveDate: eff,
      endDate: ymd(end),
      issuedById: hrFor(e).id,
      issuedAt: at(startOffset, 10, 0),
      cancelled: false,
      ...extra,
    });
  };
  const [a, b, c, d, f, g, h, i, j, k] = pool;
  if (a) {
    add(a, "SP1", -150);
    add(a, "SP2", -20, { reason: "Absent without notice for 2 consecutive days" });
  }
  if (b) add(b, "SP1", -40);
  if (c) add(c, "SP1", -12, { reason: "Did not wear PPE in the plating area" });
  if (d) add(d, "Verbal warning", -9, { reason: "Late arrival 6 times in one month" });
  if (f) add(f, "Verbal warning", -60);
  if (g) add(g, "SP1", -260);
  if (h) add(h, "SP2", -330);
  if (i) add(i, "Verbal warning", -200);
  if (j)
    add(j, "SP1", -75, {
      cancelled: true,
      cancelledReason: "Attendance records corrected after machine sync issue",
    });
  if (k) add(k, "SP3", -30, { reason: "Falsified attendance by asking a colleague to clock in" });
}

function seedOnboarding() {
  // Every stage has people in it: two January starters already set up (not
  // started), two still to set up, joiners of the last two months in progress
  // and the earlier ones completed.
  const preJoiners = preJoinerIds.map((id) => employeeById(id)).filter((e): e is Employee => !!e);
  preJoiners.forEach((e, i) => essStatus.set(e.id, i < 2 ? "Invited" : "Not invited"));
  const recent = employees
    .filter((e) => e.active && daysSinceJoin(e) >= 0 && daysSinceJoin(e) <= 90)
    .sort((a, b) => b.joinDate.localeCompare(a.joinDate));
  [...preJoiners.slice(0, 2), ...recent].forEach((e) => {
    const r = rngFor(e.id, 21);
    const tasks = onboardingTasks(e);
    const age = daysSinceJoin(e);
    const completed = age > 65;
    const status: OnboardingStatus =
      age < 0 ? "Not started" : completed ? "Completed" : "In progress";
    for (const t of tasks) {
      if (status === "Not started") break;
      const due = Math.round((parseYmd(t.dueDate).getTime() - today().getTime()) / 86_400_000);
      if (completed || (due < -2 && r.chance(0.85))) {
        t.status = "Done";
        t.doneAt = at(Math.min(0, due + r.int(-1, 1)), 14, 0);
      } else if (due < 3 && r.chance(0.45)) {
        t.status = "In progress";
      }
    }
    if (status === "In progress" && tasks.every((t) => t.status === "Done")) {
      // Keep one open item so the stage reads true: probation goals come last.
      const last = tasks[tasks.length - 1]!;
      last.status = "In progress";
      last.doneAt = null;
    }
    onboardings.push({
      id: `onb-${e.id}`,
      employeeId: e.id,
      status,
      // Set up a week before the start date, or last week for January starters.
      createdAt: at(age < 0 ? -6 : -age - 7, 10, 0),
      startedAt: status === "Not started" ? null : `${e.joinDate}T01:00:00.000Z`,
      completedAt: completed ? at(-age + 21, 16, 0) : null,
      tasks,
    });
  });
}

export const REASON_FOR_SEED: Record<string, string> = {
  "Better offer elsewhere": "voluntary",
  "Continuing education": "voluntary",
  "Family relocation": "voluntary",
  "Health reasons": "voluntary",
  "Career change": "voluntary",
  "Contract not renewed": "pkwt-end",
};

function seedResignations() {
  let n = 0;
  const leavers = employees
    .filter((e) => e.resignDate)
    .sort((a, b) => a.resignDate!.localeCompare(b.resignDate!));
  for (const e of leavers) {
    n += 1;
    const lastDay = e.resignDate!;
    const offset = Math.round((parseYmd(lastDay).getTime() - today().getTime()) / 86_400_000);
    const submittedOffset = offset - (e.resignReason === "Contract not renewed" ? 30 : 31);
    const id = `rsg-${String(n).padStart(3, "0")}`;
    const tasks = offboardingTasks(e, lastDay, id);
    let status: OffboardingStatus;
    if (offset < -25) status = "Completed";
    else if (offset < 0) status = "In progress";
    else status = offset > 18 ? "Ready to offboard" : "In progress";
    const r = rngFor(e.id, 31);
    for (const t of tasks) {
      const due = Math.round((parseYmd(t.dueDate).getTime() - today().getTime()) / 86_400_000);
      if (status === "Completed" || (status === "In progress" && due < 0 && r.chance(0.8))) {
        t.status = "Done";
        t.doneAt = at(Math.min(0, due), 15, 0);
      } else if (status === "In progress" && due < 6 && r.chance(0.4)) t.status = "In progress";
    }
    const reasonKey = REASON_FOR_SEED[e.resignReason ?? ""] ?? "voluntary";
    resignations.push({
      id,
      number: numberAt("RSG", day(submittedOffset), n),
      employeeId: e.id,
      submittedAt: at(submittedOffset, 9, 30),
      lastDay,
      reasonKey,
      note: e.resignReason ?? "",
      status: "approved",
      steps: approvedSteps(
        [managerOf(e)?.id ?? people.hcManager().id, hrFor(e).id],
        -submittedOffset - 2,
      ),
      source: reasonKey === "pkwt-end" ? "HR" : "ESS",
      payPeriod: "This period",
      leaveBalance: r.int(0, 9),
      offboarding: {
        status,
        startedAt: status === "Ready to offboard" ? null : at(submittedOffset + 5, 10, 0),
        completedAt: status === "Completed" ? at(offset + 10, 16, 0) : null,
        tasks,
      },
    });
  }

  // Pending resignation requests submitted through ESS.
  const pending = rng
    .shuffle(
      active().filter(
        (e) =>
          rankOf(e) >= 6 &&
          !isFixedPerson(e) &&
          daysSinceJoin(e) > 300 &&
          !transfers.some((t) => t.employeeId === e.id && !t.applied),
      ),
    )
    .slice(0, 4);
  const notes = [
    "Accepted an offer closer to home in Serang.",
    "Moving to Surabaya with my family.",
    "Continuing my studies full-time next semester.",
    "Taking care of my parents in Brebes.",
  ];
  pending.forEach((e, i) => {
    n += 1;
    const lastDay = day(30 + i * 4);
    const submitted = i < 2 ? at(0, 8 + i, 12) : at(-i, 15, 40);
    resignations.push({
      id: `rsg-${String(n).padStart(3, "0")}`,
      number: numberAt("RSG", submitted.slice(0, 10), n),
      employeeId: e.id,
      submittedAt: submitted,
      lastDay,
      reasonKey: "voluntary",
      note: notes[i]!,
      status: "pending",
      steps: waitingSteps(
        [managerOf(e)?.id ?? people.hcManager().id, hrFor(e).id],
        i === 3 ? 1 : 0,
        0,
      ),
      source: "ESS",
      payPeriod: "This period",
      leaveBalance: rngFor(e.id, 31).int(2, 10),
      offboarding: null,
    });
  });

  // One withdrawn resignation.
  const withdrawn = rng.shuffle(
    active().filter((e) => rankOf(e) === 7 && !pending.includes(e) && !isFixedPerson(e)),
  )[0];
  if (withdrawn) {
    n += 1;
    resignations.push({
      id: `rsg-${String(n).padStart(3, "0")}`,
      number: numberAt("RSG", day(-40), n),
      employeeId: withdrawn.id,
      submittedAt: at(-40, 10, 0),
      lastDay: day(-10),
      reasonKey: "voluntary",
      note: "Offer from another company.",
      status: "approved",
      steps: approvedSteps(
        [managerOf(withdrawn)?.id ?? people.hcManager().id, hrFor(withdrawn).id],
        38,
      ),
      source: "ESS",
      payPeriod: "This period",
      leaveBalance: 6,
      offboarding: {
        status: "Cancelled",
        startedAt: at(-35, 10, 0),
        completedAt: null,
        tasks: offboardingTasks(withdrawn, day(-10), "x"),
      },
    });
  }
}

function seedMpp() {
  const year = today().getFullYear();
  const combos = new Map<string, MppPlan>();
  for (const e of employees.filter((x) => x.active)) {
    const key = `${e.entityId}|${e.branchId}|${e.departmentId}`;
    if (!combos.has(key)) {
      combos.set(key, {
        id: `mpp-${year}-${e.branchId}-${e.departmentId}`,
        year,
        entityId: e.entityId,
        branchId: e.branchId,
        departmentId: e.departmentId,
        planned: 0,
        budget: 0,
        note: "",
      });
    }
  }
  for (const p of combos.values()) {
    const members = employees.filter(
      (x) => x.active && x.branchId === p.branchId && x.departmentId === p.departmentId,
    );
    const r = rngFor(p.id, 41);
    const big = members.length > 15;
    const delta = big
      ? r.weighted([
          [0, 2],
          [2, 3],
          [4, 3],
          [6, 2],
          [-2, 1],
        ] as const)
      : r.weighted([
          [0, 6],
          [1, 3],
          [2, 1],
          [-1, 1],
        ] as const);
    p.planned = Math.max(1, members.length + delta);
    const avg = members.reduce((s, x) => s + x.basicSalary, 0) / Math.max(1, members.length);
    p.budget = Math.round((p.planned * avg * 13 * r.int(100, 108)) / 100 / 1_000_000) * 1_000_000;
    p.note = delta > 3 ? "Capacity increase for new production orders" : "";
    mppPlans.push(p);
  }

  const P = people;
  let n = 0;
  const req = (
    r: Omit<MppRequest, "id" | "number" | "entityId" | "levelId" | "departmentId"> & {
      departmentId?: string;
      /** Fixed id for a request another module links to. */
      id?: string;
    },
  ) => {
    n += 1;
    const pos = positionById(r.positionId)!;
    mppRequests.push({
      ...r,
      id: r.id ?? `mpr-${String(n).padStart(3, "0")}`,
      number: numberAt("MPP", r.submittedAt.slice(0, 10), n + 20),
      entityId: branchById(r.branchId)!.entityId,
      departmentId: r.departmentId ?? pos.departmentId,
      levelId: pos.levelId,
    });
  };
  const chain = (requester: Employee) => [
    ...new Set([P.hcManager().id, requester.entityId === "ent-sbp" ? P.ceo().id : P.dirOps().id]),
  ];
  const m = (o: number) => monthKey(o);
  const hm = P.prodManagerDadap();
  const rh = employees.find(
    (x) => x.positionId === "pos-prod-mgr" && x.branchId === "br-cikarang",
  )!;
  const wm = P.warehouseManager();
  const ec = employees.find((x) => x.positionId === "pos-ecom-mgr")!;
  const sm = employees.find((x) => x.positionId === "pos-sales-mgr")!;

  req({
    type: "New headcount",
    positionId: "pos-assembly",
    branchId: "br-cikupa",
    employmentStatus: "Contract",
    headcount: 8,
    startMonth: m(1),
    replacedEmployeeId: null,
    justification:
      "Lunar New Year and Ramadan orders for hair accessories; assembly capacity short by 2 lines.",
    requesterId: hm.id,
    submittedAt: at(0, 8, 20),
    status: "pending",
    steps: chain(hm).map((a) => ({ approverId: a, status: "waiting" as const })),
    hiringStatus: "Hiring not started",
    filled: 0,
  });
  req({
    type: "New headcount",
    positionId: "pos-sewing",
    branchId: "br-cikarang",
    employmentStatus: "Contract",
    headcount: 6,
    startMonth: m(1),
    replacedEmployeeId: null,
    justification: "New scrunchie and fabric headband line for export buyer.",
    requesterId: rh.id,
    submittedAt: at(-1, 13, 45),
    status: "pending",
    steps: chain(rh).map((a, i) =>
      i === 0
        ? { approverId: a, status: "approved" as const, actedAt: at(0, 9, 5) }
        : { approverId: a, status: "waiting" as const },
    ),
    hiringStatus: "Hiring not started",
    filled: 0,
  });
  req({
    type: "New headcount",
    positionId: "pos-live",
    branchId: "br-asemka",
    employmentStatus: "Contract",
    headcount: 2,
    startMonth: m(1),
    replacedEmployeeId: null,
    justification: "Adding evening live sessions on TikTok Shop and Shopee Live.",
    requesterId: ec.id,
    submittedAt: at(-2, 10, 0),
    status: "pending",
    steps: chain(ec).map((a) => ({ approverId: a, status: "waiting" as const })),
    hiringStatus: "Hiring not started",
    filled: 0,
  });
  req({
    type: "New headcount",
    positionId: "pos-picker",
    branchId: "br-kapuk",
    employmentStatus: "Contract",
    headcount: 6,
    startMonth: m(-2),
    replacedEmployeeId: null,
    justification: "Peak season (11.11 and 12.12) fulfilment volume.",
    requesterId: wm.id,
    submittedAt: at(-75, 9, 0),
    status: "approved",
    steps: approvedSteps(chain(wm), 72),
    hiringStatus: "Filled",
    filled: 6,
  });
  req({
    type: "New headcount",
    positionId: "pos-qc",
    branchId: "br-cikupa",
    employmentStatus: "Contract",
    headcount: 3,
    startMonth: m(0),
    replacedEmployeeId: null,
    justification: "Buyer audit requires a QC inspector on every line.",
    requesterId: hm.id,
    submittedAt: at(-30, 11, 0),
    status: "approved",
    steps: approvedSteps(chain(hm), 27),
    hiringStatus: "Hiring",
    filled: 1,
  });
  req({
    type: "New headcount",
    positionId: "pos-ecom-spec",
    branchId: "br-asemka",
    employmentStatus: "Permanent",
    headcount: 1,
    startMonth: m(1),
    replacedEmployeeId: null,
    justification: "Dedicated specialist for Lazada and Blibli official stores.",
    requesterId: ec.id,
    submittedAt: at(-14, 14, 0),
    status: "approved",
    steps: approvedSteps(chain(ec), 11),
    hiringStatus: "Hiring not started",
    filled: 0,
  });
  req({
    type: "New headcount",
    positionId: "pos-sales-exec",
    branchId: "br-kalideres",
    employmentStatus: "Permanent",
    headcount: 1,
    startMonth: m(0),
    replacedEmployeeId: null,
    justification: "Covering the Jakarta Barat display shop accounts.",
    requesterId: sm.id,
    submittedAt: at(-45, 9, 30),
    status: "approved",
    steps: approvedSteps(chain(sm), 41),
    hiringStatus: "Hiring not started",
    filled: 0,
  });
  req({
    type: "New headcount",
    positionId: "pos-graphic",
    branchId: "br-asemka",
    employmentStatus: "Permanent",
    headcount: 1,
    startMonth: m(-1),
    replacedEmployeeId: null,
    justification: "In-house packaging design.",
    requesterId: employees.find((x) => x.positionId === "pos-mkt-mgr")!.id,
    submittedAt: at(-50, 10, 0),
    status: "rejected",
    steps: chain(sm).map((a, i) => ({
      approverId: a,
      status: i === 0 ? ("approved" as const) : ("rejected" as const),
      actedAt: at(-47 + i, 10, 0),
      note: i === 0 ? undefined : "Use the agency retainer until Q2; not in this year's budget.",
    })),
    hiringStatus: "Hiring not started",
    filled: 0,
  });
  const leaver = employees.find(
    (x) =>
      !x.active &&
      x.resignDate &&
      ["pos-sewing", "pos-operator", "pos-assembly", "pos-picker", "pos-qc"].includes(x.positionId),
  );
  if (leaver) {
    const requester = managerOf(leaver) ?? hm;
    req({
      type: "Replacement",
      positionId: leaver.positionId,
      branchId: leaver.branchId,
      employmentStatus: "Contract",
      headcount: 1,
      startMonth: m(0),
      replacedEmployeeId: leaver.id,
      justification: `Replacement for ${leaver.fullName}, who left on ${leaver.resignDate}.`,
      requesterId: requester.id,
      submittedAt: at(-3, 15, 10),
      status: "pending",
      steps: chain(requester).map((a) => ({ approverId: a, status: "waiting" as const })),
      hiringStatus: "Hiring not started",
      filled: 0,
    });
  }
  req({
    type: "New headcount",
    positionId: "pos-forklift",
    branchId: "br-kapuk",
    employmentStatus: "Contract",
    headcount: 1,
    startMonth: m(-1),
    replacedEmployeeId: null,
    justification: "Second shift forklift coverage.",
    requesterId: wm.id,
    submittedAt: at(-35, 10, 0),
    status: "cancelled",
    steps: chain(wm).map((a) => ({
      approverId: a,
      status: "cancelled" as const,
      actedAt: at(-33, 10, 0),
    })),
    hiringStatus: "Hiring not started",
    filled: 0,
  });
  // Hired through the open Sewing Operator recruitment at Pabrik BTP
  // (rec-sew-2 in src/mocks/recruitment/seed.ts links to this id).
  req({
    id: "mpr-011",
    type: "New headcount",
    positionId: "pos-sewing",
    branchId: "br-cikarang",
    employmentStatus: "Contract",
    headcount: 5,
    startMonth: m(0),
    replacedEmployeeId: null,
    justification: "Second shift on the hair tie line from December to meet the export order.",
    requesterId: rh.id,
    submittedAt: at(-24, 10, 15),
    status: "approved",
    steps: approvedSteps(chain(rh), 21),
    hiringStatus: "Hiring",
    filled: 0,
  });
}

function seedDataChanges() {
  const pool = rng.shuffle(active().filter((e) => !isFixedPerson(e) && essOf(e) === "Active"));
  let n = 0;
  const add = (
    e: Employee | undefined,
    kind: DataChangeKind,
    changes: DataChange[],
    note: string,
    submittedAt: string,
    status: InboxStatus,
    stepNote?: string,
  ) => {
    if (!e) return;
    n += 1;
    const hr = hrFor(e).id;
    dataChanges.push({
      id: `edc-${String(n).padStart(3, "0")}`,
      employeeId: e.id,
      kind,
      changes,
      note,
      submittedAt,
      status,
      steps: [
        status === "pending"
          ? { approverId: hr, status: "waiting" }
          : { approverId: hr, status, actedAt: addIso(submittedAt, 1), note: stepNote },
      ],
      attachment:
        kind === "Bank account"
          ? `/docs/bank-book/${e.id}`
          : kind === "Marital status"
            ? `/docs/marriage-certificate/${e.id}`
            : null,
    });
  };
  const [a, b, c, d, f, g] = pool;
  if (a)
    add(
      a,
      "Bank account",
      [
        {
          field: "bank.name",
          label: "Bank",
          from: a.bank.name,
          to: a.bank.name === "BCA" ? "Mandiri" : "BCA",
        },
        {
          field: "bank.accountNumber",
          label: "Account number",
          from: a.bank.accountNumber,
          to: rng.digits(a.bank.name === "BCA" ? 13 : 10),
        },
      ],
      "Moved my salary account; payroll account at the new bank.",
      at(0, 7, 35),
      "pending",
    );
  if (b)
    add(
      b,
      "Address",
      [
        {
          field: "address",
          label: "Address",
          from: b.address,
          to: `Perumahan Griya Asri Blok C${rng.int(1, 20)} No. ${rng.int(1, 40)}, RT 03/RW 07, ${b.city}`,
        },
      ],
      "Moved house last month.",
      at(-1, 19, 20),
      "pending",
    );
  // A newly married employee: single today, PTKP still TK/0 until 1 January.
  const scheduled = new Set(ptkpAdjustments.flatMap((x) => x.changes.map((ch) => ch.employeeId)));
  const wed =
    employees.find(
      (x) =>
        x.active &&
        !x.resignDate &&
        x.maritalStatus === "Single" &&
        x.ptkp === "TK/0" &&
        !scheduled.has(x.id) &&
        ![a, b, d, f, g].includes(x),
    ) ?? c;
  if (wed) {
    add(
      wed,
      "Marital status",
      [
        { field: "maritalStatus", label: "Marital status", from: wed.maritalStatus, to: "Married" },
        { field: "ptkp", label: "PTKP status", from: wed.ptkp, to: "K/0" },
      ],
      "Got married in November. Marriage certificate attached.",
      at(0, 10, 2),
      "pending",
    );
  }
  if (d)
    add(
      d,
      "Phone number",
      [{ field: "phone", label: "Mobile phone", from: d.phone, to: `0812${rng.digits(8)}` }],
      "Changed my number.",
      at(-6, 12, 0),
      "approved",
    );
  if (f)
    add(
      f,
      "Emergency contact",
      [
        {
          field: "emergencyContact.name",
          label: "Contact name",
          from: f.emergencyContact.name,
          to: `${rng.pick(["Siti", "Ahmad", "Dewi"])} ${f.lastName || "Rahayu"}`,
        },
        {
          field: "emergencyContact.relation",
          label: "Relation",
          from: f.emergencyContact.relation,
          to: "Sibling",
        },
      ],
      "",
      at(-12, 8, 0),
      "approved",
    );
  if (g)
    add(
      g,
      "Bank account",
      [
        {
          field: "bank.accountNumber",
          label: "Account number",
          from: g.bank.accountNumber,
          to: rng.digits(10),
        },
      ],
      "",
      at(-9, 21, 0),
      "rejected",
      "The account holder name on the bank book doesn't match your KTP. Submit a bank book in your own name.",
    );
}

function addIso(iso: string, days: number) {
  return new Date(new Date(iso).getTime() + days * 86_400_000).toISOString();
}

let seeded = false;
export function ensureSeeded() {
  if (seeded) return;
  seeded = true;
  seedTransfers();
  seedReprimands();
  seedOnboarding();
  seedResignations();
  seedMpp();
  seedDataChanges();
}
ensureSeeded();

/** Applies anything whose date has arrived: approved transfers, last days. */
export function applyDue() {
  applyDuePtkp();
  const t = day(0);
  for (const tr of transfers) {
    if (tr.status === "approved" && !tr.applied && tr.effectiveDate <= t) applyTransfer(tr);
  }
  for (const r of resignations) {
    if (r.status !== "approved" || r.offboarding?.status === "Cancelled") continue;
    const e = employeeById(r.employeeId);
    if (!e) continue;
    if (!e.resignDate) {
      e.resignDate = r.lastDay;
      e.resignReason = r.note || e.resignReason;
    }
    if (r.lastDay < t && e.active) e.active = false;
  }
}

export { entities, branches, departmentById };

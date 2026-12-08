/**
 * Settings-owned details that sit next to the shared organisation data in
 * src/mocks/data/company.ts: company profile fields, site codes, department
 * heads and status, and employment-status defaults.
 */
import { people, employees } from "@/mocks/data/employees";
import { departments, type EmploymentStatus } from "@/mocks/data/company";

export interface EntityProfile {
  phone: string;
  email: string;
  website: string;
  industry: string;
  /** KLU (Klasifikasi Lapangan Usaha) code. */
  klu: string;
  nib: string;
  bpjsKesehatanCode: string;
  taxPersonName: string;
  taxPersonNpwp: string;
  nitku: string;
  established: string;
  timezone: "WIB" | "WITA" | "WIT";
  /** Uploaded logo, as an object URL for the session. */
  logoUrl: string | null;
  logoHue: number;
}

const ceo = people.ceo();
const finMgr = people.financeManager();

export const entityProfiles: Record<string, EntityProfile> = {
  "ent-sbp": {
    phone: "(021) 690 1188",
    email: "hr@sbpgroup.co.id",
    website: "sbpgroup.co.id",
    industry: "Wholesale and distribution of fashion accessories",
    klu: "46419",
    nib: "8120004211874",
    bpjsKesehatanCode: "01060821",
    taxPersonName: ceo.fullName,
    taxPersonNpwp: "07.812.441.2-031.000",
    nitku: "0012345678031000000000",
    established: "1991-12-18",
    timezone: "WIB",
    logoUrl: null,
    logoHue: 318,
  },
  "ent-bka": {
    phone: "(021) 5940 2211",
    email: "hr.cikupa@sbpgroup.co.id",
    website: "sbpgroup.co.id",
    industry: "Manufacture of imitation jewelry and hair accessories",
    klu: "32120",
    nib: "9120108833472",
    bpjsKesehatanCode: "01060934",
    taxPersonName: finMgr.fullName,
    taxPersonNpwp: "08.221.903.5-415.000",
    nitku: "0023456789415000000000",
    established: "2004-03-02",
    timezone: "WIB",
    logoUrl: null,
    logoHue: 285,
  },
  "ent-bdn": {
    phone: "(021) 5431 7720",
    email: "hr.kalideres@sbpgroup.co.id",
    website: "sbpgroup.co.id",
    industry: "Manufacture of display fixtures and home living products",
    klu: "31009",
    nib: "9120203347715",
    bpjsKesehatanCode: "01061177",
    taxPersonName: finMgr.fullName,
    taxPersonNpwp: "08.221.903.5-415.000",
    nitku: "0034567890034000000000",
    established: "2011-08-15",
    timezone: "WIB",
    logoUrl: null,
    logoHue: 340,
  },
  "ent-btg": {
    phone: "(021) 8983 4410",
    email: "hr.cikarang@sbpgroup.co.id",
    website: "sbpgroup.co.id",
    industry: "Manufacture of textile and garment accessories",
    klu: "13999",
    nib: "9120307719902",
    bpjsKesehatanCode: "01061298",
    taxPersonName: finMgr.fullName,
    taxPersonNpwp: "08.221.903.5-415.000",
    nitku: "0045678901413000000000",
    established: "2016-05-23",
    timezone: "WIB",
    logoUrl: null,
    logoHue: 262,
  },
};

export interface BranchMeta {
  code: string;
  phone: string;
  /** How people clock in at the site. */
  attendance: "GPS and selfie" | "GPS and selfie or face terminal" | "Face terminal only";
  active: boolean;
}

export const branchMeta: Record<string, BranchMeta> = {
  "br-asemka": {
    code: "HO-ASM",
    phone: "(021) 690 1188",
    attendance: "GPS and selfie or face terminal",
    active: true,
  },
  "br-kapuk": {
    code: "DC-KPK",
    phone: "(021) 5596 3301",
    attendance: "GPS and selfie or face terminal",
    active: true,
  },
  "br-cikupa": {
    code: "FC-CKP",
    phone: "(021) 5940 2211",
    attendance: "GPS and selfie or face terminal",
    active: true,
  },
  "br-kalideres": {
    code: "WS-KLD",
    phone: "(021) 5431 7720",
    attendance: "GPS and selfie or face terminal",
    active: true,
  },
  "br-cikarang": {
    code: "PL-CKR",
    phone: "(021) 8983 4410",
    attendance: "GPS and selfie or face terminal",
    active: true,
  },
};

export interface DepartmentMeta {
  headId: string | null;
  active: boolean;
  costType: "Direct" | "Indirect";
}

/** Department head: the most senior active person in the department. */
function headOf(depId: string): string | null {
  const rank = (lv: string) => Number(lv.replace("lv-", ""));
  const pool = employees
    .filter((e) => e.active && e.departmentId === depId)
    .sort((a, b) => rank(a.levelId) - rank(b.levelId));
  return pool[0]?.id ?? null;
}

const DIRECT = new Set(["dep-prod", "dep-ppic", "dep-qc", "dep-mnt", "dep-wh", "dep-log"]);

export const departmentMeta: Record<string, DepartmentMeta> = Object.fromEntries(
  departments.map((d) => [
    d.id,
    { headId: headOf(d.id), active: true, costType: DIRECT.has(d.id) ? "Direct" : "Indirect" },
  ]),
);

export interface EmploymentStatusSetting {
  id: string;
  name: string;
  /** Maps to the employee record's status. */
  base: EmploymentStatus;
  agreement: "PKWTT" | "PKWT" | "Probation" | "Internship";
  hasEndDate: boolean;
  /** Default length when the status has an end date. */
  defaultMonths: number | null;
  /** Probation length that precedes the status, if any. */
  probationMonths: number | null;
  /** Reminders before the end date, in days. */
  reminderDays: number[];
  system: boolean;
  active: boolean;
}

export const employmentStatuses: EmploymentStatusSetting[] = [
  {
    id: "es-permanent",
    name: "Permanent",
    base: "Permanent",
    agreement: "PKWTT",
    hasEndDate: false,
    defaultMonths: null,
    probationMonths: 3,
    reminderDays: [],
    system: true,
    active: true,
  },
  {
    id: "es-probation",
    name: "Probation",
    base: "Probation",
    agreement: "Probation",
    hasEndDate: true,
    defaultMonths: 3,
    probationMonths: null,
    reminderDays: [30, 14, 7],
    system: true,
    active: true,
  },
  {
    id: "es-contract-12",
    name: "Contract 12 months",
    base: "Contract",
    agreement: "PKWT",
    hasEndDate: true,
    defaultMonths: 12,
    probationMonths: null,
    reminderDays: [60, 30, 14],
    system: true,
    active: true,
  },
  {
    id: "es-contract-6",
    name: "Contract 6 months",
    base: "Contract",
    agreement: "PKWT",
    hasEndDate: true,
    defaultMonths: 6,
    probationMonths: null,
    reminderDays: [30, 14],
    system: false,
    active: true,
  },
  {
    id: "es-internship",
    name: "Internship (magang)",
    base: "Internship",
    agreement: "Internship",
    hasEndDate: true,
    defaultMonths: 6,
    probationMonths: null,
    reminderDays: [14],
    system: true,
    active: true,
  },
  {
    id: "es-seasonal",
    name: "Seasonal contract (peak season)",
    base: "Contract",
    agreement: "PKWT",
    hasEndDate: true,
    defaultMonths: 4,
    probationMonths: null,
    reminderDays: [21, 7],
    system: false,
    active: true,
  },
];

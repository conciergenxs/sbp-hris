/**
 * Talenta's "Bulk update data": export the current values of one data
 * category for the picked employees, edit the file, upload it back. Rows are
 * keyed by Employee ID; list categories (family, education, experience) also
 * carry a Record ID, and a blank Record ID adds a new entry.
 */
import { fail, mockRequest, must, newId } from "@/mocks/runtime";
import { employees, type Employee } from "@/mocks/data/employees";
import {
  educationOf,
  experienceOf,
  familyOf,
  type EducationRecord,
  type FamilyMember,
  type WorkExperience,
} from "@/mocks/employees/store";

export type BulkCategory = "general" | "emergency" | "family" | "education" | "experience";

export interface BulkField {
  key: string;
  label: string;
  /** Needed when a row adds a new record (or always, for single-value categories). */
  required?: boolean;
  hint?: string;
}

export const RELIGIONS = ["Islam", "Christian", "Catholic", "Hindu", "Buddhist", "Konghucu"];
const GENDERS = ["Male", "Female"];
const MARITAL = ["Single", "Married", "Divorced", "Widowed"];
const BLOOD = ["A", "B", "AB", "O"];
const FAMILY_REL = ["Spouse", "Child", "Father", "Mother", "Sibling"];
const EMERGENCY_REL = ["Spouse", "Parent", "Sibling", "Child", "Relative", "Friend"];
const EDU_LEVELS = ["SD", "SMP", "SMA", "SMK", "D3", "D4", "S1", "S2", "S3"];

export const BULK_CATEGORIES: Record<
  BulkCategory,
  { label: string; description: string; multi: boolean; fields: BulkField[] }
> = {
  general: {
    label: "General info",
    description: "Name, contact, birth, religion, NIK and address",
    multi: false,
    fields: [
      { key: "firstName", label: "First name", required: true },
      { key: "lastName", label: "Last name" },
      { key: "email", label: "Email", required: true },
      { key: "phone", label: "Mobile phone", required: true, hint: "08xx" },
      { key: "birthPlace", label: "Place of birth" },
      { key: "birthDate", label: "Birth date", required: true, hint: "YYYY-MM-DD" },
      { key: "gender", label: "Gender", required: true, hint: GENDERS.join(" or ") },
      { key: "maritalStatus", label: "Marital status", required: true, hint: MARITAL.join(", ") },
      { key: "religion", label: "Religion", required: true, hint: RELIGIONS.join(", ") },
      { key: "bloodType", label: "Blood type", hint: BLOOD.join(", ") },
      { key: "nik", label: "NIK", required: true, hint: "16 digits" },
      { key: "address", label: "Address", required: true },
      { key: "city", label: "City" },
    ],
  },
  emergency: {
    label: "Emergency contact",
    description: "Who to call, their relation and phone",
    multi: false,
    fields: [
      { key: "name", label: "Contact name", required: true },
      { key: "relation", label: "Relation", required: true, hint: EMERGENCY_REL.join(", ") },
      { key: "phone", label: "Contact phone", required: true, hint: "08xx" },
    ],
  },
  family: {
    label: "Family",
    description: "Spouse, children and parents, with BPJS coverage",
    multi: true,
    fields: [
      { key: "name", label: "Name", required: true },
      { key: "relation", label: "Relation", required: true, hint: FAMILY_REL.join(", ") },
      { key: "gender", label: "Gender", required: true, hint: GENDERS.join(" or ") },
      { key: "birthDate", label: "Birth date", required: true, hint: "YYYY-MM-DD" },
      { key: "nik", label: "NIK", hint: "16 digits" },
      { key: "occupation", label: "Occupation" },
      { key: "bpjsCovered", label: "BPJS covered", hint: "Yes or No" },
    ],
  },
  education: {
    label: "Formal education",
    description: "Schools and universities, years and GPA",
    multi: true,
    fields: [
      { key: "level", label: "Level", required: true, hint: EDU_LEVELS.join(", ") },
      { key: "institution", label: "Institution", required: true },
      { key: "major", label: "Major" },
      { key: "startYear", label: "Start year", required: true, hint: "YYYY" },
      { key: "endYear", label: "End year", required: true, hint: "YYYY" },
      { key: "gpa", label: "GPA" },
    ],
  },
  experience: {
    label: "Working experience",
    description: "Previous employers and positions",
    multi: true,
    fields: [
      { key: "company", label: "Company", required: true },
      { key: "position", label: "Position", required: true },
      { key: "from", label: "From", required: true, hint: "YYYY-MM" },
      { key: "to", label: "To", required: true, hint: "YYYY-MM" },
    ],
  },
};

type Values = Record<string, string>;

function generalValues(e: Employee): Values {
  return {
    firstName: e.firstName,
    lastName: e.lastName,
    email: e.email,
    phone: e.phone,
    birthPlace: e.birthPlace,
    birthDate: e.birthDate,
    gender: e.gender,
    maritalStatus: e.maritalStatus,
    religion: e.religion,
    bloodType: e.bloodType,
    nik: e.nik,
    address: e.address,
    city: e.city,
  };
}

function recordValues(
  category: BulkCategory,
  rec: FamilyMember | EducationRecord | WorkExperience,
) {
  const out: Values = {};
  for (const f of BULK_CATEGORIES[category].fields) {
    const v = (rec as unknown as Record<string, unknown>)[f.key];
    out[f.key] = typeof v === "boolean" ? (v ? "Yes" : "No") : v === undefined ? "" : String(v);
  }
  return out;
}

function recordsOf(category: BulkCategory, e: Employee) {
  if (category === "family") return familyOf(e);
  if (category === "education") return educationOf(e);
  if (category === "experience") return experienceOf(e);
  return [];
}

/** Current values, as the export writes them. */
export function currentValues(
  category: BulkCategory,
  employeeId: string,
  recordId?: string,
): Values | undefined {
  const e = employees.find((x) => x.id === employeeId);
  if (!e) return undefined;
  if (category === "general") return generalValues(e);
  if (category === "emergency") return { ...e.emergencyContact };
  const rec = recordsOf(category, e).find((r) => r.id === recordId);
  return rec ? recordValues(category, rec) : undefined;
}

/** The template header and rows for the picked employees. */
export function bulkExport(category: BulkCategory, employeeIds: string[]) {
  const cat = BULK_CATEGORIES[category];
  const header = [
    "Employee ID*",
    "Employee name",
    ...(cat.multi ? ["Record ID"] : []),
    ...cat.fields.map((f) => (f.required ? `${f.label}*` : f.label)),
  ];
  const rows: string[][] = [];
  for (const id of employeeIds) {
    const e = employees.find((x) => x.id === id);
    if (!e) continue;
    if (!cat.multi) {
      const v = currentValues(category, id)!;
      rows.push([e.employeeId, e.fullName, ...cat.fields.map((f) => v[f.key] ?? "")]);
      continue;
    }
    const recs = recordsOf(category, e);
    if (!recs.length) rows.push([e.employeeId, e.fullName, "", ...cat.fields.map(() => "")]);
    for (const r of recs) {
      const v = recordValues(category, r);
      rows.push([e.employeeId, e.fullName, r.id, ...cat.fields.map((f) => v[f.key] ?? "")]);
    }
  }
  return { header, rows };
}

const isDate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s));
const isMonth = (s: string) => /^\d{4}-(0[1-9]|1[0-2])$/.test(s);
const isPhone = (s: string) => /^(\+62|0)8\d{7,12}$/.test(s.replace(/[\s-]/g, ""));

/** One field's problem in plain words, or null when the value is fine. */
export function checkValue(category: BulkCategory, key: string, value: string): string | null {
  if (!value) return null;
  const inList = (list: string[], what: string) =>
    list.some((x) => x.toLowerCase() === value.toLowerCase())
      ? null
      : `${what} must be one of ${list.join(", ")}.`;
  switch (key) {
    case "email":
      return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value) ? null : `"${value}" isn't a valid email.`;
    case "phone":
      return isPhone(value) ? null : `"${value}" isn't an Indonesian mobile number.`;
    case "birthDate":
      return isDate(value) ? null : "Birth date must be written as YYYY-MM-DD.";
    case "gender":
      return inList(GENDERS, "Gender");
    case "maritalStatus":
      return inList(MARITAL, "Marital status");
    case "religion":
      return inList(RELIGIONS, "Religion");
    case "bloodType":
      return inList(BLOOD, "Blood type");
    case "nik":
      return /^\d{16}$/.test(value)
        ? null
        : `NIK must be 16 digits (this one has ${value.replace(/\D/g, "").length}).`;
    case "relation":
      return inList(category === "family" ? FAMILY_REL : EMERGENCY_REL, "Relation");
    case "bpjsCovered":
      return inList(["Yes", "No"], "BPJS covered");
    case "level":
      return inList(EDU_LEVELS, "Level");
    case "startYear":
    case "endYear":
      return /^(19|20)\d{2}$/.test(value)
        ? null
        : `${key === "startYear" ? "Start" : "End"} year must be a 4-digit year.`;
    case "from":
    case "to":
      return isMonth(value) ? null : `"${value}" must be written as YYYY-MM.`;
    default:
      return null;
  }
}

/** Writes values the way the store keeps them (enum casing, booleans, numbers). */
function canonical(key: string, value: string): unknown {
  const pick = (list: string[]) =>
    list.find((x) => x.toLowerCase() === value.toLowerCase()) ?? value;
  switch (key) {
    case "gender":
      return pick(GENDERS);
    case "maritalStatus":
      return pick(MARITAL);
    case "religion":
      return pick(RELIGIONS);
    case "bloodType":
      return pick(BLOOD);
    case "relation":
      return pick([...FAMILY_REL, ...EMERGENCY_REL]);
    case "level":
      return pick(EDU_LEVELS);
    case "bpjsCovered":
      return value.toLowerCase() === "yes";
    case "startYear":
    case "endYear":
      return Number(value);
    case "email":
      return value.toLowerCase();
    default:
      return value;
  }
}

export interface BulkChange {
  employeeId: string;
  /** Existing record to change; null adds a new one (list categories only). */
  recordId: string | null;
  /** Only the fields that change. */
  values: Values;
}

export function applyBulkUpdate(category: BulkCategory, changes: BulkChange[]): Promise<number> {
  return mockRequest(() => {
    if (!changes.length) fail("Nothing to update.");
    // Uniqueness is checked against everyone before anything is written.
    for (const c of changes) {
      if (c.values.email) {
        const clash = employees.find(
          (x) => x.id !== c.employeeId && x.email.toLowerCase() === c.values.email.toLowerCase(),
        );
        if (clash) fail(`${c.values.email} is already used by ${clash.fullName}.`);
      }
      if (c.values.nik && category === "general") {
        const clash = employees.find((x) => x.id !== c.employeeId && x.nik === c.values.nik);
        if (clash) fail(`NIK ${c.values.nik} already belongs to ${clash.fullName}.`);
      }
    }
    for (const c of changes) {
      const e = must(
        employees.find((x) => x.id === c.employeeId),
        "Employee",
      );
      const patch = Object.fromEntries(
        Object.entries(c.values).map(([k, v]) => [k, canonical(k, v)]),
      );
      if (category === "general") {
        Object.assign(e, patch);
        e.fullName = e.lastName ? `${e.firstName} ${e.lastName}` : e.firstName;
      } else if (category === "emergency") {
        e.emergencyContact = {
          ...e.emergencyContact,
          ...(patch as Partial<Employee["emergencyContact"]>),
        };
      } else {
        const list = recordsOf(category, e) as (FamilyMember | EducationRecord | WorkExperience)[];
        const wasChild = (r: unknown) => (r as FamilyMember).relation === "Child";
        if (c.recordId) {
          const rec = must(
            list.find((r) => r.id === c.recordId),
            "Record",
          );
          const before = wasChild(rec);
          Object.assign(rec, patch);
          if (category === "family" && before !== wasChild(rec))
            e.children = Math.max(0, e.children + (wasChild(rec) ? 1 : -1));
        } else {
          const base: Record<string, unknown> =
            category === "family"
              ? { nik: "", occupation: "", bpjsCovered: false }
              : category === "education"
                ? { major: "", gpa: "" }
                : {};
          const rec = { ...base, ...patch, id: newId(category.slice(0, 3)) };
          list.push(rec as never);
          if (category === "family" && wasChild(rec)) e.children += 1;
        }
      }
    }
    return changes.length;
  }, 400);
}

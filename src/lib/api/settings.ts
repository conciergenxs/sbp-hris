/**
 * Settings API: company profiles, organization structure and locations.
 * Org changes mutate the shared arrays in src/mocks/data/company.ts so every
 * module sees new departments, levels, positions and sites immediately.
 */
import { mobileSetup, type MobileSetup } from "@/mocks/time/geo";
import { fail, mockRequest, must, newId } from "@/mocks/runtime";
import {
  branches,
  departments,
  entities,
  jobLevels,
  jobPositions,
  type Branch,
  type Department,
  type Entity,
  type JobLevel,
  type JobPosition,
} from "@/mocks/data/company";
import { employees } from "@/mocks/data/employees";
import { idr } from "@/lib/format";
import {
  branchMeta,
  departmentMeta,
  employmentStatuses,
  entityProfiles,
  type BranchMeta,
  type EmploymentStatusSetting,
  type EntityProfile,
} from "@/mocks/settings/org";
import { recordAudit } from "@/mocks/settings/audit";
import { checksFor, siteChecks, type SiteChecks } from "@/mocks/time/geo";

export type {
  EntityProfile,
  BranchMeta,
  EmploymentStatusSetting,
  DepartmentMeta,
} from "@/mocks/settings/org";

const active = () => employees.filter((e) => e.active);
const countBy = (
  key: "entityId" | "branchId" | "departmentId" | "levelId" | "positionId",
  id: string,
) => active().filter((e) => e[key] === id).length;

function diff<T extends object>(
  before: T,
  after: Partial<T>,
  labels: Partial<Record<keyof T, string>>,
) {
  const out: { field: string; before: string; after: string }[] = [];
  for (const k of Object.keys(labels) as (keyof T)[]) {
    if (k in after && String(before[k] ?? "") !== String(after[k] ?? "")) {
      out.push({
        field: labels[k]!,
        before: String(before[k] ?? "-"),
        after: String(after[k] ?? "-"),
      });
    }
  }
  return out;
}

// ── Company profile ───────────────────────────────────────────────────────

export interface CompanyProfile extends Entity {
  profile: EntityProfile;
  headcount: number;
  sites: number;
}

export function listCompanies() {
  return mockRequest((): CompanyProfile[] =>
    entities.map((e) => ({
      ...e,
      profile: entityProfiles[e.id]!,
      headcount: countBy("entityId", e.id),
      sites: branches.filter((b) => b.entityId === e.id).length,
    })),
  );
}

export type CompanyInput = Pick<
  Entity,
  "legalName" | "shortName" | "description" | "npwp" | "address" | "npp" | "jkkRate" | "payrollDate"
> &
  Omit<EntityProfile, "logoUrl" | "logoHue">;

const NPWP_RE = /^\d{2}\.\d{3}\.\d{3}\.\d-\d{3}\.\d{3}$/;

export function updateCompany(id: string, input: CompanyInput) {
  return mockRequest(() => {
    const e = must(
      entities.find((x) => x.id === id),
      "Company",
    );
    if (!input.legalName.trim().startsWith("PT ")) fail('The legal name must start with "PT ".');
    if (!NPWP_RE.test(input.npwp.trim())) fail("Enter the NPWP as 00.000.000.0-000.000.");
    if (!/^\d{8}$/.test(input.npp.trim())) fail("The NPP BPJS Ketenagakerjaan has 8 digits.");
    if (input.payrollDate < 1 || input.payrollDate > 28)
      fail("Choose a payroll date between the 1st and the 28th.");
    if (![0.24, 0.54, 0.89, 1.27, 1.74].includes(input.jkkRate)) fail("Choose a valid JKK rate.");
    if (input.email && !/^\S+@\S+\.\S+$/.test(input.email)) fail("Enter a valid email address.");
    const changes = diff(e, input, {
      legalName: "Legal name",
      npwp: "NPWP",
      npp: "NPP",
      payrollDate: "Payroll date",
      address: "Address",
      jkkRate: "JKK rate",
    });
    Object.assign(e, {
      legalName: input.legalName.trim(),
      shortName: input.shortName.trim() || input.legalName.replace(/^PT\s+/, ""),
      description: input.description.trim(),
      npwp: input.npwp.trim(),
      address: input.address.trim(),
      npp: input.npp.trim(),
      jkkRate: input.jkkRate,
      payrollDate: input.payrollDate,
    });
    const p = entityProfiles[id]!;
    Object.assign(p, {
      phone: input.phone,
      email: input.email,
      website: input.website,
      industry: input.industry,
      klu: input.klu,
      nib: input.nib,
      bpjsKesehatanCode: input.bpjsKesehatanCode,
      taxPersonName: input.taxPersonName,
      taxPersonNpwp: input.taxPersonNpwp,
      nitku: input.nitku,
      established: input.established,
      timezone: input.timezone,
    });
    recordAudit({
      module: "Settings",
      action: "Company profile updated",
      target: e.legalName,
      summary: changes.length
        ? `${changes.length} field${changes.length > 1 ? "s" : ""} changed`
        : "Profile details saved",
      changes,
      severity: "Notice",
    });
    return e;
  });
}

export function setCompanyLogo(id: string, logoUrl: string | null) {
  return mockRequest(() => {
    const e = must(
      entities.find((x) => x.id === id),
      "Company",
    );
    entityProfiles[id]!.logoUrl = logoUrl;
    recordAudit({
      module: "Settings",
      action: logoUrl ? "Company logo uploaded" : "Company logo removed",
      target: e.legalName,
      summary: "Used on payslips, letters and the employee app",
      severity: "Info",
    });
    return true;
  });
}

// ── Organization ──────────────────────────────────────────────────────────

export interface DepartmentRow extends Department {
  headId: string | null;
  active: boolean;
  costType: "Direct" | "Indirect";
  headcount: number;
  /** Including sub-departments. */
  totalHeadcount: number;
  positions: number;
}

export interface LevelRow extends JobLevel {
  headcount: number;
  positions: number;
  /** Actual salary range of active employees at this level. */
  actualMin: number | null;
  actualMax: number | null;
  belowBand: number;
  aboveBand: number;
}

export interface PositionRow extends JobPosition {
  headcount: number;
}

export interface StatusRow extends EmploymentStatusSetting {
  headcount: number;
}

function descendants(id: string): string[] {
  const kids = departments.filter((d) => d.parentId === id).map((d) => d.id);
  return [id, ...kids.flatMap(descendants)];
}

export function getOrganization() {
  return mockRequest(() => {
    const depRows: DepartmentRow[] = departments.map((d) => {
      const meta = departmentMeta[d.id] ?? {
        headId: null,
        active: true,
        costType: "Indirect" as const,
      };
      return {
        ...d,
        ...meta,
        headcount: countBy("departmentId", d.id),
        totalHeadcount: descendants(d.id).reduce((s, id) => s + countBy("departmentId", id), 0),
        positions: jobPositions.filter((p) => p.departmentId === d.id).length,
      };
    });
    const levels: LevelRow[] = [...jobLevels]
      .sort((a, b) => a.rank - b.rank)
      .map((l) => {
        const people = active().filter((e) => e.levelId === l.id);
        const salaries = people.map((e) => e.basicSalary);
        return {
          ...l,
          headcount: people.length,
          positions: jobPositions.filter((p) => p.levelId === l.id).length,
          actualMin: salaries.length ? Math.min(...salaries) : null,
          actualMax: salaries.length ? Math.max(...salaries) : null,
          belowBand: salaries.filter((s) => s < l.salaryMin).length,
          aboveBand: salaries.filter((s) => s > l.salaryMax).length,
        };
      });
    const positions: PositionRow[] = jobPositions.map((p) => ({
      ...p,
      headcount: countBy("positionId", p.id),
    }));
    const statuses: StatusRow[] = employmentStatuses.map((s) => ({
      ...s,
      headcount:
        s.id === "es-permanent" ||
        s.id === "es-probation" ||
        s.id === "es-internship" ||
        s.id === "es-contract-12"
          ? active().filter((e) => e.status === s.base).length
          : 0,
    }));
    return { departments: depRows, levels, positions, statuses };
  });
}

export interface DepartmentInput {
  id?: string;
  name: string;
  parentId: string | null;
  entityIds: string[];
  costCenter: string;
  headId: string | null;
  costType: "Direct" | "Indirect";
}

export function saveDepartment(input: DepartmentInput) {
  return mockRequest(() => {
    const name = input.name.trim();
    if (name.length < 2) fail("Enter the department name.");
    if (!/^CC-\d{3}$/.test(input.costCenter.trim())) fail("Use a cost center code like CC-410.");
    if (!input.entityIds.length) fail("Choose at least one company.");
    if (departments.some((d) => d.name.toLowerCase() === name.toLowerCase() && d.id !== input.id))
      fail("A department with this name already exists.");
    if (departments.some((d) => d.costCenter === input.costCenter.trim() && d.id !== input.id))
      fail("This cost center is already used by another department.");
    if (input.id && input.parentId && descendants(input.id).includes(input.parentId))
      fail("A department can't sit under one of its own sub-departments.");
    if (input.id) {
      const d = must(
        departments.find((x) => x.id === input.id),
        "Department",
      );
      const changes = diff(
        d,
        { ...input, costCenter: input.costCenter.trim() },
        { name: "Name", costCenter: "Cost center", parentId: "Parent" },
      );
      Object.assign(d, {
        name,
        parentId: input.parentId,
        entityIds: input.entityIds,
        costCenter: input.costCenter.trim(),
      });
      departmentMeta[d.id] = {
        ...(departmentMeta[d.id] ?? { active: true }),
        headId: input.headId,
        costType: input.costType,
        active: departmentMeta[d.id]?.active ?? true,
      };
      recordAudit({
        module: "Settings",
        action: "Department updated",
        target: name,
        summary: `Cost center ${d.costCenter}`,
        changes,
        severity: "Info",
      });
      return d;
    }
    const d: Department = {
      id: newId("dep"),
      name,
      parentId: input.parentId,
      entityIds: input.entityIds,
      costCenter: input.costCenter.trim(),
    };
    departments.push(d);
    departmentMeta[d.id] = { headId: input.headId, active: true, costType: input.costType };
    recordAudit({
      module: "Settings",
      action: "Department added",
      target: name,
      summary: `Cost center ${d.costCenter}`,
      severity: "Info",
    });
    return d;
  });
}

export function setDepartmentActive(id: string, isActive: boolean) {
  return mockRequest(() => {
    const d = must(
      departments.find((x) => x.id === id),
      "Department",
    );
    if (!isActive) {
      const n = descendants(id).reduce((s, x) => s + countBy("departmentId", x), 0);
      if (n) fail(`${n} active employees are in ${d.name}. Transfer them before deactivating it.`);
    }
    departmentMeta[id] = {
      ...(departmentMeta[id] ?? { headId: null, costType: "Indirect" }),
      active: isActive,
    };
    recordAudit({
      module: "Settings",
      action: isActive ? "Department activated" : "Department deactivated",
      target: d.name,
      summary: d.costCenter,
      severity: "Notice",
    });
    return true;
  });
}

export function deleteDepartment(id: string) {
  return mockRequest(() => {
    const d = must(
      departments.find((x) => x.id === id),
      "Department",
    );
    if (departments.some((x) => x.parentId === id))
      fail("Move or delete its sub-departments first.");
    if (countBy("departmentId", id) || employees.some((e) => e.departmentId === id))
      fail(`Employees are linked to ${d.name}. Deactivate it instead.`);
    if (jobPositions.some((p) => p.departmentId === id))
      fail("Job positions belong to this department. Move them first.");
    departments.splice(departments.indexOf(d), 1);
    delete departmentMeta[id];
    recordAudit({
      module: "Settings",
      action: "Department deleted",
      target: d.name,
      summary: d.costCenter,
      severity: "Notice",
    });
    return true;
  });
}

export interface LevelInput {
  id?: string;
  name: string;
  grade: string;
  salaryMin: number;
  salaryMax: number;
}

export function saveLevel(input: LevelInput) {
  return mockRequest(() => {
    const name = input.name.trim();
    if (!name) fail("Enter the job level name.");
    if (!/^G\d{1,2}$/.test(input.grade.trim())) fail("Use a grade code like G5.");
    // With salary bands hidden the form sends none: keep the level's band (or none).
    const bandGiven = input.salaryMin > 0 || input.salaryMax > 0;
    if (bandGiven) {
      if (!(input.salaryMin > 0)) fail("Enter the minimum salary.");
      if (input.salaryMax <= input.salaryMin) fail("The maximum must be higher than the minimum.");
      const umk = Math.min(...branches.map((b) => b.umk));
      if (input.salaryMin < umk) fail(`The minimum can't be below the lowest UMK (${idr(umk)}).`);
    }
    if (jobLevels.some((l) => l.grade === input.grade.trim() && l.id !== input.id))
      fail("This grade is already used by another level.");
    if (input.id) {
      const l = must(
        jobLevels.find((x) => x.id === input.id),
        "Job level",
      );
      const changes = diff(l, input, {
        name: "Name",
        grade: "Grade",
        salaryMin: "Band minimum",
        salaryMax: "Band maximum",
      }).map((c) =>
        c.field.startsWith("Band")
          ? { ...c, before: idr(Number(c.before)), after: idr(Number(c.after)) }
          : c,
      );
      Object.assign(l, {
        name,
        grade: input.grade.trim(),
        salaryMin: input.salaryMin,
        salaryMax: input.salaryMax,
      });
      recordAudit({
        module: "Settings",
        action: "Salary band updated",
        target: `${l.name} (${l.grade})`,
        summary: `${idr(l.salaryMin)} to ${idr(l.salaryMax)}`,
        changes,
        severity: "Notice",
      });
      return l;
    }
    const rank = Math.max(0, ...jobLevels.map((l) => l.rank)) + 1;
    const l: JobLevel = {
      id: newId("lv"),
      rank,
      name,
      grade: input.grade.trim(),
      salaryMin: input.salaryMin,
      salaryMax: input.salaryMax,
    };
    jobLevels.push(l);
    recordAudit({
      module: "Settings",
      action: "Job level added",
      target: `${name} (${l.grade})`,
      summary: `${idr(l.salaryMin)} to ${idr(l.salaryMax)}`,
      severity: "Notice",
    });
    return l;
  });
}

export function deleteLevel(id: string) {
  return mockRequest(() => {
    const l = must(
      jobLevels.find((x) => x.id === id),
      "Job level",
    );
    if (employees.some((e) => e.levelId === id))
      fail(`Employees are at ${l.name}. It can't be deleted.`);
    if (jobPositions.some((p) => p.levelId === id))
      fail("Job positions use this level. Change them first.");
    jobLevels.splice(jobLevels.indexOf(l), 1);
    recordAudit({
      module: "Settings",
      action: "Job level deleted",
      target: l.name,
      summary: l.grade,
      severity: "Notice",
    });
    return true;
  });
}

export interface PositionInput {
  id?: string;
  name: string;
  departmentId: string;
  levelId: string;
}

export function savePosition(input: PositionInput) {
  return mockRequest(() => {
    const name = input.name.trim();
    if (name.length < 2) fail("Enter the position name.");
    must(
      departments.find((d) => d.id === input.departmentId),
      "Department",
    );
    must(
      jobLevels.find((l) => l.id === input.levelId),
      "Job level",
    );
    if (
      jobPositions.some(
        (p) =>
          p.name.toLowerCase() === name.toLowerCase() &&
          p.departmentId === input.departmentId &&
          p.id !== input.id,
      )
    ) {
      fail("This position already exists in the department.");
    }
    if (input.id) {
      const p = must(
        jobPositions.find((x) => x.id === input.id),
        "Position",
      );
      Object.assign(p, { name, departmentId: input.departmentId, levelId: input.levelId });
      recordAudit({
        module: "Settings",
        action: "Job position updated",
        target: name,
        summary: "Position details saved",
        severity: "Info",
      });
      return p;
    }
    const p: JobPosition = {
      id: newId("pos"),
      name,
      departmentId: input.departmentId,
      levelId: input.levelId,
    };
    jobPositions.push(p);
    recordAudit({
      module: "Settings",
      action: "Job position added",
      target: name,
      summary: departments.find((d) => d.id === p.departmentId)?.name ?? "",
      severity: "Info",
    });
    return p;
  });
}

export function deletePosition(id: string) {
  return mockRequest(() => {
    const p = must(
      jobPositions.find((x) => x.id === id),
      "Position",
    );
    const n = employees.filter((e) => e.positionId === id).length;
    if (n) fail(`${n} employees hold this position. It can't be deleted.`);
    jobPositions.splice(jobPositions.indexOf(p), 1);
    recordAudit({
      module: "Settings",
      action: "Job position deleted",
      target: p.name,
      summary: "Removed",
      severity: "Notice",
    });
    return true;
  });
}

export type StatusInput = Omit<EmploymentStatusSetting, "id" | "system" | "active"> & {
  id?: string;
};

export function saveEmploymentStatus(input: StatusInput) {
  return mockRequest(() => {
    const name = input.name.trim();
    if (!name) fail("Enter the status name.");
    if (input.hasEndDate && !(input.defaultMonths && input.defaultMonths > 0))
      fail("Enter the default length in months.");
    if (input.agreement === "PKWT" && (input.defaultMonths ?? 0) > 60)
      fail("A PKWT can't exceed 5 years in total (PP 35/2021).");
    if (input.agreement === "Probation" && (input.defaultMonths ?? 0) > 3)
      fail("Probation can't exceed 3 months (UU Cipta Kerja).");
    if (input.agreement === "Internship" && (input.defaultMonths ?? 0) > 12)
      fail("An internship can't exceed a year (Permenaker 6/2020).");
    if (input.reminderDays.some((d) => !(d > 0 && d <= 180)))
      fail("Reminder days must be between 1 and 180.");
    if (
      employmentStatuses.some(
        (s) => s.name.toLowerCase() === name.toLowerCase() && s.id !== input.id,
      )
    )
      fail("A status with this name already exists.");
    const reminderDays = [...new Set(input.reminderDays)].sort((a, b) => b - a);
    if (input.id) {
      const s = must(
        employmentStatuses.find((x) => x.id === input.id),
        "Employment status",
      );
      Object.assign(s, {
        ...input,
        name,
        reminderDays,
        defaultMonths: input.hasEndDate ? input.defaultMonths : null,
        base: s.system ? s.base : input.base,
        agreement: s.system ? s.agreement : input.agreement,
      });
      recordAudit({
        module: "Settings",
        action: "Employment status updated",
        target: name,
        summary: s.hasEndDate
          ? `${s.defaultMonths} months, reminders ${reminderDays.join(", ")} days before`
          : "No end date",
        severity: "Info",
      });
      return s;
    }
    const s: EmploymentStatusSetting = {
      ...input,
      id: newId("es"),
      name,
      reminderDays,
      defaultMonths: input.hasEndDate ? input.defaultMonths : null,
      system: false,
      active: true,
    };
    employmentStatuses.push(s);
    recordAudit({
      module: "Settings",
      action: "Employment status added",
      target: name,
      summary: s.agreement,
      severity: "Info",
    });
    return s;
  });
}

export function deleteEmploymentStatus(id: string) {
  return mockRequest(() => {
    const s = must(
      employmentStatuses.find((x) => x.id === id),
      "Employment status",
    );
    if (s.system) fail("Default statuses can be edited but not deleted.");
    employmentStatuses.splice(employmentStatuses.indexOf(s), 1);
    recordAudit({
      module: "Settings",
      action: "Employment status deleted",
      target: s.name,
      summary: "Removed",
      severity: "Notice",
    });
    return true;
  });
}

// ── Locations ─────────────────────────────────────────────────────────────

export interface LocationRow extends Branch {
  meta: BranchMeta;
  headcount: number;
  checks: SiteChecks;
}

export function listLocations() {
  return mockRequest((): LocationRow[] =>
    branches.map((b) => ({
      ...b,
      meta: branchMeta[b.id] ?? {
        code: b.id.toUpperCase(),
        phone: "",
        attendance: "SBP People app",
        active: true,
      },
      headcount: countBy("branchId", b.id),
      checks: checksFor(b.id),
    })),
  );
}

export interface LocationInput {
  id?: string;
  name: string;
  code: string;
  entityId: string;
  kind: Branch["kind"];
  address: string;
  city: string;
  umk: number;
  phone: string;
  attendance: BranchMeta["attendance"];
  lat: number;
  lng: number;
  /** Attendance radius in metres. */
  radius: number;
  faceThreshold: number;
}

export function saveLocation(input: LocationInput) {
  return mockRequest(() => {
    const name = input.name.trim();
    if (name.length < 3) fail("Enter the location name.");
    if (!/^[A-Z]{2}-[A-Z]{3}$/.test(input.code.trim())) fail("Use a site code like GD-DDP.");
    must(
      entities.find((e) => e.id === input.entityId),
      "Company",
    );
    if (!input.address.trim()) fail("Enter the address.");
    if (input.faceThreshold < 50 || input.faceThreshold > 99)
      fail("Set the face match threshold between 50% and 99%.");
    if (!(input.lat >= -11 && input.lat <= 6 && input.lng >= 95 && input.lng <= 141))
      fail("Enter coordinates in Indonesia, for example -6.2215, 106.5096.");
    if (input.radius < 30 || input.radius > 1000)
      fail("Set the attendance radius between 30 m and 1,000 m.");
    if (input.umk < 2_000_000) fail("Enter the UMK of the regency or city.");
    if (
      Object.entries(branchMeta).some(([id, m]) => m.code === input.code.trim() && id !== input.id)
    )
      fail("This site code is already in use.");
    const meta: BranchMeta = {
      code: input.code.trim(),
      phone: input.phone.trim(),
      attendance: input.attendance,
      active: branchMeta[input.id ?? ""]?.active ?? true,
    };
    const checks = { face: input.faceThreshold, radius: Math.round(input.radius) };
    if (input.id) {
      const b = must(
        branches.find((x) => x.id === input.id),
        "Location",
      );
      const before = checksFor(b.id);
      const changes = diff(b, input, {
        name: "Name",
        address: "Address",
        umk: "UMK",
      });
      if (before.face !== checks.face)
        changes.push({
          field: "Face match threshold",
          before: `${before.face}%`,
          after: `${checks.face}%`,
        });
      if (before.radius !== checks.radius)
        changes.push({
          field: "Attendance radius",
          before: `${before.radius} m`,
          after: `${checks.radius} m`,
        });
      if (b.lat !== input.lat || b.lng !== input.lng)
        changes.push({
          field: "Pin",
          before: `${b.lat ?? "-"}, ${b.lng ?? "-"}`,
          after: `${input.lat}, ${input.lng}`,
        });
      Object.assign(b, {
        name,
        entityId: input.entityId,
        kind: input.kind,
        address: input.address.trim(),
        city: input.city.trim(),
        lat: input.lat,
        lng: input.lng,
        umk: input.umk,
      });
      branchMeta[b.id] = meta;
      siteChecks[b.id] = checks;
      recordAudit({
        module: "Settings",
        action: "Location updated",
        target: name,
        summary: `Radius ${checks.radius} m, face ${checks.face}%, UMK ${idr(b.umk)}`,
        changes,
        severity: "Notice",
      });
      return b;
    }
    const b: Branch = {
      id: newId("br"),
      entityId: input.entityId,
      name,
      kind: input.kind,
      address: input.address.trim(),
      city: input.city.trim(),
      lat: input.lat,
      lng: input.lng,
      umk: input.umk,
    };
    branches.push(b);
    branchMeta[b.id] = meta;
    siteChecks[b.id] = checks;
    recordAudit({
      module: "Settings",
      action: "Location added",
      target: name,
      summary: `${input.city}, radius ${checks.radius} m, face ${checks.face}%`,
      severity: "Notice",
    });
    return b;
  });
}

export function setLocationActive(id: string, isActive: boolean) {
  return mockRequest(() => {
    const b = must(
      branches.find((x) => x.id === id),
      "Location",
    );
    if (!isActive && countBy("branchId", id))
      fail(`${countBy("branchId", id)} active employees work at ${b.name}. Transfer them first.`);
    branchMeta[id] = { ...branchMeta[id]!, active: isActive };
    recordAudit({
      module: "Settings",
      action: isActive ? "Location activated" : "Location deactivated",
      target: b.name,
      summary: b.city,
      severity: "Notice",
    });
    return true;
  });
}

// ── Live attendance: Mobile set up ─────────────────────────────────────────

export function getMobileSetup(): Promise<MobileSetup> {
  return mockRequest(() => ({ ...mobileSetup }));
}

/** Talenta's Mobile set up. Face recognition needs the selfie, so it turns off with it. */
export function updateMobileSetup(patch: Partial<MobileSetup>): Promise<MobileSetup> {
  return mockRequest(() => {
    Object.assign(mobileSetup, patch);
    if (!mobileSetup.selfieRequired) mobileSetup.faceRecognition = false;
    return { ...mobileSetup };
  });
}

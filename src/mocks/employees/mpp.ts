/**
 * Manpower planning as Talenta models it: a plan per job position (and site)
 * with the planned headcount for every month of a year, uploaded from a
 * template and logged in Planning history; requisitions (new headcount or
 * replacement) checked against the plan and approved once by the Super Admin;
 * and form settings that decide which request fields show and whether a
 * request may exceed the plan.
 *
 * Seeds use their own RNG so the employees store seed is untouched.
 */
import { employees, people } from "@/mocks/data/employees";
import { branchById, positionById } from "@/mocks/data/company";
import { createRng } from "@/mocks/rng";
import { today } from "@/mocks/dates";
import { mppRequests, type MppRequest } from "@/mocks/employees/store";

export interface PositionPlan {
  id: string;
  year: number;
  entityId: string;
  branchId: string;
  positionId: string;
  departmentId: string;
  /** Planned headcount for January to December. */
  months: number[];
  /** Yearly salary budget for the planned headcount (basic × 13). */
  budget: number;
}

export interface PlanUpload {
  id: string;
  year: number;
  fileName: string;
  rows: number;
  status: "Success" | "Failed";
  error?: string;
  note: string;
  updatedById: string;
  updatedAt: string;
}

export type WorkplaceType = "On site" | "Hybrid" | "Remote";

export interface RequisitionExtras {
  /** Last month of a fixed period; null for open-ended. */
  endMonth: string | null;
  workplaceType: WorkplaceType | null;
  recruiterNote: string;
  /** The requester's note for the approver. */
  approverNote: string;
  createdById: string;
}

export type MppField =
  "jobLevel" | "department" | "site" | "workplaceType" | "description" | "attachment";

export interface MppSettings {
  fields: Record<MppField, { enabled: boolean; mandatory: boolean }>;
  approverNotesMandatory: boolean;
  approverAttachment: boolean;
  /** Allow requests above the remaining planned headcount. */
  allowExceed: boolean;
}

export const MPP_FIELD_LABELS: Record<MppField, string> = {
  jobLevel: "Job level",
  department: "Department",
  site: "Site",
  workplaceType: "Workplace type",
  description: "Description",
  attachment: "Attachment",
};

export const positionPlans: PositionPlan[] = [];
export const planUploads: PlanUpload[] = [];
export const requisitionExtras = new Map<string, RequisitionExtras>();
export const mppSettings: MppSettings = {
  fields: {
    jobLevel: { enabled: true, mandatory: false },
    department: { enabled: true, mandatory: true },
    site: { enabled: true, mandatory: true },
    workplaceType: { enabled: true, mandatory: false },
    description: { enabled: true, mandatory: true },
    attachment: { enabled: true, mandatory: false },
  },
  approverNotesMandatory: false,
  approverAttachment: false,
  allowExceed: false,
};

export const MONTHS_SHORT = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

const monthIndex = (key: string) => Number(key.slice(5, 7)) - 1;

/** "2027-01" plus n months. */
export function addMonthKey(key: string, n: number): string {
  const [y, m] = key.split("-").map(Number);
  const d = new Date(y!, m! - 1 + n, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

function seed() {
  const year = today().getFullYear();
  const hc = people.hcManager();
  const payroll = people.payroll();
  const rng = createRng(31_12_2026);

  // Fields the older requests didn't carry.
  const office = (q: MppRequest) => q.branchId === "br-asemka";
  for (const q of mppRequests) {
    const seasonal = q.positionId === "pos-assembly" || q.positionId === "pos-sewing";
    requisitionExtras.set(q.id, {
      endMonth: seasonal && q.employmentStatus === "Contract" ? addMonthKey(q.startMonth, 5) : null,
      workplaceType: office(q) ? "Hybrid" : "On site",
      recruiterNote: seasonal
        ? "Prioritise candidates with sewing or assembly experience; walk-in test on site."
        : office(q)
          ? "Portfolio or past campaign results required."
          : "",
      approverNote: "",
      createdById: payroll.id,
    });
  }

  // Current headcount per position and site.
  const groups = new Map<string, { positionId: string; branchId: string; ids: string[] }>();
  for (const e of employees) {
    if (!e.active) continue;
    const k = `${e.positionId}|${e.branchId}`;
    const g = groups.get(k) ?? { positionId: e.positionId, branchId: e.branchId, ids: [] };
    g.ids.push(e.id);
    groups.set(k, g);
  }
  // Requests that the next year's plan already makes room for.
  const asked = (positionId: string, branchId: string) =>
    mppRequests.filter(
      (r) =>
        r.positionId === positionId &&
        r.branchId === branchId &&
        r.status !== "rejected" &&
        r.status !== "cancelled",
    );

  for (const g of groups.values()) {
    const pos = positionById(g.positionId);
    const br = branchById(g.branchId);
    if (!pos || !br) continue;
    const c = g.ids.length;
    const avg =
      g.ids.reduce((s, id) => s + (employees.find((e) => e.id === id)?.basicSalary ?? 0), 0) /
      Math.max(1, c);
    const production = ["dep-prod", "dep-wh", "dep-qc"].includes(pos.departmentId);
    for (const y of [year - 1, year, year + 1]) {
      const r = createRng(rng.int(1, 1_000_000));
      let months: number[];
      if (y < year) {
        months = Array.from({ length: 12 }, (_, i) =>
          Math.max(0, c - (i < 6 && r.chance(0.3) ? 1 : 0)),
        );
      } else if (y === year) {
        const drift = production && c > 10 ? r.int(0, 2) : r.chance(0.2) ? 1 : 0;
        months = Array.from({ length: 12 }, (_, i) => c + (i >= 9 ? drift : 0));
      } else {
        // Next year: room for the requests already in, plus the Ramadan peak
        // (Feb to Mar) on big production lines.
        const base = Array.from({ length: 12 }, () => c);
        for (const q of asked(g.positionId, g.branchId)) {
          if (!q.startMonth.startsWith(String(y)) && q.startMonth > `${y}-12`) continue;
          const from = q.startMonth.startsWith(String(y)) ? monthIndex(q.startMonth) : 0;
          const ext = requisitionExtras.get(q.id);
          const to =
            ext?.endMonth && ext.endMonth.startsWith(String(y)) ? monthIndex(ext.endMonth) : 11;
          if (q.startMonth < `${y}-01` && q.status === "approved" && q.filled >= q.headcount)
            continue;
          for (let i = from; i <= to; i++)
            base[i] += q.headcount - (q.startMonth < `${y}-01` ? q.filled : 0);
        }
        const peak = production && c > 12 ? r.int(2, 4) : 0;
        const growth = production && c > 20 ? r.int(0, 3) : r.chance(0.15) ? 1 : 0;
        months = base.map((v, i) => v + (i === 1 || i === 2 ? peak : 0) + (i >= 6 ? growth : 0));
      }
      const peakPlan = Math.max(...months);
      positionPlans.push({
        id: `pp-${y}-${g.positionId}-${g.branchId}`,
        year: y,
        entityId: br.entityId,
        branchId: g.branchId,
        positionId: g.positionId,
        departmentId: pos.departmentId,
        months,
        budget: Math.round((peakPlan * avg * 13) / 1_000_000) * 1_000_000,
      });
    }
  }

  // One approval, by the Super Admin, as with transfers.
  for (const q of mppRequests) {
    const acted = q.steps.filter((s) => s.actedAt).map((s) => s.actedAt!);
    const last = acted.sort().pop();
    const note = q.steps.find((s) => s.note)?.note;
    const step =
      q.status === "pending"
        ? { approverId: hc.id, status: "waiting" as const }
        : {
            approverId: hc.id,
            status:
              q.status === "approved"
                ? ("approved" as const)
                : q.status === "rejected"
                  ? ("rejected" as const)
                  : ("cancelled" as const),
            actedAt: last ?? q.submittedAt,
            note,
          };
    q.steps = [step];
  }

  planUploads.push(
    {
      id: "pu-1",
      year,
      fileName: `MPP_${year}_v1.csv`,
      rows: groups.size,
      status: "Success",
      note: `Plan for ${year} from the budget meeting`,
      updatedById: hc.id,
      updatedAt: `${year - 1}-12-09T10:12:00+07:00`,
    },
    {
      id: "pu-2",
      year,
      fileName: `MPP_${year}_midyear.csv`,
      rows: 14,
      status: "Success",
      note: "Mid-year revision for Q4 production",
      updatedById: payroll.id,
      updatedAt: `${year}-06-03T14:40:00+07:00`,
    },
    {
      id: "pu-3",
      year: year + 1,
      fileName: `MPP_${year + 1}_draft.csv`,
      rows: 0,
      status: "Failed",
      error: 'Row 12: job position "Packing Operator" does not exist. Row 31: site is empty.',
      note: "First draft from site HR",
      updatedById: payroll.id,
      updatedAt: `${year}-11-18T09:05:00+07:00`,
    },
    {
      id: "pu-4",
      year: year + 1,
      fileName: `MPP_${year + 1}_v1.csv`,
      rows: groups.size,
      status: "Success",
      note: `Plan for ${year + 1}, Ramadan peak included`,
      updatedById: payroll.id,
      updatedAt: `${year}-11-18T15:22:00+07:00`,
    },
    {
      id: "pu-5",
      year: year - 1,
      fileName: `MPP_${year - 1}_v2.csv`,
      rows: groups.size - 6,
      status: "Success",
      note: "",
      updatedById: hc.id,
      updatedAt: `${year - 2}-12-14T11:00:00+07:00`,
    },
  );
}
seed();

import { fail, mockRequest, must, newId } from "@/mocks/runtime";
import { employees, people } from "@/mocks/data/employees";
import { branchById, positionById, type EmploymentStatus } from "@/mocks/data/company";
import { today } from "@/mocks/dates";
import { accounts } from "@/mocks/data/users";
import { mppRequests, nextNumber, type MppRequest } from "@/mocks/employees/store";
import type { InboxStep } from "@/mocks/inbox";
import {
  addMonthKey,
  mppSettings,
  planUploads,
  positionPlans,
  requisitionExtras,
  type MppSettings,
  type PlanUpload,
  type PositionPlan,
  type RequisitionExtras,
  type WorkplaceType,
} from "@/mocks/employees/mpp";

export type {
  MppSettings,
  PlanUpload,
  PositionPlan,
  RequisitionExtras,
  WorkplaceType,
} from "@/mocks/employees/mpp";
export { MONTHS_SHORT, MPP_FIELD_LABELS, addMonthKey } from "@/mocks/employees/mpp";

const year = () => today().getFullYear();

export function planYears(): number[] {
  return [...new Set(positionPlans.map((p) => p.year))].sort();
}

export interface PlanRow extends PositionPlan {
  current: number;
  /** Headcount in requisitions waiting or approved and not yet hired, per month. */
  requested: number[];
}

const activeAt = (positionId: string, branchId: string) =>
  employees.filter((e) => e.active && e.positionId === positionId && e.branchId === branchId)
    .length;

const inMonth = (q: MppRequest, key: string) => {
  const end = requisitionExtras.get(q.id)?.endMonth ?? "9999-12";
  return q.startMonth <= key && key <= end;
};

const openRequested = (q: MppRequest) =>
  q.status === "pending"
    ? q.headcount
    : q.status === "approved" && q.hiringStatus !== "Filled"
      ? q.headcount - q.filled
      : 0;

export function listPlan(y: number): Promise<PlanRow[]> {
  return mockRequest(() =>
    positionPlans
      .filter((p) => p.year === y)
      .map((p) => ({
        ...p,
        current: activeAt(p.positionId, p.branchId),
        requested: p.months.map((_, i) => {
          const key = `${y}-${String(i + 1).padStart(2, "0")}`;
          return mppRequests
            .filter(
              (q) => q.positionId === p.positionId && q.branchId === p.branchId && inMonth(q, key),
            )
            .reduce((s, q) => s + openRequested(q), 0);
        }),
      })),
  );
}

/** How much room the plan leaves for a request starting in `month`. */
export function planCheck(positionId: string, branchId: string, month: string) {
  const plan = positionPlans.find(
    (p) =>
      p.positionId === positionId &&
      p.branchId === branchId &&
      p.year === Number(month.slice(0, 4)),
  );
  const current = activeAt(positionId, branchId);
  const requested = mppRequests
    .filter((q) => q.positionId === positionId && q.branchId === branchId && inMonth(q, month))
    .reduce((s, q) => s + openRequested(q), 0);
  if (!plan) return { hasPlan: false as const, current, requested, planned: 0, available: 0 };
  const planned = plan.months[Number(month.slice(5)) - 1] ?? 0;
  return {
    hasPlan: true as const,
    current,
    requested,
    planned,
    available: Math.max(0, planned - current - requested),
  };
}

export interface PlanImportRow {
  positionId: string;
  branchId: string;
  months: number[];
}

/** Create planning: the uploaded rows replace the year's plan for those positions and sites. */
export function importPlan(input: {
  year: number;
  note: string;
  fileName: string;
  rows: PlanImportRow[];
  byId: string;
}): Promise<number> {
  return mockRequest(() => {
    if (!input.rows.length) fail("The file has no valid rows.");
    for (const r of input.rows) {
      const pos = must(positionById(r.positionId), "Job position");
      const br = must(branchById(r.branchId), "Site");
      const id = `pp-${input.year}-${r.positionId}-${r.branchId}`;
      const avg =
        employees
          .filter((e) => e.active && e.positionId === r.positionId)
          .reduce((s, e, _i, a) => s + e.basicSalary / a.length, 0) || br.umk;
      const plan: PositionPlan = {
        id,
        year: input.year,
        entityId: br.entityId,
        branchId: br.id,
        positionId: pos.id,
        departmentId: pos.departmentId,
        months: r.months,
        budget: Math.round((Math.max(...r.months) * avg * 13) / 1_000_000) * 1_000_000,
      };
      const i = positionPlans.findIndex((p) => p.id === id);
      if (i >= 0) positionPlans[i] = plan;
      else positionPlans.push(plan);
    }
    planUploads.unshift({
      id: newId("pu"),
      year: input.year,
      fileName: input.fileName,
      rows: input.rows.length,
      status: "Success",
      note: input.note.trim(),
      updatedById: input.byId,
      updatedAt: new Date().toISOString(),
    });
    return input.rows.length;
  }, 350);
}

export function listPlanUploads(): Promise<PlanUpload[]> {
  return mockRequest(() => [...planUploads].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)));
}

export function getMppSettings(): Promise<MppSettings> {
  return mockRequest(() => structuredClone(mppSettings));
}

export function saveMppSettings(next: MppSettings): Promise<void> {
  return mockRequest(() => {
    Object.assign(mppSettings, structuredClone(next));
  });
}

/** Read synchronously by the request form. */
export function mppSettingsNow(): MppSettings {
  return mppSettings;
}

export function requisitionExtrasOf(id: string): RequisitionExtras | null {
  return requisitionExtras.get(id) ?? null;
}

/** Requisitions take one approval: the Super Admin. Theirs are approved on creation. */
export function requisitionApprover(): string {
  return people.hcManager().id;
}

const isSuperAdmin = (employeeId: string) =>
  accounts.some((a) => a.employeeId === employeeId && a.role === "super-admin");

export function createRequisition(input: {
  type: MppRequest["type"];
  positionId: string;
  branchId: string;
  levelId: string | null;
  employmentStatus: EmploymentStatus;
  headcount: number;
  startMonth: string;
  endMonth: string | null;
  replacedEmployeeId: string | null;
  workplaceType: WorkplaceType | null;
  description: string;
  approverNote: string;
  recruiterNote: string;
  createdById: string;
}): Promise<MppRequest> {
  return mockRequest(() => {
    const pos = must(positionById(input.positionId), "Job position");
    const br = must(branchById(input.branchId), "Site");
    const f = mppSettings.fields;
    if (input.headcount < 1) fail("Request at least 1 headcount.");
    if (input.type === "Replacement" && !input.replacedEmployeeId)
      fail("Choose the employee being replaced.");
    if (input.endMonth && input.endMonth < input.startMonth)
      fail("The period can't end before it starts.");
    if (f.description.enabled && f.description.mandatory && !input.description.trim())
      fail("Add a description for the approver and recruiter.");
    if (f.workplaceType.enabled && f.workplaceType.mandatory && !input.workplaceType)
      fail("Choose the workplace type.");
    const room = planCheck(pos.id, br.id, input.startMonth);
    if (room.hasPlan && !mppSettings.allowExceed && input.headcount > room.available)
      fail(
        room.available
          ? `The plan leaves room for ${room.available} more. Lower the headcount or update the plan.`
          : "The plan has no room left for this position and month. Update the plan first.",
      );
    const now = new Date().toISOString();
    const auto = isSuperAdmin(input.createdById);
    const steps: InboxStep[] = auto
      ? [
          {
            approverId: input.createdById,
            status: "approved",
            actedAt: now,
            note: "Requested by Super Admin, approved on creation",
          },
        ]
      : [{ approverId: requisitionApprover(), status: "waiting" }];
    const r: MppRequest = {
      id: newId("mpr"),
      number: nextNumber("MPP", 60),
      type: input.type,
      positionId: pos.id,
      entityId: br.entityId,
      branchId: br.id,
      departmentId: pos.departmentId,
      levelId: input.levelId ?? pos.levelId,
      employmentStatus: input.employmentStatus,
      headcount: input.type === "Replacement" ? 1 : input.headcount,
      startMonth: input.startMonth,
      replacedEmployeeId: input.replacedEmployeeId,
      justification: input.description.trim(),
      requesterId: input.createdById,
      submittedAt: now,
      status: auto ? "approved" : "pending",
      steps,
      hiringStatus: "Hiring not started",
      filled: 0,
    };
    mppRequests.push(r);
    requisitionExtras.set(r.id, {
      endMonth: input.endMonth,
      workplaceType: input.workplaceType,
      recruiterNote: input.recruiterNote.trim(),
      approverNote: input.approverNote.trim(),
      createdById: input.createdById,
    });
    return r;
  }, 300);
}

/** Months a request can start in: this month and the next 17. */
export function requestMonths(): string[] {
  const start = `${year()}-${String(today().getMonth() + 1).padStart(2, "0")}`;
  return Array.from({ length: 18 }, (_, i) => addMonthKey(start, i));
}

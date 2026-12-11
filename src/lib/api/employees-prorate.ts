/** Prorate settings: list and bulk update (Talenta's Import/Export prorate). */
import { fail, mockRequest } from "@/mocks/runtime";
import { employeeById, employees } from "@/mocks/data/employees";
import {
  isCustomProrate,
  prorateOf,
  setProrate,
  type ProrateSetting,
  type ProrateType,
} from "@/mocks/employees/prorate";

export { PRORATE_TYPES, isCustomProrate, prorateLabel, prorateOf } from "@/mocks/employees/prorate";
export type { ProrateSetting, ProrateType } from "@/mocks/employees/prorate";

export interface ProrateRow extends ProrateSetting {
  employeeId: string;
}

export function listProrate(): Promise<ProrateRow[]> {
  return mockRequest(() =>
    employees.filter((e) => e.active).map((e) => ({ employeeId: e.id, ...prorateOf(e) })),
  );
}

export interface ProrateUpdate {
  employeeId: string;
  type: ProrateType;
  days: number | null;
}

export function updateProrate(rows: ProrateUpdate[]): Promise<number> {
  return mockRequest(() => {
    if (!rows.length) fail("There are no rows to update.");
    const now = new Date().toISOString();
    for (const r of rows) {
      const e = employeeById(r.employeeId);
      if (!e) fail("One of the employees no longer exists.");
      if (isCustomProrate(r.type) && !(r.days && r.days >= 1 && r.days <= 31))
        fail(`${e.fullName}: a custom prorate needs 1 to 31 days.`);
      setProrate(e.id, {
        type: r.type,
        days: isCustomProrate(r.type) ? r.days : null,
        updatedAt: now,
      });
    }
    return rows.length;
  }, 300);
}

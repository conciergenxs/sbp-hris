import { fail, mockRequest, must } from "@/mocks/runtime";
import { today } from "@/mocks/dates";
import { employeeById } from "@/mocks/data/employees";
import { ptkpAdjustments, type PtkpAdjustment, type PtkpChange } from "@/mocks/employees/ptkp";

export type { PtkpAdjustment, PtkpChange } from "@/mocks/employees/ptkp";

export interface PtkpChangeRow extends PtkpChange {
  adjustmentId: string;
  number: string;
  taxYear: number;
  createdAt: string;
  createdById: string;
  /** In effect since 1 January of the tax year. */
  applied: boolean;
}

const thisYear = () => today().getFullYear();

/** Tax years HR can still record a change for (Talenta: the next tax year). */
export function adjustableTaxYears(): number[] {
  return [thisYear() + 1];
}

export function listPtkpChanges(): Promise<PtkpChangeRow[]> {
  return mockRequest(() =>
    ptkpAdjustments.flatMap((a) =>
      a.changes.map((c) => ({
        ...c,
        adjustmentId: a.id,
        number: a.number,
        taxYear: a.taxYear,
        createdAt: a.createdAt,
        createdById: a.createdById,
        applied: a.taxYear <= thisYear(),
      })),
    ),
  );
}

/** The status an employee will have from the next tax year, if a change is recorded. */
export function scheduledPtkp(employeeId: string): PtkpChangeRow | null {
  for (const a of ptkpAdjustments) {
    if (a.taxYear <= thisYear()) continue;
    const c = a.changes.find((x) => x.employeeId === employeeId);
    if (c)
      return {
        ...c,
        adjustmentId: a.id,
        number: a.number,
        taxYear: a.taxYear,
        createdAt: a.createdAt,
        createdById: a.createdById,
        applied: false,
      };
  }
  return null;
}

export function createPtkpAdjustment(input: {
  taxYear: number;
  changes: { employeeId: string; to: PtkpChange["to"] }[];
  byId: string;
}): Promise<PtkpAdjustment> {
  return mockRequest(() => {
    if (!adjustableTaxYears().includes(input.taxYear))
      fail(`Changes can only be recorded for tax year ${adjustableTaxYears()[0]}.`);
    if (!input.changes.length) fail("Add at least one employee.");
    const changes = input.changes.map((c) => {
      const e = must(employeeById(c.employeeId), "Employee");
      if (c.to === e.ptkp) fail(`${e.fullName} already has ${e.ptkp}. Pick a different status.`);
      if (!e.active || (e.resignDate && e.resignDate < `${input.taxYear}-01-01`))
        fail(`${e.fullName} leaves before ${input.taxYear} starts, so no PTKP change is needed.`);
      const clash = ptkpAdjustments.find(
        (a) => a.taxYear === input.taxYear && a.changes.some((x) => x.employeeId === e.id),
      );
      if (clash)
        fail(
          `${e.fullName} already has a change for ${input.taxYear} (${clash.number}). Remove it first.`,
        );
      return { employeeId: e.id, from: e.ptkp, to: c.to };
    });
    const n = ptkpAdjustments.filter((a) => a.createdAt.startsWith(String(thisYear()))).length + 1;
    const a: PtkpAdjustment = {
      id: `ptkp-adj-${ptkpAdjustments.length + 1}-${Date.now()}`,
      number: `PTKP/${thisYear()}/${String(n).padStart(4, "0")}`,
      taxYear: input.taxYear,
      createdAt: new Date().toISOString(),
      createdById: input.byId,
      changes,
    };
    ptkpAdjustments.unshift(a);
    return a;
  }, 300);
}

/** Drops one scheduled change before it takes effect. */
export function removePtkpChange(adjustmentId: string, employeeId: string): Promise<void> {
  return mockRequest(() => {
    const a = must(
      ptkpAdjustments.find((x) => x.id === adjustmentId),
      "Adjustment",
    );
    if (a.taxYear <= thisYear()) fail("This change is already in effect.");
    a.changes = a.changes.filter((c) => c.employeeId !== employeeId);
    if (!a.changes.length) ptkpAdjustments.splice(ptkpAdjustments.indexOf(a), 1);
  });
}

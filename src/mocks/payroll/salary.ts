/**
 * Salary history per employee. The employee record's `basicSalary` is the
 * current salary; earlier rows are the yearly increments that led to it.
 * "Update salary" appends a change effective from a payroll month.
 */
import { monthKey, today } from "@/mocks/dates";
import { employees, people } from "@/mocks/data/employees";
import { levelById } from "@/mocks/data/company";
import { createRng } from "@/mocks/rng";

export type SalaryReason =
  | "New hire"
  | "Annual increment"
  | "UMK adjustment"
  | "Promotion"
  | "Market adjustment"
  | "Correction";

export const SALARY_REASONS: SalaryReason[] = [
  "Annual increment",
  "Promotion",
  "Market adjustment",
  "UMK adjustment",
  "Correction",
];

export interface SalaryChange {
  id: string;
  employeeId: string;
  effectiveMonth: string;
  amount: number;
  previous: number | null;
  reason: SalaryReason;
  note: string;
  createdAt: string;
  createdBy: string;
}

const rng = createRng(4512026);

const roundTo = (n: number, step: number) => Math.round(n / step) * step;

function seed(): SalaryChange[] {
  const out: SalaryChange[] = [];
  const year = today().getFullYear();
  const payroll = people.payroll();
  let n = 0;
  for (const e of employees) {
    const joinMonth = e.joinDate.slice(0, 7);
    const rank = levelById(e.levelId)?.rank ?? 9;
    // Walk back from the current salary through January increments.
    const steps: { month: string; amount: number; reason: SalaryReason }[] = [];
    let amount = e.basicSalary;
    for (const y of [year, year - 1]) {
      const jan = `${y}-01`;
      if (joinMonth >= jan) continue;
      const rate = rank === 9 ? 0.065 : rng.pick([0.04, 0.05, 0.05, 0.06, 0.07]);
      const prev = roundTo(amount / (1 + rate), rank === 9 ? 1 : 50_000);
      steps.unshift({
        month: jan,
        amount,
        reason: rank === 9 ? "UMK adjustment" : "Annual increment",
      });
      amount = prev;
    }
    out.push({
      id: `sal-${++n}`,
      employeeId: e.id,
      effectiveMonth: joinMonth,
      amount,
      previous: null,
      reason: "New hire",
      note: "Starting salary per offer letter",
      createdAt: `${e.joinDate}T09:00:00.000Z`,
      createdBy: payroll.id,
    });
    let prev = amount;
    for (const s of steps) {
      out.push({
        id: `sal-${++n}`,
        employeeId: e.id,
        effectiveMonth: s.month,
        amount: s.amount,
        previous: prev,
        reason: s.reason,
        note:
          s.reason === "UMK adjustment"
            ? `Minimum wage (UMK) ${s.month.slice(0, 4)}`
            : `Merit increase ${s.month.slice(0, 4)}`,
        createdAt: `${Number(s.month.slice(0, 4)) - 1}-12-18T10:00:00.000Z`,
        createdBy: payroll.id,
      });
      prev = s.amount;
    }
  }
  return out;
}

export const salaryChanges: SalaryChange[] = seed();

const byEmployee = new Map<string, SalaryChange[]>();
function index() {
  byEmployee.clear();
  for (const c of salaryChanges) {
    const list = byEmployee.get(c.employeeId) ?? [];
    list.push(c);
    byEmployee.set(c.employeeId, list);
  }
  for (const list of byEmployee.values())
    list.sort(
      (a, b) =>
        a.effectiveMonth.localeCompare(b.effectiveMonth) || a.createdAt.localeCompare(b.createdAt),
    );
}
index();

export function salaryHistory(employeeId: string): SalaryChange[] {
  return byEmployee.get(employeeId) ?? [];
}

/** Basic salary in force for a payroll month. */
export function salaryAt(employeeId: string, month: string): number {
  const list = byEmployee.get(employeeId) ?? [];
  let amount = list[0]?.amount ?? 0;
  for (const c of list) if (c.effectiveMonth <= month) amount = c.amount;
  return amount;
}

export function currentSalary(employeeId: string): number {
  return salaryAt(employeeId, monthKey(0));
}

export function addSalaryChange(change: Omit<SalaryChange, "id" | "createdAt">): SalaryChange {
  const row: SalaryChange = {
    ...change,
    id: `sal-${Date.now().toString(36)}`,
    createdAt: new Date().toISOString(),
  };
  salaryChanges.push(row);
  index();
  return row;
}

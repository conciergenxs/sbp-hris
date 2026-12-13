/**
 * Plain-language "how it's paid" for every payroll component, built-in or custom,
 * so the list and the detail drawer explain where each amount comes from.
 */
import { idr } from "@/lib/format";
import type { PayrollComponent } from "@/lib/api/payroll";
import { jobLevels } from "@/mocks/data/company";
import { COMMUNICATION_ALLOWANCE, POSITION_ALLOWANCE } from "@/mocks/payroll/config";

export type CalcKind =
  | "Fixed"
  | "Per Day"
  | "By Job Level"
  | "% of Salary"
  | "Per Employee"
  | "From Time"
  | "From Finance"
  | "Rule"
  | "Regulation"
  | "One-time";

export const CALC_KINDS: CalcKind[] = [
  "Fixed",
  "Per Day",
  "By Job Level",
  "% of Salary",
  "Per Employee",
  "From Time",
  "From Finance",
  "Rule",
  "Regulation",
  "One-time",
];

/** Built-in tables by job level, keyed by component code. */
const LEVEL_TABLES: Record<string, Record<string, number>> = {
  POS: POSITION_ALLOWANCE,
  COMM: COMMUNICATION_ALLOWANCE,
};

const range = (t: Record<string, number>) => {
  const v = Object.values(t).filter((x) => x > 0);
  if (!v.length) return "-";
  const lo = Math.min(...v);
  const hi = Math.max(...v);
  return lo === hi ? idr(lo) : `${idr(lo)} to ${idr(hi)}`;
};

/** Amount per job level, for components set that way; null otherwise. */
export function levelTable(c: PayrollComponent): { level: string; amount: number }[] | null {
  const t = c.method === "level" ? c.levelAmounts : LEVEL_TABLES[c.code];
  if (!t) return null;
  return jobLevels
    .map((l) => ({ level: l.name, amount: t[l.id] ?? 0 }))
    .filter((x) => x.amount > 0);
}

export function describe(c: PayrollComponent): { kind: CalcKind; how: string } {
  if (!c.builtIn) {
    switch (c.method ?? "fixed") {
      case "daily":
        return { kind: "Per Day", how: `${idr(c.amount ?? 0)} per day present` };
      case "level":
        return { kind: "By Job Level", how: `By job level, ${range(c.levelAmounts ?? {})}` };
      case "percent":
        return { kind: "% of Salary", how: `${c.percent}% of basic salary` };
      case "one-time":
        return { kind: "One-time", how: "Entered per run" };
      default:
        return { kind: "Fixed", how: `${idr(c.amount ?? 0)} every month` };
    }
  }
  switch (c.code) {
    case "BASIC":
      return { kind: "Per Employee", how: "Each employee's own salary" };
    case "POS":
    case "COMM":
      return { kind: "By Job Level", how: `By job level, ${range(LEVEL_TABLES[c.code]!)}` };
    case "MEAL":
    case "TRANS":
      return { kind: "Per Day", how: `${idr(c.amount ?? 0)} per day present` };
    case "ATT":
      return { kind: "Rule", how: `${idr(c.amount ?? 0)} with full attendance` };
    case "OT":
      return { kind: "From Time", how: "From approved overtime" };
    case "BONUS":
      return { kind: "One-time", how: "Entered per run" };
    case "REIMB":
      return { kind: "From Finance", how: "From approved claims" };
    case "LOAN":
      return { kind: "From Finance", how: "From loan installments" };
    case "ABS":
      return { kind: "Rule", how: "Salary ÷ working days × days absent" };
    case "PPH21":
      return { kind: "Regulation", how: "TER rates, reconciled in December" };
    default:
      // BPJS lines: the rule starts with the rate, e.g. "2% of basic + position allowance".
      return { kind: "Regulation", how: c.rule.replace(/ up to .*$/, "") };
  }
}

/** Whether the amount can be changed here (the rest come from records, rules or law). */
export const amountEditable = (c: PayrollComponent) =>
  c.amount !== null && describe(c).kind !== "Regulation";

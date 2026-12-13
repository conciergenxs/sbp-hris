/**
 * The thin bridge between Finance and Payroll. Finance needs to know which
 * payroll month an approved claim lands in, and whether that month has been
 * paid; Payroll needs to know when an input changed so an open run can be
 * flagged for recalculation. Neither store imports the other through here.
 */
import { monthKey } from "@/mocks/dates";

/** Calculate → Approve → Pay. Approval freezes the run; paying it publishes the payslips. */
export type RunStatus =
  "Draft" | "Calculated" | "Waiting approval" | "Approved" | "Paid" | "Rejected";

/** Statuses after which a run no longer takes new inputs. */
export const FROZEN: RunStatus[] = ["Waiting approval", "Approved", "Paid"];

type StatusProvider = (entityId: string, month: string) => RunStatus | null;

let statusProvider: StatusProvider = () => null;

export function setRunStatusProvider(fn: StatusProvider) {
  statusProvider = fn;
}

export function runStatusFor(entityId: string, month: string): RunStatus | null {
  return statusProvider(entityId, month);
}

/** The first payroll month for this company that still takes new inputs. */
export function openPayrollMonth(entityId: string): string {
  let offset = -1;
  // Walk forward from last month until a month is not frozen.
  for (; offset < 24; offset++) {
    const st = statusProvider(entityId, monthKey(offset));
    if (!st || !FROZEN.includes(st)) break;
  }
  return monthKey(Math.max(0, offset));
}

type FrozenAtProvider = (entityId: string, month: string) => string | null;

let frozenAtProvider: FrozenAtProvider = () => null;

/** When a company's run for a month stopped taking inputs (submitted), or null while open. */
export function setRunFrozenAtProvider(fn: FrozenAtProvider) {
  frozenAtProvider = fn;
}

function nextMonth(key: string): string {
  const [y, m] = key.split("-").map(Number);
  const d = new Date(y!, m!, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

/**
 * The payroll month an input for `month` is paid in, given when it was
 * decided: its own month, or, if that run was already submitted by then,
 * the next month whose run was still open. Late approvals carry over
 * instead of being lost.
 */
export function payrollMonthFor(entityId: string, month: string, decidedAt: string): string {
  const at = Date.parse(decidedAt);
  let m = month;
  for (let i = 0; i < 24; i++) {
    const frozen = frozenAtProvider(entityId, m);
    if (!frozen || !(at > Date.parse(frozen))) return m;
    m = nextMonth(m);
  }
  return m;
}

const versions = new Map<string, number>();

/** Records that something feeding payroll changed for a company. */
export function bumpInputs(entityId: string) {
  versions.set(entityId, (versions.get(entityId) ?? 0) + 1);
}

export function inputsVersion(entityId: string): number {
  return versions.get(entityId) ?? 0;
}

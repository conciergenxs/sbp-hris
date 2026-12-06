/**
 * The thin bridge between Finance and Payroll. Finance needs to know which
 * payroll month an approved claim lands in, and whether that month has been
 * paid; Payroll needs to know when an input changed so an open run can be
 * flagged for recalculation. Neither store imports the other through here.
 */
import { monthKey } from "@/mocks/dates";

export type RunStatus =
  "Draft" | "Calculated" | "Waiting approval" | "Approved" | "Locked" | "Paid" | "Rejected";

/** Statuses after which a run no longer takes new inputs. */
export const FROZEN: RunStatus[] = ["Waiting approval", "Approved", "Locked", "Paid"];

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

const versions = new Map<string, number>();

/** Records that something feeding payroll changed for a company. */
export function bumpInputs(entityId: string) {
  versions.set(entityId, (versions.get(entityId) ?? 0) + 1);
}

export function inputsVersion(entityId: string): number {
  return versions.get(entityId) ?? 0;
}

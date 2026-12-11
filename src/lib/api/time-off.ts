/**
 * Time off transactions and the balance log (Talenta: Time off ›
 * Time off transaction and Balance history › Log balance).
 */
import { fail, mockRequest } from "@/mocks/runtime";
import { employeeById, employees } from "@/mocks/data/employees";
import {
  annualBalance,
  balanceAdjustments,
  policyById,
  type BalanceAdjustment,
  type LedgerEntry,
} from "@/mocks/time/leave";
import "@/mocks/time/leave-transactions";
import { bumpVersion } from "@/mocks/time/util";

export interface TimeOffTransaction {
  key: string;
  number: string;
  type: "Adjust balance";
  policyId: string;
  policyName: string;
  description: string;
  effectiveDate: string;
  createdAt: string;
  createdById: string;
  /** Same number of days for everyone, or null when they differ. */
  days: number | null;
  items: BalanceAdjustment[];
}

export function listTimeOffTransactions(): Promise<TimeOffTransaction[]> {
  return mockRequest(() => {
    const groups = new Map<string, BalanceAdjustment[]>();
    for (const a of balanceAdjustments) {
      const k = a.batchId ?? a.id;
      groups.set(k, [...(groups.get(k) ?? []), a]);
    }
    const rows = [...groups.entries()]
      .map(([key, items]) => {
        const first = items[0]!;
        const same = items.every((x) => x.days === first.days);
        return {
          key,
          number: "",
          type: "Adjust balance" as const,
          policyId: first.policyId,
          policyName: policyById(first.policyId)?.name ?? first.policyId,
          description: first.reason,
          effectiveDate: first.effectiveDate,
          createdAt: first.at,
          createdById: first.by,
          days: same ? first.days : null,
          items: items.filter((x) => employeeById(x.employeeId)),
        };
      })
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    rows.forEach((r, i) => {
      r.number = `TOT/${r.createdAt.slice(0, 4)}/${r.createdAt.slice(5, 7)}/${String(i + 1).padStart(4, "0")}`;
    });
    return rows.reverse();
  });
}

/** Undo a whole transaction; its days leave every balance it touched. */
export function deleteTimeOffTransaction(key: string): Promise<number> {
  return mockRequest(() => {
    const before = balanceAdjustments.length;
    for (let i = balanceAdjustments.length - 1; i >= 0; i--) {
      const a = balanceAdjustments[i]!;
      if ((a.batchId ?? a.id) === key) balanceAdjustments.splice(i, 1);
    }
    const n = before - balanceAdjustments.length;
    if (!n) fail("This transaction no longer exists.");
    bumpVersion();
    return n;
  });
}

export interface BalanceLogRow extends LedgerEntry {
  key: string;
  employeeId: string;
  policyId: string;
  /** Running annual-leave balance after this entry. */
  balance: number;
}

/** Every annual-leave movement this year, per employee, with the running balance. */
export function listBalanceLog(): Promise<BalanceLogRow[]> {
  return mockRequest(
    () =>
      employees
        .filter((e) => e.active)
        .flatMap((e) => {
          let run = 0;
          return annualBalance(e.id).ledger.map((l, i) => {
            run += l.days;
            return {
              ...l,
              key: `${e.id}-${i}`,
              employeeId: e.id,
              policyId: "lp-annual",
              balance: run,
            };
          });
        }),
    200,
  );
}

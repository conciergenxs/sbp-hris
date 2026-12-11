/**
 * Multi company transfers (Talenta: Employee directory > Multi company
 * transfer). They are ordinary transfer records whose company changes, plus
 * what Talenta's wizard carries over: leave and reimbursement balances, the
 * remaining loan and who was notified.
 *
 * A few more history rows are seeded here (with their own RNG, so the main
 * seed is untouched) so every company has transfers in and out.
 */
import { employees, people, type Employee } from "@/mocks/data/employees";
import { branchById, branches, entityById } from "@/mocks/data/company";
import { createRng } from "@/mocks/rng";
import { addDays, at, parseYmd, today, ymd } from "@/mocks/dates";
import {
  placementOf,
  transferApprovers,
  transfers,
  type TransferRecord,
} from "@/mocks/employees/store";

export interface CarriedTimeOff {
  policy: string;
  days: number;
  toPolicy: string;
}

export interface CarriedReimbursement {
  policy: string;
  remaining: number;
  toPolicy: string;
}

export interface CompanyTransferExtras {
  timeOff: CarriedTimeOff[];
  reimbursement: CarriedReimbursement[];
  loanRemaining: number | null;
  notifyManager: boolean;
  notifySuperAdmin: boolean;
  /** Join date kept from the first company (continuous service for leave and severance). */
  keepJoinDate: boolean;
}

export const companyTransferExtras = new Map<string, CompanyTransferExtras>();

export const isCompanyTransfer = (t: TransferRecord) => t.from.entityId !== t.to.entityId;

const rng = createRng(4_12_2026);

function extrasFor(t: TransferRecord, seed: number): CompanyTransferExtras {
  const r = createRng(seed);
  const leave = r.int(2, 10);
  return {
    timeOff: [{ policy: "Annual leave", days: leave, toPolicy: "Annual leave" }],
    reimbursement:
      r.next() < 0.6
        ? [
            {
              policy: "Medical outpatient",
              remaining: r.int(8, 30) * 100_000,
              toPolicy: "Medical outpatient",
            },
          ]
        : [],
    loanRemaining: r.next() < 0.25 ? r.int(6, 40) * 250_000 : null,
    notifyManager: true,
    notifySuperAdmin: r.next() < 0.7,
    keepJoinDate: true,
  };
}

function seed() {
  const busy = new Set(transfers.map((t) => t.employeeId));
  const pool = (pred: (e: Employee) => boolean) =>
    employees.filter(
      (e) =>
        e.active &&
        !e.resignDate &&
        !busy.has(e.id) &&
        e.id !== people.hcManager().id &&
        pred(e) &&
        Math.round((today().getTime() - parseYmd(e.joinDate).getTime()) / 86_400_000) > 420,
    );
  // [to company, from company, how many, reason]
  const moves: [string, string, number, string][] = [
    ["ent-sbp", "ent-bka", 2, "Moved to head office to run the new e-commerce channel"],
    ["ent-bka", "ent-btg", 2, "Accessories line moved from Pabrik BTP to Gudang Dadap"],
    ["ent-btg", "ent-bka", 1, "Supporting the new fabric line at Pabrik BTP"],
    ["ent-bdn", "ent-sbp", 1, "Display production moved under Bintang Display"],
    ["ent-sbp", "ent-bdn", 1, "Joining the retail visual merchandising team"],
    ["ent-bka", "ent-sbp", 1, "Finance shared service for the factory"],
  ];
  let n = 200;
  for (const [toEnt, fromEnt, count, reason] of moves) {
    const fromBranches = branches.filter((b) => b.entityId === fromEnt);
    if (!fromBranches.length) continue;
    const people_ = rng.shuffle(pool((e) => e.entityId === toEnt)).slice(0, count);
    for (const e of people_) {
      busy.add(e.id);
      const span = Math.min(
        600,
        Math.round((today().getTime() - parseYmd(e.joinDate).getTime()) / 86_400_000) - 200,
      );
      if (span < 40) continue;
      const eff = ymd(addDays(today(), -rng.int(30, span)));
      const to = placementOf(e);
      const fromBranch = rng.pick(fromBranches);
      const createdAt = at(
        -Math.round((today().getTime() - parseYmd(eff).getTime()) / 86_400_000) - 12,
        10,
        30,
      );
      const chain = transferApprovers(e);
      n += 1;
      const t: TransferRecord = {
        id: `trf-mc-${n}`,
        number: `TRF/${createdAt.slice(0, 4)}/${createdAt.slice(5, 7)}/${String(n).padStart(4, "0")}`,
        employeeId: e.id,
        type: rng.next() < 0.75 ? "Mutation" : "Promotion",
        effectiveDate: eff,
        from: {
          ...to,
          entityId: fromEnt,
          branchId: fromBranch.id,
          basicSalary: Math.round((to.basicSalary * 0.92) / 50_000) * 50_000,
        },
        to,
        reason,
        createdById: people.payroll().id,
        createdAt,
        status: "approved",
        steps: chain.map((approverId, i) => ({
          approverId,
          status: "approved" as const,
          actedAt: at(
            -Math.round((today().getTime() - parseYmd(eff).getTime()) / 86_400_000) - 10 + i,
            9 + i * 2,
            0,
          ),
        })),
        applied: true,
        appliedAt: `${eff}T01:00:00.000Z`,
        previousEmployeeId: `${entityById(fromEnt)?.employeeIdPrefix ?? "SBP"}-0${rng.int(110, 199)}`,
      };
      // The employee was already at the new company before the seed was built.
      if (!branchById(t.to.branchId)) continue;
      transfers.push(t);
    }
  }
  for (const t of transfers.filter(isCompanyTransfer)) {
    companyTransferExtras.set(t.id, extrasFor(t, n++));
  }
}
seed();

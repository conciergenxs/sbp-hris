/**
 * A couple of multi-employee Adjust balance transactions, so Time off ›
 * Transactions shows what HR typically does in a year (Talenta: Time off
 * transaction). Seeded once with its own RNG, leaving the main seed alone.
 */
import { createRng } from "@/mocks/rng";
import { employees } from "@/mocks/data/employees";
import { balanceAdjustments } from "@/mocks/time/leave";
import { day } from "@/mocks/dates";

const rng = createRng(170826);
const hc = employees.find((e) => e.positionId === "pos-hc-mgr")!;
const factory = employees.filter(
  (e) => e.active && e.branchId === "br-cikupa" && e.joinDate < day(-500),
);

function batch(id: string, ids: string[], days: number, reason: string, eff: string) {
  for (const employeeId of ids)
    balanceAdjustments.push({
      id: `${id}-${employeeId}`,
      batchId: id,
      employeeId,
      policyId: "lp-annual",
      days,
      reason,
      effectiveDate: eff,
      by: hc.id,
      at: `${eff}T02:30:00.000Z`,
    });
}

const year = day(0).slice(0, 4);
batch(
  "trx-seed-aug",
  rng
    .shuffle(factory)
    .slice(0, 9)
    .map((e) => e.id),
  1,
  "Replacement day for working the 17 August stock opname",
  `${year}-08-24`,
);
batch(
  "trx-seed-oct",
  rng
    .shuffle(factory)
    .slice(0, 4)
    .map((e) => e.id),
  -1,
  "Correction: half-day leave on 2 Oct recorded as present",
  `${year}-10-09`,
);

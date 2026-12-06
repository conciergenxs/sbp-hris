/**
 * Approval decisions for finance requests, shared by the Inbox and the
 * Finance pages.
 */
import { fail, must } from "@/mocks/runtime";
import { applyStep } from "@/mocks/inbox";
import {
  activateLoan,
  cashAdvances,
  finalizeReimbursement,
  loans,
  reimbursements,
} from "@/mocks/finance/store";

export function decideReimbursement(
  id: string,
  approverId: string,
  decision: "approved" | "rejected",
  note?: string,
) {
  const r = must(
    reimbursements.find((x) => x.id === id),
    "Reimbursement",
  );
  if (r.status !== "Pending") fail("This request has already been decided.");
  const st = applyStep(r.steps, approverId, decision, note);
  if (st === "approved") finalizeReimbursement(r, "Approved");
  if (st === "rejected") finalizeReimbursement(r, "Rejected");
}

export function decideCashAdvance(
  id: string,
  approverId: string,
  decision: "approved" | "rejected",
  note?: string,
) {
  const c = must(
    cashAdvances.find((x) => x.id === id),
    "Cash advance",
  );
  if (c.status !== "Pending") fail("This request has already been decided.");
  const st = applyStep(c.steps, approverId, decision, note);
  if (st === "approved") c.status = "Approved";
  if (st === "rejected") c.status = "Rejected";
}

export function decideLoan(
  id: string,
  approverId: string,
  decision: "approved" | "rejected",
  note?: string,
) {
  const l = must(
    loans.find((x) => x.id === id),
    "Loan",
  );
  if (l.status !== "Pending") fail("This request has already been decided.");
  const st = applyStep(l.steps, approverId, decision, note);
  if (st === "approved") activateLoan(l);
  if (st === "rejected") l.status = "Rejected";
}

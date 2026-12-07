/** Loads every module's `src/mocks/<module>/inbox.ts`, which registers its
 *  approval source with the registry in `src/mocks/inbox.ts`. */
import.meta.glob("./*/inbox.ts", { eager: true });

import { inboxSources, type InboxCategory } from "@/mocks/inbox";

/**
 * Keep the opening queue at a believable size for a group of ~400 people:
 * the most recent requests of each type stay pending, older ones are
 * decided through each module's own approve flow (so balances, payroll
 * inputs and history stay consistent). Runs once at load, before any
 * screen reads the data.
 */
const PENDING_CAP: Partial<Record<InboxCategory, number>> = {
  Overtime: 6,
  "Time off": 6,
  Reimbursement: 4,
  "Cash advance": 2,
  Transfer: 2,
  "Employee data": 2,
  "Manpower planning": 1,
  Resignation: 1,
  Loan: 1,
  "Change shift": 1,
  Attendance: 1,
  Payroll: 1,
  Recruitment: 2,
};

(function trimOpeningQueue() {
  for (const src of inboxSources()) {
    const cap = PENDING_CAP[src.category];
    if (cap === undefined) continue;
    const pending = src
      .list()
      .filter((i) => i.status === "pending")
      .sort((a, b) => b.submittedAt.localeCompare(a.submittedAt));
    for (const item of pending.slice(cap)) {
      // Walk the item through its approval chain, one layer at a time.
      for (let guard = 0; guard < 5; guard++) {
        const current = src.list().find((i) => i.id === item.id);
        if (!current || current.status !== "pending") break;
        const step = current.steps.find((s) => s.status === "waiting") ?? current.steps[0];
        try {
          src.approve(current.recordId, step?.approverId ?? "");
        } catch {
          break;
        }
      }
    }
  }
})();

export {};

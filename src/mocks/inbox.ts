/**
 * The Inbox (approval center) aggregates requests owned by each module.
 * A module exposes its requests by calling `registerInboxSource` from a
 * file named `src/mocks/<module>/inbox.ts`; every such file is loaded
 * automatically by `src/mocks/inbox-sources.ts` (kept separate from this
 * registry so the modules' imports of it aren't circular).
 */

export type InboxStatus = "pending" | "approved" | "rejected" | "cancelled";

export type InboxCategory =
  | "Time off"
  | "Overtime"
  | "Attendance"
  | "Change shift"
  | "Reimbursement"
  | "Cash advance"
  | "Loan"
  | "Employee data"
  | "Transfer"
  | "Resignation"
  | "Manpower planning"
  | "Payroll"
  | "Recruitment";

export interface InboxStep {
  approverId: string;
  status: InboxStatus | "waiting";
  actedAt?: string;
  note?: string;
}

export interface InboxItem {
  /** Unique across sources: `${sourceKey}:${recordId}`. */
  id: string;
  sourceKey: string;
  recordId: string;
  category: InboxCategory;
  /** Employee the request is about (requester). */
  employeeId: string;
  title: string;
  /** One-line context, e.g. "15–17 Dec 2026 · 3 days". */
  summary: string;
  submittedAt: string;
  status: InboxStatus;
  amount?: number;
  details: { label: string; value: string }[];
  steps: InboxStep[];
  /** Optional in-app route with more detail. */
  href?: string;
  attachmentPath?: string;
  /** Who the request is about when it isn't an employee: a candidate. */
  subject?: { name: string; hue: number };
  /**
   * Decided in its own module, where the full review is (Recruitment), not
   * with Approve and Reject here. The Inbox links there instead.
   */
  decideIn?: { label: string; href: string };
  /** The last reminder sent to the approver whose turn it is. */
  reminder?: { at: string; count: number };
}

export interface InboxSource {
  key: string;
  category: InboxCategory;
  list: () => InboxItem[];
  approve: (recordId: string, approverId: string, note?: string) => void;
  reject: (recordId: string, approverId: string, note: string) => void;
}

const sources = new Map<string, InboxSource>();

export function registerInboxSource(source: InboxSource) {
  sources.set(source.key, source);
}

export function inboxSources(): InboxSource[] {
  return [...sources.values()];
}

/** Request types whose module is hidden for now (manpower planning, and cash advance, which
 *  the employee app no longer offers). Their data stays, but they stay out of every inbox. */
const HIDDEN_SOURCES = new Set(["emp-mpp", "cash-advance"]);

export function visibleInboxSources(): InboxSource[] {
  return inboxSources().filter((s) => !HIDDEN_SOURCES.has(s.key));
}

/**
 * Helper for sources: applies one approval step to a request with a
 * multi-layer chain. Returns the new overall status.
 */
/**
 * Seeding only: requests decided while the app loads (the opening queue trim)
 * get a believable decision time after they were submitted, instead of all
 * reading "just now". Live decisions always use the real clock.
 */
let decisionTime: string | null = null;
export function setDecisionTime(iso: string | null) {
  decisionTime = iso;
}
export function decisionNow(): string {
  return decisionTime ?? new Date().toISOString();
}

export function applyStep(
  steps: InboxStep[],
  approverId: string,
  decision: "approved" | "rejected",
  note?: string,
): InboxStatus {
  const now = decisionNow();
  const idx = steps.findIndex((s) => s.status === "waiting");
  const i = idx === -1 ? steps.length - 1 : idx;
  steps[i] = {
    ...steps[i]!,
    approverId: steps[i]?.approverId ?? approverId,
    status: decision,
    actedAt: now,
    note,
  };
  if (decision === "rejected") return "rejected";
  return steps.every((s) => s.status === "approved") ? "approved" : "pending";
}

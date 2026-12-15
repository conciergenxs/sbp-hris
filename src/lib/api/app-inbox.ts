/**
 * Employee app (/app): Kotak masuk, Persetujuan and the request detail.
 *
 * - Notifications are derived from the live stores (request decisions,
 *   payslip publish, today's clock-in, announcements, birthdays, schedule,
 *   reminders and, for managers, new requests waiting on them). Read state is
 *   kept per employee in localStorage.
 * - Approvals read the dashboard's Inbox registry. The dashboard's approve
 *   path doesn't check who approves, so every write here first checks that
 *   the signed-in person is the approver of the waiting step, then goes
 *   through the same source functions the dashboard uses
 *   (`approveInboxItem`, `rejectInboxItem`, `bulkApprove`).
 */
import { photoUploads } from "@/mocks/time/photos";
import { fail, mockRequest, must } from "@/mocks/runtime";
import "@/mocks/inbox-sources";
import { inboxSources, type InboxItem } from "@/mocks/inbox";
import { approveInboxItem, bulkApprove, rejectInboxItem } from "@/lib/api/inbox";
import { myApprovalsSync } from "@/lib/api/app";
import { seedAppState } from "@/mocks/app/seed";
import { addDays, at, day, monthKey, parseYmd, today, ymd } from "@/mocks/dates";
import { employeeById, employees, type Employee } from "@/mocks/data/employees";
import { attendanceRecord } from "@/mocks/time/attendance";
import { annualBalance, leaveRequests, policyById, policyUsage } from "@/mocks/time/leave";
import { calcOvertime, limitCheck, overtimeRequests } from "@/mocks/time/overtime";
import { OT_LIMITS } from "@/mocks/time/overtime-source";
import { correctionRequests, shiftChangeRequests } from "@/mocks/time/requests";
import { shiftByCode, shiftFor } from "@/mocks/time/shifts";
import { placeOf } from "@/mocks/time/geo";
import { eventsBetween } from "@/mocks/time/holidays";
import {
  balancesFor as reimbBalances,
  cashAdvances,
  loans,
  reimbursements,
  scheduleFor,
} from "@/mocks/finance/store";
import { dataChanges, mppRequests, resignations, transfers } from "@/mocks/employees/store";
import { departmentById, positionById } from "@/mocks/data/company";
import { runs } from "@/mocks/payroll/store";
import { announcements } from "@/mocks/app/announcements";
import { appNow } from "@/lib/app/clock";
import { synced } from "@/lib/sync";

seedAppState();

// ── Shared helpers ───────────────────────────────────────────────────────

function allItems(): InboxItem[] {
  // Hiring decisions are made in the dashboard's Recruitment, not in the app.
  return inboxSources()
    .flatMap((s) => s.list())
    .filter((i) => !i.decideIn)
    .sort((a, b) => b.submittedAt.localeCompare(a.submittedAt));
}

function itemById(id: string): InboxItem | undefined {
  return allItems().find((i) => i.id === id);
}

/** Direct reports, plus one level below them (the spec's team scope). */
export function teamOf(managerId: string, depth = 2): Employee[] {
  const out: Employee[] = [];
  let level = [managerId];
  for (let d = 0; d < depth && level.length; d++) {
    const next = employees.filter((e) => e.active && e.managerId && level.includes(e.managerId));
    out.push(...next);
    level = next.map((e) => e.id);
  }
  return out;
}

function waitingStep(item: Pick<InboxItem, "steps">) {
  return item.steps.find((s) => s.status === "waiting");
}

function isActionable(item: InboxItem, me: string) {
  return item.status === "pending" && waitingStep(item)?.approverId === me;
}

/** Minutes from local midnight → "HH:MM". */
const hhmm = (iso: string | null | undefined) => {
  if (!iso) return null;
  const d = new Date(iso);
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
};

const MS_DAY = 86_400_000;

// ── Approval queue ───────────────────────────────────────────────────────

export interface DecidedItem {
  item: InboxItem;
  decision: "approved" | "rejected";
  actedAt: string;
}

export interface ApprovalQueue {
  /** Waiting on me now. */
  actionable: InboxItem[];
  /** My team's requests that sit with someone else (view only). */
  inProgress: InboxItem[];
  /** What I decided in the last 14 days. */
  decided: DecidedItem[];
}

/** Order of the type groups in Persetujuan (and of "review the next one"). */
export const APPROVAL_ORDER: InboxItem["category"][] = [
  "Time off",
  "Overtime",
  "Attendance",
  "Change shift",
  "Reimbursement",
  "Cash advance",
  "Employee data",
  "Loan",
  "Resignation",
  "Transfer",
  "Manpower planning",
  "Payroll",
  "Recruitment",
];

function actionableFor(me: string, items = allItems()): InboxItem[] {
  return items
    .filter((i) => isActionable(i, me))
    .sort(
      (a, b) =>
        APPROVAL_ORDER.indexOf(a.category) - APPROVAL_ORDER.indexOf(b.category) ||
        b.submittedAt.localeCompare(a.submittedAt),
    );
}

export function approvalQueueSync(me: string): ApprovalQueue {
  const items = allItems();
  const team = new Set(teamOf(me).map((e) => e.id));
  const actionable = actionableFor(me, items);
  const inProgress = items.filter(
    (i) =>
      i.status === "pending" &&
      !isActionable(i, me) &&
      (team.has(i.employeeId) || i.steps.some((s) => s.approverId === me && s.actedAt)),
  );
  const since = appNow().getTime() - 14 * MS_DAY;
  const decided: DecidedItem[] = [];
  for (const item of items) {
    const step = [...item.steps]
      .reverse()
      .find((s) => s.approverId === me && (s.status === "approved" || s.status === "rejected"));
    if (!step?.actedAt || new Date(step.actedAt).getTime() < since) continue;
    decided.push({
      item,
      decision: step.status as "approved" | "rejected",
      actedAt: step.actedAt,
    });
  }
  decided.sort((a, b) => b.actedAt.localeCompare(a.actedAt));
  return { actionable, inProgress, decided: decided.slice(0, 20) };
}

export function approvalQueue(me: string) {
  return mockRequest(() => approvalQueueSync(me));
}

// ── Context for one request (approval detail and request detail) ─────────

export interface OverlapEntry {
  employeeId: string;
  start: string;
  end: string;
  policyId: string;
  status: "approved" | "pending";
}

export type RequestContext =
  | {
      kind: "leave";
      policyId: string;
      start: string;
      end: string;
      days: number;
      halfDay: "morning" | "afternoon" | null;
      reason: string;
      delegateId: string | null;
      attachmentName: string | null;
      /** Annual leave only: balance now and after this request. */
      annual: { remaining: number; entitlement: number; after: number; expiresOn: string } | null;
      /** Other capped policies: used this period and the limit. */
      usage: { used: number; limit: number | null } | null;
      /** Teammates (same manager) off on any of these dates. */
      overlap: OverlapEntry[];
      /** Holidays inside the range, by name. */
      holidays: { date: string; name: string }[];
    }
  | {
      kind: "overtime";
      date: string;
      start: string;
      end: string;
      minutes: number;
      breakMinutes: number;
      dayType: string;
      reason: string;
      shift: { code: string; start: string; end: string } | null;
      actualIn: string | null;
      actualOut: string | null;
      /** Workday overtime this week, including this request. */
      weekMinutes: number;
      weekLimit: number;
      pay: number;
      hourly: number;
    }
  | {
      kind: "correction";
      date: string;
      category: string;
      originalIn: string | null;
      originalOut: string | null;
      clockIn: string | null;
      clockOut: string | null;
      reason: string;
      attachmentName: string | null;
      shift: { code: string; start: string; end: string } | null;
    }
  | {
      kind: "shift";
      date: string;
      from: { code: string; start: string; end: string };
      to: { code: string; start: string; end: string };
      swapWithId: string | null;
      reason: string;
    }
  | {
      kind: "reimburse";
      code: string;
      policyId: string;
      amount: number;
      expenseDate: string;
      merchant: string;
      description: string;
      receipts: { name: string; path: string }[];
      limit: number | null;
      /** Approved this year, before this claim. */
      used: number;
      /** Left for the year if this claim is approved; null when uncapped. */
      after: number | null;
    }
  | {
      kind: "cash";
      code: string;
      category: string;
      purpose: string;
      destination: string;
      useDate: string;
      dueDate: string;
      lines: { type: string; description: string; amount: number }[];
      amount: number;
    }
  | {
      kind: "data";
      dataKind: string;
      changes: { field: string; label: string; from: string; to: string }[];
      note: string;
      attachment: string | null;
      /** For a profile photo change: the new photo, while the session has it. */
      photo: string | null;
    }
  | { kind: "facts"; rows: Fact[] }
  | { kind: "generic"; details: { label: string; value: string }[] };

/**
 * One detail row built from the record (not the dashboard's English
 * strings): `label` is an i18n key under `gen.`; the value is formatted by
 * the screen in the app's language.
 */
export interface Fact {
  label: string;
  value:
    | { text: string }
    | { money: number }
    | { month: string }
    | { date: string }
    | { count: number; unit: "months" | "days" | "people" }
    | { key: string; fallback: string };
}

function shiftTimes(code: string) {
  const s = shiftByCode(code);
  return { code, start: s?.start ?? "", end: s?.end ?? "" };
}

export function requestContextSync(item: InboxItem): RequestContext {
  switch (item.sourceKey) {
    case "time-off": {
      const r = leaveRequests.find((x) => x.id === item.recordId);
      if (!r) break;
      const p = policyById(r.policyId);
      const e = employeeById(r.employeeId);
      let annual = null;
      let usage = null;
      if (r.policyId === "lp-annual") {
        const b = annualBalance(r.employeeId);
        annual = {
          remaining: b.remaining,
          entitlement: b.entitlement,
          after: b.remaining - (r.status === "pending" ? r.days : 0),
          expiresOn: b.expiresOn,
        };
      } else if (p) {
        const u = policyUsage(r.employeeId, p);
        usage = { used: u.used, limit: u.limit };
      }
      const peers = new Set(
        employees
          .filter((x) => x.active && x.id !== r.employeeId && x.managerId === e?.managerId)
          .map((x) => x.id),
      );
      const overlap: OverlapEntry[] = leaveRequests
        .filter(
          (x) =>
            peers.has(x.employeeId) &&
            (x.status === "approved" || x.status === "pending") &&
            x.endDate >= r.startDate &&
            x.startDate <= r.endDate,
        )
        .map((x) => ({
          employeeId: x.employeeId,
          start: x.startDate,
          end: x.endDate,
          policyId: x.policyId,
          status: x.status as "approved" | "pending",
        }));
      const holidays = eventsBetween(r.startDate, r.endDate)
        .filter((ev) => ev.kind !== "event")
        .map((ev) => ({ date: ev.date, name: ev.name }));
      return {
        kind: "leave",
        policyId: r.policyId,
        start: r.startDate,
        end: r.endDate,
        days: r.days,
        halfDay: r.halfDay,
        reason: r.reason,
        delegateId: r.delegateId,
        attachmentName: r.attachmentName,
        annual,
        usage,
        overlap,
        holidays,
      };
    }
    case "overtime": {
      const r = overtimeRequests.find((x) => x.id === item.recordId);
      const e = r && employeeById(r.employeeId);
      if (!r || !e) break;
      const calc = calcOvertime(e, r.date, r.minutes, r.dayType);
      const lim = limitCheck(e, r.date, r.minutes, r.dayType, r.id);
      const s = shiftFor(e, r.date);
      const rec = attendanceRecord(e.id, r.date);
      return {
        kind: "overtime",
        date: r.date,
        start: r.startTime,
        end: r.endTime,
        minutes: r.minutes,
        breakMinutes: r.breakMinutes,
        dayType: r.dayType,
        reason: r.reason,
        shift: s.kind === "work" ? { code: s.code, start: s.start, end: s.end } : null,
        actualIn: hhmm(rec?.clockIn?.at),
        actualOut: hhmm(rec?.clockOut?.at),
        weekMinutes: lim.weekTotal,
        weekLimit: OT_LIMITS.weeklyMinutes,
        pay: calc.total,
        hourly: calc.hourlyRate,
      };
    }
    case "attendance": {
      const r = correctionRequests.find((x) => x.id === item.recordId);
      const e = r && employeeById(r.employeeId);
      if (!r || !e) break;
      const s = shiftFor(e, r.date);
      return {
        kind: "correction",
        date: r.date,
        category: r.category,
        originalIn: r.originalIn,
        originalOut: r.originalOut,
        clockIn: r.clockIn,
        clockOut: r.clockOut,
        reason: r.reason,
        attachmentName: r.attachmentName,
        shift: s.kind === "work" ? { code: s.code, start: s.start, end: s.end } : null,
      };
    }
    case "change-shift": {
      const r = shiftChangeRequests.find((x) => x.id === item.recordId);
      if (!r) break;
      return {
        kind: "shift",
        date: r.date,
        from: shiftTimes(r.fromShift),
        to: shiftTimes(r.toShift),
        swapWithId: r.swapWithId,
        reason: r.reason,
      };
    }
    case "reimbursement": {
      const r = reimbursements.find((x) => x.id === item.recordId);
      if (!r) break;
      const bal = reimbBalances(r.employeeId, parseYmd(r.expenseDate).getFullYear()).find(
        (b) => b.policyId === r.policyId,
      );
      const limit = bal?.limit ?? null;
      const usedBefore = (bal?.used ?? 0) - (r.status === "Approved" ? r.amount : 0);
      const otherPending = (bal?.pending ?? 0) - (r.status === "Pending" ? r.amount : 0);
      return {
        kind: "reimburse",
        code: r.code,
        policyId: r.policyId,
        amount: r.amount,
        expenseDate: r.expenseDate,
        merchant: r.receipts[0]?.merchant ?? "",
        description: r.description,
        receipts: r.receipts.map((x) => ({ name: x.name, path: x.path })),
        limit,
        used: usedBefore,
        after: limit === null ? null : limit - usedBefore - otherPending - r.amount,
      };
    }
    case "cash-advance": {
      const c = cashAdvances.find((x) => x.id === item.recordId);
      if (!c) break;
      return {
        kind: "cash",
        code: c.code,
        category: c.category,
        purpose: c.purpose,
        destination: c.destination,
        useDate: c.useDate,
        dueDate: c.dueDate,
        lines: c.lines.map((l) => ({ ...l })),
        amount: c.amount,
      };
    }
    case "emp-data": {
      const d = dataChanges.find((x) => x.id === item.recordId);
      if (!d) break;
      return {
        kind: "data",
        dataKind: d.kind,
        changes: d.changes.map((c) => ({ ...c })),
        note: d.note,
        attachment: d.attachment,
        photo: photoUploads.get(d.id) ?? null,
      };
    }
    case "loan": {
      const l = loans.find((x) => x.id === item.recordId);
      if (!l) break;
      const first = scheduleFor(l, l.startMonth ?? monthKey(1))[0];
      const rows: Fact[] = [
        { label: "number", value: { text: l.code } },
        { label: "type", value: { key: `policy.${l.policyId}`, fallback: l.policyId } },
        { label: "amount", value: { money: l.principal } },
        { label: "tenor", value: { count: l.tenor, unit: "months" } },
        { label: "installment", value: { money: first?.total ?? 0 } },
        { label: "purpose", value: { text: l.purpose } },
      ];
      if (l.startMonth) rows.push({ label: "firstDeduction", value: { month: l.startMonth } });
      return { kind: "facts", rows };
    }
    case "emp-resign": {
      const r = resignations.find((x) => x.id === item.recordId);
      if (!r) break;
      return {
        kind: "facts",
        rows: [
          { label: "number", value: { text: r.number } },
          { label: "lastDay", value: { date: r.lastDay } },
          { label: "leaveLeft", value: { count: r.leaveBalance, unit: "days" } },
        ],
      };
    }
    case "emp-mpp": {
      const r = mppRequests.find((x) => x.id === item.recordId);
      if (!r) break;
      return {
        kind: "facts",
        rows: [
          { label: "number", value: { text: r.number } },
          { label: "type", value: { key: `gen.v.${r.type}`, fallback: r.type } },
          { label: "position", value: { text: positionById(r.positionId)?.name ?? "" } },
          { label: "department", value: { text: departmentById(r.departmentId)?.name ?? "" } },
          { label: "headcount", value: { count: r.headcount, unit: "people" } },
          {
            label: "employment",
            value: { key: `gen.v.${r.employmentStatus}`, fallback: r.employmentStatus },
          },
          { label: "startMonth", value: { month: r.startMonth } },
        ],
      };
    }
    case "emp-transfer": {
      const r = transfers.find((x) => x.id === item.recordId);
      if (!r) break;
      return {
        kind: "facts",
        rows: [
          { label: "number", value: { text: r.number } },
          { label: "type", value: { key: `gen.v.${r.type}`, fallback: r.type } },
          { label: "effective", value: { date: r.effectiveDate } },
        ],
      };
    }
  }
  return { kind: "generic", details: item.details };
}

// ── Approval detail and decisions ────────────────────────────────────────

export type ApprovalRole =
  /** Waiting on me. */
  | "act"
  /** My team's request, or one I already decided. */
  | "view";

export interface ApprovalDetail {
  item: InboxItem;
  role: ApprovalRole;
  context: RequestContext;
  /** The next request waiting on me after this one (fast triage). */
  nextId: string | null;
}

export function approvalDetail(me: string, itemId: string) {
  return mockRequest((): ApprovalDetail => {
    const item = must(itemById(itemId), "Request");
    const act = isActionable(item, me);
    const team = new Set(teamOf(me).map((e) => e.id));
    if (!act && !team.has(item.employeeId) && !item.steps.some((s) => s.approverId === me))
      fail("Pengajuan ini bukan untuk Anda.", 403);
    const queue = actionableFor(me).filter((i) => i.id !== item.id);
    return {
      item,
      role: act ? "act" : "view",
      context: requestContextSync(item),
      nextId: queue[0]?.id ?? null,
    };
  });
}

function assertMine(me: string, itemId: string): InboxItem {
  const item = itemById(itemId);
  if (!item) fail("Pengajuan tidak ditemukan.", 404);
  if (item.status !== "pending") fail("Pengajuan ini sudah diputuskan.");
  if (waitingStep(item)?.approverId !== me) fail("Pengajuan ini tidak menunggu persetujuan Anda.");
  return item;
}

export interface DecisionResult {
  status: InboxItem["status"];
  /** Who it goes to next, when still pending. */
  nextApproverId: string | null;
  requesterId: string;
}

function resultOf(itemId: string): DecisionResult {
  const after = must(itemById(itemId), "Request");
  return {
    status: after.status,
    nextApproverId: after.status === "pending" ? (waitingStep(after)?.approverId ?? null) : null,
    requesterId: after.employeeId,
  };
}

async function approveRequestAction(
  me: string,
  itemId: string,
  note?: string,
): Promise<DecisionResult> {
  await mockRequest(() => assertMine(me, itemId));
  await approveInboxItem(itemId, me, note?.trim() || undefined);
  return mockRequest(() => resultOf(itemId));
}

async function rejectRequestAction(
  me: string,
  itemId: string,
  note: string,
): Promise<DecisionResult> {
  await mockRequest(() => {
    if (!note.trim()) fail("Tulis alasan penolakan.");
    return assertMine(me, itemId);
  });
  await rejectInboxItem(itemId, me, note.trim());
  return mockRequest(() => resultOf(itemId));
}

async function approveManyAction(me: string, itemIds: string[]): Promise<number> {
  await mockRequest(() => itemIds.forEach((id) => assertMine(me, id)));
  return bulkApprove(itemIds, me);
}

// ── Request detail (Kotak masuk › Pengajuan saya) ────────────────────────

export interface RequestDetail {
  item: InboxItem;
  context: RequestContext;
  /** Whether I raised it. Otherwise I approve or watch it. */
  mine: boolean;
  canAct: boolean;
}

export function requestDetail(me: string, itemId: string) {
  return mockRequest((): RequestDetail => {
    const item = must(itemById(itemId), "Request");
    const mine = item.employeeId === me;
    const team = new Set(teamOf(me).map((e) => e.id));
    if (!mine && !team.has(item.employeeId) && !item.steps.some((s) => s.approverId === me))
      fail("Pengajuan ini bukan untuk Anda.", 403);
    return { item, context: requestContextSync(item), mine, canAct: isActionable(item, me) };
  });
}

// ── Notifications ────────────────────────────────────────────────────────

export type NotifKind =
  /** My request was approved or rejected (final). */
  | "decided"
  /** A step approved my request; it moves on to the next approver. */
  | "progress"
  | "payslip"
  | "clockIn"
  | "announcement"
  | "birthday"
  | "schedule"
  | "reminder";

export interface AppNotification {
  id: string;
  kind: NotifKind;
  at: string;
  /** Route the notification opens. */
  to: string;
  read: boolean;
  item?: InboxItem;
  decision?: "approved" | "rejected";
  /** Who acted (approver), or whose birthday. */
  personId?: string;
  /** Next approver, for "progress". */
  nextId?: string;
  note?: string;
  month?: string;
  clock?: {
    date: string;
    time: string;
    place: string | null;
    result: "passed" | "flagged" | "accepted" | "rejected" | null;
  };
  announcement?: { id: string; title: { id: string; en: string }; category: string };
  schedule?: { from: string; to: string };
  reminder?: { key: "leaveExpiry"; days: number; date: string };
}

// Read state: per employee, the ids read and a "read everything before" mark.
const READ_KEY = "sbp.app.inbox.read";
interface ReadState {
  ids: string[];
  allBefore: string | null;
}
let readCache: Record<string, ReadState> | null = null;

function readStore(): Record<string, ReadState> {
  if (readCache) return readCache;
  try {
    readCache = JSON.parse(localStorage.getItem(READ_KEY) ?? "{}") as Record<string, ReadState>;
  } catch {
    readCache = {};
  }
  return readCache;
}

function saveRead() {
  try {
    localStorage.setItem(READ_KEY, JSON.stringify(readCache ?? {}));
  } catch {
    /* storage full or blocked: read state lasts for the session */
  }
}

function stateOf(me: string): ReadState {
  const s = readStore();
  return (s[me] ??= { ids: [], allBefore: null });
}

function buildNotifications(me: string): AppNotification[] {
  const e = employeeById(me);
  if (!e) return [];
  const now = appNow();
  const nowMs = now.getTime();
  const out: Omit<AppNotification, "read">[] = [];
  const items = allItems();
  const recent = (iso: string | undefined, days: number) =>
    !!iso && nowMs - new Date(iso).getTime() <= days * MS_DAY && new Date(iso).getTime() <= nowMs;

  // My requests: one notification for the latest decision on each.
  for (const item of items) {
    if (item.employeeId !== me || item.status === "cancelled" || item.category === "Cash advance")
      continue;
    const acted = item.steps
      .map((s, i) => ({ s, i }))
      .filter(({ s }) => (s.status === "approved" || s.status === "rejected") && s.actedAt)
      .sort((a, b) => a.s.actedAt!.localeCompare(b.s.actedAt!));
    const last = acted[acted.length - 1];
    if (!last || !recent(last.s.actedAt, 14)) continue;
    const to = `/app/kotak-masuk/${encodeURIComponent(item.id)}`;
    if (last.s.status === "rejected" || item.status === "approved")
      out.push({
        id: `req~${item.id}~${last.i}`,
        kind: "decided",
        at: last.s.actedAt!,
        to,
        item,
        decision: last.s.status === "rejected" ? "rejected" : "approved",
        personId: last.s.approverId,
        note: last.s.note,
      });
    else if (item.status === "pending")
      out.push({
        id: `req~${item.id}~${last.i}`,
        kind: "progress",
        at: last.s.actedAt!,
        to,
        item,
        personId: last.s.approverId,
        nextId: waitingStep(item)?.approverId,
      });
  }

  // Payslip published.
  const run = runs
    .filter((r) => r.entityId === e.entityId && r.publishedAt)
    .sort((a, b) => b.month.localeCompare(a.month))[0];
  if (run?.publishedAt && recent(run.publishedAt, 30))
    out.push({
      id: `slip~${run.id}`,
      kind: "payslip",
      at: run.publishedAt,
      to: `/app/slip-gaji/${run.id}`,
      month: run.month,
    });

  // Today's clock-in result.
  for (const offset of [0, -1]) {
    const date = day(offset);
    const rec = attendanceRecord(me, date);
    const p = rec?.clockIn ?? rec?.clockOut;
    if (!rec || !p) continue;
    // A day outside the area: HR reviews the whole attendance.
    const review = rec.review;
    if (offset === -1 && !review) continue;
    const result = review
      ? review.status === "rejected"
        ? "rejected"
        : review.status === "accepted"
          ? "accepted"
          : "flagged"
      : p.check === "passed"
        ? "passed"
        : null;
    if (!result) continue;
    const reviewAt = review?.at;
    out.push({
      id: `in~${date}~${result}`,
      kind: "clockIn",
      at:
        (result === "accepted" || result === "rejected") && reviewAt
          ? reviewAt
          : new Date(new Date(p.at).getTime() + 60_000).toISOString(),
      to: `/app/kehadiran/riwayat/${date}`,
      clock: {
        date,
        time: hhmm(p.at) ?? "",
        place: placeOf(p.location, employeeById(me)?.branchId ?? ""),
        result,
      },
    });
  }

  // Announcements from the last two weeks.
  for (const a of announcements) {
    if (a.branchIds.length && !a.branchIds.includes(e.branchId)) continue;
    if (!recent(a.publishedAt, 14)) continue;
    out.push({
      id: `ann~${a.id}`,
      kind: "announcement",
      at: a.publishedAt,
      to: `/app/pengumuman/${a.id}`,
      announcement: { id: a.id, title: a.title, category: a.category },
    });
  }

  // Colleagues at my site with a birthday today.
  const t = today();
  for (const x of employees) {
    if (!x.active || x.id === me || x.branchId !== e.branchId) continue;
    const b = parseYmd(x.birthDate);
    if (b.getMonth() !== t.getMonth() || b.getDate() !== t.getDate()) continue;
    // Same department first; at a big site, keep it to the people I work with.
    if (x.departmentId !== e.departmentId && x.managerId !== e.id && e.managerId !== x.managerId)
      continue;
    out.push({
      id: `bday~${x.id}~${day(0)}`,
      kind: "birthday",
      at: at(0, 7, 0),
      to: `/app/org/${x.id}`,
      personId: x.id,
    });
  }

  // Next week's schedule, published last Friday afternoon.
  const fri = (() => {
    let d = t;
    while (d.getDay() !== 5) d = addDays(d, -1);
    return d;
  })();
  const nextMon = addDays(fri, 3);
  const pub = new Date(fri);
  pub.setHours(16, 0, 0, 0);
  if (pub.getTime() <= nowMs)
    out.push({
      id: `sched~${ymd(nextMon)}`,
      kind: "schedule",
      at: pub.toISOString(),
      to: "/app/kalender",
      schedule: { from: ymd(nextMon), to: ymd(addDays(nextMon, 6)) },
    });

  // Reminder: annual leave that expires at year end.
  const bal = annualBalance(me);
  const daysLeft = (parseYmd(bal.expiresOn).getTime() - t.getTime()) / MS_DAY;
  if (bal.remaining - bal.pending > 0 && daysLeft >= 0 && daysLeft <= 31)
    out.push({
      id: `remind~leave~${bal.expiresOn}`,
      kind: "reminder",
      at: at(-1, 8, 0),
      to: "/app/cuti/saldo",
      reminder: {
        key: "leaveExpiry",
        days: bal.remaining - bal.pending,
        date: bal.expiresOn,
      },
    });

  const st = stateOf(me);
  const readIds = new Set(st.ids);
  // Anything from before yesterday counts as seen on first open.
  const fresh = new Date(t);
  fresh.setDate(fresh.getDate() - 1);
  const floor = Math.max(fresh.getTime(), st.allBefore ? new Date(st.allBefore).getTime() : 0);
  return out
    .map((n) => ({
      ...n,
      read: readIds.has(n.id) || new Date(n.at).getTime() < floor,
    }))
    .sort((a, b) => b.at.localeCompare(a.at));
}

export function listNotifications(me: string) {
  return mockRequest(() => buildNotifications(me));
}

/** Tab badge: unread notifications plus requests waiting on me. */
export function unreadCountSync(me: string): number {
  return buildNotifications(me).filter((n) => !n.read).length + myApprovalsSync(me).length;
}

export function unreadCount(me: string) {
  return mockRequest(() => unreadCountSync(me));
}

export function markRead(me: string, id: string) {
  return mockRequest(() => {
    const st = stateOf(me);
    if (!st.ids.includes(id)) st.ids.push(id);
    saveRead();
  }, -140);
}

export function markAllRead(me: string) {
  return mockRequest(() => {
    const st = stateOf(me);
    st.allBefore = appNow().toISOString();
    st.ids = [];
    saveRead();
  });
}

// Shared with the other open tabs (see src/lib/sync.ts).
export const approveRequest = synced("approveRequest", approveRequestAction);
export const rejectRequest = synced("rejectRequest", rejectRequestAction);
export const approveMany = synced("approveMany", approveManyAction);

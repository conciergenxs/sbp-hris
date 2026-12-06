/**
 * Small helpers shared by the Time module's mock stores.
 */
import { createRng } from "@/mocks/rng";
import { addDays, monthKey, parseYmd, ymd } from "@/mocks/dates";
import { employeeById, people, type Employee } from "@/mocks/data/employees";
import type { InboxStep } from "@/mocks/inbox";

/**
 * First month the Time module holds complete records for: attendance, time
 * off and overtime requests all start on its 1st. Payroll reads Time's recap
 * for every closed month from here on.
 */
export function historyStartMonth(): string {
  return monthKey(-3);
}

export function historyStart(): string {
  return `${historyStartMonth()}-01`;
}

/** FNV-1a, so every (employee, day) pair gets its own stable random stream. */
export function hash(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

export function rngFor(...parts: (string | number)[]) {
  return createRng(hash(parts.join("|")) ^ 0x7a11);
}

/** Numeric part of `emp-123`. */
export function empNum(id: string): number {
  return Number(id.replace(/\D/g, "")) || 0;
}

/** "08:30" → 510. */
export function toMin(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  return (h ?? 0) * 60 + (m ?? 0);
}

/** 510 → "08:30" (wraps past midnight). */
export function fromMin(min: number): string {
  const m = ((Math.round(min) % 1440) + 1440) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
}

/** ISO timestamp for `minutes` after local midnight of `date` (may run past 24h). */
export function isoAt(date: string, minutes: number): string {
  const d = parseYmd(date);
  d.setMinutes(Math.round(minutes));
  return d.toISOString();
}

export function minutesOfIso(iso: string, baseDate: string): number {
  return Math.round((new Date(iso).getTime() - parseYmd(baseDate).getTime()) / 60_000);
}

export function dateRange(from: string, to: string): string[] {
  const out: string[] = [];
  let d = parseYmd(from);
  const end = parseYmd(to);
  while (d <= end) {
    out.push(ymd(d));
    d = addDays(d, 1);
  }
  return out;
}

export function dow(date: string): number {
  return parseYmd(date).getDay();
}

/** Whether the person was on the payroll on that date. */
export function employedOn(e: Employee, date: string): boolean {
  if (e.joinDate > date) return false;
  if (e.resignDate && e.resignDate <= date) return false;
  return true;
}

/** HR approver for a site: the site's HR supervisor, or the HC manager. */
export function hrApproverFor(e: Employee): Employee {
  const hc = people.hcManager();
  let hr: Employee = hc;
  if (e.branchId === "br-cikupa") hr = people.hrCikupa();
  else if (e.branchId === "br-cikarang") hr = people.hrCikarang();
  if (hr.id === e.id) hr = hc;
  return hr;
}

/** Standard approval line: direct manager, then HR. */
export function approvalLine(employeeId: string): string[] {
  const e = employeeById(employeeId);
  if (!e) return [people.hcManager().id];
  const hr = hrApproverFor(e);
  const mgr = e.managerId && e.managerId !== hr.id ? e.managerId : null;
  return mgr ? [mgr, hr.id] : [hr.id];
}

/** Builds approval steps in a given state. `decided` = how many steps acted. */
export function buildSteps(
  employeeId: string,
  outcome: "pending" | "approved" | "rejected" | "cancelled",
  actedAt: (stepIndex: number) => string,
  opts: { approvedSteps?: number; note?: string } = {},
): InboxStep[] {
  const line = approvalLine(employeeId);
  return line.map((approverId, i) => {
    if (outcome === "approved")
      return {
        approverId,
        status: "approved",
        actedAt: actedAt(i),
        note: i === line.length - 1 ? opts.note : undefined,
      };
    if (outcome === "rejected") {
      const rejectAt = Math.min(opts.approvedSteps ?? 0, line.length - 1);
      if (i < rejectAt) return { approverId, status: "approved", actedAt: actedAt(i) };
      if (i === rejectAt)
        return { approverId, status: "rejected", actedAt: actedAt(i), note: opts.note };
      return { approverId, status: "waiting" };
    }
    if (outcome === "cancelled") return { approverId, status: "waiting" };
    const done = opts.approvedSteps ?? 0;
    if (i < done) return { approverId, status: "approved", actedAt: actedAt(i) };
    return { approverId, status: "waiting" };
  });
}

/** Approves every remaining step on behalf of an admin (admin override). */
export function approveAllSteps(steps: InboxStep[], approverId: string, note?: string): void {
  const now = new Date().toISOString();
  let first = true;
  for (let i = 0; i < steps.length; i++) {
    const s = steps[i]!;
    if (s.status === "waiting") {
      steps[i] = {
        ...s,
        status: "approved",
        actedAt: now,
        note: first ? note : undefined,
        approverId: first ? approverId : s.approverId,
      };
      first = false;
    }
  }
}

/** Label for where a pending request currently sits. */
export function pendingStage(steps: InboxStep[]): string {
  const idx = steps.findIndex((s) => s.status === "waiting");
  if (idx < 0) return "Pending";
  const who = employeeById(steps[idx]!.approverId);
  return who ? `Waiting for ${who.firstName}` : "Pending";
}

let version = 0;
/** Bumped by every Time mutation so derived caches know to rebuild. */
export function bumpVersion() {
  version += 1;
}
export function currentVersion() {
  return version;
}

export function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

/** Distance in metres between two coordinates (equirectangular, fine at site scale). */
export function distanceM(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6_371_000;
  const x = (((lng2 - lng1) * Math.PI) / 180) * Math.cos((((lat1 + lat2) / 2) * Math.PI) / 180);
  const y = ((lat2 - lat1) * Math.PI) / 180;
  return Math.sqrt(x * x + y * y) * R;
}

/** Coordinate `meters` away from a point at `bearingDeg`. */
export function offsetCoord(lat: number, lng: number, meters: number, bearingDeg: number) {
  const b = (bearingDeg * Math.PI) / 180;
  const dLat = (meters * Math.cos(b)) / 111_320;
  const dLng = (meters * Math.sin(b)) / (111_320 * Math.cos((lat * Math.PI) / 180));
  return { lat: lat + dLat, lng: lng + dLng };
}

/** Keeps seeded timestamps in the past. */
export function clampPast(iso: string, minutesBack = 45): string {
  return new Date(iso).getTime() > Date.now()
    ? new Date(Date.now() - minutesBack * 60_000).toISOString()
    : iso;
}

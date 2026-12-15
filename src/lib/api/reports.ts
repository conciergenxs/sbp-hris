/**
 * Reports API: read-only aggregations across Employees, Time, Payroll and
 * Recruitment for the central Reports page.
 *
 * Every figure is derived from the same stores and calculations the source
 * modules use, so a number here matches the page it came from:
 *  - Workforce: the employee roster (join and resign dates, resignations).
 *  - Attendance: Time's monthly recap for every closed month Time covers.
 *  - Overtime: the approved overtime feed Payroll pays from (Time's requests,
 *    or the shared overtime history before Time's first month), priced with
 *    the same PP 35/2021 calculation.
 *  - Payroll: run payslips (statutory summary); trends come from payroll.ts.
 *  - Recruitment: the recruitment runs and their candidates.
 */
import { mockRequest } from "@/mocks/runtime";
import { day, monthEnd, monthKey, monthLabel, parseYmd, today } from "@/mocks/dates";
import {
  EMPLOYMENT_STATUSES,
  branchById,
  departmentById,
  entities,
  entityById,
  type EmploymentStatus,
} from "@/mocks/data/company";
import { employeeById, employees, type Employee } from "@/mocks/data/employees";
import { REASON_FOR_SEED, resignations } from "@/mocks/employees/store";
import { recapFor, type MonthlyRecap } from "@/mocks/time/attendance";
import { overtimePay } from "@/mocks/time/overtime-source";
import { approvedOvertime, timeCoversMonth } from "@/mocks/time/payroll-feed";
import { currentVersion, historyStartMonth } from "@/mocks/time/util";
import { ensureSnapshot, runFor } from "@/mocks/payroll/store";
import { db, isClosed } from "@/mocks/recruitment/store";
import {
  SHORTLIST_THRESHOLD,
  SOURCE_LABEL,
  STAGES,
  type Candidate,
  type Source,
} from "@/mocks/recruitment/types";
import { STAGE_GROUP, STAGE_GROUP_LABEL, type StageGroup } from "@/lib/api/recruitment";

/** Dates a report covers, `YYYY-MM-DD`, inclusive. The end never passes today. */
export interface Period {
  from: string;
  to: string;
}

const ymdOf = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const addDaysYmd = (s: string, n: number) => {
  const d = parseYmd(s);
  d.setDate(d.getDate() + n);
  return ymdOf(d);
};

/** This year so far: the reports' default. */
/** The last 12 months, this month included: the reports' default. */
export function defaultReportPeriod(): Period {
  const t = today();
  const from = new Date(t.getFullYear(), t.getMonth() - 11, 1);
  return {
    from: `${from.getFullYear()}-${String(from.getMonth() + 1).padStart(2, "0")}-01`,
    to: day(0),
  };
}

/** Last day the period covers: its end, or today if that comes first. */
export const periodEnd = (p: Period) => (p.to > day(0) ? day(0) : p.to);

/** Month keys the period touches, oldest first, up to this month. */
export function periodMonths(p: Period): string[] {
  const out: string[] = [];
  const end = periodEnd(p).slice(0, 7);
  const d = parseYmd(`${p.from.slice(0, 7)}-01`);
  for (let i = 0; i < 60; i++) {
    const k = ymdOf(d).slice(0, 7);
    if (k > end) break;
    out.push(k);
    d.setMonth(d.getMonth() + 1);
  }
  return out;
}

const MONTH_SHORT = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];
const shortLabel = (key: string) => MONTH_SHORT[Number(key.slice(5, 7)) - 1]!;
const DAY_MS = 86_400_000;

const inEntities = (entityIds: string[]) => {
  const set = new Set(entityIds);
  return (e: Pick<Employee, "entityId">) => set.has(e.entityId);
};

// ── Workforce ──────────────────────────────────────────────────────────────

export type LeaverKind = "Voluntary" | "Involuntary";

export interface WorkforceMonth {
  month: string;
  label: string;
  fullLabel: string;
  /** Headcount at the end of the month (today for the current month). */
  headcount: number;
  joiners: number;
  leavers: number;
  voluntary: number;
  involuntary: number;
  /** Leavers ÷ average headcount in the month, in percent. */
  turnover: number;
  voluntaryRate: number;
  involuntaryRate: number;
  partial: boolean;
}

export interface CountRow {
  key: string;
  label: string;
  count: number;
}

export interface DepartmentRow {
  id: string;
  name: string;
  costCenter: string;
  headcount: number;
  joiners: number;
  leavers: number;
  /** Annualized turnover over the period, in percent. */
  turnover: number;
}

export interface WorkforceReport {
  /** First day the figures are complete from (leavers are on record from then). */
  dataFrom: string;
  asOf: string;
  periodStart: string;
  headcount: number;
  headcountStart: number;
  joiners: number;
  leavers: number;
  voluntary: number;
  involuntary: number;
  /** Leavers over the period ÷ average headcount, scaled to a year, in percent. */
  annualizedTurnover: number;
  months: WorkforceMonth[];
  byCompany: CountRow[];
  byDepartment: CountRow[];
  byStatus: CountRow[];
  byTenure: CountRow[];
  departments: DepartmentRow[];
}

/** On the payroll the morning of `date`: joined, and the last day hasn't passed. */
function employedOn(e: Employee, date: string): boolean {
  return e.joinDate <= date && (!e.resignDate || e.resignDate >= date);
}

/** Left the company: the last working day has passed. */
function leftBetween(e: Employee, from: string, to: string): boolean {
  return !!e.resignDate && e.resignDate >= from && e.resignDate <= to && e.resignDate < day(0);
}

/** Voluntary or involuntary, from the approved resignation's PP 35/2021 reason. */
export function leaverKind(e: Employee): LeaverKind {
  const r = [...resignations]
    .reverse()
    .find((x) => x.employeeId === e.id && x.status !== "rejected" && x.status !== "cancelled");
  const key =
    r?.reasonKey ??
    (e.resignReason ? REASON_FOR_SEED[e.resignReason] : undefined) ??
    (/not renewed|terminat|dismiss|misconduct|probation|efficien|redundan/i.test(
      e.resignReason ?? "",
    )
      ? "pkwt-end"
      : "voluntary");
  return key === "voluntary" ? "Voluntary" : "Involuntary";
}

const TENURE_BANDS: { key: string; label: string; maxYears: number }[] = [
  { key: "lt1", label: "Under 1 year", maxYears: 1 },
  { key: "1-2", label: "1 to 2 years", maxYears: 2 },
  { key: "2-5", label: "2 to 5 years", maxYears: 5 },
  { key: "5-10", label: "5 to 10 years", maxYears: 10 },
  { key: "10+", label: "10 years or more", maxYears: Infinity },
];

function countBy(rows: Employee[], key: (e: Employee) => string): Map<string, number> {
  const m = new Map<string, number>();
  for (const e of rows) m.set(key(e), (m.get(key(e)) ?? 0) + 1);
  return m;
}

function workforce(period: Period, entityIds: string[]): WorkforceReport {
  const t = periodEnd(period);
  const pool = employees.filter(inEntities(entityIds));
  const keys = periodMonths(period);
  const periodStart = period.from;

  const monthRows: WorkforceMonth[] = keys.map((m) => {
    const first = `${m}-01` < periodStart ? periodStart : `${m}-01`;
    const partial = monthEnd(m) > t;
    const end = partial ? t : monthEnd(m);
    const start = pool.filter((e) => employedOn(e, first)).length;
    const hc = pool.filter((e) => employedOn(e, end)).length;
    const left = pool.filter((e) => leftBetween(e, first, end));
    const voluntary = left.filter((e) => leaverKind(e) === "Voluntary").length;
    const avg = (start + hc) / 2;
    return {
      month: m,
      label: shortLabel(m),
      fullLabel: partial ? `${monthLabel(m)} to date` : monthLabel(m),
      headcount: hc,
      joiners: pool.filter((e) => e.joinDate >= first && e.joinDate <= end).length,
      leavers: left.length,
      voluntary,
      involuntary: left.length - voluntary,
      turnover: avg ? (left.length / avg) * 100 : 0,
      voluntaryRate: avg ? (voluntary / avg) * 100 : 0,
      involuntaryRate: avg ? ((left.length - voluntary) / avg) * 100 : 0,
      partial,
    };
  });

  const days = Math.round((parseYmd(t).getTime() - parseYmd(periodStart).getTime()) / DAY_MS) + 1;
  const annualize = 365 / Math.max(1, days);
  const active = pool.filter((e) => employedOn(e, t));
  const headcountStart = pool.filter((e) => employedOn(e, periodStart)).length;
  const leavers = monthRows.reduce((s, r) => s + r.leavers, 0);
  const voluntary = monthRows.reduce((s, r) => s + r.voluntary, 0);
  const avgHeadcount =
    (headcountStart + monthRows.reduce((s, r) => s + r.headcount, 0)) / (keys.length + 1);

  const byTenure = new Map<string, number>();
  for (const e of active) {
    const years = (parseYmd(t).getTime() - parseYmd(e.joinDate).getTime()) / (365.25 * DAY_MS);
    const band = TENURE_BANDS.find((b) => years < b.maxYears)!;
    byTenure.set(band.key, (byTenure.get(band.key) ?? 0) + 1);
  }

  const deptIds = [...new Set(pool.map((e) => e.departmentId))];
  const departments: DepartmentRow[] = deptIds
    .map((id) => {
      const rows = pool.filter((e) => e.departmentId === id);
      const hcNow = rows.filter((e) => employedOn(e, t)).length;
      const hcStart = rows.filter((e) => employedOn(e, periodStart)).length;
      const left = rows.filter((e) => leftBetween(e, periodStart, t)).length;
      const avg = (hcNow + hcStart) / 2;
      const d = departmentById(id);
      return {
        id,
        name: d?.name ?? id,
        costCenter: d?.costCenter ?? "",
        headcount: hcNow,
        joiners: rows.filter((e) => e.joinDate >= periodStart && e.joinDate <= t).length,
        leavers: left,
        turnover: avg ? (left / avg) * annualize * 100 : 0,
      };
    })
    .filter((d) => d.headcount || d.leavers)
    .sort((a, b) => b.headcount - a.headcount);

  const company = countBy(active, (e) => e.entityId);
  const dept = countBy(active, (e) => e.departmentId);
  const status = countBy(active, (e) => e.status);

  return {
    dataFrom: `${
      employees
        .map((e) => e.resignDate)
        .filter((d): d is string => !!d)
        .sort()[0]
        ?.slice(0, 7) ?? periodStart.slice(0, 7)
    }-01`,
    asOf: t,
    periodStart,
    headcount: active.length,
    headcountStart,
    joiners: monthRows.reduce((s, r) => s + r.joiners, 0),
    leavers,
    voluntary,
    involuntary: leavers - voluntary,
    annualizedTurnover: avgHeadcount ? (leavers / avgHeadcount) * annualize * 100 : 0,
    months: monthRows,
    byCompany: entities
      .filter((x) => company.has(x.id))
      .map((x) => ({ key: x.id, label: x.shortName, count: company.get(x.id)! }))
      .sort((a, b) => b.count - a.count),
    byDepartment: [...dept]
      .map(([id, count]) => ({ key: id, label: departmentById(id)?.name ?? id, count }))
      .sort((a, b) => b.count - a.count),
    byStatus: EMPLOYMENT_STATUSES.filter((s: EmploymentStatus) => status.has(s)).map((s) => ({
      key: s,
      label: s,
      count: status.get(s)!,
    })),
    byTenure: TENURE_BANDS.map((b) => ({
      key: b.key,
      label: b.label,
      count: byTenure.get(b.key) ?? 0,
    })),
    departments,
  };
}

/** Headcount, joiners, leavers and turnover for the companies in view. */
export function workforceReport(period: Period, entityIds: string[]): Promise<WorkforceReport> {
  return mockRequest(() => workforce(period, entityIds));
}

// ── Attendance and overtime ───────────────────────────────────────────────

interface Cached<T> {
  version: number;
  value: T;
}

const recapCache = new Map<string, Cached<Map<string, MonthlyRecap>>>();
const overtimeCache = new Map<string, Cached<Map<string, { hours: number; cost: number }>>>();

/** Time's monthly recap for everyone employed in a month, cached per month. */
function recapsFor(month: string): Map<string, MonthlyRecap> {
  const v = currentVersion();
  const hit = recapCache.get(month);
  if (hit && hit.version === v) return hit.value;
  const first = `${month}-01`;
  const last = monthEnd(month);
  const out = new Map<string, MonthlyRecap>();
  for (const e of employees) {
    if (e.joinDate > last || (e.resignDate && e.resignDate < first)) continue;
    out.set(e.id, recapFor(e.id, month));
  }
  recapCache.set(month, { version: v, value: out });
  return out;
}

/**
 * Approved overtime hours and pay per employee for a month, cached per month.
 * The same feed and calculation `payrollInputsSync` and the payroll engine use.
 */
function overtimeFor(month: string): Map<string, { hours: number; cost: number }> {
  // Months before Time's history never change, so their cache never expires.
  const v = month < historyStartMonth() ? -1 : currentVersion();
  const hit = overtimeCache.get(month);
  if (hit && hit.version === v) return hit.value;
  const out = new Map<string, { hours: number; cost: number }>();
  for (const [id, list] of approvedOvertime(month)) {
    const e = employeeById(id);
    if (!e || !list.length) continue;
    out.set(id, {
      hours: list.reduce((s, o) => s + o.hours, 0),
      cost: overtimePay(e, list).amount,
    });
  }
  overtimeCache.set(month, { version: v, value: out });
  return out;
}

export interface AttendanceMonth {
  month: string;
  label: string;
  fullLabel: string;
  employees: number;
  /** Present days ÷ (scheduled days − time off), in percent. */
  rate: number;
  lateCount: number;
  absentDays: number;
  leaveDays: number;
}

export interface OvertimeMonth {
  month: string;
  label: string;
  fullLabel: string;
  hours: number;
  cost: number;
  employees: number;
}

/** One company (PT) in the attendance report. */
export interface SiteRow {
  id: string;
  name: string;
  employees: number;
  rate: number;
  lateCount: number;
  absentDays: number;
  /** App clock-ins (face or location) that went to HR review. */
  flaggedClockIns: number;
  /** Of those, the ones HR rejected. */
  rejectedClockIns: number;
  overtimeHours: number;
  overtimeCost: number;
}

export interface OvertimeBreakdownRow {
  key: string;
  label: string;
  hours: number;
  cost: number;
}

export interface AttendanceReport {
  /** Closed months Time holds complete records for, oldest first. */
  attendanceMonths: AttendanceMonth[];
  overtimeMonths: OvertimeMonth[];
  overtimeBySite: OvertimeBreakdownRow[];
  overtimeByDepartment: OvertimeBreakdownRow[];
  sites: SiteRow[];
}

interface Agg {
  scheduled: number;
  present: number;
  leave: number;
  late: number;
  absent: number;
  flagged: number;
  rejected: number;
  people: number;
}
const emptyAgg = (): Agg => ({
  scheduled: 0,
  present: 0,
  leave: 0,
  late: 0,
  absent: 0,
  flagged: 0,
  rejected: 0,
  people: 0,
});
const addRecap = (a: Agg, r: MonthlyRecap) => {
  a.scheduled += r.scheduledDays;
  a.present += r.presentDays;
  a.leave += r.leaveDays;
  a.late += r.lateCount;
  a.absent += r.absentDays;
  a.flagged += r.flaggedClockIns;
  a.rejected += r.rejectedClockIns;
  a.people++;
};
const rateOf = (a: Agg) => {
  const expected = a.scheduled - a.leave;
  return expected > 0 ? (a.present / expected) * 100 : 0;
};

function attendance(period: Period, entityIds: string[]): AttendanceReport {
  const scoped = inEntities(entityIds);
  const inScope = (id: string) => {
    const e = employeeById(id);
    return !!e && scoped(e);
  };

  // Attendance counts closed months only; overtime counts every month in the period.
  const attKeys = periodMonths(period).filter((m) => m < monthKey(0) && timeCoversMonth(m));
  const siteAgg = new Map<string, Agg>();
  const attendanceMonths = attKeys.map((m) => {
    const a = emptyAgg();
    for (const [id, r] of recapsFor(m)) {
      if (!inScope(id) || r.scheduledDays === 0) continue;
      addRecap(a, r);
      // Rolled up per company (PT), not per site.
      const co = employeeById(id)!.entityId;
      const s = siteAgg.get(co) ?? emptyAgg();
      addRecap(s, r);
      siteAgg.set(co, s);
    }
    return {
      month: m,
      label: shortLabel(m),
      fullLabel: monthLabel(m),
      employees: a.people,
      rate: rateOf(a),
      lateCount: a.late,
      absentDays: a.absent,
      leaveDays: a.leave,
    };
  });

  const otKeys = periodMonths(period);
  const bySite = new Map<string, OvertimeBreakdownRow>();
  const byDept = new Map<string, OvertimeBreakdownRow>();
  const overtimeMonths = otKeys.map((m) => {
    let hours = 0;
    let cost = 0;
    let people = 0;
    for (const [id, o] of overtimeFor(m)) {
      if (!inScope(id)) continue;
      const e = employeeById(id)!;
      hours += o.hours;
      cost += o.cost;
      people++;
      for (const [map, key, label] of [
        [bySite, e.entityId, entityById(e.entityId)?.legalName ?? e.entityId],
        [byDept, e.departmentId, departmentById(e.departmentId)?.name ?? e.departmentId],
      ] as const) {
        const row = map.get(key) ?? { key, label, hours: 0, cost: 0 };
        row.hours += o.hours;
        row.cost += o.cost;
        map.set(key, row);
      }
    }
    return {
      month: m,
      label: shortLabel(m),
      fullLabel: monthLabel(m),
      hours: Math.round(hours * 10) / 10,
      cost,
      employees: people,
    };
  });

  const sites: SiteRow[] = entities
    .filter((c) => entityIds.includes(c.id))
    .map((c) => {
      const a = siteAgg.get(c.id) ?? emptyAgg();
      const ot = bySite.get(c.id);
      const lastMonth = attKeys.length ? recapsFor(attKeys[attKeys.length - 1]!) : new Map();
      let people = 0;
      for (const id of lastMonth.keys()) {
        const e = employeeById(id);
        if (e && e.entityId === c.id && scoped(e)) people++;
      }
      return {
        id: c.id,
        name: c.legalName,
        employees: people,
        rate: rateOf(a),
        lateCount: a.late,
        absentDays: a.absent,
        flaggedClockIns: a.flagged,
        rejectedClockIns: a.rejected,
        overtimeHours: Math.round((ot?.hours ?? 0) * 10) / 10,
        overtimeCost: ot?.cost ?? 0,
      };
    });

  const sorted = (m: Map<string, OvertimeBreakdownRow>) =>
    [...m.values()]
      .map((r) => ({ ...r, hours: Math.round(r.hours * 10) / 10 }))
      .sort((a, b) => b.cost - a.cost);

  return {
    attendanceMonths,
    overtimeMonths,
    overtimeBySite: sorted(bySite),
    overtimeByDepartment: sorted(byDept),
    sites,
  };
}

/** Attendance for Time's closed months, and approved overtime for the period. */
export function attendanceReport(period: Period, entityIds: string[]): Promise<AttendanceReport> {
  return mockRequest(() => attendance(period, entityIds), 150);
}

// ── Payroll: BPJS and PPh 21 ──────────────────────────────────────────────

export interface StatutoryRow {
  key: string;
  label: string;
  company: number;
  employee: number;
}

export interface StatutorySummary {
  month: string;
  rows: StatutoryRow[];
  bpjsCompany: number;
  bpjsEmployee: number;
  pph21: number;
}

const PROGRAMS: { key: string; label: string; company: string[]; employee: string[] }[] = [
  { key: "kes", label: "BPJS Kesehatan", company: ["KES_CO"], employee: ["KES_EE"] },
  { key: "jht", label: "BPJS JHT", company: ["JHT_CO"], employee: ["JHT_EE"] },
  { key: "jp", label: "BPJS JP", company: ["JP_CO"], employee: ["JP_EE"] },
  { key: "jkk", label: "BPJS JKK", company: ["JKK"], employee: [] },
  { key: "jkm", label: "BPJS JKM", company: ["JKM"], employee: [] },
];

/** BPJS contributions by program and PPh 21 withheld, from the month's calculated runs. */
export function statutorySummary(month: string, entityIds: string[]): Promise<StatutorySummary> {
  return mockRequest(() => {
    const rows: StatutoryRow[] = PROGRAMS.map((p) => ({
      key: p.key,
      label: p.label,
      company: 0,
      employee: 0,
    }));
    let pph21 = 0;
    for (const id of entityIds) {
      const run = runFor(id, month);
      if (!run || run.status === "Draft") continue;
      for (const slip of ensureSnapshot(run)) {
        pph21 += slip.totals.pph21;
        PROGRAMS.forEach((p, i) => {
          for (const l of slip.benefits)
            if (p.company.includes(l.code)) rows[i]!.company += l.amount;
          for (const l of slip.deductions)
            if (p.employee.includes(l.code)) rows[i]!.employee += l.amount;
        });
      }
    }
    return {
      month,
      rows,
      bpjsCompany: rows.reduce((s, r) => s + r.company, 0),
      bpjsEmployee: rows.reduce((s, r) => s + r.employee, 0),
      pph21,
    };
  });
}

// ── Recruitment ───────────────────────────────────────────────────────────

export interface FunnelStep {
  key: StageGroup;
  label: string;
  /** Candidates who reached this stage or a later one. */
  count: number;
}

export interface SourceRow {
  key: Source;
  label: string;
  candidates: number;
  shortlisted: number;
  hired: number;
}

export interface ScoreBand {
  key: string;
  label: string;
  count: number;
  shortlisted: boolean;
}

export interface RunReportRow {
  id: string;
  role: string;
  site: string;
  company: string;
  openedAt: string;
  status: "Open" | "Closed";
  candidates: number;
  shortlisted: number;
  hired: number;
  /** Median days from application to signed offer, null when nobody has signed. */
  daysToHire: number | null;
}

export interface RecruitmentReport {
  /** First day the figures are complete from (the first recruitment opened). */
  dataFrom: string;
  candidates: number;
  funnel: FunnelStep[];
  sources: SourceRow[];
  scoreBands: ScoreBand[];
  analyzed: number;
  aiShortlisted: number;
  offers: { extended: number; accepted: number; declined: number; pending: number };
  timeToHire: { median: number | null; count: number; days: number[] };
  openRuns: number;
  openRoles: number;
  /** Candidates still moving through open recruitments. */
  inProgress: number;
  runs: RunReportRow[];
}

const GROUPS: StageGroup[] = ["sourced", "screening", "interview", "offer", "onboarding"];
const firstStageOf = (g: StageGroup) => STAGES.findIndex((s) => STAGE_GROUP[s] === g);

function median(xs: number[]): number | null {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid]! : (s[mid - 1]! + s[mid]!) / 2;
}

const daysToHire = (c: Candidate) =>
  c.offer?.signedAt
    ? Math.max(
        0,
        Math.round(
          (new Date(c.offer.signedAt).getTime() - new Date(c.appliedAt).getTime()) / DAY_MS,
        ),
      )
    : null;

const SCORE_BANDS: { key: string; label: string; min: number; max: number }[] = [
  { key: "lt50", label: "0–49", min: 0, max: 50 },
  { key: "50", label: "50–59", min: 50, max: 60 },
  { key: "60", label: "60–69", min: 60, max: 70 },
  { key: "70", label: "70–79", min: 70, max: 80 },
  { key: "80", label: "80–89", min: 80, max: 90 },
  { key: "90", label: "90+", min: 90, max: 101 },
];

function recruitment(period: Period, entityIds: string[]): RecruitmentReport {
  const since = parseYmd(period.from);
  const until = parseYmd(addDaysYmd(periodEnd(period), 1));
  const inRange = (iso: string) => new Date(iso) >= since && new Date(iso) < until;
  const runs = db.recruitments.filter(
    (r) =>
      entityIds.includes(r.entityId) &&
      new Date(r.createdAt) < until &&
      (!isClosed(r) || new Date(r.createdAt) >= since),
  );
  const runIds = new Set(runs.map((r) => r.id));
  const cs = db.candidates.filter(
    (c) => c.recruitmentId && runIds.has(c.recruitmentId) && inRange(c.appliedAt),
  );
  const stageIdx = (c: Candidate) => STAGES.indexOf(c.stage);
  const hired = (c: Candidate) => c.stage === "onboarding" && !c.excluded;
  const shortlisted = (c: Candidate) => (c.cvMatch?.score ?? -1) >= SHORTLIST_THRESHOLD;

  const funnel = GROUPS.map((g) => ({
    key: g,
    label: STAGE_GROUP_LABEL[g],
    count: cs.filter((c) => stageIdx(c) >= firstStageOf(g)).length,
  }));

  const sourceKeys: Source[] = ["jobstreet", "linkedin", "database"];
  const sources = sourceKeys
    .map((k) => {
      const xs = cs.filter((c) => c.source === k);
      return {
        key: k,
        label: SOURCE_LABEL[k],
        candidates: xs.length,
        shortlisted: xs.filter(shortlisted).length,
        hired: xs.filter(hired).length,
      };
    })
    .filter((s) => s.candidates > 0);

  const analyzed = cs.filter((c) => c.cvMatch);
  const scoreBands = SCORE_BANDS.map((b) => ({
    key: b.key,
    label: b.label,
    count: analyzed.filter((c) => c.cvMatch!.score >= b.min && c.cvMatch!.score < b.max).length,
    shortlisted: b.min >= SHORTLIST_THRESHOLD,
  }));

  const sent = cs.filter((c) => c.offer?.sentAt || c.offer?.signedAt);
  const accepted = sent.filter((c) => c.offer?.status === "signed").length;
  const declined = sent.filter((c) => c.excluded && c.offer?.status !== "signed").length;
  const ttH = cs.map(daysToHire).filter((d): d is number => d !== null);

  const open = runs.filter((r) => !isClosed(r));
  const rows: RunReportRow[] = runs
    .map((r) => {
      const xs = cs.filter((c) => c.recruitmentId === r.id);
      const all = db.candidates.filter((c) => c.recruitmentId === r.id);
      const b = branchById(r.branchId);
      return {
        id: r.id,
        role: r.role,
        site: b?.name ?? "",
        company: entityById(r.entityId)?.legalName ?? "",
        openedAt: r.createdAt,
        status: isClosed(r) ? ("Closed" as const) : ("Open" as const),
        candidates: xs.length,
        shortlisted: xs.filter(shortlisted).length,
        hired: all.filter(hired).length,
        daysToHire: median(all.map(daysToHire).filter((d): d is number => d !== null)),
      };
    })
    .sort((a, b) => b.openedAt.localeCompare(a.openedAt));

  return {
    dataFrom: `${
      db.recruitments
        .map((r) => r.createdAt)
        .sort()[0]
        ?.slice(0, 7) ?? period.from.slice(0, 7)
    }-01`,
    candidates: cs.length,
    funnel,
    sources,
    scoreBands,
    analyzed: analyzed.length,
    aiShortlisted: analyzed.filter(shortlisted).length,
    offers: {
      extended: sent.length,
      accepted,
      declined,
      pending: sent.length - accepted - declined,
    },
    timeToHire: { median: median(ttH), count: ttH.length, days: ttH },
    openRuns: open.length,
    openRoles: new Set(open.map((r) => r.positionId)).size,
    inProgress: db.candidates.filter(
      (c) =>
        c.recruitmentId &&
        open.some((r) => r.id === c.recruitmentId) &&
        !c.excluded &&
        c.stage !== "onboarding",
    ).length,
    runs: rows,
  };
}

/** Hiring funnel, sources, AI shortlist rate, offers and time to hire. */
export function recruitmentReport(period: Period, entityIds: string[]): Promise<RecruitmentReport> {
  return mockRequest(() => recruitment(period, entityIds));
}

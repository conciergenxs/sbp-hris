/**
 * Localised one-line description of any Inbox item for app lists. The
 * dashboard's InboxItem title/summary are English, so app screens build
 * their own from the underlying record. Every source key the app can show
 * (my requests, my approvals, notifications) has a case here; an unknown or
 * missing record falls back to the localised type and the submit date, never
 * to the English dashboard summary.
 */
import type { InboxItem } from "@/mocks/inbox";
import { leaveRequests } from "@/mocks/time/leave";
import { overtimePlans, overtimeRequests } from "@/mocks/time/overtime";
import { correctionRequests, shiftChangeRequests } from "@/mocks/time/requests";
import { shiftByCode } from "@/mocks/time/shifts";
import { cashAdvances, loans, reimbursements } from "@/mocks/finance/store";
import { dataChanges, mppRequests, transfers } from "@/mocks/employees/store";
import { resignationLastDay } from "@/lib/api/app-requests";
import { kindOf } from "@/lib/api/app-account";
import type { TFn } from "@/lib/app/i18n";
import type { Fmt } from "@/lib/app/format";
import { CATEGORY_META } from "@/lib/app/requests";

export interface RequestLine {
  title: string;
  subtitle: string;
}

/** "07:30–15:30" for a work shift code, or the shift's localised name. */
function shiftTimes(t: TFn, code: string): string {
  const s = shiftByCode(code);
  return s && s.kind === "work" ? `${s.start}–${s.end}` : tr(t, `shift.${code}`, code);
}

export function describeRequest(item: InboxItem, t: TFn, f: Fmt): RequestLine {
  const fallback = {
    title: t(CATEGORY_META[item.category].labelKey),
    subtitle: f.date(item.submittedAt),
  };
  switch (item.sourceKey) {
    case "time-off": {
      const r = leaveRequests.find((x) => x.id === item.recordId);
      if (!r) return fallback;
      return {
        title: t(`policy.${r.policyId}`),
        subtitle: `${f.range(r.startDate, r.endDate)}, ${f.days(r.days)}`,
      };
    }
    case "overtime": {
      const r = overtimeRequests.find((x) => x.id === item.recordId);
      if (!r) return fallback;
      return {
        title: t("request.overtime"),
        subtitle: `${f.dayMonth(r.date)}, ${r.startTime}–${r.endTime} (${f.duration(r.minutes)})`,
      };
    }
    case "overtime-plan": {
      const p = overtimePlans.find((x) => x.id === item.recordId);
      if (!p) return fallback;
      return {
        title: t("request.overtimePlan"),
        subtitle: `${f.dayMonth(p.date)}, ${t("request.people", { n: p.employeeIds.length })} × ${f.duration(p.minutes)}`,
      };
    }
    case "attendance": {
      const r = correctionRequests.find((x) => x.id === item.recordId);
      if (!r) return fallback;
      return { title: t("request.correction"), subtitle: f.weekdayDate(r.date) };
    }
    case "change-shift": {
      const r = shiftChangeRequests.find((x) => x.id === item.recordId);
      if (!r) return fallback;
      return {
        title: t("request.shift"),
        subtitle: `${f.weekdayShort(r.date)} ${f.dayMonth(r.date)}, ${shiftTimes(t, r.fromShift)} → ${shiftTimes(t, r.toShift)}`,
      };
    }
    case "reimbursement": {
      const r = reimbursements.find((x) => x.id === item.recordId);
      if (!r) return fallback;
      return {
        title: `${t("request.reimburse")} ${lowerFirst(t(`policy.${r.policyId}`))}`,
        subtitle: `${f.money(r.amount)}, ${f.dayMonth(r.expenseDate)}`,
      };
    }
    case "cash-advance": {
      const r = cashAdvances.find((x) => x.id === item.recordId);
      if (!r) return fallback;
      return { title: t("request.cashAdvance"), subtitle: `${f.money(r.amount)}, ${r.purpose}` };
    }
    case "loan": {
      const l = loans.find((x) => x.id === item.recordId);
      if (!l) return fallback;
      return {
        title: t(`policy.${l.policyId}`),
        subtitle: t("request.loanLine", { amount: f.money(l.principal), n: l.tenor }),
      };
    }
    case "emp-resign": {
      const last = resignationLastDay(item.recordId);
      return {
        title: t("request.resign"),
        subtitle: last ? t("request.lastDay", { date: f.date(last) }) : fallback.subtitle,
      };
    }
    case "emp-data": {
      const d = dataChanges.find((x) => x.id === item.recordId);
      if (!d) return fallback;
      return {
        title: t(`request.dataChange.${kindOf(d)}`),
        subtitle: t("request.sentOn", { date: f.date(d.submittedAt) }),
      };
    }
    case "emp-mpp": {
      const r = mppRequests.find((x) => x.id === item.recordId);
      if (!r) return fallback;
      return {
        title: t("request.mpp"),
        subtitle: `${t("request.people", { n: r.headcount })}, ${f.month(r.startMonth)}`,
      };
    }
    case "emp-transfer": {
      const r = transfers.find((x) => x.id === item.recordId);
      if (!r) return fallback;
      return {
        title: t("request.transfer"),
        subtitle: t("request.effective", { date: f.date(r.effectiveDate) }),
      };
    }
    default:
      return fallback;
  }
}

/** Translated value, or the raw value when the dictionary has no entry. */
export function tr(t: TFn, key: string, fallback: string): string {
  const v = t(key);
  return v === key ? fallback : v;
}

/** Localised holiday / calendar event name (the Time calendar stores English). */
export function holidayName(name: string, t: TFn): string {
  return tr(t, `holiday.${name}`, name);
}

function lowerFirst(s: string) {
  return s.charAt(0).toLowerCase() + s.slice(1);
}

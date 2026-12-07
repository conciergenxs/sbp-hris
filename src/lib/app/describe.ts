/**
 * Localised one-line description of any Inbox item for app lists. The
 * dashboard's InboxItem title/summary are English, so app screens build
 * their own from the underlying record. Extend the switch when a new
 * request type appears.
 */
import type { InboxItem } from "@/mocks/inbox";
import { leaveRequests } from "@/mocks/time/leave";
import { overtimeRequests } from "@/mocks/time/overtime";
import { correctionRequests, shiftChangeRequests } from "@/mocks/time/requests";
import { cashAdvances, reimbursements } from "@/mocks/finance/store";
import type { TFn } from "@/lib/app/i18n";
import type { Fmt } from "@/lib/app/format";
import { CATEGORY_META } from "@/lib/app/requests";

export interface RequestLine {
  title: string;
  subtitle: string;
}

export function describeRequest(item: InboxItem, t: TFn, f: Fmt): RequestLine {
  const fallback = { title: t(CATEGORY_META[item.category].labelKey), subtitle: item.summary };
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
        subtitle: `${f.dayMonth(r.date)}, ${r.fromShift} → ${r.toShift}`,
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
    default:
      return fallback;
  }
}

/** Localised holiday / calendar event name (the Time calendar stores English). */
export function holidayName(name: string, t: TFn): string {
  const key = `holiday.${name}`;
  const out = t(key);
  return out === key ? name : out;
}

function lowerFirst(s: string) {
  return s.charAt(0).toLowerCase() + s.slice(1);
}

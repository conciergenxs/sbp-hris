/**
 * Localised wording for Inbox items in Kotak masuk, Persetujuan and the
 * request detail. Builds on `describeRequest` (shared) and covers the types
 * it leaves to the English dashboard summary.
 */
import type { InboxItem } from "@/mocks/inbox";
import { describeRequest, type RequestLine } from "@/lib/app/describe";
import type { TFn } from "@/lib/app/i18n";
import type { Fmt } from "@/lib/app/format";
import { appNow } from "@/lib/app/clock";
import { CATEGORY_META } from "@/lib/app/requests";
import { shiftChangeRequests } from "@/mocks/time/requests";
import { shiftByCode } from "@/mocks/time/shifts";
import { dataChanges, mppRequests, resignations } from "@/mocks/employees/store";
import { loans, reimbursements } from "@/mocks/finance/store";
import { overtimePlans } from "@/mocks/time/overtime";
import { leaveRequests } from "@/mocks/time/leave";
import { overtimeRequests } from "@/mocks/time/overtime";
import { correctionRequests } from "@/mocks/time/requests";
import { cashAdvances } from "@/mocks/finance/store";

const times = (code: string) => {
  const s = shiftByCode(code);
  return s && s.kind === "work" ? `${s.start}–${s.end}` : code;
};

const lowerFirst = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

/** Translated value, or the raw value when the dictionary has no entry. */
export function tr(t: TFn, key: string, fallback: string): string {
  const v = t(key);
  return v === key ? fallback : v;
}

export function shiftName(t: TFn, code: string): string {
  return tr(t, `shift.${code}`, code);
}

/** Title and subtitle for list rows, in the app's language. */
export function describeItem(item: InboxItem, t: TFn, f: Fmt): RequestLine {
  switch (item.sourceKey) {
    case "change-shift": {
      const r = shiftChangeRequests.find((x) => x.id === item.recordId);
      if (!r) break;
      return {
        title: t("request.shift"),
        subtitle: `${f.weekdayShort(r.date)} ${f.dayMonth(r.date)}, ${times(r.fromShift)} → ${times(r.toShift)}`,
      };
    }
    case "emp-data": {
      const d = dataChanges.find((x) => x.id === item.recordId);
      if (!d) break;
      return {
        title: t("request.dataChange"),
        subtitle: tr(t, `data.${d.kind}`, d.kind),
      };
    }
    case "emp-mpp": {
      const r = mppRequests.find((x) => x.id === item.recordId);
      if (!r) break;
      return { title: t("request.mpp"), subtitle: `${r.headcount} × ${f.month(r.startMonth)}` };
    }
    case "loan": {
      const l = loans.find((x) => x.id === item.recordId);
      if (!l) break;
      return { title: t(`policy.${l.policyId}`), subtitle: `${f.money(l.principal)}, ${l.tenor}×` };
    }
    case "emp-resign": {
      const r = resignations.find((x) => x.id === item.recordId);
      if (!r) break;
      return { title: t("request.resign"), subtitle: f.date(r.lastDay) };
    }
    case "overtime-plan": {
      const p = overtimePlans.find((x) => x.id === item.recordId);
      if (!p) break;
      return {
        title: t("request.overtime"),
        subtitle: `${f.dayMonth(p.date)}, ${p.employeeIds.length} × ${f.duration(p.minutes)}`,
      };
    }
  }
  const line = describeRequest(item, t, f);
  // describeRequest falls back to the English dashboard summary.
  if (line.subtitle === item.summary && item.sourceKey !== "cash-advance")
    return { title: line.title, subtitle: f.date(item.submittedAt) };
  return line;
}

/** Short noun phrase for sentences: "Cuti tahunan 17–18 Des", "Lembur 4 Des". */
export function shortWhat(item: InboxItem, t: TFn, f: Fmt): string {
  switch (item.sourceKey) {
    case "time-off": {
      const r = leaveRequests.find((x) => x.id === item.recordId);
      if (r) return `${t(`policy.${r.policyId}`)} ${f.range(r.startDate, r.endDate)}`;
      break;
    }
    case "overtime": {
      const r = overtimeRequests.find((x) => x.id === item.recordId);
      if (r) return `${t("request.overtime")} ${f.dayMonth(r.date)}`;
      break;
    }
    case "attendance": {
      const r = correctionRequests.find((x) => x.id === item.recordId);
      if (r) return `${t("request.correction")} ${f.dayMonth(r.date)}`;
      break;
    }
    case "change-shift": {
      const r = shiftChangeRequests.find((x) => x.id === item.recordId);
      if (r) return `${t("request.shift")} ${f.dayMonth(r.date)}`;
      break;
    }
    case "reimbursement": {
      const r = reimbursements.find((x) => x.id === item.recordId);
      if (r) return `${t("request.reimburse")} ${lowerFirst(t(`policy.${r.policyId}`))}`;
      break;
    }
    case "cash-advance": {
      const c = cashAdvances.find((x) => x.id === item.recordId);
      if (c) return `${t("request.cashAdvance")} ${f.moneyShort(c.amount)}`;
      break;
    }
    case "emp-data": {
      const d = dataChanges.find((x) => x.id === item.recordId);
      if (d) return `${t("request.dataChange")} ${lowerFirst(tr(t, `data.${d.kind}`, d.kind))}`;
      break;
    }
  }
  return t(CATEGORY_META[item.category].labelKey);
}

/** Same phrase, lower-cased for the middle of a sentence ("… mengajukan cuti tahunan"). */
export function shortWhatInline(item: InboxItem, t: TFn, f: Fmt): string {
  return lowerFirst(shortWhat(item, t, f));
}

/**
 * "Baru saja", "12 mnt", "3 jam", "kemarin", "4 Des". Measured against the
 * wall clock, as decisions are stamped with it (the app clock only differs
 * before 10:30, when it holds the attendance morning).
 */
export function ago(iso: string, t: TFn, f: Fmt): string {
  const now = new Date(Math.max(Date.now(), new Date(iso).getTime()));
  const d = new Date(iso);
  const min = Math.max(0, Math.round((now.getTime() - d.getTime()) / 60_000));
  if (min < 1) return t("inbox.justNow");
  if (min < 60) return t("inbox.minAgo", { n: min });
  const sameDay = d.toDateString() === now.toDateString();
  if (sameDay || min < 6 * 60) return t("inbox.hourAgo", { n: Math.round(min / 60) });
  const y = new Date(now);
  y.setDate(y.getDate() - 1);
  if (d.toDateString() === y.toDateString()) return t("common.yesterday").toLowerCase();
  return f.dayMonth(d);
}

/** Day bucket on the app clock. */
export function dayBucket(iso: string): "today" | "yesterday" | "earlier" {
  const now = appNow();
  const d = new Date(iso);
  if (d.toDateString() === now.toDateString()) return "today";
  const y = new Date(now);
  y.setDate(y.getDate() - 1);
  return d.toDateString() === y.toDateString() ? "yesterday" : "earlier";
}

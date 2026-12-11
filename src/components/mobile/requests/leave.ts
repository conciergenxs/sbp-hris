/** Leave helpers shared by the Cuti screens. */
import type { Fmt } from "@/lib/app/format";
import type { PolicyUse } from "@/lib/api/app-requests";
import type { AnnualBalance } from "@/lib/api/time";
import type { IllustratedKey } from "@/components/mobile/illustrated-icons";

/** Days of annual leave that carry into next year (valid until 31 March). */
export const CARRY_MAX = 5;

/**
 * The annual-leave numbers every screen shows, from one place:
 * - available: what can still be requested (pending days are already spoken for);
 * - carry: what moves to next year if unused;
 * - expiring: what is lost on 31 December.
 */
export function annualFigures(a: AnnualBalance) {
  const available = a.remaining - a.pending;
  const carry = Math.max(0, Math.min(CARRY_MAX, available));
  return {
    available,
    carry,
    expiring: Math.max(0, available - carry),
    total: Math.max(a.entitlement + a.adjustments, a.taken + a.remaining),
  };
}

/** Full-colour icon per leave policy; the calm calendar for any other. */
const LEAVE_ART: Record<string, IllustratedKey> = {
  "lp-annual": "leave",
  "lp-sick": "sick",
  "lp-maternity": "maternity",
  "lp-miscarriage": "miscarriage",
  "lp-menstrual": "menstrual",
  "lp-marriage": "marriage",
  "lp-child-marriage": "marriage",
  "lp-circumcision": "ceremony",
  "lp-paternity": "paternity",
  "lp-bereavement": "bereavement",
  "lp-hajj": "hajj",
  "lp-unpaid": "unpaid",
};

export function leaveArt(policyId: string): IllustratedKey {
  return LEAVE_ART[policyId] ?? "schedule";
}

/** The figure a policy tile shows: days left this month, per event, or used this year. */
export function policyFigure(
  u: PolicyUse,
  t: (k: string, v?: Record<string, string | number>) => string,
  f: Fmt,
): { value: string; unit: string; caption: string } {
  const p = u.policy;
  if (p.period === "month" && p.entitlement !== null) {
    const left = Math.max(0, p.entitlement - u.used - u.pending);
    return { value: f.num(left), unit: t("leave.unitDays"), caption: t("leave.leftThisMonth") };
  }
  if (p.period === "event" || p.period === "employment")
    return {
      value: f.num(p.entitlement ?? 0),
      unit: t("leave.unitDays"),
      caption: p.period === "employment" ? t("leave.oncePerJob") : t("leave.perEvent"),
    };
  return {
    value: f.num(u.used, 1),
    unit: t("leave.unitDays"),
    caption: t("leave.usedThisYear"),
  };
}

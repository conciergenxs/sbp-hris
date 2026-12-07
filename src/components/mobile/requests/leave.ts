/** Leave helpers shared by the Cuti screens. */
import type { Fmt } from "@/lib/app/format";
import type { PolicyUse } from "@/lib/api/app-requests";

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

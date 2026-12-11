/**
 * Prorate setting per employee (Talenta: Payroll info › Prorate). It decides
 * how a partial month is paid: on working days or calendar days, or a fixed
 * custom divisor. Seeded so most office staff use working days, factory and
 * warehouse shift workers calendar days, and a few have a custom divisor.
 */
import type { Employee } from "@/mocks/data/employees";
import { createRng } from "@/mocks/rng";
import { day } from "@/mocks/dates";

function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export const PRORATE_TYPES = [
  "Based on working day",
  "Based on calendar day",
  "Custom on working day",
  "Custom on calendar day",
] as const;
export type ProrateType = (typeof PRORATE_TYPES)[number];

export interface ProrateSetting {
  type: ProrateType;
  /** Divisor for the custom types (days in a month). */
  days: number | null;
  updatedAt: string | null;
}

export const isCustomProrate = (t: ProrateType) => t.startsWith("Custom");

const SHIFT_DEPARTMENTS = new Set(["dep-prod", "dep-qc", "dep-wh", "dep-log", "dep-mnt"]);

function seed(e: Employee): ProrateSetting {
  const rng = createRng(hash(`prorate:${e.id}`));
  const r = rng.next();
  // Custom divisors were set on purpose, so they carry a change date; a few
  // others were switched since joining too.
  const changed = (custom: boolean) =>
    custom || rng.next() < 0.14 ? day(-rng.int(18, 320)) : null;
  if (SHIFT_DEPARTMENTS.has(e.departmentId)) {
    if (r < 0.08) return { type: "Custom on calendar day", days: 30, updatedAt: changed(true) };
    return {
      type: r < 0.62 ? "Based on calendar day" : "Based on working day",
      days: null,
      updatedAt: changed(false),
    };
  }
  if (r < 0.06) return { type: "Custom on working day", days: 21, updatedAt: changed(true) };
  return { type: "Based on working day", days: null, updatedAt: changed(false) };
}

const settings = new Map<string, ProrateSetting>();

export function prorateOf(e: Employee): ProrateSetting {
  let s = settings.get(e.id);
  if (!s) {
    s = seed(e);
    settings.set(e.id, s);
  }
  return s;
}

export function setProrate(id: string, s: ProrateSetting) {
  settings.set(id, s);
}

export function prorateLabel(s: ProrateSetting) {
  return isCustomProrate(s.type) && s.days ? `${s.type}, ${s.days} days` : s.type;
}

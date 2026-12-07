/** Text helpers for the money and profile area. */
import type { TFn } from "@/lib/app/i18n";
import accountDict from "@/lib/app/dict/account";
import payDict from "@/lib/app/dict/account-pay";
import companyDict from "@/lib/app/dict/account-company";

/** Masks all but the last 4 digits: "•••• 4821". */
export function maskTail(s: string, keep = 4): string {
  const digits = s.replace(/\s/g, "");
  if (digits.length <= keep) return digits;
  return `•••• ${digits.slice(-keep)}`;
}

const MY_KEYS = new Set([
  ...Object.keys(accountDict.id),
  ...Object.keys(payDict.id),
  ...Object.keys(companyDict.id),
]);

/** `t(key)` when this area's dictionary has the key, else the fallback (stored data). */
export function tOr(t: TFn, key: string, fallback: string, vars?: Record<string, string | number>) {
  return MY_KEYS.has(key) ? t(key, vars) : fallback;
}

/** Translates a stored English value ("Married", "Spouse"), or shows it as is. */
export function valueT(t: TFn, group: string, value: string): string {
  return tOr(t, `val.${group}.${value}`, value);
}

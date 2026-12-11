/**
 * Roster leave (Talenta: Time › Time off › Roster leave). Days worked turn
 * into leave: every `daysPerLeave` days present earn one day of roster leave.
 * HR picks the employees and clicks Convert balance; the days left over carry
 * into the next period. Converted days expire after `expiryMonths`.
 *
 * SBP enrols the warehouse and logistics crews, who work a 6-day roster.
 */
import { addDays as addDaysD, day, parseYmd, ymd } from "@/mocks/dates";
import { employees, people } from "@/mocks/data/employees";
import { historyStart, rngFor } from "@/mocks/time/util";

export const rosterPolicy = {
  id: "lp-roster",
  code: "RL",
  name: "Roster leave",
  daysPerLeave: 24,
  /** Annual leave days count as days worked. */
  countsAnnualLeave: true,
  expiryMonths: 3,
};

export interface RosterMember {
  employeeId: string;
  addedOn: string;
  /** Days are counted from here (the day after the last conversion). */
  periodStart: string;
  /** Days worked left over from the last conversion. */
  carriedDays: number;
  lastConvertedOn: string | null;
}

export interface RosterGrant {
  employeeId: string;
  days: number;
  convertedOn: string;
  expiresOn: string;
  used: number;
}

export interface RosterConversion {
  id: string;
  number: string;
  date: string;
  byId: string;
  items: { employeeId: string; workedDays: number; days: number }[];
}

export const addDays = (date: string, n: number) => ymd(addDaysD(parseYmd(date), n));

export function addMonths(date: string, months: number): string {
  const d = parseYmd(date);
  d.setMonth(d.getMonth() + months);
  return ymd(d);
}

export const rosterMembers: RosterMember[] = [];
export const rosterGrants: RosterGrant[] = [];
export const rosterConversions: RosterConversion[] = [];

// Seed: the crews were enrolled when tracking started. Most were converted on
// the 1st of last month, a few on the 1st of this month, and new joiners have
// never been converted.
(() => {
  const start = historyStart();
  const thisMonth = `${day(0).slice(0, 7)}-01`;
  const lastMonth = addMonths(thisMonth, -1);
  const crew = employees.filter(
    (e) => e.active && (e.departmentId === "dep-wh" || e.departmentId === "dep-log"),
  );
  const byDate = new Map<string, RosterConversion["items"]>();
  for (const e of crew) {
    const r = rngFor("roster", e.id);
    const added = e.joinDate > start ? e.joinDate : start;
    const roll = r.next();
    const converted =
      added >= lastMonth ? null : roll < 0.2 ? thisMonth : roll < 0.9 ? lastMonth : null;
    const carried = converted ? r.int(0, 9) : 0;
    rosterMembers.push({
      employeeId: e.id,
      addedOn: added,
      periodStart: converted ?? added,
      carriedDays: carried,
      lastConvertedOn: converted ? addDays(converted, -1) : null,
    });
    // Some of last month's group were also converted the month before; part
    // of that grant is still unused and about to expire.
    if (converted === lastMonth && added < addMonths(lastMonth, -1) && r.next() < 0.45) {
      const on = addDays(addMonths(lastMonth, -1), -1);
      const days = r.int(2, 3);
      rosterGrants.push({
        employeeId: e.id,
        days,
        convertedOn: on,
        expiresOn: addMonths(on, rosterPolicy.expiryMonths),
        used: r.int(0, days - 1),
      });
      const items = byDate.get(on) ?? [];
      items.push({ employeeId: e.id, workedDays: days * rosterPolicy.daysPerLeave, days });
      byDate.set(on, items);
    }
    if (converted) {
      const days = r.int(2, 3);
      const on = addDays(converted, -1);
      rosterGrants.push({
        employeeId: e.id,
        days,
        convertedOn: on,
        expiresOn: addMonths(on, rosterPolicy.expiryMonths),
        used: r.next() < 0.4 ? r.int(1, days) : 0,
      });
      const items = byDate.get(on) ?? [];
      items.push({
        employeeId: e.id,
        workedDays: days * rosterPolicy.daysPerLeave + carried,
        days,
      });
      byDate.set(on, items);
    }
  }
  let n = 1;
  for (const [date, items] of [...byDate].sort(([a], [b]) => a.localeCompare(b))) {
    rosterConversions.push({
      id: `rlc-${n}`,
      number: `RL-${date.slice(0, 7).replace("-", "")}-${String(n).padStart(3, "0")}`,
      date,
      byId: people.hcManager().id,
      items,
    });
    n++;
  }
})();

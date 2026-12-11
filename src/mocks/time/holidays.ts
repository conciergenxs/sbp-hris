/**
 * Public holidays and company events.
 *
 * National holiday dates follow the 2026 joint ministerial decree (SKB 3
 * Menteri) as best known; lunar-calendar dates (Isra Mi'raj, Idul Fitri,
 * Idul Adha, Islamic New Year, Maulid, Vesak) are approximate and should be
 * checked against the final SKB each year. Company events are relative to
 * today so they never go stale.
 */
import { addDays, day, monthKey, monthEnd, today, ymd } from "@/mocks/dates";
import { branches } from "@/mocks/data/company";

export type EventKind = "national" | "collective" | "company-holiday" | "event";

export interface CalendarEvent {
  id: string;
  date: string;
  /** Inclusive; same as date for one-day events. */
  endDate: string;
  name: string;
  kind: EventKind;
  /** Sites the event applies to; null means every site. */
  branchIds: string[] | null;
  note?: string;
  /** Collective leave that deducts annual leave. */
  deductsLeave?: boolean;
  /** Start and end time of a company event ("09:00–11:00"); holidays are all day. */
  time?: string;
  createdBy?: string;
}

const H = (
  date: string,
  name: string,
  kind: EventKind = "national",
  note?: string,
): CalendarEvent => ({
  id: `hol-${date}-${kind}`,
  date,
  endDate: date,
  name,
  kind,
  branchIds: null,
  note,
  deductsLeave: kind === "collective" ? true : undefined,
});

// Approximate list; lunar dates may shift by a day once the SKB is final.
const NATIONAL: CalendarEvent[] = [
  H("2026-01-01", "New Year's Day"),
  H("2026-01-16", "Isra Mi'raj"),
  H("2026-02-16", "Chinese New Year collective leave", "collective"),
  H("2026-02-17", "Chinese New Year"),
  H("2026-03-19", "Nyepi (Day of Silence)"),
  H("2026-03-18", "Idul Fitri collective leave", "collective"),
  H("2026-03-20", "Idul Fitri"),
  H("2026-03-21", "Idul Fitri (day 2)"),
  H("2026-03-23", "Idul Fitri collective leave", "collective"),
  H("2026-03-24", "Idul Fitri collective leave", "collective"),
  H("2026-04-03", "Good Friday"),
  H("2026-04-05", "Easter Sunday"),
  H("2026-05-01", "Labour Day"),
  H("2026-05-14", "Ascension of Jesus Christ"),
  H("2026-05-15", "Ascension Day collective leave", "collective"),
  H("2026-05-27", "Idul Adha"),
  H("2026-05-31", "Vesak Day"),
  H("2026-06-01", "Pancasila Day"),
  H("2026-06-16", "Islamic New Year"),
  H("2026-08-17", "Independence Day"),
  H("2026-08-25", "Prophet Muhammad's Birthday"),
  H("2026-12-24", "Christmas collective leave", "collective"),
  H("2026-12-25", "Christmas Day"),
  H("2027-01-01", "New Year's Day"),
  H("2027-01-05", "Isra Mi'raj"),
  H("2027-02-06", "Chinese New Year"),
  H("2027-03-09", "Idul Fitri collective leave", "collective"),
  H("2027-03-10", "Idul Fitri"),
  H("2027-03-11", "Idul Fitri (day 2)"),
  H("2027-03-26", "Good Friday"),
  H("2027-04-08", "Nyepi (Day of Silence)"),
  H("2027-05-01", "Labour Day"),
  H("2027-05-06", "Ascension of Jesus Christ"),
  H("2027-05-17", "Idul Adha"),
  H("2027-05-20", "Vesak Day"),
  H("2027-06-01", "Pancasila Day"),
  H("2027-06-06", "Islamic New Year"),
  H("2027-08-17", "Independence Day"),
  H("2027-08-15", "Prophet Muhammad's Birthday"),
  H("2027-12-25", "Christmas Day"),
];

const WAREHOUSES = branches
  .filter((b) => b.kind === "warehouse" || b.kind === "factory")
  .map((b) => b.id);

/** Next Saturday on or after `offset` days from today. */
function saturdayFrom(offset: number): string {
  let d = addDays(today(), offset);
  while (d.getDay() !== 6) d = addDays(d, 1);
  return ymd(d);
}

function companyEvents(): CalendarEvent[] {
  const out: CalendarEvent[] = [];
  // Stock opname on the last day of each month at warehouses and factories.
  for (let m = -3; m <= 3; m++) {
    const end = monthEnd(monthKey(m));
    out.push({
      id: `evt-so-${monthKey(m)}`,
      date: end,
      endDate: end,
      name: "Monthly stock opname",
      kind: "event",
      branchIds: WAREHOUSES,
      note: "Inventory count. Picking and dispatch pause from 13:00.",
    });
  }
  out.push(
    {
      id: "evt-anniv",
      date: day(9),
      endDate: day(9),
      name: "SBP Group anniversary",
      kind: "event",
      branchIds: null,
      note: "Town hall at Head Office Asemka at 15:00, streamed to every site.",
    },
    {
      id: "evt-family",
      date: saturdayFrom(13),
      endDate: saturdayFrom(13),
      name: "Family gathering",
      kind: "company-holiday",
      branchIds: ["br-asemka"],
      note: "Company holiday for Head Office. No leave deducted.",
    },
    {
      id: "evt-mcu",
      date: day(4),
      endDate: day(5),
      name: "Annual medical check-up",
      kind: "event",
      branchIds: ["br-cikupa"],
      note: "Clinic partner on site, by department schedule.",
    },
    {
      id: "evt-fire",
      date: day(-12),
      endDate: day(-12),
      name: "Fire evacuation drill",
      kind: "event",
      branchIds: ["br-cikarang"],
    },
    {
      id: "evt-yearend-so",
      date: day(22),
      endDate: day(23),
      name: "Year-end stock opname",
      kind: "event",
      branchIds: WAREHOUSES,
      note: "Full count before closing. Overtime plans approved for warehouse teams.",
    },
    {
      id: "evt-k3",
      date: day(-26),
      endDate: day(-26),
      name: "K3 safety training",
      kind: "event",
      branchIds: ["br-cikupa", "br-kalideres"],
    },
  );
  return out;
}

export const calendarEvents: CalendarEvent[] = [...NATIONAL, ...companyEvents()].sort((a, b) =>
  a.date.localeCompare(b.date),
);

/** Holiday that makes `date` a day off at `branchId`, if any. */
export function holidayOn(date: string, branchId: string): CalendarEvent | undefined {
  for (const e of calendarEvents) {
    if (e.kind === "event") continue;
    if (date < e.date || date > e.endDate) continue;
    if (e.branchIds && !e.branchIds.includes(branchId)) continue;
    return e;
  }
  return undefined;
}

export function eventsBetween(from: string, to: string): CalendarEvent[] {
  return calendarEvents.filter((e) => e.endDate >= from && e.date <= to);
}

export function nextHolidays(n: number, from = day(0)): CalendarEvent[] {
  return calendarEvents.filter((e) => e.kind !== "event" && e.date >= from).slice(0, n);
}

export function isHolidayKind(kind: EventKind) {
  return kind !== "event";
}

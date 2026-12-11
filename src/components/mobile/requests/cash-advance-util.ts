import type { IllustratedKey } from "@/components/mobile/illustrated-icons";

/** Travel categories get the suitcase, the rest the cash tile. */
export function caArt(category: string): IllustratedKey {
  return category === "Business trip" || category === "Customer visit" ? "trip" : "cashAdvance";
}

/** Days from today to a `YYYY-MM-DD` date (negative when past). */
export function daysFromToday(date: string, today: string): number {
  const ms = (d: string) => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10));
  return Math.round((ms(date) - ms(today)) / 86_400_000);
}

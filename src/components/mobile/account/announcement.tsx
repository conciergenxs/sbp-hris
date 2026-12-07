/** Announcement imagery and category tones (K2). */
import type { Announcement } from "@/lib/api/app";
import type { TileTone } from "@/components/mobile/icon-tile";

export const ANN_TONE: Record<Announcement["category"], TileTone> = {
  general: "plum",
  hr: "blue",
  safety: "orange",
  holiday: "green",
  payroll: "magenta",
};

const ART: Record<string, string> = {
  "ann-holiday-dec": "/attendance/places/lobby-2.jpg",
  "ann-payday-dec": "/attendance/places/office-1.jpg",
  "ann-ppe-plating": "/attendance/places/production-1.jpg",
  "ann-qr-clock": "/attendance/places/gate-1.jpg",
  "ann-mcu": "/attendance/places/canteen-1.jpg",
  "ann-family-day": "/attendance/places/canteen-3.jpg",
};

const BY_CATEGORY: Record<Announcement["category"], string> = {
  general: "/attendance/places/lobby-1.jpg",
  hr: "/attendance/places/office-2.jpg",
  safety: "/attendance/places/production-2.jpg",
  holiday: "/attendance/places/lobby-3.jpg",
  payroll: "/attendance/places/office-3.jpg",
};

/** The hero picture for an announcement. */
export function annImage(a: Pick<Announcement, "id" | "category">): string {
  return ART[a.id] ?? BY_CATEGORY[a.category];
}

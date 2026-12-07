/**
 * Photos behind the QR + selfie clock-in: employee selfies and station
 * reference photos, served from /public/attendance (see CREDITS.md there).
 * Picks are deterministic per employee, date and station so the same
 * clock-in always shows the same picture.
 */
import type { SceneKind } from "@/mocks/time/scenes";

const FACES = {
  Female: Array.from(
    { length: 9 },
    (_, i) => `/attendance/faces/f-${String(i + 1).padStart(2, "0")}.jpg`,
  ),
  Male: Array.from(
    { length: 13 },
    (_, i) => `/attendance/faces/m-${String(i + 1).padStart(2, "0")}.jpg`,
  ),
};
const AWAY = {
  Female: Array.from(
    { length: 4 },
    (_, i) => `/attendance/away/f-${String(i + 1).padStart(2, "0")}.jpg`,
  ),
  Male: Array.from(
    { length: 3 },
    (_, i) => `/attendance/away/m-${String(i + 1).padStart(2, "0")}.jpg`,
  ),
};
const PLACE_KIND: Record<SceneKind, string> = {
  gate: "gate",
  production: "production",
  workshop: "production",
  warehouse: "warehouse",
  lobby: "lobby",
  canteen: "canteen",
  office: "office",
  home: "lobby",
  street: "gate",
};

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

type Gender = "Male" | "Female";

/** The employee's usual face. */
export function facePhoto(employeeId: string, gender: Gender): string {
  const list = FACES[gender];
  return list[hash(employeeId) % list.length]!;
}

/**
 * The selfie for one punch. A failed face check shows someone else; a
 * failed background check shows a selfie taken away from the site.
 */
export function selfiePhoto(
  employeeId: string,
  gender: Gender,
  flag: "face" | "background" | "both" | null,
  seed: string,
): string {
  if (flag === "background" || flag === "both") {
    const list = AWAY[gender];
    return list[hash(seed) % list.length]!;
  }
  if (flag === "face") {
    const list = FACES[gender];
    const own = hash(employeeId) % list.length;
    return list[(own + 1 + (hash(seed) % (list.length - 1))) % list.length]!;
  }
  return facePhoto(employeeId, gender);
}

/** A reference photo of a station's spot; `view` picks one of three angles. */
export function placePhoto(kind: SceneKind, view: number): string {
  const k = PLACE_KIND[kind] ?? "gate";
  return `/attendance/places/${k}-${(Math.abs(view) % 3) + 1}.jpg`;
}

export async function fetchPhoto(url: string): Promise<Blob> {
  const res = await fetch(url);
  return res.blob();
}

/**
 * Photos behind the QR + selfie clock-in: employee selfies and station
 * reference photos, served from /public/attendance (see CREDITS.md there).
 * Picks are deterministic per employee, date and station so the same
 * clock-in always shows the same picture.
 */
import type { SceneKind } from "@/mocks/time/scenes";
import { employeeById, employees, type Employee } from "@/mocks/data/employees";

const FACE_COUNT = { Female: 24, Male: 27 };
const FACES = {
  Female: Array.from(
    { length: FACE_COUNT.Female },
    (_, i) => `/attendance/faces/f-${String(i + 1).padStart(2, "0")}.jpg`,
  ),
  Male: Array.from(
    { length: FACE_COUNT.Male },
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

/**
 * The app's featured accounts get a face of their own, used by nobody else,
 * so the presenter never sees Dewi's face on a teammate.
 */
const RESERVED: Record<string, { gender: Gender; index: number }> = {
  "emp-161": { gender: "Female", index: 18 }, // Dewi Nugroho, f-19
  "emp-007": { gender: "Female", index: 16 }, // Wulan Santoso, f-17
  "emp-076": { gender: "Male", index: 14 }, // Doni Pratama, m-15
  "emp-118": { gender: "Male", index: 22 }, // Hendra Saputra, m-23
};
const RESERVED_INDEX: Record<Gender, Set<number>> = { Female: new Set(), Male: new Set() };
for (const r of Object.values(RESERVED)) RESERVED_INDEX[r.gender].add(r.index);

/** employeeId → index into FACES[gender], built once on first use. */
let assigned: Map<string, number> | null = null;

/**
 * Deals faces so that nobody shares one with their manager, their manager's
 * manager, their teammates (same manager) or their own direct reports, as
 * far as the pool allows. Walks the org top-down (managers before their
 * teams), each person starting from a hash of their id, so the result is
 * the same on every load.
 */
function buildAssignments(): Map<string, number> {
  const out = new Map<string, number>();
  const byManager = new Map<string | null, Employee[]>();
  for (const e of employees) {
    const list = byManager.get(e.managerId) ?? [];
    list.push(e);
    byManager.set(e.managerId, list);
  }
  for (const list of byManager.values()) list.sort((x, y) => x.id.localeCompare(y.id));
  const known = new Set(employees.map((e) => e.id));
  const roots = employees.filter((e) => !e.managerId || !known.has(e.managerId));
  const order: Employee[] = [];
  const seen = new Set<string>();
  const queue = [...roots].sort((x, y) => x.id.localeCompare(y.id));
  while (queue.length) {
    const e = queue.shift()!;
    if (seen.has(e.id)) continue;
    seen.add(e.id);
    order.push(e);
    queue.push(...(byManager.get(e.id) ?? []));
  }
  for (const e of employees) if (!seen.has(e.id)) order.push(e);

  for (const e of order) {
    const g = e.gender;
    const reserved = RESERVED[e.id];
    if (reserved && reserved.gender === g) {
      out.set(e.id, reserved.index);
      continue;
    }
    const taken = new Set<number>(RESERVED_INDEX[g]);
    const near: (string | null | undefined)[] = [e.managerId];
    const boss = e.managerId ? employeeById(e.managerId) : null;
    near.push(boss?.managerId);
    for (const m of byManager.get(e.managerId) ?? []) near.push(m.id);
    for (const m of byManager.get(e.id) ?? []) near.push(m.id);
    for (const id of near) {
      if (!id || id === e.id) continue;
      const other = employeeById(id);
      const i = out.get(id);
      if (other && other.gender === g && i !== undefined) taken.add(i);
    }
    out.set(e.id, pickFree(hash(e.id), FACES[g].length, taken));
  }
  return out;
}

function pickFree(start: number, n: number, taken: Set<number>): number {
  for (let k = 0; k < n; k++) {
    const i = (start + k) % n;
    if (!taken.has(i)) return i;
  }
  return start % n;
}

function faceIndex(employeeId: string, gender: Gender): number {
  assigned ??= buildAssignments();
  const hit = assigned.get(employeeId);
  if (hit !== undefined && hit < FACES[gender].length) return hit;
  // Someone added after the first deal (a new hire): avoid the reserved faces.
  const i = pickFree(hash(employeeId), FACES[gender].length, RESERVED_INDEX[gender]);
  assigned.set(employeeId, i);
  return i;
}

/** The employee's registered face (also the reference for clock-in selfies). */
export function facePhoto(employeeId: string, gender: Gender): string {
  return FACES[gender][faceIndex(employeeId, gender)]!;
}

// ── Profile photo changes (approved by HR) ───────────────────────────────

/** Photo picked in the app for a pending change, by data-change request id. */
export const photoUploads = new Map<string, string>();

/** employeeId → approved profile photo, for the rest of the session. */
const profileOverrides = new Map<string, string>();

/** Applies an approved profile photo change (called when HR approves it). */
export function applyProfilePhoto(employeeId: string, requestId: string) {
  const url = photoUploads.get(requestId);
  if (url) profileOverrides.set(employeeId, url);
}

/** The profile photo people see: the approved new one, or the registered face. */
export function profilePhoto(employeeId: string, gender: Gender): string {
  return profileOverrides.get(employeeId) ?? facePhoto(employeeId, gender);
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
    const own = faceIndex(employeeId, gender);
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

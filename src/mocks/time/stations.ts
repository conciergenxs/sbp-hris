/**
 * QR clock-in stations. Each site has a few printed QR codes posted at fixed
 * spots (the main gate, a production hall entrance, the warehouse dock). An
 * employee scans one, then takes a live selfie there; AI compares the face
 * with their registered photo and the background with the station's
 * reference photos. Sites carry the pass thresholds for both checks.
 */
import { at } from "@/mocks/dates";
import { branches, branchById } from "@/mocks/data/company";
import { people } from "@/mocks/data/employees";
import { addMockFileDescriber, registerMockFile } from "@/mocks/files";
import { type SceneKind, type SceneSpec } from "@/mocks/time/scenes";
import { fetchPhoto, placePhoto } from "@/mocks/time/photos";
import { buildPosterPdf } from "@/mocks/time/poster";
import { hash, rngFor } from "@/mocks/time/util";

export interface StationPhoto {
  id: string;
  path: string;
  fileName: string;
  addedAt: string;
  addedById: string | null;
}

export interface Station {
  id: string;
  branchId: string;
  /** Short code printed under the QR, e.g. CKP-02. */
  code: string;
  name: string;
  active: boolean;
  createdAt: string;
  /** Bumped by "Regenerate QR"; older printed codes stop working. */
  qrVersion: number;
  qrToken: string;
  qrIssuedAt: string;
  photos: StationPhoto[];
  /** How the station's illustrated reference scene looks. */
  scene: SceneKind;
  hue: number;
  sign: string;
  /** Relative share of the site's clock-ins at this station. */
  weight: number;
}

export interface SiteChecks {
  /** Minimum face match (%) to accept a clock-in automatically. */
  face: number;
  /** Minimum background match (%) to accept a clock-in automatically. */
  background: number;
}

export const DEFAULT_CHECKS: SiteChecks = { face: 85, background: 70 };

const SITE_CODE: Record<string, string> = {
  "br-asemka": "ASM",
  "br-kapuk": "KPK",
  "br-cikupa": "CKP",
  "br-kalideres": "KLD",
  "br-cikarang": "CKR",
};

export function siteCode(branchId: string): string {
  return SITE_CODE[branchId] ?? branchId.replace(/^br-/, "").slice(0, 3).toUpperCase();
}

type Seed = [name: string, scene: SceneKind, hue: number, sign: string, weight: number];

const SEED: Record<string, Seed[]> = {
  "br-asemka": [
    ["Lobby", "lobby", 322, "Head Office Asemka", 7],
    ["Office floor 3", "office", 212, "Floor 3", 3],
  ],
  "br-kapuk": [
    ["Main gate", "gate", 24, "SBP Kapuk", 5],
    ["Warehouse dock", "warehouse", 206, "Dock 1-4", 4],
    ["Dispatch office", "office", 160, "Dispatch", 1],
  ],
  "br-cikupa": [
    ["Main gate", "gate", 14, "BKA Cikupa", 5],
    ["Production line A entrance", "production", 190, "Line A", 3],
    ["Assembly hall", "production", 140, "Assembly", 2],
    ["Canteen", "canteen", 96, "Kantin", 1],
  ],
  "br-kalideres": [
    ["Workshop entrance", "workshop", 30, "Workshop", 3],
    ["Main gate", "gate", 200, "BDN Kalideres", 2],
  ],
  "br-cikarang": [
    ["Plant gate", "gate", 350, "BTG Cikarang", 5],
    ["Sewing hall entrance", "production", 262, "Sewing hall", 3],
    ["Warehouse dock", "warehouse", 44, "Dock", 2],
  ],
};

function token(stationId: string, version: number): string {
  return (hash(`${stationId}|qr|${version}`) >>> 0).toString(16).toUpperCase().padStart(8, "0");
}

export function sceneOf(s: Station): SceneSpec {
  return { kind: s.scene, hue: s.hue, label: s.sign, seed: s.id };
}

export function qrPayload(s: Station): string {
  return `https://people.sbpgroup.id/clock/${s.code}?k=${s.qrToken}`;
}

export function posterPath(s: Station): string {
  return `/docs/qr-poster/${s.id}`;
}

function registerPoster(s: Station) {
  registerMockFile(posterPath(s), () => ({
    kind: "custom",
    build: () => {
      const live = stations.find((x) => x.id === s.id) ?? s;
      return buildPosterPdf({
        stationName: live.name,
        siteName: branchById(live.branchId)?.name ?? "",
        code: live.code,
        payload: qrPayload(live),
        version: live.qrVersion,
        issuedAt: live.qrIssuedAt,
      });
    },
  }));
}

function seedStations(): Station[] {
  const out: Station[] = [];
  const admin = people.hcManager().id;
  for (const b of branches) {
    const list = SEED[b.id] ?? [];
    list.forEach(([name, scene, hue, sign, weight], i) => {
      const id = `st-${siteCode(b.id).toLowerCase()}-${i + 1}`;
      const r = rngFor("station", id);
      const version = r.chance(0.3) ? 2 : 1;
      const created = -r.int(160, 220);
      const s: Station = {
        id,
        branchId: b.id,
        code: `${siteCode(b.id)}-${String(i + 1).padStart(2, "0")}`,
        name,
        active: true,
        createdAt: at(created, 10, 0),
        qrVersion: version,
        qrToken: token(id, version),
        qrIssuedAt: version === 1 ? at(created, 10, 5) : at(-r.int(20, 90), 9, 30),
        photos: [0, 2].map((view, k) => ({
          id: `${id}-ref-${k + 1}`,
          path: `/files/stations/${id}/ref-${view}`,
          fileName: `${id}-reference-${k + 1}.jpg`,
          addedAt: at(created, 10, 20 + k),
          addedById: admin,
        })),
        scene,
        hue,
        sign,
        weight,
      };
      out.push(s);
    });
  }
  return out;
}

export const stations: Station[] = seedStations();
for (const s of stations) registerPoster(s);

export const siteChecks: Record<string, SiteChecks> = {
  "br-cikupa": { face: 85, background: 65 },
};

export function checksFor(branchId: string): SiteChecks {
  return siteChecks[branchId] ?? DEFAULT_CHECKS;
}

export function stationById(id: string | null | undefined): Station | undefined {
  return id ? stations.find((s) => s.id === id) : undefined;
}

/** Stations seeded at start-up, by site. Punch generation only uses these, so
 *  history stays the same when HR adds or deactivates stations. */
const seededBySite = new Map<string, Station[]>();
for (const s of stations) {
  const list = seededBySite.get(s.branchId) ?? [];
  list.push(s);
  seededBySite.set(s.branchId, list);
}
export function seededStations(branchId: string): Station[] {
  return seededBySite.get(branchId) ?? [];
}

// ── Mutations (Settings > Locations) ─────────────────────────────────────

let seq = 0;

export function addStation(branchId: string, name: string, by: string): Station {
  const n = stations.filter((s) => s.branchId === branchId).length + 1;
  const id = `st-${siteCode(branchId).toLowerCase()}-${n}-${(++seq).toString(36)}`;
  const kinds: SceneKind[] = ["gate", "production", "warehouse", "lobby", "office", "canteen"];
  const lower = name.toLowerCase();
  const scene: SceneKind =
    kinds.find((k) => lower.includes(k)) ??
    (lower.includes("dock") ? "warehouse" : lower.includes("line") ? "production" : "office");
  const now = new Date().toISOString();
  const s: Station = {
    id,
    branchId,
    code: `${siteCode(branchId)}-${String(n).padStart(2, "0")}`,
    name,
    active: true,
    createdAt: now,
    qrVersion: 1,
    qrToken: token(id, 1),
    qrIssuedAt: now,
    photos: [],
    scene,
    hue: hash(id) % 360,
    sign: name,
    weight: 1,
  };
  void by;
  stations.push(s);
  registerPoster(s);
  return s;
}

export function regenerateQr(s: Station) {
  s.qrVersion += 1;
  s.qrToken = token(`${s.id}|${Date.now()}`, s.qrVersion);
  s.qrIssuedAt = new Date().toISOString();
}

export function addPhoto(s: Station, blob: Blob, fileName: string, by: string): StationPhoto {
  const id = `${s.id}-up-${(++seq).toString(36)}`;
  const path = `/files/stations/${s.id}/${id}`;
  registerMockFile(path, { kind: "custom", build: () => blob });
  const photo: StationPhoto = {
    id,
    path,
    fileName,
    addedAt: new Date().toISOString(),
    addedById: by,
  };
  s.photos.push(photo);
  return photo;
}

// Seeded reference photos are drawn on demand.
addMockFileDescriber((path) => {
  const m = /^\/files\/stations\/([^/]+)\/ref-(\d+)$/.exec(path);
  if (!m) return null;
  const s = stationById(m[1]);
  if (!s) return null;
  const url = placePhoto(s.scene, Number(m[2]));
  return { kind: "custom", build: () => fetchPhoto(url) };
});

/**
 * Live attendance by location (as in Talenta). Every site has a pin and a
 * radius: a clock-in inside the circle passes, one outside it still records,
 * with the employee's note, and goes to review. That is the only check that
 * needs a person. The selfie and face recognition are optional mobile
 * settings (Talenta's Mobile set up), both off by default.
 */
import { branchById, type Branch } from "@/mocks/data/company";

export interface LatLng {
  lat: number;
  lng: number;
}

/** Where the phone was when the punch was taken. */
export interface GeoFix extends LatLng {
  /** GPS accuracy reported by the phone, in metres. */
  accuracy: number;
  /** Distance to the site pin, in metres. */
  distance: number;
  /** Inside the site's radius. */
  inside: boolean;
  /** Reverse-geocoded street, for fixes outside the site. */
  address: string | null;
}

export interface SiteChecks {
  /** Minimum face match (%) to accept a clock-in automatically. */
  face: number;
  /** Attendance radius around the site pin, in metres. */
  radius: number;
}

const RADIUS: Record<Branch["kind"], number> = {
  office: 100,
  warehouse: 150,
  workshop: 120,
  factory: 200,
};

export const DEFAULT_FACE = 85;

/** Talenta's Mobile set up for live attendance. */
export interface MobileSetup {
  /** Ask for a selfie on every clock-in and clock-out. Off: the selfie is optional. */
  selfieRequired: boolean;
  /** Compare the selfie with the profile photo (needs a selfie). Shown only, never blocks. */
  faceRecognition: boolean;
}

export const mobileSetup: MobileSetup = { selfieRequired: false, faceRecognition: false };

/** Per-site overrides set in Settings › Locations. */
export const siteChecks: Record<string, SiteChecks> = {
  "br-cikupa": { face: 85, radius: 250 },
};

export function checksFor(branchId: string): SiteChecks {
  const b = branchById(branchId);
  return siteChecks[branchId] ?? { face: DEFAULT_FACE, radius: b ? RADIUS[b.kind] : 150 };
}

/** The site pin. Sites without coordinates fall back to central Jakarta. */
export function siteCenter(branchId: string): LatLng {
  const b = branchById(branchId);
  return { lat: b?.lat ?? -6.1754, lng: b?.lng ?? 106.8272 };
}

const R = 6_371_000;
const rad = (d: number) => (d * Math.PI) / 180;

export function distanceM(a: LatLng, b: LatLng): number {
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/** The point `meters` away from `p` towards `bearing` (degrees from north). */
export function offsetPoint(p: LatLng, meters: number, bearing: number): LatLng {
  const d = meters / R;
  const t = rad(bearing);
  const la = rad(p.lat);
  const lo = rad(p.lng);
  const la2 = Math.asin(Math.sin(la) * Math.cos(d) + Math.cos(la) * Math.sin(d) * Math.cos(t));
  const lo2 =
    lo +
    Math.atan2(
      Math.sin(t) * Math.sin(d) * Math.cos(la),
      Math.cos(d) - Math.sin(la) * Math.sin(la2),
    );
  return { lat: (la2 * 180) / Math.PI, lng: (lo2 * 180) / Math.PI };
}

/** Streets around the sites, for fixes taken outside them. */
const NEARBY: Record<string, string[]> = {
  "br-asemka": [
    "Jl. Pintu Besar Selatan, Tamansari",
    "Jl. Kali Besar Barat, Tambora",
    "Jl. Pancoran, Glodok",
    "Jl. Hayam Wuruk, Gambir",
  ],
  "br-kapuk": [
    "Jl. Asemka, Pinangsia",
    "Jl. Pintu Kecil, Tamansari",
    "Jl. Pejagalan Raya, Penjaringan",
    "Jl. Kopi, Roa Malaka",
  ],
  "br-cikupa": [
    "Jl. Raya Dadap, Kosambi",
    "Jl. Perancis, Kosambi",
    "Jl. Raya Prof. Dr. Sedyatmo, Kosambi",
    "Perumahan Taman Dadap, Kosambi",
  ],
  "br-kalideres": [
    "Jl. Pantai Indah Utara, Kapuk Muara",
    "Jl. Marina Indah Raya, Penjaringan",
    "Jl. Kapuk Kamal Raya, Kamal Muara",
    "Jl. Mandara Permai, Pantai Indah Kapuk",
  ],
  "br-cikarang": [
    "Jl. Raya Kampung Melayu, Teluknaga",
    "Jl. Raya Pakuhaji, Pakuhaji",
    "Jl. Raya Mauk, Sepatan",
    "Perumahan Laksana Residence, Pakuhaji",
  ],
};

export function nearbyStreet(branchId: string, n: number): string {
  const list = NEARBY[branchId] ?? ["Jl. Daan Mogot Raya, Jakarta Barat"];
  return list[Math.abs(n) % list.length]!;
}

/** A fix `meters` from the site pin towards `bearing`, judged against the site's radius. */
export function fixAt(
  branchId: string,
  meters: number,
  bearing: number,
  accuracy: number,
  streetSeed = 0,
): GeoFix {
  const c = siteCenter(branchId);
  const p = offsetPoint(c, meters, bearing);
  const distance = Math.round(distanceM(c, p));
  const inside = distance <= checksFor(branchId).radius;
  return {
    lat: Math.round(p.lat * 1e6) / 1e6,
    lng: Math.round(p.lng * 1e6) / 1e6,
    accuracy: Math.round(accuracy),
    distance,
    inside,
    address: inside ? null : nearbyStreet(branchId, streetSeed),
  };
}

/** "38 m" or "2.4 km". */
export function fmtDistance(m: number, decimal = "."): string {
  if (m < 1000) return `${Math.round(m)} m`;
  return `${(m / 1000).toFixed(m < 10_000 ? 1 : 0).replace(".", decimal)} km`;
}

/** Where a punch was, in words: the site's name inside it, else the street. */
export function placeOf(location: GeoFix | null | undefined, branchId: string): string | null {
  if (!location) return null;
  if (location.inside) return branchById(branchId)?.name ?? null;
  return location.address;
}

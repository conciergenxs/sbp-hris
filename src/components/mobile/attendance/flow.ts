/**
 * State of one clock-in or clock-out as it moves through the full-screen
 * steps: location → selfie (and note) → submit → result. Kept in memory for
 * the tab; a screen opened without the step before it goes back to location.
 */
import type { PunchResult, SiteArea } from "@/lib/api/app-attendance";
import type { GeoFix } from "@/mocks/time/geo";

export interface Selfie {
  blob: Blob;
  url: string;
  /** Too dark to see a face. */
  dark: boolean;
}

export interface ClockFlow {
  kind: "in" | "out";
  site: SiteArea;
  location: GeoFix;
  /** Real time (ms) the location was confirmed; the selfie must follow within 2 minutes. */
  scannedMs: number;
  selfie: Selfie | null;
  note: string;
  /** Clock out with overtime: the punch also files overtime from the shift end. */
  overtime: { reason: string; attachmentName: string | null } | null;
  result: PunchResult | null;
}

/** The selfie session after the location step (spec T3, error E6). */
export const SELFIE_SESSION_MS = 2 * 60_000;

let flow: ClockFlow | null = null;

export function getFlow(): ClockFlow | null {
  return flow;
}

export function startFlow(kind: "in" | "out", site: SiteArea, location: GeoFix) {
  if (flow?.selfie) URL.revokeObjectURL(flow.selfie.url);
  flow = {
    kind,
    site,
    location,
    scannedMs: Date.now(),
    selfie: null,
    note: "",
    overtime: null,
    result: null,
  };
}

export function updateFlow(patch: Partial<ClockFlow>) {
  if (!flow) return;
  if (patch.selfie !== undefined && flow.selfie && flow.selfie !== patch.selfie)
    URL.revokeObjectURL(flow.selfie.url);
  flow = { ...flow, ...patch };
}

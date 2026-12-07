/**
 * State of one clock-in or clock-out as it moves through the full-screen
 * steps: scan (station) → selfie → submit → result. Kept in memory for the
 * tab; a screen opened without the step before it sends you back to the scan.
 */
import type { PunchResult, StationLite } from "@/lib/api/app-attendance";

export interface Selfie {
  blob: Blob;
  url: string;
  /** Too dark to see a face. */
  dark: boolean;
}

export interface ClockFlow {
  kind: "in" | "out";
  station: StationLite | null;
  /** Real time (ms) of the scan; the selfie must follow within 2 minutes. */
  scannedMs: number;
  selfie: Selfie | null;
  note: string;
  result: PunchResult | null;
}

/** The selfie session after a scan (spec T3, error E6). */
export const SELFIE_SESSION_MS = 2 * 60_000;

let flow: ClockFlow | null = null;

export function getFlow(): ClockFlow | null {
  return flow;
}

export function startFlow(kind: "in" | "out", station: StationLite) {
  if (flow?.selfie) URL.revokeObjectURL(flow.selfie.url);
  flow = { kind, station, scannedMs: Date.now(), selfie: null, note: "", result: null };
}

export function updateFlow(patch: Partial<ClockFlow>) {
  if (!flow) return;
  if (patch.selfie !== undefined && flow.selfie && flow.selfie !== patch.selfie)
    URL.revokeObjectURL(flow.selfie.url);
  flow = { ...flow, ...patch };
}

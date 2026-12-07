/**
 * Settings API: QR clock-in stations per site. Each station has a printed QR
 * poster and reference photos the selfie background is checked against.
 */
import { fail, mockRequest, must } from "@/mocks/runtime";
import { branchById } from "@/mocks/data/company";
import { employeeById } from "@/mocks/data/employees";
import { recordAudit, currentActorId } from "@/mocks/settings/audit";
import {
  addPhoto,
  addStation as addStationToStore,
  posterPath,
  qrPayload,
  regenerateQr,
  stations,
  type Station,
  type StationPhoto,
} from "@/mocks/time/stations";
import { bumpVersion } from "@/mocks/time/util";

export type { Station, StationPhoto };

export interface StationAdminRow extends Station {
  siteName: string;
  posterPath: string;
  qrPayload: string;
  photoAuthors: Record<string, string>;
}

function row(s: Station): StationAdminRow {
  const photoAuthors: Record<string, string> = {};
  for (const p of s.photos)
    photoAuthors[p.id] = (p.addedById && employeeById(p.addedById)?.fullName) || "SBP People";
  return {
    ...s,
    siteName: branchById(s.branchId)?.name ?? "",
    posterPath: posterPath(s),
    qrPayload: qrPayload(s),
    photoAuthors,
  };
}

export function listStationsAdmin() {
  return mockRequest(() => stations.map(row));
}

function cleanName(name: string, branchId: string, exceptId?: string): string {
  const n = name.trim().replace(/\s+/g, " ");
  if (n.length < 3) fail("Enter a station name of at least 3 characters.");
  if (n.length > 40) fail("Keep the station name under 40 characters so it fits the poster.");
  if (
    stations.some(
      (s) =>
        s.branchId === branchId && s.id !== exceptId && s.name.toLowerCase() === n.toLowerCase(),
    )
  )
    fail("This site already has a station with that name.");
  return n;
}

export function createStation(branchId: string, name: string) {
  return mockRequest(() => {
    const b = must(branchById(branchId), "Location");
    const n = cleanName(name, b.id);
    const s = addStationToStore(b.id, n, currentActorId());
    recordAudit({
      module: "Settings",
      action: "QR station added",
      target: `${n}, ${b.name}`,
      summary: `Station ${s.code}`,
    });
    bumpVersion();
    return row(s);
  });
}

export function renameStation(id: string, name: string) {
  return mockRequest(() => {
    const s = must(
      stations.find((x) => x.id === id),
      "Station",
    );
    const n = cleanName(name, s.branchId, s.id);
    const before = s.name;
    s.name = n;
    recordAudit({
      module: "Settings",
      action: "QR station renamed",
      target: n,
      summary: `Station ${s.code}`,
      changes: [{ field: "Name", before, after: n }],
    });
    bumpVersion();
    return row(s);
  });
}

export function setStationActive(id: string, active: boolean) {
  return mockRequest(() => {
    const s = must(
      stations.find((x) => x.id === id),
      "Station",
    );
    if (!active) {
      const others = stations.filter((x) => x.branchId === s.branchId && x.active && x.id !== s.id);
      if (!others.length)
        fail(
          "Each site needs at least one active station. Add another before deactivating this one.",
        );
    }
    s.active = active;
    recordAudit({
      module: "Settings",
      action: active ? "QR station activated" : "QR station deactivated",
      target: `${s.name}, ${branchById(s.branchId)?.name ?? ""}`,
      summary: `Station ${s.code}`,
      severity: "Notice",
    });
    bumpVersion();
    return row(s);
  });
}

/** Issues a new QR code; posters printed before stop working. */
export function regenerateStationQr(id: string) {
  return mockRequest(() => {
    const s = must(
      stations.find((x) => x.id === id),
      "Station",
    );
    const before = s.qrVersion;
    regenerateQr(s);
    recordAudit({
      module: "Settings",
      action: "QR code regenerated",
      target: `${s.name}, ${branchById(s.branchId)?.name ?? ""}`,
      summary: `Version ${before} no longer works. Print the new poster.`,
      changes: [{ field: "QR version", before: String(before), after: String(s.qrVersion) }],
      severity: "Notice",
    });
    bumpVersion();
    return row(s);
  });
}

function checkImage(file: { name: string; type: string; size: number }) {
  if (!/^image\/(jpeg|png|webp|svg\+xml)$/.test(file.type))
    fail("Upload a JPG, PNG or WebP photo.");
  if (file.size > 8 * 1024 * 1024) fail("The photo is larger than 8 MB.");
}

export function addStationPhoto(id: string, file: File) {
  return mockRequest(() => {
    const s = must(
      stations.find((x) => x.id === id),
      "Station",
    );
    checkImage(file);
    if (s.photos.length >= 4)
      fail("A station holds up to 4 reference photos. Replace one instead.");
    addPhoto(s, file, file.name, currentActorId());
    recordAudit({
      module: "Settings",
      action: "Reference photo added",
      target: `${s.name}, ${branchById(s.branchId)?.name ?? ""}`,
      summary: file.name,
    });
    bumpVersion();
    return row(s);
  }, 300);
}

export function replaceStationPhoto(id: string, photoId: string, file: File) {
  return mockRequest(() => {
    const s = must(
      stations.find((x) => x.id === id),
      "Station",
    );
    checkImage(file);
    const idx = s.photos.findIndex((p) => p.id === photoId);
    if (idx < 0) fail("Reference photo not found.");
    const old = s.photos[idx]!;
    const added = addPhoto(s, file, file.name, currentActorId());
    s.photos.pop();
    s.photos[idx] = added;
    recordAudit({
      module: "Settings",
      action: "Reference photo replaced",
      target: `${s.name}, ${branchById(s.branchId)?.name ?? ""}`,
      summary: `${old.fileName} replaced by ${file.name}`,
    });
    bumpVersion();
    return row(s);
  }, 300);
}

export function removeStationPhoto(id: string, photoId: string) {
  return mockRequest(() => {
    const s = must(
      stations.find((x) => x.id === id),
      "Station",
    );
    const p = must(
      s.photos.find((x) => x.id === photoId),
      "Reference photo",
    );
    if (s.photos.length <= 1)
      fail("Keep at least one reference photo, or the background check can't run.");
    s.photos = s.photos.filter((x) => x.id !== photoId);
    recordAudit({
      module: "Settings",
      action: "Reference photo removed",
      target: `${s.name}, ${branchById(s.branchId)?.name ?? ""}`,
      summary: p.fileName,
    });
    bumpVersion();
    return row(s);
  });
}

import { useEffect, useState } from "react";
import { Check, ChevronLeft, ChevronRight, Loader2, X } from "lucide-react";
import { SiteMap } from "@/components/geo/site-map";
import { toast } from "sonner";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { DetailList } from "@/components/app/page";
import { EmployeeCell } from "@/components/app/person";
import { StatusBadge } from "@/components/app/status-badge";
import { StoredImage } from "@/components/time/station-image";
import { PunchTime, ShiftChip, timeOf } from "@/components/time/shared";
import { cn } from "@/lib/utils";
import { fmtDateDay, fmtDateTime, fmtDuration } from "@/lib/format";
import { useApi, useMutation } from "@/lib/use-api";
import { useSession } from "@/lib/session";
import { listSiteAreas, reviewClockIn, type AttendanceRecord, type Punch } from "@/lib/api/time";
import { branchById } from "@/mocks/data/company";
import { employeeById } from "@/mocks/data/employees";
import { fmtDistance } from "@/mocks/time/geo";
import { facePhoto } from "@/mocks/time/photos";

export interface ClockInEntry {
  record: AttendanceRecord;
  kind: "in" | "out";
}

export function punchOf(e: ClockInEntry): Punch | null {
  return e.kind === "in" ? (e.record.clockIn ?? e.record.rejectedIn) : e.record.clockOut;
}

/** One-word result of a GPS punch, for tables and badges. */
export function resultLabel(p: Punch | null | undefined): string {
  if (!p || p.check === null) return "Passed";
  if (p.check === "passed") return "Passed";
  if (p.review?.status === "pending") return "Needs review";
  if (p.review?.status === "rejected") return "Rejected";
  return "Accepted";
}

export function ResultBadge({ punch }: { punch: Punch | null | undefined }) {
  const label = resultLabel(punch);
  if (label === "Needs review")
    return (
      <StatusBadge tone="warning" dot>
        Needs review
      </StatusBadge>
    );
  if (label === "Rejected") return <StatusBadge tone="danger">Rejected</StatusBadge>;
  return <span className="text-sm text-muted-foreground">{label}</span>;
}

/** "Face 96%, 38 m from the pin" in quiet text. */
export function checkText(p: Punch | null | undefined): string {
  if (!p || p.faceMatch === null) return "Face terminal";
  const loc = p.location ? `, ${fmtDistance(p.location.distance)}` : "";
  return `Face ${Math.round(p.faceMatch)}%${loc}`;
}

/** Where the punch was: "Inside, 38 m" or "Outside, 2.4 km". */
export function locationText(p: Punch | null | undefined): string {
  if (!p?.location) return "-";
  return `${p.location.inside ? "Inside" : "Outside"}, ${fmtDistance(p.location.distance)}`;
}

/** "Face", "Location" or "Face and location". */
export function failedChecks(p: Punch): string {
  const face = p.flags.includes("face");
  const loc = p.flags.includes("location");
  return face && loc ? "Face and location" : face ? "Face" : loc ? "Location" : "-";
}

/**
 * The selfie next to the registered photo, the map of where it was taken
 * against the site's attendance circle, the employee's note and the shift. Flagged clock-ins can be accepted or rejected here; in a
 * queue the sheet moves on to the next one after each decision.
 */
export function ClockInSheet({
  entries,
  index,
  onIndexChange,
  open,
  onOpenChange,
}: {
  entries: ClockInEntry[];
  index: number;
  onIndexChange?: (i: number) => void;
  open: boolean;
  onOpenChange: (o: boolean) => void;
}) {
  const session = useSession();
  const { data: areas } = useApi(listSiteAreas, []);
  const review = useMutation(reviewClockIn);
  const [updated, setUpdated] = useState<Record<string, AttendanceRecord>>({});
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);

  const raw = entries[index];
  const entry = raw ? { ...raw, record: updated[raw.record.id] ?? raw.record } : undefined;
  const p = entry ? punchOf(entry) : null;
  const e = entry ? employeeById(entry.record.employeeId) : undefined;
  const area = areas?.find((a) => a.branchId === e?.branchId);
  const pending = p?.review?.status === "pending";
  const queue = entries.length > 1;

  useEffect(() => {
    setRejecting(false);
    setReason("");
    setError(null);
  }, [index, open]);
  useEffect(() => {
    if (!open) setUpdated({});
  }, [open]);

  const nextOpen = (from: number) => {
    for (let i = from + 1; i < entries.length; i++) {
      const en = entries[i]!;
      const rec = updated[en.record.id] ?? en.record;
      if (punchOf({ ...en, record: rec })?.review?.status === "pending") return i;
    }
    return -1;
  };

  const decide = async (decision: "accepted" | "rejected") => {
    if (!entry || !e) return;
    if (decision === "rejected" && !reason.trim()) {
      setError("Add a reason so the employee knows why.");
      return;
    }
    try {
      const rec = await review.run(
        entry.record.employeeId,
        entry.record.date,
        decision,
        decision === "rejected" ? reason : "",
        session.employee.id,
      );
      setUpdated((u) => ({ ...u, [rec.id]: rec }));
      toast.success(
        decision === "accepted"
          ? `Clock-in accepted for ${e.fullName}`
          : `Clock-in rejected. ${e.firstName} was asked to submit an attendance correction.`,
      );
      const next = nextOpen(index);
      if (queue && next >= 0) onIndexChange?.(next);
      else if (queue) {
        toast.success("All flagged clock-ins in this list are reviewed");
        onOpenChange(false);
      } else onOpenChange(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Something went wrong");
    }
  };

  const checks = area?.checks ?? { face: 85, radius: 150 };
  const reviewer = p?.review?.byId ? employeeById(p.review.byId) : undefined;

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="flex w-full flex-col gap-0 p-0 sm:max-w-2xl">
        {entry && e && p ? (
          <>
            <SheetHeader className="border-b px-6 py-4">
              <div className="flex items-center justify-between gap-3 pr-8">
                <div className="min-w-0">
                  <SheetTitle>
                    {pending ? "Review clock-in" : entry.kind === "in" ? "Clock-in" : "Clock-out"}
                  </SheetTitle>
                  <SheetDescription>
                    {fmtDateDay(entry.record.date)}, {timeOf(p.at)}
                  </SheetDescription>
                </div>
                {queue ? (
                  <div className="flex shrink-0 items-center gap-1 text-sm text-muted-foreground">
                    <span className="mr-1 tabular">
                      {index + 1} of {entries.length}
                    </span>
                    <Button
                      variant="outline"
                      size="icon"
                      className="h-8 w-8"
                      aria-label="Previous clock-in"
                      disabled={index === 0}
                      onClick={() => onIndexChange?.(index - 1)}
                    >
                      <ChevronLeft />
                    </Button>
                    <Button
                      variant="outline"
                      size="icon"
                      className="h-8 w-8"
                      aria-label="Next clock-in"
                      disabled={index >= entries.length - 1}
                      onClick={() => onIndexChange?.(index + 1)}
                    >
                      <ChevronRight />
                    </Button>
                  </div>
                ) : null}
              </div>
            </SheetHeader>

            <div className="flex-1 space-y-6 overflow-y-auto px-6 py-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <EmployeeCell
                  employee={e}
                  sub={`${e.employeeId}, ${branchById(e.branchId)?.name ?? ""}`}
                  size={36}
                />
                <ResultBadge punch={p} />
              </div>

              <div className="grid max-w-[30rem] grid-cols-2 gap-3">
                <figure className="min-w-0">
                  <StoredImage
                    path={p.selfie}
                    alt={`Selfie of ${e.fullName}`}
                    className="aspect-[3/4] w-full rounded-lg border"
                  />
                  <figcaption className="mt-1.5 truncate text-xs text-muted-foreground">
                    Selfie, {timeOf(p.at)}
                  </figcaption>
                </figure>
                <figure className="min-w-0">
                  <img
                    src={facePhoto(e.id, e.gender)}
                    alt={`Registered photo of ${e.fullName}`}
                    className="aspect-[3/4] w-full rounded-lg border object-cover"
                  />
                  <figcaption className="mt-1.5 truncate text-xs text-muted-foreground">
                    Registered photo
                  </figcaption>
                </figure>
              </div>

              {p.note ? (
                <div className="rounded-lg bg-muted/60 px-4 py-3">
                  <p className="text-xs font-medium text-muted-foreground">
                    {e.firstName}&apos;s note
                  </p>
                  <p className="mt-0.5 text-sm">{p.note}</p>
                </div>
              ) : null}

              {p.location && area ? (
                <figure>
                  <SiteMap
                    className="h-[220px] rounded-lg border"
                    site={{ lat: area.lat, lng: area.lng, radius: checks.radius }}
                    siteLabel={area.name}
                    fit
                    padding={40}
                    label={`Map of where ${e.fullName} ${entry.kind === "in" ? "clocked in" : "clocked out"}`}
                    pins={[
                      {
                        id: "punch",
                        kind: p.location.inside ? "in" : "out",
                        lat: p.location.lat,
                        lng: p.location.lng,
                        accuracy: p.location.accuracy,
                      },
                    ]}
                  />
                  <figcaption className="mt-1.5 flex justify-between gap-3 text-xs text-muted-foreground">
                    <span className="truncate">
                      {p.location.inside ? area.name : p.location.address}
                    </span>
                    <span className="shrink-0 tabular">
                      {p.location.lat.toFixed(5)}, {p.location.lng.toFixed(5)} (±
                      {p.location.accuracy} m)
                    </span>
                  </figcaption>
                </figure>
              ) : null}

              <div>
                <p className="mb-2 text-sm font-semibold">Checks</p>
                <ul className="divide-y rounded-lg border text-sm">
                  {(
                    [
                      [
                        "Face match",
                        p.faceMatch === null ? "-" : `${Math.round(p.faceMatch)}%`,
                        `Pass at ${checks.face}%`,
                        p.flags.includes("face"),
                        "Below threshold",
                      ],
                      [
                        "Distance from site pin",
                        p.location ? fmtDistance(p.location.distance) : "-",
                        `Within ${checks.radius} m`,
                        p.flags.includes("location"),
                        "Outside the area",
                      ],
                    ] as const
                  ).map(([label, score, rule, failed, failText]) => (
                    <li key={label} className="flex items-center gap-3 px-4 py-2.5">
                      <span className="flex-1 text-muted-foreground">{label}</span>
                      <span className="w-16 text-right font-medium tabular">{score}</span>
                      <span className="hidden w-28 text-right text-xs text-muted-foreground tabular sm:inline">
                        {rule}
                      </span>
                      <span
                        className={cn(
                          "inline-flex w-32 items-center justify-end gap-1 text-xs",
                          failed ? "text-danger" : "text-muted-foreground",
                        )}
                      >
                        {failed ? <X className="h-3.5 w-3.5" /> : <Check className="h-3.5 w-3.5" />}
                        {failed ? failText : "Passed"}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>

              <DetailList
                columns={2}
                items={[
                  {
                    label: "Location",
                    value: p.location
                      ? p.location.inside
                        ? (area?.name ?? "-")
                        : (p.location.address ?? "Outside the area")
                      : "-",
                  },
                  {
                    label: "Shift",
                    value: (
                      <span className="inline-flex items-center gap-2">
                        <ShiftChip code={entry.record.shiftCode} />
                        <span className="truncate text-muted-foreground">
                          {entry.record.shiftName}
                        </span>
                      </span>
                    ),
                  },
                  {
                    label: entry.kind === "in" ? "Clocked in" : "Clocked out",
                    value: (
                      <span>
                        <PunchTime iso={p.at} date={entry.record.date} />
                        {entry.kind === "in" && entry.record.lateMinutes ? (
                          <span className="text-muted-foreground">
                            , {fmtDuration(entry.record.lateMinutes)} late
                          </span>
                        ) : null}
                      </span>
                    ),
                  },
                  {
                    label: "Capture",
                    value: "GPS and live selfie in the app",
                  },
                  ...(p.review && p.review.status !== "pending"
                    ? [
                        {
                          label: p.review.status === "accepted" ? "Accepted by" : "Rejected by",
                          value: `${reviewer?.fullName ?? "HR"}, ${p.review.at ? fmtDateTime(p.review.at) : ""}`,
                        },
                        ...(p.review.note ? [{ label: "HR note", value: p.review.note }] : []),
                      ]
                    : []),
                ]}
              />
            </div>

            {pending ? (
              <div className="border-t px-6 py-3">
                {rejecting ? (
                  <div className="space-y-2">
                    <Label htmlFor="reject-reason">Reason for {e.firstName}</Label>
                    <Textarea
                      id="reject-reason"
                      rows={2}
                      autoFocus
                      value={reason}
                      onChange={(ev) => {
                        setReason(ev.target.value);
                        setError(null);
                      }}
                      onKeyDown={(ev) => {
                        if (ev.key === "Enter" && !ev.shiftKey) {
                          ev.preventDefault();
                          void decide("rejected");
                        }
                      }}
                      placeholder="For example: clock-in was not taken at the site"
                    />
                    {error ? <p className="text-xs text-danger">{error}</p> : null}
                    <div className="flex justify-end gap-2">
                      <Button variant="outline" onClick={() => setRejecting(false)}>
                        Cancel
                      </Button>
                      <Button
                        variant="destructive"
                        disabled={review.pending}
                        onClick={() => void decide("rejected")}
                      >
                        {review.pending ? <Loader2 className="animate-spin" /> : null}
                        Reject clock-in
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center justify-end gap-2">
                    <Button variant="outline" onClick={() => setRejecting(true)}>
                      Reject
                    </Button>
                    <Button disabled={review.pending} onClick={() => void decide("accepted")}>
                      {review.pending ? <Loader2 className="animate-spin" /> : null}
                      Accept clock-in
                    </Button>
                  </div>
                )}
              </div>
            ) : null}
          </>
        ) : null}
      </SheetContent>
    </Sheet>
  );
}

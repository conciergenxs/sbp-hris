import { useEffect, useState, type ReactNode } from "react";
import { Check, ChevronLeft, ChevronRight, Loader2, X } from "lucide-react";
import { SiteMap } from "@/components/geo/site-map";
import { toast } from "sonner";
import { Sheet, SheetContent } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Banner,
  DetailBody,
  DetailFooter,
  DetailHeader,
  Facts,
  Section,
  type BannerTone,
} from "@/components/time/detail-sheet";
import { StatusBadge } from "@/components/app/status-badge";
import { StoredImage } from "@/components/time/station-image";
import { PunchTime, ShiftChip, timeOf } from "@/components/time/shared";
import { cn } from "@/lib/utils";
import { fmtDateDay, fmtDateTime, fmtDuration } from "@/lib/format";
import { useApi, useMutation } from "@/lib/use-api";
import { useSession } from "@/lib/session";
import {
  canReviewClockIn,
  clockInApprovers,
  listSiteAreas,
  reviewClockIn,
  type AttendanceRecord,
  type Punch,
} from "@/lib/api/time";
import { branchById } from "@/mocks/data/company";
import { employeeById } from "@/mocks/data/employees";
import { fmtDistance } from "@/mocks/time/geo";
import { titleNode } from "@/lib/title-case";

/** A day's attendance under review: one decision covers both punches. */
export interface ClockInEntry {
  record: AttendanceRecord;
}

/** "clock-in", "clock-out" or "clock-in and clock-out", for the punches outside the area. */
export function outsideText(record: AttendanceRecord): string {
  const o = record.review?.outside ?? [];
  return o.length === 2 ? "clock-in and clock-out" : o[0] === "out" ? "clock-out" : "clock-in";
}

/** One-word result of a GPS punch, for tables and badges. */
export function resultLabel(p: Punch | null | undefined): string {
  if (!p || p.check === null) return "Passed";
  if (p.check === "passed") return "Passed";
  if (p.review?.status === "pending") return "Waiting for approval";
  if (p.review?.status === "rejected") return "Rejected";
  return "Approved";
}

/** Marks a punch taken outside the area. The approval itself covers the whole day, so it
 *  sits on the day (ReviewBadge), not on each punch. */
export function ResultBadge({ punch }: { punch: Punch | null | undefined }) {
  if (!punch || punch.check !== "flagged") return null;
  return <StatusBadge tone="warning">Outside the area</StatusBadge>;
}

/** The day's review state, as a badge. */
export function ReviewBadge({ status }: { status: "pending" | "accepted" | "rejected" }) {
  if (status === "pending")
    return (
      <StatusBadge tone="warning" dot>
        Waiting for approval
      </StatusBadge>
    );
  if (status === "rejected") return <StatusBadge tone="danger">Rejected</StatusBadge>;
  return <StatusBadge tone="success">Approved</StatusBadge>;
}

/** "Inside, 38 m" for a mobile punch, or the device for a terminal punch. */
export function checkText(p: Punch | null | undefined): string {
  if (!p) return "-";
  if (!p.location) return p.device ?? "Face terminal";
  const where = `${p.location.inside ? "Inside" : "Outside"}, ${fmtDistance(p.location.distance)}`;
  return p.selfie ? `${where}, with selfie` : where;
}

/** Where the punch was: "Inside, 38 m" or "Outside, 2.4 km". */
export function locationText(p: Punch | null | undefined): string {
  if (!p?.location) return "-";
  return `${p.location.inside ? "Inside" : "Outside"}, ${fmtDistance(p.location.distance)}`;
}

/** Why a clock-in needs review. Only the location sends one to review. */
export function failedChecks(p: Punch): string {
  return p.flags.includes("location") ? "Outside the area" : "-";
}

/** How a punch reached us, in words. */
export function punchSource(p: Punch): string {
  if (p.method === "GPS and selfie") return "SBP People app";
  if (p.method === "Attendance machine import")
    return p.device ? `Attendance machine, ${p.device}` : "Attendance machine";
  return "Entered by HR";
}

/**
 * A punch, the same in Attendance detail and Review: the time, where it was
 * (inside or outside the site, distance, address, GPS accuracy), how it came
 * in, and the selfie and note when the employee added them.
 */
export function PunchBlock({
  kind,
  title,
  punch,
  record,
  hideBadge,
}: {
  kind: "in" | "out";
  title: string;
  punch: Punch | null;
  record: AttendanceRecord;
  hideBadge?: boolean;
}) {
  if (!punch) {
    return (
      <div className="rounded-lg border border-dashed p-4">
        <p className="text-xs font-medium text-muted-foreground">{title}</p>
        <p className="mt-1.5 text-sm text-muted-foreground">Not recorded</p>
      </div>
    );
  }
  const e = employeeById(record.employeeId);
  const site = branchById(e?.branchId ?? "")?.name ?? "the site";
  const loc = punch.location;
  const isIn = kind === "in";
  const off = isIn ? record.lateMinutes : record.earlyMinutes;
  const rows: [string, ReactNode][] = [
    ...(loc
      ? ([
          [
            "Location",
            loc.inside ? "Inside the area" : <span className="text-warning">Outside the area</span>,
          ],
          ["Distance", `${fmtDistance(loc.distance)} from ${site}`],
          ...(loc.address ? ([["Address", loc.address]] as [string, ReactNode][]) : []),
          ["Accuracy", `±${loc.accuracy} m`],
        ] as [string, ReactNode][])
      : []),
    ["Source", punchSource(punch)],
    ...(punch.method === "GPS and selfie"
      ? ([["Selfie", punch.selfie ? "Taken" : "Not taken"]] as [string, ReactNode][])
      : []),
    ...(punch.faceMatch !== null
      ? ([["Face match", `${Math.round(punch.faceMatch)}%`]] as [string, ReactNode][])
      : []),
  ];
  return (
    <div className="flex flex-col gap-3 rounded-lg border p-4">
      <div className="flex min-h-5 items-center justify-between gap-2">
        <p className="text-xs font-medium text-muted-foreground">{title}</p>
        {!hideBadge && punch.check === "flagged" ? <ResultBadge punch={punch} /> : null}
      </div>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p
            className={cn(
              "text-2xl font-bold tabular",
              punch.review?.status === "rejected" && "text-muted-foreground line-through",
            )}
          >
            <PunchTime iso={punch.at} date={record.date} />
          </p>
          {record.status === "Rejected" ? null : off ? (
            <StatusBadge tone="warning" className="mt-1">
              {`${fmtDuration(off)} ${isIn ? "late" : "early"}`}
            </StatusBadge>
          ) : (
            <StatusBadge tone="success" className="mt-1">
              {isIn ? "On time" : "On schedule"}
            </StatusBadge>
          )}
        </div>
        {punch.selfie ? (
          <StoredImage
            path={punch.selfie}
            alt={`Selfie of ${e?.fullName ?? "the employee"}`}
            className="h-[72px] w-[54px] shrink-0 rounded-md border"
          />
        ) : null}
      </div>
      <dl className="grid grid-cols-[5.75rem_minmax(0,1fr)] gap-x-3 sm:grid-cols-[5.75rem_minmax(0,1fr)_5.75rem_minmax(0,1fr)] gap-y-1.5 border-t pt-3 text-[13px]">
        {rows.map(([label, value]) => (
          <div key={label} className="contents">
            <dt className="text-muted-foreground">{titleNode(label)}</dt>
            <dd className="min-w-0 break-words">{value}</dd>
          </div>
        ))}
      </dl>
      {punch.note ? (
        <p className="rounded-md bg-muted/60 px-3 py-2 text-[13px]">
          <span className="text-muted-foreground">Note: </span>
          {punch.note}
        </p>
      ) : null}
    </div>
  );
}

/** Where the punches were: the site's area with an "In" and "Out" pin. */
export function PunchMap({
  record,
  punches,
  className,
}: {
  record: AttendanceRecord;
  punches: { kind: "in" | "out"; punch: Punch | null }[];
  className?: string;
}) {
  const { data: areas } = useApi(listSiteAreas, []);
  const e = employeeById(record.employeeId);
  const area = areas?.find((a) => a.branchId === e?.branchId);
  const pins = punches
    .filter((x) => x.punch?.location)
    .map((x) => {
      const loc = x.punch!.location!;
      return {
        id: x.kind,
        kind: (loc.inside ? "in" : "out") as "in" | "out",
        lat: loc.lat,
        lng: loc.lng,
        accuracy: loc.accuracy,
        tag: `${x.kind === "in" ? "In" : "Out"} ${timeOf(x.punch!.at)}`,
      };
    });
  if (!area || !pins.length) return null;
  return (
    <figure>
      <SiteMap
        className={cn("h-[240px] rounded-lg border", className)}
        site={{ lat: area.lat, lng: area.lng, radius: area.checks.radius }}
        siteLabel={area.name}
        fit
        padding={48}
        label={`Map of where ${e?.fullName ?? "the employee"} clocked in and out`}
        pins={pins}
      />
      <figcaption className="mt-1.5 flex items-center gap-4 text-xs text-muted-foreground">
        <span>
          {area.name}, {area.checks.radius} m area
        </span>
        <span className="ml-auto inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-[#12805c]" /> Inside
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-[#d97706]" /> Outside
        </span>
      </figcaption>
    </figure>
  );
}

/**
 * One clock-in or clock-out: the same block as in Attendance detail, with the
 * map always shown. Punches outside the area are approved or rejected here;
 * in a queue the sheet moves on to the next one after each decision.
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
  const review = useMutation(reviewClockIn);
  const [updated, setUpdated] = useState<Record<string, AttendanceRecord>>({});
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);

  const raw = entries[index];
  const entry = raw ? { record: updated[raw.record.id] ?? raw.record } : undefined;
  const rec = entry?.record;
  const r = rec?.review ?? null;
  const e = rec ? employeeById(rec.employeeId) : undefined;
  const pending = r?.status === "pending";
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
      if ((updated[en.record.id] ?? en.record).review?.status === "pending") return i;
    }
    return -1;
  };

  const decide = async (decision: "accepted" | "rejected") => {
    if (!rec || !e) return;
    if (decision === "rejected" && !reason.trim()) {
      setError("Add a reason so the employee knows why.");
      return;
    }
    try {
      const next = await review.run(
        rec.employeeId,
        rec.date,
        decision,
        decision === "rejected" ? reason : "",
        session.employee.id,
      );
      setUpdated((u) => ({ ...u, [next.id]: next }));
      toast.success(
        decision === "accepted"
          ? `Attendance approved for ${e.fullName}`
          : `Attendance rejected. ${e.firstName} can send an attendance request.`,
      );
      const i = nextOpen(index);
      if (queue && i >= 0) onIndexChange?.(i);
      else if (queue) {
        toast.success("Everything in this list is reviewed");
        onOpenChange(false);
      } else onOpenChange(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Something went wrong");
    }
  };

  const reviewer = r?.byId ? employeeById(r.byId) : undefined;
  const canDecide = !!rec && canReviewClockIn(rec.employeeId, session.employee.id);
  const site = e ? (branchById(e.branchId)?.name ?? "the site") : "";
  const where = (k: "in" | "out") => {
    const pp = k === "in" ? rec?.clockIn : rec?.clockOut;
    return `clocked ${k} ${fmtDistance(pp?.location?.distance ?? 0)}`;
  };
  const what = r ? `${r.outside.map(where).join(" and ").replace(/^c/, "C")} outside ${site}.` : "";
  const banner: { tone: BannerTone; text: string } | null = !r
    ? null
    : pending
      ? canDecide
        ? {
            tone: "action",
            text: `${what} Your decision covers the whole day: rejected, it doesn't count.`,
          }
        : {
            tone: "wait",
            text: `${what} Waiting for ${clockInApprovers(rec!.employeeId)
              .map((id) => employeeById(id)?.fullName)
              .filter(Boolean)
              .join(" or ")}.`,
          }
      : r.status === "accepted"
        ? {
            tone: "done",
            text: `Approved by ${reviewer?.fullName ?? "HR"}${r.at ? `, ${fmtDateTime(r.at)}` : ""}.${r.note ? ` ${r.note}` : ""}`,
          }
        : {
            tone: "bad",
            text: `Attendance rejected by ${reviewer?.fullName ?? "HR"}${r.note ? `: ${r.note}` : "."} It doesn't count until an attendance request is approved.`,
          };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="flex w-full flex-col gap-0 p-0 sm:max-w-xl">
        {rec && e && r ? (
          <>
            <DetailHeader
              employeeId={rec.employeeId}
              aside={
                queue ? (
                  <div className="flex shrink-0 items-center gap-1 text-[13px] text-muted-foreground">
                    <span className="mr-1 tabular">
                      {index + 1} of {entries.length}
                    </span>
                    <Button
                      variant="outline"
                      size="icon"
                      className="h-8 w-8"
                      aria-label="Previous"
                      disabled={index === 0}
                      onClick={() => onIndexChange?.(index - 1)}
                    >
                      <ChevronLeft />
                    </Button>
                    <Button
                      variant="outline"
                      size="icon"
                      className="h-8 w-8"
                      aria-label="Next"
                      disabled={index >= entries.length - 1}
                      onClick={() => onIndexChange?.(index + 1)}
                    >
                      <ChevronRight />
                    </Button>
                  </div>
                ) : null
              }
              badges={
                <>
                  <ReviewBadge status={r.status} />
                  <span className="text-[13px] text-muted-foreground">
                    Attendance, {fmtDateDay(rec.date)}
                  </span>
                </>
              }
            />

            <DetailBody>
              {banner ? <Banner tone={banner.tone}>{banner.text}</Banner> : null}
              <Facts
                columns={4}
                items={[
                  { label: "Shift", value: <ShiftChip code={rec.shiftCode} showTime={false} /> },
                  {
                    label: "Schedule",
                    value: rec.scheduleIn ? `${rec.scheduleIn}–${rec.scheduleOut}` : "No work",
                  },
                  {
                    label: "Outside the area",
                    value: outsideText(rec).replace(/^c/, "C"),
                    wide: true,
                  },
                  {
                    label: "Approver",
                    value:
                      clockInApprovers(rec.employeeId)
                        .map((id) => employeeById(id)?.fullName)
                        .filter(Boolean)
                        .join(" or ") || "-",
                    wide: true,
                  },
                ]}
              />
              <Section title="Clock in and out">
                <div className="space-y-3">
                  <PunchBlock kind="in" title="Clock in" punch={rec.clockIn} record={rec} />
                  <PunchBlock kind="out" title="Clock out" punch={rec.clockOut} record={rec} />
                </div>
              </Section>
              <Section title="Location">
                <PunchMap
                  record={rec}
                  punches={[
                    { kind: "in", punch: rec.clockIn },
                    { kind: "out", punch: rec.clockOut },
                  ]}
                />
              </Section>
            </DetailBody>

            {pending && canDecide ? (
              rejecting ? (
                <DetailFooter
                  note={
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
                        placeholder="For example: not at the site at this time"
                      />
                      {error ? <p className="text-xs text-danger">{error}</p> : null}
                    </div>
                  }
                >
                  <Button variant="outline" onClick={() => setRejecting(false)}>
                    Cancel
                  </Button>
                  <Button
                    variant="destructive"
                    disabled={review.pending}
                    onClick={() => void decide("rejected")}
                  >
                    {review.pending ? <Loader2 className="animate-spin" /> : null}
                    Reject attendance
                  </Button>
                </DetailFooter>
              ) : (
                <DetailFooter>
                  <Button
                    variant="outline"
                    className="text-danger hover:text-danger"
                    onClick={() => setRejecting(true)}
                  >
                    <X /> Reject
                  </Button>
                  <Button disabled={review.pending} onClick={() => void decide("accepted")}>
                    {review.pending ? <Loader2 className="animate-spin" /> : <Check />}
                    Approve
                  </Button>
                </DetailFooter>
              )
            ) : null}
          </>
        ) : null}
      </SheetContent>
    </Sheet>
  );
}

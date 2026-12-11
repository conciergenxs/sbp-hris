import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { FileUp, Loader2, Lock, MapPin, PencilLine } from "lucide-react";
import { toast } from "sonner";
import { Sheet, SheetContent } from "@/components/ui/sheet";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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
import {
  ClockInSheet,
  PunchBlock,
  PunchMap,
  outsideText,
  punchSource,
  type ClockInEntry,
} from "@/components/time/clock-in-review";
import { AttendanceBadge, ShiftChip, timeOf } from "@/components/time/shared";
import { cn } from "@/lib/utils";
import { fmtDateDay, fmtDateTime, fmtDuration } from "@/lib/format";
import { useMutation } from "@/lib/use-api";
import { useSession } from "@/lib/session";
import { adjustAttendance, type AttendanceRecord, type Method } from "@/lib/api/time";
import { branchById, entityById } from "@/mocks/data/company";
import { employeeById } from "@/mocks/data/employees";
import { day } from "@/mocks/dates";
import { fmtDistance } from "@/mocks/time/geo";

export function MethodIcon({ method, className }: { method: Method; className?: string }) {
  const Icon =
    method === "GPS and selfie"
      ? MapPin
      : method === "Attendance machine import"
        ? FileUp
        : PencilLine;
  return (
    <Icon className={cn("h-3.5 w-3.5 text-muted-foreground", className)} aria-label={method} />
  );
}

export function AttendanceSheet({
  record,
  open,
  onOpenChange,
  onAdjust,
}: {
  record: AttendanceRecord | null;
  open: boolean;
  onOpenChange: (o: boolean) => void;
  onAdjust: (r: AttendanceRecord) => void;
}) {
  const e = record ? employeeById(record.employeeId) : undefined;
  const [clockIn, setClockIn] = useState<ClockInEntry | null>(null);
  const inPunch = record?.clockIn ?? null;
  const outPunch = record?.clockOut ?? null;
  const review = record?.review ?? null;
  const site = e ? (branchById(e.branchId)?.name ?? "the site") : "";
  const works =
    !!record &&
    (inPunch ||
      record.clockOut ||
      !["Day off", "Holiday", "Time off", "Scheduled"].includes(record.status));
  // Everything that happened to this day, newest first: the punches, the
  // review of a clock-in outside the area, and HR's edits.
  const activity: { at: string; text: string; by: string; tone?: "warn" | "bad" | "good" }[] = [];
  if (record && e) {
    const where = (p: NonNullable<typeof inPunch>) =>
      p.location
        ? p.location.inside
          ? ` at ${site}`
          : `, ${fmtDistance(p.location.distance)} outside ${site}`
        : "";
    if (inPunch && inPunch.method === "GPS and selfie")
      activity.push({
        at: inPunch.at,
        text: `Clocked in${where(inPunch)}`,
        by: `${e.firstName}, ${punchSource(inPunch)}`,
        tone: inPunch.location && !inPunch.location.inside ? "warn" : undefined,
      });
    if (outPunch && outPunch.method === "GPS and selfie")
      activity.push({
        at: outPunch.at,
        text: `Clocked out${where(outPunch)}`,
        by: `${e.firstName}, ${punchSource(outPunch)}`,
        tone: outPunch.location && !outPunch.location.inside ? "warn" : undefined,
      });
    // The day's review; decisions made in this session are already in the log.
    if (
      review &&
      review.status !== "pending" &&
      review.at &&
      !record.log.some((l) => l.at === review.at)
    )
      activity.push({
        at: review.at,
        text:
          review.status === "accepted"
            ? `Attendance outside the area approved${review.note ? `: ${review.note}` : ""}`
            : `Attendance rejected${review.note ? `: ${review.note}` : ""}`,
        by: employeeById(review.byId ?? "")?.fullName ?? "HR",
        tone: review.status === "accepted" ? "good" : "bad",
      });
    for (const l of record.log)
      activity.push({
        at: l.at,
        text: l.action,
        by: employeeById(l.by)?.fullName ?? "System",
        tone: l.action.startsWith("Attendance rejected")
          ? "bad"
          : l.action.startsWith("Attendance outside the area approved")
            ? "good"
            : undefined,
      });
    activity.sort((a, b) => b.at.localeCompare(a.at));
  }

  // One line on what this day needs, if anything.
  const banner: { tone: BannerTone; text: string; review?: boolean } | null = !record
    ? null
    : review?.status === "pending"
      ? {
          tone: "wait",
          text: `${outsideText(record).replace(/^c/, "C")} outside ${site}. Waiting for review of the day's attendance.`,
          review: true,
        }
      : review?.status === "rejected"
        ? {
            tone: "bad",
            text: `Attendance rejected${review.note ? `: ${review.note}` : "."} The day doesn't count until an attendance request is approved.`,
          }
        : record.status === "Absent"
          ? { tone: "bad", text: "No clock-in and no time off on this day." }
          : record.status === "No clock out"
            ? { tone: "wait", text: "No clock-out recorded. Adjust it if the employee forgot." }
            : record.status === "Not clocked in"
              ? { tone: "wait", text: "Not clocked in yet." }
              : record.status === "Time off" && record.timeOff
                ? { tone: "info", text: `On ${record.timeOff.name}.` }
                : record.status === "Holiday"
                  ? {
                      tone: "off",
                      text: `Public holiday${record.holiday ? `: ${record.holiday}` : ""}.`,
                    }
                  : record.status === "Day off"
                    ? { tone: "off", text: "Day off." }
                    : record.status === "Scheduled"
                      ? { tone: "off", text: "Planned shift. Punches show on the day." }
                      : null;

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="flex w-full flex-col gap-0 p-0 sm:max-w-xl">
        {record && e ? (
          <>
            <DetailHeader
              employeeId={record.employeeId}
              badges={
                <>
                  <AttendanceBadge status={record.status} />
                  <span className="text-[13px] text-muted-foreground">
                    {fmtDateDay(record.date)}
                  </span>
                  {record.locked ? (
                    <span className="inline-flex items-center gap-1 text-[13px] text-muted-foreground">
                      <Lock className="h-3.5 w-3.5" /> Locked for payroll
                    </span>
                  ) : null}
                </>
              }
            />
            <DetailBody>
              {banner ? (
                <Banner
                  tone={banner.tone}
                  action={
                    banner.review ? (
                      <Button size="sm" onClick={() => setClockIn({ record })}>
                        Review
                      </Button>
                    ) : null
                  }
                >
                  {banner.text}
                </Banner>
              ) : null}

              <Facts
                columns={4}
                items={[
                  { label: "Shift", value: <ShiftChip code={record.shiftCode} showTime={false} /> },
                  {
                    label: "Schedule",
                    value: record.scheduleIn
                      ? `${record.scheduleIn}–${record.scheduleOut}`
                      : "No work",
                  },
                  {
                    label: "Worked",
                    value: record.workMinutes ? fmtDuration(record.workMinutes) : "-",
                  },
                  {
                    label: "Overtime",
                    value: record.overtimeMinutes ? fmtDuration(record.overtimeMinutes) : "None",
                  },
                  ...(record.timeOff
                    ? [{ label: "Time off", value: record.timeOff.name, wide: true }]
                    : []),
                  ...(record.note ? [{ label: "HR note", value: record.note, wide: true }] : []),
                ]}
              />

              {works ? (
                <Section title="Clock in and out">
                  <div className="space-y-3">
                    <PunchBlock kind="in" title="Clock in" punch={inPunch} record={record} />
                    <PunchBlock kind="out" title="Clock out" punch={outPunch} record={record} />
                  </div>
                </Section>
              ) : null}

              {inPunch?.location || outPunch?.location ? (
                <Section title="Location">
                  <PunchMap
                    record={record}
                    punches={[
                      { kind: "in", punch: inPunch },
                      { kind: "out", punch: outPunch },
                    ]}
                  />
                </Section>
              ) : null}

              {activity.length ? (
                <Section title="Activity">
                  <ol className="relative space-y-4 before:absolute before:bottom-2 before:left-[5px] before:top-2 before:w-px before:bg-border">
                    {activity.map((a, i) => (
                      <li key={i} className="relative pl-6 text-sm">
                        <span
                          className={cn(
                            "absolute left-0 top-1.5 h-[11px] w-[11px] rounded-full border-2 border-card",
                            a.tone === "warn"
                              ? "bg-warning"
                              : a.tone === "bad"
                                ? "bg-danger"
                                : a.tone === "good"
                                  ? "bg-success"
                                  : "bg-muted-foreground/50",
                          )}
                        />
                        <p>{a.text}</p>
                        <p className="text-[13px] text-muted-foreground">
                          {a.by}, {fmtDateTime(a.at)}
                        </p>
                      </li>
                    ))}
                  </ol>
                </Section>
              ) : null}
            </DetailBody>
            {record.date <= day(0) ? (
              <DetailFooter
                note={
                  record.locked ? (
                    <p className="text-[13px] text-muted-foreground">
                      Locked because this month's payroll is paid. To correct it, unlock the month
                      from the{" "}
                      <Link
                        to="/payroll/run/$runId"
                        params={{
                          runId: `pr-${record.date.slice(0, 7)}-${(entityById(e.entityId)?.code ?? "").toLowerCase()}`,
                        }}
                        className="font-medium text-primary hover:underline"
                      >
                        payroll run
                      </Link>
                      .
                    </p>
                  ) : null
                }
              >
                <Button variant="outline" onClick={() => onAdjust(record)} disabled={record.locked}>
                  <PencilLine /> Adjust attendance
                </Button>
              </DetailFooter>
            ) : null}
          </>
        ) : null}
      </SheetContent>
      <ClockInSheet
        entries={clockIn ? [clockIn] : []}
        index={0}
        open={!!clockIn}
        onOpenChange={(o) => !o && setClockIn(null)}
      />
    </Sheet>
  );
}

export function AdjustDialog({
  record,
  open,
  onOpenChange,
}: {
  record: AttendanceRecord | null;
  open: boolean;
  onOpenChange: (o: boolean) => void;
}) {
  const session = useSession();
  const [clockIn, setClockIn] = useState("");
  const [clockOut, setClockOut] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const m = useMutation(adjustAttendance);
  useEffect(() => {
    if (!record || !open) return;
    setClockIn(record.clockIn ? timeOf(record.clockIn.at) : (record.scheduleIn ?? ""));
    setClockOut(record.clockOut ? timeOf(record.clockOut.at) : (record.scheduleOut ?? ""));
    setNote("");
    setError(null);
  }, [record, open]);
  const e = record ? employeeById(record.employeeId) : undefined;
  const submit = async () => {
    if (!record) return;
    if (!note.trim()) {
      setError("Add a reason for the adjustment.");
      return;
    }
    try {
      await m.run(
        {
          employeeId: record.employeeId,
          date: record.date,
          clockIn: clockIn || null,
          clockOut: clockOut || null,
          note,
        },
        session.employee.id,
      );
      toast.success("Attendance updated");
      onOpenChange(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    }
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Adjust attendance</DialogTitle>
          <DialogDescription>
            {e?.fullName}, {record ? fmtDateDay(record.date) : ""}
          </DialogDescription>
        </DialogHeader>
        {record?.scheduleIn ? (
          <p className="text-xs text-muted-foreground">
            Scheduled: {record.shiftName}, {record.scheduleIn} to {record.scheduleOut}
          </p>
        ) : null}
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <Label htmlFor="adj-in">Clock in</Label>
            <Input
              id="adj-in"
              type="time"
              value={clockIn}
              onChange={(ev) => setClockIn(ev.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="adj-out">Clock out</Label>
            <Input
              id="adj-out"
              type="time"
              value={clockOut}
              onChange={(ev) => setClockOut(ev.target.value)}
            />
          </div>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="adj-note">Reason</Label>
          <Textarea
            id="adj-note"
            rows={3}
            value={note}
            onChange={(ev) => setNote(ev.target.value)}
            placeholder="For example: phone battery died before clocking in"
          />
        </div>
        {error ? <p className="text-sm text-danger">{error}</p> : null}
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={m.pending}>
            {m.pending ? <Loader2 className="animate-spin" /> : null}
            Save attendance
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

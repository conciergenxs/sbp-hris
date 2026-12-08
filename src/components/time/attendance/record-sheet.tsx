import { useEffect, useState } from "react";
import { FileUp, Loader2, Lock, MapPin, PencilLine, ScanFace } from "lucide-react";
import { toast } from "sonner";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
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
import { DetailList } from "@/components/app/page";
import { EmployeeCell } from "@/components/app/person";
import { StoredImage } from "@/components/time/station-image";
import { ClockInSheet, ResultBadge, type ClockInEntry } from "@/components/time/clock-in-review";
import { AttendanceBadge, PunchTime, ShiftChip, timeOf } from "@/components/time/shared";
import { cn } from "@/lib/utils";
import { fmtDateDay, fmtDateTime, fmtDuration } from "@/lib/format";
import { useApi, useMutation } from "@/lib/use-api";
import { useSession } from "@/lib/session";
import { adjustAttendance, type AttendanceRecord, type Method, type Punch } from "@/lib/api/time";
import { branchById } from "@/mocks/data/company";
import { employeeById } from "@/mocks/data/employees";
import { day } from "@/mocks/dates";
import { fmtDistance, placeOf } from "@/mocks/time/geo";

export function MethodIcon({ method, className }: { method: Method; className?: string }) {
  const Icon =
    method === "GPS and selfie"
      ? MapPin
      : method === "Face recognition terminal"
        ? ScanFace
        : method === "Attendance machine import"
          ? FileUp
          : PencilLine;
  return (
    <Icon className={cn("h-3.5 w-3.5 text-muted-foreground", className)} aria-label={method} />
  );
}

function PunchCard({
  title,
  punch,
  record,
  onOpen,
}: {
  title: string;
  punch: Punch | null;
  record: AttendanceRecord;
  onOpen?: () => void;
}) {
  if (!punch) {
    return (
      <div className="rounded-lg border border-dashed p-4">
        <p className="text-xs font-medium text-muted-foreground">{title}</p>
        <p className="mt-1 text-sm text-muted-foreground">No punch recorded</p>
      </div>
    );
  }
  const branchId = employeeById(record.employeeId)?.branchId ?? "";
  const where =
    punch.method === "GPS and selfie"
      ? (placeOf(punch.location, branchId) ?? "App")
      : (punch.device ?? punch.method);
  const pending = punch.review?.status === "pending";
  return (
    <div className="rounded-lg border p-4">
      <div className="mb-2 flex min-h-5 items-center justify-between gap-2">
        <p className="text-xs font-medium text-muted-foreground">{title}</p>
        {punch.check ? <ResultBadge punch={punch} /> : null}
      </div>
      <div className="flex items-center gap-3">
        {punch.selfie ? (
          <button
            type="button"
            onClick={onOpen}
            className="shrink-0 cursor-pointer overflow-hidden rounded-md border"
            aria-label={`Open ${title.toLowerCase()} selfie`}
          >
            <StoredImage path={punch.selfie} alt="Selfie" className="h-[64px] w-[48px]" />
          </button>
        ) : null}
        <div className="min-w-0 flex-1">
          <p
            className={cn(
              "text-xl font-bold tabular",
              punch.review?.status === "rejected" && "text-muted-foreground line-through",
            )}
          >
            <PunchTime iso={punch.at} date={record.date} />
          </p>
          <p className="mt-0.5 flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
            <MethodIcon method={punch.method} />
            <span className="truncate">{where}</span>
          </p>
        </div>
      </div>
      {punch.check ? (
        <dl className="mt-3 grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 border-t pt-3 text-xs">
          <dt className="text-muted-foreground">Face match</dt>
          <dd className="text-right font-medium tabular">{Math.round(punch.faceMatch ?? 0)}%</dd>
          <dt className="whitespace-nowrap text-muted-foreground">Distance from site pin</dt>
          <dd
            className={cn(
              "text-right font-medium tabular",
              punch.location && !punch.location.inside && "text-warning",
            )}
          >
            {punch.location ? fmtDistance(punch.location.distance) : "-"}
          </dd>
        </dl>
      ) : null}
      {punch.note ? (
        <p className="mt-3 rounded-md bg-muted/60 px-3 py-2 text-xs">{punch.note}</p>
      ) : null}
      {pending && onOpen ? (
        <Button size="sm" variant="outline" className="mt-3 w-full" onClick={onOpen}>
          Review clock-in
        </Button>
      ) : null}
    </div>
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
  const branch = e ? branchById(e.branchId) : undefined;
  const [clockIn, setClockIn] = useState<ClockInEntry | null>(null);
  const inPunch = record ? (record.clockIn ?? record.rejectedIn) : null;
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-xl">
        {record && e ? (
          <>
            <SheetHeader>
              <SheetTitle>Attendance detail</SheetTitle>
              <SheetDescription>{fmtDateDay(record.date)}</SheetDescription>
            </SheetHeader>
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <EmployeeCell
                  employee={e}
                  sub={`${e.employeeId}, ${branch?.name ?? ""}`}
                  size={40}
                />
                <div className="flex items-center gap-3 text-sm">
                  {record.locked ? (
                    <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                      <Lock className="h-3.5 w-3.5" /> Locked
                    </span>
                  ) : null}
                  <AttendanceBadge status={record.status} />
                </div>
              </div>
              <DetailList
                columns={2}
                items={[
                  { label: "Shift", value: <ShiftChip code={record.shiftCode} /> },
                  {
                    label: "Schedule",
                    value: record.scheduleIn
                      ? `${record.scheduleIn} to ${record.scheduleOut}`
                      : "No work scheduled",
                  },
                  {
                    label: "Late",
                    value: record.lateMinutes ? fmtDuration(record.lateMinutes) : "-",
                  },
                  {
                    label: "Early out",
                    value: record.earlyMinutes ? fmtDuration(record.earlyMinutes) : "-",
                  },
                  {
                    label: "Work hours",
                    value: record.workMinutes ? fmtDuration(record.workMinutes) : "-",
                  },
                  {
                    label: "Approved overtime",
                    value: record.overtimeMinutes ? fmtDuration(record.overtimeMinutes) : "-",
                  },
                  ...(record.timeOff
                    ? [
                        {
                          label: "Time off",
                          value: `${record.timeOff.name} (${record.timeOff.code})`,
                        },
                      ]
                    : []),
                  ...(record.holiday ? [{ label: "Holiday", value: record.holiday }] : []),
                  ...(record.source ? [{ label: "Source", value: record.source }] : []),
                  ...(record.note ? [{ label: "Note", value: record.note }] : []),
                ]}
              />
              {(record.status !== "Day off" &&
                record.status !== "Holiday" &&
                record.status !== "Time off") ||
              inPunch ? (
                <div className="grid gap-3 sm:grid-cols-2">
                  <PunchCard
                    title="Clock in"
                    punch={inPunch}
                    record={record}
                    onOpen={() => setClockIn({ record, kind: "in" })}
                  />
                  <PunchCard
                    title="Clock out"
                    punch={record.clockOut}
                    record={record}
                    onOpen={() => setClockIn({ record, kind: "out" })}
                  />
                </div>
              ) : null}
              <div>
                <p className="mb-2 text-sm font-semibold">History</p>
                {record.log.length ? (
                  <ul className="divide-y border-y">
                    {[...record.log].reverse().map((l, i) => (
                      <li key={i} className="py-2 text-sm">
                        <p>{l.action}</p>
                        <p className="text-xs text-muted-foreground">
                          {employeeById(l.by)?.fullName ?? "System"}, {fmtDateTime(l.at)}
                        </p>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-sm text-muted-foreground">
                    No changes since the punches were recorded.
                  </p>
                )}
              </div>
              <div className="flex flex-wrap gap-2 border-t bg-background py-4 sticky -bottom-6 -mx-6 -mb-6 px-6">
                <Button
                  onClick={() => onAdjust(record)}
                  disabled={record.locked || record.date > day(0)}
                >
                  <PencilLine /> Adjust attendance
                </Button>
                {record.locked ? (
                  <p className="self-center text-xs text-muted-foreground">
                    This period is locked for payroll.
                  </p>
                ) : null}
              </div>
            </div>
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
            placeholder="For example: face terminal at the gate was offline"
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

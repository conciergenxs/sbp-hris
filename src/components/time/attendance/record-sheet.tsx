import { useEffect, useState } from "react";
import {
  FileUp,
  Loader2,
  Lock,
  MapPin,
  Monitor,
  PencilLine,
  ScanFace,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
} from "lucide-react";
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
import { EmployeeCell, PersonAvatar } from "@/components/app/person";
import { AttendanceBadge, PunchTime, ShiftChip, timeOf } from "@/components/time/shared";
import { GeofenceMap } from "@/components/time/geo";
import { cn } from "@/lib/utils";
import { fmtDateDay, fmtDateTime, fmtDuration } from "@/lib/format";
import { useMutation } from "@/lib/use-api";
import { useSession } from "@/lib/session";
import { adjustAttendance, type AttendanceRecord, type Method, type Punch } from "@/lib/api/time";
import { branchById } from "@/mocks/data/company";
import { employeeById } from "@/mocks/data/employees";
import { day } from "@/mocks/dates";

export function MethodIcon({ method, className }: { method: Method; className?: string }) {
  const Icon =
    method === "Mobile app"
      ? Smartphone
      : method === "Face recognition machine"
        ? ScanFace
        : method === "Web"
          ? Monitor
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
}: {
  title: string;
  punch: Punch | null;
  record: AttendanceRecord;
}) {
  const e = employeeById(record.employeeId)!;
  const branch = branchById(e.branchId)!;
  if (!punch) {
    return (
      <div className="rounded-lg border border-dashed p-4">
        <p className="text-xs font-medium text-muted-foreground">{title}</p>
        <p className="mt-1 text-sm text-muted-foreground">No punch recorded</p>
      </div>
    );
  }
  const selfie = punch.method === "Mobile app" || punch.method === "Face recognition machine";
  return (
    <div className="rounded-lg border p-4">
      <div className="flex items-start gap-3">
        {selfie ? (
          <div
            className="relative shrink-0 overflow-hidden rounded-md border"
            style={{ background: `hsl(${e.avatarHue} 35% 94%)` }}
          >
            <PersonAvatar name={e.fullName} hue={e.avatarHue} size={64} className="rounded-none" />
            <span className="absolute inset-x-0 bottom-0 bg-black/45 px-1 text-center text-[9px] font-medium text-white">
              {punch.method === "Mobile app" ? "Selfie" : "Capture"}
            </span>
          </div>
        ) : null}
        <div className="min-w-0 flex-1">
          <p className="text-xs font-medium text-muted-foreground">{title}</p>
          <p className="text-xl font-bold tabular">
            <PunchTime iso={punch.at} date={record.date} />
          </p>
          <p className="mt-0.5 flex items-center gap-1.5 text-xs text-muted-foreground">
            <MethodIcon method={punch.method} />
            {punch.method}
            {punch.device ? `, ${punch.device}` : ""}
          </p>
        </div>
      </div>
      <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-xs">
        <div>
          <dt className="text-muted-foreground">Location</dt>
          <dd
            className={cn(
              "mt-0.5 flex items-center gap-1 font-medium",
              !punch.insideGeofence && "text-danger",
            )}
          >
            <MapPin className="h-3.5 w-3.5" />
            {punch.distance !== null
              ? `${punch.distance} m from site`
              : punch.method === "Web"
                ? "Office network"
                : "On-site device"}
          </dd>
          <dd className="text-muted-foreground">
            {punch.insideGeofence
              ? `Inside the ${branch.radius} m geofence`
              : `Outside the ${branch.radius} m geofence`}
          </dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Liveness and face match</dt>
          {punch.liveness ? (
            <dd
              className={cn(
                "mt-0.5 flex items-center gap-1 font-medium",
                punch.liveness === "Failed" ? "text-danger" : "text-success",
              )}
            >
              {punch.liveness === "Failed" ? (
                <ShieldAlert className="h-3.5 w-3.5" />
              ) : (
                <ShieldCheck className="h-3.5 w-3.5" />
              )}
              {punch.liveness === "Failed" ? "Liveness failed" : "Liveness passed"}
            </dd>
          ) : (
            <dd className="mt-0.5 font-medium text-muted-foreground">Not required</dd>
          )}
          {punch.faceMatch !== null ? (
            <dd className="text-muted-foreground">Face match {punch.faceMatch}%</dd>
          ) : null}
        </div>
        {punch.lat !== null && punch.method === "Mobile app" ? (
          <div className="col-span-2 text-muted-foreground">
            GPS {punch.lat.toFixed(5)}, {punch.lng!.toFixed(5)}
          </div>
        ) : null}
      </dl>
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
  const dots =
    record && branch
      ? (
          [
            ["in", "Clock in", record.clockIn],
            ["out", "Clock out", record.clockOut],
          ] as const
        )
          .filter(([, , p]) => p && p.method === "Mobile app" && p.lat !== null)
          .map(([id, label, p]) => ({
            id,
            label: `${label} ${timeOf(p!.at)}`,
            lat: p!.lat!,
            lng: p!.lng!,
            inside: p!.insideGeofence,
          }))
      : [];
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
                <div className="flex items-center gap-2">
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
              {record.status !== "Day off" &&
              record.status !== "Holiday" &&
              record.status !== "Time off" ? (
                <div className="grid gap-3 sm:grid-cols-2">
                  <PunchCard title="Clock in" punch={record.clockIn} record={record} />
                  <PunchCard title="Clock out" punch={record.clockOut} record={record} />
                </div>
              ) : record.clockIn ? (
                <div className="grid gap-3 sm:grid-cols-2">
                  <PunchCard title="Clock in" punch={record.clockIn} record={record} />
                  <PunchCard title="Clock out" punch={record.clockOut} record={record} />
                </div>
              ) : null}
              {dots.length && branch ? (
                <div>
                  <p className="mb-2 text-sm font-semibold">Punch location</p>
                  <GeofenceMap branch={branch} dots={dots} size={300} />
                  <p className="mt-1.5 text-xs text-muted-foreground">
                    {branch.name}, geofence radius {branch.radius} m
                  </p>
                </div>
              ) : null}
              <div>
                <p className="mb-2 text-sm font-semibold">History</p>
                {record.log.length ? (
                  <ul className="space-y-2">
                    {[...record.log].reverse().map((l, i) => (
                      <li key={i} className="rounded-md border px-3 py-2 text-sm">
                        <p className="font-medium">{l.action}</p>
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
              <div className="flex flex-wrap gap-2 border-t pt-4">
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
            {e?.fullName}, {record ? fmtDateDay(record.date) : ""}. The change is logged in the
            record's history.
          </DialogDescription>
        </DialogHeader>
        {record?.scheduleIn ? (
          <p className="rounded-md bg-muted px-3 py-2 text-xs text-muted-foreground">
            Scheduled {record.scheduleIn} to {record.scheduleOut} ({record.shiftName})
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
            Save changes
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

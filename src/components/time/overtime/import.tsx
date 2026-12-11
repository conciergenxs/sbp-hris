/**
 * Talenta's Import overtime request (mass overtime): one row per employee and
 * date, booked before or after the shift on a workday or as a schedule on a
 * day off. Imported requests go to each employee's approval line.
 */
import { useMemo } from "react";
import { CircleCheck } from "lucide-react";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { ImportFlow, type ImportColumn } from "@/components/employees/import-flow";
import { useScope, useSession } from "@/lib/session";
import {
  importOvertime,
  overtimeLeaveDays,
  resolveOvertime,
  shiftOn,
  type Compensation,
  type OvertimeForm,
} from "@/lib/api/time-overtime";
import { overtimeRequests } from "@/mocks/time/overtime";
import { employees, type Employee } from "@/mocks/data/employees";
import { day } from "@/mocks/dates";
import { fmtDuration, num } from "@/lib/format";

const COLUMNS: ImportColumn[] = [
  { key: "employeeId", label: "Employee ID", required: true },
  { key: "date", label: "Date", required: true, hint: "YYYY-MM-DD" },
  { key: "compensation", label: "Type", required: true, hint: "Paid overtime or Overtime leave" },
  { key: "before", label: "OT before (min)", hint: "workday" },
  { key: "breakBefore", label: "Break (OT before)", hint: "minutes" },
  { key: "after", label: "OT after (min)", hint: "workday" },
  { key: "breakAfter", label: "Break (OT after)", hint: "minutes" },
  { key: "scheduleIn", label: "Schedule in", hint: "day off, HH:MM" },
  { key: "scheduleOut", label: "Schedule out", hint: "day off, HH:MM" },
  { key: "breakMinutes", label: "Break (min)", hint: "day off" },
  { key: "notes", label: "Notes", required: true },
];

const n = (v: string) => (v.trim() === "" ? 0 : Number(v));

export function ImportOvertimeSheet({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
}) {
  const scope = useScope();
  const session = useSession();
  const pool = useMemo(
    () => employees.filter((e) => e.active && !e.resignDate && scope.visibleEmployee(e)),
    [scope],
  );
  const byCode = useMemo(() => new Map(pool.map((e) => [e.employeeId, e])), [pool]);

  // A ready-made file from today's data: three good rows and two mistakes.
  const sample = useMemo(() => {
    const find = (want: "work" | "off", from: number) => {
      for (const e of pool.slice(from)) {
        for (let i = 1; i <= 7; i++) {
          const d = day(-i);
          const s = shiftOn(e.id, d);
          if (!s) continue;
          const isWork = s.dayType === "Workday" && s.shift.kind === "work";
          const taken = overtimeRequests.some(
            (r) => r.employeeId === e.id && r.date === d && r.status !== "cancelled",
          );
          if ((want === "work") === isWork && !taken) return { e, d };
        }
      }
      return null;
    };
    const a = find("work", 40);
    const b = find("work", 90);
    const c = find("off", 140);
    const d = find("work", 200);
    const rows: string[][] = [];
    if (a)
      rows.push([
        a.e.employeeId,
        a.d,
        "Paid overtime",
        "",
        "",
        "120",
        "0",
        "",
        "",
        "",
        "Finishing the export batch",
      ]);
    if (b)
      rows.push([
        b.e.employeeId,
        b.d,
        "Overtime leave",
        "60",
        "0",
        "180",
        "0",
        "",
        "",
        "",
        "Month-end stock count",
      ]);
    if (c)
      rows.push([
        c.e.employeeId,
        c.d,
        "Paid overtime",
        "",
        "",
        "",
        "",
        "08:00",
        "14:00",
        "60",
        "Weekend line changeover",
      ]);
    rows.push([
      "BHJ-0999",
      day(-1),
      "Paid overtime",
      "",
      "",
      "120",
      "0",
      "",
      "",
      "",
      "Packing support",
    ]);
    if (d)
      rows.push([d.e.employeeId, d.d, "Overtime leave", "", "", "90", "0", "", "", "", "Extra QC"]);
    return rows;
  }, [pool]);

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-3xl">
        <SheetHeader className="mb-5 text-left">
          <SheetTitle>Import overtime requests</SheetTitle>
          <SheetDescription>
            Record overtime for many people at once. Each request goes to the employee's approval
            line.
          </SheetDescription>
        </SheetHeader>
        <ImportFlow<OvertimeForm>
          templateName="Template_Overtime_Request"
          columns={COLUMNS}
          sampleRows={sample}
          noun={["request", "requests"]}
          previewColumns={[
            { key: "employeeId", label: "Employee ID" },
            { key: "date", label: "Date" },
            { key: "compensation", label: "Type" },
            { key: "notes", label: "Notes" },
          ]}
          templateNote={
            <p className="mt-1 text-sm text-muted-foreground">
              On a workday fill OT before and/or OT after (minutes, with their breaks). On a day off
              or holiday fill Schedule in and Schedule out. Overtime leave needs at least 4 hours.
            </p>
          }
          check={(v, all) => {
            const errors: string[] = [];
            const e: Employee | undefined = byCode.get(v.employeeId);
            if (!e)
              errors.push(`No active employee ${v.employeeId || "(empty)"} in your companies.`);
            if (!/^\d{4}-\d{2}-\d{2}$/.test(v.date)) errors.push("Date must be YYYY-MM-DD.");
            const comp = v.compensation as Compensation;
            if (comp !== "Paid overtime" && comp !== "Overtime leave")
              errors.push('Type must be "Paid overtime" or "Overtime leave".');
            if (!v.notes) errors.push("Add the notes (the reason).");
            const nums = ["before", "breakBefore", "after", "breakAfter", "breakMinutes"];
            if (nums.some((k) => Number.isNaN(n(v[k] ?? ""))))
              errors.push("Minutes must be whole numbers.");
            if (errors.length || !e) return { errors };
            const dupInFile = all.filter(
              (x) => x.employeeId === v.employeeId && x.date === v.date,
            ).length;
            if (dupInFile > 1) errors.push("The same employee and date appear twice in the file.");
            if (
              overtimeRequests.some(
                (r) =>
                  r.employeeId === e.id &&
                  r.date === v.date &&
                  (r.status === "pending" || r.status === "approved"),
              )
            )
              errors.push("Already has overtime on this date.");
            const form: OvertimeForm = {
              employeeId: e.id,
              date: v.date,
              compensation: comp,
              reason: v.notes,
              before: n(v.before ?? ""),
              breakBefore: n(v.breakBefore ?? ""),
              after: n(v.after ?? ""),
              breakAfter: n(v.breakAfter ?? ""),
              scheduleIn: v.scheduleIn ?? "",
              scheduleOut: v.scheduleOut ?? "",
              breakMinutes: n(v.breakMinutes ?? ""),
              attachmentName: null,
            };
            const r = resolveOvertime(form);
            if (!r) errors.push("No schedule found for that date.");
            else {
              const workday = r.dayType === "Workday";
              if (workday && !form.before && !form.after)
                errors.push("A workday needs OT before or OT after.");
              if (!workday && (!form.scheduleIn || !form.scheduleOut))
                errors.push(`${r.dayType}: fill Schedule in and Schedule out.`);
              if (r.minutes && r.minutes < 30) errors.push("Overtime must be at least 30 minutes.");
              if (comp === "Overtime leave" && overtimeLeaveDays(r.minutes) === 0)
                errors.push(
                  `Overtime leave needs at least 4 hours (this is ${fmtDuration(r.minutes)}).`,
                );
            }
            return { errors, parsed: form };
          }}
          submitLabel={(k) => `Import ${num(k)} ${k === 1 ? "request" : "requests"}`}
          successMessage={(k) =>
            `${num(k)} overtime ${k === 1 ? "request" : "requests"} sent for approval`
          }
          onSubmit={async (items) => (await importOvertime(items, session.employee.id)).length}
          renderDone={(k, reset) => (
            <div className="rounded-xl border bg-card p-8 text-center">
              <CircleCheck className="mx-auto h-10 w-10 text-success" />
              <p className="mt-3 text-lg font-semibold">
                {num(k)} overtime {k === 1 ? "request" : "requests"} imported
              </p>
              <p className="mt-1 text-sm text-muted-foreground">
                They wait for each employee's approver in Overtime requests.
              </p>
              <div className="mt-5 flex justify-center gap-2">
                <Button variant="outline" onClick={reset}>
                  Import another file
                </Button>
                <Button onClick={() => onOpenChange(false)}>Done</Button>
              </div>
            </div>
          )}
        />
      </SheetContent>
    </Sheet>
  );
}

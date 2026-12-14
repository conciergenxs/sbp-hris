/**
 * Schedules › Schedule: one row per employee with the schedule they follow
 * and this week's shifts at a glance. Open a row to change their schedule
 * pattern or a single day's shift, and to see the history. Tick rows to
 * change many at once.
 */
import { useEffect, useMemo, useState } from "react";
import { CalendarClock, CalendarDays, Eye, Loader2, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { DataTable, type Column } from "@/components/app/data-table";
import { EmployeeCell } from "@/components/app/person";
import { StatusBadge } from "@/components/app/status-badge";
import { companyColumn, employeeCompanyFilter } from "@/components/app/company";
import { SheetActions } from "@/components/app/sheet-actions";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Sheet, SheetContent } from "@/components/ui/sheet";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { DateField, ShiftChip } from "@/components/time/shared";
import { DetailBody, DetailHeader, Section } from "@/components/time/detail-sheet";
import { EmployeeMultiPicker } from "@/components/employees/employee-multi-picker";
import { useApi, useMutation } from "@/lib/use-api";
import { useScope, useSession } from "@/lib/session";
import { assignCustomShift, assignShift, shiftByCode, shiftOn, toMin } from "@/lib/api/time";
import { Input } from "@/components/ui/input";
import {
  assignSchedulePattern,
  listScheduleIndex,
  removeFutureSchedule,
  scheduleHistory,
  type ScheduleIndexRow,
} from "@/lib/api/time-scheduler";
import { departments } from "@/mocks/data/company";
import { employeeById, SCHEDULES, type ScheduleId } from "@/mocks/data/employees";
import { positionName } from "@/mocks/employees/labels";
import { scheduleName } from "@/mocks/time/schedule-history";
import { shifts } from "@/mocks/time/shifts";
import { addDays, day, parseYmd, ymd } from "@/mocks/dates";
import { fmtDate, fmtDateDay, fmtDayMonth, num } from "@/lib/format";
import { cn } from "@/lib/utils";

const DOW = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const shiftOptions = () => shifts.filter((s) => s.active && s.kind !== "holiday" && !s.custom);

/** Picks "Custom hours…" in a shift dropdown. */
const CUSTOM = "__custom";

/** The shift dropdown, plus "Custom hours…" for times typed in by hand. */
function ShiftSelect({
  value,
  onChange,
  placeholder,
  className,
}: {
  value: string;
  onChange: (code: string) => void;
  placeholder?: string;
  className?: string;
}) {
  const current = value ? shiftByCode(value) : undefined;
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger className={className}>
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent>
        {shiftOptions().map((x) => (
          <SelectItem key={x.code} value={x.code}>
            {x.name}
            {x.kind === "work" ? `, ${x.start}–${x.end}` : ""}
          </SelectItem>
        ))}
        {current?.custom ? (
          <SelectItem value={current.code}>
            Custom, {current.start}–{current.end}
          </SelectItem>
        ) : null}
        <SelectItem value={CUSTOM}>Custom hours…</SelectItem>
      </SelectContent>
    </Select>
  );
}

/** From and to times; a "to" earlier than "from" ends the next day. */
function CustomHours({
  start,
  end,
  onStart,
  onEnd,
}: {
  start: string;
  end: string;
  onStart: (v: string) => void;
  onEnd: (v: string) => void;
}) {
  const overnight = !!start && !!end && toMin(end) <= toMin(start);
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Input
        type="time"
        value={start}
        onChange={(ev) => onStart(ev.target.value)}
        aria-label="From"
        className="h-9 w-28"
      />
      <span className="text-sm text-muted-foreground">to</span>
      <Input
        type="time"
        value={end}
        onChange={(ev) => onEnd(ev.target.value)}
        aria-label="To"
        className="h-9 w-28"
      />
      {overnight ? <span className="text-[13px] text-muted-foreground">next day</span> : null}
    </div>
  );
}

/** Monday to Sunday of the current week. */
function thisWeek(): string[] {
  const t = parseYmd(day(0));
  const monday = addDays(t, -((t.getDay() + 6) % 7));
  return Array.from({ length: 7 }, (_, i) => ymd(addDays(monday, i)));
}

/** Seven small day cells: the shift's colour, or grey for a day off. */
function WeekStrip({ employeeId }: { employeeId: string }) {
  const e = employeeById(employeeId);
  if (!e) return null;
  const today = day(0);
  return (
    <span className="inline-flex gap-1">
      {thisWeek().map((d, i) => {
        const s = shiftOn(e, d);
        const off = s.kind !== "work";
        return (
          <Tooltip key={d}>
            <TooltipTrigger asChild>
              <span
                className={cn(
                  "flex h-9 w-9 flex-col items-center justify-center rounded-md border text-[10px] leading-tight",
                  d === today && "ring-2 ring-primary/50",
                  off ? "bg-muted/60 text-muted-foreground" : "bg-card",
                )}
              >
                <span className="font-medium">{DOW[i]!.slice(0, 2)}</span>
                {off ? (
                  <span>{s.kind === "holiday" ? "Hol" : "Off"}</span>
                ) : (
                  <span
                    className="mt-0.5 h-1.5 w-4 rounded-full"
                    style={{ backgroundColor: s.color }}
                  />
                )}
              </span>
            </TooltipTrigger>
            <TooltipContent side="top" className="text-[13px]">
              {fmtDateDay(d)}: {off ? s.name : `${s.name}, ${s.start}–${s.end}`}
            </TooltipContent>
          </Tooltip>
        );
      })}
    </span>
  );
}

export function ScheduleIndexView({
  pickOpen,
  onPickOpenChange,
}: {
  pickOpen?: boolean;
  onPickOpenChange?: (o: boolean) => void;
}) {
  const scope = useScope();
  const session = useSession();
  const canEdit = session.role.key === "super-admin" || session.role.key === "hr-admin";
  const { data, loading } = useApi(listScheduleIndex, []);
  const [assign, setAssign] = useState<{ ids: string[]; clear?: () => void } | null>(null);
  const [setShift, setSetShift] = useState<{ ids: string[]; clear?: () => void } | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);

  const rows = useMemo(
    () =>
      data?.filter((r) => {
        const e = employeeById(r.employeeId);
        return e ? scope.visibleEmployee(e) : false;
      }),
    [data, scope],
  );

  const columns: Column<ScheduleIndexRow>[] = [
    {
      key: "employee",
      header: "Employee",
      cell: (r) => <EmployeeCell employeeId={r.employeeId} link={false} />,
      sort: (r) => employeeById(r.employeeId)?.fullName,
      csv: (r) => employeeById(r.employeeId)?.fullName,
      className: "max-w-[15rem]",
    },
    companyColumn((r) => employeeById(r.employeeId)?.entityId),
    {
      key: "schedule",
      header: "Schedule",
      icon: CalendarClock,
      // One line: the schedule, plus a marker when a change is already booked.
      // "Since" and the booked change's details are in the drawer.
      cell: (r) => (
        <span className="inline-flex max-w-[16rem] items-center gap-2">
          <span className="truncate" title={`Since ${fmtDate(r.effectiveDate)}`}>
            {scheduleName(r.scheduleId)}
          </span>
          {r.future ? (
            <span
              className="shrink-0 whitespace-nowrap rounded-full bg-info-soft px-2 py-0.5 text-[11.5px] font-medium text-info"
              title={`${scheduleName(r.future.scheduleId)} from ${fmtDate(r.future.effectiveDate)}`}
            >
              Changes {fmtDayMonth(r.future.effectiveDate)}
            </span>
          ) : null}
        </span>
      ),
      sort: (r) => scheduleName(r.scheduleId),
      csv: (r) => scheduleName(r.scheduleId),
    },
    {
      key: "week",
      header: "This week",
      icon: CalendarDays,
      cell: (r) => <WeekStrip employeeId={r.employeeId} />,
      csv: (r) => {
        const e = employeeById(r.employeeId);
        return e
          ? thisWeek()
              .map((d) => shiftOn(e, d).name)
              .join(", ")
          : "";
      },
    },
  ];

  return (
    <>
      <div>
        <DataTable
          layout="detached"
          rows={rows}
          loading={loading}
          columns={columns}
          rowKey={(r) => r.employeeId}
          searchText={(r) =>
            `${employeeById(r.employeeId)?.fullName} ${employeeById(r.employeeId)?.employeeId}`
          }
          searchPlaceholder="Search employees"
          filters={[
            ...employeeCompanyFilter(scope.entityIds),
            {
              key: "schedule",
              label: "Schedules",
              options: SCHEDULES.map((s) => ({ value: s.id, label: s.name })),
              match: (r, v) => r.scheduleId === v,
            },
            {
              key: "dept",
              label: "Departments",
              options: departments.map((d) => ({ value: d.id, label: d.name })),
              match: (r, v) => r.departmentId === v,
            },
          ]}
          onRowClick={(r) => setOpenId(r.employeeId)}
          selectable={canEdit}
          bulkActions={(sel, clear) => (
            <>
              {sel.length === 1 ? (
                <Button size="sm" variant="outline" onClick={() => setOpenId(sel[0]!.employeeId)}>
                  <Eye /> View schedule
                </Button>
              ) : null}
              <Button
                size="sm"
                variant="outline"
                onClick={() => setAssign({ ids: sel.map((r) => r.employeeId), clear })}
              >
                <CalendarClock /> Change schedule
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => setSetShift({ ids: sel.map((r) => r.employeeId), clear })}
              >
                <CalendarDays /> Set shift
              </Button>
            </>
          )}
          exportName="schedules"
          initialSort={{ key: "employee", dir: "asc" }}
        />
      </div>

      <EmployeeSchedule
        employeeId={openId}
        canEdit={canEdit}
        onClose={() => setOpenId(null)}
        onChangeSchedule={(id) => setAssign({ ids: [id] })}
      />
      <AssignScheduleDialog target={assign} onClose={() => setAssign(null)} />
      <SetShiftDialog target={setShift} onClose={() => setSetShift(null)} />
      {onPickOpenChange ? (
        <PickThenAssign
          open={!!pickOpen}
          onOpenChange={onPickOpenChange}
          onPicked={(ids) => setAssign({ ids })}
        />
      ) : null}
    </>
  );
}

/** The header's "Change schedule": pick the employees, then the schedule. */
function PickThenAssign({
  open,
  onOpenChange,
  onPicked,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  onPicked: (ids: string[]) => void;
}) {
  return (
    <EmployeeMultiPicker
      open={open}
      onOpenChange={onOpenChange}
      value={[]}
      title="Change schedule"
      description="Pick the employees, then the schedule they follow."
      onChange={(ids) => {
        if (ids.length) onPicked(ids);
      }}
    />
  );
}

/** One employee: their schedule pattern, the next two weeks day by day, and the history. */
function EmployeeSchedule({
  employeeId,
  canEdit,
  onClose,
  onChangeSchedule,
}: {
  employeeId: string | null;
  canEdit: boolean;
  onClose: () => void;
  onChangeSchedule: (id: string) => void;
}) {
  const session = useSession();
  const e = employeeById(employeeId);
  const { data } = useApi(
    () => (employeeId ? scheduleHistory(employeeId) : Promise.resolve([])),
    [employeeId],
  );
  const remove = useMutation(removeFutureSchedule);
  const assign = useMutation(assignShift);
  const assignCustom = useMutation(assignCustomShift);
  /** The day whose custom hours are being typed in, with the draft times. */
  const [custom, setCustom] = useState<{ date: string; start: string; end: string } | null>(null);
  useEffect(() => setCustom(null), [employeeId]);
  const currentId = data?.find((a) => a.effectiveDate <= day(0))?.id;
  const future = data?.filter((a) => a.effectiveDate > day(0)) ?? [];
  const days = Array.from({ length: 14 }, (_, i) => day(i));
  return (
    <Sheet open={!!employeeId} onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="flex w-full flex-col gap-0 p-0 sm:max-w-xl">
        {e ? (
          <>
            <DetailHeader
              employeeId={e.id}
              badges={
                <span className="text-[13px] text-muted-foreground">
                  {positionName(e.positionId)}
                </span>
              }
            />
            <DetailBody>
              <Section title="Schedule">
                <div className="rounded-lg border px-4 py-3">
                  <p className="text-sm font-medium">{scheduleName(e.scheduleId)}</p>
                  <p className="mt-0.5 text-[13px] text-muted-foreground">
                    {data?.find((a) => a.id === currentId)
                      ? `Since ${fmtDate(data.find((a) => a.id === currentId)!.effectiveDate)}`
                      : ""}
                  </p>
                  {future.map((a) => (
                    <div
                      key={a.id}
                      className="mt-2 flex items-center justify-between gap-2 border-t pt-2 text-[13px]"
                    >
                      <span>
                        <StatusBadge tone="info">Next</StatusBadge> {scheduleName(a.scheduleId)}{" "}
                        from {fmtDate(a.effectiveDate)}
                      </span>
                      {canEdit ? (
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7 text-muted-foreground hover:text-danger"
                          aria-label="Remove the next schedule"
                          disabled={remove.pending}
                          onClick={() =>
                            remove
                              .run(a.id)
                              .then(() => toast.success("Next schedule removed"))
                              .catch((err: unknown) =>
                                toast.error(err instanceof Error ? err.message : "Failed"),
                              )
                          }
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      ) : null}
                    </div>
                  ))}
                </div>
              </Section>

              <Section title="Next two weeks">
                <ul className="divide-y rounded-lg border">
                  {days.map((d) => {
                    const s = shiftOn(e, d);
                    const sc = shiftByCode(s.code);
                    return (
                      <li key={d} className="px-4 py-2">
                        <div className="flex items-center gap-3">
                          <span className="w-28 shrink-0 text-sm tabular">
                            {d === day(0) ? "Today" : fmtDateDay(d).replace(/ \d{4}$/, "")}
                          </span>
                          {canEdit && s.kind !== "holiday" ? (
                            <ShiftSelect
                              value={s.code}
                              className="h-9 flex-1 text-sm"
                              onChange={(code) =>
                                code === CUSTOM
                                  ? setCustom({
                                      date: d,
                                      start: sc?.custom ? sc.start : "09:00",
                                      end: sc?.custom ? sc.end : "17:00",
                                    })
                                  : assign
                                      .run([e.id], [d], code, session.employee.id)
                                      .then(() => toast.success(`Shift changed for ${fmtDate(d)}`))
                                      .catch((err: unknown) =>
                                        toast.error(err instanceof Error ? err.message : "Failed"),
                                      )
                              }
                            />
                          ) : (
                            <span className="min-w-0 flex-1">
                              <ShiftChip code={s.code} />
                            </span>
                          )}
                        </div>
                        {custom?.date === d ? (
                          <div className="mt-2 flex flex-wrap items-center gap-2 pl-[124px]">
                            <CustomHours
                              start={custom.start}
                              end={custom.end}
                              onStart={(v) => setCustom({ ...custom, start: v })}
                              onEnd={(v) => setCustom({ ...custom, end: v })}
                            />
                            <div className="ml-auto flex gap-2">
                              <Button variant="ghost" size="sm" onClick={() => setCustom(null)}>
                                Cancel
                              </Button>
                              <Button
                                size="sm"
                                disabled={assignCustom.pending}
                                onClick={() =>
                                  assignCustom
                                    .run([e.id], [d], custom.start, custom.end, session.employee.id)
                                    .then(() => {
                                      toast.success(
                                        `${custom.start}–${custom.end} set for ${fmtDate(d)}`,
                                      );
                                      setCustom(null);
                                    })
                                    .catch((err: unknown) =>
                                      toast.error(err instanceof Error ? err.message : "Failed"),
                                    )
                                }
                              >
                                Save
                              </Button>
                            </div>
                          </div>
                        ) : null}
                      </li>
                    );
                  })}
                </ul>
              </Section>

              {data && data.length ? (
                <Section title="History">
                  <ul className="space-y-3">
                    {data.map((a) => (
                      <li key={a.id} className="text-sm">
                        <p>
                          {scheduleName(a.scheduleId)}{" "}
                          {a.id === currentId ? (
                            <StatusBadge tone="success">Current</StatusBadge>
                          ) : a.effectiveDate > day(0) ? (
                            <StatusBadge tone="info">Next</StatusBadge>
                          ) : null}
                        </p>
                        <p className="text-[13px] text-muted-foreground">
                          From {fmtDate(a.effectiveDate)}, set by{" "}
                          {employeeById(a.assignedById)?.fullName ?? "HR"}
                          {a.note ? `. ${a.note}` : ""}
                        </p>
                      </li>
                    ))}
                  </ul>
                </Section>
              ) : null}
            </DetailBody>
            {canEdit ? (
              <SheetActions>
                <Button onClick={() => onChangeSchedule(e.id)}>
                  <CalendarClock /> Change schedule
                </Button>
              </SheetActions>
            ) : null}
          </>
        ) : null}
      </SheetContent>
    </Sheet>
  );
}

/** Set one shift for the ticked employees over a range of days. */
function SetShiftDialog({
  target,
  onClose,
}: {
  target: { ids: string[]; clear?: () => void } | null;
  onClose: () => void;
}) {
  const session = useSession();
  const m = useMutation(assignShift);
  const mc = useMutation(assignCustomShift);
  const [code, setCode] = useState("");
  const [start, setStart] = useState("09:00");
  const [end, setEnd] = useState("17:00");
  const [from, setFrom] = useState(day(1));
  const [to, setTo] = useState(day(1));
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!target) return;
    setCode("");
    setStart("09:00");
    setEnd("17:00");
    setFrom(day(1));
    setTo(day(1));
    setError(null);
  }, [target]);
  const submit = async () => {
    if (!target) return;
    if (!code) return setError("Pick a shift.");
    if (to < from) return setError("The end date is before the start date.");
    const dates: string[] = [];
    for (let d = parseYmd(from); ymd(d) <= to; d = addDays(d, 1)) dates.push(ymd(d));
    try {
      const n =
        code === CUSTOM
          ? await mc.run(target.ids, dates, start, end, session.employee.id)
          : await m.run(target.ids, dates, code, session.employee.id);
      toast.success(`${num(n)} ${n === 1 ? "day" : "days"} updated`);
      target.clear?.();
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong");
    }
  };
  return (
    <Dialog open={!!target} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Set shift</DialogTitle>
          <DialogDescription>
            For {num(target?.ids.length ?? 0)} {target?.ids.length === 1 ? "employee" : "employees"}
            . Only these days change; the schedule stays.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label>Shift</Label>
            <ShiftSelect value={code} onChange={setCode} placeholder="Select shift" />
            {code === CUSTOM ? (
              <div className="pt-1">
                <CustomHours start={start} end={end} onStart={setStart} onEnd={setEnd} />
              </div>
            ) : null}
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>From</Label>
              <DateField value={from} onChange={setFrom} min={day(0)} />
            </div>
            <div className="space-y-1.5">
              <Label>To</Label>
              <DateField value={to} onChange={setTo} min={from} />
            </div>
          </div>
          {error ? <p className="text-sm text-danger">{error}</p> : null}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={m.pending || mc.pending}>
            {m.pending || mc.pending ? <Loader2 className="animate-spin" /> : null}
            Set shift
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function AssignScheduleDialog({
  target,
  onClose,
}: {
  target: { ids: string[]; clear?: () => void } | null;
  onClose: () => void;
}) {
  const session = useSession();
  const m = useMutation(assignSchedulePattern);
  const [scheduleId, setScheduleId] = useState<ScheduleId | "">("");
  const [date, setDate] = useState(day(0));
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!target) return;
    const one = target.ids.length === 1 ? employeeById(target.ids[0]) : undefined;
    setScheduleId(one ? (SCHEDULES.find((s) => s.id !== one.scheduleId)?.id ?? "") : "");
    setDate(day(0));
    setNote("");
    setError(null);
  }, [target]);
  const one = target?.ids.length === 1 ? employeeById(target.ids[0]) : undefined;
  const later = date > day(0);

  const submit = async () => {
    if (!target) return;
    if (!scheduleId) return setError("Pick a schedule.");
    try {
      const n = await m.run(target.ids, scheduleId, date, session.employee.id, note);
      toast.success(
        later
          ? `${scheduleName(scheduleId)} set for ${num(n)} ${n === 1 ? "employee" : "employees"} from ${fmtDate(date)}`
          : `${num(n)} ${n === 1 ? "employee" : "employees"} now on ${scheduleName(scheduleId)}`,
      );
      target.clear?.();
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong");
    }
  };

  return (
    <Dialog open={!!target} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Change schedule</DialogTitle>
          <DialogDescription>
            {one
              ? `${one.fullName} is on ${scheduleName(one.scheduleId)} today.`
              : `For ${num(target?.ids.length ?? 0)} employees.`}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label>Schedule pattern</Label>
            <Select value={scheduleId} onValueChange={(v) => setScheduleId(v as ScheduleId)}>
              <SelectTrigger>
                <SelectValue placeholder="Select schedule" />
              </SelectTrigger>
              <SelectContent>
                {SCHEDULES.map((s) => (
                  <SelectItem key={s.id} value={s.id}>
                    {s.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label>Effective date</Label>
            <DateField value={date} onChange={setDate} min={day(0)} />
            <p className="text-[13px] text-muted-foreground">
              {later
                ? "Saved as a future schedule. Until then they keep today's pattern."
                : "Applies from today. Days you changed by hand stay as they are."}
            </p>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="sch-note">Note (optional)</Label>
            <Textarea
              id="sch-note"
              rows={2}
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </div>
          {error ? <p className="text-sm text-danger">{error}</p> : null}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={m.pending}>
            {m.pending ? <Loader2 className="animate-spin" /> : null}
            Save schedule
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

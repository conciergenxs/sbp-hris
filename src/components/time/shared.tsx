import { useMemo, useState, type ReactNode } from "react";
import {
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronsUpDown,
  CalendarDays,
  CircleCheck,
  CircleX,
  Clock3,
  Loader2,
  MoreHorizontal,
  type LucideIcon,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Segmented } from "@/components/app/page";
import { Label } from "@/components/ui/label";
import { StatusBadge, type Tone } from "@/components/app/status-badge";
import { PersonAvatar } from "@/components/app/person";
import { cn } from "@/lib/utils";
import { fmtDate, fmtDateDay, fmtDateTime, fmtMonth } from "@/lib/format";
import { useScope } from "@/lib/session";
import { employees, employeeById, type Employee } from "@/mocks/data/employees";
import { addDays, monthKey, parseYmd, ymd, day } from "@/mocks/dates";
import { shiftByCode, type AttStatus } from "@/lib/api/time";
import type { InboxStatus, InboxStep } from "@/mocks/inbox";
import { titleNode } from "@/lib/title-case";

/**
 * A shift on one line: a colour dot, the shift name and its hours. Codes stay
 * in the data only (SBP's real shift codes aren't known yet). Small chips (the
 * roster grid) show just the dot and hours. Day off and holiday read as muted words.
 */
export function ShiftChip({
  code,
  className,
  showTime = true,
  small,
}: {
  code: string;
  className?: string;
  showTime?: boolean;
  small?: boolean;
}) {
  const s = shiftByCode(code);
  const title = s ? `${s.name}${s.kind === "work" ? `, ${s.start}–${s.end}` : ""}` : code;
  if (s && s.kind !== "work") {
    return (
      <span
        className={cn(
          "whitespace-nowrap text-muted-foreground",
          small ? "text-xs" : "text-sm",
          className,
        )}
        title={title}
      >
        {s.kind === "holiday" ? "Holiday" : "Off"}
      </span>
    );
  }
  const color = s?.color ?? "#8A7B86";
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 whitespace-nowrap",
        small ? "text-xs" : "text-sm",
        className,
      )}
      title={title}
    >
      <span
        aria-hidden
        className={cn("shrink-0 rounded-full", small ? "h-2 w-2" : "h-2.5 w-2.5")}
        style={{ backgroundColor: color }}
      />
      {small && showTime && s ? (
        <span className="tabular">
          {s.start}–{s.end}
        </span>
      ) : (
        <>
          <span>{s?.name ?? code}</span>
          {showTime && s ? (
            <span className="text-muted-foreground tabular">
              {s.start}–{s.end}
            </span>
          ) : null}
        </>
      )}
    </span>
  );
}

/** Only exceptions get a badge; normal states read as plain text. */
const ATT_BADGE: Partial<Record<AttStatus, Tone>> = {
  Late: "warning",
  "Early out": "warning",
  "No clock out": "danger",
  Absent: "danger",
  Rejected: "danger",
};

/** An attendance status, always as a badge so a column reads the same top to bottom. */
export function AttendanceBadge({ status, suffix }: { status: AttStatus; suffix?: string }) {
  const tone = ATT_BADGE[status] ?? (status === "On time" ? "success" : "neutral");
  return <StatusBadge tone={tone}>{suffix ? `${status} (${suffix})` : status}</StatusBadge>;
}

export function requestStatusLabel(status: InboxStatus): string {
  return { pending: "Pending", approved: "Approved", rejected: "Rejected", cancelled: "Cancelled" }[
    status
  ];
}

/**
 * One label for anything still waiting, whichever step it's on. Who it waits
 * for is in the detail's Approval section.
 */
export function pendingLabel(_steps?: InboxStep[]): string {
  return "Waiting for approval";
}

/** Every request status is a badge: waiting (warning), approved, rejected, cancelled. */
export function RequestBadge({ status, steps }: { status: InboxStatus; steps?: InboxStep[] }) {
  if (status === "pending")
    return (
      <StatusBadge tone="warning" dot>
        {pendingLabel(steps)}
      </StatusBadge>
    );
  if (status === "rejected") return <StatusBadge tone="danger">Rejected</StatusBadge>;
  if (status === "approved") return <StatusBadge tone="success">Approved</StatusBadge>;
  return <StatusBadge tone="neutral">{requestStatusLabel(status)}</StatusBadge>;
}

/** One primary action plus a ⋯ menu for the rest, for page headers. */
export function HeaderActions({
  primary,
  more,
}: {
  primary: { label: string; icon?: LucideIcon; onClick: () => void };
  more?: { label: string; icon?: LucideIcon; onClick: () => void }[];
}) {
  const P = primary.icon;
  return (
    <div className="flex items-center gap-2">
      {more?.length ? (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="outline" size="icon" aria-label="More actions">
              <MoreHorizontal />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="min-w-[12rem]">
            {more.map((m) => {
              const I = m.icon;
              return (
                <DropdownMenuItem key={m.label} onSelect={m.onClick}>
                  {I ? <I className="text-muted-foreground" /> : null}
                  {titleNode(m.label)}
                </DropdownMenuItem>
              );
            })}
          </DropdownMenuContent>
        </DropdownMenu>
      ) : null}
      <Button onClick={primary.onClick}>
        {P ? <P /> : null}
        {titleNode(primary.label)}
      </Button>
    </div>
  );
}

export type Queue = "review" | "approved" | "rejected" | "all";

/**
 * Splits a request list into a "To review" queue and history. Opens on the queue
 * when something is waiting, so the next step is the first thing on screen.
 */
export function useQueue<T extends { status: InboxStatus }>(rows: T[], ready: boolean) {
  const pending = rows.filter((r) => r.status === "pending").length;
  const [queue, setQueue] = useState<Queue | null>(null);
  const effective: Queue = queue ?? (ready && pending === 0 ? "all" : "review");
  const filtered = useMemo(
    () =>
      effective === "all"
        ? rows
        : rows.filter((r) =>
            effective === "review" ? r.status === "pending" : r.status === effective,
          ),
    [rows, effective],
  );
  return { queue: effective, setQueue, rows: filtered, pending };
}

export function QueueToggle({
  value,
  onChange,
  pending,
  className,
}: {
  value: Queue;
  onChange: (q: Queue) => void;
  pending: number;
  className?: string;
}) {
  return (
    <Segmented
      variant="pill"
      value={value}
      onChange={onChange}
      className={className}
      options={[
        { value: "review", label: "To review", count: pending },
        { value: "approved", label: "Approved" },
        { value: "rejected", label: "Rejected" },
        { value: "all", label: "All" },
      ]}
    />
  );
}

/** The one row action on request tables: opens the detail sheet to decide. */
/**
 * The row action in a table: one small outline button, "Review" when the
 * viewer can act and "Details" otherwise, so a column never mixes styles.
 */
export function ReviewButton({
  onClick,
  label = "Review",
}: {
  onClick: () => void;
  label?: string;
}) {
  return (
    <Button
      size="sm"
      variant="outline"
      className="h-7"
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
    >
      {titleNode(label)}
    </Button>
  );
}

export function ApprovalTimeline({
  steps,
  submittedAt,
  submittedBy,
}: {
  steps: InboxStep[];
  submittedAt: string;
  submittedBy?: string;
}) {
  return (
    // Newest at the top: the submission sits at the bottom.
    <ol className="flex flex-col-reverse gap-3">
      <li className="flex gap-3">
        <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-secondary text-plum">
          <Clock3 className="h-3.5 w-3.5" />
        </span>
        <div className="text-sm">
          <p className="font-medium">Submitted{submittedBy ? ` by ${submittedBy}` : ""}</p>
          <p className="text-xs text-muted-foreground">{fmtDateTime(submittedAt)}</p>
        </div>
      </li>
      {steps.map((s, i) => {
        const who = employeeById(s.approverId);
        const icon =
          s.status === "approved" ? (
            <CircleCheck className="h-3.5 w-3.5" />
          ) : s.status === "rejected" ? (
            <CircleX className="h-3.5 w-3.5" />
          ) : (
            <span className="text-[11px] font-semibold">{i + 1}</span>
          );
        return (
          <li key={i} className="flex gap-3">
            <span
              className={cn(
                "mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full",
                s.status === "approved" && "bg-success-soft text-success",
                s.status === "rejected" && "bg-danger-soft text-danger",
                (s.status === "waiting" || s.status === "pending") &&
                  "bg-muted text-muted-foreground",
                s.status === "cancelled" && "bg-muted text-muted-foreground",
              )}
            >
              {icon}
            </span>
            <div className="min-w-0 text-sm">
              <p className="font-medium">
                {who?.fullName ?? "Approver"}{" "}
                <span className="font-normal text-muted-foreground">
                  {i === steps.length - 1 && steps.length > 1
                    ? "(HR)"
                    : steps.length > 1
                      ? "(manager)"
                      : "(HR)"}
                </span>
              </p>
              <p className="text-xs text-muted-foreground">
                {s.status === "waiting"
                  ? "Waiting"
                  : s.status === "approved"
                    ? "Approved"
                    : s.status === "rejected"
                      ? "Rejected"
                      : "Cancelled"}
                {s.actedAt ? `, ${fmtDateTime(s.actedAt)}` : ""}
              </p>
              {s.note ? (
                <p className="mt-1 rounded-md bg-muted px-2.5 py-1.5 text-xs text-foreground">
                  {s.note}
                </p>
              ) : null}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

/** Date button with a calendar popover and previous/next day arrows. */
export function DateStepper({
  value,
  onChange,
  min,
  max,
}: {
  value: string;
  onChange: (d: string) => void;
  min?: string;
  max?: string;
}) {
  const [open, setOpen] = useState(false);
  const step = (n: number) => {
    const next = ymd(addDays(parseYmd(value), n));
    if ((min && next < min) || (max && next > max)) return;
    onChange(next);
  };
  return (
    <div className="inline-flex items-center rounded-md border bg-card shadow-sm">
      <Button
        variant="ghost"
        size="icon"
        className="h-9 w-9 rounded-r-none"
        onClick={() => step(-1)}
        disabled={!!min && value <= min}
        aria-label="Previous day"
      >
        <ChevronLeft />
      </Button>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <button
            type="button"
            aria-label="Pick a date"
            className="inline-flex h-9 min-w-[12.5rem] cursor-pointer items-center gap-2 border-x px-3 text-sm font-medium hover:bg-accent data-[state=open]:bg-accent"
          >
            <CalendarDays className="h-4 w-4 text-muted-foreground" />
            <span className="flex-1 text-left">
              {value === day(0) ? `Today, ${fmtDate(value)}` : fmtDateDay(value)}
            </span>
            <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" />
          </button>
        </PopoverTrigger>
        <PopoverContent className="w-auto p-0" align="start">
          <Calendar
            mode="single"
            captionLayout="dropdown"
            startMonth={min ? parseYmd(min) : undefined}
            endMonth={max ? parseYmd(max) : undefined}
            selected={parseYmd(value)}
            defaultMonth={parseYmd(value)}
            onSelect={(d) => {
              if (!d) return;
              onChange(ymd(d));
              setOpen(false);
            }}
            disabled={(d) => (!!min && ymd(d) < min) || (!!max && ymd(d) > max)}
          />
          <div className="flex items-center justify-between border-t px-3 py-2">
            <span className="text-xs text-muted-foreground">Pick a day, or jump to</span>
            <Button
              size="sm"
              variant="ghost"
              className="h-7 text-xs"
              disabled={value === day(0)}
              onClick={() => {
                onChange(day(0));
                setOpen(false);
              }}
            >
              Today
            </Button>
          </div>
        </PopoverContent>
      </Popover>
      <Button
        variant="ghost"
        size="icon"
        className="h-9 w-9 rounded-l-none"
        onClick={() => step(1)}
        disabled={!!max && value >= max}
        aria-label="Next day"
      >
        <ChevronRight />
      </Button>
    </div>
  );
}

/** Plain date field with a calendar popover. */
export function DateField({
  value,
  onChange,
  min,
  max,
  id,
  placeholder = "Pick a date",
}: {
  value: string;
  onChange: (d: string) => void;
  min?: string;
  max?: string;
  id?: string;
  placeholder?: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          id={id}
          variant="outline"
          className={cn("w-full justify-start font-normal", !value && "text-muted-foreground")}
        >
          <CalendarDays className="text-muted-foreground" />
          {value ? fmtDateDay(value) : placeholder}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-auto p-0" align="start">
        <Calendar
          mode="single"
          selected={value ? parseYmd(value) : undefined}
          defaultMonth={value ? parseYmd(value) : undefined}
          onSelect={(d) => {
            if (!d) return;
            onChange(ymd(d));
            setOpen(false);
          }}
          disabled={(d) => (!!min && ymd(d) < min) || (!!max && ymd(d) > max)}
        />
      </PopoverContent>
    </Popover>
  );
}

export function MonthSelect({
  value,
  onChange,
  back = 5,
  forward = 0,
  className,
}: {
  value: string;
  onChange: (m: string) => void;
  back?: number;
  forward?: number;
  className?: string;
}) {
  const options = useMemo(() => {
    const out: string[] = [];
    for (let i = forward; i >= -back; i--) out.push(monthKey(i));
    return out;
  }, [back, forward]);
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger className={cn("h-9 w-[11rem]", className)}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {options.map((m) => (
          <SelectItem key={m} value={m}>
            {fmtMonth(m)}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

export function FilterSelect({
  value,
  onChange,
  allLabel,
  options,
  className,
}: {
  value: string;
  onChange: (v: string) => void;
  allLabel: string;
  options: { value: string; label: string }[];
  className?: string;
}) {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger
        className={cn(
          "h-9 w-auto min-w-[9rem] max-w-[13rem] gap-2 [&>span]:truncate",
          value !== "all" && "border-primary/40 bg-magenta-soft/40",
          className,
        )}
      >
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="all">{allLabel}</SelectItem>
        {options.map((o) => (
          <SelectItem key={o.value} value={o.value}>
            {titleNode(o.label)}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

/** Active employees the current session may see. */
export function useVisibleEmployees(filter?: (e: Employee) => boolean) {
  const scope = useScope();
  return useMemo(
    () => employees.filter((e) => e.active && scope.visibleEmployee(e) && (!filter || filter(e))),
    [scope, filter],
  );
}

export function EmployeePicker({
  value,
  onChange,
  options,
  placeholder = "Select employee",
  id,
}: {
  value: string;
  onChange: (id: string) => void;
  options: Employee[];
  placeholder?: string;
  id?: string;
}) {
  const [open, setOpen] = useState(false);
  const selected = employeeById(value);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          id={id}
          variant="outline"
          role="combobox"
          className="w-full justify-between font-normal"
        >
          {selected ? (
            <span className="flex min-w-0 items-center gap-2">
              <PersonAvatar
                id={selected.id}
                name={selected.fullName}
                hue={selected.avatarHue}
                size={20}
              />
              <span className="truncate">{selected.fullName}</span>
              <span className="truncate text-xs text-muted-foreground">{selected.employeeId}</span>
            </span>
          ) : (
            <span className="text-muted-foreground">{placeholder}</span>
          )}
          <ChevronsUpDown className="opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[--radix-popover-trigger-width] min-w-[18rem] p-0" align="start">
        <Command>
          <CommandInput placeholder="Search name or employee ID" />
          <CommandList className="max-h-64">
            <CommandEmpty>No employee found.</CommandEmpty>
            <CommandGroup>
              {options.map((e) => (
                <CommandItem
                  key={e.id}
                  value={`${e.fullName} ${e.employeeId}`}
                  onSelect={() => {
                    onChange(e.id);
                    setOpen(false);
                  }}
                >
                  <PersonAvatar id={e.id} name={e.fullName} hue={e.avatarHue} size={22} />
                  <span className="truncate">{e.fullName}</span>
                  <span className="ml-auto text-xs text-muted-foreground">{e.employeeId}</span>
                  {value === e.id ? <Check className="h-4 w-4 text-primary" /> : null}
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}

/** Reject (or approve with an optional note) confirmation. */
export function DecisionDialog({
  open,
  onOpenChange,
  decision,
  title,
  description,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  decision: "approved" | "rejected";
  title: string;
  description?: ReactNode;
  onConfirm: (note: string) => Promise<void>;
}) {
  const [note, setNote] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submit = async () => {
    if (decision === "rejected" && !note.trim()) {
      setError("Add a note so the employee knows why.");
      return;
    }
    setPending(true);
    try {
      await onConfirm(note.trim());
      toast.success(decision === "approved" ? "Request approved" : "Request rejected");
      setNote("");
      setError(null);
      onOpenChange(false);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Something went wrong");
    } finally {
      setPending(false);
    }
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{titleNode(title)}</DialogTitle>
          {description ? <DialogDescription>{description}</DialogDescription> : null}
        </DialogHeader>
        <div className="space-y-1.5">
          <Label htmlFor="decision-note">
            {decision === "rejected" ? "Reason" : "Note (optional)"}
          </Label>
          <Textarea
            id="decision-note"
            value={note}
            onChange={(e) => {
              setNote(e.target.value);
              setError(null);
            }}
            rows={3}
            placeholder={
              decision === "rejected" ? "Explain what needs to change" : "Visible to the employee"
            }
          />
          {error ? <p className="text-xs text-danger">{error}</p> : null}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            variant={decision === "rejected" ? "destructive" : "default"}
            onClick={submit}
            disabled={pending}
          >
            {pending ? <Loader2 className="animate-spin" /> : null}
            {decision === "approved" ? "Approve" : "Reject"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function downloadText(name: string, text: string, type = "text/csv;charset=utf-8") {
  const blob = new Blob([text], { type });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

export function toCsv(rows: (string | number | null | undefined)[][]): string {
  const esc = (v: unknown) => {
    const s = v === null || v === undefined ? "" : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return rows.map((r) => r.map(esc).join(",")).join("\n");
}

export function timeOf(iso: string | null | undefined): string {
  if (!iso) return "-";
  const d = new Date(iso);
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

/** "08:05" plus a "+1" marker when the punch falls on the next calendar day. */
export function PunchTime({
  iso,
  date,
  className,
}: {
  iso: string | null | undefined;
  date: string;
  className?: string;
}) {
  if (!iso) return <span className={cn("text-muted-foreground", className)}>-</span>;
  const nextDay = ymd(new Date(iso)) !== date;
  return (
    <span className={cn("tabular", className)}>
      {timeOf(iso)}
      {nextDay ? <sup className="ml-0.5 text-[11px] text-muted-foreground">+1</sup> : null}
    </span>
  );
}

export function useErrorToast() {
  return (e: unknown) => toast.error(e instanceof Error ? e.message : "Something went wrong");
}

export function Legend({ items }: { items: { color: string; label: string }[] }) {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
      {items.map((i) => (
        <span key={i.label} className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full" style={{ background: i.color }} />
          {titleNode(i.label)}
        </span>
      ))}
    </div>
  );
}

import { useMemo, useState, type ReactNode } from "react";
import { Check, ChevronsUpDown, CircleCheck, CircleDashed, CircleX, Clock } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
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
import { StatusBadge, type Tone } from "@/components/app/status-badge";
import { PersonAvatar } from "@/components/app/person";
import { cn } from "@/lib/utils";
import { fmtDateTime, fmtMonth } from "@/lib/format";
import { useSession } from "@/lib/session";
import { employeeById, employees, type Employee } from "@/mocks/data/employees";
import { entities, positionById } from "@/mocks/data/company";
import type { InboxStep } from "@/mocks/inbox";

export const RUN_STAGES = ["Calculated", "Waiting approval", "Approved", "Locked", "Paid"] as const;

const STATUS_TONE: Record<string, Tone> = {
  Draft: "neutral",
  Calculated: "info",
  "Waiting approval": "warning",
  Approved: "success",
  Locked: "plum",
  Paid: "success",
  Rejected: "danger",
  "Not started": "neutral",
  Pending: "warning",
  Disbursed: "info",
  Settled: "success",
  "Paid off": "plum",
  Terminated: "neutral",
  Due: "warning",
  Overdue: "danger",
  "Awaiting payroll": "neutral",
  Scheduled: "info",
  Deducted: "success",
  "In current run": "warning",
  "Settled early": "plum",
  Active: "info",
  Cancelled: "neutral",
};

export function PayrollStatus({ status, className }: { status: string; className?: string }) {
  return (
    <StatusBadge tone={STATUS_TONE[status]} className={className}>
      {status}
    </StatusBadge>
  );
}

/** Horizontal progress through the run lifecycle. */
export function RunStepper({ status, className }: { status: string; className?: string }) {
  const idx =
    status === "Rejected"
      ? 1
      : status === "Draft"
        ? -1
        : RUN_STAGES.indexOf(status as (typeof RUN_STAGES)[number]);
  return (
    <ol className={cn("flex min-w-0 flex-wrap items-center gap-x-2 gap-y-2", className)}>
      {RUN_STAGES.map((s, i) => {
        const done = i < idx || (i === idx && status === "Paid");
        const current = i === idx && status !== "Paid";
        const rejected = status === "Rejected" && i === 1;
        return (
          <li key={s} className="flex items-center gap-2">
            <span
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium",
                done && "border-success/20 bg-success-soft text-success",
                current && !rejected && "border-primary/25 bg-magenta-soft text-primary",
                rejected && "border-danger/20 bg-danger-soft text-danger",
                !done && !current && !rejected && "text-muted-foreground",
              )}
            >
              {done ? (
                <Check className="h-3 w-3" />
              ) : rejected ? (
                <CircleX className="h-3 w-3" />
              ) : current ? (
                <Clock className="h-3 w-3" />
              ) : (
                <CircleDashed className="h-3 w-3" />
              )}
              {rejected ? "Rejected" : s}
            </span>
            {i < RUN_STAGES.length - 1 ? (
              <span className="hidden h-px w-4 bg-border sm:block" />
            ) : null}
          </li>
        );
      })}
    </ol>
  );
}

const ROLE_LABEL = ["Payroll supervisor", "HC manager", "Finance manager"];

/** Vertical approval chain with who acted and when. */
export function ApprovalChain({
  steps,
  roles = ROLE_LABEL,
}: {
  steps: InboxStep[];
  roles?: string[];
}) {
  if (!steps.length)
    return <p className="text-sm text-muted-foreground">Not submitted for approval yet.</p>;
  return (
    <ol className="space-y-3">
      {steps.map((s, i) => {
        const e = employeeById(s.approverId);
        return (
          <li key={i} className="flex items-start gap-3">
            <div className="mt-0.5">
              {s.status === "approved" ? (
                <CircleCheck className="h-5 w-5 text-success" />
              ) : s.status === "rejected" ? (
                <CircleX className="h-5 w-5 text-danger" />
              ) : (
                <CircleDashed className="h-5 w-5 text-muted-foreground" />
              )}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-x-2 text-sm">
                <span className="font-medium text-foreground">{e?.fullName ?? "Approver"}</span>
                <span className="text-xs text-muted-foreground">
                  {roles[i] ?? positionById(e?.positionId ?? "")?.name}
                </span>
              </div>
              <p className="text-xs text-muted-foreground">
                {s.status === "approved"
                  ? `Approved ${fmtDateTime(s.actedAt)}`
                  : s.status === "rejected"
                    ? `Rejected ${fmtDateTime(s.actedAt)}`
                    : s.status === "cancelled"
                      ? "Cancelled"
                      : "Waiting"}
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

export function downloadText(filename: string, content: string, type = "text/csv;charset=utf-8") {
  const blob = new Blob([content], { type });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

export function useActor() {
  return useSession().employee.id;
}

/** Runs a mutation with a success toast, and an error toast on failure. */
export async function withToast<T>(
  p: Promise<T>,
  success: string | ((r: T) => string),
): Promise<{ ok: boolean; value?: T }> {
  try {
    const r = await p;
    toast.success(typeof success === "function" ? success(r) : success);
    return { ok: true, value: r };
  } catch (e) {
    toast.error(e instanceof Error ? e.message : "Something went wrong. Try again.");
    return { ok: false };
  }
}

export function MonthSelect({
  value,
  onChange,
  months,
  className,
}: {
  value: string;
  onChange: (v: string) => void;
  months: string[];
  className?: string;
}) {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger className={cn("h-9 w-[11rem]", className)} aria-label="Period">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {months.map((m) => (
          <SelectItem key={m} value={m}>
            {fmtMonth(m)}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

/** Company picker limited to the companies in view; "all" optional. */
export function CompanySelect({
  value,
  onChange,
  entityIds,
  allowAll,
  className,
}: {
  value: string;
  onChange: (v: string) => void;
  entityIds: string[];
  allowAll?: boolean;
  className?: string;
}) {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger className={cn("h-9 w-[15rem]", className)} aria-label="Company">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {allowAll ? <SelectItem value="all">All companies</SelectItem> : null}
        {entities
          .filter((e) => entityIds.includes(e.id))
          .map((e) => (
            <SelectItem key={e.id} value={e.id}>
              {e.legalName}
            </SelectItem>
          ))}
      </SelectContent>
    </Select>
  );
}

/** Searchable employee combobox. */
export function EmployeePicker({
  value,
  onChange,
  filter,
  placeholder = "Select employee",
  id,
  invalid,
}: {
  value: string;
  onChange: (id: string) => void;
  filter?: (e: Employee) => boolean;
  placeholder?: string;
  id?: string;
  invalid?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const list = useMemo(() => employees.filter((e) => e.active && (!filter || filter(e))), [filter]);
  const selected = employeeById(value);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          id={id}
          type="button"
          variant="outline"
          role="combobox"
          aria-expanded={open}
          className={cn("h-10 w-full justify-between px-3 font-normal", invalid && "border-danger")}
        >
          {selected ? (
            <span className="flex min-w-0 items-center gap-2">
              <PersonAvatar name={selected.fullName} hue={selected.avatarHue} size={22} />
              <span className="truncate">{selected.fullName}</span>
              <span className="truncate text-xs text-muted-foreground">{selected.employeeId}</span>
            </span>
          ) : (
            <span className="text-muted-foreground">{placeholder}</span>
          )}
          <ChevronsUpDown className="opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        className="w-[var(--radix-popover-trigger-width)] min-w-[18rem] p-0"
        align="start"
      >
        <Command>
          <CommandInput placeholder="Search by name or ID" />
          <CommandList>
            <CommandEmpty>No employee found.</CommandEmpty>
            <CommandGroup>
              {list.map((e) => (
                <CommandItem
                  key={e.id}
                  value={`${e.fullName} ${e.employeeId}`}
                  onSelect={() => {
                    onChange(e.id);
                    setOpen(false);
                  }}
                >
                  <PersonAvatar name={e.fullName} hue={e.avatarHue} size={22} />
                  <span className="min-w-0 flex-1 truncate">{e.fullName}</span>
                  <span className="text-xs text-muted-foreground">{e.employeeId}</span>
                  {e.id === value ? <Check className="h-4 w-4 text-primary" /> : null}
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}

/** Label + control + error message for dialog forms. */
export function Field({
  label,
  htmlFor,
  error,
  hint,
  children,
  className,
}: {
  label: string;
  htmlFor?: string;
  error?: string | null;
  hint?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("space-y-1.5", className)}>
      <label htmlFor={htmlFor} className="text-sm font-medium text-foreground">
        {label}
      </label>
      {children}
      {error ? (
        <p className="text-xs text-danger">{error}</p>
      ) : hint ? (
        <p className="text-xs text-muted-foreground">{hint}</p>
      ) : null}
    </div>
  );
}

/** Rupiah input that shows thousands separators and returns a number. */
export function MoneyInput({
  value,
  onChange,
  id,
  invalid,
  placeholder,
  className,
}: {
  value: number | "";
  onChange: (v: number | "") => void;
  id?: string;
  invalid?: boolean;
  placeholder?: string;
  className?: string;
}) {
  return (
    <div className={cn("relative", className)}>
      <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">
        Rp
      </span>
      <input
        id={id}
        inputMode="numeric"
        placeholder={placeholder ?? "0"}
        value={value === "" ? "" : new Intl.NumberFormat("id-ID").format(value)}
        onChange={(e) => {
          const digits = e.target.value.replace(/\D/g, "");
          onChange(digits ? Number(digits) : "");
        }}
        className={cn(
          "flex h-10 w-full rounded-md border border-input bg-background py-2 pl-9 pr-3 text-sm tabular shadow-sm transition-colors placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring",
          invalid && "border-danger",
        )}
      />
    </div>
  );
}

export const entityName = (id: string) => entities.find((e) => e.id === id)?.legalName ?? id;
export const entityCode = (id: string) => entities.find((e) => e.id === id)?.code ?? id;

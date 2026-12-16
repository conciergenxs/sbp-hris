import { useMemo, useState, type ReactNode } from "react";
import {
  Check,
  ChevronsUpDown,
  CircleCheck,
  CircleDashed,
  CircleX,
  MoreHorizontal,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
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
import { titleNode } from "@/lib/title-case";

const STATUS_TONE: Record<string, Tone> = {
  Draft: "neutral",
  Calculated: "info",
  "Waiting approval": "warning",
  Approved: "success",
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
    <StatusBadge
      tone={STATUS_TONE[status]}
      dot={status === "Waiting approval"}
      className={className}
    >
      {status === "Waiting approval" ? "Waiting for Approval" : status}
    </StatusBadge>
  );
}

export type StepState = "done" | "current" | "todo" | "rejected";

/** Horizontal numbered stepper. Exactly one step is current; meta is a short line under the label. */
export function Stepper({
  steps,
  className,
}: {
  steps: { label: string; state: StepState; meta?: ReactNode }[];
  className?: string;
}) {
  return (
    <ol
      className={cn("grid", className)}
      // The last step takes only its own width at the far right, so the line runs the full card.
      style={{ gridTemplateColumns: `repeat(${steps.length - 1}, minmax(0, 1fr)) auto` }}
    >
      {steps.map((s, i) => (
        <li
          key={s.label}
          className="min-w-0"
          aria-current={s.state === "current" ? "step" : undefined}
        >
          <div className="flex items-center">
            <span
              className={cn(
                "flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold tabular",
                s.state === "done" && "bg-primary text-primary-foreground",
                s.state === "current" && "border-2 border-primary bg-card text-primary",
                s.state === "todo" && "border bg-card text-muted-foreground",
                s.state === "rejected" && "bg-danger-soft text-danger",
              )}
            >
              {s.state === "done" ? (
                <Check className="h-3.5 w-3.5" strokeWidth={3} />
              ) : s.state === "rejected" ? (
                <X className="h-3.5 w-3.5" strokeWidth={3} />
              ) : (
                i + 1
              )}
            </span>
            {i < steps.length - 1 ? (
              <span
                className={cn(
                  "mx-2 h-px flex-1",
                  s.state === "done" ? "bg-primary/60" : "bg-border",
                )}
              />
            ) : null}
          </div>
          <p
            className={cn(
              "mt-2 truncate pr-2 text-[14px] font-medium",
              s.state === "todo" ? "text-muted-foreground" : "text-foreground",
              s.state === "rejected" && "text-danger",
            )}
          >
            {s.label}
          </p>
          {s.meta ? (
            <p className="hidden truncate pr-2 text-xs text-muted-foreground sm:block">{s.meta}</p>
          ) : null}
        </li>
      ))}
    </ol>
  );
}

export const RUN_STEPS = ["Calculate", "Approve", "Pay"] as const;

export type RunAction = "run" | "calculate" | "submit" | "approve" | "paid" | null;

export const RUN_ACTION_LABEL: Record<Exclude<RunAction, null>, string> = {
  run: "Run Payroll",
  calculate: "Recalculate",
  submit: "Submit for Approval",
  approve: "Approve",
  paid: "Mark as Paid",
};

/**
 * What a run is waiting for while it's with someone else. It's a status
 * badge, not a button: there's nothing to click.
 */
export function WaitingBadge({ label, large = false }: { label: string; large?: boolean }) {
  return (
    <StatusBadge
      tone={label === "Waiting for Approval" ? "warning" : "neutral"}
      dot
      className={large ? "px-3 py-1.5 text-sm" : undefined}
    >
      {label}
    </StatusBadge>
  );
}

/** What someone does on a run: HR prepares it, Finance approves it, a Super Admin may skip approval. */
export type RunActor = "prepares" | "approves" | "super";

export const runActorOf = (roleKey: string): RunActor =>
  roleKey === "super-admin" ? "super" : roleKey === "finance" ? "approves" : "prepares";

/**
 * The next step on a run as this person sees it: a button label, or what
 * they're waiting for while the run is with someone else.
 */
export function runNextStep(
  action: RunAction,
  actor: RunActor,
  labels: Partial<Record<Exclude<RunAction, null>, string>> = {},
): { label: string; waiting: boolean } {
  if (!action) return { label: "Details", waiting: false };
  const own = { label: labels[action] ?? RUN_ACTION_LABEL[action], waiting: false };
  const wait = (label: string) => ({ label, waiting: true });
  if (actor === "approves") {
    if (action === "run") return wait("Waiting for Payroll Run");
    if (action === "calculate") return wait("Waiting for Calculation");
    if (action === "submit") return wait("Waiting for Submission");
    return own;
  }
  if (action === "approve")
    return actor === "super"
      ? { label: "Skip Approval", waiting: false }
      : wait("Waiting for Approval");
  return own;
}

type RunLike = {
  status: string;
  stale?: boolean;
  bankFileAt?: string | null;
};

/**
 * Where a run is in Calculate → Approve → Pay, and the one next action.
 * Approval freezes the run; paying it publishes the payslips.
 */
export function runProgress(r: RunLike | null): {
  current: number;
  states: StepState[];
  action: RunAction;
} {
  const status = r?.status ?? "Not started";
  let current: number;
  let action: RunAction;
  if (!r || status === "Not started") {
    current = 0;
    action = "run";
  } else if (status === "Draft" || status === "Calculated" || status === "Rejected") {
    current = 0;
    action = status === "Calculated" && !r.stale ? "submit" : "calculate";
  } else if (status === "Waiting approval") {
    current = 1;
    action = "approve";
  } else if (status === "Approved") {
    current = 2;
    action = "paid";
  } else {
    current = 3;
    action = null;
  }
  const states = RUN_STEPS.map((_, i): StepState =>
    status === "Rejected" && i === 1
      ? "rejected"
      : i < current
        ? "done"
        : i === current
          ? "current"
          : "todo",
  );
  return { current, states, action };
}

/** A run's status as a badge, like every other value in the column. */
export function RunStatusText({ status }: { status: string }) {
  if (status === "Paid") return <StatusBadge tone="success">Paid</StatusBadge>;
  if (status === "Not started") return <StatusBadge tone="neutral">Not started</StatusBadge>;
  return <PayrollStatus status={status} />;
}

export type MenuItem = {
  label: string;
  onSelect?: () => void;
  href?: string;
  destructive?: boolean;
  disabled?: boolean;
};

/** The ⋯ overflow menu for secondary row or page actions. */
export function RowMenu({
  items,
  label = "More actions",
  variant = "ghost",
  className,
}: {
  items: (MenuItem | null | false | undefined)[];
  label?: string;
  variant?: "ghost" | "outline";
  className?: string;
}) {
  const list = items.filter(Boolean) as MenuItem[];
  if (!list.length) return null;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant={variant}
          size="icon"
          aria-label={label}
          className={cn(variant === "ghost" ? "h-8 w-8" : "h-9 w-9", className)}
          onClick={(e) => e.stopPropagation()}
        >
          <MoreHorizontal />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" onClick={(e) => e.stopPropagation()}>
        {list.map((it) =>
          it.href ? (
            <DropdownMenuItem key={it.label} asChild disabled={it.disabled}>
              <a href={it.href}>{titleNode(it.label)}</a>
            </DropdownMenuItem>
          ) : (
            <DropdownMenuItem
              key={it.label}
              disabled={it.disabled}
              onSelect={it.onSelect}
              className={it.destructive ? "text-danger focus:text-danger" : undefined}
            >
              {titleNode(it.label)}
            </DropdownMenuItem>
          ),
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** Vertical approval chain with who acted and when. */
export function ApprovalChain({ steps, roles = [] }: { steps: InboxStep[]; roles?: string[] }) {
  if (!steps.length)
    return <p className="text-sm text-muted-foreground">Not submitted for approval yet.</p>;
  return (
    // Newest at the top, like every activity list.
    <ol className="flex flex-col-reverse gap-3">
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
              <PersonAvatar
                id={selected.id}
                name={selected.fullName}
                hue={selected.avatarHue}
                size={22}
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
                  <PersonAvatar id={e.id} name={e.fullName} hue={e.avatarHue} size={22} />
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
        {titleNode(label)}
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

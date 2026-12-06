import { useMemo, useState, type ReactNode } from "react";
import { Check, ChevronsUpDown, Info } from "lucide-react";
import { useSession } from "@/lib/session";
import { cn } from "@/lib/utils";
import { StatusBadge, type Tone } from "@/components/app/status-badge";
import { PersonAvatar } from "@/components/app/person";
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
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { employees, type Employee } from "@/mocks/data/employees";
import { entityById, positionById } from "@/mocks/data/company";
import {
  bandByKey,
  bandOf,
  fmtScore,
  type BandKey,
  type CycleStatus,
  type GoalHealth,
  type PerfScope,
  type ReviewerType,
} from "@/lib/api/performance";
import { CHART } from "@/lib/chart-colors";

/** The session's view as an API scope (company switcher + manager team). */
export function usePerfScope(): { scope: PerfScope; key: string } {
  const s = useSession();
  return useMemo(() => {
    const teamIds = s.teamIds ? [...s.teamIds, s.employee.id] : null;
    const scope = { entityIds: s.entityIdsInView, teamIds };
    return {
      scope,
      key: `${s.entityIdsInView.join(",")}|${teamIds ? teamIds.length : "all"}|${s.employee.id}`,
    };
  }, [s]);
}

export const REVIEWER_COLOR: Record<ReviewerType, string> = {
  self: CHART.slate,
  manager: CHART.plum,
  peer: CHART.magenta,
  report: CHART.amber,
};

export function BandBadge({
  band,
  className,
  short,
}: {
  band: BandKey | null | undefined;
  className?: string;
  short?: boolean;
}) {
  if (!band) return <span className="text-xs text-muted-foreground">Not scored</span>;
  const b = bandByKey(band);
  return (
    <StatusBadge tone={b.tone as Tone} className={className}>
      {short ? b.short : b.label}
    </StatusBadge>
  );
}

export function ScoreValue({
  score,
  className,
  muted,
}: {
  score: number | null | undefined;
  className?: string;
  muted?: boolean;
}) {
  if (score === null || score === undefined)
    return <span className={cn("text-muted-foreground", className)}>-</span>;
  const b = bandOf(score);
  return (
    <span
      className={cn("font-semibold tabular", className)}
      style={muted ? undefined : { color: b.color }}
    >
      {fmtScore(score)}
    </span>
  );
}

export function HealthBadge({ health }: { health: GoalHealth | null }) {
  if (!health) return null;
  return (
    <StatusBadge
      tone={health === "On track" ? "success" : health === "At risk" ? "warning" : "danger"}
    >
      {health}
    </StatusBadge>
  );
}

const CYCLE_TONE: Record<CycleStatus, Tone> = {
  Draft: "neutral",
  Scheduled: "info",
  "In progress": "warning",
  Calibration: "plum",
  Published: "success",
};

export function CycleStatusBadge({ status }: { status: CycleStatus }) {
  return <StatusBadge tone={CYCLE_TONE[status]}>{status}</StatusBadge>;
}

/** Horizontal bar for achievement %; the 100% mark is the target. */
export function AchievementBar({
  value,
  health,
  className,
  showLabel = true,
}: {
  value: number;
  health?: GoalHealth | null;
  className?: string;
  showLabel?: boolean;
}) {
  const pct = Math.max(0, Math.min(value, 130));
  const color =
    health === "Off track"
      ? "bg-danger"
      : health === "At risk"
        ? "bg-warning"
        : health === "On track"
          ? "bg-success"
          : "bg-plum";
  return (
    <div className={cn("flex min-w-[7rem] items-center gap-2", className)}>
      <div className="relative h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
        <div
          className={cn("h-full rounded-full", color)}
          style={{ width: `${(pct / 130) * 100}%` }}
        />
        <div
          className="absolute top-0 h-full w-px bg-foreground/30"
          style={{ left: `${(100 / 130) * 100}%` }}
        />
      </div>
      {showLabel ? (
        <span className="w-12 text-right text-xs font-medium tabular text-foreground">
          {value.toFixed(0)}%
        </span>
      ) : null}
    </div>
  );
}

/** Simple progress meter 0–100. */
export function Meter({
  value,
  className,
  color = "bg-primary",
}: {
  value: number;
  className?: string;
  color?: string;
}) {
  return (
    <div className={cn("h-1.5 overflow-hidden rounded-full bg-muted", className)}>
      <div
        className={cn("h-full rounded-full transition-all", color)}
        style={{ width: `${Math.max(0, Math.min(100, value))}%` }}
      />
    </div>
  );
}

export function InfoTip({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span
          tabIndex={0}
          role="img"
          className={cn(
            "inline-flex cursor-help text-muted-foreground hover:text-foreground",
            className,
          )}
          aria-label="More information"
          onClick={(e) => e.stopPropagation()}
        >
          <Info className="h-3.5 w-3.5" />
        </span>
      </TooltipTrigger>
      <TooltipContent className="max-w-xs text-xs leading-relaxed">{children}</TooltipContent>
    </Tooltip>
  );
}

/** Searchable employee picker across every SBP company. */
export function EmployeePicker({
  value,
  onChange,
  placeholder = "Select employee",
  filter,
  className,
  allowClear,
  disabled,
  showCompany = true,
}: {
  value: string | null;
  onChange: (id: string | null) => void;
  placeholder?: string;
  filter?: (e: Employee) => boolean;
  className?: string;
  allowClear?: boolean;
  disabled?: boolean;
  showCompany?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const list = useMemo(() => employees.filter((e) => e.active && (!filter || filter(e))), [filter]);
  const sel = value ? employees.find((e) => e.id === value) : undefined;
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          disabled={disabled}
          className={cn(
            "h-9 w-full justify-between font-normal",
            !sel && "text-muted-foreground",
            className,
          )}
        >
          <span className="flex min-w-0 items-center gap-2">
            {sel ? <PersonAvatar name={sel.fullName} hue={sel.avatarHue} size={20} /> : null}
            <span className="truncate">{sel ? sel.fullName : placeholder}</span>
          </span>
          <ChevronsUpDown className="opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[min(22rem,calc(100vw-2rem))] p-0" align="start">
        <Command>
          <CommandInput placeholder="Search by name, ID or position" />
          <CommandList className="max-h-72">
            <CommandEmpty>No employee found.</CommandEmpty>
            <CommandGroup>
              {allowClear && value ? (
                <CommandItem
                  value="__clear"
                  onSelect={() => {
                    onChange(null);
                    setOpen(false);
                  }}
                >
                  <span className="text-muted-foreground">Clear selection</span>
                </CommandItem>
              ) : null}
              {list.slice(0, 400).map((e) => (
                <CommandItem
                  key={e.id}
                  value={`${e.fullName} ${e.employeeId} ${positionById(e.positionId)?.name ?? ""} ${e.id}`}
                  onSelect={() => {
                    onChange(e.id);
                    setOpen(false);
                  }}
                >
                  <PersonAvatar name={e.fullName} hue={e.avatarHue} size={24} />
                  <div className="min-w-0 flex-1 leading-tight">
                    <div className="truncate text-sm">{e.fullName}</div>
                    <div className="truncate text-xs text-muted-foreground">
                      {positionById(e.positionId)?.name}
                      {showCompany ? `, ${entityById(e.entityId)?.code}` : ""}
                    </div>
                  </div>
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

export function SectionTitle({ children, aside }: { children: ReactNode; aside?: ReactNode }) {
  return (
    <div className="mb-2 flex items-center justify-between gap-2">
      <h3 className="text-sm font-semibold text-foreground">{children}</h3>
      {aside}
    </div>
  );
}

export function companyCode(entityId: string) {
  return entityById(entityId)?.code ?? "";
}

/** Small reviewer progress chips: e.g. M 1/1 · P 2/3 */
export function ReviewChips({
  reviews,
  types,
}: {
  reviews: Record<ReviewerType, { total: number; submitted: number }>;
  types: ReviewerType[];
}) {
  const short: Record<ReviewerType, string> = { self: "S", manager: "M", peer: "P", report: "DR" };
  const label: Record<ReviewerType, string> = {
    self: "Self",
    manager: "Manager",
    peer: "Peers",
    report: "Direct reports",
  };
  return (
    <div className="flex flex-wrap gap-1">
      {types.map((t) => {
        const r = reviews[t];
        if (!r.total) return null;
        const done = r.submitted === r.total;
        return (
          <Tooltip key={t}>
            <TooltipTrigger asChild>
              <span
                className={cn(
                  "inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[11px] font-medium tabular",
                  done
                    ? "border-success/20 bg-success-soft text-success"
                    : r.submitted
                      ? "border-warning/20 bg-warning-soft text-warning"
                      : "border-border bg-muted text-muted-foreground",
                )}
              >
                {short[t]} {r.submitted}/{r.total}
              </span>
            </TooltipTrigger>
            <TooltipContent className="text-xs">
              {label[t]}: {r.submitted} of {r.total} submitted
            </TooltipContent>
          </Tooltip>
        );
      })}
    </div>
  );
}

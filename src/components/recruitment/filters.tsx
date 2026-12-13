import { ChevronDown, Search, SlidersHorizontal, X } from "lucide-react";
import { Segmented } from "@/components/app/page";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { age } from "@/lib/format";
import { SOURCE_LABEL, type Candidate, type Source } from "@/lib/api/recruitment";
import { needsHr } from "./shared";
import { titleNode } from "@/lib/title-case";

interface Range {
  id: string;
  label: string;
  min?: number;
  max?: number;
}

export const SALARY_RANGES: Range[] = [
  { id: "lt6", label: "Under Rp 6M", max: 6_000_000 },
  { id: "6-8", label: "Rp 6M to 8M", min: 6_000_000, max: 8_000_000 },
  { id: "8-10", label: "Rp 8M to 10M", min: 8_000_000, max: 10_000_000 },
  { id: "10-15", label: "Rp 10M to 15M", min: 10_000_000, max: 15_000_000 },
  { id: "gte15", label: "Rp 15M and above", min: 15_000_000 },
];
export const AGE_RANGES: Range[] = [
  { id: "lt25", label: "Under 25", max: 25 },
  { id: "25-29", label: "25 to 29", min: 25, max: 30 },
  { id: "30-34", label: "30 to 34", min: 30, max: 35 },
  { id: "gte35", label: "35 and above", min: 35 },
];
export const SCORE_RANGES: Range[] = [
  { id: "81", label: "81 to 100", min: 81 },
  { id: "70", label: "70 to 80", min: 70, max: 81 },
  { id: "50", label: "50 to 69", min: 50, max: 70 },
  { id: "lt50", label: "Below 50", max: 50 },
];

export interface CandidateFilterValue {
  /** "todo": only candidates waiting on HR. */
  view: "all" | "todo";
  q: string;
  sources: Source[];
  gender: "all" | "male" | "female";
  salary: string[];
  ages: string[];
  scores: string[];
}

export const EMPTY_FILTERS: CandidateFilterValue = {
  view: "all",
  q: "",
  sources: [],
  gender: "all",
  salary: [],
  ages: [],
  scores: [],
};

export function hasActiveFilters(f: CandidateFilterValue) {
  return (
    f.view !== "all" ||
    !!f.q.trim() ||
    f.gender !== "all" ||
    f.sources.length + f.salary.length + f.ages.length + f.scores.length > 0
  );
}

function inAny(n: number | null, ranges: Range[], ids: string[]) {
  if (!ids.length) return true;
  if (n === null) return false;
  return ranges.some(
    (r) =>
      ids.includes(r.id) &&
      (r.min === undefined || n >= r.min) &&
      (r.max === undefined || n < r.max),
  );
}

export function filterCandidates(rows: Candidate[], f: CandidateFilterValue): Candidate[] {
  const needle = f.q.trim().toLowerCase();
  const digits = needle.replace(/\D/g, "");
  return rows.filter(
    (c) =>
      (f.view === "all" || needsHr(c)) &&
      (!needle ||
        c.name.toLowerCase().includes(needle) ||
        (c.email ?? "").toLowerCase().includes(needle) ||
        (digits.length >= 3 && (c.phone ?? "").replace(/\D/g, "").includes(digits))) &&
      (!f.sources.length || f.sources.includes(c.source)) &&
      (f.gender === "all" || c.gender === f.gender) &&
      inAny(c.expectedSalary, SALARY_RANGES, f.salary) &&
      inAny(c.birthDate ? age(c.birthDate) : null, AGE_RANGES, f.ages) &&
      inAny(c.cvMatch?.score ?? null, SCORE_RANGES, f.scores),
  );
}

const TRIGGER =
  "inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg border bg-card px-3 text-sm shadow-none hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

function MultiFilter({
  label,
  hint,
  options,
  selected,
  onChange,
  className,
}: {
  label: string;
  hint?: string;
  options: { id: string; label: string }[];
  selected: string[];
  onChange: (next: string[]) => void;
  className?: string;
}) {
  const picked = options.filter((o) => selected.includes(o.id));
  const summary = picked.length
    ? picked.length === 1
      ? picked[0]!.label
      : `${picked[0]!.label} +${picked.length - 1}`
    : null;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label={label}
          className={cn(
            TRIGGER,
            "group justify-between",
            summary && "border-primary/40 bg-magenta-soft/40",
            className,
          )}
        >
          <span className={cn("truncate", !summary && "text-muted-foreground")}>
            {summary ?? label}
          </span>
          <ChevronDown className="h-4 w-4 shrink-0 opacity-50 transition-transform group-data-[state=open]:rotate-180" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="min-w-52">
        <DropdownMenuLabel className="flex items-baseline justify-between gap-3 font-normal">
          <span className="text-sm font-medium">{titleNode(label)}</span>
          {hint ? <span className="text-xs text-muted-foreground">{hint}</span> : null}
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        {options.map((o) => (
          <DropdownMenuCheckboxItem
            key={o.id}
            checked={selected.includes(o.id)}
            onCheckedChange={(on) =>
              onChange(on ? [...selected, o.id] : selected.filter((s) => s !== o.id))
            }
            onSelect={(e) => e.preventDefault()}
          >
            {titleNode(o.label)}
          </DropdownMenuCheckboxItem>
        ))}
        <DropdownMenuSeparator />
        <button
          type="button"
          disabled={!selected.length}
          onClick={() => onChange([])}
          className="w-full rounded-sm px-2 py-1.5 text-left text-sm text-muted-foreground hover:bg-accent disabled:pointer-events-none disabled:opacity-40"
        >
          Clear Selection
        </button>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function ChipGroup({
  options,
  selected,
  onChange,
}: {
  options: { id: string; label: string }[];
  selected: string[];
  onChange: (next: string[]) => void;
}) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {options.map((o) => {
        const on = selected.includes(o.id);
        return (
          <button
            key={o.id}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(on ? selected.filter((s) => s !== o.id) : [...selected, o.id])}
            className={cn(
              "rounded-full border px-2.5 py-1 text-xs transition-colors",
              on
                ? "border-primary/40 bg-magenta-soft text-primary"
                : "bg-card text-muted-foreground hover:text-foreground",
            )}
          >
            {titleNode(o.label)}
          </button>
        );
      })}
    </div>
  );
}

/** View toggle, search, Source and Score inline; gender, expected salary and age under "More filters". */
export function CandidateFilters({
  value,
  onChange,
  sources,
  todoCount,
  resultCount,
  totalCount,
}: {
  value: CandidateFilterValue;
  onChange: (v: CandidateFilterValue) => void;
  sources: Source[];
  todoCount: number;
  resultCount: number;
  totalCount: number;
}) {
  const patch = (p: Partial<CandidateFilterValue>) => onChange({ ...value, ...p });
  const active = hasActiveFilters(value);
  const moreCount =
    (value.gender !== "all" ? 1 : 0) + (value.salary.length ? 1 : 0) + (value.ages.length ? 1 : 0);
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Segmented
        variant="pill"
        value={value.view}
        onChange={(view) => patch({ view })}
        options={[
          { value: "all", label: "All", count: totalCount },
          { value: "todo", label: "To action", count: todoCount },
        ]}
      />
      <label className="relative w-full sm:w-60">
        <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={value.q}
          onChange={(e) => patch({ q: e.target.value })}
          placeholder="Search candidates"
          aria-label="Search candidates"
          className="h-9 pl-8"
        />
      </label>
      {sources.length > 1 ? (
        <MultiFilter
          label="Source"
          options={sources.map((s) => ({ id: s, label: SOURCE_LABEL[s] }))}
          selected={value.sources}
          onChange={(s) => patch({ sources: s as Source[] })}
        />
      ) : null}
      <MultiFilter
        label="Score"
        hint="CV match, out of 100"
        options={SCORE_RANGES}
        selected={value.scores}
        onChange={(scores) => patch({ scores })}
      />
      <Popover>
        <PopoverTrigger asChild>
          <button
            type="button"
            className={cn(TRIGGER, moreCount && "border-primary/40 bg-magenta-soft/40")}
          >
            <SlidersHorizontal className="h-4 w-4 text-muted-foreground" /> More Filters
            {moreCount ? (
              <span className="rounded-full bg-primary px-1.5 text-[12px] font-semibold text-white tabular">
                {moreCount}
              </span>
            ) : null}
          </button>
        </PopoverTrigger>
        <PopoverContent align="start" className="w-80 space-y-4">
          <div className="space-y-1.5">
            <div className="text-xs font-medium text-muted-foreground">Gender</div>
            <ChipGroup
              options={[
                { id: "female", label: "Female" },
                { id: "male", label: "Male" },
              ]}
              selected={value.gender === "all" ? [] : [value.gender]}
              onChange={(next) =>
                patch({
                  gender: (next.filter((g) => g !== value.gender)[0] ??
                    "all") as CandidateFilterValue["gender"],
                })
              }
            />
          </div>
          <div className="space-y-1.5">
            <div className="text-xs font-medium text-muted-foreground">
              Expected salary, per month
            </div>
            <ChipGroup
              options={SALARY_RANGES}
              selected={value.salary}
              onChange={(salary) => patch({ salary })}
            />
          </div>
          <div className="space-y-1.5">
            <div className="text-xs font-medium text-muted-foreground">Age</div>
            <ChipGroup
              options={AGE_RANGES}
              selected={value.ages}
              onChange={(ages) => patch({ ages })}
            />
          </div>
        </PopoverContent>
      </Popover>
      {active ? (
        <>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => onChange(EMPTY_FILTERS)}
            className="text-muted-foreground"
          >
            <X /> Clear filters
          </Button>
          <span className="ml-auto text-xs text-muted-foreground tabular">
            Showing {resultCount} of {totalCount}
          </span>
        </>
      ) : null}
    </div>
  );
}

import {
  Banknote,
  CalendarDays,
  ChevronDown,
  Globe,
  ListFilter,
  Search,
  Sparkles,
  Users,
  X,
  type LucideIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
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

/** One filterable field of the board: its values and which are picked. */
interface Field {
  key: "sources" | "scores" | "gender" | "salary" | "ages";
  label: string;
  hint?: string;
  icon: LucideIcon;
  options: { id: string; label: string }[];
  selected: string[];
  set: (next: string[]) => void;
}

/**
 * The board's toolbar, laid out like the employee directory: search on the
 * left; on the right a view switch (All or To action) and one Filter menu
 * (pick a field, then its values). Active filters show as chips underneath.
 */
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
  const fields: Field[] = [
    ...(sources.length > 1
      ? [
          {
            key: "sources" as const,
            label: "Source",
            icon: Globe,
            options: sources.map((s) => ({ id: s, label: SOURCE_LABEL[s] })),
            selected: value.sources,
            set: (next: string[]) => patch({ sources: next as Source[] }),
          },
        ]
      : []),
    {
      key: "scores",
      label: "Score",
      hint: "CV match, out of 100",
      icon: Sparkles,
      options: SCORE_RANGES,
      selected: value.scores,
      set: (scores) => patch({ scores }),
    },
    {
      key: "gender",
      label: "Gender",
      icon: Users,
      options: [
        { id: "female", label: "Female" },
        { id: "male", label: "Male" },
      ],
      selected: value.gender === "all" ? [] : [value.gender],
      // One gender at a time: picking the other replaces it.
      set: (next) =>
        patch({
          gender: (next.filter((g) => g !== value.gender)[0] ??
            "all") as CandidateFilterValue["gender"],
        }),
    },
    {
      key: "salary",
      label: "Expected salary",
      hint: "Per month",
      icon: Banknote,
      options: SALARY_RANGES,
      selected: value.salary,
      set: (salary) => patch({ salary }),
    },
    {
      key: "ages",
      label: "Age",
      icon: CalendarDays,
      options: AGE_RANGES,
      selected: value.ages,
      set: (ages) => patch({ ages }),
    },
  ];
  const active = fields.filter((f) => f.selected.length);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2.5">
        <label className="relative w-full sm:w-[23rem]">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={value.q}
            onChange={(e) => patch({ q: e.target.value })}
            placeholder="Search name, email or phone"
            aria-label="Search candidates"
            className="h-9 bg-card pl-8"
          />
        </label>
        <div className="ml-auto flex items-center gap-2">
          {hasActiveFilters(value) ? (
            <span className="mr-1 text-xs text-muted-foreground tabular">
              Showing {resultCount} of {totalCount}
            </span>
          ) : null}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="sm" className="h-9 gap-1.5">
                {value.view === "todo"
                  ? `To action (${todoCount})`
                  : `All candidates (${totalCount})`}
                <ChevronDown className="-mr-0.5 opacity-60" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-52">
              <DropdownMenuRadioGroup
                value={value.view}
                onValueChange={(v) => patch({ view: v as CandidateFilterValue["view"] })}
              >
                <DropdownMenuRadioItem value="all">
                  <span className="flex-1">All candidates</span>
                  <span className="text-xs text-muted-foreground tabular">{totalCount}</span>
                </DropdownMenuRadioItem>
                <DropdownMenuRadioItem value="todo">
                  <span className="flex-1">To action</span>
                  <span className="text-xs text-muted-foreground tabular">{todoCount}</span>
                </DropdownMenuRadioItem>
              </DropdownMenuRadioGroup>
            </DropdownMenuContent>
          </DropdownMenu>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="outline"
                size="sm"
                className={cn("h-9 gap-1.5", active.length && "border-primary/40 text-primary")}
              >
                <ListFilter /> Filter
                {active.length ? (
                  <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1 text-[11.5px] font-semibold text-white tabular">
                    {active.length}
                  </span>
                ) : null}
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-60">
              <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">
                Filter by
              </DropdownMenuLabel>
              {fields.map((f) => (
                <DropdownMenuSub key={f.key}>
                  <DropdownMenuSubTrigger className="h-9">
                    <f.icon className="text-muted-foreground" />
                    <span className="min-w-0 flex-1 truncate">{titleNode(f.label)}</span>
                    {f.selected.length ? (
                      <span className="text-xs text-primary tabular">{f.selected.length}</span>
                    ) : null}
                  </DropdownMenuSubTrigger>
                  <DropdownMenuSubContent className="w-60">
                    {f.hint ? (
                      <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">
                        {f.hint}
                      </DropdownMenuLabel>
                    ) : null}
                    {f.options.map((o) => (
                      <DropdownMenuCheckboxItem
                        key={o.id}
                        checked={f.selected.includes(o.id)}
                        onCheckedChange={(on) =>
                          f.set(on ? [...f.selected, o.id] : f.selected.filter((x) => x !== o.id))
                        }
                        onSelect={(e) => e.preventDefault()}
                      >
                        {titleNode(o.label)}
                      </DropdownMenuCheckboxItem>
                    ))}
                  </DropdownMenuSubContent>
                </DropdownMenuSub>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      {active.length ? (
        <div className="flex flex-wrap items-center gap-2">
          {active.map((f) => {
            const picked = f.options.filter((o) => f.selected.includes(o.id));
            return (
              <span
                key={f.key}
                className="inline-flex h-8 items-center gap-1.5 rounded-full border border-primary/30 bg-magenta-soft/40 pl-3 pr-1 text-[13px]"
              >
                <f.icon className="h-3.5 w-3.5 text-muted-foreground" />
                <span className="text-muted-foreground">{titleNode(f.label)}</span>
                <span className="max-w-56 truncate font-medium">
                  {picked.map((o) => o.label).join(", ")}
                </span>
                <button
                  type="button"
                  onClick={() => f.set([])}
                  aria-label={`Remove ${f.label} filter`}
                  className="flex h-6 w-6 cursor-pointer items-center justify-center rounded-full text-muted-foreground hover:bg-magenta-soft hover:text-foreground"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </span>
            );
          })}
          <button
            type="button"
            onClick={() => onChange({ ...EMPTY_FILTERS, view: value.view, q: value.q })}
            className="cursor-pointer px-1.5 text-[13px] font-medium text-primary hover:underline"
          >
            Clear all
          </button>
        </div>
      ) : null}
    </div>
  );
}

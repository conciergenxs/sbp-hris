import { useEffect, useMemo, useState, type ReactNode } from "react";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Download,
  Search,
  SlidersHorizontal,
  X,
} from "lucide-react";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Checkbox } from "@/components/ui/checkbox";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { EmptyState, LoadingBlock } from "@/components/app/page";
import { cn } from "@/lib/utils";
import { num } from "@/lib/format";
import { toast } from "sonner";

export interface Column<T> {
  key: string;
  header: ReactNode;
  cell: (row: T) => ReactNode;
  /** Enables sorting by this value. */
  sort?: (row: T) => string | number | null | undefined;
  /** Plain value for CSV export (defaults to sort value). */
  csv?: (row: T) => string | number | null | undefined;
  align?: "left" | "right" | "center";
  className?: string;
  headClassName?: string;
  /** Hidden below the md breakpoint. */
  hideOnMobile?: boolean;
  /** Caps a long text column (px); the rest is cut with an ellipsis and shown on hover. */
  maxWidth?: number;
}

export interface Filter<T> {
  key: string;
  label: string;
  options: { value: string; label: string }[];
  match: (row: T, value: string) => boolean;
}

export function DataTable<T>({
  rows,
  columns,
  rowKey,
  loading,
  searchPlaceholder = "Search",
  searchText,
  filters,
  toolbar,
  onRowClick,
  selectable,
  bulkActions,
  pageSize = 25,
  emptyTitle = "Nothing here yet",
  emptyDescription,
  exportName,
  initialSort,
  filterValues: controlledFilters,
  onFilterValuesChange,
  className,
  dense,
}: {
  rows: T[] | undefined;
  columns: Column<T>[];
  rowKey: (row: T) => string;
  loading?: boolean;
  searchPlaceholder?: string;
  /** Text matched by the search box; omit to hide the search box. */
  searchText?: (row: T) => string;
  filters?: Filter<T>[];
  /** Extra controls on the right of the toolbar. */
  toolbar?: ReactNode;
  onRowClick?: (row: T) => void;
  selectable?: boolean;
  bulkActions?: (selected: T[], clear: () => void) => ReactNode;
  pageSize?: number;
  emptyTitle?: string;
  emptyDescription?: ReactNode;
  /** Shows an Export button that downloads the filtered rows as CSV. */
  exportName?: string;
  initialSort?: { key: string; dir: "asc" | "desc" };
  /** Controlled filter values (filter key → option value). Lets metrics or links set a real filter. */
  filterValues?: Record<string, string>;
  onFilterValuesChange?: (v: Record<string, string>) => void;
  className?: string;
  dense?: boolean;
}) {
  const [q, setQ] = useState("");
  const [ownFilters, setOwnFilters] = useState<Record<string, string>>({});
  const filterValues = controlledFilters ?? ownFilters;
  const setFilterValues = (
    next: Record<string, string> | ((s: Record<string, string>) => Record<string, string>),
  ) => {
    const v = typeof next === "function" ? next(filterValues) : next;
    if (onFilterValuesChange) onFilterValuesChange(v);
    if (!controlledFilters) setOwnFilters(v);
  };
  const [sort, setSort] = useState<{ key: string; dir: "asc" | "desc" } | null>(
    initialSort ?? null,
  );
  const [page, setPage] = useState(0);
  const [selected, setSelected] = useState<Set<string>>(new Set());

  const filtered = useMemo(() => {
    let out = rows ?? [];
    const needle = q.trim().toLowerCase();
    if (needle && searchText) out = out.filter((r) => searchText(r).toLowerCase().includes(needle));
    for (const f of filters ?? []) {
      const v = filterValues[f.key];
      if (v && v !== "__all") out = out.filter((r) => f.match(r, v));
    }
    if (sort) {
      const col = columns.find((c) => c.key === sort.key);
      if (col?.sort) {
        const s = col.sort;
        out = [...out].sort((a, b) => {
          const av = s(a);
          const bv = s(b);
          if (av === bv) return 0;
          if (av === null || av === undefined) return 1;
          if (bv === null || bv === undefined) return -1;
          const cmp =
            typeof av === "number" && typeof bv === "number"
              ? av - bv
              : String(av).localeCompare(String(bv));
          return sort.dir === "asc" ? cmp : -cmp;
        });
      }
    }
    return out;
  }, [rows, q, filterValues, sort, columns, filters, searchText]);

  useEffect(() => setPage(0), [q, filterValues, rows?.length]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const pageRows = filtered.slice(page * pageSize, page * pageSize + pageSize);
  const selectedRows = filtered.filter((r) => selected.has(rowKey(r)));
  const allOnPage = pageRows.length > 0 && pageRows.every((r) => selected.has(rowKey(r)));
  const someOnPage = pageRows.some((r) => selected.has(rowKey(r)));
  const activeFilters = Object.values(filterValues).filter((v) => v && v !== "__all").length;

  const toggleSort = (key: string) =>
    setSort((s) =>
      s?.key !== key ? { key, dir: "asc" } : s.dir === "asc" ? { key, dir: "desc" } : null,
    );

  const exportCsv = () => {
    const cols = columns.filter((c) => c.csv || c.sort);
    const esc = (v: unknown) => {
      const s = v === null || v === undefined ? "" : String(v);
      return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const header = cols.map((c) => esc(typeof c.header === "string" ? c.header : c.key)).join(",");
    const body = filtered
      .map((r) => cols.map((c) => esc((c.csv ?? c.sort)!(r))).join(","))
      .join("\n");
    const blob = new Blob([header + "\n" + body], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `${exportName}.csv`;
    a.click();
    toast.success(`Exported ${num(filtered.length)} rows`);
  };

  // Export alone doesn't earn a toolbar row; it moves to the footer instead.
  const showToolbar = searchText || filters?.length || toolbar;
  const exportInFooter = !!exportName && !showToolbar;

  return (
    <div className={cn("min-w-0", className)}>
      {showToolbar ? (
        <div className="flex flex-wrap items-center gap-2 border-b px-6 py-3.5">
          {searchText ? (
            <div className="relative w-full sm:w-60">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder={searchPlaceholder}
                className="h-9 pl-8"
              />
            </div>
          ) : null}
          {(filters ?? []).slice(0, filters && filters.length > 3 ? 2 : 3).map((f) => (
            <FilterSelect
              key={f.key}
              filter={f}
              value={filterValues[f.key]}
              onChange={(v) => setFilterValues((s) => ({ ...s, [f.key]: v }))}
            />
          ))}
          {filters && filters.length > 3 ? (
            <Popover>
              <PopoverTrigger asChild>
                <Button variant="outline" size="sm" className="h-9 gap-1.5">
                  <SlidersHorizontal /> More filters
                  {filters
                    .slice(2)
                    .filter((f) => filterValues[f.key] && filterValues[f.key] !== "__all")
                    .length ? (
                    <span className="rounded-full bg-primary px-1.5 text-[12px] font-semibold text-white tabular">
                      {
                        filters
                          .slice(2)
                          .filter((f) => filterValues[f.key] && filterValues[f.key] !== "__all")
                          .length
                      }
                    </span>
                  ) : null}
                </Button>
              </PopoverTrigger>
              <PopoverContent align="start" className="w-72 space-y-3">
                {filters.slice(2).map((f) => (
                  <div key={f.key} className="space-y-1">
                    <div className="text-xs font-medium text-muted-foreground">{f.label}</div>
                    <FilterSelect
                      filter={f}
                      value={filterValues[f.key]}
                      onChange={(v) => setFilterValues((s) => ({ ...s, [f.key]: v }))}
                      full
                    />
                  </div>
                ))}
              </PopoverContent>
            </Popover>
          ) : null}
          {activeFilters ? (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setFilterValues({})}
              className="text-muted-foreground"
            >
              <X /> Clear filters
            </Button>
          ) : null}
          <div className="ml-auto flex items-center gap-2">
            {toolbar}
            {exportName ? (
              <Button variant="outline" size="sm" className="h-9" onClick={exportCsv}>
                <Download /> Export
              </Button>
            ) : null}
          </div>
        </div>
      ) : null}

      {selectable && selectedRows.length > 0 && bulkActions ? (
        <div className="flex flex-wrap items-center gap-3 border-b bg-magenta-soft/50 px-6 py-2.5 text-sm">
          <span className="font-medium text-primary">{num(selectedRows.length)} selected</span>
          {bulkActions(selectedRows, () => setSelected(new Set()))}
          <Button
            variant="ghost"
            size="sm"
            className="ml-auto"
            onClick={() => setSelected(new Set())}
          >
            Clear selection
          </Button>
        </div>
      ) : null}

      {loading && !rows ? (
        <LoadingBlock />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={Search}
          title={q || activeFilters ? "No results match your search" : emptyTitle}
          description={
            q || activeFilters ? "Try a different keyword or clear the filters." : emptyDescription
          }
        />
      ) : (
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              {selectable ? (
                <TableHead className="w-10 pl-4">
                  <Checkbox
                    aria-label="Select all on this page"
                    checked={allOnPage ? true : someOnPage ? "indeterminate" : false}
                    onCheckedChange={(v) =>
                      setSelected((s) => {
                        const n = new Set(s);
                        pageRows.forEach((r) => (v ? n.add(rowKey(r)) : n.delete(rowKey(r))));
                        return n;
                      })
                    }
                  />
                </TableHead>
              ) : null}
              {columns.map((c) => (
                <TableHead
                  key={c.key}
                  className={cn(
                    c.align === "right" && "text-right",
                    c.align === "center" && "text-center",
                    c.hideOnMobile && "hidden md:table-cell",
                    c.headClassName,
                  )}
                >
                  {c.sort ? (
                    <button
                      type="button"
                      onClick={() => toggleSort(c.key)}
                      className={cn(
                        "group/sort inline-flex cursor-pointer items-center gap-1 hover:text-foreground",
                        c.align === "right" && "flex-row-reverse",
                        sort?.key === c.key && "text-foreground",
                      )}
                    >
                      {c.header}
                      {sort?.key === c.key ? (
                        sort.dir === "asc" ? (
                          <ArrowUp className="h-3 w-3" />
                        ) : (
                          <ArrowDown className="h-3 w-3" />
                        )
                      ) : (
                        <ArrowUpDown className="h-3 w-3 opacity-0 transition-opacity group-hover/sort:opacity-50" />
                      )}
                    </button>
                  ) : (
                    c.header
                  )}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {pageRows.map((r) => {
              const k = rowKey(r);
              return (
                <TableRow
                  key={k}
                  data-state={selected.has(k) ? "selected" : undefined}
                  onClick={onRowClick ? () => onRowClick(r) : undefined}
                  className={cn(onRowClick && "cursor-pointer")}
                >
                  {selectable ? (
                    <TableCell className="w-10 pl-4" onClick={(e) => e.stopPropagation()}>
                      <Checkbox
                        aria-label="Select row"
                        checked={selected.has(k)}
                        onCheckedChange={(v) =>
                          setSelected((s) => {
                            const n = new Set(s);
                            if (v) n.add(k);
                            else n.delete(k);
                            return n;
                          })
                        }
                      />
                    </TableCell>
                  ) : null}
                  {columns.map((c) => (
                    <TableCell
                      key={c.key}
                      className={cn(
                        dense && "py-2",
                        c.align === "right" && "text-right tabular",
                        c.align === "center" && "text-center",
                        c.hideOnMobile && "hidden md:table-cell",
                        c.className,
                      )}
                    >
                      {c.maxWidth ? (
                        <span
                          className="block truncate"
                          style={{ maxWidth: c.maxWidth }}
                          title={String(c.csv?.(r) ?? c.sort?.(r) ?? "")}
                        >
                          {c.cell(r)}
                        </span>
                      ) : (
                        c.cell(r)
                      )}
                    </TableCell>
                  ))}
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      )}

      {filtered.length > pageSize ? (
        <div className="flex items-center justify-between gap-3 border-t px-6 py-3 text-xs text-muted-foreground">
          <span className="tabular">
            {num(page * pageSize + 1)}–{num(Math.min(filtered.length, (page + 1) * pageSize))} of{" "}
            {num(filtered.length)}
          </span>
          <div className="flex items-center gap-1">
            <Button
              variant="outline"
              size="icon"
              className="h-7 w-7"
              disabled={page === 0}
              onClick={() => setPage((p) => p - 1)}
              aria-label="Previous page"
            >
              <ChevronLeft />
            </Button>
            <span className="px-2 tabular">
              Page {page + 1} of {pageCount}
            </span>
            <Button
              variant="outline"
              size="icon"
              className="h-7 w-7"
              disabled={page >= pageCount - 1}
              onClick={() => setPage((p) => p + 1)}
              aria-label="Next page"
            >
              <ChevronRight />
            </Button>
          </div>
        </div>
      ) : rows && filtered.length > 0 ? (
        <div className="flex items-center justify-between border-t px-6 py-2.5 text-xs text-muted-foreground tabular">
          <span>
            {num(filtered.length)} {filtered.length === 1 ? "row" : "rows"}
          </span>
          {exportInFooter ? (
            <Button variant="ghost" size="sm" className="h-7 text-xs" onClick={exportCsv}>
              <Download /> Export
            </Button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

function FilterSelect<T>({
  filter,
  value,
  onChange,
  full,
}: {
  filter: Filter<T>;
  value: string | undefined;
  onChange: (v: string) => void;
  full?: boolean;
}) {
  const on = value && value !== "__all";
  return (
    <Select value={value ?? "__all"} onValueChange={onChange}>
      <SelectTrigger
        className={cn(
          "h-9 gap-2",
          full ? "w-full" : "w-auto min-w-[8.5rem]",
          on && "border-primary/40 bg-magenta-soft/40",
        )}
      >
        <SelectValue placeholder={filter.label} />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="__all">All {filter.label.toLowerCase()}</SelectItem>
        {filter.options.map((o) => (
          <SelectItem key={o.value} value={o.value}>
            {o.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

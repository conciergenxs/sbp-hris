import { useEffect, useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { ArrowUpDown, ChevronLeft, ChevronRight, Search, X } from "lucide-react";
import { EmptyState, LoadingBlock, PageHeader, Panel } from "@/components/app/page";
import { StatusBadge } from "@/components/app/status-badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useApi } from "@/lib/use-api";
import { useSession } from "@/lib/session";
import { fmtDate, idr, num } from "@/lib/format";
import {
  searchDatabase,
  SOURCE_LABEL,
  SOURCES,
  STAGE_LABEL,
  STAGES,
  type DatabaseQuery,
  type DatabaseRow,
  type Source,
  type Stage,
} from "@/lib/api/recruitment";
import { DatabaseDetailDialog, ImportCsvButton } from "@/components/recruitment/database";
import { CandidatePhoto, SourceIcon, sourceDetail } from "@/components/recruitment/shared";
import { titleNode } from "@/lib/title-case";

type Sort = DatabaseQuery["sort"];
const SORTS: { value: Sort; label: string }[] = [
  { value: "applied-desc", label: "Newest applied" },
  { value: "applied-asc", label: "Oldest applied" },
  { value: "name-asc", label: "Name A to Z" },
  { value: "name-desc", label: "Name Z to A" },
];

interface Search {
  q?: string;
  stage?: Stage | "pool";
  source?: Source;
  city?: string;
  sort?: Sort;
  page?: number;
}

export const Route = createFileRoute("/_app/recruitment/candidates")({
  validateSearch: (s: Record<string, unknown>): Search => ({
    q: typeof s.q === "string" && s.q ? s.q : undefined,
    stage:
      s.stage === "pool" || STAGES.includes(s.stage as Stage)
        ? (s.stage as Stage | "pool")
        : undefined,
    source: SOURCES.includes(s.source as Source) ? (s.source as Source) : undefined,
    city: typeof s.city === "string" && s.city ? s.city : undefined,
    sort: SORTS.some((o) => o.value === s.sort) ? (s.sort as Sort) : undefined,
    page: typeof s.page === "number" && s.page > 1 ? s.page : undefined,
  }),
  component: Page,
});

const PAGE_SIZE = 20;

function Page() {
  const s = useSession();
  const search = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  const [q, setQ] = useState(search.q ?? "");
  const [selected, setSelected] = useState<DatabaseRow | null>(null);
  const page = search.page ?? 1;
  const patch = (p: Partial<Search>) =>
    navigate({ search: (prev) => ({ ...prev, ...p }), replace: true });

  useEffect(() => setQ(search.q ?? ""), [search.q]);
  useEffect(() => {
    const t = setTimeout(() => {
      if (q !== (search.q ?? "")) void patch({ q: q || undefined, page: undefined });
    }, 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);

  const data = useApi(
    () =>
      searchDatabase({
        q: search.q,
        stage: search.stage,
        source: search.source,
        city: search.city,
        sort: search.sort ?? "applied-desc",
        page,
        pageSize: PAGE_SIZE,
        entityIds: s.entityIdsInView,
      }),
    [
      search.q,
      search.stage,
      search.source,
      search.city,
      search.sort,
      page,
      s.entityIdsInView.join(","),
    ],
  );
  const total = data.data?.total ?? 0;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const rows = data.data?.items ?? [];

  const active = !!(search.q || search.stage || search.source || search.city);

  return (
    <div>
      <PageHeader
        title="SBP Database"
        description="Every candidate SBP Group has recorded. Recruitments search it for matches."
        actions={<ImportCsvButton />}
      />

      <Panel flush>
        <div className="flex flex-wrap items-center gap-2 border-b px-4 py-3">
          <div className="relative w-full sm:w-60">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search candidates"
              aria-label="Search candidates"
              className="h-9 pl-8"
            />
          </div>
          <Select
            value={search.stage ?? "all"}
            onValueChange={(v) =>
              patch({ stage: v === "all" ? undefined : (v as Stage | "pool"), page: undefined })
            }
          >
            <SelectTrigger className="h-9 w-auto min-w-36 gap-2" aria-label="Stage">
              <SelectValue placeholder="Stage" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All stages</SelectItem>
              <SelectItem value="pool">Not in a recruitment</SelectItem>
              {STAGES.map((st) => (
                <SelectItem key={st} value={st}>
                  {STAGE_LABEL[st]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select
            value={search.source ?? "all"}
            onValueChange={(v) =>
              patch({ source: v === "all" ? undefined : (v as Source), page: undefined })
            }
          >
            <SelectTrigger className="h-9 w-auto min-w-36 gap-2" aria-label="Source">
              <SelectValue placeholder="Source" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All sources</SelectItem>
              {SOURCES.map((src) => (
                <SelectItem key={src} value={src}>
                  {SOURCE_LABEL[src]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Input
            aria-label="City"
            value={search.city ?? ""}
            onChange={(e) => patch({ city: e.target.value || undefined, page: undefined })}
            placeholder="City"
            className="h-9 w-full sm:w-36"
          />
          {active ? (
            <Button
              variant="ghost"
              size="sm"
              className="text-muted-foreground"
              onClick={() => {
                setQ("");
                void navigate({ search: (prev) => ({ sort: prev.sort }), replace: true });
              }}
            >
              <X /> Clear filters
            </Button>
          ) : null}
          <div className="ml-auto flex items-center gap-3">
            <span className="text-sm text-muted-foreground tabular">
              {data.data ? `${num(total)} candidate${total === 1 ? "" : "s"}` : ""}
            </span>
            <Select
              value={search.sort ?? "applied-desc"}
              onValueChange={(v) => patch({ sort: v as Sort, page: undefined })}
            >
              <SelectTrigger className="h-9 w-auto gap-2" aria-label="Sort">
                <ArrowUpDown className="h-4 w-4 text-muted-foreground" />
                <SelectValue placeholder="Sort" />
              </SelectTrigger>
              <SelectContent align="end">
                {SORTS.map((o) => (
                  <SelectItem key={o.value} value={o.value}>
                    {titleNode(o.label)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        {data.loading && !data.data ? (
          <LoadingBlock label="Loading candidates" />
        ) : !rows.length ? (
          <EmptyState
            icon={Search}
            title="No candidates match these filters"
            description="Try a different keyword or clear the filters."
          />
        ) : (
          <Table className="min-w-[1080px] table-fixed">
            <colgroup>
              <col className="w-[18%]" />
              <col className="w-[13%]" />
              <col className="w-[11%]" />
              <col className="w-[13%]" />
              <col className="w-[11%]" />
              <col className="w-[14%]" />
              <col className="w-[10%]" />
              <col className="w-[10%]" />
            </colgroup>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="pl-4">Candidate</TableHead>
                <TableHead>Applied For</TableHead>
                <TableHead>Stage</TableHead>
                <TableHead>Source</TableHead>
                <TableHead>City</TableHead>
                <TableHead>Phone</TableHead>
                <TableHead className="text-right">Expected Salary</TableHead>
                <TableHead className="pr-4 text-right">Applied</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((c) => (
                <TableRow key={c.id} onClick={() => setSelected(c)} className="cursor-pointer">
                  <TableCell className="pl-4">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <CandidatePhoto c={c} round className="h-7 w-7 shrink-0 text-[11px]" />
                      <span className="truncate font-medium">{c.name}</span>
                    </div>
                  </TableCell>
                  <TableCell className="truncate" title={c.appliedFor}>
                    {c.appliedFor}
                  </TableCell>
                  <TableCell className="truncate">
                    {c.recruitmentId === null ? (
                      <span className="text-muted-foreground">Not in a recruitment</span>
                    ) : c.excluded ? (
                      <StatusBadge tone="danger">{`Rejected, ${STAGE_LABEL[c.stage].toLowerCase()}`}</StatusBadge>
                    ) : (
                      <StatusBadge tone="neutral">{STAGE_LABEL[c.stage]}</StatusBadge>
                    )}
                  </TableCell>
                  <TableCell title={sourceDetail(c)}>
                    <span className="flex min-w-0 items-center gap-1.5">
                      <SourceIcon source={c.source} />
                      <span className="truncate">{SOURCE_LABEL[c.source]}</span>
                    </span>
                  </TableCell>
                  <TableCell className="truncate" title={c.city ?? undefined}>
                    {c.city ?? "-"}
                  </TableCell>
                  <TableCell className="truncate tabular text-muted-foreground">
                    {c.phone ?? "-"}
                  </TableCell>
                  <TableCell className="text-right tabular">
                    {c.expectedSalary ? idr(c.expectedSalary) : "-"}
                  </TableCell>
                  <TableCell className="pr-4 text-right tabular text-muted-foreground">
                    {fmtDate(c.appliedAt)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
        {rows.length ? (
          <div className="flex items-center justify-between gap-3 border-t px-4 py-3 text-sm">
            <span className="text-muted-foreground tabular">
              Page {page} of {pages}
            </span>
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={page <= 1}
                onClick={() => patch({ page: page - 1 > 1 ? page - 1 : undefined })}
              >
                <ChevronLeft /> Previous
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={page >= pages}
                onClick={() => patch({ page: page + 1 })}
              >
                Next <ChevronRight />
              </Button>
            </div>
          </div>
        ) : null}
      </Panel>

      <DatabaseDetailDialog c={selected} onClose={() => setSelected(null)} />
    </div>
  );
}

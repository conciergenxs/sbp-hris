import { useEffect, useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { ArrowUpDown, ChevronLeft, ChevronRight, Search } from "lucide-react";
import { LoadingBlock, PageHeader } from "@/components/app/page";
import { StatusBadge } from "@/components/app/status-badge";
import { Button } from "@/components/ui/button";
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
import { CandidatePhoto, SourceIcon } from "@/components/recruitment/shared";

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
const TRIGGER =
  "h-10 rounded-lg border-0 bg-transparent shadow-none hover:bg-muted/60 focus-visible:ring-0";

function Divider() {
  return <div className="hidden h-6 w-px shrink-0 bg-border md:block" aria-hidden />;
}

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

  return (
    <div className="space-y-5">
      <PageHeader
        className="mb-1"
        title="SBP Database"
        description="Every candidate ever recorded across SBP Group's recruitments. Recruitments that search the SBP Database pull matching profiles from here."
        actions={
          <>
            <span className="text-sm text-muted-foreground tabular">
              {data.data ? `${num(total)} candidate${total === 1 ? "" : "s"}` : "-"}
            </span>
            <ImportCsvButton />
          </>
        }
      />

      <div className="flex flex-col gap-1 rounded-xl border bg-card p-1.5 shadow-[0_1px_2px_rgba(58,18,54,0.04)] md:flex-row md:items-center">
        <label className="relative flex min-w-0 flex-1 items-center">
          <Search className="pointer-events-none absolute left-3 h-4 w-4 text-muted-foreground" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search name, email or phone"
            aria-label="Search candidates"
            className="h-10 w-full rounded-lg bg-transparent pl-9 pr-3 text-sm placeholder:text-muted-foreground focus-visible:bg-muted/40 focus-visible:outline-none"
          />
        </label>
        <div className="grid grid-cols-2 gap-1 md:flex md:items-center">
          <Divider />
          <Select
            value={search.stage ?? "all"}
            onValueChange={(v) =>
              patch({ stage: v === "all" ? undefined : (v as Stage | "pool"), page: undefined })
            }
          >
            <SelectTrigger className={`${TRIGGER} md:w-[180px]`} aria-label="Stage">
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
          <Divider />
          <Select
            value={search.source ?? "all"}
            onValueChange={(v) =>
              patch({ source: v === "all" ? undefined : (v as Source), page: undefined })
            }
          >
            <SelectTrigger className={`${TRIGGER} md:w-[160px]`} aria-label="Source">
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
          <Divider />
          <input
            aria-label="City"
            value={search.city ?? ""}
            onChange={(e) => patch({ city: e.target.value || undefined, page: undefined })}
            placeholder="City"
            className="h-10 rounded-lg bg-transparent px-3 text-sm placeholder:text-muted-foreground focus-visible:bg-muted/40 focus-visible:outline-none md:w-[130px]"
          />
          <Divider />
          <Select
            value={search.sort ?? "applied-desc"}
            onValueChange={(v) => patch({ sort: v as Sort, page: undefined })}
          >
            <SelectTrigger className={`${TRIGGER} md:w-[170px]`} aria-label="Sort">
              <ArrowUpDown className="h-4 w-4 text-muted-foreground" />
              <SelectValue placeholder="Sort" />
            </SelectTrigger>
            <SelectContent>
              {SORTS.map((o) => (
                <SelectItem key={o.value} value={o.value}>
                  {o.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border bg-card shadow-[0_1px_2px_rgba(58,18,54,0.04)]">
        {data.loading && !data.data ? (
          <LoadingBlock label="Loading candidates" />
        ) : !rows.length ? (
          <div className="py-16 text-center text-sm text-muted-foreground">
            No candidates match these filters.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1040px] table-fixed text-sm">
              <colgroup>
                <col className="w-[20%]" />
                <col className="w-[14%]" />
                <col className="w-[17%]" />
                <col className="w-[11%]" />
                <col className="w-[17%]" />
                <col className="w-[11%]" />
                <col className="w-[10%]" />
              </colgroup>
              <thead>
                <tr className="border-b bg-muted/40 text-left text-xs text-muted-foreground">
                  <th className="px-4 py-3 font-medium">Candidate</th>
                  <th className="px-4 py-3 font-medium">Stage</th>
                  <th className="px-4 py-3 font-medium">Source</th>
                  <th className="px-4 py-3 font-medium">City</th>
                  <th className="px-4 py-3 font-medium">Contact</th>
                  <th className="px-4 py-3 text-right font-medium">Expected salary</th>
                  <th className="px-4 py-3 text-right font-medium">Applied</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {rows.map((c) => (
                  <tr
                    key={c.id}
                    onClick={() => setSelected(c)}
                    className="cursor-pointer align-middle hover:bg-muted/40"
                  >
                    <td className="px-4 py-3">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <CandidatePhoto c={c} round className="h-8 w-8 shrink-0 text-xs" />
                        <div className="min-w-0">
                          <div className="truncate font-medium">{c.name}</div>
                          <div className="truncate text-xs text-muted-foreground">
                            {c.appliedFor}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="overflow-hidden px-4 py-3">
                      {c.recruitmentId === null ? (
                        <StatusBadge tone="plum" dot={false}>
                          Not in a recruitment
                        </StatusBadge>
                      ) : (
                        <StatusBadge tone={c.excluded ? "danger" : "neutral"} dot={c.excluded}>
                          {c.excluded ? `${STAGE_LABEL[c.stage]}, rejected` : STAGE_LABEL[c.stage]}
                        </StatusBadge>
                      )}
                    </td>
                    <td className="px-4 py-3 text-foreground/80">
                      <div className="flex min-w-0 items-center gap-1.5">
                        <SourceIcon source={c.source} />
                        <span className="truncate">{SOURCE_LABEL[c.source]}</span>
                      </div>
                      {c.databaseOrigin ? (
                        <div
                          className="truncate text-xs text-muted-foreground"
                          title={c.databaseOrigin.label}
                        >
                          {c.databaseOrigin.label}
                        </div>
                      ) : c.importFile ? (
                        <div
                          className="truncate text-xs text-muted-foreground"
                          title={c.importFile}
                        >
                          {c.importFile}
                        </div>
                      ) : null}
                    </td>
                    <td className="truncate px-4 py-3 text-foreground/80">{c.city ?? "-"}</td>
                    <td className="min-w-0 px-4 py-3 text-foreground/80">
                      <div className="truncate">{c.email ?? "-"}</div>
                      {c.phone ? (
                        <div className="truncate text-xs text-muted-foreground">{c.phone}</div>
                      ) : null}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right tabular text-foreground/80">
                      {c.expectedSalary ? idr(c.expectedSalary) : "-"}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right tabular text-muted-foreground">
                      {fmtDate(c.appliedAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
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
      </div>

      <DatabaseDetailDialog c={selected} onClose={() => setSelected(null)} />
    </div>
  );
}

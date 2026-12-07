import { useMemo, useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { ArrowDownUp, Plus, Search, Upload } from "lucide-react";
import { PageHeader, Panel } from "@/components/app/page";
import { DataTable, type Column } from "@/components/app/data-table";
import { PersonAvatar } from "@/components/app/person";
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
  ACTIVE_STAGES,
  listCandidateDatabase,
  listJobs,
  STAGE_LABEL,
  type CandidateSource,
  type DatabaseRow,
  type TalentProfile,
} from "@/lib/api/recruitment";
import {
  SOURCE_LABEL,
  SourceBadge,
  StageBadge,
  scopeKey,
  useRecruitScope,
  useRecruitmentLive,
} from "@/components/recruitment/shared";
import { CandidateSheet } from "@/components/recruitment/candidate-sheet";
import { AddToJobDialog, TalentSheet } from "@/components/recruitment/talent";
import { ImportCsvDialog } from "@/components/recruitment/import-dialog";

export const Route = createFileRoute("/_app/recruitment/candidates")({
  validateSearch: (s: Record<string, unknown>): { candidate?: string; talent?: string } => ({
    candidate: typeof s.candidate === "string" ? s.candidate : undefined,
    talent: typeof s.talent === "string" ? s.talent : undefined,
  }),
  component: Page,
});

type StageFilter = "all" | DatabaseRow["stage"];
type SortKey = "newest" | "name";

const TRIGGER =
  "h-10 rounded-lg border-0 bg-transparent px-3 text-sm shadow-none hover:bg-muted/60 focus-visible:ring-0";

function Divider() {
  return <div className="hidden h-6 w-px shrink-0 bg-border md:block" aria-hidden />;
}

function Page() {
  useRecruitmentLive();
  const scope = useRecruitScope();
  const session = useSession();
  const canManage = session.role.key !== "manager";
  const search = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  const { data: rows, loading } = useApi(() => listCandidateDatabase(scope), [scopeKey(scope)]);
  const { data: jobs } = useApi(() => listJobs(scope), [scopeKey(scope)]);
  const [q, setQ] = useState("");
  const [stage, setStage] = useState<StageFilter>("all");
  const [source, setSource] = useState<"all" | CandidateSource>("all");
  const [city, setCity] = useState("all");
  const [sort, setSort] = useState<SortKey>("newest");
  const [importOpen, setImportOpen] = useState(false);
  const [adding, setAdding] = useState<Pick<TalentProfile, "id" | "name" | "family"> | null>(null);

  const all = useMemo(() => rows ?? [], [rows]);
  const cities = useMemo(() => [...new Set(all.map((r) => r.city))].sort(), [all]);
  const sources = useMemo(
    () =>
      (Object.keys(SOURCE_LABEL) as CandidateSource[]).filter((s) =>
        all.some((r) => r.source === s),
      ),
    [all],
  );
  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const digits = needle.replace(/\D/g, "");
    const out = all.filter(
      (r) =>
        (!needle ||
          `${r.name} ${r.email} ${r.role}`.toLowerCase().includes(needle) ||
          (digits.length >= 3 && r.phone.replace(/\D/g, "").includes(digits))) &&
        (stage === "all" || r.stage === stage) &&
        (source === "all" || r.source === source) &&
        (city === "all" || r.city === city),
    );
    return sort === "name"
      ? [...out].sort((a, b) => a.name.localeCompare(b.name))
      : [...out].sort((a, b) => b.appliedAt.localeCompare(a.appliedAt));
  }, [all, q, stage, source, city, sort]);

  const openRow = (r: DatabaseRow) =>
    navigate({
      search: r.kind === "talent" ? { talent: r.id } : { candidate: r.id },
      replace: true,
    });

  const columns: Column<DatabaseRow>[] = [
    {
      key: "name",
      header: "Candidate",
      csv: (r) => r.name,
      cell: (r) => (
        <div className="flex min-w-[11rem] max-w-[13rem] items-center gap-2.5">
          <PersonAvatar name={r.name} hue={r.hue} size={32} />
          <div className="min-w-0 leading-tight">
            <p className="truncate font-medium">{r.name}</p>
            <p className="truncate text-xs text-muted-foreground">{r.role}</p>
          </div>
        </div>
      ),
    },
    {
      key: "stage",
      header: "Stage",
      csv: (r) => (r.stage === "talent-pool" ? "Talent pool" : STAGE_LABEL[r.stage]),
      cell: (r) => <StageBadge stage={r.stage} />,
    },
    {
      key: "source",
      header: "Source",
      csv: (r) => SOURCE_LABEL[r.source],
      cell: (r) => (
        <div className="min-w-[7rem] max-w-[10rem] leading-tight">
          <SourceBadge source={r.source} />
          <p className="mt-0.5 truncate text-xs text-muted-foreground">{r.origin}</p>
        </div>
      ),
    },
    {
      key: "city",
      header: "City",
      hideOnMobile: true,
      csv: (r) => r.city,
      cell: (r) => (
        <div className="min-w-[6rem] max-w-[9rem] leading-tight">
          <p className="truncate text-sm">{r.city}</p>
          {r.area !== r.city ? (
            <p className="truncate text-xs text-muted-foreground">{r.area}</p>
          ) : null}
        </div>
      ),
    },
    {
      key: "contact",
      header: "Contact",
      hideOnMobile: true,
      csv: (r) => `${r.email} ${r.phone}`,
      cell: (r) => (
        <div className="max-w-[11rem] leading-tight">
          <p className="truncate text-sm">{r.email}</p>
          <p className="truncate text-xs text-muted-foreground">{r.phone}</p>
        </div>
      ),
    },
    {
      key: "salary",
      header: "Expected salary",
      align: "right",
      csv: (r) => r.expectedSalary,
      cell: (r) => (
        <span className="whitespace-nowrap text-sm tabular">
          {r.expectedSalary ? idr(r.expectedSalary) : "-"}
        </span>
      ),
    },
    {
      key: "applied",
      header: "Applied",
      align: "right",
      csv: (r) => r.appliedAt.slice(0, 10),
      cell: (r) => (
        <span className="whitespace-nowrap text-sm text-muted-foreground">
          {fmtDate(r.appliedAt)}
        </span>
      ),
    },
    {
      key: "act",
      header: "",
      className: "w-px pl-0",
      cell: (r) =>
        r.kind === "talent" && canManage ? (
          <Button
            size="sm"
            variant="outline"
            className="h-8 whitespace-nowrap px-2"
            onClick={(e) => {
              e.stopPropagation();
              setAdding({ id: r.id, name: r.name, family: r.family });
            }}
          >
            <Plus /> Add to job
          </Button>
        ) : null,
    },
  ];

  return (
    <div>
      <PageHeader
        title="Candidate database"
        description="Every candidate ever recorded, across every job opening and the talent pool."
        actions={
          <>
            <span className="text-sm text-muted-foreground tabular">
              {num(filtered.length)} candidate{filtered.length === 1 ? "" : "s"}
            </span>
            {canManage ? (
              <Button variant="outline" onClick={() => setImportOpen(true)}>
                <Upload /> Import CSV
              </Button>
            ) : null}
          </>
        }
      />

      <div className="mb-4 flex flex-col gap-1 rounded-xl border bg-card p-1.5 shadow-[0_1px_2px_rgba(58,18,54,0.04)] md:flex-row md:items-center">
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
          <Select value={stage} onValueChange={(v) => setStage(v as StageFilter)}>
            <SelectTrigger className={`${TRIGGER} md:w-[170px]`} aria-label="Stage">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All stages</SelectItem>
              {[...ACTIVE_STAGES, "rejected" as const, "withdrawn" as const].map((s) => (
                <SelectItem key={s} value={s}>
                  {STAGE_LABEL[s]}
                </SelectItem>
              ))}
              <SelectItem value="talent-pool">Talent pool</SelectItem>
            </SelectContent>
          </Select>
          <Divider />
          <Select value={source} onValueChange={(v) => setSource(v as typeof source)}>
            <SelectTrigger className={`${TRIGGER} md:w-[150px]`} aria-label="Source">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All sources</SelectItem>
              {sources.map((s) => (
                <SelectItem key={s} value={s}>
                  {SOURCE_LABEL[s]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Divider />
          <Select value={city} onValueChange={setCity}>
            <SelectTrigger className={`${TRIGGER} md:w-[170px]`} aria-label="City">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All cities</SelectItem>
              {cities.map((c) => (
                <SelectItem key={c} value={c}>
                  {c}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Divider />
          <Select value={sort} onValueChange={(v) => setSort(v as SortKey)}>
            <SelectTrigger className={`${TRIGGER} md:w-[170px]`} aria-label="Sort">
              <div className="flex min-w-0 items-center gap-2">
                <ArrowDownUp className="h-4 w-4 shrink-0 text-muted-foreground" />
                <SelectValue />
              </div>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="newest">Newest applied</SelectItem>
              <SelectItem value="name">Name, A to Z</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      <Panel flush>
        <DataTable
          rows={rows ? filtered : undefined}
          loading={loading && !rows}
          columns={columns}
          rowKey={(r) => r.key}
          onRowClick={openRow}
          pageSize={20}
          emptyTitle={all.length ? "No candidates match" : "No candidates yet"}
          emptyDescription={
            all.length
              ? "Try a different stage, source or city, or clear the search."
              : "Applicants from JobStreet, the career page and referrals appear here. You can also import a CSV."
          }
        />
      </Panel>

      <CandidateSheet
        candidateId={search.candidate ?? null}
        onClose={() => navigate({ search: {}, replace: true })}
      />
      <TalentSheet
        talentId={search.talent ?? null}
        jobs={jobs ?? []}
        onClose={() => navigate({ search: {}, replace: true })}
      />
      <AddToJobDialog
        talent={adding}
        jobs={(jobs ?? []).filter((j) => j.status === "open")}
        onOpenChange={(v) => !v && setAdding(null)}
      />
      <ImportCsvDialog
        open={importOpen}
        onOpenChange={setImportOpen}
        jobs={jobs ?? []}
        entityId={session.entityIdsInView[0] ?? "ent-sbp"}
      />
    </div>
  );
}

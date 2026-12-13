import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { PageHeader } from "@/components/app/page";
import { StatusBadge } from "@/components/app/status-badge";
import { DataTable, type Column, type Filter } from "@/components/app/data-table";
import { useApi } from "@/lib/use-api";
import { useSession } from "@/lib/session";
import { fmtDate, idr } from "@/lib/format";
import {
  searchDatabase,
  SOURCE_LABEL,
  SOURCES,
  STAGE_LABEL,
  STAGES,
  type DatabaseRow,
} from "@/lib/api/recruitment";
import { DatabaseDetailDialog, ImportCsvButton } from "@/components/recruitment/database";
import { CandidatePhoto, SourceIcon, sourceDetail } from "@/components/recruitment/shared";

export const Route = createFileRoute("/_app/recruitment/candidates")({
  component: Page,
});

/** Truncated text with the full value on hover. */
const clip = (v: string | null | undefined, w: number) => (
  <span className="block truncate" style={{ maxWidth: w }} title={v ?? undefined}>
    {v || "-"}
  </span>
);

function Page() {
  const s = useSession();
  const [selected, setSelected] = useState<DatabaseRow | null>(null);

  // The whole database for the companies in view (a few hundred profiles); the
  // table searches, filters, sorts and pages it like every other list.
  const data = useApi(
    () =>
      searchDatabase({
        sort: "applied-desc",
        page: 1,
        pageSize: 100_000,
        entityIds: s.entityIdsInView,
      }),
    [s.entityIdsInView.join(",")],
  );
  const rows = data.data?.items;

  const cities = useMemo(
    () =>
      [...new Set((rows ?? []).map((c) => c.city).filter((c): c is string => !!c))].sort((a, b) =>
        a.localeCompare(b),
      ),
    [rows],
  );

  const filters: Filter<DatabaseRow>[] = [
    {
      key: "stage",
      label: "Stages",
      options: [
        { value: "pool", label: "Not in a recruitment" },
        ...STAGES.map((st) => ({ value: st, label: STAGE_LABEL[st] })),
      ],
      match: (c, v) =>
        v === "pool" ? c.recruitmentId === null : c.recruitmentId !== null && c.stage === v,
    },
    {
      key: "source",
      label: "Sources",
      options: SOURCES.map((src) => ({ value: src, label: SOURCE_LABEL[src] })),
      match: (c, v) => c.source === v,
    },
    {
      key: "city",
      label: "Cities",
      options: cities.map((c) => ({ value: c, label: c })),
      match: (c, v) => c.city === v,
    },
  ];

  const columns: Column<DatabaseRow>[] = [
    {
      key: "name",
      header: "Candidate",
      cell: (c) => (
        <div className="flex min-w-0 items-center gap-2.5">
          <CandidatePhoto c={c} round className="h-7 w-7 shrink-0 text-[11px]" />
          <span className="truncate font-medium">{c.name}</span>
        </div>
      ),
      sort: (c) => c.name,
      csv: (c) => c.name,
    },
    {
      key: "applied-for",
      header: "Applied for",
      cell: (c) => clip(c.appliedFor, 150),
      sort: (c) => c.appliedFor,
      csv: (c) => c.appliedFor,
    },
    {
      key: "stage",
      header: "Stage",
      cell: (c) =>
        c.recruitmentId === null ? (
          <span className="whitespace-nowrap text-muted-foreground">Not in a recruitment</span>
        ) : c.excluded ? (
          <StatusBadge tone="danger">{`Rejected, ${STAGE_LABEL[c.stage].toLowerCase()}`}</StatusBadge>
        ) : (
          <StatusBadge tone="neutral">{STAGE_LABEL[c.stage]}</StatusBadge>
        ),
      sort: (c) => (c.recruitmentId === null ? "" : STAGE_LABEL[c.stage]),
    },
    {
      key: "source",
      header: "Source",
      cell: (c) => (
        <span
          className="flex min-w-0 items-center gap-1.5 whitespace-nowrap"
          title={sourceDetail(c)}
        >
          <SourceIcon source={c.source} />
          {SOURCE_LABEL[c.source]}
        </span>
      ),
      sort: (c) => SOURCE_LABEL[c.source],
      csv: (c) => SOURCE_LABEL[c.source],
    },
    {
      key: "city",
      header: "City",
      cell: (c) => clip(c.city, 130),
      sort: (c) => c.city ?? "",
      csv: (c) => c.city,
    },
    {
      key: "phone",
      header: "Phone",
      cell: (c) => <span className="whitespace-nowrap tabular">{c.phone ?? "-"}</span>,
      csv: (c) => c.phone,
      optional: "hidden",
    },
    {
      key: "salary",
      header: "Expected salary",
      cell: (c) => (
        <span className="whitespace-nowrap tabular">
          {c.expectedSalary ? idr(c.expectedSalary) : "-"}
        </span>
      ),
      sort: (c) => c.expectedSalary ?? 0,
      csv: (c) => c.expectedSalary,
    },
    {
      key: "applied",
      header: "Applied",
      icon: null,
      cell: (c) => <span className="whitespace-nowrap tabular">{fmtDate(c.appliedAt)}</span>,
      sort: (c) => c.appliedAt,
      csv: (c) => c.appliedAt,
    },
  ];

  return (
    <div>
      <PageHeader
        title="SBP Database"
        description="Every candidate SBP Group has recorded. Recruitments search it for matches."
        actions={<ImportCsvButton />}
      />

      <DataTable
        layout="detached"
        rows={rows}
        loading={data.loading}
        columns={columns}
        rowKey={(c) => c.id}
        searchText={(c) => `${c.name} ${c.email ?? ""} ${c.appliedFor} ${c.phone ?? ""}`}
        searchPlaceholder="Search name, role, email or phone"
        filters={filters}
        onRowClick={setSelected}
        initialSort={{ key: "applied", dir: "desc" }}
        exportName="sbp-database"
        emptyTitle="No candidates yet"
        emptyDescription="Import a CSV or open a recruitment to start filling the database."
      />

      <DatabaseDetailDialog c={selected} onClose={() => setSelected(null)} />
    </div>
  );
}

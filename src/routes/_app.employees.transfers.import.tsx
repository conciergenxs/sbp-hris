/**
 * Import transfers (Talenta: Employee transfer › Import). One row per
 * transfer; each row is checked against the employee's current placement and
 * the company masters, then sent for approval like a transfer made by hand.
 */
import { useMemo, useState } from "react";
import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import { SHOW_TRANSFER_IMPORT } from "@/lib/features";
import { CircleCheck } from "lucide-react";
import { PageHeader, Panel } from "@/components/app/page";
import { EmployeeCell } from "@/components/app/person";
import { Button } from "@/components/ui/button";
import { ImportFlow, type ImportColumn } from "@/components/employees/import-flow";
import {
  createTransfer,
  listTransfers,
  TRANSFER_TYPES,
  type NewTransferInput,
  type TransferRecord,
} from "@/lib/api/employees";
import { useApi } from "@/lib/use-api";
import { useScope, useSession } from "@/lib/session";
import {
  branches,
  departments,
  EMPLOYMENT_STATUSES,
  entityById,
  jobLevels,
  jobPositions,
  levelById,
  type EmploymentStatus,
} from "@/mocks/data/company";
import { employees, type Employee } from "@/mocks/data/employees";
import { placementOf, type Placement, type TransferType } from "@/mocks/employees/store";
import { placementSummary } from "@/mocks/employees/labels";
import { fmtDate, idr, num } from "@/lib/format";
import { parseYmd, today, ymd } from "@/mocks/dates";

export const Route = createFileRoute("/_app/employees/transfers/import")({
  beforeLoad: () => {
    if (!SHOW_TRANSFER_IMPORT) throw redirect({ to: "/employees/transfers" });
  },
  component: Page,
});

const COLUMNS: ImportColumn[] = [
  { key: "employeeId", label: "Employee ID", required: true, hint: "for example BHJ-0012" },
  { key: "type", label: "Transfer type", required: true, hint: TRANSFER_TYPES.join(", ") },
  { key: "effectiveDate", label: "Effective date", required: true, hint: "YYYY-MM-DD" },
  { key: "site", label: "Site", required: true },
  { key: "department", label: "Department", required: true },
  { key: "position", label: "Job position", required: true },
  { key: "level", label: "Job level", required: true },
  {
    key: "status",
    label: "Employment status",
    required: true,
    hint: EMPLOYMENT_STATUSES.join(", "),
  },
  { key: "endDate", label: "End date", hint: "needed unless Permanent" },
  { key: "basicSalary", label: "Basic salary", required: true, hint: "at least the site UMK" },
  { key: "manager", label: "Manager employee ID", hint: "leave empty to keep the manager" },
  { key: "reason", label: "Reason" },
];

const PREVIEW = [
  { key: "employeeId", label: "Employee ID" },
  { key: "type", label: "Transfer type" },
  { key: "position", label: "Job position" },
  { key: "site", label: "Site" },
];

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
const isDate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(parseYmd(s).getTime());
const addMonths = (d: string, n: number) => {
  const x = parseYmd(d);
  return ymd(new Date(x.getFullYear(), x.getMonth() + n, x.getDate() - 1));
};

type Parsed = Omit<NewTransferInput, "requireApproval" | "createdById">;

function checkRow(
  v: Record<string, string>,
  all: Record<string, string>[],
  pending: Set<string>,
  visible: (e: Employee) => boolean,
): { errors: string[]; parsed?: Parsed } {
  const errors: string[] = [];
  const e = employees.find((x) => same(x.employeeId, v.employeeId));
  if (!v.employeeId) errors.push("Employee ID is required.");
  else if (!e || !visible(e)) errors.push(`No employee with ID ${v.employeeId}.`);
  else if (!e.active || e.resignDate) errors.push(`${e.fullName} is resigning or has left.`);
  else if (pending.has(e.id))
    errors.push(`${e.fullName} already has a transfer waiting for approval.`);
  if (v.employeeId && all.filter((r) => same(r.employeeId, v.employeeId)).length > 1)
    errors.push("This employee appears more than once in the file.");

  const type = TRANSFER_TYPES.find((t) => same(t, v.type));
  if (!type) errors.push(`Transfer type must be one of ${TRANSFER_TYPES.join(", ")}.`);

  if (!isDate(v.effectiveDate)) errors.push("Effective date must be YYYY-MM-DD.");
  else if (e && v.effectiveDate <= e.joinDate)
    errors.push("Effective date is before the join date.");

  const site = branches.find((b) => same(b.name, v.site));
  if (!site) errors.push(`Site "${v.site}" doesn't exist. Check the name in Settings › Sites.`);
  const dept = departments.find((d) => same(d.name, v.department));
  if (!dept) errors.push(`Department "${v.department}" doesn't exist.`);
  else if (site && !dept.entityIds.includes(site.entityId))
    errors.push(`${dept.name} isn't a department of ${entityById(site.entityId)?.shortName}.`);
  const pos = jobPositions.find(
    (p) => same(p.name, v.position) && (!dept || p.departmentId === dept.id),
  );
  if (!pos)
    errors.push(`Job position "${v.position}" isn't in ${dept?.name ?? "that department"}.`);
  const level = jobLevels.find(
    (l) =>
      same(l.name, v.level) || same(`${l.name} (${l.grade})`, v.level) || same(l.grade, v.level),
  );
  if (!level) errors.push(`Job level "${v.level}" doesn't exist.`);

  const status = EMPLOYMENT_STATUSES.find((s) => same(s, v.status)) as EmploymentStatus | undefined;
  if (!status) errors.push(`Employment status must be one of ${EMPLOYMENT_STATUSES.join(", ")}.`);
  let end: string | null = null;
  if (status && status !== "Permanent") {
    if (!isDate(v.endDate)) errors.push(`${status} needs an end date (YYYY-MM-DD).`);
    else if (isDate(v.effectiveDate) && v.endDate <= v.effectiveDate)
      errors.push("End date must be after the effective date.");
    else if (status === "Internship" && v.endDate > addMonths(v.effectiveDate, 12))
      errors.push("An internship can last at most a year.");
    else end = v.endDate;
  }

  const salary = Number(v.basicSalary.replace(/[.,\s]/g, ""));
  if (!v.basicSalary || !Number.isFinite(salary) || salary <= 0)
    errors.push("Basic salary must be a number.");
  else if (site && salary < site.umk)
    errors.push(`Basic salary is below the ${site.city} UMK (${idr(site.umk)}).`);

  let managerId = e?.managerId ?? null;
  if (v.manager) {
    const m = employees.find((x) => same(x.employeeId, v.manager));
    if (!m || !m.active) errors.push(`Manager ${v.manager} isn't an active employee.`);
    else if (e && m.id === e.id) errors.push("An employee can't be their own manager.");
    else managerId = m.id;
  }

  if (errors.length || !e || !type || !site || !dept || !pos || !level || !status)
    return { errors };
  const to: Placement = {
    entityId: site.entityId,
    branchId: site.id,
    departmentId: dept.id,
    positionId: pos.id,
    levelId: level.id,
    status,
    contractEnd: end,
    managerId,
    basicSalary: salary,
  };
  if (JSON.stringify(placementOf(e)) === JSON.stringify(to))
    return { errors: ["Nothing changes. Fill in the new placement."] };
  return {
    errors: [],
    parsed: { employeeId: e.id, type, effectiveDate: v.effectiveDate, to, reason: v.reason },
  };
}

/** Rows that read like a real month of transfers at SBP, with two typical mistakes. */
function sampleRows(pending: Set<string>): Record<string, string>[] {
  const free = (pred: (e: Employee) => boolean) =>
    employees.find((e) => e.active && !e.resignDate && !pending.has(e.id) && pred(e));
  const t = today();
  const eff = ymd(new Date(t.getFullYear(), t.getMonth() + 1, 1));
  const lv = (id: string) => levelById(id)?.name ?? "";
  const pos = (id: string) => jobPositions.find((p) => p.id === id)!;
  const row = (
    e: Employee | undefined,
    type: TransferType,
    o: Partial<Record<string, string>>,
  ): Record<string, string> | null => {
    if (!e) return null;
    const p = placementOf(e);
    return {
      employeeId: e.employeeId,
      type,
      effectiveDate: eff,
      site: branches.find((b) => b.id === p.branchId)?.name ?? "",
      department: departments.find((d) => d.id === p.departmentId)?.name ?? "",
      position: pos(p.positionId).name,
      level: lv(p.levelId),
      status: p.status,
      // A contract that ends before the move gets a fresh term in the sample.
      endDate:
        p.status === "Permanent"
          ? ""
          : p.contractEnd && p.contractEnd > eff
            ? p.contractEnd
            : addMonths(eff, 12),
      basicSalary: String(p.basicSalary),
      manager: "",
      reason: "",
      ...o,
    } as Record<string, string>;
  };
  const operator = free((e) => e.positionId === "pos-operator" && e.branchId === "br-cikupa");
  const sewing = free((e) => e.positionId === "pos-sewing" && e.branchId === "br-cikarang");
  const contract = free(
    (e) => e.status === "Contract" && e.id !== operator?.id && e.id !== sewing?.id,
  );
  const picker = free((e) => e.positionId === "pos-picker" && e.branchId === "br-kapuk");
  const qc = free((e) => e.positionId === "pos-qc" && e.branchId === "br-cikupa");
  const round = (n: number) => String(Math.round(n / 50_000) * 50_000);
  return [
    row(operator, "Promotion", {
      position: pos("pos-line-lead").name,
      level: lv(pos("pos-line-lead").levelId),
      basicSalary: operator ? round(operator.basicSalary * 1.15) : "",
      reason: "Leads the new bag assembly line",
    }),
    row(sewing, "Rotation", {
      position: pos("pos-assembly").name,
      reason: "Cross-training for the year-end peak",
    }),
    row(contract, "Status change", {
      status: "Permanent",
      endDate: "",
      reason: "Passed the contract review",
    }),
    row(picker, "Mutation", {
      site: "Gudang Dadap",
      reason: "Supports the factory finished-goods store",
    }),
    // Mistakes: an ID that doesn't exist, and a salary under the UMK.
    {
      employeeId: "BHJ-0999",
      type: "Mutation",
      effectiveDate: eff,
      site: "Gudang Dadap",
      department: "Production",
      position: "Production Operator",
      level: lv("lv-9"),
      status: "Contract",
      endDate: ymd(new Date(t.getFullYear() + 1, 11, 31)),
      basicSalary: "5600000",
      manager: "",
      reason: "",
    },
    row(qc, "Mutation", {
      site: "Gudang Dadap",
      basicSalary: "4500000",
      reason: "Moves to the plating QC station",
    }),
  ].filter((r): r is Record<string, string> => !!r);
}

function Page() {
  const session = useSession();
  const scope = useScope();
  const { data } = useApi(listTransfers, []);
  const [created, setCreated] = useState<TransferRecord[]>([]);
  const pending = useMemo(
    () => new Set((data ?? []).filter((t) => t.status === "pending").map((t) => t.employeeId)),
    [data],
  );
  const sample = useMemo(() => sampleRows(pending), [pending]);

  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader
        title="Import transfers"
        description="Record many promotions, mutations or status changes at once. Each row goes through the usual approval."
        breadcrumb={[
          { label: "Employee directory", to: "/employees" },
          { label: "Employee transfer", to: "/employees/transfers" },
          { label: "Import transfers" },
        ]}
      />
      <ImportFlow<Parsed>
        templateName="import-transfers"
        columns={COLUMNS}
        sampleRows={sample.map((r) => COLUMNS.map((c) => r[c.key] ?? ""))}
        check={(v, all) => checkRow(v, all, pending, scope.visibleEmployee)}
        previewColumns={PREVIEW}
        noun={["transfer", "transfers"]}
        submitLabel={(n) => `Submit ${num(n)} ${n === 1 ? "transfer" : "transfers"}`}
        successMessage={(n) => `${n} ${n === 1 ? "transfer" : "transfers"} sent for approval`}
        templateNote={
          <p className="mt-1 text-sm text-muted-foreground">
            Write the full new placement on each row, also the fields that stay the same. Names of
            sites, departments, positions and levels must match Settings. A site in another company
            makes it a move between companies; the new employee ID is given on the effective date.
          </p>
        }
        onSubmit={async (items) => {
          const out: TransferRecord[] = [];
          for (const it of items)
            out.push(
              await createTransfer({
                ...it,
                requireApproval: true,
                createdById: session.employee.id,
              }),
            );
          setCreated(out);
          return out.length;
        }}
        renderDone={(n, reset) => (
          <Panel>
            <div className="flex items-start gap-4">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-success/10 text-success">
                <CircleCheck className="h-5 w-5" />
              </span>
              <div className="min-w-0 flex-1">
                <h2 className="text-lg font-semibold">
                  {num(n)} {n === 1 ? "transfer" : "transfers"} sent for approval
                </h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  Each one waits for the employee&apos;s manager and Human Capital, then takes
                  effect on its date.
                </p>
              </div>
            </div>
            <ul className="mt-5 divide-y rounded-lg border">
              {created.map((t) => (
                <li key={t.id} className="flex items-center gap-4 px-4 py-3">
                  <EmployeeCell employeeId={t.employeeId} className="min-w-0 flex-1" />
                  <span className="hidden w-32 text-sm font-semibold text-primary tabular sm:block">
                    {t.number}
                  </span>
                  <span className="hidden w-28 text-sm sm:block">{t.type}</span>
                  <span className="hidden min-w-0 flex-1 truncate text-sm text-muted-foreground md:block">
                    {placementSummary(t.from, t.to)}
                  </span>
                  <span className="w-24 text-right text-sm text-muted-foreground tabular">
                    {fmtDate(t.effectiveDate)}
                  </span>
                </li>
              ))}
            </ul>
            <div className="mt-5 flex flex-wrap justify-end gap-2">
              <Button variant="outline" onClick={reset}>
                Import another file
              </Button>
              <Button asChild>
                <Link to="/employees/transfers">Go to employee transfer</Link>
              </Button>
            </div>
          </Panel>
        )}
      />
    </div>
  );
}

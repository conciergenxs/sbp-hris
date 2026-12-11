/**
 * The employer (PT) as a table column and filter. Lists show the company,
 * not the work site, unless the question is where someone physically is.
 * The full legal name on one line; if a column is too narrow it is cut with
 * "…" and the whole name shows on hover.
 */
import type { Column, Filter } from "@/components/app/data-table";
import { entities, entityById } from "@/mocks/data/company";
import { employeeById } from "@/mocks/data/employees";

export const companyName = (entityId: string | null | undefined) =>
  entityById(entityId ?? "")?.legalName ?? "";

export function CompanyText({ entityId }: { entityId: string | null | undefined }) {
  const name = companyName(entityId);
  return name ? (
    <span className="block max-w-[12rem] truncate whitespace-nowrap" title={name}>
      {name}
    </span>
  ) : (
    <span className="text-muted-foreground">-</span>
  );
}

/** A "Company" column; place it right after the name column. */
export function companyColumn<T>(
  entityOf: (row: T) => string | null | undefined,
  extra?: Partial<Column<T>>,
): Column<T> {
  return {
    key: "company",
    header: "Company",
    cell: (r) => <CompanyText entityId={entityOf(r)} />,
    sort: (r) => companyName(entityOf(r)),
    csv: (r) => companyName(entityOf(r)),
    ...extra,
  };
}

/**
 * A "Companies" filter over the companies in view. Returns no filter when
 * only one company is in view (the header switcher already narrows it).
 */
export function companyFilter<T>(
  entityIdsInView: string[],
  entityOf: (row: T) => string | null | undefined,
): Filter<T>[] {
  const list = entities.filter((e) => entityIdsInView.includes(e.id));
  if (list.length < 2) return [];
  return [
    {
      key: "company",
      label: "Companies",
      options: list.map((e) => ({ value: e.id, label: e.legalName })),
      match: (r, v) => entityOf(r) === v,
    },
  ];
}

/** Options for a page-level company select (FilterSelect), or none for one company. */
export function companyOptions(entityIdsInView: string[]) {
  const list = entities.filter((e) => entityIdsInView.includes(e.id));
  return list.length < 2 ? [] : list.map((e) => ({ value: e.id, label: e.legalName }));
}

/** The Companies filter for rows that carry an employeeId. */
export function employeeCompanyFilter<T extends { employeeId: string }>(
  entityIdsInView: string[],
): Filter<T>[] {
  return companyFilter<T>(entityIdsInView, (r) => employeeById(r.employeeId)?.entityId);
}

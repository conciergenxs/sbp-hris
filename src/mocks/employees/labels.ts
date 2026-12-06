import {
  branchById,
  departmentById,
  entityById,
  levelById,
  positionById,
} from "@/mocks/data/company";
import { employeeById, SCHEDULES } from "@/mocks/data/employees";
import type { Placement } from "@/mocks/employees/store";

export const positionName = (id: string | null | undefined) =>
  id ? (positionById(id)?.name ?? "-") : "-";
export const departmentName = (id: string | null | undefined) =>
  id ? (departmentById(id)?.name ?? "-") : "-";
export const branchName = (id: string | null | undefined) =>
  id ? (branchById(id)?.name ?? "-") : "-";
export const entityName = (id: string | null | undefined) =>
  id ? (entityById(id)?.legalName ?? "-") : "-";
export const entityShort = (id: string | null | undefined) =>
  id ? (entityById(id)?.code ?? "-") : "-";
export const levelName = (id: string | null | undefined) => {
  const l = id ? levelById(id) : undefined;
  return l ? `${l.name} (${l.grade})` : "-";
};
export const personName = (id: string | null | undefined) => employeeById(id)?.fullName ?? "-";
export const scheduleName = (id: string | null | undefined) =>
  SCHEDULES.find((s) => s.id === id)?.name ?? "-";

/** Field-by-field differences between two placements. */
export function placementDiff(
  from: Placement,
  to: Placement,
): { label: string; from: string; to: string }[] {
  const rows: { label: string; from: string; to: string }[] = [];
  const add = (label: string, a: string, b: string) => {
    if (a !== b) rows.push({ label, from: a, to: b });
  };
  add("Company", entityName(from.entityId), entityName(to.entityId));
  add("Site", branchName(from.branchId), branchName(to.branchId));
  add("Department", departmentName(from.departmentId), departmentName(to.departmentId));
  add("Job position", positionName(from.positionId), positionName(to.positionId));
  add("Job level", levelName(from.levelId), levelName(to.levelId));
  add("Employment status", from.status, to.status);
  add("Contract or probation end", from.contractEnd ?? "-", to.contractEnd ?? "-");
  add("Manager", personName(from.managerId), personName(to.managerId));
  add(
    "Basic salary",
    `Rp ${new Intl.NumberFormat("id-ID").format(from.basicSalary)}`,
    `Rp ${new Intl.NumberFormat("id-ID").format(to.basicSalary)}`,
  );
  return rows;
}

/** One-line summary: "Line Leader → Production Supervisor". */
export function placementSummary(from: Placement, to: Placement): string {
  if (from.positionId !== to.positionId)
    return `${positionName(from.positionId)} → ${positionName(to.positionId)}`;
  if (from.entityId !== to.entityId)
    return `${entityShort(from.entityId)} → ${entityShort(to.entityId)}`;
  if (from.branchId !== to.branchId)
    return `${branchName(from.branchId)} → ${branchName(to.branchId)}`;
  if (from.status !== to.status) return `${from.status} → ${to.status}`;
  if (from.departmentId !== to.departmentId)
    return `${departmentName(from.departmentId)} → ${departmentName(to.departmentId)}`;
  if (from.contractEnd !== to.contractEnd) return `Contract to ${to.contractEnd ?? "-"}`;
  if (from.managerId !== to.managerId) return `Manager → ${personName(to.managerId)}`;
  if (from.basicSalary !== to.basicSalary) return "Salary adjustment";
  return "No change";
}

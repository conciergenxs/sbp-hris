import { fail, mockRequest, must } from "@/mocks/runtime";
import { employeeById, type Employee } from "@/mocks/data/employees";
import { branchById, entityById } from "@/mocks/data/company";
import {
  companyTransferExtras,
  type CompanyTransferExtras,
} from "@/mocks/employees/company-transfers";
import { nextEmployeeId, type TransferRecord } from "@/mocks/employees/store";
import { annualBalance } from "@/mocks/time/leave";
import { balancesFor } from "@/mocks/finance/store";
import { reimbursementPolicies } from "@/mocks/finance/policies";
import { loans, loanSummary } from "@/mocks/finance/store";
import { createTransfer, updatePersonal, type NewTransferInput } from "@/lib/api/employees";

export type { CompanyTransferExtras } from "@/mocks/employees/company-transfers";

/** What can travel with the employee: today's balances at the current company. */
export function carryOverOptions(employeeId: string) {
  const e = must(employeeById(employeeId), "Employee");
  const annual = annualBalance(e.id);
  const reimb = balancesFor(e.id)
    .filter((b) => b.remaining !== null && b.remaining > 0)
    .map((b) => ({
      policy: reimbursementPolicies.find((p) => p.id === b.policyId)?.name ?? b.policyId,
      remaining: b.remaining as number,
    }));
  const loan = loans
    .filter((l) => l.employeeId === e.id && l.status === "Active")
    .map((l) => loanSummary(l))
    .reduce((s, x) => s + (x.remaining ?? 0), 0);
  return {
    annualLeave: Math.max(0, annual.remaining),
    reimbursement: reimb,
    loanRemaining: loan > 0 ? loan : null,
  };
}

export function previewNewEmployeeId(entityId: string): string {
  return nextEmployeeId(entityId);
}

export interface CompanyTransferInput extends Omit<NewTransferInput, "requireApproval"> {
  personal: Pick<Employee, "email" | "maritalStatus" | "religion">;
  extras: CompanyTransferExtras;
}

export async function createCompanyTransfer(input: CompanyTransferInput): Promise<TransferRecord> {
  const e = must(employeeById(input.employeeId), "Employee");
  const br = branchById(input.to.branchId);
  if (!br) fail("Choose the site at the new company.");
  if (br.entityId === e.entityId)
    fail(
      `The site is still in ${entityById(e.entityId)?.shortName}. Pick a site of the new company.`,
    );
  if (
    input.personal.email !== e.email ||
    input.personal.maritalStatus !== e.maritalStatus ||
    input.personal.religion !== e.religion
  )
    await updatePersonal(e.id, input.personal);
  const t = await createTransfer({ ...input, requireApproval: true });
  await mockRequest(() => companyTransferExtras.set(t.id, input.extras));
  return t;
}

/** What a move between companies carries over, for the transfer detail. */
export function companyTransferExtrasOf(transferId: string): CompanyTransferExtras | null {
  return companyTransferExtras.get(transferId) ?? null;
}

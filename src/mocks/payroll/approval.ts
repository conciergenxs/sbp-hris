/** Who may decide the current step of a payroll or THR approval chain. */
import { accounts } from "@/mocks/data/users";
import type { InboxStep } from "@/mocks/inbox";

/** Super Admin gives the final word; anyone else only acts on their own turn. */
export function canDecideStep(steps: InboxStep[], actorId: string): boolean {
  const turn = steps.find((s) => s.status === "waiting" || s.status === "pending");
  if (!turn) return false;
  return (
    turn.approverId === actorId ||
    accounts.some((a) => a.employeeId === actorId && a.role === "super-admin")
  );
}

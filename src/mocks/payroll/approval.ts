/** Who may decide the current step of a payroll or THR approval chain. */
import type { InboxStep } from "@/mocks/inbox";

/**
 * Only the approver whose turn it is. Unlike other requests, a Super Admin
 * doesn't approve a run for someone else: they skip the chain instead.
 */
export function canDecideStep(steps: InboxStep[], actorId: string): boolean {
  const turn = steps.find((s) => s.status === "waiting" || s.status === "pending");
  return !!turn && turn.approverId === actorId;
}

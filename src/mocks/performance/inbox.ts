import { applyStep, registerInboxSource, type InboxItem } from "@/mocks/inbox";
import { fmtGoalValue, GOAL_LEVEL_LABEL } from "@/lib/api/performance-model";
import { store, type GoalRequest } from "@/mocks/performance/store";
import { departmentById, entityById } from "@/mocks/data/company";
import { fail } from "@/mocks/runtime";

function goalOf(r: GoalRequest) {
  return store.goals.find((g) => g.id === r.goalId);
}

function toItem(r: GoalRequest): InboxItem | null {
  const g = goalOf(r);
  if (!g) return null;
  const val = (v: number) => fmtGoalValue(g.unit, g.unitLabel, v);
  const parent = g.parentId ? store.goals.find((x) => x.id === g.parentId) : undefined;
  const details: InboxItem["details"] = [
    { label: "Request", value: r.kind },
    { label: "Goal", value: g.name },
    { label: "Level", value: GOAL_LEVEL_LABEL[g.level] },
    { label: "Company", value: entityById(g.entityId)?.shortName ?? "-" },
    {
      label: "Department",
      value: g.departmentId ? (departmentById(g.departmentId)?.name ?? "-") : "-",
    },
  ];
  if (r.kind === "Target change") {
    details.push({ label: "Current target", value: val(r.fromTarget ?? g.target) });
    details.push({ label: "Proposed target", value: val(r.toTarget ?? g.target) });
  } else {
    details.push({
      label: "Target",
      value: `${val(g.target)} (${g.direction === "higher" ? "higher is better" : "lower is better"})`,
    });
    if (g.baseline !== null) details.push({ label: "Baseline", value: val(g.baseline) });
    details.push({ label: "Weight", value: `${g.weight ?? 0}%` });
  }
  if (parent) details.push({ label: "Aligned to", value: parent.name });
  details.push({ label: "Reason", value: r.reason });
  return {
    id: `performance-goals:${r.id}`,
    sourceKey: "performance-goals",
    recordId: r.id,
    category: "Goals",
    employeeId: r.requesterId,
    title: r.kind === "Target change" ? `Target change: ${g.name}` : `New goal: ${g.name}`,
    summary:
      r.kind === "Target change"
        ? `${val(r.fromTarget ?? g.target)} to ${val(r.toTarget ?? g.target)}`
        : `Target ${val(g.target)}, weight ${g.weight ?? 0}%`,
    submittedAt: r.submittedAt,
    status: r.status,
    details,
    steps: r.steps,
    href: `/performance/goals?goal=${g.id}`,
  };
}

/** Applies an approval decision to a goal request (also used by the Goals page). */
export function decideGoalRequest(
  recordId: string,
  approverId: string,
  decision: "approved" | "rejected",
  note?: string,
) {
  const r = store.requests.find((x) => x.id === recordId);
  if (!r) fail("Goal request not found.", 404);
  if (r.status !== "pending") fail("This request has already been decided.");
  const g = goalOf(r);
  const status = applyStep(r.steps, approverId, decision, note);
  r.status = status;
  if (!g) return;
  if (status === "approved") {
    if (r.kind === "New goal") g.approval = "approved";
    else if (r.toTarget !== null) g.target = r.toTarget;
  } else if (status === "rejected" && r.kind === "New goal") {
    g.approval = "rejected";
  }
}

registerInboxSource({
  key: "performance-goals",
  category: "Goals",
  list: () => store.requests.map(toItem).filter((x): x is InboxItem => x !== null),
  approve: (id, approverId, note) => decideGoalRequest(id, approverId, "approved", note),
  reject: (id, approverId, note) => decideGoalRequest(id, approverId, "rejected", note),
});

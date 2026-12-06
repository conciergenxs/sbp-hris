/**
 * Settings → Approval rules, Integrations and Notifications.
 */
import { fail, mockRequest, must, newId } from "@/mocks/runtime";
import { employeeById, people } from "@/mocks/data/employees";
import { departmentMeta } from "@/mocks/settings/org";
import { branchById } from "@/mocks/data/company";
import { idr } from "@/lib/format";
import {
  APPROVER_KINDS,
  approvalRules,
  devices,
  integrations,
  notificationRules,
  type ApprovalRule,
  type ApprovalStep,
  type NotificationRule,
} from "@/mocks/settings/workflow";
import { currentActorId, recordAudit } from "@/mocks/settings/audit";
import { policy } from "@/mocks/settings/security";

export type {
  ApprovalRule,
  ApprovalStep,
  ApproverKind,
  RequestType,
  Integration,
  AttendanceDevice,
  NotificationRule,
  Recipient,
  ConditionKind,
  AutoKind,
} from "@/mocks/settings/workflow";
export { REQUEST_TYPES, APPROVER_KINDS, RECIPIENTS } from "@/mocks/settings/workflow";

// ── Approval rules ─────────────────────────────────────────────────────────

export function stepLabel(s: ApprovalStep): string {
  if (s.kind === "specific") return employeeById(s.personId)?.fullName ?? "Specific person";
  return APPROVER_KINDS.find((k) => k.key === s.kind)?.label ?? s.kind;
}

export function conditionText(r: Pick<ApprovalRule, "condition" | "requestType">): string {
  const { kind, value } = r.condition;
  if (kind === "always") return "Every request";
  if (kind === "amount-above") return `Amount above ${idr(value)}`;
  if (kind === "hours-above") return `More than ${value} hours`;
  return `More than ${value} days`;
}

export function autoText(r: Pick<ApprovalRule, "autoApprove">): string | null {
  const a = r.autoApprove;
  if (!a.enabled) return null;
  if (a.kind === "amount-up-to") return `Auto-approve up to ${idr(a.value)}`;
  if (a.kind === "hours-up-to")
    return `Auto-approve up to ${a.value} hour${a.value === 1 ? "" : "s"}`;
  if (a.kind === "days-up-to")
    return `Auto-approve up to ${a.value} day${a.value === 1 ? "" : "s"}`;
  return `Auto-approve after ${a.value} days without a response`;
}

export function listApprovalRules() {
  return mockRequest(() => approvalRules);
}

export type ApprovalRuleInput = Omit<ApprovalRule, "id" | "updatedAt" | "updatedById"> & {
  id?: string;
};

export function saveApprovalRule(input: ApprovalRuleInput) {
  return mockRequest(() => {
    const name = input.name.trim();
    if (name.length < 3) fail("Enter a rule name.");
    if (!input.steps.length) fail("Add at least one approval layer.");
    if (input.steps.length > 5) fail("Use at most 5 approval layers.");
    if (input.steps.some((s) => s.kind === "specific" && !s.personId))
      fail("Choose the approver for each specific-person layer.");
    if (input.entityIds !== "all" && !input.entityIds.length) fail("Choose at least one company.");
    if (input.condition.kind !== "always" && !(input.condition.value >= 0))
      fail("Enter the condition threshold.");
    if (input.autoApprove.enabled && !(input.autoApprove.value > 0))
      fail("Enter the auto-approve limit.");
    if (input.escalateAfterDays < 1 || input.escalateAfterDays > 14)
      fail("Escalation must be between 1 and 14 days.");
    const steps = input.steps.map((s) => ({ ...s, id: s.id || newId("stp") }));
    const now = new Date().toISOString();
    const chain = steps.map(stepLabel).join(", then ");
    if (input.id) {
      const r = must(
        approvalRules.find((x) => x.id === input.id),
        "Approval rule",
      );
      const before = r.steps.map(stepLabel).join(", then ");
      Object.assign(r, { ...input, name, steps, updatedAt: now, updatedById: currentActorId() });
      recordAudit({
        module: "Settings",
        action: "Approval rule updated",
        target: `${r.requestType}: ${name}`,
        summary: chain,
        changes: before !== chain ? [{ field: "Approval layers", before, after: chain }] : [],
        severity: "Notice",
      });
      return r;
    }
    const r: ApprovalRule = {
      ...input,
      id: newId("apr"),
      name,
      steps,
      updatedAt: now,
      updatedById: currentActorId(),
    };
    approvalRules.push(r);
    recordAudit({
      module: "Settings",
      action: "Approval rule created",
      target: `${r.requestType}: ${name}`,
      summary: chain,
      severity: "Notice",
    });
    return r;
  });
}

export function setApprovalRuleActive(id: string, active: boolean) {
  return mockRequest(() => {
    const r = must(
      approvalRules.find((x) => x.id === id),
      "Approval rule",
    );
    if (
      !active &&
      approvalRules.filter((x) => x.requestType === r.requestType && x.active).length <= 1
    ) {
      fail(`${r.requestType} needs at least one active rule.`);
    }
    r.active = active;
    recordAudit({
      module: "Settings",
      action: active ? "Approval rule activated" : "Approval rule paused",
      target: `${r.requestType}: ${r.name}`,
      summary: active ? "New requests follow this rule" : "New requests skip this rule",
      severity: "Notice",
    });
    return r;
  });
}

export function deleteApprovalRule(id: string) {
  return mockRequest(() => {
    const r = must(
      approvalRules.find((x) => x.id === id),
      "Approval rule",
    );
    if (approvalRules.filter((x) => x.requestType === r.requestType).length <= 1)
      fail(`${r.requestType} needs at least one rule.`);
    approvalRules.splice(approvalRules.indexOf(r), 1);
    recordAudit({
      module: "Settings",
      action: "Approval rule deleted",
      target: `${r.requestType}: ${r.name}`,
      summary: "Removed",
      severity: "Notice",
    });
    return true;
  });
}

// ── Integrations ───────────────────────────────────────────────────────────

export function listIntegrations() {
  return mockRequest(() => {
    const dev = integrations.find((i) => i.id === "int-devices");
    if (dev) {
      const online = devices.filter((d) => d.status === "Online").length;
      dev.status = online === devices.length ? "Connected" : "Needs attention";
      dev.account = `${devices.length} devices at ${new Set(devices.map((d) => d.branchId)).size} sites`;
      dev.details = [
        { label: "Online", value: `${online} of ${devices.length}` },
        { label: "Punches today", value: String(devices.reduce((s, d) => s + d.punchesToday, 0)) },
      ];
    }
    return { integrations, devices };
  });
}

export function connectIntegration(id: string, account: string) {
  return mockRequest(() => {
    const i = must(
      integrations.find((x) => x.id === id),
      "Integration",
    );
    if (!account.trim()) fail("Enter the account or credentials reference.");
    i.status = "Connected";
    i.account = account.trim();
    i.connectedAt = new Date().toISOString();
    i.connectedById = currentActorId();
    i.lastSyncAt = new Date().toISOString();
    if (id === "int-google") policy.sso.google = true;
    recordAudit({
      module: "Settings",
      action: "Integration connected",
      target: i.name,
      summary: i.account,
      severity: "Critical",
    });
    return i;
  }, 600);
}

export function disconnectIntegration(id: string) {
  return mockRequest(() => {
    const i = must(
      integrations.find((x) => x.id === id),
      "Integration",
    );
    if (id === "int-google") {
      policy.sso.google = false;
      policy.sso.enforce = false;
    }
    i.status = "Not connected";
    i.lastSyncAt = null;
    recordAudit({
      module: "Settings",
      action: "Integration disconnected",
      target: i.name,
      summary: "Credentials revoked and sync stopped",
      severity: "Critical",
    });
    return i;
  });
}

export function syncIntegration(id: string) {
  return mockRequest(() => {
    const i = must(
      integrations.find((x) => x.id === id),
      "Integration",
    );
    if (i.status === "Not connected") fail("Connect the integration first.");
    i.lastSyncAt = new Date().toISOString();
    if (id === "int-devices") {
      for (const d of devices) if (d.status === "Online") d.lastSyncAt = i.lastSyncAt;
    }
    return i;
  }, 900);
}

export function syncDevice(id: string) {
  return mockRequest(() => {
    const d = must(
      devices.find((x) => x.id === id),
      "Device",
    );
    if (d.status === "Offline")
      fail(
        `${d.name} at ${branchById(d.branchId)?.name} is not reachable. Check its network cable and power.`,
      );
    d.lastSyncAt = new Date().toISOString();
    return d;
  }, 700);
}

export function restartDevice(id: string) {
  return mockRequest(() => {
    const d = must(
      devices.find((x) => x.id === id),
      "Device",
    );
    d.status = "Online";
    d.firmware = "V3.4.12";
    d.lastSyncAt = new Date().toISOString();
    recordAudit({
      module: "Settings",
      action: "Attendance device restarted",
      target: `${d.name}, ${branchById(d.branchId)?.name}`,
      summary: `${d.model}, ${d.ip}`,
      severity: "Notice",
    });
    return d;
  }, 1200);
}

// ── Notifications ─────────────────────────────────────────────────────────

export function listNotificationRules() {
  return mockRequest(() => ({
    rules: notificationRules,
    whatsappConnected: integrations.find((i) => i.id === "int-whatsapp")?.status === "Connected",
  }));
}

export function updateNotificationRule(
  id: string,
  patch: Partial<Pick<NotificationRule, "email" | "app" | "whatsapp" | "recipients">>,
) {
  return mockRequest(() => {
    const r = must(
      notificationRules.find((x) => x.id === id),
      "Notification",
    );
    const next = { ...r, ...patch };
    if (r.mandatory && !next.email && !next.app)
      fail("Security notifications need email or in-app delivery.");
    if (!next.recipients.length) fail("Choose at least one recipient.");
    if (patch.whatsapp && integrations.find((i) => i.id === "int-whatsapp")?.status !== "Connected")
      fail("Connect WhatsApp in Integrations first.");
    Object.assign(r, patch);
    return r;
  });
}

/** Who would approve each layer for a given requester, for the rule preview. */
export function resolveChain(
  steps: ApprovalStep[],
  requesterId: string,
): { step: ApprovalStep; approverId: string | null; skipped: boolean }[] {
  const e = employeeById(requesterId);
  const seen = new Set<string>();
  return steps.map((s) => {
    let id: string | null = null;
    if (e) {
      if (s.kind === "direct-manager") id = e.managerId;
      else if (s.kind === "next-level-manager") id = employeeById(e.managerId)?.managerId ?? null;
      else if (s.kind === "department-head") id = departmentMeta[e.departmentId]?.headId ?? null;
      else if (s.kind === "hr")
        id =
          e.branchId === "br-cikupa"
            ? people.hrCikupa().id
            : e.branchId === "br-cikarang"
              ? people.hrCikarang().id
              : people.hcManager().id;
      else if (s.kind === "finance") id = people.financeManager().id;
      else id = s.personId;
    }
    const skipped = !!id && (seen.has(id) || id === requesterId);
    if (id) seen.add(id);
    return { step: s, approverId: id, skipped };
  });
}

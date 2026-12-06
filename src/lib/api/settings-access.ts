/**
 * Settings → Users and roles: admin accounts, invitations, access roles and
 * the permission matrix. Role and scope changes to accounts that can sign in
 * are applied to the live account list too.
 */
import { fail, mockRequest, must, newId } from "@/mocks/runtime";
import { accounts, type RoleKey } from "@/mocks/data/users";
import { employeeById } from "@/mocks/data/employees";
import { entities } from "@/mocks/data/company";
import {
  adminUsers,
  PERM_MODULES,
  roles,
  type AccessRole,
  type AdminUser,
  type PermAction,
  type SensitiveField,
} from "@/mocks/settings/access";
import { currentActorId, recordAudit } from "@/mocks/settings/audit";
import { policy } from "@/mocks/settings/security";

export type {
  AccessRole,
  AdminUser,
  PermAction,
  SensitiveField,
  UserStatus,
  TwoFactorMethod,
} from "@/mocks/settings/access";
export { PERM_ACTIONS, PERM_MODULES, SENSITIVE_FIELDS } from "@/mocks/settings/access";

const roleName = (k: string) => roles.find((r) => r.key === k)?.name ?? k;
const scopeText = (s: string[] | "all") =>
  s === "all"
    ? "All companies"
    : s.map((id) => entities.find((e) => e.id === id)?.legalName ?? id).join(", ");
const who = (u: AdminUser) => {
  const e = employeeById(u.employeeId);
  return e ? `${e.fullName} (${e.employeeId})` : u.employeeId;
};

function syncAccount(u: AdminUser) {
  if (!u.accountId) return;
  const a = accounts.find((x) => x.id === u.accountId);
  const role = roles.find((r) => r.key === u.roleKey);
  if (!a || !role) return;
  a.role = (role.system ? role.key : role.base) as RoleKey;
  a.entityScope = u.entityScope;
}

export function listAdminUsers() {
  return mockRequest(() => adminUsers);
}

export function listRoles() {
  return mockRequest(() =>
    roles.map((r) => ({
      ...r,
      users: adminUsers.filter((u) => u.roleKey === r.key && u.status !== "Deactivated").length,
    })),
  );
}

export interface InviteInput {
  employeeId: string;
  roleKey: string;
  entityScope: string[] | "all";
  message: string;
}

export function inviteUser(input: InviteInput) {
  return mockRequest(() => {
    const e = must(employeeById(input.employeeId), "Employee");
    if (!e.active) fail(`${e.fullName} is no longer active.`);
    const existing = adminUsers.find((u) => u.employeeId === e.id);
    if (existing && existing.status !== "Deactivated")
      fail(`${e.fullName} already has an admin account.`);
    must(
      roles.find((r) => r.key === input.roleKey),
      "Role",
    );
    if (input.entityScope !== "all" && input.entityScope.length === 0)
      fail("Choose at least one company.");
    if (policy.sso.enforce && !e.email.endsWith(`@${policy.sso.domain}`))
      fail(`Single sign-on is enforced. Only @${policy.sso.domain} accounts can be invited.`);
    const now = new Date().toISOString();
    if (existing) {
      Object.assign(existing, {
        roleKey: input.roleKey,
        entityScope: input.entityScope,
        status: "Invited",
        invitedAt: now,
        invitedById: currentActorId(),
        twoFactor: "Not set up",
      });
      recordAudit({
        module: "Settings",
        action: "User re-invited",
        target: e.email,
        summary: `${roleName(input.roleKey)}, ${scopeText(input.entityScope)}`,
        severity: "Notice",
      });
      return existing;
    }
    const u: AdminUser = {
      id: newId("usr"),
      employeeId: e.id,
      roleKey: input.roleKey,
      entityScope: input.entityScope,
      status: "Invited",
      twoFactor: "Not set up",
      sso: false,
      lastLoginAt: null,
      invitedAt: now,
      invitedById: currentActorId(),
      accountId: null,
    };
    adminUsers.unshift(u);
    recordAudit({
      module: "Settings",
      action: "User invited",
      target: e.email,
      summary: `Invited as ${roleName(input.roleKey)} for ${scopeText(input.entityScope)}`,
      changes: [{ field: "Role", before: "-", after: roleName(input.roleKey) }],
      severity: "Notice",
    });
    return u;
  });
}

export function resendInvite(id: string) {
  return mockRequest(() => {
    const u = must(
      adminUsers.find((x) => x.id === id),
      "User",
    );
    if (u.status !== "Invited") fail("Only pending invitations can be resent.");
    u.invitedAt = new Date().toISOString();
    return u;
  });
}

export function updateUserAccess(id: string, roleKey: string, entityScope: string[] | "all") {
  return mockRequest(() => {
    const u = must(
      adminUsers.find((x) => x.id === id),
      "User",
    );
    if (u.employeeId === currentActorId() && roleKey !== u.roleKey)
      fail("You can't change your own role. Ask another Super Admin.");
    must(
      roles.find((r) => r.key === roleKey),
      "Role",
    );
    if (entityScope !== "all" && entityScope.length === 0) fail("Choose at least one company.");
    if (u.roleKey === "super-admin" && roleKey !== "super-admin") {
      const supers = adminUsers.filter((x) => x.roleKey === "super-admin" && x.status === "Active");
      if (supers.length <= 1) fail("At least one active Super Admin is required.");
    }
    const changes = [] as { field: string; before: string; after: string }[];
    if (u.roleKey !== roleKey)
      changes.push({ field: "Role", before: roleName(u.roleKey), after: roleName(roleKey) });
    if (scopeText(u.entityScope) !== scopeText(entityScope))
      changes.push({
        field: "Company scope",
        before: scopeText(u.entityScope),
        after: scopeText(entityScope),
      });
    if (!changes.length) return u;
    u.roleKey = roleKey;
    u.entityScope = entityScope;
    syncAccount(u);
    recordAudit({
      module: "Settings",
      action: changes.some((c) => c.field === "Role") ? "Role changed" : "Company scope changed",
      target: who(u),
      summary: "Access updated, takes effect at the next sign-in",
      changes,
      severity: "Critical",
    });
    return u;
  });
}

export function setUserStatus(id: string, status: "Active" | "Deactivated") {
  return mockRequest(() => {
    const u = must(
      adminUsers.find((x) => x.id === id),
      "User",
    );
    if (u.employeeId === currentActorId()) fail("You can't deactivate your own account.");
    if (
      status === "Deactivated" &&
      u.roleKey === "super-admin" &&
      adminUsers.filter((x) => x.roleKey === "super-admin" && x.status === "Active").length <= 1
    ) {
      fail("At least one active Super Admin is required.");
    }
    if (status === "Active" && !employeeById(u.employeeId)?.active)
      fail("This person has left the company and can't be reactivated.");
    const before = u.status;
    u.status = status === "Active" && !u.lastLoginAt ? "Invited" : status;
    recordAudit({
      module: "Settings",
      action: status === "Deactivated" ? "User deactivated" : "User reactivated",
      target: who(u),
      summary:
        status === "Deactivated" ? "Sign-in blocked and all sessions ended" : "Sign-in restored",
      changes: [{ field: "Status", before, after: u.status }],
      severity: "Critical",
    });
    return u;
  });
}

export function resetTwoFactor(id: string) {
  return mockRequest(() => {
    const u = must(
      adminUsers.find((x) => x.id === id),
      "User",
    );
    u.twoFactor = "Not set up";
    recordAudit({
      module: "Security",
      action: "Two-factor reset",
      target: who(u),
      summary: "User must enrol a new authenticator at the next sign-in",
      severity: "Critical",
    });
    return u;
  });
}

export function sendPasswordReset(id: string) {
  return mockRequest(() => {
    const u = must(
      adminUsers.find((x) => x.id === id),
      "User",
    );
    if (u.status === "Deactivated") fail("Reactivate the account first.");
    const e = employeeById(u.employeeId);
    recordAudit({
      module: "Security",
      action: "Password reset sent",
      target: who(u),
      summary: "Reset link valid for 30 minutes",
      severity: "Notice",
    });
    return e?.email ?? "";
  });
}

export interface RoleInput {
  key?: string;
  name: string;
  description: string;
  copyFrom?: string;
  dataScope: string;
}

export function saveRole(input: RoleInput) {
  return mockRequest(() => {
    const name = input.name.trim();
    if (name.length < 3) fail("Enter a role name.");
    if (roles.some((r) => r.name.toLowerCase() === name.toLowerCase() && r.key !== input.key))
      fail("A role with this name already exists.");
    if (input.key) {
      const r = must(
        roles.find((x) => x.key === input.key),
        "Role",
      );
      if (r.locked) fail("Super Admin can't be edited.");
      Object.assign(r, {
        name: r.system ? r.name : name,
        description: input.description.trim(),
        dataScope: input.dataScope,
      });
      recordAudit({
        module: "Settings",
        action: "Role updated",
        target: r.name,
        summary: "Role details saved",
        severity: "Notice",
      });
      return r;
    }
    const source = roles.find((r) => r.key === input.copyFrom);
    const r: AccessRole = {
      key: newId("role"),
      name,
      description: input.description.trim(),
      system: false,
      locked: false,
      base: source?.base ?? "hr-admin",
      permissions: source
        ? structuredClone(source.permissions)
        : Object.fromEntries(
            PERM_MODULES.map((m) => [m.key, Object.fromEntries(m.actions.map((a) => [a, false]))]),
          ),
      unmasked: source && !source.locked ? [...source.unmasked] : [],
      dataScope: input.dataScope,
    };
    roles.push(r);
    recordAudit({
      module: "Settings",
      action: "Role created",
      target: name,
      summary: source ? `Copied from ${source.name}` : "Starts with no permissions",
      severity: "Notice",
    });
    return r;
  });
}

export function deleteRole(key: string) {
  return mockRequest(() => {
    const r = must(
      roles.find((x) => x.key === key),
      "Role",
    );
    if (r.system) fail("Default roles can't be deleted.");
    const n = adminUsers.filter((u) => u.roleKey === key && u.status !== "Deactivated").length;
    if (n)
      fail(`${n} user${n > 1 ? "s have" : " has"} this role. Move them to another role first.`);
    roles.splice(roles.indexOf(r), 1);
    recordAudit({
      module: "Settings",
      action: "Role deleted",
      target: r.name,
      summary: "Removed",
      severity: "Critical",
    });
    return true;
  });
}

export function setPermission(
  roleKey: string,
  moduleKey: string,
  action: PermAction,
  value: boolean,
) {
  return mockRequest(() => {
    const r = must(
      roles.find((x) => x.key === roleKey),
      "Role",
    );
    if (r.locked) fail("Super Admin always has full access.");
    const m = must(
      PERM_MODULES.find((x) => x.key === moduleKey),
      "Module",
    );
    if (!m.actions.includes(action)) fail("This action doesn't apply to the module.");
    const p = (r.permissions[moduleKey] ??= {});
    if (action === "view" && !value) {
      for (const a of m.actions) p[a] = false;
    } else {
      p[action] = value;
      if (value) p.view = true;
    }
    recordAudit({
      module: "Settings",
      action: "Permission changed",
      target: `${r.name}, ${m.label}`,
      summary: `${action === "edit" ? "Create and edit" : action[0]!.toUpperCase() + action.slice(1)} ${value ? "granted" : "removed"}`,
      changes: [
        {
          field: `${m.label}: ${action}`,
          before: value ? "Off" : "On",
          after: value ? "On" : "Off",
        },
      ],
      severity: "Critical",
    });
    return r;
  });
}

export function setUnmasked(roleKey: string, field: SensitiveField, value: boolean) {
  return mockRequest(() => {
    const r = must(
      roles.find((x) => x.key === roleKey),
      "Role",
    );
    if (r.locked) fail("Super Admin always sees unmasked data.");
    r.unmasked = value
      ? [...new Set([...r.unmasked, field])]
      : r.unmasked.filter((f) => f !== field);
    recordAudit({
      module: "Security",
      action: "Field masking updated",
      target: r.name,
      summary: `${field.toUpperCase()} ${value ? "shown in full" : "masked"} for this role`,
      severity: "Critical",
    });
    return r;
  });
}

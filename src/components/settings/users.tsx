import { useMemo, useState } from "react";
import { toast } from "sonner";
import {
  Copy,
  KeyRound,
  Loader2,
  Lock,
  MailPlus,
  MoreHorizontal,
  Plus,
  RotateCcw,
  Send,
  ShieldCheck,
  ShieldOff,
  Smartphone,
  Trash2,
  UserCheck,
  UserCog,
  UserX,
  Users,
} from "lucide-react";
import { useApi, useMutation } from "@/lib/use-api";
import {
  PERM_ACTIONS,
  PERM_MODULES,
  SENSITIVE_FIELDS,
  deleteRole,
  inviteUser,
  listAdminUsers,
  listRoles,
  resendInvite,
  resetTwoFactor,
  saveRole,
  sendPasswordReset,
  setPermission,
  setUnmasked,
  setUserStatus,
  updateUserAccess,
  type AccessRole,
  type AdminUser,
  type PermAction,
} from "@/lib/api/settings-access";
import { getSecurity } from "@/lib/api/settings-security";
import { fmtDate, fmtRelative, num } from "@/lib/format";
import { useSession } from "@/lib/session";
import { employeeById } from "@/mocks/data/employees";
import { entities } from "@/mocks/data/company";
import { Metric, Panel, Segmented, LoadingBlock, EmptyState } from "@/components/app/page";
import { DataTable, type Column } from "@/components/app/data-table";
import { StatusBadge } from "@/components/app/status-badge";
import { EmployeeCell } from "@/components/app/person";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { SettingsHeader } from "@/components/settings/nav";
import { ConfirmDialog, EmployeePicker, Field, attempt } from "@/components/settings/shared";
import { cn } from "@/lib/utils";

type View = "users" | "roles";

const scopeText = (s: string[] | "all") =>
  s === "all" ? "All" : s.map((id) => entities.find((e) => e.id === id)?.code ?? id).join(", ");

export function UsersPage() {
  const [view, setView] = useState<View>("users");
  const [inviting, setInviting] = useState(false);
  const [newRole, setNewRole] = useState(false);
  return (
    <div>
      <SettingsHeader
        title="Users and roles"
        description="Who can sign in to SBP People as an admin, which companies they can see, and what each role may do."
        actions={
          view === "users" ? (
            <Button onClick={() => setInviting(true)}>
              <MailPlus /> Invite user
            </Button>
          ) : (
            <Button onClick={() => setNewRole(true)}>
              <Plus /> New role
            </Button>
          )
        }
      />
      <Segmented
        className="mb-4"
        value={view}
        onChange={setView}
        options={[
          { value: "users", label: "Users" },
          { value: "roles", label: "Roles and permissions" },
        ]}
      />
      {view === "users" ? <UsersView /> : <RolesView />}
      <InviteDialog open={inviting} onOpenChange={setInviting} />
      <RoleDialog open={newRole} onOpenChange={setNewRole} />
    </div>
  );
}

// ── Users ──────────────────────────────────────────────────────────────────

function UsersView() {
  const session = useSession();
  const { data, loading } = useApi(listAdminUsers, []);
  const { data: roles } = useApi(listRoles, []);
  const [editing, setEditing] = useState<AdminUser | null>(null);
  const [confirm, setConfirm] = useState<{
    kind: "deactivate" | "reactivate" | "reset2fa";
    user: AdminUser;
  } | null>(null);
  const status = useMutation(setUserStatus);
  const reset2fa = useMutation(resetTwoFactor);
  const resend = useMutation(resendInvite);
  const pwReset = useMutation(sendPasswordReset);

  const rows = useMemo(
    () =>
      (data ?? []).filter(
        (u) =>
          u.entityScope === "all" ||
          u.entityScope.some((id) => session.entityIdsInView.includes(id)),
      ),
    [data, session.entityIdsInView],
  );
  const roleName = (k: string) => roles?.find((r) => r.key === k)?.name ?? k;
  const active = rows.filter((u) => u.status === "Active");
  const with2fa = active.filter((u) => u.twoFactor !== "Not set up").length;

  const columns: Column<AdminUser>[] = [
    {
      key: "user",
      header: "User",
      cell: (u) => (
        <div className="flex items-center gap-2">
          <EmployeeCell employeeId={u.employeeId} sub={employeeById(u.employeeId)?.email} />
          {u.employeeId === session.employee.id ? (
            <StatusBadge tone="brand" dot={false}>
              You
            </StatusBadge>
          ) : null}
        </div>
      ),
      sort: (u) => employeeById(u.employeeId)?.fullName ?? "",
      csv: (u) => `${employeeById(u.employeeId)?.fullName} <${employeeById(u.employeeId)?.email}>`,
    },
    {
      key: "role",
      header: "Role",
      cell: (u) => (
        <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-sm font-medium">
          {u.roleKey === "super-admin" ? (
            <ShieldCheck className="h-3.5 w-3.5 text-primary" />
          ) : null}
          {roleName(u.roleKey)}
        </span>
      ),
      sort: (u) => roleName(u.roleKey),
    },
    {
      key: "scope",
      header: "Companies",
      cell: (u) => <span className="whitespace-nowrap text-sm">{scopeText(u.entityScope)}</span>,
      sort: (u) => scopeText(u.entityScope),
      hideOnMobile: true,
    },
    {
      key: "2fa",
      header: "Two-factor",
      cell: (u) =>
        u.twoFactor === "Not set up" ? (
          <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-sm text-warning">
            <ShieldOff className="h-3.5 w-3.5" /> Not set up
          </span>
        ) : (
          <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-sm">
            {u.twoFactor === "SMS" ? (
              <Smartphone className="h-3.5 w-3.5 text-muted-foreground" />
            ) : (
              <KeyRound className="h-3.5 w-3.5 text-success" />
            )}
            {u.twoFactor === "Authenticator app" ? "Authenticator" : u.twoFactor}
          </span>
        ),
      sort: (u) => u.twoFactor,
      hideOnMobile: true,
    },
    {
      key: "status",
      header: "Status",
      cell: (u) => (
        <StatusBadge
          tone={u.status === "Active" ? "success" : u.status === "Invited" ? "info" : "neutral"}
        >
          {u.status}
        </StatusBadge>
      ),
      sort: (u) => u.status,
    },
    {
      key: "last",
      header: "Last sign-in",
      cell: (u) =>
        u.lastLoginAt ? (
          <span className="whitespace-nowrap text-sm">{fmtRelative(u.lastLoginAt)}</span>
        ) : (
          <span className="whitespace-nowrap text-xs text-muted-foreground">
            Invited {fmtDate(u.invitedAt)}
          </span>
        ),
      sort: (u) => u.lastLoginAt ?? "",
      hideOnMobile: true,
    },
    {
      key: "actions",
      header: "",
      align: "right",
      cell: (u) => {
        const me = u.employeeId === session.employee.id;
        return (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8"
                aria-label="User actions"
                onClick={(e) => e.stopPropagation()}
              >
                <MoreHorizontal />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
              <DropdownMenuItem
                disabled={u.status === "Deactivated"}
                onSelect={() => setEditing(u)}
              >
                <UserCog /> Change role and companies
              </DropdownMenuItem>
              {u.status === "Invited" ? (
                <DropdownMenuItem
                  onSelect={() =>
                    void attempt(
                      () => resend.run(u.id),
                      `Invitation resent to ${employeeById(u.employeeId)?.email}`,
                    )
                  }
                >
                  <Send /> Resend invitation
                </DropdownMenuItem>
              ) : null}
              <DropdownMenuItem
                disabled={u.status === "Deactivated"}
                onSelect={() =>
                  void attempt(
                    () => pwReset.run(u.id),
                    `Password reset link sent to ${employeeById(u.employeeId)?.email}`,
                  )
                }
              >
                <KeyRound /> Send password reset
              </DropdownMenuItem>
              <DropdownMenuItem
                disabled={u.twoFactor === "Not set up"}
                onSelect={() => setConfirm({ kind: "reset2fa", user: u })}
              >
                <RotateCcw /> Reset two-factor
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              {u.status === "Deactivated" ? (
                <DropdownMenuItem onSelect={() => setConfirm({ kind: "reactivate", user: u })}>
                  <UserCheck /> Reactivate
                </DropdownMenuItem>
              ) : (
                <DropdownMenuItem
                  disabled={me}
                  className="text-danger focus:text-danger"
                  onSelect={() => setConfirm({ kind: "deactivate", user: u })}
                >
                  <UserX /> Deactivate
                </DropdownMenuItem>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        );
      },
    },
  ];

  const name = confirm ? employeeById(confirm.user.employeeId)?.fullName : "";

  return (
    <>
      <div className="mb-4 grid grid-cols-2 gap-4 xl:grid-cols-4">
        <Metric label="Active users" value={num(active.length)} icon={Users} />
        <Metric
          label="Pending invitations"
          value={num(rows.filter((u) => u.status === "Invited").length)}
          icon={MailPlus}
          foot="Links expire after 72 hours"
        />
        <Metric
          label="Two-factor coverage"
          value={`${active.length ? Math.round((with2fa / active.length) * 100) : 0}%`}
          icon={ShieldCheck}
          tone={with2fa === active.length ? "success" : "warning"}
          foot={`${with2fa} of ${active.length} active users`}
        />
        <Metric
          label="Super Admins"
          value={num(active.filter((u) => u.roleKey === "super-admin").length)}
          icon={Lock}
          foot="Keep this number small"
        />
      </div>
      <Panel flush>
        <DataTable
          rows={data ? rows : undefined}
          loading={loading}
          columns={columns}
          rowKey={(u) => u.id}
          searchText={(u) =>
            `${employeeById(u.employeeId)?.fullName} ${employeeById(u.employeeId)?.email} ${employeeById(u.employeeId)?.employeeId}`
          }
          searchPlaceholder="Search name or email"
          filters={[
            {
              key: "role",
              label: "Roles",
              options: (roles ?? []).map((r) => ({ value: r.key, label: r.name })),
              match: (u, v) => u.roleKey === v,
            },
            {
              key: "status",
              label: "Statuses",
              options: ["Active", "Invited", "Deactivated"].map((v) => ({ value: v, label: v })),
              match: (u, v) => u.status === v,
            },
            {
              key: "2fa",
              label: "Two-factor",
              options: ["Authenticator app", "SMS", "Not set up"].map((v) => ({
                value: v,
                label: v,
              })),
              match: (u, v) => u.twoFactor === v,
            },
          ]}
          exportName="admin-users"
          initialSort={{ key: "user", dir: "asc" }}
        />
      </Panel>
      <AccessDialog user={editing} roles={roles ?? []} onClose={() => setEditing(null)} />
      <ConfirmDialog
        open={!!confirm}
        onOpenChange={(o) => !o && setConfirm(null)}
        title={
          confirm?.kind === "deactivate"
            ? `Deactivate ${name}?`
            : confirm?.kind === "reactivate"
              ? `Reactivate ${name}?`
              : `Reset two-factor for ${name}?`
        }
        description={
          confirm?.kind === "deactivate"
            ? "They are signed out everywhere and can no longer sign in to the admin console. Their history stays in the audit log."
            : confirm?.kind === "reactivate"
              ? "They can sign in again with their current role and companies."
              : "Their authenticator is removed. They must enrol a new one at the next sign-in. Do this only after verifying their identity."
        }
        destructive={confirm?.kind !== "reactivate"}
        confirmLabel={
          confirm?.kind === "deactivate"
            ? "Deactivate"
            : confirm?.kind === "reactivate"
              ? "Reactivate"
              : "Reset two-factor"
        }
        onConfirm={() =>
          confirm!.kind === "reset2fa"
            ? attempt(() => reset2fa.run(confirm!.user.id), "Two-factor reset")
            : attempt(
                () =>
                  status.run(
                    confirm!.user.id,
                    confirm!.kind === "deactivate" ? "Deactivated" : "Active",
                  ),
                confirm!.kind === "deactivate" ? "User deactivated" : "User reactivated",
              )
        }
      />
    </>
  );
}

function ScopePicker({
  value,
  onChange,
}: {
  value: string[] | "all";
  onChange: (v: string[] | "all") => void;
}) {
  return (
    <div className="grid gap-2">
      <label className="flex cursor-pointer items-center gap-2 text-sm">
        <Checkbox checked={value === "all"} onCheckedChange={(v) => onChange(v ? "all" : [])} />
        All companies, including ones added later
      </label>
      {value !== "all" ? (
        <div className="grid gap-1.5 rounded-lg border p-3 sm:grid-cols-2">
          {entities.map((e) => (
            <label key={e.id} className="flex cursor-pointer items-center gap-2 text-sm">
              <Checkbox
                checked={value.includes(e.id)}
                onCheckedChange={(v) =>
                  onChange(v ? [...value, e.id] : value.filter((x) => x !== e.id))
                }
              />
              {e.legalName}
            </label>
          ))}
        </div>
      ) : null}
    </div>
  );
}

function RoleSelect({
  value,
  onChange,
  roles,
}: {
  value: string;
  onChange: (v: string) => void;
  roles: AccessRole[];
}) {
  const role = roles.find((r) => r.key === value);
  return (
    <div className="grid gap-1.5">
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger>
          <SelectValue placeholder="Choose a role" />
        </SelectTrigger>
        <SelectContent>
          {roles.map((r) => (
            <SelectItem key={r.key} value={r.key}>
              {r.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {role ? <p className="text-xs text-muted-foreground">{role.description}</p> : null}
    </div>
  );
}

function AccessDialog({
  user,
  roles,
  onClose,
}: {
  user: AdminUser | null;
  roles: AccessRole[];
  onClose: () => void;
}) {
  const [roleKey, setRoleKey] = useState("");
  const [scope, setScope] = useState<string[] | "all">("all");
  const [seen, setSeen] = useState<string | null>(null);
  if (user && user.id !== seen) {
    setSeen(user.id);
    setRoleKey(user.roleKey);
    setScope(user.entityScope);
  }
  if (!user && seen) setSeen(null);
  const save = useMutation(updateUserAccess);
  const e = employeeById(user?.employeeId);
  return (
    <Dialog open={!!user} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Change role and companies</DialogTitle>
          <DialogDescription>{e ? `${e.fullName}, ${e.email}` : null}</DialogDescription>
        </DialogHeader>
        <div className="grid gap-4">
          <Field label="Role">
            <RoleSelect value={roleKey} onChange={setRoleKey} roles={roles} />
          </Field>
          <Field
            label="Companies"
            error={scope !== "all" && !scope.length ? "Choose at least one company." : null}
          >
            <ScopePicker value={scope} onChange={setScope} />
          </Field>
          <p className="rounded-lg bg-muted/50 p-3 text-xs text-muted-foreground">
            The change takes effect at their next sign-in and is recorded in the audit log.
          </p>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            disabled={save.pending || (scope !== "all" && !scope.length)}
            onClick={async () => {
              if (await attempt(() => save.run(user!.id, roleKey, scope), "Access updated"))
                onClose();
            }}
          >
            {save.pending ? <Loader2 className="animate-spin" /> : null} Save access
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function InviteDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
}) {
  const { data: roles } = useApi(listRoles, []);
  const { data: users } = useApi(listAdminUsers, []);
  const [employeeId, setEmployeeId] = useState<string | null>(null);
  const [roleKey, setRoleKey] = useState("hr-admin");
  const [scope, setScope] = useState<string[] | "all">([]);
  const [message, setMessage] = useState("");
  const [touched, setTouched] = useState(false);
  const invite = useMutation(inviteUser);
  const taken = useMemo(
    () => new Set((users ?? []).filter((u) => u.status !== "Deactivated").map((u) => u.employeeId)),
    [users],
  );
  const filter = useMemo(() => (e: { id: string }) => !taken.has(e.id), [taken]);
  const reset = () => {
    setEmployeeId(null);
    setRoleKey("hr-admin");
    setScope([]);
    setMessage("");
    setTouched(false);
  };
  const emp = employeeById(employeeId);
  const errors = {
    employee: !employeeId ? "Choose who to invite." : null,
    scope: scope !== "all" && !scope.length ? "Choose at least one company." : null,
  };
  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        onOpenChange(o);
        if (!o) reset();
      }}
    >
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Invite user</DialogTitle>
          <DialogDescription>
            They receive an email to set a password and enrol two-factor authentication before their
            first sign-in.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-4">
          <Field
            label="Employee"
            error={touched ? errors.employee : null}
            hint={
              emp
                ? `Invitation goes to ${emp.email}`
                : "Only active employees without an admin account are listed."
            }
          >
            <EmployeePicker
              value={employeeId}
              onChange={(id) => {
                setEmployeeId(id);
                const e = employeeById(id);
                if (e && scope !== "all" && !scope.length) setScope([e.entityId]);
              }}
              filter={filter}
              invalid={touched && !!errors.employee}
            />
          </Field>
          <Field label="Role">
            <RoleSelect value={roleKey} onChange={setRoleKey} roles={roles ?? []} />
          </Field>
          <Field label="Companies" error={touched ? errors.scope : null}>
            <ScopePicker value={scope} onChange={setScope} />
          </Field>
          <Field label="Personal message" optional>
            <Textarea
              rows={2}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Welcome to SBP People. You'll manage attendance for the Kalideres workshop."
            />
          </Field>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            disabled={invite.pending}
            onClick={async () => {
              setTouched(true);
              if (errors.employee || errors.scope) return;
              if (
                await attempt(
                  () =>
                    invite.run({ employeeId: employeeId!, roleKey, entityScope: scope, message }),
                  `Invitation sent to ${emp?.email}`,
                )
              ) {
                onOpenChange(false);
                reset();
              }
            }}
          >
            {invite.pending ? <Loader2 className="animate-spin" /> : <Send />} Send invitation
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ── Roles ──────────────────────────────────────────────────────────────────

function RolesView() {
  const { data: roles, loading } = useApi(listRoles, []);
  const { data: security } = useApi(getSecurity, []);
  const [selected, setSelected] = useState("hr-admin");
  const [editing, setEditing] = useState<AccessRole | null>(null);
  const [deleting, setDeleting] = useState<AccessRole | null>(null);
  const perm = useMutation(setPermission);
  const mask = useMutation(setUnmasked);
  const del = useMutation(deleteRole);
  const role = roles?.find((r) => r.key === selected) ?? roles?.[0];

  if (loading && !roles) return <LoadingBlock />;
  if (!roles || !role) return <EmptyState icon={Users} title="No roles" />;

  const toggle = async (moduleKey: string, action: PermAction, value: boolean) => {
    try {
      await perm.run(role.key, moduleKey, action, value);
      toast.success(
        `${PERM_MODULES.find((m) => m.key === moduleKey)?.label}: ${PERM_ACTIONS.find((a) => a.key === action)?.label.toLowerCase()} ${value ? "granted" : "removed"}`,
      );
    } catch (e) {
      toast.error(e instanceof Error ? e.message : String(e));
    }
  };

  return (
    <div className="grid gap-4 xl:grid-cols-[18rem_minmax(0,1fr)]">
      <div className="grid content-start gap-2">
        {roles.map((r) => (
          <button
            key={r.key}
            type="button"
            onClick={() => setSelected(r.key)}
            className={cn(
              "cursor-pointer rounded-xl border bg-card p-3.5 text-left transition-colors",
              r.key === role.key
                ? "border-primary/40 ring-1 ring-primary/20"
                : "hover:border-primary/20",
            )}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-semibold">{r.name}</span>
              <span className="text-xs text-muted-foreground tabular">
                {r.users} {r.users === 1 ? "user" : "users"}
              </span>
            </div>
            <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">{r.description}</p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              <StatusBadge tone={r.system ? "plum" : "info"} dot={false}>
                {r.system ? "Default" : "Custom"}
              </StatusBadge>
              {r.locked ? (
                <StatusBadge tone="neutral" dot={false}>
                  Full access
                </StatusBadge>
              ) : null}
            </div>
          </button>
        ))}
      </div>

      <div className="grid min-w-0 content-start gap-4">
        <Panel
          title={role.name}
          description={`${role.description} Data scope: ${role.dataScope}.`}
          actions={
            role.locked ? (
              <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                <Lock className="h-3.5 w-3.5" /> Can't be changed
              </span>
            ) : (
              <div className="flex gap-2">
                <Button variant="outline" size="sm" onClick={() => setEditing(role)}>
                  Edit details
                </Button>
                {!role.system ? (
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8"
                    aria-label="Delete role"
                    onClick={() => setDeleting(role)}
                  >
                    <Trash2 />
                  </Button>
                ) : null}
              </div>
            )
          }
          flush
        >
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-sm">
              <thead>
                <tr className="border-b bg-muted/30 text-xs text-muted-foreground">
                  <th className="px-5 py-2.5 text-left font-medium">Module</th>
                  {PERM_ACTIONS.map((a) => (
                    <th key={a.key} className="px-2 py-2.5 text-center font-medium">
                      {a.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {PERM_MODULES.map((m) => {
                  const p = role.permissions[m.key] ?? {};
                  return (
                    <tr key={m.key} className="border-b last:border-b-0 hover:bg-muted/20">
                      <td className="px-5 py-3">
                        <div className="font-medium">{m.label}</div>
                        <div className="text-xs text-muted-foreground">{m.description}</div>
                      </td>
                      {PERM_ACTIONS.map((a) => (
                        <td key={a.key} className="px-2 py-3 text-center">
                          {m.actions.includes(a.key) ? (
                            <Checkbox
                              aria-label={`${m.label} ${a.label}`}
                              checked={!!p[a.key]}
                              disabled={role.locked || perm.pending}
                              onCheckedChange={(v) => void toggle(m.key, a.key, v === true)}
                            />
                          ) : (
                            <span className="text-muted-foreground/50">-</span>
                          )}
                        </td>
                      ))}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="border-t px-5 py-2.5 text-xs text-muted-foreground">
            Granting any action also grants View. Removing View removes every action on that module.
          </p>
        </Panel>

        <Panel
          title="Sensitive data"
          description="Which masked fields this role sees in full. Everyone else sees masked values on screens and exports."
        >
          <div className="grid gap-3 sm:grid-cols-2">
            {SENSITIVE_FIELDS.map((f) => {
              const on = role.unmasked.includes(f.key);
              const globallyOff = security && !security.policy.masking[f.key];
              return (
                <div
                  key={f.key}
                  className="flex items-center justify-between gap-3 rounded-lg border p-3"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-medium">{f.label}</div>
                    <div className="text-xs text-muted-foreground">
                      {globallyOff ? (
                        "Masking is off in Security, so every admin sees it"
                      ) : on ? (
                        "Shown in full"
                      ) : (
                        <>
                          Shown as <span className="font-mono">{f.example}</span>
                        </>
                      )}
                    </div>
                  </div>
                  <Switch
                    checked={on}
                    disabled={role.locked || mask.pending}
                    aria-label={`${role.name} sees ${f.label}`}
                    onCheckedChange={(v) =>
                      void attempt(
                        () => mask.run(role.key, f.key, v),
                        v
                          ? `${role.name} now sees ${f.label.toLowerCase()} in full`
                          : `${f.label} masked for ${role.name}`,
                      )
                    }
                  />
                </div>
              );
            })}
          </div>
        </Panel>
      </div>

      <RoleDialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)} role={editing} />
      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(null)}
        title={`Delete ${deleting?.name}?`}
        description="The role and its permissions are removed. Users must be moved to another role first."
        confirmLabel="Delete role"
        onConfirm={async () => {
          const ok = await attempt(() => del.run(deleting!.key), "Role deleted");
          if (ok) setSelected("hr-admin");
          return ok;
        }}
      />
    </div>
  );
}

const SCOPES = [
  "All companies",
  "Assigned companies",
  "One site",
  "Direct and indirect reports",
  "Own department",
];

function RoleDialog({
  open,
  onOpenChange,
  role,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  role?: AccessRole | null;
}) {
  const { data: roles } = useApi(listRoles, []);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [copyFrom, setCopyFrom] = useState("hr-admin");
  const [dataScope, setDataScope] = useState("Assigned companies");
  const [touched, setTouched] = useState(false);
  const [seen, setSeen] = useState<string | null>(null);
  const key = open ? (role?.key ?? "new") : null;
  if (key !== seen) {
    setSeen(key);
    setName(role?.name ?? "");
    setDescription(role?.description ?? "");
    setDataScope(role?.dataScope ?? "Assigned companies");
    setCopyFrom("hr-admin");
    setTouched(false);
  }
  const save = useMutation(saveRole);
  const err = name.trim().length < 3 ? "Enter a role name of at least 3 characters." : null;
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{role ? `Edit ${role.name}` : "New role"}</DialogTitle>
          <DialogDescription>
            {role
              ? "Permissions are edited in the matrix."
              : "Start from an existing role's permissions, then adjust them in the matrix."}
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-4">
          <Field label="Role name" htmlFor="role-name" error={touched ? err : null}>
            <Input
              id="role-name"
              value={name}
              disabled={role?.system}
              onChange={(e) => setName(e.target.value)}
              placeholder="Payroll Reviewer"
            />
          </Field>
          <Field label="Description" htmlFor="role-desc">
            <Textarea
              id="role-desc"
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </Field>
          {!role ? (
            <Field label="Copy permissions from">
              <Select value={copyFrom} onValueChange={setCopyFrom}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__none">Start with no permissions</SelectItem>
                  {(roles ?? [])
                    .filter((r) => !r.locked)
                    .map((r) => (
                      <SelectItem key={r.key} value={r.key}>
                        {r.name}
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
            </Field>
          ) : null}
          <Field
            label="Data scope"
            hint="Limits which employees' data the role can see, on top of the company scope of each user."
          >
            <Select value={dataScope} onValueChange={setDataScope}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {SCOPES.map((s) => (
                  <SelectItem key={s} value={s}>
                    {s}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            disabled={save.pending}
            onClick={async () => {
              setTouched(true);
              if (err) return;
              const ok = await attempt(
                () =>
                  save.run({
                    key: role?.key,
                    name,
                    description,
                    dataScope,
                    copyFrom: copyFrom === "__none" ? undefined : copyFrom,
                  }),
                role ? "Role updated" : "Role created",
              );
              if (ok) onOpenChange(false);
            }}
          >
            {save.pending ? <Loader2 className="animate-spin" /> : role ? null : <Copy />}{" "}
            {role ? "Save role" : "Create role"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

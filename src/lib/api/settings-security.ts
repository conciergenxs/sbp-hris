/**
 * Settings → Security and Audit log: account security policy, data
 * protection posture, sessions, sign-in history and the audit trail.
 */
import { fail, mockRequest, must, newId } from "@/mocks/runtime";
import { docPath, registerMockFile } from "@/mocks/files";
import { employeeById } from "@/mocks/data/employees";
import { fmtDate, fmtDateTime } from "@/lib/format";
import {
  loginHistory,
  platform,
  policy,
  sessions,
  type IpRule,
  type SecurityPolicy,
} from "@/mocks/settings/security";
import { adminUsers } from "@/mocks/settings/access";
import { integrations } from "@/mocks/settings/workflow";
import { auditLog, currentActorId, originFor, recordAudit } from "@/mocks/settings/audit";

export type { SecurityPolicy, IpRule, ActiveSession, LoginEvent } from "@/mocks/settings/security";
export type { AuditEntry, AuditModule, AuditSeverity, AuditResult } from "@/mocks/settings/audit";
export { AUDIT_MODULES } from "@/mocks/settings/audit";

export interface PostureCheck {
  key: string;
  label: string;
  detail: string;
  ok: boolean;
  weight: number;
  /** Section anchor on the Security page that fixes it. */
  anchor: string;
}

function posture(): { score: number; checks: PostureCheck[] } {
  const activeAdmins = adminUsers.filter((u) => u.status === "Active");
  const notEnrolled = activeAdmins.filter((u) => u.twoFactor === "Not set up").length;
  const p = policy;
  const checks: PostureCheck[] = [
    {
      key: "2fa",
      label: "Two-factor authentication required",
      detail:
        p.twoFactor.enforcement === "optional"
          ? "Two-factor is optional for everyone"
          : p.twoFactor.enforcement === "admins"
            ? "Required for every admin account"
            : "Required for every account",
      ok: p.twoFactor.enforcement !== "optional",
      weight: 20,
      anchor: "authentication",
    },
    {
      key: "2fa-enrolled",
      label: "Every active admin enrolled in 2FA",
      detail: notEnrolled
        ? `${notEnrolled} active admin${notEnrolled > 1 ? "s have" : " has"} not set up 2FA`
        : "All active admins are enrolled",
      ok: notEnrolled === 0,
      weight: 10,
      anchor: "authentication",
    },
    {
      key: "pw",
      label: "Strong password policy",
      detail: `Minimum ${p.password.minLength} characters${p.password.requireSymbol && p.password.requireNumber && p.password.requireUppercase ? ", mixed character types" : ""}`,
      ok: p.password.minLength >= 12 && p.password.requireNumber && p.password.requireUppercase,
      weight: 10,
      anchor: "password",
    },
    {
      key: "lockout",
      label: "Brute-force lockout",
      detail: `Locks after ${p.password.lockoutAttempts} failed attempts`,
      ok: p.password.lockoutAttempts <= 5,
      weight: 5,
      anchor: "password",
    },
    {
      key: "idle",
      label: "Idle sessions end within 30 minutes",
      detail: `Idle timeout ${p.session.idleTimeoutMinutes} minutes`,
      ok: p.session.idleTimeoutMinutes <= 30,
      weight: 10,
      anchor: "sessions",
    },
    {
      key: "ip",
      label: "Admin console restricted by IP",
      detail: p.ipAllowlist.enabled
        ? `${p.ipAllowlist.rules.length} allowed ranges`
        : "Allowlist is off",
      ok: p.ipAllowlist.enabled && p.ipAllowlist.rules.length > 0,
      weight: 15,
      anchor: "network",
    },
    {
      key: "sso",
      label: "Single sign-on with Google Workspace",
      detail: p.sso.google ? `Enabled for @${p.sso.domain}` : "Off",
      ok: p.sso.google,
      weight: 10,
      anchor: "authentication",
    },
    {
      key: "mask",
      label: "Sensitive fields masked by default",
      detail: `${Object.values(p.masking).filter(Boolean).length} of 4 fields masked`,
      ok: Object.values(p.masking).every(Boolean),
      weight: 15,
      anchor: "masking",
    },
    {
      key: "export",
      label: "Exports mask sensitive data",
      detail: p.exports.maskSensitive
        ? "Masked unless the role may see them"
        : "Exports include raw values",
      ok: p.exports.maskSensitive,
      weight: 5,
      anchor: "masking",
    },
  ];
  const score = checks.reduce((s, c) => s + (c.ok ? c.weight : 0), 0);
  return { score, checks };
}

export function getSecurity() {
  return mockRequest(() => ({
    policy,
    platform,
    ...posture(),
    enrolment: {
      active: adminUsers.filter((u) => u.status === "Active").length,
      authenticator: adminUsers.filter(
        (u) => u.status === "Active" && u.twoFactor === "Authenticator app",
      ).length,
      sms: adminUsers.filter((u) => u.status === "Active" && u.twoFactor === "SMS").length,
      none: adminUsers.filter((u) => u.status === "Active" && u.twoFactor === "Not set up").length,
    },
  }));
}

type Section = Exclude<keyof SecurityPolicy, "ipAllowlist">;

const SECTION_LABEL: Record<Section, string> = {
  twoFactor: "Two-factor authentication",
  password: "Password policy",
  session: "Session policy",
  sso: "Single sign-on",
  masking: "Field-level masking",
  exports: "Export protection",
  retention: "Data retention",
};

function describe(v: unknown): string {
  if (typeof v === "boolean") return v ? "On" : "Off";
  if (v && typeof v === "object")
    return (
      Object.entries(v)
        .filter(([, x]) => x)
        .map(([k]) => k)
        .join(", ") || "None"
    );
  return String(v);
}

export function updateSecurity<S extends Section>(section: S, patch: Partial<SecurityPolicy[S]>) {
  return mockRequest(() => {
    const current = policy[section] as Record<string, unknown>;
    const next = { ...current, ...patch } as Record<string, unknown>;
    if (section === "password") {
      const pw = next as SecurityPolicy["password"];
      if (pw.minLength < 8 || pw.minLength > 64)
        fail("Minimum length must be between 8 and 64 characters.");
      if (pw.lockoutAttempts < 3 || pw.lockoutAttempts > 10)
        fail("Lockout must trigger after 3 to 10 attempts.");
    }
    if (section === "session") {
      const s = next as SecurityPolicy["session"];
      if (s.idleTimeoutMinutes < 5 || s.idleTimeoutMinutes > 240)
        fail("Idle timeout must be between 5 and 240 minutes.");
    }
    if (section === "twoFactor") {
      const t = next as SecurityPolicy["twoFactor"];
      if (!t.methods.authenticator && !t.methods.sms && !t.methods.email)
        fail("Keep at least one two-factor method available.");
    }
    if (section === "sso") {
      const s = next as SecurityPolicy["sso"];
      if (s.enforce && !s.google) fail("Turn on Google Workspace sign-in before enforcing it.");
      if (s.google && integrations.find((i) => i.id === "int-google")?.status !== "Connected")
        fail("Connect Google Workspace in Integrations first.");
      if (!/^[a-z0-9.-]+\.[a-z]{2,}$/.test(String(s.domain)))
        fail("Enter a valid domain, for example sbpgroup.co.id.");
    }
    const changes = Object.keys(patch)
      .filter((k) => describe(current[k]) !== describe(next[k]))
      .map((k) => ({
        field: k
          .replace(/([A-Z])/g, " $1")
          .toLowerCase()
          .replace(/^./, (c) => c.toUpperCase()),
        before: describe(current[k]),
        after: describe(next[k]),
      }));
    Object.assign(current, patch);
    if (changes.length) {
      recordAudit({
        module: "Security",
        action: "Security policy updated",
        target: SECTION_LABEL[section],
        summary: `${SECTION_LABEL[section]} changed`,
        changes,
        severity: "Critical",
      });
    }
    return policy;
  });
}

const CIDR_RE =
  /^(25[0-5]|2[0-4]\d|1?\d?\d)(\.(25[0-5]|2[0-4]\d|1?\d?\d)){3}(\/(3[0-2]|[12]?\d))?$/;

export function addIpRule(cidr: string, label: string) {
  return mockRequest(() => {
    const value = cidr.trim();
    if (!CIDR_RE.test(value)) fail("Enter an IPv4 address or range, for example 103.28.52.0/24.");
    if (!label.trim()) fail("Add a label so others know what this range is.");
    if (policy.ipAllowlist.rules.some((r) => r.cidr === value))
      fail("This range is already on the allowlist.");
    const rule: IpRule = {
      id: newId("ip"),
      cidr: value.includes("/") ? value : `${value}/32`,
      label: label.trim(),
      addedById: currentActorId(),
      addedAt: new Date().toISOString(),
    };
    policy.ipAllowlist.rules.push(rule);
    recordAudit({
      module: "Security",
      action: "IP allowlist updated",
      target: rule.label,
      summary: `Added ${rule.cidr}`,
      changes: [
        {
          field: "Allowlist",
          before: `${policy.ipAllowlist.rules.length - 1} ranges`,
          after: `${policy.ipAllowlist.rules.length} ranges`,
        },
      ],
      severity: "Critical",
    });
    return rule;
  });
}

export function removeIpRule(id: string) {
  return mockRequest(() => {
    const r = must(
      policy.ipAllowlist.rules.find((x) => x.id === id),
      "IP range",
    );
    const mine = originFor(currentActorId()).ip;
    const remaining = policy.ipAllowlist.rules.filter((x) => x.id !== id);
    if (policy.ipAllowlist.enabled && !remaining.some((x) => inCidr(mine, x.cidr))) {
      fail(`Removing this range would lock you out. Your IP is ${mine}.`);
    }
    policy.ipAllowlist.rules = remaining;
    recordAudit({
      module: "Security",
      action: "IP allowlist updated",
      target: r.label,
      summary: `Removed ${r.cidr}`,
      severity: "Critical",
    });
    return true;
  });
}

export function setIpAllowlist(enabled: boolean) {
  return mockRequest(() => {
    const mine = originFor(currentActorId()).ip;
    if (enabled && !policy.ipAllowlist.rules.some((x) => inCidr(mine, x.cidr)))
      fail(`Add your current IP (${mine}) before turning on the allowlist.`);
    policy.ipAllowlist.enabled = enabled;
    recordAudit({
      module: "Security",
      action: enabled ? "IP allowlist enabled" : "IP allowlist disabled",
      target: "Admin console",
      summary: enabled
        ? "Only listed networks can open the admin console"
        : "Admin console reachable from any network",
      severity: "Critical",
    });
    return true;
  });
}

function ipNum(ip: string) {
  return ip.split(".").reduce((n, p) => (n << 8) + Number(p), 0) >>> 0;
}
export function inCidr(ip: string, cidr: string) {
  const [base, bits = "32"] = cidr.split("/");
  const mask = Number(bits) === 0 ? 0 : (~0 << (32 - Number(bits))) >>> 0;
  return (ipNum(ip) & mask) === (ipNum(base!) & mask);
}

export function currentIp() {
  return originFor(currentActorId()).ip;
}

// ── Sessions and sign-ins ─────────────────────────────────────────────────

export function listSessions() {
  return mockRequest(() => {
    const me = currentActorId();
    if (!sessions.some((s) => s.employeeId === me)) {
      const o = originFor(me);
      sessions.unshift({
        id: newId("ses"),
        employeeId: me,
        device: o.device,
        ip: o.ip,
        location: o.location,
        startedAt: new Date(Date.now() - 40 * 60_000).toISOString(),
        lastActiveAt: new Date().toISOString(),
        current: true,
        method: "Password + 2FA",
      });
    }
    const first = sessions.find((s) => s.employeeId === me && !s.device.includes("app"));
    return sessions.map((s) => ({
      ...s,
      current: s.id === first?.id,
      lastActiveAt: s.id === first?.id ? new Date().toISOString() : s.lastActiveAt,
    }));
  });
}

export function revokeSession(id: string) {
  return mockRequest(() => {
    const s = must(
      sessions.find((x) => x.id === id),
      "Session",
    );
    const me = currentActorId();
    const mine = sessions.find((x) => x.employeeId === me && !x.device.includes("app"));
    if (mine?.id === id) fail("This is your current session. Use Sign out instead.");
    sessions.splice(sessions.indexOf(s), 1);
    const e = employeeById(s.employeeId);
    recordAudit({
      module: "Security",
      action: "Session revoked",
      target: e ? e.fullName : s.employeeId,
      summary: `${s.device}, ${s.ip}`,
      severity: "Critical",
    });
    return true;
  });
}

export function revokeOtherSessions() {
  return mockRequest(() => {
    const me = currentActorId();
    const keep = sessions.find((x) => x.employeeId === me && !x.device.includes("app"));
    const n = sessions.length - (keep ? 1 : 0);
    sessions.splice(0, sessions.length, ...(keep ? [keep] : []));
    recordAudit({
      module: "Security",
      action: "All sessions revoked",
      target: "All admin accounts",
      summary: `${n} sessions signed out`,
      severity: "Critical",
    });
    return n;
  });
}

export function listLoginHistory() {
  return mockRequest(() => loginHistory);
}

// ── Audit log ─────────────────────────────────────────────────────────────

export function listAuditLog() {
  return mockRequest(() => [...auditLog].sort((a, b) => b.at.localeCompare(a.at)));
}

/** Path of the generated audit report PDF for a filtered set of entries. */
export function auditReportPath(ids: string[], label: string) {
  const path = docPath("audit-report", `${Date.now().toString(36)}`);
  registerMockFile(path, () => {
    const rows = auditLog.filter((e) => ids.includes(e.id)).slice(0, 34);
    return {
      kind: "pdf",
      title: "Audit log report",
      subtitle: `${label}, generated ${fmtDateTime(new Date())}`,
      sections: [
        {
          heading: "Summary",
          lines: [
            `${ids.length} entries.`,
            "Entries are append-only and cannot be edited or deleted by any role.",
            ...(ids.length > rows.length
              ? [`First ${rows.length} entries shown; export CSV for the full list.`]
              : []),
          ],
        },
        {
          heading: "Entries",
          lines: rows.map(
            (e) =>
              `${fmtDateTime(e.at)}  ${employeeById(e.actorId)?.fullName ?? e.actorId}  ${e.module}: ${e.action}, ${e.target} (${e.ip})`,
          ),
        },
      ],
    };
  });
  return path;
}

/** Path of the security overview PDF, for auditors and the board. */
export function securityReportPath() {
  const path = docPath("security-overview", "current");
  registerMockFile(path, () => {
    const { score, checks } = posture();
    return {
      kind: "pdf",
      title: "Security and data protection overview",
      subtitle: `SBP People for SBP Group, ${fmtDate(new Date())}`,
      sections: [
        {
          heading: `Security posture: ${score} of 100`,
          lines: checks.map((c) => `${c.ok ? "[OK]" : "[ACTION]"} ${c.label}: ${c.detail}`),
        },
        {
          heading: "Data protection",
          lines: [
            `Data residency: ${platform.residency}. Primary ${platform.primaryRegion}; backups ${platform.backupRegion}.`,
            `Encryption at rest: ${platform.encryptionAtRest}. Last key rotation ${fmtDate(platform.keyRotatedAt)}.`,
            `Encryption in transit: ${platform.encryptionInTransit}.`,
            `Backups: ${platform.backups}.`,
          ],
        },
        {
          heading: "Independent testing",
          lines: [
            `Last penetration test ${fmtDate(platform.pentest.date)} by ${platform.pentest.vendor}. Scope: ${platform.pentest.scope}.`,
            `Findings: ${platform.pentest.findings.critical} critical, ${platform.pentest.findings.high} high, ${platform.pentest.findings.medium} medium, ${platform.pentest.findings.low} low. ${platform.pentest.resolved} resolved.`,
            `Next test due ${fmtDate(platform.pentest.nextDue)}.`,
          ],
        },
        {
          heading: "Compliance",
          lines: platform.compliance.map((c) => `${c.label}: ${c.status}. ${c.note}.`),
        },
      ],
    };
  });
  return path;
}

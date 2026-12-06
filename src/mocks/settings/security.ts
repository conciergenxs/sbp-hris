/**
 * Security policy, data-protection posture, active sessions and sign-in
 * history for the admin console.
 */
import { createRng } from "@/mocks/rng";
import { at, day } from "@/mocks/dates";
import { accounts } from "@/mocks/data/users";
import { employeeById, employees, people } from "@/mocks/data/employees";
import { originFor } from "@/mocks/settings/audit";
import type { SensitiveField } from "@/mocks/settings/access";

export interface IpRule {
  id: string;
  cidr: string;
  label: string;
  addedById: string;
  addedAt: string;
}

export interface SecurityPolicy {
  twoFactor: {
    enforcement: "all" | "admins" | "optional";
    methods: { authenticator: boolean; sms: boolean; email: boolean };
    rememberDeviceDays: number;
  };
  password: {
    minLength: number;
    requireUppercase: boolean;
    requireNumber: boolean;
    requireSymbol: boolean;
    expiryDays: number;
    historyCount: number;
    lockoutAttempts: number;
    lockoutMinutes: number;
  };
  session: {
    idleTimeoutMinutes: number;
    maxSessionHours: number;
    singleSession: boolean;
    newDeviceAlert: boolean;
  };
  ipAllowlist: { enabled: boolean; rules: IpRule[] };
  sso: { google: boolean; domain: string; enforce: boolean; autoProvision: boolean };
  masking: Record<SensitiveField, boolean>;
  exports: { maskSensitive: boolean; watermark: boolean; requireReason: boolean };
  retention: { auditLogMonths: number; deletedEmployeeYears: number };
}

const rina = people.hcManager();
const kevin = employees.find((e) => e.positionId === "pos-it-mgr") ?? rina;

export const policy: SecurityPolicy = {
  twoFactor: {
    enforcement: "admins",
    methods: { authenticator: true, sms: true, email: false },
    rememberDeviceDays: 14,
  },
  password: {
    minLength: 12,
    requireUppercase: true,
    requireNumber: true,
    requireSymbol: true,
    expiryDays: 90,
    historyCount: 5,
    lockoutAttempts: 5,
    lockoutMinutes: 30,
  },
  session: {
    idleTimeoutMinutes: 30,
    maxSessionHours: 12,
    singleSession: false,
    newDeviceAlert: true,
  },
  ipAllowlist: {
    enabled: true,
    rules: [
      {
        id: "ip-1",
        cidr: "103.28.52.0/24",
        label: "Head Office Asemka",
        addedById: kevin.id,
        addedAt: at(-180, 10),
      },
      {
        id: "ip-2",
        cidr: "103.28.53.0/24",
        label: "Distribution Center Kapuk",
        addedById: kevin.id,
        addedAt: at(-180, 10, 5),
      },
      {
        id: "ip-3",
        cidr: "103.28.54.0/24",
        label: "Workshop Kalideres",
        addedById: kevin.id,
        addedAt: at(-120, 14),
      },
      {
        id: "ip-4",
        cidr: "180.252.118.0/24",
        label: "Factory Cikupa",
        addedById: rina.id,
        addedAt: at(-21, 9),
      },
      {
        id: "ip-5",
        cidr: "36.89.214.0/24",
        label: "Plant Cikarang",
        addedById: rina.id,
        addedAt: at(-21, 9, 4),
      },
      {
        id: "ip-6",
        cidr: "114.124.128.0/17",
        label: "Admin mobile (Telkomsel) with 2FA",
        addedById: kevin.id,
        addedAt: at(-60, 16),
      },
    ],
  },
  sso: { google: true, domain: "sbpgroup.co.id", enforce: false, autoProvision: false },
  masking: { salary: true, nik: true, bank: true, npwp: true },
  exports: { maskSensitive: true, watermark: true, requireReason: false },
  retention: { auditLogMonths: 24, deletedEmployeeYears: 5 },
};

/** Fixed facts about the platform, shown on the data protection panel. */
export const platform = {
  residency: "Indonesia (Jakarta)",
  primaryRegion: "Jakarta, availability zones A and B",
  backupRegion: "Batam, encrypted replica",
  encryptionAtRest: "AES-256, keys in a managed HSM, per-tenant data keys",
  encryptionInTransit: "TLS 1.3 with HSTS, TLS 1.2 minimum",
  keyRotatedAt: day(-37),
  backups: "Hourly snapshots, 35-day point-in-time recovery",
  lastBackupAt: new Date(Date.now() - 23 * 60_000).toISOString(),
  pentest: {
    date: day(-74),
    vendor: "Independent CREST-accredited firm",
    scope: "Admin web, employee app and public API",
    findings: { critical: 0, high: 0, medium: 2, low: 4 },
    resolved: 6,
    nextDue: day(-74 + 182),
  },
  compliance: [
    {
      label: "UU PDP (Law No. 27 of 2022)",
      status: "Aligned",
      note: "Data processing records, consent and data subject requests",
    },
    {
      label: "PP 71/2019 data localisation",
      status: "Aligned",
      note: "Personal data stored and processed in Indonesia",
    },
    {
      label: "ISO/IEC 27001 controls",
      status: "Aligned",
      note: "Annual external audit of the hosting provider",
    },
    {
      label: "Breach notification",
      status: "Ready",
      note: "Data subjects and regulator notified within 3 x 24 hours",
    },
  ],
  dpo: rina.id,
};

export interface ActiveSession {
  id: string;
  employeeId: string;
  device: string;
  ip: string;
  location: string;
  startedAt: string;
  lastActiveAt: string;
  current: boolean;
  method: "Password + 2FA" | "Google Workspace SSO";
}

const rng = createRng(61_733);

function buildSessions(): ActiveSession[] {
  const out: ActiveSession[] = [];
  accounts.forEach((a, i) => {
    const o = originFor(a.employeeId);
    out.push({
      id: `ses-${i + 1}`,
      employeeId: a.employeeId,
      device: o.device,
      ip: o.ip,
      location: o.location,
      startedAt: new Date(Date.now() - rng.int(20, 360) * 60_000).toISOString(),
      lastActiveAt: new Date(Date.now() - rng.int(0, 18) * 60_000).toISOString(),
      current: false,
      method: i % 2 === 0 ? "Google Workspace SSO" : "Password + 2FA",
    });
  });
  // A second, mobile session for two admins.
  [accounts[0], accounts[1]].forEach((a, i) => {
    if (!a) return;
    out.push({
      id: `ses-m${i + 1}`,
      employeeId: a.employeeId,
      device: "SBP People app 4.12 on Android 14",
      ip: `114.124.${rng.int(130, 250)}.${rng.int(2, 250)}`,
      location: "Jakarta, ID (Telkomsel mobile)",
      startedAt: new Date(Date.now() - rng.int(600, 1400) * 60_000).toISOString(),
      lastActiveAt: new Date(Date.now() - rng.int(30, 240) * 60_000).toISOString(),
      current: false,
      method: "Password + 2FA",
    });
  });
  return out;
}

export const sessions: ActiveSession[] = buildSessions();

export interface LoginEvent {
  id: string;
  at: string;
  employeeId: string;
  email: string;
  result: "Success" | "Failed" | "Blocked" | "Locked";
  reason: string;
  method: string;
  ip: string;
  device: string;
  location: string;
}

function buildLogins(): LoginEvent[] {
  const out: LoginEvent[] = [];
  const admins = accounts.map((a) => employeeById(a.employeeId)!).filter(Boolean);
  let n = 0;
  for (let d = -14; d <= 0; d++) {
    const dow = new Date(at(d)).getDay();
    const count = dow === 0 || dow === 6 ? rng.int(0, 2) : rng.int(5, 9);
    for (let i = 0; i < count; i++) {
      const e = rng.pick(admins);
      const o = originFor(e.id);
      const roll = rng.next();
      const result: LoginEvent["result"] =
        roll < 0.88 ? "Success" : roll < 0.97 ? "Failed" : "Blocked";
      n += 1;
      out.push({
        id: `lg-${n}`,
        at: at(d, rng.int(7, d === 0 ? Math.max(7, new Date().getHours()) : 19), rng.int(0, 59)),
        employeeId: e.id,
        email: e.email,
        result,
        reason:
          result === "Success"
            ? "Signed in"
            : result === "Failed"
              ? rng.pick([
                  "Incorrect password",
                  "Incorrect authenticator code",
                  "Authenticator code expired",
                ])
              : "IP address not on the allowlist",
        method: rng.chance(0.5) ? "Google Workspace SSO" : "Password + authenticator",
        ip:
          result === "Blocked"
            ? `${rng.int(36, 182)}.${rng.int(1, 254)}.${rng.int(1, 254)}.${rng.int(1, 254)}`
            : o.ip,
        device: o.device,
        location:
          result === "Blocked"
            ? rng.pick(["Surabaya, ID", "Singapore, SG", "Medan, ID"])
            : o.location,
      });
    }
  }
  // A brute-force attempt that the lockout stopped.
  const target = employees.find((e) => e.positionId === "pos-payroll-spv")!;
  for (let k = 0; k < 5; k++) {
    n += 1;
    out.push({
      id: `lg-${n}`,
      at: at(-3, 2, 11 + k),
      employeeId: target.id,
      email: target.email,
      result: k < 4 ? "Failed" : "Locked",
      reason:
        k < 4 ? "Incorrect password" : "Account locked for 30 minutes after 5 failed attempts",
      method: "Password",
      ip: "45.148.10.77",
      device: "Unknown browser on Linux",
      location: "Amsterdam, NL",
    });
  }
  return out
    .filter((e) => new Date(e.at).getTime() <= Date.now())
    .sort((a, b) => b.at.localeCompare(a.at));
}

export const loginHistory: LoginEvent[] = buildLogins();

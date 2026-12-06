import { useEffect, useMemo, useState, type ReactNode } from "react";
import { toast } from "sonner";
import {
  AlertTriangle,
  CheckCircle2,
  Database,
  Download,
  FileLock2,
  Fingerprint,
  Globe2,
  KeyRound,
  Laptop,
  Loader2,
  Lock,
  LogOut,
  MapPin,
  Plus,
  ServerCog,
  ShieldCheck,
  Smartphone,
  Trash2,
} from "lucide-react";
import { useApi, useMutation } from "@/lib/use-api";
import {
  addIpRule,
  currentIp,
  getSecurity,
  listLoginHistory,
  listSessions,
  removeIpRule,
  revokeOtherSessions,
  revokeSession,
  securityReportPath,
  setIpAllowlist,
  updateSecurity,
  type ActiveSession,
  type LoginEvent,
  type PostureCheck,
  type SecurityPolicy,
} from "@/lib/api/settings-security";
import { SENSITIVE_FIELDS } from "@/lib/api/settings-access";
import { fmtDate, fmtDateTime, fmtRelative } from "@/lib/format";
import { employeeById } from "@/mocks/data/employees";
import { LoadingBlock, Panel, Segmented } from "@/components/app/page";
import { DataTable, type Column } from "@/components/app/data-table";
import { StatusBadge } from "@/components/app/status-badge";
import { EmployeeCell } from "@/components/app/person";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Label } from "@/components/ui/label";
import { SettingRow, SettingsHeader } from "@/components/settings/nav";
import { ConfirmDialog, attempt, errorMessage } from "@/components/settings/shared";
import { cn } from "@/lib/utils";

type View = "policies" | "protection" | "sessions" | "history";

const ANCHOR_VIEW: Record<string, View> = {
  authentication: "policies",
  password: "policies",
  sessions: "policies",
  network: "policies",
  masking: "protection",
};

type AnySection = keyof SecurityPolicy;
const saveFn = updateSecurity as unknown as (
  section: AnySection,
  patch: Record<string, unknown>,
) => Promise<SecurityPolicy>;

export function SecurityPage() {
  const { data, loading } = useApi(getSecurity, []);
  const [view, setView] = useState<View>("policies");
  const save = useMutation(saveFn);
  // Optimistic overrides so switches respond instantly; cleared on fresh data.
  const [over, setOver] = useState<Record<string, unknown>>({});
  useEffect(() => setOver({}), [data]);

  const policy = useMemo(() => {
    if (!data) return null;
    const p = structuredClone(data.policy) as SecurityPolicy;
    for (const [k, v] of Object.entries(over)) {
      const [sec, field] = k.split(".") as [AnySection, string];
      (p[sec] as Record<string, unknown>)[field] = v;
    }
    return p;
  }, [data, over]);

  const apply = async (
    section: AnySection,
    patch: Record<string, unknown>,
    message = "Security policy updated",
  ) => {
    const keys = Object.fromEntries(Object.entries(patch).map(([k, v]) => [`${section}.${k}`, v]));
    setOver((o) => ({ ...o, ...keys }));
    try {
      await save.run(section, patch);
      toast.success(message);
    } catch (e) {
      setOver((o) => {
        const n = { ...o };
        Object.keys(keys).forEach((k) => delete n[k]);
        return n;
      });
      toast.error(errorMessage(e));
    }
  };

  const fix = (c: PostureCheck) => {
    setView(ANCHOR_VIEW[c.anchor] ?? "policies");
    setTimeout(
      () =>
        document
          .getElementById(`sec-${c.anchor}`)
          ?.scrollIntoView({ behavior: "smooth", block: "start" }),
      60,
    );
  };

  return (
    <div>
      <SettingsHeader
        title="Security"
        description="Control how admins sign in, who can reach the console, and how employee data is protected. Every change here is written to the audit log."
        actions={
          <Button variant="outline" asChild>
            <a href={securityReportPath()}>
              <Download /> Security overview PDF
            </a>
          </Button>
        }
      />
      {!data || !policy ? (
        loading ? (
          <LoadingBlock />
        ) : null
      ) : (
        <>
          <div className="mb-6 grid gap-4">
            <PosturePanel score={data.score} checks={data.checks} onFix={fix} />
            <ProtectionSummary platform={data.platform} />
          </div>
          <Segmented
            className="mb-4"
            value={view}
            onChange={setView}
            options={[
              { value: "policies", label: "Access policies" },
              { value: "protection", label: "Data protection" },
              { value: "sessions", label: "Active sessions" },
              { value: "history", label: "Sign-in history" },
            ]}
          />
          {view === "policies" ? (
            <Policies policy={policy} enrolment={data.enrolment} apply={apply} />
          ) : null}
          {view === "protection" ? (
            <Protection policy={policy} platform={data.platform} apply={apply} />
          ) : null}
          {view === "sessions" ? <Sessions idle={policy.session.idleTimeoutMinutes} /> : null}
          {view === "history" ? <History /> : null}
        </>
      )}
    </div>
  );
}

// ── Posture ────────────────────────────────────────────────────────────────

function ScoreRing({ score }: { score: number }) {
  const r = 42;
  const c = 2 * Math.PI * r;
  const color = score >= 85 ? "var(--success)" : score >= 60 ? "var(--amber)" : "var(--danger)";
  return (
    <div className="relative h-28 w-28 shrink-0">
      <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90">
        <circle cx="50" cy="50" r={r} fill="none" stroke="var(--muted)" strokeWidth="9" />
        <circle
          cx="50"
          cy="50"
          r={r}
          fill="none"
          stroke={color}
          strokeWidth="9"
          strokeLinecap="round"
          strokeDasharray={`${(score / 100) * c} ${c}`}
          style={{ transition: "stroke-dasharray 600ms ease" }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-3xl font-bold tabular tracking-[-0.03em]">{score}</span>
        <span className="text-[11px] text-muted-foreground">of 100</span>
      </div>
    </div>
  );
}

function PosturePanel({
  score,
  checks,
  onFix,
}: {
  score: number;
  checks: PostureCheck[];
  onFix: (c: PostureCheck) => void;
}) {
  const open = checks.filter((c) => !c.ok);
  const label = score >= 85 ? "Strong" : score >= 60 ? "Fair" : "At risk";
  return (
    <Panel
      title="Security posture"
      description="Scored from the policies below. Recalculated on every change."
    >
      <div className="flex flex-col gap-5 sm:flex-row sm:items-start">
        <div className="flex items-center gap-4 sm:flex-col sm:items-center">
          <ScoreRing score={score} />
          <StatusBadge tone={score >= 85 ? "success" : score >= 60 ? "warning" : "danger"}>
            {label}
          </StatusBadge>
        </div>
        <ul className="grid min-w-0 flex-1 gap-1.5 md:grid-cols-2">
          {[...open, ...checks.filter((c) => c.ok)].map((c) => (
            <li
              key={c.key}
              className="flex items-start gap-2.5 rounded-lg px-2 py-1.5 text-sm hover:bg-muted/40"
            >
              {c.ok ? (
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-success" />
              ) : (
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warning" />
              )}
              <div className="min-w-0 flex-1">
                <div className={cn("font-medium", c.ok ? "text-foreground" : "text-warning")}>
                  {c.label}
                </div>
                <div className="text-xs text-muted-foreground">{c.detail}</div>
              </div>
              {!c.ok ? (
                <Button
                  size="sm"
                  variant="outline"
                  className="h-7 shrink-0"
                  onClick={() => onFix(c)}
                >
                  Review
                </Button>
              ) : null}
            </li>
          ))}
        </ul>
      </div>
    </Panel>
  );
}

type Platform = Awaited<ReturnType<typeof getSecurity>>["platform"];

function Fact({
  icon: Icon,
  label,
  value,
  sub,
  good = true,
}: {
  icon: typeof Lock;
  label: string;
  value: ReactNode;
  sub?: ReactNode;
  good?: boolean;
}) {
  return (
    <div className="flex gap-3 rounded-lg border bg-background/60 p-3">
      <div
        className={cn(
          "flex h-8 w-8 shrink-0 items-center justify-center rounded-lg",
          good ? "bg-success-soft text-success" : "bg-warning-soft text-warning",
        )}
      >
        <Icon className="h-4 w-4" />
      </div>
      <div className="min-w-0">
        <div className="text-xs text-muted-foreground">{label}</div>
        <div className="text-sm font-semibold text-foreground">{value}</div>
        {sub ? <div className="mt-0.5 text-xs text-muted-foreground">{sub}</div> : null}
      </div>
    </div>
  );
}

function ProtectionSummary({ platform }: { platform: Platform }) {
  const f = platform.pentest.findings;
  return (
    <Panel title="Data protection" description="How SBP People stores and protects employee data.">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <Fact
          icon={MapPin}
          label="Data residency"
          value={platform.residency}
          sub="Personal data never leaves Indonesia"
        />
        <Fact
          icon={Lock}
          label="Encryption at rest"
          value="Active, AES-256"
          sub={`Keys rotated ${fmtDate(platform.keyRotatedAt)}`}
        />
        <Fact
          icon={Globe2}
          label="Encryption in transit"
          value="Active, TLS 1.3"
          sub="HSTS enforced on every domain"
        />
        <Fact
          icon={Database}
          label="Backups"
          value={`Last ${fmtRelative(platform.lastBackupAt).toLowerCase()}`}
          sub="Hourly, 35-day point-in-time recovery"
        />
        <Fact
          icon={ShieldCheck}
          label="Last penetration test"
          value={fmtDate(platform.pentest.date)}
          sub={`${f.critical} critical, ${f.high} high, ${f.medium} medium. All ${platform.pentest.resolved} findings resolved.`}
        />
        <Fact
          icon={FileLock2}
          label="UU PDP (Law 27/2022)"
          value="Aligned"
          sub="Breach notice within 3 x 24 hours"
        />
      </div>
    </Panel>
  );
}

// ── Policies ───────────────────────────────────────────────────────────────

type Apply = (
  section: AnySection,
  patch: Record<string, unknown>,
  message?: string,
) => Promise<void>;

function NumSelect({
  value,
  options,
  onChange,
  suffix,
  label,
}: {
  value: number;
  options: number[];
  onChange: (n: number) => void;
  suffix: (n: number) => string;
  label: string;
}) {
  return (
    <Select value={String(value)} onValueChange={(v) => onChange(Number(v))}>
      <SelectTrigger className="h-9 w-full sm:w-44" aria-label={label}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {options.map((o) => (
          <SelectItem key={o} value={String(o)}>
            {suffix(o)}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

function Policies({
  policy: p,
  enrolment,
  apply,
}: {
  policy: SecurityPolicy;
  enrolment: { active: number; authenticator: number; sms: number; none: number };
  apply: Apply;
}) {
  const [domain, setDomain] = useState(p.sso.domain);
  const enrolledPct = enrolment.active
    ? Math.round(((enrolment.active - enrolment.none) / enrolment.active) * 100)
    : 0;
  return (
    <div className="grid gap-4">
      <Panel
        title="Authentication"
        description="Two-factor authentication and single sign-on."
        className="scroll-mt-24"
        bodyClassName="px-5 py-1"
      >
        <div id="sec-authentication" className="scroll-mt-24" />
        <SettingRow
          title="Require two-factor authentication"
          description="A one-time code is required after the password. Admins can't turn it off for themselves."
          stack
        >
          <RadioGroup
            value={p.twoFactor.enforcement}
            onValueChange={(v) =>
              apply("twoFactor", { enforcement: v }, "Two-factor policy updated")
            }
            className="grid gap-2 sm:grid-cols-3"
          >
            {[
              { v: "all", t: "Every account", d: "Admins and employees" },
              { v: "admins", t: "Admin accounts", d: "Anyone with an admin role" },
              { v: "optional", t: "Optional", d: "Not recommended" },
            ].map((o) => (
              <Label
                key={o.v}
                htmlFor={`2fa-${o.v}`}
                className={cn(
                  "flex cursor-pointer items-start gap-2.5 rounded-lg border p-3 font-normal",
                  p.twoFactor.enforcement === o.v && "border-primary/40 bg-magenta-soft/40",
                )}
              >
                <RadioGroupItem id={`2fa-${o.v}`} value={o.v} className="mt-0.5" />
                <span>
                  <span className="block text-sm font-medium">{o.t}</span>
                  <span className="block text-xs text-muted-foreground">{o.d}</span>
                </span>
              </Label>
            ))}
          </RadioGroup>
        </SettingRow>
        <SettingRow
          title="Allowed methods"
          description="Authenticator apps are the most secure. SMS codes go to the phone number on the employee profile."
        >
          <div className="flex flex-wrap gap-4">
            {(
              [
                ["authenticator", "Authenticator app", Fingerprint],
                ["sms", "SMS", Smartphone],
                ["email", "Email code", KeyRound],
              ] as const
            ).map(([k, label, Icon]) => (
              <label key={k} className="flex cursor-pointer items-center gap-2 text-sm">
                <Checkbox
                  checked={p.twoFactor.methods[k]}
                  onCheckedChange={(v) =>
                    apply(
                      "twoFactor",
                      { methods: { ...p.twoFactor.methods, [k]: v === true } },
                      `${label} ${v ? "allowed" : "disabled"}`,
                    )
                  }
                />
                <Icon className="h-3.5 w-3.5 text-muted-foreground" />
                {label}
              </label>
            ))}
          </div>
        </SettingRow>
        <SettingRow
          title="Remember trusted devices"
          description="Skip the code on a recognised browser for this long."
        >
          <NumSelect
            label="Remember device"
            value={p.twoFactor.rememberDeviceDays}
            options={[0, 7, 14, 30]}
            onChange={(n) => apply("twoFactor", { rememberDeviceDays: n })}
            suffix={(n) => (n ? `${n} days` : "Always ask")}
          />
        </SettingRow>
        <SettingRow
          title="Two-factor enrolment"
          description={`${enrolment.authenticator} authenticator app, ${enrolment.sms} SMS, ${enrolment.none} not set up. Reset or remind users in Users and roles.`}
        >
          <div className="w-full sm:w-44">
            <div className="flex justify-between text-xs">
              <span className="text-muted-foreground">Active admins</span>
              <span className="font-semibold tabular">{enrolledPct}%</span>
            </div>
            <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-muted">
              <div
                className={cn(
                  "h-full rounded-full",
                  enrolledPct === 100 ? "bg-success" : "bg-amber",
                )}
                style={{ width: `${enrolledPct}%` }}
              />
            </div>
          </div>
        </SettingRow>
        <SettingRow
          title="Sign in with Google Workspace"
          description="Admins and office staff sign in with their company Google account. Password and 2FA rules then come from Google."
        >
          <Switch
            checked={p.sso.google}
            onCheckedChange={(v) =>
              apply(
                "sso",
                { google: v, ...(v ? {} : { enforce: false }) },
                v ? "Google Workspace sign-in turned on" : "Google Workspace sign-in turned off",
              )
            }
            aria-label="Sign in with Google Workspace"
          />
        </SettingRow>
        {p.sso.google ? (
          <>
            <SettingRow
              title="Workspace domain"
              description="Only accounts on this domain can use single sign-on."
            >
              <form
                className="flex gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  void apply(
                    "sso",
                    { domain: domain.trim().toLowerCase() },
                    "Workspace domain saved",
                  );
                }}
              >
                <Input
                  value={domain}
                  onChange={(e) => setDomain(e.target.value)}
                  className="h-9 w-48"
                  aria-label="Workspace domain"
                />
                <Button
                  type="submit"
                  variant="outline"
                  size="sm"
                  className="h-9"
                  disabled={domain.trim() === p.sso.domain}
                >
                  Save
                </Button>
              </form>
            </SettingRow>
            <SettingRow
              title="Enforce single sign-on for admins"
              description="Password sign-in is disabled for admin accounts. Keep one break-glass Super Admin with a password."
            >
              <Switch
                checked={p.sso.enforce}
                onCheckedChange={(v) => apply("sso", { enforce: v })}
                aria-label="Enforce single sign-on"
              />
            </SettingRow>
            <SettingRow
              title="Create accounts on first sign-in"
              description="Off: only invited users can sign in, even with a valid Google account."
            >
              <Switch
                checked={p.sso.autoProvision}
                onCheckedChange={(v) => apply("sso", { autoProvision: v })}
                aria-label="Create accounts on first sign-in"
              />
            </SettingRow>
          </>
        ) : null}
      </Panel>

      <Panel
        title="Password policy"
        description="Applies to accounts that sign in with a password."
        bodyClassName="px-5 py-1"
      >
        <div id="sec-password" className="scroll-mt-24" />
        <SettingRow title="Minimum length">
          <NumSelect
            label="Minimum length"
            value={p.password.minLength}
            options={[8, 10, 12, 14, 16]}
            onChange={(n) => apply("password", { minLength: n })}
            suffix={(n) => `${n} characters`}
          />
        </SettingRow>
        <SettingRow
          title="Character requirements"
          description="Passwords are also checked against known breached-password lists."
        >
          <div className="flex flex-wrap gap-4">
            {(
              [
                ["requireUppercase", "Uppercase"],
                ["requireNumber", "Number"],
                ["requireSymbol", "Symbol"],
              ] as const
            ).map(([k, label]) => (
              <label key={k} className="flex cursor-pointer items-center gap-2 text-sm">
                <Checkbox
                  checked={p.password[k]}
                  onCheckedChange={(v) => apply("password", { [k]: v === true })}
                />
                {label}
              </label>
            ))}
          </div>
        </SettingRow>
        <SettingRow
          title="Password expiry"
          description="NIST guidance favours no forced expiry when 2FA is required."
        >
          <NumSelect
            label="Password expiry"
            value={p.password.expiryDays}
            options={[0, 60, 90, 180]}
            onChange={(n) => apply("password", { expiryDays: n })}
            suffix={(n) => (n ? `Every ${n} days` : "Never")}
          />
        </SettingRow>
        <SettingRow title="Password history" description="Prevents reusing recent passwords.">
          <NumSelect
            label="Password history"
            value={p.password.historyCount}
            options={[0, 3, 5, 10]}
            onChange={(n) => apply("password", { historyCount: n })}
            suffix={(n) => (n ? `Last ${n} passwords` : "Not checked")}
          />
        </SettingRow>
        <SettingRow
          title="Lock account after failed attempts"
          description="Super Admins are alerted when an account is locked."
        >
          <div className="flex flex-col gap-2 sm:flex-row">
            <NumSelect
              label="Failed attempts"
              value={p.password.lockoutAttempts}
              options={[3, 5, 10]}
              onChange={(n) => apply("password", { lockoutAttempts: n })}
              suffix={(n) => `${n} attempts`}
            />
            <NumSelect
              label="Lockout length"
              value={p.password.lockoutMinutes}
              options={[15, 30, 60]}
              onChange={(n) => apply("password", { lockoutMinutes: n })}
              suffix={(n) => `For ${n} minutes`}
            />
          </div>
        </SettingRow>
      </Panel>

      <Panel
        title="Sessions"
        description="How long admins stay signed in."
        bodyClassName="px-5 py-1"
      >
        <div id="sec-sessions" className="scroll-mt-24" />
        <SettingRow title="Sign out after inactivity">
          <NumSelect
            label="Idle timeout"
            value={p.session.idleTimeoutMinutes}
            options={[15, 30, 60, 120]}
            onChange={(n) => apply("session", { idleTimeoutMinutes: n })}
            suffix={(n) => `${n} minutes`}
          />
        </SettingRow>
        <SettingRow
          title="Maximum session length"
          description="Sign in again after this long, even when active."
        >
          <NumSelect
            label="Maximum session"
            value={p.session.maxSessionHours}
            options={[8, 12, 24]}
            onChange={(n) => apply("session", { maxSessionHours: n })}
            suffix={(n) => `${n} hours`}
          />
        </SettingRow>
        <SettingRow
          title="One session per admin"
          description="A new sign-in ends the admin's other sessions."
        >
          <Switch
            checked={p.session.singleSession}
            onCheckedChange={(v) => apply("session", { singleSession: v })}
            aria-label="One session per admin"
          />
        </SettingRow>
        <SettingRow
          title="Alert on sign-in from a new device"
          description="The account owner receives an email and an in-app alert."
        >
          <Switch
            checked={p.session.newDeviceAlert}
            onCheckedChange={(v) => apply("session", { newDeviceAlert: v })}
            aria-label="New device alert"
          />
        </SettingRow>
      </Panel>

      <IpAllowlist policy={p} />
    </div>
  );
}

function IpAllowlist({ policy: p }: { policy: SecurityPolicy }) {
  const [cidr, setCidr] = useState("");
  const [label, setLabel] = useState("");
  const [removing, setRemoving] = useState<string | null>(null);
  const add = useMutation(addIpRule);
  const remove = useMutation(removeIpRule);
  const toggle = useMutation(setIpAllowlist);
  const myIp = currentIp();
  const rule = p.ipAllowlist.rules.find((r) => r.id === removing);
  return (
    <Panel
      title="Network access"
      description="Restrict the admin console to company networks. The employee app is not affected."
      actions={
        <div className="flex items-center gap-2">
          <span className="text-xs text-muted-foreground">
            {p.ipAllowlist.enabled ? "On" : "Off"}
          </span>
          <Switch
            checked={p.ipAllowlist.enabled}
            disabled={toggle.pending}
            onCheckedChange={(v) =>
              void attempt(
                () => toggle.run(v),
                v ? "IP allowlist turned on" : "IP allowlist turned off",
              )
            }
            aria-label="IP allowlist"
          />
        </div>
      }
      bodyClassName="p-0"
    >
      <div id="sec-network" className="scroll-mt-24" />
      <div className="flex flex-wrap items-center gap-2 border-b bg-muted/30 px-5 py-2.5 text-xs text-muted-foreground">
        <ServerCog className="h-3.5 w-3.5" /> Your current IP is{" "}
        <span className="font-mono font-medium text-foreground">{myIp}</span>
      </div>
      <ul className="divide-y">
        {p.ipAllowlist.rules.map((r) => (
          <li key={r.id} className="flex flex-wrap items-center gap-3 px-5 py-2.5">
            <span className="w-40 font-mono text-sm">{r.cidr}</span>
            <span className="min-w-0 flex-1 text-sm">{r.label}</span>
            <span className="text-xs text-muted-foreground">
              Added by {employeeById(r.addedById)?.fullName ?? "-"}, {fmtDate(r.addedAt)}
            </span>
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8"
              aria-label={`Remove ${r.cidr}`}
              onClick={() => setRemoving(r.id)}
            >
              <Trash2 />
            </Button>
          </li>
        ))}
      </ul>
      <form
        className="flex flex-wrap items-end gap-2 border-t px-5 py-3"
        onSubmit={async (e) => {
          e.preventDefault();
          const ok = await attempt(() => add.run(cidr, label), "IP range added");
          if (ok) {
            setCidr("");
            setLabel("");
          }
        }}
      >
        <div className="grid gap-1">
          <Label htmlFor="ip-cidr" className="text-xs">
            IP address or range
          </Label>
          <Input
            id="ip-cidr"
            value={cidr}
            onChange={(e) => setCidr(e.target.value)}
            placeholder="103.28.55.0/24"
            className="h-9 w-48 font-mono"
          />
        </div>
        <div className="grid min-w-[12rem] flex-1 gap-1">
          <Label htmlFor="ip-label" className="text-xs">
            Label
          </Label>
          <Input
            id="ip-label"
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            placeholder="New store network"
            className="h-9"
          />
        </div>
        <Button
          type="submit"
          variant="outline"
          className="h-9"
          disabled={add.pending || !cidr.trim()}
        >
          {add.pending ? <Loader2 className="animate-spin" /> : <Plus />} Add range
        </Button>
      </form>
      <ConfirmDialog
        open={!!removing}
        onOpenChange={(o) => !o && setRemoving(null)}
        title="Remove this IP range?"
        description={
          rule ? (
            <>
              Admins on <span className="font-mono">{rule.cidr}</span> ({rule.label}) will no longer
              reach the admin console.
            </>
          ) : null
        }
        confirmLabel="Remove range"
        onConfirm={() => attempt(() => remove.run(removing!), "IP range removed")}
      />
    </Panel>
  );
}

// ── Data protection ───────────────────────────────────────────────────────

function Protection({
  policy: p,
  platform,
  apply,
}: {
  policy: SecurityPolicy;
  platform: Platform;
  apply: Apply;
}) {
  return (
    <div className="grid gap-4">
      <Panel
        title="Field-level masking"
        description="Sensitive values are hidden on screens, exports and reports unless the role is allowed to see them in full."
        bodyClassName="px-5 py-1"
      >
        <div id="sec-masking" className="scroll-mt-24" />
        {SENSITIVE_FIELDS.map((f) => (
          <SettingRow
            key={f.key}
            title={f.label}
            description={
              <>
                Shown as <span className="font-mono text-foreground">{f.example}</span>. Roles that
                see it in full are set in Users and roles.
              </>
            }
          >
            <div className="flex items-center gap-2">
              <span className="text-xs text-muted-foreground">
                {p.masking[f.key] ? "Masked" : "Visible"}
              </span>
              <Switch
                checked={p.masking[f.key]}
                onCheckedChange={(v) =>
                  apply(
                    "masking",
                    { [f.key]: v },
                    v ? `${f.label} masked` : `${f.label} visible to every admin`,
                  )
                }
                aria-label={`Mask ${f.label}`}
              />
            </div>
          </SettingRow>
        ))}
      </Panel>

      <Panel title="Exports and downloads" bodyClassName="px-5 py-1">
        <SettingRow
          title="Mask sensitive fields in exports"
          description="CSV and Excel exports follow the same masking as the screen."
        >
          <Switch
            checked={p.exports.maskSensitive}
            onCheckedChange={(v) => apply("exports", { maskSensitive: v })}
            aria-label="Mask exports"
          />
        </SettingRow>
        <SettingRow
          title="Watermark PDFs"
          description="Payslips and reports carry the name of the person who downloaded them and the time."
        >
          <Switch
            checked={p.exports.watermark}
            onCheckedChange={(v) => apply("exports", { watermark: v })}
            aria-label="Watermark PDFs"
          />
        </SettingRow>
        <SettingRow
          title="Ask for a reason before exporting salary data"
          description="The reason is stored in the audit log."
        >
          <Switch
            checked={p.exports.requireReason}
            onCheckedChange={(v) => apply("exports", { requireReason: v })}
            aria-label="Require export reason"
          />
        </SettingRow>
      </Panel>

      <Panel
        title="Hosting and encryption"
        description="Managed by the SBP People platform team; shown here for audits."
      >
        <div className="grid gap-x-8 gap-y-4 sm:grid-cols-2">
          {[
            ["Data residency", platform.residency],
            ["Primary region", platform.primaryRegion],
            ["Backup region", platform.backupRegion],
            ["Encryption at rest", platform.encryptionAtRest],
            ["Encryption in transit", platform.encryptionInTransit],
            ["Key rotation", `Every 90 days, last ${fmtDate(platform.keyRotatedAt)}`],
            ["Backups", platform.backups],
            [
              "Penetration test",
              `${fmtDate(platform.pentest.date)}, ${platform.pentest.vendor}. Next due ${fmtDate(platform.pentest.nextDue)}`,
            ],
          ].map(([k, v]) => (
            <div key={k}>
              <div className="text-xs text-muted-foreground">{k}</div>
              <div className="mt-0.5 text-sm font-medium">{v}</div>
            </div>
          ))}
        </div>
      </Panel>

      <Panel title="Compliance" bodyClassName="p-0">
        <ul className="divide-y">
          {platform.compliance.map((c) => (
            <li key={c.label} className="flex flex-wrap items-center gap-3 px-5 py-3">
              <CheckCircle2 className="h-4 w-4 text-success" />
              <div className="min-w-0 flex-1">
                <div className="text-sm font-medium">{c.label}</div>
                <div className="text-xs text-muted-foreground">{c.note}</div>
              </div>
              <StatusBadge tone="success">{c.status}</StatusBadge>
            </li>
          ))}
          <li className="flex flex-wrap items-center gap-3 px-5 py-3">
            <ShieldCheck className="h-4 w-4 text-plum" />
            <div className="min-w-0 flex-1">
              <div className="text-sm font-medium">Data protection officer</div>
              <div className="text-xs text-muted-foreground">
                Receives data subject requests and breach reports
              </div>
            </div>
            <span className="text-sm font-medium">{employeeById(platform.dpo)?.fullName}</span>
          </li>
        </ul>
      </Panel>

      <Panel title="Data retention" bodyClassName="px-5 py-1">
        <SettingRow
          title="Keep the audit log for"
          description="Entries can't be edited or deleted before then by any role."
        >
          <NumSelect
            label="Audit log retention"
            value={p.retention.auditLogMonths}
            options={[12, 24, 60]}
            onChange={(n) => apply("retention", { auditLogMonths: n })}
            suffix={(n) => `${n} months`}
          />
        </SettingRow>
        <SettingRow
          title="Delete former employees' personal data after"
          description="Payroll and tax records are kept for 10 years as required by tax law; other personal data is anonymised."
        >
          <NumSelect
            label="Former employee retention"
            value={p.retention.deletedEmployeeYears}
            options={[2, 5, 10]}
            onChange={(n) => apply("retention", { deletedEmployeeYears: n })}
            suffix={(n) => `${n} years`}
          />
        </SettingRow>
      </Panel>
    </div>
  );
}

// ── Sessions ──────────────────────────────────────────────────────────────

function Sessions({ idle }: { idle: number }) {
  const { data, loading } = useApi(listSessions, []);
  const revoke = useMutation(revokeSession);
  const revokeAll = useMutation(revokeOtherSessions);
  const [target, setTarget] = useState<ActiveSession | null>(null);
  const [all, setAll] = useState(false);
  const columns: Column<ActiveSession>[] = [
    {
      key: "user",
      header: "Admin",
      cell: (s) => <EmployeeCell employeeId={s.employeeId} />,
      sort: (s) => employeeById(s.employeeId)?.fullName ?? "",
      csv: (s) => employeeById(s.employeeId)?.fullName ?? "",
    },
    {
      key: "device",
      header: "Device",
      cell: (s) => (
        <div className="flex items-center gap-2">
          {s.device.includes("app") ? (
            <Smartphone className="h-4 w-4 text-muted-foreground" />
          ) : (
            <Laptop className="h-4 w-4 text-muted-foreground" />
          )}
          <div className="leading-tight">
            <div className="text-sm">{s.device}</div>
            <div className="text-xs text-muted-foreground">{s.method}</div>
          </div>
          {s.current ? <StatusBadge tone="brand">This session</StatusBadge> : null}
        </div>
      ),
      csv: (s) => s.device,
    },
    {
      key: "ip",
      header: "IP and location",
      cell: (s) => (
        <div className="leading-tight">
          <div className="font-mono text-sm">{s.ip}</div>
          <div className="text-xs text-muted-foreground">{s.location}</div>
        </div>
      ),
      csv: (s) => `${s.ip} ${s.location}`,
      hideOnMobile: true,
    },
    {
      key: "started",
      header: "Signed in",
      cell: (s) => fmtDateTime(s.startedAt),
      sort: (s) => s.startedAt,
      hideOnMobile: true,
    },
    {
      key: "active",
      header: "Last active",
      cell: (s) => fmtRelative(s.lastActiveAt),
      sort: (s) => s.lastActiveAt,
    },
    {
      key: "actions",
      header: "",
      align: "right",
      cell: (s) =>
        s.current ? null : (
          <Button variant="outline" size="sm" onClick={() => setTarget(s)}>
            <LogOut /> Revoke
          </Button>
        ),
    },
  ];
  return (
    <Panel
      flush
      title="Active sessions"
      description={`Admins signed in now. Idle sessions end after ${idle} minutes.`}
      actions={
        <Button
          variant="outline"
          size="sm"
          onClick={() => setAll(true)}
          disabled={!data || data.length <= 1}
        >
          <LogOut /> Sign out all other sessions
        </Button>
      }
    >
      <DataTable
        rows={data}
        loading={loading}
        columns={columns}
        rowKey={(s) => s.id}
        emptyTitle="No other active sessions"
        initialSort={{ key: "active", dir: "desc" }}
      />
      <ConfirmDialog
        open={!!target}
        onOpenChange={(o) => !o && setTarget(null)}
        title="Revoke this session?"
        description={
          target ? (
            <>
              {employeeById(target.employeeId)?.fullName} is signed out on {target.device}{" "}
              immediately and must sign in again.
            </>
          ) : null
        }
        confirmLabel="Revoke session"
        onConfirm={() => attempt(() => revoke.run(target!.id), "Session revoked")}
      />
      <ConfirmDialog
        open={all}
        onOpenChange={setAll}
        title="Sign out every other session?"
        description="Every admin, on every device, is signed out except you in this browser. Use this after a suspected credential leak."
        confirmLabel="Sign out all"
        onConfirm={() => attempt(() => revokeAll.run(), "All other sessions signed out")}
      />
    </Panel>
  );
}

// ── Sign-in history ───────────────────────────────────────────────────────

function History() {
  const { data, loading } = useApi(listLoginHistory, []);
  const counts = useMemo(() => {
    const rows = data ?? [];
    return {
      failed: rows.filter((r) => r.result === "Failed").length,
      blocked: rows.filter((r) => r.result === "Blocked" || r.result === "Locked").length,
    };
  }, [data]);
  const columns: Column<LoginEvent>[] = [
    {
      key: "at",
      header: "Time",
      cell: (r) => <span className="whitespace-nowrap">{fmtDateTime(r.at)}</span>,
      sort: (r) => r.at,
    },
    {
      key: "user",
      header: "Account",
      cell: (r) => <EmployeeCell employeeId={r.employeeId} sub={r.email} />,
      sort: (r) => r.email,
      csv: (r) => r.email,
    },
    {
      key: "result",
      header: "Result",
      cell: (r) => (
        <StatusBadge
          tone={r.result === "Success" ? "success" : r.result === "Failed" ? "warning" : "danger"}
        >
          {r.result}
        </StatusBadge>
      ),
      sort: (r) => r.result,
    },
    {
      key: "reason",
      header: "Detail",
      cell: (r) => <span className="text-sm">{r.reason}</span>,
      csv: (r) => r.reason,
      className: "max-w-[16rem]",
    },
    {
      key: "method",
      header: "Method",
      cell: (r) => r.method,
      sort: (r) => r.method,
      hideOnMobile: true,
    },
    {
      key: "ip",
      header: "IP and location",
      cell: (r) => (
        <div className="leading-tight">
          <div className="font-mono text-sm">{r.ip}</div>
          <div className="text-xs text-muted-foreground">{r.location}</div>
        </div>
      ),
      csv: (r) => `${r.ip} ${r.location}`,
      hideOnMobile: true,
    },
  ];
  return (
    <Panel
      flush
      title="Sign-in history"
      description={`Last 14 days. ${counts.failed} failed and ${counts.blocked} blocked or locked attempts.`}
    >
      <DataTable
        rows={data}
        loading={loading}
        columns={columns}
        rowKey={(r) => r.id}
        searchText={(r) => `${r.email} ${r.ip} ${r.location} ${r.reason}`}
        searchPlaceholder="Search account, IP or location"
        filters={[
          {
            key: "result",
            label: "Results",
            options: ["Success", "Failed", "Blocked", "Locked"].map((v) => ({
              value: v,
              label: v,
            })),
            match: (r, v) => r.result === v,
          },
        ]}
        exportName="sign-in-history"
        initialSort={{ key: "at", dir: "desc" }}
      />
    </Panel>
  );
}

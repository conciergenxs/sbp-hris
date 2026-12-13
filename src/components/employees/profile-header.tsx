/**
 * The top of an employee's profile: who they are, the facts HR looks up most,
 * every action in one menu, and what needs HR's attention right now (each with
 * the action that resolves it).
 */
import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import {
  ArrowRightLeft,
  BadgeCheck,
  Building2,
  CalendarClock,
  CalendarDays,
  ChevronDown,
  ClipboardList,
  FileSignature,
  FileWarning,
  Hash,
  Pencil,
  Printer,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  Smartphone,
  UserMinus,
  UserRound,
  type LucideIcon,
} from "lucide-react";
import { toast } from "sonner";
import { PersonAvatar } from "@/components/app/person";
import { StatusBadge } from "@/components/app/status-badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { EmploymentStatus } from "@/components/employees/ui";
import { errorMessage } from "@/components/employees/fields";
import { sendEssInvitations, type EmployeeProfile } from "@/lib/api/employees";
import { useMutation } from "@/lib/use-api";
import { departmentName, entityName, positionName } from "@/mocks/employees/labels";
import { fmtDate, fmtTenure } from "@/lib/format";
import { day, today } from "@/mocks/dates";
import { cn } from "@/lib/utils";
import { titleNode } from "@/lib/title-case";

export type HeaderAction =
  "edit" | "transfer" | "resign" | "reprimand" | "renew" | "permanent" | "rehire";

const daysTo = (d: string) => Math.round((new Date(d).getTime() - today().getTime()) / 86_400_000);
const inDays = (n: number) => (n <= 0 ? "today" : n === 1 ? "tomorrow" : `in ${n} days`);

/**
 * The top of an employee's profile: photo, name, role and status, one line of
 * the facts HR looks up most, and the actions. Everything else lives in tabs.
 */
export function ProfileHeader({
  profile,
  canEdit,
  onAction,
}: {
  profile: EmployeeProfile;
  canEdit: boolean;
  onAction: (a: HeaderAction) => void;
}) {
  const e = profile.employee;
  const leaving = e.active && !!e.resignDate && e.resignDate >= day(0);
  return (
    <header className="mb-7 flex items-start gap-5">
      <PersonAvatar id={e.id} name={e.fullName} hue={e.avatarHue} size={72} className="text-xl" />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
              <h1 className="text-[26px] font-bold leading-tight tracking-[-0.02em]">
                {e.fullName}
              </h1>
              {!e.active ? (
                <StatusBadge tone="neutral">Resigned</StatusBadge>
              ) : (
                <EmploymentStatus status={e.status} />
              )}
              {leaving ? (
                <StatusBadge tone="danger">{`Leaving ${fmtDate(e.resignDate)}`}</StatusBadge>
              ) : null}
              {e.activeReprimand ? (
                <StatusBadge tone="danger">{e.activeReprimand}</StatusBadge>
              ) : null}
            </div>
            <p className="mt-1 text-[15px] text-muted-foreground">
              {positionName(e.positionId)}, {departmentName(e.departmentId)}
            </p>
          </div>
          <div className="flex gap-2">
            {canEdit && e.active ? (
              <Button variant="outline" onClick={() => onAction("edit")}>
                <Pencil /> Edit
              </Button>
            ) : null}
            <ActionsMenu profile={profile} canEdit={canEdit} onAction={onAction} className="" />
          </div>
        </div>
        <dl className="mt-3.5 flex flex-wrap gap-x-6 gap-y-2 text-[14px]">
          <Meta icon={Hash} label="Employee ID">
            <span className="tabular">{e.employeeId}</span>
          </Meta>
          <Meta icon={Building2} label="Company">
            {entityName(e.entityId)}
          </Meta>
          <Meta icon={UserRound} label="Manager">
            {profile.manager ? (
              <Link
                to="/employees/$employeeId"
                params={{ employeeId: profile.manager.id }}
                className="hover:text-primary"
              >
                {profile.manager.fullName}
              </Link>
            ) : (
              <span className="text-muted-foreground">No manager</span>
            )}
          </Meta>
          <Meta icon={CalendarDays} label="Joined">
            {fmtDate(e.joinDate)}
            <span className="text-muted-foreground">
              {" "}
              ({fmtTenure(e.joinDate, e.active ? null : e.resignDate)})
            </span>
          </Meta>
        </dl>
      </div>
    </header>
  );
}

function Meta({
  icon: Icon,
  label,
  children,
}: {
  icon: LucideIcon;
  label: string;
  children: ReactNode;
}) {
  return (
    <div className="flex items-center gap-2" title={label}>
      <dt className="sr-only">{titleNode(label)}</dt>
      <Icon className="h-4 w-4 shrink-0 text-muted-foreground/70" />
      <dd className="whitespace-nowrap">{children}</dd>
    </div>
  );
}

export function ActionsMenu({
  profile,
  canEdit,
  onAction,
  className = "flex-1",
}: {
  profile: EmployeeProfile;
  canEdit: boolean;
  onAction: (a: HeaderAction) => void;
  className?: string;
}) {
  const e = profile.employee;
  const fixedTerm = e.status !== "Permanent";
  const busy = !!profile.pendingTransfer || !!e.resignDate;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button className={className}>
          Actions <ChevronDown className="-mr-1 opacity-80" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60">
        {canEdit && e.active ? (
          <>
            <DropdownMenuLabel className="text-[12px] font-medium text-muted-foreground">
              Employment
            </DropdownMenuLabel>
            <DropdownMenuItem onClick={() => onAction("transfer")} disabled={busy}>
              <ArrowRightLeft /> Transfer
            </DropdownMenuItem>
            {fixedTerm ? (
              <>
                {e.status !== "Probation" ? (
                  <DropdownMenuItem onClick={() => onAction("renew")} disabled={!!e.resignDate}>
                    <RefreshCw /> Renew contract
                  </DropdownMenuItem>
                ) : null}
                <DropdownMenuItem onClick={() => onAction("permanent")} disabled={!!e.resignDate}>
                  <BadgeCheck /> Make permanent
                </DropdownMenuItem>
              </>
            ) : null}
            <DropdownMenuItem onClick={() => onAction("reprimand")}>
              <ShieldAlert /> Issue reprimand
            </DropdownMenuItem>
            <DropdownMenuSeparator />
          </>
        ) : null}
        <DropdownMenuItem asChild>
          <Link
            to="/employees/$employeeId"
            params={{ employeeId: e.id }}
            search={{ tab: "documents" }}
          >
            <FileSignature /> Generate letter
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <a href={`/docs/employee-profile/${e.id}`}>
            <Printer /> Print profile
          </a>
        </DropdownMenuItem>
        {canEdit && e.active && !e.resignDate ? (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem className="text-danger" onClick={() => onAction("resign")}>
              <UserMinus /> Resign
            </DropdownMenuItem>
          </>
        ) : null}
        {canEdit && e.resignDate ? (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem asChild>
              <Link to="/employees/offboarding" search={{ employee: e.id }}>
                <FileWarning /> Resignation details
              </Link>
            </DropdownMenuItem>
            {!e.active ? (
              <DropdownMenuItem onClick={() => onAction("rehire")}>
                <RotateCcw /> Rehire
              </DropdownMenuItem>
            ) : null}
          </>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

interface Item {
  key: string;
  tone: "danger" | "warning" | "info";
  icon: LucideIcon;
  title: string;
  detail?: string;
  action?: ReactNode;
}

export function ProfileAttention({
  profile,
  canEdit,
  onAction,
  compact,
  className,
}: {
  profile: EmployeeProfile;
  canEdit: boolean;
  onAction: (a: HeaderAction) => void;
  /** One card with a row per item, instead of a grid of cards. */
  compact?: boolean;
  className?: string;
}) {
  const e = profile.employee;
  const invite = useMutation(sendEssInvitations);
  const items: Item[] = [];
  const end = e.status === "Probation" ? e.probationEnd : e.contractEnd;
  const link = (to: string, label: string, search?: Record<string, string>) => (
    <Link to={to} search={search} className="text-[13px] font-medium text-primary hover:underline">
      {titleNode(label)}
    </Link>
  );
  const button = (label: string, a: HeaderAction) =>
    canEdit ? (
      <button
        type="button"
        onClick={() => onAction(a)}
        className="text-[13px] font-medium text-primary hover:underline"
      >
        {titleNode(label)}
      </button>
    ) : null;

  if (e.active && e.resignDate) {
    items.push({
      key: "leaving",
      tone: "danger",
      icon: UserMinus,
      title: `Last working day ${fmtDate(e.resignDate)}`,
      detail: profile.resignation?.offboarding
        ? `Offboarding ${profile.resignation.offboarding.status.toLowerCase()}`
        : "No offboarding checklist yet",
      action: link("/employees/offboarding", "Open offboarding", { employee: e.id }),
    });
  } else if (profile.resignation?.status === "pending") {
    items.push({
      key: "resign-request",
      tone: "warning",
      icon: FileWarning,
      title: "Resignation waiting approval",
      detail: `Last day requested ${fmtDate(profile.resignation.lastDay)}`,
      action: link("/employees/offboarding", "Review", { employee: e.id }),
    });
  }
  if (e.active && !e.resignDate && e.status !== "Permanent" && end) {
    const n = daysTo(end);
    if (n >= 0 && n <= 60)
      items.push({
        key: "end",
        tone: n <= 14 ? "danger" : "warning",
        icon: CalendarClock,
        title: `${e.status === "Probation" ? "Probation" : e.status === "Apprentice" ? "Apprenticeship" : "Contract"} ends ${inDays(n)}`,
        detail: fmtDate(end),
        action: (
          <span className="flex gap-3">
            {e.status === "Contract" ? button("Renew", "renew") : null}
            {e.status !== "Apprentice" ? button("Make permanent", "permanent") : null}
          </span>
        ),
      });
  }
  if (e.pkwtOver5)
    items.push({
      key: "pkwt",
      tone: "warning",
      icon: BadgeCheck,
      title: "Past the 5-year PKWT limit",
      detail: "PP 35/2021 requires a permanent contract",
      action: button("Make permanent", "permanent"),
    });
  if (profile.pendingTransfer) {
    const t = profile.pendingTransfer;
    items.push({
      key: "transfer",
      tone: "info",
      icon: ArrowRightLeft,
      title: `${t.type} ${t.status === "pending" ? "waiting approval" : "approved"}`,
      detail: `Effective ${fmtDate(t.effectiveDate)}`,
      action: link("/employees/transfers", "View transfer", { open: t.id }),
    });
  }
  if (profile.pendingDataChanges.length)
    items.push({
      key: "changes",
      tone: "info",
      icon: Pencil,
      title: `${profile.pendingDataChanges.length} data change ${profile.pendingDataChanges.length === 1 ? "request" : "requests"} from ESS`,
      action: link(`/employees/${e.id}`, "Review", { tab: "personal" }),
    });
  if (e.activeReprimand)
    items.push({
      key: "sp",
      tone: "danger",
      icon: ShieldAlert,
      title: `${e.activeReprimand} active`,
      action: link("/employees/reprimands", "View reprimand"),
    });
  if (profile.onboarding && profile.onboarding.status !== "Completed") {
    const done = profile.onboarding.tasks.filter((t) => t.status === "Done").length;
    items.push({
      key: "onboarding",
      tone: "info",
      icon: ClipboardList,
      title: `Onboarding ${profile.onboarding.status.toLowerCase()}`,
      detail: `${done} of ${profile.onboarding.tasks.length} tasks done`,
      action: link("/employees/onboarding", "Open checklist", { open: profile.onboarding.id }),
    });
  }
  if (e.active && e.ess !== "Active")
    items.push({
      key: "ess",
      tone: "info",
      icon: Smartphone,
      title: e.ess === "Invited" ? "ESS invitation not accepted yet" : "No ESS access yet",
      detail: "Needed for clock-in, leave and payslips on mobile",
      action: canEdit ? (
        <button
          type="button"
          disabled={invite.pending}
          onClick={async () => {
            try {
              await invite.run([e.id]);
              toast.success(`ESS invitation sent to ${e.email}`);
            } catch (err) {
              toast.error(errorMessage(err));
            }
          }}
          className="text-[13px] font-medium text-primary hover:underline disabled:opacity-50"
        >
          {e.ess === "Invited" ? "Resend invitation" : "Send invitation"}
        </button>
      ) : null,
    });

  if (!items.length) return null;
  if (compact) {
    return (
      <section
        aria-label="Needs attention"
        className={cn(
          "rounded-xl border bg-card shadow-[0_1px_2px_rgba(58,18,54,0.04)]",
          className ?? "mb-6",
        )}
      >
        <ul className="mx-5 divide-y">
          {items.map((it) => (
            <li key={it.key} className="flex items-center gap-3 py-3">
              <span
                className={cn(
                  "flex h-7 w-7 shrink-0 items-center justify-center rounded-lg",
                  it.tone === "danger" && "bg-danger/10 text-danger",
                  it.tone === "warning" && "bg-amber/15 text-amber-700",
                  it.tone === "info" && "bg-plum/10 text-plum",
                )}
              >
                <it.icon className="h-3.5 w-3.5" />
              </span>
              <p className="min-w-0 flex-1 truncate text-sm">
                <span className="font-medium">{it.title}</span>
                {it.detail ? <span className="text-muted-foreground">, {it.detail}</span> : null}
              </p>
              {it.action ? <div className="shrink-0">{it.action}</div> : null}
            </li>
          ))}
        </ul>
      </section>
    );
  }
  return (
    <section className={className ?? "mb-6"} aria-label="Needs attention">
      <h2 className="mb-2.5 flex items-center gap-2 text-sm font-semibold">
        Needs Attention
        <span className="rounded-full bg-magenta-soft px-1.5 text-[12px] font-semibold text-primary tabular">
          {items.length}
        </span>
      </h2>
      <ul className="grid gap-3 sm:grid-cols-2 2xl:grid-cols-3">
        {items.map((it) => (
          <li
            key={it.key}
            className={cn(
              "flex gap-3 rounded-xl border bg-card px-4 py-3.5 shadow-[0_1px_2px_rgba(58,18,54,0.04)]",
              it.tone === "danger" && "border-danger/25",
              it.tone === "warning" && "border-amber/40",
            )}
          >
            <span
              className={cn(
                "flex h-8 w-8 shrink-0 items-center justify-center rounded-lg",
                it.tone === "danger" && "bg-danger/10 text-danger",
                it.tone === "warning" && "bg-amber/15 text-amber-700",
                it.tone === "info" && "bg-plum/10 text-plum",
              )}
            >
              <it.icon className="h-4 w-4" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium leading-snug">{it.title}</p>
              {it.detail ? (
                <p className="mt-0.5 text-[13px] text-muted-foreground">{it.detail}</p>
              ) : null}
              {it.action ? <div className="mt-1.5">{it.action}</div> : null}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

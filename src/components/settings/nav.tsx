import { SHOW_SALARY_BAND } from "@/lib/features";
import type { ReactNode } from "react";
import { Link, useRouterState } from "@tanstack/react-router";
import {
  Bell,
  Building2,
  GitBranch,
  Layers,
  MapPin,
  Network,
  Plug,
  ScrollText,
  ShieldCheck,
  Users,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { PageHeader } from "@/components/app/page";
import { titleNode } from "@/lib/title-case";

export const SETTINGS_SECTIONS: { to: string; label: string; icon: LucideIcon; group: string }[] = [
  { to: "/settings", label: "Company profile", icon: Building2, group: "Company" },
  { to: "/settings/organization", label: "Organization", icon: Network, group: "Company" },
  { to: "/settings/locations", label: "Locations", icon: MapPin, group: "Company" },
  { to: "/settings/pay-components", label: "Pay components", icon: Wallet, group: "Payroll" },
  // Salary Structure (salary bands) is hidden for now; see SHOW_SALARY_BAND.
  ...(SHOW_SALARY_BAND
    ? [
        {
          to: "/settings/salary-structure",
          label: "Salary structure",
          icon: Layers,
          group: "Payroll",
        } as const,
      ]
    : []),
  { to: "/settings/approvals", label: "Approval rules", icon: GitBranch, group: "Workflows" },
  { to: "/settings/notifications", label: "Notifications", icon: Bell, group: "Workflows" },
  { to: "/settings/integrations", label: "Integrations", icon: Plug, group: "Workflows" },
  { to: "/settings/users", label: "Users and roles", icon: Users, group: "Access and security" },
  { to: "/settings/security", label: "Security", icon: ShieldCheck, group: "Access and security" },
  { to: "/settings/audit-log", label: "Audit log", icon: ScrollText, group: "Access and security" },
];

function isActive(pathname: string, to: string) {
  const p = pathname.replace(/\/+$/, "") || "/";
  return to === "/settings" ? p === "/settings" : p === to || p.startsWith(`${to}/`);
}

export function SettingsNav() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const groups = [...new Set(SETTINGS_SECTIONS.map((s) => s.group))];
  return (
    <>
      {/* Mobile and tablet: horizontal pills */}
      <nav
        className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1 lg:hidden"
        aria-label="Settings sections"
      >
        {SETTINGS_SECTIONS.map((s) => {
          const active = isActive(pathname, s.to);
          return (
            <Link
              key={s.to}
              to={s.to}
              className={cn(
                "inline-flex shrink-0 items-center rounded-full border px-3 py-1.5 text-sm font-medium transition-colors",
                active
                  ? "border-primary/30 bg-magenta-soft text-primary"
                  : "bg-card text-muted-foreground hover:text-foreground",
              )}
            >
              {titleNode(s.label)}
            </Link>
          );
        })}
      </nav>
      {/* Desktop: left rail */}
      <nav className="hidden lg:block" aria-label="Settings sections">
        <div className="sticky top-20 space-y-6">
          <p className="px-2.5 pt-1.5 text-[16px] font-semibold text-foreground">Settings</p>
          {groups.map((g) => (
            <div key={g}>
              <p className="mb-1 px-2.5 text-xs font-medium text-muted-foreground">{g}</p>
              <ul className="space-y-0.5">
                {SETTINGS_SECTIONS.filter((s) => s.group === g).map((s) => {
                  const active = isActive(pathname, s.to);
                  return (
                    <li key={s.to}>
                      <Link
                        to={s.to}
                        className={cn(
                          "flex h-8 items-center rounded-lg px-2.5 text-sm transition-colors",
                          active
                            ? "bg-card font-medium text-foreground shadow-[0_1px_2px_rgba(58,18,54,0.08)] ring-1 ring-border"
                            : "text-muted-foreground hover:bg-card/70 hover:text-foreground",
                        )}
                      >
                        {titleNode(s.label)}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>
      </nav>
    </>
  );
}

/** Page header for a settings section, with the Settings breadcrumb. */
export function SettingsHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description?: ReactNode;
  actions?: ReactNode;
}) {
  return <PageHeader title={title} description={description} actions={actions} />;
}

/** A labelled setting with its control on the right. */
export function SettingRow({
  title,
  description,
  children,
  className,
  stack,
}: {
  title: ReactNode;
  description?: ReactNode;
  children: ReactNode;
  className?: string;
  /** Put the control under the text instead of on the right. */
  stack?: boolean;
}) {
  return (
    <div
      className={cn(
        "flex gap-x-6 gap-y-3 border-b py-4 last:border-b-0",
        stack ? "flex-col" : "flex-col sm:flex-row sm:items-center sm:justify-between",
        className,
      )}
    >
      <div className="min-w-0 sm:max-w-lg">
        <div className="text-sm font-medium text-foreground">{titleNode(title)}</div>
        {description ? (
          <div className="mt-0.5 text-xs leading-relaxed text-muted-foreground">{description}</div>
        ) : null}
      </div>
      <div className={cn("shrink-0", stack ? "" : "sm:text-right")}>{children}</div>
    </div>
  );
}

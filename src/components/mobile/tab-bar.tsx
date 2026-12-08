import { useState, type ReactNode } from "react";
import { useRouterState } from "@tanstack/react-router";
import { CalendarCheck2, House, Inbox, Plus, type LucideIcon } from "lucide-react";
import { employeeById } from "@/mocks/data/employees";
import { Avatar } from "@/components/mobile/avatar";
import { cn } from "@/lib/app/cn";
import { useT } from "@/lib/app/i18n";
import { useAttendanceDot, useInboxBadge } from "@/lib/app/badges";
import { AppLink } from "@/components/mobile/app-link";
import { RequestSheet } from "@/components/mobile/request-sheet";
import { haptic } from "@/components/mobile/haptics";

export const TAB_ROOTS = ["/app", "/app/kehadiran", "/app/kotak-masuk", "/app/akun"];

/** True on the four tab roots, where the tab bar shows. */
export function isTabRoot(pathname: string) {
  const p = pathname.replace(/\/+$/, "") || "/";
  return TAB_ROOTS.includes(p);
}

/**
 * One tab: the active one sits in a soft pill with a bold label. `avatar`
 * replaces the icon (the Akun tab shows the person's photo).
 */
function Tab({
  to,
  icon: Icon,
  avatar,
  label,
  active,
  badge,
  dot,
  dotLabel,
}: {
  to: string;
  icon?: LucideIcon;
  avatar?: ReactNode;
  label: string;
  active: boolean;
  badge?: number;
  /** A small attention dot (no count), e.g. a flagged clock-in. */
  dot?: boolean;
  /** Spoken with the label when the dot shows. */
  dotLabel?: string;
}) {
  return (
    <AppLink
      to={to}
      onClick={() => haptic()}
      aria-current={active ? "page" : undefined}
      aria-label={dot && dotLabel ? `${label}, ${dotLabel}` : undefined}
      className="app-press relative flex min-w-0 flex-1 flex-col items-center gap-1 pt-2 outline-none"
    >
      <span
        className={cn(
          "relative flex h-8 w-[52px] items-center justify-center rounded-full transition-colors duration-300",
          active && !avatar ? "bg-app-plum-tint" : "bg-transparent",
        )}
      >
        {avatar ??
          (Icon && (
            <Icon
              size={22}
              strokeWidth={active ? 2.2 : 1.8}
              className={cn(
                "transition-colors duration-300",
                active ? "text-app-plum" : "text-app-ink-3",
              )}
            />
          ))}
        {!!badge && (
          <span className="absolute -top-1 right-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-app-magenta px-1 text-[11px] font-bold text-white ring-2 ring-app-surface">
            {badge > 99 ? "99+" : badge}
          </span>
        )}
        {dot && !badge && (
          <span className="absolute top-0 right-2.5 h-2.5 w-2.5 rounded-full bg-app-warning ring-2 ring-app-surface" />
        )}
      </span>
      <span
        className={cn(
          "max-w-full truncate px-0.5 text-[12px] leading-4 tracking-[-0.005em] whitespace-nowrap transition-colors",
          active ? "font-bold text-app-ink" : "font-medium text-app-ink-3",
        )}
      >
        {label}
      </span>
    </AppLink>
  );
}

export function TabBar({ employeeId }: { employeeId: string }) {
  const { t } = useT();
  const pathname = useRouterState({ select: (s) => s.location.pathname }).replace(/\/+$/, "");
  const [open, setOpen] = useState(false);
  const badge = useInboxBadge(employeeId);
  const flagged = useAttendanceDot(employeeId);
  const me = employeeById(employeeId);
  const onAccount = pathname === "/app/akun";
  return (
    <>
      <nav
        aria-label={t("tab.nav")}
        className="absolute inset-x-0 bottom-0 z-40 animate-app-fade border-t border-app-line/70 bg-app-surface/92 pb-[calc(var(--app-sab)+2px)] backdrop-blur-xl backdrop-saturate-150"
      >
        <div className="flex h-[62px] items-start px-1">
          <Tab to="/app" icon={House} label={t("tab.home")} active={pathname === "/app"} />
          <Tab
            to="/app/kehadiran"
            icon={CalendarCheck2}
            label={t("tab.attendance")}
            active={pathname === "/app/kehadiran"}
            dot={flagged}
            dotLabel={t("tab.attendanceFlagged")}
          />
          <div className="flex min-w-0 flex-1 flex-col items-center">
            {/* The request action: a wide pill lifted out of the bar. */}
            <button
              type="button"
              aria-label={t("tab.request")}
              aria-haspopup="dialog"
              onClick={() => {
                haptic();
                setOpen(true);
              }}
              className="app-press -mt-[22px] flex h-[50px] w-[72px] items-center justify-center rounded-full bg-[linear-gradient(160deg,#d6158c_0%,#c4007a_50%,#9c0f70_100%)] text-white shadow-[0_10px_22px_-10px_rgb(196_0_122/0.8),inset_0_1px_0_rgb(255_255_255/0.25)] ring-[6px] ring-app-surface outline-none focus-visible:ring-app-magenta/30"
            >
              <Plus
                size={26}
                strokeWidth={2.5}
                className={cn(
                  "transition-transform duration-300 ease-app-spring",
                  open && "rotate-45",
                )}
              />
            </button>
            <span className="mt-1 max-w-full truncate px-0.5 text-[12px] leading-4 font-medium whitespace-nowrap text-app-ink-3">
              {t("tab.request")}
            </span>
          </div>
          <Tab
            to="/app/kotak-masuk"
            icon={Inbox}
            label={t("tab.inbox")}
            active={pathname === "/app/kotak-masuk"}
            badge={badge}
          />
          <Tab
            to="/app/akun"
            label={t("tab.account")}
            active={onAccount}
            avatar={
              me ? (
                <Avatar
                  employee={me}
                  size={28}
                  className={cn(
                    "transition-shadow duration-300",
                    onAccount
                      ? "ring-2 ring-app-plum ring-offset-2 ring-offset-app-surface"
                      : "ring-1 ring-app-line",
                  )}
                />
              ) : undefined
            }
          />
        </div>
      </nav>
      <RequestSheet open={open} onOpenChange={setOpen} />
    </>
  );
}

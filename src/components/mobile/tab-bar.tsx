import { useState, type ReactNode } from "react";
import { useRouterState } from "@tanstack/react-router";
import { Plus } from "lucide-react";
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

// ── Tab icons: outlined when idle, filled when active (as in GoPay) ────────

type TabIcon = (p: { active: boolean }) => ReactNode;

const svg = {
  width: 24,
  height: 24,
  viewBox: "0 0 24 24",
  "aria-hidden": true,
} as const;
const line = {
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.8,
  strokeLinecap: "round",
  strokeLinejoin: "round",
} as const;

/** A soft-cornered house with an arched door. */
const HomeIcon: TabIcon = ({ active }) =>
  active ? (
    <svg {...svg}>
      <path
        fill="currentColor"
        fillRule="evenodd"
        d="M11.06 3.53a1.5 1.5 0 0 1 1.88 0l7.5 6.06c.35.29.56.72.56 1.17V19a2.5 2.5 0 0 1-2.5 2.5H5.5A2.5 2.5 0 0 1 3 19v-8.24c0-.45.2-.88.56-1.17l7.5-6.06ZM12 14.2a2.3 2.3 0 0 0-2.3 2.3v5h4.6v-5a2.3 2.3 0 0 0-2.3-2.3Z"
      />
    </svg>
  ) : (
    <svg {...svg}>
      <path
        {...line}
        d="M3.9 10.6c0-.3.13-.58.37-.77l7.1-5.74a1 1 0 0 1 1.26 0l7.1 5.74c.24.19.37.47.37.77V19a1.6 1.6 0 0 1-1.6 1.6H5.5A1.6 1.6 0 0 1 3.9 19v-8.4Z"
      />
      <path {...line} d="M9.8 20.6v-4.1a2.2 2.2 0 0 1 4.4 0v4.1" />
    </svg>
  );

/** A calendar page with a tick. */
const AttendanceIcon: TabIcon = ({ active }) =>
  active ? (
    <svg {...svg}>
      <path {...line} d="M8 3v3.5M16 3v3.5" />
      <path
        fill="currentColor"
        d="M3.5 8.5a3 3 0 0 1 3-3h11a3 3 0 0 1 3 3v9.5a3 3 0 0 1-3 3h-11a3 3 0 0 1-3-3V8.5Z"
      />
      <path {...line} stroke="white" strokeWidth={2} d="m8.8 14.3 2.2 2.2 4.2-4.3" />
    </svg>
  ) : (
    <svg {...svg}>
      <path {...line} d="M8 3v3.5M16 3v3.5" />
      <rect {...line} x="3.9" y="5.5" width="16.2" height="15.1" rx="2.8" />
      <path {...line} d="m8.8 14.3 2.2 2.2 4.2-4.3" />
    </svg>
  );

/** An inbox tray. */
const InboxIcon: TabIcon = ({ active }) =>
  active ? (
    <svg {...svg}>
      <path
        fill="currentColor"
        d="M6.6 4h10.8a2 2 0 0 1 1.83 1.2l2.6 5.9c.11.25.17.53.17.81V18a2.5 2.5 0 0 1-2.5 2.5h-15A2.5 2.5 0 0 1 2 18v-6.09c0-.28.06-.56.17-.81l2.6-5.9A2 2 0 0 1 6.6 4Z"
      />
      <path {...line} stroke="white" strokeWidth={2} d="M2.6 12.2h5l1.6 2.5h5.6l1.6-2.5h5" />
    </svg>
  ) : (
    <svg {...svg}>
      <path
        {...line}
        d="M6.6 4.4h10.8a1.6 1.6 0 0 1 1.46.95l2.55 5.8c.09.2.14.42.14.65V18a2.1 2.1 0 0 1-2.1 2.1h-15A2.1 2.1 0 0 1 2.4 18v-6.2c0-.23.05-.45.14-.65l2.55-5.8A1.6 1.6 0 0 1 6.6 4.4Z"
      />
      <path {...line} d="M2.6 12.2h5l1.6 2.5h5.6l1.6-2.5h5" />
    </svg>
  );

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
  icon?: TabIcon;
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
          active && !avatar ? "bg-app-magenta-tint" : "bg-transparent",
        )}
      >
        {avatar ?? (
          <span className={cn("flex", active ? "text-app-magenta" : "text-app-ink-3")}>
            {Icon && <Icon active={active} />}
          </span>
        )}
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
          <Tab to="/app" icon={HomeIcon} label={t("tab.home")} active={pathname === "/app"} />
          <Tab
            to="/app/kehadiran"
            icon={AttendanceIcon}
            label={t("tab.attendance")}
            active={pathname === "/app/kehadiran"}
            dot={flagged}
            dotLabel={t("tab.attendanceFlagged")}
          />
          <div className="flex min-w-0 flex-1 flex-col items-center gap-1 pt-2">
            {/*
              The request action: a flat pill lifted out of the bar. Behind it
              a bump in the bar's colour carries the bar's top hairline round
              the pill, so it never looks like a hole on a white page.
            */}
            <span className="relative h-8 w-[52px]">
              <span
                aria-hidden
                className="absolute top-[-34px] left-1/2 h-[62px] w-[84px] -translate-x-1/2 rounded-full bg-app-surface"
              />
              <span
                aria-hidden
                className="absolute top-[-34px] left-1/2 h-[62px] w-[84px] -translate-x-1/2 rounded-full border border-app-line [clip-path:inset(0_0_calc(100%-25px)_0)]"
              />
              <button
                type="button"
                aria-label={t("tab.request")}
                aria-haspopup="dialog"
                onClick={() => {
                  haptic();
                  setOpen(true);
                }}
                className="app-press absolute top-[-28px] left-1/2 flex h-[50px] w-[72px] -translate-x-1/2 items-center justify-center rounded-full bg-app-magenta text-white outline-none focus-visible:ring-4 focus-visible:ring-app-magenta/30 active:bg-app-magenta-press"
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
            </span>
            <span className="max-w-full truncate px-0.5 text-[12px] leading-4 font-medium whitespace-nowrap text-app-ink-3">
              {t("tab.request")}
            </span>
          </div>
          <Tab
            to="/app/kotak-masuk"
            icon={InboxIcon}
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
                      ? "ring-2 ring-app-magenta ring-offset-2 ring-offset-app-surface"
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

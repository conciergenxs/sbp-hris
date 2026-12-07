import { useState } from "react";
import { useRouterState } from "@tanstack/react-router";
import { CircleUserRound, Clock3, House, Inbox, Plus, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/app/cn";
import { useT } from "@/lib/app/i18n";
import { useInboxBadge } from "@/lib/app/badges";
import { AppLink } from "@/components/mobile/app-link";
import { RequestSheet } from "@/components/mobile/request-sheet";
import { haptic } from "@/components/mobile/haptics";

export const TAB_ROOTS = ["/app", "/app/kehadiran", "/app/kotak-masuk", "/app/akun"];

/** True on the four tab roots, where the tab bar shows. */
export function isTabRoot(pathname: string) {
  const p = pathname.replace(/\/+$/, "") || "/";
  return TAB_ROOTS.includes(p);
}

function Tab({
  to,
  icon: Icon,
  label,
  active,
  badge,
}: {
  to: string;
  icon: LucideIcon;
  label: string;
  active: boolean;
  badge?: number;
}) {
  return (
    <AppLink
      to={to}
      onClick={() => haptic()}
      aria-current={active ? "page" : undefined}
      className="app-press relative flex flex-1 flex-col items-center gap-1 pt-2.5 outline-none"
    >
      <span className="relative">
        <Icon
          size={25}
          strokeWidth={active ? 2.3 : 1.9}
          className={cn(
            "transition-all duration-300 ease-app-spring",
            active ? "scale-105 text-app-plum" : "text-app-ink-3",
          )}
        />
        {!!badge && (
          <span className="absolute -top-1.5 -right-2.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-app-magenta px-1 text-[11px] font-bold text-white ring-2 ring-app-surface">
            {badge > 99 ? "99+" : badge}
          </span>
        )}
      </span>
      <span
        className={cn(
          "text-[12px] leading-4 tracking-[-0.005em] transition-colors",
          active ? "font-bold text-app-plum" : "font-semibold text-app-ink-3",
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
  return (
    <>
      <nav
        aria-label="Navigasi utama"
        className="absolute inset-x-0 bottom-0 z-40 animate-app-fade border-t border-app-line/70 bg-app-surface/88 pb-[calc(var(--app-sab)+2px)] backdrop-blur-xl backdrop-saturate-150"
      >
        <div className="flex h-[62px] items-start px-1.5">
          <Tab to="/app" icon={House} label={t("tab.home")} active={pathname === "/app"} />
          <Tab
            to="/app/kehadiran"
            icon={Clock3}
            label={t("tab.attendance")}
            active={pathname === "/app/kehadiran"}
          />
          <div className="flex flex-1 flex-col items-center">
            <button
              type="button"
              aria-label={t("tab.request")}
              aria-haspopup="dialog"
              onClick={() => {
                haptic();
                setOpen(true);
              }}
              className="app-press -mt-[25px] flex h-[60px] w-[60px] items-center justify-center rounded-full bg-[linear-gradient(150deg,#d6158c_0%,#c4007a_45%,#8f0f6a_100%)] text-white shadow-app-fab ring-[5px] ring-app-canvas outline-none focus-visible:ring-app-magenta/30"
            >
              <Plus
                size={28}
                strokeWidth={2.6}
                className={cn(
                  "transition-transform duration-300 ease-app-spring",
                  open && "rotate-45",
                )}
              />
            </button>
            <span className="mt-1 text-[12px] leading-4 font-semibold text-app-ink-3">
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
            icon={CircleUserRound}
            label={t("tab.account")}
            active={pathname === "/app/akun"}
          />
        </div>
      </nav>
      <RequestSheet open={open} onOpenChange={setOpen} />
    </>
  );
}

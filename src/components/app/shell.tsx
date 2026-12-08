import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import {
  Bell,
  Building2,
  Check,
  ChevronDown,
  ChevronsUpDown,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Search,
  UserRound,
  Users,
  X,
} from "lucide-react";
import { NAV, groupForPath, type NavGroup } from "@/lib/nav";
import { useAuth, useScope, useSession } from "@/lib/session";
import { useApi } from "@/lib/use-api";
import { listInbox } from "@/lib/api/inbox";
import { cn } from "@/lib/utils";
import { PersonAvatar } from "@/components/app/person";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { CommandPalette } from "@/components/app/command-palette";
import { accounts, roleByKey } from "@/mocks/data/users";
import { employeeById } from "@/mocks/data/employees";
import { positionById } from "@/mocks/data/company";

function usePendingCount() {
  const scope = useScope();
  const { data } = useApi(listInbox, []);
  return useMemo(
    () => (data ?? []).filter((i) => i.status === "pending" && scope.byEmployee([i]).length).length,
    [data, scope],
  );
}

const SIDEBAR_KEY = "sbp.sidebar.collapsed";
const W_OPEN = 248;
const W_COLLAPSED = 68;

function useSidebarCollapsed(): [boolean, (v: boolean) => void] {
  const [collapsed, setCollapsed] = useState(false);
  useEffect(() => {
    try {
      setCollapsed(localStorage.getItem(SIDEBAR_KEY) === "1");
    } catch {
      /* ignore */
    }
  }, []);
  const set = (v: boolean) => {
    setCollapsed(v);
    try {
      localStorage.setItem(SIDEBAR_KEY, v ? "1" : "0");
    } catch {
      /* ignore */
    }
  };
  return [collapsed, set];
}

function isChildActive(pathname: string, to: string) {
  return (
    pathname === to ||
    (to !== "/payroll" &&
      to !== "/recruitment" &&
      to !== "/employees" &&
      pathname.startsWith(to + "/")) ||
    (to === "/employees" && /^\/employees\/(emp-|new)/.test(pathname)) ||
    (to === "/payroll" && /^\/payroll\/run/.test(pathname)) ||
    (to === "/recruitment" && /^\/recruitment\/jobs/.test(pathname))
  );
}

const itemBase =
  "group flex h-9 w-full cursor-pointer items-center gap-3 rounded-lg px-3 text-[0.9375rem] font-medium transition-colors duration-200";

function Badge({ n, dot }: { n: number; dot?: boolean }) {
  if (!n) return null;
  if (dot)
    return (
      <span className="absolute right-2 top-1.5 h-2 w-2 rounded-full bg-primary ring-2 ring-sidebar" />
    );
  return (
    <span className="rounded-full bg-primary px-1.5 py-px text-[12px] font-semibold text-white tabular">
      {n > 99 ? "99+" : n}
    </span>
  );
}

/** Expanded sidebar row: a link, or a group that opens as an accordion. */
function SidebarGroup({
  group,
  pathname,
  open,
  onToggle,
  onNavigate,
  badge,
}: {
  group: NavGroup;
  pathname: string;
  open: boolean;
  onToggle: () => void;
  onNavigate: () => void;
  badge?: number;
}) {
  const active = groupForPath(pathname)?.key === group.key;
  const Icon = group.icon;
  const tone = active ? "text-amber" : "text-sidebar-muted hover:text-white";

  if (group.to) {
    return (
      <Link
        to={group.to}
        onClick={onNavigate}
        className={cn(itemBase, tone, active ? "bg-sidebar-accent" : "hover:bg-sidebar-accent/60")}
      >
        <Icon className="h-[18px] w-[18px] shrink-0" />
        <span className="flex-1 truncate">{group.label}</span>
        <Badge n={badge ?? 0} />
      </Link>
    );
  }

  return (
    <div>
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        className={cn(itemBase, tone, "hover:bg-sidebar-accent/60")}
      >
        <Icon className="h-[18px] w-[18px] shrink-0" />
        <span className="flex-1 truncate text-left">{group.label}</span>
        <ChevronDown
          className={cn(
            "h-4 w-4 shrink-0 opacity-60 transition-transform duration-300 ease-out",
            open && "rotate-180",
          )}
        />
      </button>
      {/* Height animates via grid rows, so the open/close never snaps. */}
      <div
        className={cn(
          "grid transition-[grid-template-rows,opacity] duration-300 ease-out",
          open ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0",
        )}
      >
        <div className="overflow-hidden">
          <div className="mb-1 ml-[1.15rem] mt-0.5 border-l border-sidebar-border pl-3">
            {group.children!.map((c) => {
              const on = isChildActive(pathname, c.to);
              return (
                <Link
                  key={c.to}
                  to={c.to}
                  tabIndex={open ? 0 : -1}
                  onClick={onNavigate}
                  className={cn(
                    "relative block truncate rounded-md px-3 py-1.5 text-[0.875rem] transition-colors duration-200",
                    on
                      ? "bg-sidebar-accent font-semibold text-amber"
                      : "text-sidebar-muted hover:text-white",
                  )}
                >
                  {on ? (
                    <span className="absolute -left-[13px] top-1/2 h-4 w-[2px] -translate-y-1/2 rounded bg-amber" />
                  ) : null}
                  {c.label}
                </Link>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

/** Icon-only row. Links show a tooltip; groups open their pages to the right. */
function CollapsedItem({
  group,
  pathname,
  badge,
}: {
  group: NavGroup;
  pathname: string;
  badge?: number;
}) {
  const active = groupForPath(pathname)?.key === group.key;
  const Icon = group.icon;
  const cls = cn(
    "relative mx-auto flex h-10 w-10 cursor-pointer items-center justify-center rounded-lg transition-colors duration-200",
    active
      ? "bg-sidebar-accent text-amber"
      : "text-sidebar-muted hover:bg-sidebar-accent/60 hover:text-white",
  );
  if (group.to) {
    return (
      <Tooltip>
        <TooltipTrigger asChild>
          <Link to={group.to} className={cls} aria-label={group.label}>
            <Icon className="h-[18px] w-[18px]" />
            <Badge n={badge ?? 0} dot />
          </Link>
        </TooltipTrigger>
        <TooltipContent side="right">
          {group.label}
          {badge ? ` (${badge})` : ""}
        </TooltipContent>
      </Tooltip>
    );
  }
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button type="button" className={cls} aria-label={group.label}>
          <Icon className="h-[18px] w-[18px]" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent side="right" align="start" sideOffset={10} className="w-52">
        <DropdownMenuLabel className="text-xs text-muted-foreground">
          {group.label}
        </DropdownMenuLabel>
        {group.children!.map((c) => (
          <DropdownMenuItem key={c.to} asChild>
            <Link
              to={c.to}
              className={cn(isChildActive(pathname, c.to) && "font-semibold text-primary")}
            >
              {c.label}
            </Link>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function Sidebar({
  open,
  onClose,
  collapsed,
  setCollapsed,
}: {
  open: boolean;
  onClose: () => void;
  collapsed: boolean;
  setCollapsed: (v: boolean) => void;
}) {
  const session = useSession();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const pending = usePendingCount();
  const groups = NAV.filter((g) => session.can(g.key));
  const main = groups.filter((g) => g.key !== "settings");
  const settings = groups.find((g) => g.key === "settings");

  // Accordion: one nested group open at a time; follows the current page.
  const activeKey = groupForPath(pathname)?.key ?? null;
  const [openKey, setOpenKey] = useState<string | null>(activeKey);
  useEffect(() => {
    const g = groups.find((x) => x.key === activeKey);
    if (g?.children) setOpenKey(activeKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeKey]);

  // Icon-only applies on desktop; the mobile drawer is always full width.
  const slim = collapsed;

  return (
    <>
      {open ? (
        <div className="fixed inset-0 z-30 bg-plum-900/40 lg:hidden" onClick={onClose} />
      ) : null}
      <aside
        style={{ ["--sb-w" as string]: `${slim ? W_COLLAPSED : W_OPEN}px` }}
        className={cn(
          "fixed inset-y-0 left-0 z-40 flex w-[248px] flex-col overflow-hidden bg-sidebar text-sidebar-foreground transition-[transform,width] duration-300 ease-out lg:w-[var(--sb-w)] lg:translate-x-0",
          open ? "translate-x-0" : "-translate-x-full",
        )}
      >
        {/* Header: logo left, collapse control at the far right. */}
        <div className="flex h-16 shrink-0 items-center px-4">
          {slim ? (
            <button
              type="button"
              onClick={() => setCollapsed(false)}
              aria-label="Expand sidebar"
              className="group/logo relative mx-auto hidden h-9 w-9 cursor-pointer items-center justify-center rounded-lg hover:bg-sidebar-accent lg:flex"
            >
              <img
                src="/brand/sbp-mark.png"
                alt=""
                className="h-7 w-7 transition-opacity duration-200 group-hover/logo:opacity-0"
              />
              <PanelLeftOpen className="absolute h-[18px] w-[18px] text-white opacity-0 transition-opacity duration-200 group-hover/logo:opacity-100" />
            </button>
          ) : null}
          <div className={cn("flex min-w-0 flex-1 items-center gap-2.5", slim && "lg:hidden")}>
            <img src="/brand/sbp-mark.png" alt="" className="h-7 w-7 shrink-0" />
            <span className="truncate text-[1.0625rem] font-semibold tracking-[-0.01em] text-white">
              SBP People
            </span>
            <button
              type="button"
              onClick={() => setCollapsed(true)}
              aria-label="Collapse sidebar"
              className="ml-auto hidden h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-md text-sidebar-muted transition-colors hover:bg-sidebar-accent hover:text-white lg:flex"
            >
              <PanelLeftClose className="h-[18px] w-[18px]" />
            </button>
            <button
              className="ml-auto rounded p-1 text-sidebar-muted hover:text-white lg:hidden"
              onClick={onClose}
              aria-label="Close menu"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Full navigation (mobile drawer, and desktop when expanded). */}
        <nav
          className={cn(
            "scrollbar-thin flex-1 space-y-0.5 overflow-y-auto px-3 pb-4 pt-3 [scrollbar-color:#5c2557_transparent]",
            slim && "lg:hidden",
          )}
        >
          {main.map((g) => (
            <SidebarGroup
              key={g.key}
              group={g}
              pathname={pathname}
              open={openKey === g.key}
              onToggle={() => setOpenKey((k) => (k === g.key ? null : g.key))}
              onNavigate={onClose}
              badge={g.key === "inbox" ? pending : undefined}
            />
          ))}
        </nav>

        {/* Icon-only navigation (desktop, collapsed). */}
        {slim ? (
          <nav className="hidden flex-1 flex-col gap-1 overflow-y-auto py-3 lg:flex">
            {main.map((g) => (
              <CollapsedItem
                key={g.key}
                group={g}
                pathname={pathname}
                badge={g.key === "inbox" ? pending : undefined}
              />
            ))}
          </nav>
        ) : null}

        {/* Settings sits alone at the bottom. */}
        {settings ? (
          <div className="shrink-0 border-t border-sidebar-border px-3 py-3">
            <div className={cn(slim && "lg:hidden")}>
              <SidebarGroup
                group={settings}
                pathname={pathname}
                open={false}
                onToggle={() => undefined}
                onNavigate={onClose}
              />
            </div>
            {slim ? (
              <div className="hidden lg:block">
                <CollapsedItem group={settings} pathname={pathname} />
              </div>
            ) : null}
          </div>
        ) : null}
      </aside>
    </>
  );
}

function EntitySwitcher() {
  const s = useSession();
  if (s.allowedEntities.length === 1) {
    return (
      <div className="hidden items-center gap-2 rounded-lg border bg-card px-3 py-1.5 text-sm sm:flex">
        <Building2 className="h-4 w-4 text-plum" />
        <span className="font-medium">{s.allowedEntities[0]!.legalName}</span>
      </div>
    );
  }
  const current = s.entityId === "all" ? null : s.allowedEntities.find((e) => e.id === s.entityId);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button className="flex h-9 min-w-0 max-w-[8.5rem] cursor-pointer items-center gap-2 rounded-lg border bg-card px-2.5 text-sm hover:border-primary/30 sm:max-w-[18rem] sm:px-3">
          <Building2 className="h-4 w-4 shrink-0 text-plum" />
          <span className="truncate font-medium">
            {current ? current.legalName : "SBP Group, all companies"}
          </span>
          <ChevronsUpDown className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-80">
        <DropdownMenuLabel className="text-xs font-medium text-muted-foreground">
          Company
        </DropdownMenuLabel>
        <DropdownMenuItem
          onClick={() => s.setEntityId("all")}
          className="flex items-start gap-2 py-2"
        >
          <Check
            className={cn(
              "mt-0.5 h-4 w-4",
              s.entityId === "all" ? "opacity-100 text-primary" : "opacity-0",
            )}
          />
          <div>
            <div className="font-medium">SBP Group, all companies</div>
            <div className="text-xs text-muted-foreground">
              {s.allowedEntities.length} companies
            </div>
          </div>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        {s.allowedEntities.map((e) => (
          <DropdownMenuItem
            key={e.id}
            onClick={() => s.setEntityId(e.id)}
            className="flex items-start gap-2 py-2"
          >
            <Check
              className={cn(
                "mt-0.5 h-4 w-4",
                s.entityId === e.id ? "opacity-100 text-primary" : "opacity-0",
              )}
            />
            <div className="min-w-0">
              <div className="truncate font-medium">{e.legalName}</div>
              <div className="truncate text-xs text-muted-foreground">{e.description}</div>
            </div>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function QuickActions() {
  const navigate = useNavigate();
  const s = useSession();
  const items: { label: string; to: string; module: Parameters<typeof s.can>[0] }[] = [
    { label: "Add employee", to: "/employees/new", module: "employees" },
    { label: "Record time off", to: "/time/time-off", module: "time" },
    { label: "Plan overtime", to: "/time/overtime", module: "time" },
    { label: "Run payroll", to: "/payroll", module: "payroll" },
    { label: "Submit reimbursement", to: "/finance/reimbursement", module: "finance" },
    { label: "Open a job", to: "/recruitment", module: "recruitment" },
  ];
  const visible = items.filter((i) => s.can(i.module));
  if (!visible.length) return null;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" size="sm" className="h-9 gap-1.5" aria-label="Create">
          <Plus /> <span className="hidden md:inline">Create</span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        {visible.map((i) => (
          <DropdownMenuItem key={i.label} onClick={() => navigate({ to: i.to })}>
            {i.label}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function ProfileMenu() {
  const s = useSession();
  const { switchAccount, signOut } = useAuth();
  const navigate = useNavigate();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          className="flex cursor-pointer items-center gap-2 rounded-full py-1 pl-1 pr-1 hover:bg-accent md:pr-2"
          aria-label={`${s.employee.fullName}, ${s.role.name}`}
        >
          <PersonAvatar name={s.employee.fullName} hue={s.employee.avatarHue} size={30} />
          <span className="hidden text-sm font-medium md:inline">{s.employee.firstName}</span>
          <ChevronDown className="hidden h-4 w-4 text-muted-foreground md:block" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64">
        <DropdownMenuLabel className="font-normal">
          <div className="text-sm font-semibold">{s.employee.fullName}</div>
          <div className="text-xs text-muted-foreground">{s.role.name}</div>
          <div className="truncate text-xs text-muted-foreground">{s.employee.email}</div>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          onClick={() =>
            navigate({ to: "/employees/$employeeId", params: { employeeId: s.employee.id } })
          }
        >
          <UserRound /> My profile
        </DropdownMenuItem>
        <DropdownMenuSub>
          <DropdownMenuSubTrigger>
            <Users className="mr-2 h-4 w-4" /> Switch account
          </DropdownMenuSubTrigger>
          <DropdownMenuSubContent className="w-72">
            {accounts.map((a) => {
              const e = employeeById(a.employeeId)!;
              return (
                <DropdownMenuItem
                  key={a.id}
                  onClick={() => {
                    switchAccount(a.id);
                    navigate({ to: "/" });
                  }}
                  className="flex items-center gap-2 py-2"
                >
                  <PersonAvatar name={e.fullName} hue={e.avatarHue} size={28} />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-medium">{e.fullName}</div>
                    <div className="truncate text-xs text-muted-foreground">
                      {roleByKey(a.role).name}, {positionById(e.positionId)?.name}
                    </div>
                  </div>
                  {a.id === s.account.id ? <Check className="h-4 w-4 text-primary" /> : null}
                </DropdownMenuItem>
              );
            })}
          </DropdownMenuSubContent>
        </DropdownMenuSub>
        {s.can("settings") ? (
          <DropdownMenuItem onClick={() => navigate({ to: "/settings" })}>
            <Building2 /> Company settings
          </DropdownMenuItem>
        ) : null}
        <DropdownMenuSeparator />
        <DropdownMenuItem
          onClick={() => {
            signOut();
            navigate({ to: "/sign-in" });
          }}
        >
          <LogOut /> Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const [navOpen, setNavOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [collapsed, setCollapsed] = useSidebarCollapsed();
  const pending = usePendingCount();
  const navigate = useNavigate();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((o) => !o);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <div className="min-h-screen bg-canvas">
      <Sidebar
        open={navOpen}
        onClose={() => setNavOpen(false)}
        collapsed={collapsed}
        setCollapsed={setCollapsed}
      />
      <div
        style={{ ["--sb-w" as string]: `${collapsed ? W_COLLAPSED : W_OPEN}px` }}
        className="transition-[padding] duration-300 ease-out lg:pl-[var(--sb-w)]"
      >
        <header className="sticky top-0 z-20 bg-card/95 backdrop-blur">
          <div className="brand-hairline" />
          <div className="flex h-16 items-center gap-2 border-b px-3 sm:gap-3 sm:px-4 lg:px-8">
            <button
              className="rounded-md p-1.5 hover:bg-accent lg:hidden"
              onClick={() => setNavOpen(true)}
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <EntitySwitcher />
            <button
              onClick={() => setPaletteOpen(true)}
              className="hidden h-9 w-full max-w-xs cursor-pointer items-center gap-2 rounded-lg border bg-muted/60 px-3 text-sm text-muted-foreground hover:border-primary/30 md:flex"
            >
              <Search className="h-4 w-4" />
              <span className="flex-1 text-left">Search employees or pages</span>
              <kbd className="rounded border bg-card px-1.5 text-[11px] font-medium">⌘K</kbd>
            </button>
            <div className="ml-auto flex shrink-0 items-center gap-1 sm:gap-2">
              <button
                className="rounded-md p-2 hover:bg-accent md:hidden"
                onClick={() => setPaletteOpen(true)}
                aria-label="Search"
              >
                <Search className="h-5 w-5" />
              </button>
              <QuickActions />
              <button
                onClick={() => navigate({ to: "/inbox" })}
                className="relative cursor-pointer rounded-md p-2 text-muted-foreground hover:bg-accent hover:text-foreground lg:hidden"
                aria-label={`Inbox, ${pending} pending`}
              >
                <Bell className="h-5 w-5" />
                {pending ? (
                  <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-primary ring-2 ring-card" />
                ) : null}
              </button>
              <ProfileMenu />
            </div>
          </div>
        </header>
        <main className="mx-auto w-full max-w-[1440px] px-4 py-6 lg:px-8 lg:py-8">{children}</main>
      </div>
      <CommandPalette open={paletteOpen} onOpenChange={setPaletteOpen} />
    </div>
  );
}

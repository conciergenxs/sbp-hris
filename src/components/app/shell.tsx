import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import {
  Bell,
  Building2,
  Check,
  ChevronDown,
  ChevronsUpDown,
  CircleHelp,
  LogOut,
  Menu,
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

function SidebarGroup({
  group,
  pathname,
  onNavigate,
  badge,
}: {
  group: NavGroup;
  pathname: string;
  onNavigate: () => void;
  badge?: number;
}) {
  const active = groupForPath(pathname)?.key === group.key;
  const [open, setOpen] = useState(active);
  useEffect(() => {
    if (active) setOpen(true);
  }, [active]);
  const Icon = group.icon;
  const base =
    "group flex w-full cursor-pointer items-center gap-3 rounded-lg px-3 py-2 text-[0.875rem] font-medium transition-colors";

  if (group.to) {
    return (
      <Link
        to={group.to}
        onClick={onNavigate}
        className={cn(
          base,
          active
            ? "bg-sidebar-accent text-white"
            : "text-sidebar-muted hover:bg-sidebar-accent/60 hover:text-white",
        )}
      >
        <Icon className={cn("h-[18px] w-[18px]", active ? "text-amber" : "")} />
        <span className="flex-1">{group.label}</span>
        {badge ? (
          <span className="rounded-full bg-primary px-1.5 py-px text-[11px] font-semibold text-white tabular">
            {badge > 99 ? "99+" : badge}
          </span>
        ) : null}
      </Link>
    );
  }

  return (
    <div>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className={cn(
          base,
          active ? "text-white" : "text-sidebar-muted hover:bg-sidebar-accent/60 hover:text-white",
        )}
      >
        <Icon className={cn("h-[18px] w-[18px]", active ? "text-amber" : "")} />
        <span className="flex-1 text-left">{group.label}</span>
        <ChevronDown
          className={cn("h-4 w-4 opacity-60 transition-transform", open && "rotate-180")}
        />
      </button>
      {open ? (
        <div className="mb-1 ml-[1.15rem] mt-0.5 border-l border-sidebar-border pl-3">
          {group.children!.map((c) => {
            const isActive =
              pathname === c.to ||
              (c.to !== "/payroll" &&
                c.to !== "/recruitment" &&
                c.to !== "/performance" &&
                c.to !== "/employees" &&
                pathname.startsWith(c.to + "/")) ||
              (c.to === "/employees" && /^\/employees\/(emp-|new)/.test(pathname)) ||
              (c.to === "/payroll" && /^\/payroll\/run/.test(pathname)) ||
              (c.to === "/recruitment" && /^\/recruitment\/jobs/.test(pathname)) ||
              (c.to === "/performance/reviews" && /^\/performance\/reviews\//.test(pathname));
            return (
              <Link
                key={c.to}
                to={c.to}
                onClick={onNavigate}
                className={cn(
                  "relative block rounded-md px-3 py-1.5 text-[0.84rem] transition-colors",
                  isActive
                    ? "bg-sidebar-accent font-semibold text-white"
                    : "text-sidebar-muted hover:text-white",
                )}
              >
                {isActive ? (
                  <span className="absolute -left-[13px] top-1/2 h-4 w-[2px] -translate-y-1/2 rounded bg-amber" />
                ) : null}
                {c.label}
              </Link>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}

function Sidebar({ open, onClose }: { open: boolean; onClose: () => void }) {
  const session = useSession();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const pending = usePendingCount();
  const groups = NAV.filter((g) => session.can(g.key));
  return (
    <>
      {open ? (
        <div className="fixed inset-0 z-30 bg-plum-900/40 lg:hidden" onClick={onClose} />
      ) : null}
      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-40 flex w-[248px] flex-col bg-sidebar text-sidebar-foreground transition-transform lg:translate-x-0",
          open ? "translate-x-0" : "-translate-x-full",
        )}
      >
        <div className="flex h-16 items-center gap-2.5 px-5">
          <img src="/brand/sbp-mark.png" alt="" className="h-8 w-8" />
          <div className="leading-tight">
            <div className="text-[0.95rem] font-bold tracking-[-0.01em] text-white">SBP People</div>
            <div className="text-[11px] text-sidebar-muted">SBP Group HRIS</div>
          </div>
          <button
            className="ml-auto rounded p-1 text-sidebar-muted hover:text-white lg:hidden"
            onClick={onClose}
            aria-label="Close menu"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <nav className="scrollbar-thin flex-1 space-y-0.5 overflow-y-auto px-3 pb-6 pt-2 [scrollbar-color:#5c2557_transparent]">
          {groups.map((g) => (
            <SidebarGroup
              key={g.key}
              group={g}
              pathname={pathname}
              onNavigate={onClose}
              badge={g.key === "inbox" ? pending : undefined}
            />
          ))}
        </nav>
        <div className="border-t border-sidebar-border px-5 py-3 text-[11px] text-sidebar-muted">
          © SBP Group, Ciptakan Cantikmu
        </div>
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
        <button className="flex min-w-0 max-w-[8.5rem] cursor-pointer items-center gap-2 rounded-lg border bg-card px-2.5 py-1.5 text-sm hover:border-primary/30 sm:max-w-[18rem] sm:px-3">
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
        <Button size="sm" className="h-9 gap-1.5">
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
        <button className="flex cursor-pointer items-center gap-2 rounded-full py-1 pl-1 pr-2 hover:bg-accent">
          <PersonAvatar name={s.employee.fullName} hue={s.employee.avatarHue} size={32} />
          <div className="hidden text-left leading-tight md:block">
            <div className="text-sm font-semibold">{s.employee.fullName}</div>
            <div className="text-[11px] text-muted-foreground">{s.role.name}</div>
          </div>
          <ChevronDown className="hidden h-4 w-4 text-muted-foreground md:block" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64">
        <DropdownMenuLabel className="font-normal">
          <div className="text-sm font-semibold">{s.employee.fullName}</div>
          <div className="text-xs text-muted-foreground">{s.employee.email}</div>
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
      <Sidebar open={navOpen} onClose={() => setNavOpen(false)} />
      <div className="lg:pl-[248px]">
        <header className="sticky top-0 z-20 bg-card/95 backdrop-blur">
          <div className="brand-hairline" />
          <div className="flex h-[60px] items-center gap-2 border-b px-3 sm:gap-3 sm:px-4 lg:px-6">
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
              className="ml-1 hidden h-9 w-full max-w-xs cursor-pointer items-center gap-2 rounded-lg border bg-muted/60 px-3 text-sm text-muted-foreground hover:border-primary/30 md:flex"
            >
              <Search className="h-4 w-4" />
              <span className="flex-1 text-left">Search employees or pages</span>
              <kbd className="rounded border bg-card px-1.5 text-[10px] font-medium">⌘K</kbd>
            </button>
            <div className="ml-auto flex shrink-0 items-center gap-0.5 sm:gap-1.5">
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
                className="relative cursor-pointer rounded-md p-2 text-muted-foreground hover:bg-accent hover:text-foreground"
                aria-label={`Inbox, ${pending} pending`}
              >
                <Bell className="h-5 w-5" />
                {pending ? (
                  <span className="absolute right-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-bold text-white tabular">
                    {pending > 99 ? "99+" : pending}
                  </span>
                ) : null}
              </button>
              <a
                href="#"
                onClick={(e) => e.preventDefault()}
                className="hidden rounded-md p-2 text-muted-foreground hover:bg-accent hover:text-foreground sm:block"
                aria-label="Help"
              >
                <CircleHelp className="h-5 w-5" />
              </a>
              <div className="mx-1 hidden h-6 w-px bg-border sm:block" />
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

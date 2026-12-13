/**
 * Design board, round 2 for the employee profile. Round 1 shipped option A
 * (header across the top, one row of nine tabs); the user found it messy:
 * the icon-studded fact line, the left edges that don't line up (avatar
 * indent vs tabs), a long tab track and a half-width attention card. Three
 * calmer structures, all with the real profile and real tab content:
 *
 * 1. Side menu: one sticky left column holds who it is, the key facts and the
 *    menu; content on the right. (Talenta's structure.)
 * 2. Header card + side menu: identity and key facts in one full-width card;
 *    below it a plain menu on the left and content on the right.
 * 3. Header card with tabs: identity, key facts and the tab row all in one
 *    card; content below.
 */
import { useMemo, useState, type ReactNode } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Pencil } from "lucide-react";
import { InsetDividers, LoadingBlock, Segmented, TAB_LIST, tabItem } from "@/components/app/page";
import { PersonAvatar } from "@/components/app/person";
import { StatusBadge } from "@/components/app/status-badge";
import { Button } from "@/components/ui/button";
import { ActionsMenu, ProfileAttention } from "@/components/employees/profile-header";
import {
  employeeProfileTabs,
  type EmployeeProfileTab,
  type ProfileTabContext,
} from "@/components/employees/profile-tabs";
import { EmploymentStatus } from "@/components/employees/ui";
import { getEmployeeProfile, type EmployeeProfile } from "@/lib/api/employees";
import { useApi } from "@/lib/use-api";
import { useSession } from "@/lib/session";
import { fmtDate, fmtTenure } from "@/lib/format";
import { day } from "@/mocks/dates";
import { branchName, departmentName, entityName, positionName } from "@/mocks/employees/labels";
import { cn } from "@/lib/utils";
import { titleNode } from "@/lib/title-case";

type V = "1" | "2" | "3";

export const Route = createFileRoute("/_app/board/profil-2")({
  validateSearch: (s: Record<string, unknown>): { v?: V; id?: string } => {
    const v = String(s.v ?? "");
    return {
      v: v === "1" || v === "2" || v === "3" ? v : undefined,
      id: typeof s.id === "string" ? s.id : undefined,
    };
  },
  component: Board,
});

const OPTIONS: { value: V; label: string; note: string }[] = [
  {
    value: "1",
    label: "1. Side menu",
    note: "One left column: who it is, key facts and the menu. Content on the right.",
  },
  {
    value: "2",
    label: "2. Header card + side menu",
    note: "Identity and key facts in one card on top; a plain menu on the left below it.",
  },
  {
    value: "3",
    label: "3. Header card with tabs",
    note: "Identity, key facts and the tab row in one card; content below.",
  },
];

const PEOPLE = [
  { value: "emp-049", label: "Contract, ending" },
  { value: "emp-128", label: "Permanent" },
];

function Board() {
  const { v = "1", id = "emp-049" } = Route.useSearch();
  const navigate = Route.useNavigate();
  const session = useSession();
  const { data } = useApi(() => getEmployeeProfile(id), [id]);
  const canEdit = session.role.key === "super-admin" || session.role.key === "hr-admin";
  const ctx: ProfileTabContext | null = useMemo(
    () =>
      data
        ? {
            profile: data,
            session,
            canEdit,
            canSeePayroll: true,
            canEditPayroll: session.can("payroll"),
          }
        : null,
    [data, session, canEdit],
  );
  const option = OPTIONS.find((o) => o.value === v)!;

  return (
    <div>
      <div className="mb-7 flex flex-wrap items-center gap-x-5 gap-y-3 rounded-xl border border-dashed border-primary/30 bg-card px-5 py-4">
        <Segmented
          value={v}
          onChange={(nv) => navigate({ search: { v: nv, id }, replace: true })}
          options={OPTIONS.map((o) => ({ value: o.value, label: o.label }))}
        />
        <p className="min-w-0 flex-1 text-[14px] text-muted-foreground">{option.note}</p>
        <Segmented
          value={id}
          onChange={(nid) => navigate({ search: { v, id: nid }, replace: true })}
          options={PEOPLE}
        />
      </div>

      {!ctx ? (
        <LoadingBlock label="Loading profile" />
      ) : v === "1" ? (
        <SideMenu key={id} ctx={ctx} />
      ) : v === "2" ? (
        <HeaderAndMenu key={id} ctx={ctx} />
      ) : (
        <HeaderWithTabs key={id} ctx={ctx} />
      )}
    </div>
  );
}

function useTabs(ctx: ProfileTabContext) {
  const tabs = employeeProfileTabs.filter((t) => !t.visible || t.visible(ctx));
  const [key, setKey] = useState(tabs[0]!.key);
  const tab = tabs.find((t) => t.key === key) ?? tabs[0]!;
  return { tabs, tab, setKey };
}

function Content({ tab, ctx }: { tab: EmployeeProfileTab; ctx: ProfileTabContext }) {
  return (
    <InsetDividers>
      <div key={tab.key}>{tab.render(ctx)}</div>
    </InsetDividers>
  );
}

const CARD = "rounded-xl border bg-card shadow-[0_1px_2px_rgba(58,18,54,0.04)]";

/* ------------------------------------------------------------ 1. side menu */

function SideMenu({ ctx }: { ctx: ProfileTabContext }) {
  const { tabs, tab, setKey } = useTabs(ctx);
  const p = ctx.profile;
  const e = p.employee;
  return (
    <div className="grid items-start gap-6 lg:grid-cols-[288px_minmax(0,1fr)]">
      <aside className={cn(CARD, "lg:sticky lg:top-6")}>
        <div className="px-5 pt-5">
          <div className="flex items-center gap-3.5">
            <PersonAvatar id={e.id} name={e.fullName} hue={e.avatarHue} size={52} />
            <div className="min-w-0">
              <h1 className="truncate text-[17px] font-bold leading-tight">{e.fullName}</h1>
              <p className="mt-0.5 truncate text-[13px] text-muted-foreground">
                {positionName(e.positionId)}
              </p>
            </div>
          </div>
          <div className="mt-3 flex flex-wrap gap-1.5">
            <Badges profile={p} />
          </div>
          <div className="mt-4 flex gap-2">
            {ctx.canEdit && e.active ? (
              <Button variant="outline" className="flex-1">
                <Pencil /> Edit
              </Button>
            ) : null}
            <ActionsMenu profile={p} canEdit={ctx.canEdit} onAction={() => {}} />
          </div>
        </div>
        <div className="mx-5 mt-5 border-t" />
        <dl className="space-y-2.5 px-5 py-4 text-[14px]">
          {facts(p).map((f) => (
            <div key={f.label} className="flex items-baseline justify-between gap-4">
              <dt className="shrink-0 text-[13px] text-muted-foreground">{titleNode(f.label)}</dt>
              <dd className="min-w-0 truncate text-right">{f.value}</dd>
            </div>
          ))}
        </dl>
        <div className="mx-5 border-t" />
        <nav className="p-2">
          {tabs.map((t) => (
            <MenuItem key={t.key} on={t.key === tab.key} onClick={() => setKey(t.key)}>
              {titleNode(t.label)}
            </MenuItem>
          ))}
        </nav>
      </aside>

      <div className="min-w-0">
        <ProfileAttention profile={p} canEdit={ctx.canEdit} onAction={() => {}} compact />
        <h2 className="mb-4 text-xl font-semibold tracking-[-0.01em]">{titleNode(tab.label)}</h2>
        <Content tab={tab} ctx={ctx} />
      </div>
    </div>
  );
}

/* --------------------------------------------- 2. header card + side menu */

function HeaderAndMenu({ ctx }: { ctx: ProfileTabContext }) {
  const { tabs, tab, setKey } = useTabs(ctx);
  return (
    <div>
      <HeaderCard ctx={ctx} />
      <ProfileAttention profile={ctx.profile} canEdit={ctx.canEdit} onAction={() => {}} compact />
      <div className="grid items-start gap-8 lg:grid-cols-[200px_minmax(0,1fr)]">
        <nav className="lg:sticky lg:top-6">
          {tabs.map((t) => (
            <MenuItem key={t.key} on={t.key === tab.key} onClick={() => setKey(t.key)}>
              {titleNode(t.label)}
            </MenuItem>
          ))}
        </nav>
        <div className="min-w-0">
          <Content tab={tab} ctx={ctx} />
        </div>
      </div>
    </div>
  );
}

/* --------------------------------------------- 3. header card with tabs */

function HeaderWithTabs({ ctx }: { ctx: ProfileTabContext }) {
  const { tabs, tab, setKey } = useTabs(ctx);
  return (
    <div>
      <HeaderCard
        ctx={ctx}
        footer={
          <div className="mx-6 border-t pb-4 pt-4">
            <div role="tablist" className={TAB_LIST}>
              {tabs.map((t) => (
                <button
                  key={t.key}
                  type="button"
                  role="tab"
                  aria-selected={t.key === tab.key}
                  onClick={() => setKey(t.key)}
                  className={tabItem(t.key === tab.key)}
                >
                  {t.short ?? t.label}
                </button>
              ))}
            </div>
          </div>
        }
      />
      <ProfileAttention profile={ctx.profile} canEdit={ctx.canEdit} onAction={() => {}} compact />
      <Content tab={tab} ctx={ctx} />
    </div>
  );
}

/* ------------------------------------------------------------ shared */

function HeaderCard({ ctx, footer }: { ctx: ProfileTabContext; footer?: ReactNode }) {
  const p = ctx.profile;
  const e = p.employee;
  const list = facts(p);
  return (
    <section className={cn(CARD, "mb-6")}>
      <div className="flex items-center gap-4 px-6 py-5">
        <PersonAvatar id={e.id} name={e.fullName} hue={e.avatarHue} size={60} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
            <h1 className="text-[22px] font-bold leading-tight tracking-[-0.02em]">{e.fullName}</h1>
            <Badges profile={p} />
          </div>
          <p className="mt-0.5 text-[15px] text-muted-foreground">
            {positionName(e.positionId)}, {departmentName(e.departmentId)}
          </p>
        </div>
        <div className="flex shrink-0 gap-2">
          {ctx.canEdit && e.active ? (
            <Button variant="outline">
              <Pencil /> Edit
            </Button>
          ) : null}
          <ActionsMenu profile={p} canEdit={ctx.canEdit} onAction={() => {}} className="" />
        </div>
      </div>
      <dl
        className="mx-6 grid border-t py-4"
        style={{ gridTemplateColumns: "0.9fr 1.4fr 1.2fr 1.1fr 1.5fr" }}
      >
        {list.map((f, i) => (
          <div key={f.label} className={cn("min-w-0", i > 0 && "border-l pl-5")}>
            <dt className="text-[13px] text-muted-foreground">{titleNode(f.label)}</dt>
            <dd className="mt-0.5 truncate text-[14px] font-medium">{f.value}</dd>
          </div>
        ))}
      </dl>
      {footer}
    </section>
  );
}

function facts(p: EmployeeProfile): { label: string; value: ReactNode }[] {
  const e = p.employee;
  return [
    { label: "Employee ID", value: <span className="tabular">{e.employeeId}</span> },
    { label: "Company", value: entityName(e.entityId) },
    { label: "Site", value: branchName(e.branchId) },
    {
      label: "Manager",
      value: p.manager ? (
        <Link
          to="/employees/$employeeId"
          params={{ employeeId: p.manager.id }}
          className="hover:text-primary"
        >
          {p.manager.fullName}
        </Link>
      ) : (
        <span className="text-muted-foreground">No manager</span>
      ),
    },
    {
      label: "Joined",
      value: (
        <>
          {fmtDate(e.joinDate)}{" "}
          <span className="font-normal text-muted-foreground">
            ({fmtTenure(e.joinDate, e.active ? null : e.resignDate)})
          </span>
        </>
      ),
    },
  ];
}

function MenuItem({
  on,
  onClick,
  children,
}: {
  on: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "flex h-9 w-full cursor-pointer items-center rounded-lg px-3 text-left text-[14px] font-medium transition-colors",
        on
          ? "bg-muted text-foreground"
          : "text-muted-foreground hover:bg-muted/60 hover:text-foreground",
      )}
    >
      {children}
    </button>
  );
}

function Badges({ profile }: { profile: EmployeeProfile }) {
  const e = profile.employee;
  const leaving = e.active && !!e.resignDate && e.resignDate >= day(0);
  return (
    <>
      {!e.active ? (
        <StatusBadge tone="neutral">Resigned</StatusBadge>
      ) : (
        <EmploymentStatus status={e.status} />
      )}
      {leaving ? (
        <StatusBadge tone="danger">{`Leaving ${fmtDate(e.resignDate)}`}</StatusBadge>
      ) : null}
      {e.activeReprimand ? <StatusBadge tone="danger">{e.activeReprimand}</StatusBadge> : null}
    </>
  );
}

import { useCallback, useMemo, useRef, useState, type ReactNode } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  ChevronsDownUp,
  ChevronsUpDown,
  Crosshair,
  Download,
  Minus,
  Plus,
  Search,
  UserRound,
  Users,
} from "lucide-react";
import { EmptyState, LoadingBlock, PageHeader, Panel, Segmented } from "@/components/app/page";
import { EmployeeCell, PersonAvatar } from "@/components/app/person";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { SelectField } from "@/components/employees/fields";
import { OrgTree, type OrgTreeApi } from "@/components/employees/org-tree";
import { downloadCsv } from "@/components/employees/csv";
import { listEmployees } from "@/lib/api/org";
import { useApi } from "@/lib/use-api";
import { useScope, useSession } from "@/lib/session";
import { departments, entities, levelById, type Department } from "@/mocks/data/company";
import type { Employee } from "@/mocks/data/employees";
import {
  branchName,
  departmentName,
  entityShort,
  personName,
  positionName,
} from "@/mocks/employees/labels";
import { num } from "@/lib/format";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_app/employees/org-chart")({
  component: Page,
});

function Page() {
  const session = useSession();
  const scope = useScope();
  const { data, loading } = useApi(listEmployees, []);
  const [view, setView] = useState<"tree" | "departments">("tree");
  const [entity, setEntity] = useState<string>("all");
  const [highlight, setHighlight] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);
  const [searchOpen, setSearchOpen] = useState(false);
  const api = useRef<OrgTreeApi | null>(null);
  const onReady = useCallback((a: OrgTreeApi) => {
    api.current = a;
  }, []);

  const people = useMemo(
    () =>
      (data ?? []).filter(
        (e) => e.active && scope.visibleEmployee(e) && (entity === "all" || e.entityId === entity),
      ),
    [data, scope, entity],
  );
  const roots = useMemo(() => {
    const ids = new Set(people.map((p) => p.id));
    return people
      .filter((p) => !p.managerId || !ids.has(p.managerId))
      .sort((a, b) => (levelById(a.levelId)?.rank ?? 9) - (levelById(b.levelId)?.rank ?? 9));
  }, [people]);
  // Orphans: people at a low level whose manager is outside the current view.
  const unassigned = roots.filter((r) => !r.managerId);

  const focus = (id: string) => {
    setHighlight(id);
    setSearchOpen(false);
    api.current?.focus(id);
  };

  const entityOptions = [
    { value: "all", label: "All companies" },
    ...entities
      .filter((e) => scope.entityIds.includes(e.id))
      .map((e) => ({ value: e.id, label: e.shortName })),
  ];

  return (
    <div>
      <PageHeader
        title="Organization chart"
        description="Reporting lines from each employee's manager, and headcount by department."
        actions={
          <Button
            variant="outline"
            onClick={() =>
              downloadCsv(
                "reporting-lines",
                ["Employee", "Employee ID", "Position", "Department", "Site", "Company", "Manager"],
                people.map((p) => [
                  p.fullName,
                  p.employeeId,
                  positionName(p.positionId),
                  departmentName(p.departmentId),
                  branchName(p.branchId),
                  entityShort(p.entityId),
                  personName(p.managerId),
                ]),
              )
            }
          >
            <Download /> Export
          </Button>
        }
      />
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <Segmented
          value={view}
          onChange={setView}
          options={[
            { value: "tree", label: "Reporting lines" },
            { value: "departments", label: "Departments" },
          ]}
        />
        {entityOptions.length > 2 ? (
          <div className="w-52">
            <SelectField value={entity} onChange={setEntity} options={entityOptions} />
          </div>
        ) : null}
        <span className="text-sm text-muted-foreground">{num(people.length)} people</span>
      </div>

      {loading && !data ? (
        <Panel>
          <LoadingBlock label="Loading organization" />
        </Panel>
      ) : people.length === 0 ? (
        <Panel>
          <EmptyState
            icon={Users}
            title="No one in this view"
            description="Pick another company."
          />
        </Panel>
      ) : view === "tree" ? (
        <Panel flush>
          <div className="flex flex-wrap items-center gap-2 border-b px-4 py-2.5">
            <Popover open={searchOpen} onOpenChange={setSearchOpen}>
              <PopoverTrigger asChild>
                <Button
                  variant="outline"
                  size="sm"
                  className="w-full justify-start text-muted-foreground sm:w-64"
                >
                  <Search /> Find a person
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-80 p-0" align="start">
                <Command>
                  <CommandInput placeholder="Name, ID or position" />
                  <CommandList className="max-h-72">
                    <CommandEmpty>No one found.</CommandEmpty>
                    <CommandGroup>
                      {people.map((p) => (
                        <CommandItem
                          key={p.id}
                          value={`${p.fullName} ${p.employeeId} ${positionName(p.positionId)}`}
                          onSelect={() => focus(p.id)}
                        >
                          <PersonAvatar name={p.fullName} hue={p.avatarHue} size={22} />
                          <span className="min-w-0 flex-1 truncate">
                            {p.fullName}
                            <span className="ml-1.5 text-xs text-muted-foreground">
                              {positionName(p.positionId)}
                            </span>
                          </span>
                        </CommandItem>
                      ))}
                    </CommandGroup>
                  </CommandList>
                </Command>
              </PopoverContent>
            </Popover>
            {people.some((p) => p.id === session.employee.id) ? (
              <Button variant="ghost" size="sm" onClick={() => focus(session.employee.id)}>
                <Crosshair /> Find me
              </Button>
            ) : null}
            <div className="ml-auto flex items-center gap-1">
              <Button variant="ghost" size="sm" onClick={() => api.current?.expandAll()}>
                <ChevronsUpDown /> Expand all
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  api.current?.collapseAll();
                  setHighlight(null);
                }}
              >
                <ChevronsDownUp /> Collapse
              </Button>
              <div className="ml-2 flex items-center rounded-md border">
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8"
                  aria-label="Zoom out"
                  onClick={() => setZoom((z) => Math.max(0.5, +(z - 0.1).toFixed(1)))}
                >
                  <Minus />
                </Button>
                <button
                  type="button"
                  className="w-12 cursor-pointer text-center text-xs tabular"
                  onClick={() => setZoom(1)}
                  title="Reset zoom"
                >
                  {Math.round(zoom * 100)}%
                </button>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8"
                  aria-label="Zoom in"
                  onClick={() => setZoom((z) => Math.min(1.5, +(z + 0.1).toFixed(1)))}
                >
                  <Plus />
                </Button>
              </div>
            </div>
          </div>
          {unassigned.length > 1 && entity === "all" && !scope.teamIds ? (
            <div className="border-b bg-warning-soft/60 px-4 py-2 text-xs text-warning">
              {unassigned.length - 1} employees have no manager set.
            </div>
          ) : null}
          <OrgTree
            people={people}
            roots={roots}
            highlightId={highlight}
            onReady={onReady}
            zoom={zoom}
          />
        </Panel>
      ) : (
        <DepartmentView people={people} />
      )}
    </div>
  );
}

function DepartmentView({ people }: { people: Employee[] }) {
  const [openId, setOpenId] = useState<string | null>(null);
  const byDept = useMemo(() => {
    const m = new Map<string, Employee[]>();
    people.forEach((p) => m.set(p.departmentId, [...(m.get(p.departmentId) ?? []), p]));
    return m;
  }, [people]);
  const totalOf = (d: Department): number =>
    (byDept.get(d.id)?.length ?? 0) +
    departments.filter((c) => c.parentId === d.id).reduce((s, c) => s + totalOf(c), 0);
  const roots = departments.filter((d) => !d.parentId);

  const renderDept = (d: Department, depth: number): ReactNode => {
    const members = (byDept.get(d.id) ?? []).sort(
      (a, b) => (levelById(a.levelId)?.rank ?? 9) - (levelById(b.levelId)?.rank ?? 9),
    );
    const total = totalOf(d);
    if (!total) return null;
    const head = members[0];
    const sites = [...new Set(members.map((m) => m.branchId))];
    const subs = departments.filter((c) => c.parentId === d.id);
    const open = openId === d.id;
    return (
      <div key={d.id} className={cn(depth > 0 && "ml-4 border-l pl-4 sm:ml-6 sm:pl-6")}>
        <div className="mb-3 rounded-xl border bg-card">
          <div className="flex flex-wrap items-center gap-4 px-4 py-3">
            <div className="min-w-0 flex-1 basis-56">
              <p className="font-semibold">{d.name}</p>
              <p className="text-xs text-muted-foreground">
                Cost center {d.costCenter}
                {sites.length ? `, ${sites.map((s) => branchName(s)).join(", ")}` : ""}
              </p>
            </div>
            {head ? (
              <div className="min-w-0 basis-56">
                <p className="mb-0.5 text-[11px] text-muted-foreground">Head</p>
                <EmployeeCell employee={head} size={28} />
              </div>
            ) : null}
            <div className="flex -space-x-2">
              {members.slice(0, 6).map((m) => (
                <PersonAvatar
                  key={m.id}
                  name={m.fullName}
                  hue={m.avatarHue}
                  size={28}
                  className="ring-2 ring-card"
                />
              ))}
            </div>
            <div className="w-24 text-right">
              <p className="text-lg font-bold tabular">{num(members.length)}</p>
              <p className="text-[11px] text-muted-foreground">
                {total > members.length ? `${num(total)} incl. sub-units` : "people"}
              </p>
            </div>
            {members.length ? (
              <Button size="sm" variant="ghost" onClick={() => setOpenId(open ? null : d.id)}>
                <UserRound /> {open ? "Hide" : "Members"}
              </Button>
            ) : null}
          </div>
          {open ? (
            <ul className="grid gap-x-6 gap-y-2 border-t px-4 py-3 sm:grid-cols-2 lg:grid-cols-3">
              {members.map((m) => (
                <li key={m.id}>
                  <Link
                    to="/employees/$employeeId"
                    params={{ employeeId: m.id }}
                    className="flex items-center gap-2 rounded-md p-1 hover:bg-muted/60"
                  >
                    <PersonAvatar name={m.fullName} hue={m.avatarHue} size={26} />
                    <span className="min-w-0 leading-tight">
                      <span className="block truncate text-sm font-medium">{m.fullName}</span>
                      <span className="block truncate text-xs text-muted-foreground">
                        {positionName(m.positionId)}, {branchName(m.branchId)}
                      </span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
        {subs.map((s) => renderDept(s, depth + 1))}
      </div>
    );
  };

  return <div>{roots.map((r) => renderDept(r, 0))}</div>;
}

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { ChevronDown, ChevronUp, Users } from "lucide-react";
import { PersonAvatar } from "@/components/app/person";
import type { Employee } from "@/mocks/data/employees";
import { branchName, entityShort, positionName } from "@/mocks/employees/labels";
import { cn } from "@/lib/utils";

export interface OrgTreeApi {
  expandAll: () => void;
  collapseAll: () => void;
  focus: (id: string) => void;
}

/**
 * Top-down reporting tree. Nodes whose reports are all individual
 * contributors list them vertically to keep the chart narrow.
 */
export function OrgTree({
  people,
  roots,
  highlightId,
  onReady,
  zoom,
}: {
  people: Employee[];
  roots: Employee[];
  highlightId: string | null;
  onReady: (api: OrgTreeApi) => void;
  zoom: number;
}) {
  const children = useMemo(() => {
    const m = new Map<string, Employee[]>();
    const ids = new Set(people.map((p) => p.id));
    for (const p of people) {
      if (p.managerId && ids.has(p.managerId)) {
        const list = m.get(p.managerId) ?? [];
        list.push(p);
        m.set(p.managerId, list);
      }
    }
    for (const list of m.values())
      list.sort(
        (a, b) => a.levelId.localeCompare(b.levelId) || a.fullName.localeCompare(b.fullName),
      );
    return m;
  }, [people]);

  const total = useMemo(() => {
    const memo = new Map<string, number>();
    const count = (id: string): number => {
      const hit = memo.get(id);
      if (hit !== undefined) return hit;
      const n = (children.get(id) ?? []).reduce((s, c) => s + 1 + count(c.id), 0);
      memo.set(id, n);
      return n;
    };
    people.forEach((p) => count(p.id));
    return memo;
  }, [people, children]);

  const initial = useCallback(() => {
    const s = new Set<string>();
    roots.forEach((r) => {
      s.add(r.id);
      if (roots.length <= 2)
        (children.get(r.id) ?? []).forEach(
          (c) => (children.get(c.id)?.length ?? 0) <= 4 && s.add(c.id),
        );
    });
    return s;
  }, [roots, children]);

  const [expanded, setExpanded] = useState<Set<string>>(initial);
  useEffect(() => setExpanded(initial()), [initial]);
  const container = useRef<HTMLDivElement>(null);

  // On narrow screens the tree is wider than the viewport: start centered on the top node.
  useEffect(() => {
    const c = container.current;
    const first = roots[0] && c?.querySelector<HTMLElement>(`[data-node="${roots[0].id}"]`);
    if (!c || !first) return;
    const cr = c.getBoundingClientRect();
    const nr = first.getBoundingClientRect();
    c.scrollLeft += nr.left + nr.width / 2 - (cr.left + cr.width / 2);
  }, [roots]);

  useEffect(() => {
    const byId = new Map(people.map((p) => [p.id, p]));
    onReady({
      expandAll: () => setExpanded(new Set([...children.keys()])),
      collapseAll: () => setExpanded(new Set(roots.map((r) => r.id))),
      focus: (id: string) => {
        setExpanded((prev) => {
          const next = new Set(prev);
          let cur = byId.get(id);
          while (cur?.managerId && byId.has(cur.managerId)) {
            next.add(cur.managerId);
            cur = byId.get(cur.managerId);
          }
          return next;
        });
        setTimeout(() => {
          const el = container.current?.querySelector(`[data-node="${id}"]`);
          el?.scrollIntoView({ behavior: "smooth", block: "center", inline: "center" });
        }, 80);
      },
    });
  }, [people, children, roots, onReady]);

  const toggle = (id: string) =>
    setExpanded((prev) => {
      const n = new Set(prev);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  const renderNode = (e: Employee): ReactNode => {
    const kids = children.get(e.id) ?? [];
    const open = expanded.has(e.id);
    const allLeaves = kids.length > 0 && kids.every((k) => !children.has(k.id));
    return (
      <>
        <NodeCard
          employee={e}
          reports={kids.length}
          total={total.get(e.id) ?? 0}
          open={open}
          onToggle={kids.length ? () => toggle(e.id) : undefined}
          highlighted={highlightId === e.id}
        />
        {open && kids.length ? (
          <>
            <div className="mx-auto h-5 w-px bg-border" />
            {allLeaves && kids.length > 3 ? (
              <div className="mx-auto grid w-max max-w-[34rem] grid-cols-1 gap-1.5 rounded-xl border border-dashed bg-muted/30 p-2 sm:grid-cols-2">
                {kids.map((k) => (
                  <CompactCard key={k.id} employee={k} highlighted={highlightId === k.id} />
                ))}
              </div>
            ) : (
              <ul className="flex justify-center">
                {kids.map((k) => (
                  <li
                    key={k.id}
                    className="relative px-2 pt-5 before:absolute before:left-1/2 before:top-0 before:h-5 before:w-px before:bg-border after:absolute after:left-0 after:right-0 after:top-0 after:h-px after:bg-border first:after:left-1/2 last:after:right-1/2 only:after:hidden"
                  >
                    {renderNode(k)}
                  </li>
                ))}
              </ul>
            )}
          </>
        ) : null}
      </>
    );
  };

  return (
    <div
      ref={container}
      className="h-[calc(100vh-20rem)] min-h-[480px] overflow-auto rounded-b-xl bg-[radial-gradient(circle,var(--color-border)_1px,transparent_1px)] [background-size:18px_18px]"
    >
      <div className="inline-block min-w-full p-8" style={{ zoom }}>
        <ul className="flex justify-center gap-6">
          {roots.map((r) => (
            <li key={r.id} className="relative">
              {renderNode(r)}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

function NodeCard({
  employee: e,
  reports,
  total,
  open,
  onToggle,
  highlighted,
}: {
  employee: Employee;
  reports: number;
  total: number;
  open: boolean;
  onToggle?: () => void;
  highlighted: boolean;
}) {
  return (
    <div
      data-node={e.id}
      className={cn(
        "relative mx-auto w-[13.5rem] rounded-xl border bg-card px-3 pb-2.5 pt-3 text-center shadow-[0_1px_2px_rgba(58,18,54,0.06)] transition-shadow",
        highlighted && "border-primary ring-2 ring-primary/30",
      )}
    >
      <div className="flex justify-center">
        <PersonAvatar name={e.fullName} hue={e.avatarHue} size={40} />
      </div>
      <Link
        to="/employees/$employeeId"
        params={{ employeeId: e.id }}
        className="mt-1.5 block truncate text-sm font-semibold hover:text-primary"
      >
        {e.fullName}
      </Link>
      <p className="truncate text-xs text-muted-foreground">{positionName(e.positionId)}</p>
      <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
        {branchName(e.branchId)}, {entityShort(e.entityId)}
      </p>
      {onToggle ? (
        <button
          type="button"
          onClick={onToggle}
          className={cn(
            "absolute -bottom-3 left-1/2 inline-flex -translate-x-1/2 cursor-pointer items-center gap-1 rounded-full border bg-card px-2 py-0.5 text-[11px] font-medium shadow-sm hover:border-primary/40 hover:text-primary",
            open ? "text-muted-foreground" : "text-foreground",
          )}
          aria-label={open ? "Collapse reports" : "Expand reports"}
        >
          <Users className="h-3 w-3" />
          {reports}
          {total > reports ? <span className="text-muted-foreground">/{total}</span> : null}
          {open ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
        </button>
      ) : null}
    </div>
  );
}

function CompactCard({ employee: e, highlighted }: { employee: Employee; highlighted: boolean }) {
  return (
    <Link
      data-node={e.id}
      to="/employees/$employeeId"
      params={{ employeeId: e.id }}
      className={cn(
        "flex w-[16rem] items-center gap-2 rounded-lg border bg-card px-2.5 py-1.5 hover:border-primary/40",
        highlighted && "border-primary ring-2 ring-primary/30",
      )}
    >
      <PersonAvatar name={e.fullName} hue={e.avatarHue} size={26} />
      <span className="min-w-0 leading-tight">
        <span className="block truncate text-xs font-semibold">{e.fullName}</span>
        <span className="block truncate text-[11px] text-muted-foreground">
          {positionName(e.positionId)}
        </span>
      </span>
    </Link>
  );
}

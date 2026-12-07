import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { Search, UsersRound, X } from "lucide-react";
import { cn } from "@/lib/app/cn";
import { useT } from "@/lib/app/i18n";
import { useMe } from "@/lib/app/session";
import { useApi } from "@/lib/use-api";
import { positionOf, siteOf } from "@/lib/api/app";
import { directoryPeople } from "@/lib/api/app-account";
import { departmentById } from "@/mocks/data/company";
import type { Employee } from "@/mocks/data/employees";
import {
  Avatar,
  EmptyState,
  Header,
  ListGroup,
  ListRow,
  Screen,
  ScreenBody,
  SkeletonList,
  haptic,
} from "@/components/mobile";
import { LoadError } from "@/components/mobile/account/bits";
import { PersonSheet } from "@/components/mobile/account/person-sheet";

export const Route = createFileRoute("/app/org/rekan-kerja")({
  component: Directory,
});

type Scope = "team" | "site" | "all";

function Directory() {
  const me = useMe();
  const { t } = useT();
  const q = useApi(() => directoryPeople(), []);
  const [query, setQuery] = useState("");
  const [scope, setScope] = useState<Scope>("site");
  const [sheet, setSheet] = useState<Employee | null>(null);

  const list = useMemo(() => {
    const s = query.trim().toLowerCase();
    return (q.data ?? []).filter((e) => {
      if (e.id === me.id) return false;
      if (scope === "site" && e.branchId !== me.branchId) return false;
      if (scope === "team" && e.departmentId !== me.departmentId) return false;
      if (!s) return true;
      return (
        e.fullName.toLowerCase().includes(s) ||
        positionOf(e).toLowerCase().includes(s) ||
        (departmentById(e.departmentId)?.name ?? "").toLowerCase().includes(s)
      );
    });
  }, [q.data, query, scope, me]);

  const groups = useMemo(() => {
    const m = new Map<string, Employee[]>();
    for (const e of list) {
      const k = e.fullName[0]!.toUpperCase();
      m.set(k, [...(m.get(k) ?? []), e]);
    }
    return [...m];
  }, [list]);

  return (
    <Screen
      header={
        <Header
          title={t("screen.org.rekan-kerja")}
          subtitle={q.data ? t("dir.count", { n: list.length }) : undefined}
          large
          backTo="/app/org"
        />
      }
    >
      <ScreenBody className="gap-5 pt-0">
        <div className="flex h-12 items-center gap-2 rounded-full bg-[#e9e2e8] px-4">
          <Search size={18} className="shrink-0 text-app-ink-3" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t("dir.search")}
            className="min-w-0 flex-1 bg-transparent text-[16px] text-app-ink outline-none placeholder:text-app-ink-3"
          />
          {query && (
            <button
              type="button"
              aria-label={t("common.close")}
              onClick={() => setQuery("")}
              className="app-press flex h-6 w-6 items-center justify-center rounded-full bg-app-ink-3/30 text-white"
            >
              <X size={14} strokeWidth={2.6} />
            </button>
          )}
        </div>
        <div className="app-no-scrollbar -mx-5 -mt-1 flex gap-2 overflow-x-auto px-5">
          {(["site", "team", "all"] as Scope[]).map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => {
                haptic();
                setScope(s);
              }}
              className={cn(
                "app-press h-9 shrink-0 rounded-full px-4 text-[14px] font-semibold whitespace-nowrap transition-colors",
                scope === s
                  ? "bg-app-plum text-white"
                  : "bg-app-surface text-app-ink-2 shadow-app-card",
              )}
            >
              {s === "site" ? siteOf(me) : t(`dir.scope.${s}`)}
            </button>
          ))}
        </div>

        {q.error ? (
          <LoadError onRetry={q.reload} />
        ) : !q.data ? (
          <SkeletonList rows={6} />
        ) : !list.length ? (
          <EmptyState
            icon={UsersRound}
            tone="blue"
            title={t("dir.emptyTitle")}
            body={t("dir.emptyBody")}
          />
        ) : (
          groups.slice(0, 40).map(([letter, people]) => (
            <ListGroup key={letter} title={letter}>
              {people.map((e) => (
                <ListRow
                  key={e.id}
                  leading={<Avatar employee={e} size={44} />}
                  title={e.fullName}
                  subtitle={scope === "site" ? positionOf(e) : `${positionOf(e)}, ${siteOf(e)}`}
                  onClick={() => setSheet(e)}
                />
              ))}
            </ListGroup>
          ))
        )}
        {q.data && list.length > 0 && (
          <p className="-mt-3 text-center text-app-footnote text-app-ink-3">{t("dir.privacy")}</p>
        )}
      </ScreenBody>
      <PersonSheet person={sheet} onClose={() => setSheet(null)} />
    </Screen>
  );
}

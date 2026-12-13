import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { Check, Filter, Network, Search, UsersRound, X } from "lucide-react";
import { cn } from "@/lib/app/cn";
import { useT } from "@/lib/app/i18n";
import { useApi } from "@/lib/use-api";
import { useMe } from "@/lib/app/session";
import { positionOf } from "@/lib/api/app";
import { directoryPeople, offToday } from "@/lib/api/app-account";
import { departments } from "@/mocks/data/company";
import type { Employee } from "@/mocks/data/employees";
import {
  AppLink,
  Avatar,
  BottomSheet,
  EmptyState,
  Header,
  IconButton,
  ListRow,
  PillButton,
  Screen,
  ScreenBody,
  SectionTitle,
  SegmentedPills,
  SkeletonList,
  haptic,
} from "@/components/mobile";
import { HistoryGroup, HistoryPanel, LoadError } from "@/components/mobile/requests";

/**
 * Rekan kerja: search, who is on leave today, then everyone by name and
 * job. No phone or chat buttons: a colleague's profile shows only what is
 * safe to share. The org chart and the filter (company and organisation)
 * sit in the header.
 */
export const Route = createFileRoute("/app/org/rekan-kerja")({
  component: Directory,
});

const PAGE = 60;

type Scope = "mine" | "others";

function Directory() {
  const me = useMe();
  const { t } = useT();
  const navigate = useNavigate();
  const q = useApi(() => directoryPeople(), []);
  const off = useApi(() => offToday(), []);
  const [query, setQuery] = useState("");
  const [scope, setScope] = useState<Scope>("mine");
  const [orgs, setOrgs] = useState<string[]>([]);
  const [filterOpen, setFilterOpen] = useState(false);
  const [shown, setShown] = useState(PAGE);

  const match = (e: Employee) =>
    (scope === "mine" ? e.entityId === me.entityId : e.entityId !== me.entityId) &&
    (!orgs.length || orgs.includes(e.departmentId));

  const list = useMemo(() => {
    const s = query.trim().toLowerCase();
    return (q.data ?? []).filter(
      (e) =>
        match(e) &&
        (!s || e.fullName.toLowerCase().includes(s) || positionOf(e).toLowerCase().includes(s)),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q.data, query, scope, orgs]);
  const away = (off.data ?? []).filter(match);
  const filtered = orgs.length > 0;

  return (
    <Screen
      header={
        <Header
          title={t("screen.org.rekan-kerja")}
          backTo="/app"
          action={
            <>
              <IconButton
                icon={Network}
                label={t("screen.org")}
                onClick={() => navigate({ to: "/app/org" })}
              />
              <IconButton
                icon={Filter}
                label={t("dir.filter")}
                badge={filtered}
                onClick={() => setFilterOpen(true)}
              />
            </>
          }
        />
      }
    >
      <ScreenBody>
        <div className="flex h-12 items-center gap-2.5 rounded-full bg-app-surface px-4 shadow-app-card focus-within:ring-2 focus-within:ring-app-magenta/30">
          <Search size={18} className="shrink-0 text-app-ink-3" />
          <input
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setShown(PAGE);
            }}
            placeholder={t("dir.searchShort")}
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

        {!query && away.length > 0 && (
          <section>
            <SectionTitle title={t("dir.offToday")} count={away.length} />
            <div className="app-no-scrollbar flex gap-1 overflow-x-auto rounded-app-card bg-app-surface px-3 py-4 shadow-app-card">
              {away.map((e) => (
                <AppLink
                  key={e.id}
                  to={`/app/org/${e.id}`}
                  className="app-press flex w-[72px] shrink-0 flex-col items-center gap-1.5 outline-none"
                >
                  <Avatar employee={e} size={52} />
                  <span className="w-full truncate text-center text-[13px] font-medium text-app-ink-2">
                    {e.firstName}
                  </span>
                </AppLink>
              ))}
            </div>
          </section>
        )}

        <HistoryPanel noFooter>
          <SegmentedPills
            tone="surface"
            value={scope}
            onChange={(v) => {
              haptic();
              setScope(v);
              setShown(PAGE);
            }}
            options={[
              { value: "mine", label: t("dir.scope.mine") },
              { value: "others", label: t("dir.scope.others") },
            ]}
          />
          {q.error && !q.data ? (
            <LoadError onRetry={q.reload} />
          ) : !q.data ? (
            <SkeletonList rows={6} />
          ) : !list.length ? (
            <EmptyState
              icon={UsersRound}
              tone="blue"
              className="py-10"
              title={t("dir.emptyTitle")}
              body={t("dir.emptyBodyFilter")}
            />
          ) : (
            <div>
              <HistoryGroup title={t("dir.people", { n: list.length })}>
                {list.slice(0, shown).map((e) => (
                  <ListRow
                    key={e.id}
                    leading={<Avatar employee={e} size={40} />}
                    title={e.fullName}
                    subtitle={positionOf(e)}
                    to={`/app/org/${e.id}`}
                  />
                ))}
              </HistoryGroup>
              {list.length > shown && (
                <PillButton
                  block
                  variant="secondary"
                  size="md"
                  className="mt-3"
                  onClick={() => setShown((n) => n + PAGE)}
                >
                  {t("dir.showMore", { n: Math.min(PAGE, list.length - shown) })}
                </PillButton>
              )}
            </div>
          )}
        </HistoryPanel>
      </ScreenBody>

      <FilterSheet
        open={filterOpen}
        onOpenChange={setFilterOpen}
        orgs={orgs}
        onApply={(o) => {
          setOrgs(o);
          setShown(PAGE);
          setFilterOpen(false);
        }}
      />
    </Screen>
  );
}

// ── Filter ────────────────────────────────────────────────────────────────

/** Talenta's Filter by: Perusahaan and Organisasi tabs, ticks, then apply. */
function FilterSheet({
  open,
  onOpenChange,
  orgs,
  onApply,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  orgs: string[];
  onApply: (orgs: string[]) => void;
}) {
  const { t } = useT();
  const [picked, setPicked] = useState(orgs);
  const [wasOpen, setWasOpen] = useState(open);
  // Start from what is applied each time the sheet opens.
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setPicked(orgs);
  }
  const options = departments.map((d) => ({ id: d.id, label: d.name }));
  const all = picked.length === options.length;

  return (
    <BottomSheet
      open={open}
      onOpenChange={onOpenChange}
      title={t("dir.tab.org")}
      footer={
        <>
          <PillButton block onClick={() => onApply(picked)}>
            {t("dir.apply")}
          </PillButton>
          <PillButton block variant="secondary" onClick={() => setPicked([])}>
            {t("dir.reset")}
          </PillButton>
        </>
      }
    >
      <div className="flex items-center justify-between px-1">
        <p className="text-[15px] font-bold text-app-ink">
          {t("dir.selected", { n: picked.length })}
        </p>
        <button
          type="button"
          onClick={() => setPicked(all ? [] : options.map((x) => x.id))}
          className="app-press text-[15px] font-semibold text-app-magenta outline-none"
        >
          {all ? t("dir.clearAll") : t("dir.selectAll")}
        </button>
      </div>
      <ul className="mt-1">
        {options.map((x) => {
          const on = picked.includes(x.id);
          return (
            <li key={x.id}>
              <button
                type="button"
                role="checkbox"
                aria-checked={on}
                onClick={() => {
                  haptic();
                  setPicked(on ? picked.filter((p) => p !== x.id) : [...picked, x.id]);
                }}
                className="app-press flex min-h-[52px] w-full items-center gap-3.5 px-1 text-left outline-none"
              >
                <span
                  className={cn(
                    "flex h-6 w-6 shrink-0 items-center justify-center rounded-[7px] border-2 transition-colors",
                    on ? "border-app-magenta bg-app-magenta text-white" : "border-app-line",
                  )}
                >
                  {on && <Check size={15} strokeWidth={3} />}
                </span>
                <span className="text-[16px] text-app-ink">{x.label}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </BottomSheet>
  );
}

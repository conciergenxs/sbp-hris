import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import {
  Check,
  Filter,
  Mail,
  MessageCircle,
  Network,
  Phone,
  Search,
  UsersRound,
  X,
} from "lucide-react";
import { cn } from "@/lib/app/cn";
import { useT } from "@/lib/app/i18n";
import { useApi } from "@/lib/use-api";
import { positionOf } from "@/lib/api/app";
import { directoryPeople, offToday, workEmailOf } from "@/lib/api/app-account";
import { departments, entities } from "@/mocks/data/company";
import type { Employee } from "@/mocks/data/employees";
import {
  Avatar,
  BottomSheet,
  EmptyState,
  Header,
  IconButton,
  PillButton,
  Screen,
  ScreenBody,
  SegmentedPills,
  SkeletonList,
  haptic,
} from "@/components/mobile";
import { LoadError } from "@/components/mobile/requests";

/**
 * Rekan kerja, as Talenta's Employees: search, who is off today, then
 * everyone with a call, email and WhatsApp button. The org chart and the
 * filter (company and organisation) sit in the header.
 */
export const Route = createFileRoute("/app/org/rekan-kerja")({
  component: Directory,
});

const PAGE = 60;

function Directory() {
  const { t } = useT();
  const navigate = useNavigate();
  const q = useApi(() => directoryPeople(), []);
  const off = useApi(() => offToday(), []);
  const [query, setQuery] = useState("");
  const [companies, setCompanies] = useState<string[]>([]);
  const [orgs, setOrgs] = useState<string[]>([]);
  const [filterOpen, setFilterOpen] = useState(false);
  const [shown, setShown] = useState(PAGE);

  const match = (e: Employee) =>
    (!companies.length || companies.includes(e.entityId)) &&
    (!orgs.length || orgs.includes(e.departmentId));

  const list = useMemo(() => {
    const s = query.trim().toLowerCase();
    return (q.data ?? []).filter(
      (e) =>
        match(e) &&
        (!s || e.fullName.toLowerCase().includes(s) || positionOf(e).toLowerCase().includes(s)),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q.data, query, companies, orgs]);
  const away = (off.data ?? []).filter(match);
  const filtered = companies.length + orgs.length > 0;

  return (
    <Screen
      header={
        <Header
          title={
            <>
              {t("screen.org.rekan-kerja")}{" "}
              {q.data && <span className="text-app-ink-3 tabular-nums">{list.length}</span>}
            </>
          }
          backTo="/app"
          action={
            <div className="flex gap-2">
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
            </div>
          }
        />
      }
    >
      <ScreenBody className="gap-4">
        <div className="flex h-12 items-center gap-2.5 rounded-full border border-app-line bg-app-surface px-4 focus-within:border-app-magenta/60 focus-within:ring-4 focus-within:ring-app-magenta/10">
          <Search size={19} className="shrink-0 text-app-ink-3" />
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
              className="app-press flex h-6 w-6 items-center justify-center rounded-full bg-app-sunken text-app-ink-2"
            >
              <X size={14} strokeWidth={2.6} />
            </button>
          )}
        </div>

        {!query && away.length > 0 && (
          <section className="rounded-app-card bg-app-surface py-4 shadow-app-card">
            <p className="px-4 text-[17px] font-bold text-app-ink">
              {t("dir.offToday")}{" "}
              <span className="font-semibold text-app-ink-3">· {away.length}</span>
            </p>
            <div className="app-no-scrollbar mt-3 flex gap-1 overflow-x-auto px-3">
              {away.map((e) => (
                <button
                  key={e.id}
                  type="button"
                  onClick={() =>
                    navigate({ to: "/app/org/$employeeId", params: { employeeId: e.id } })
                  }
                  className="app-press flex w-[76px] shrink-0 flex-col items-center gap-1.5 outline-none"
                >
                  <Avatar employee={e} size={56} />
                  <span className="w-full truncate text-center text-[13px] text-app-ink-2">
                    {e.firstName}
                  </span>
                </button>
              ))}
            </div>
          </section>
        )}

        <section className="overflow-hidden rounded-app-card bg-app-surface shadow-app-card">
          {q.error && !q.data ? (
            <div className="p-4">
              <LoadError onRetry={q.reload} />
            </div>
          ) : !q.data ? (
            <div className="p-4">
              <SkeletonList rows={6} />
            </div>
          ) : !list.length ? (
            <EmptyState
              icon={UsersRound}
              tone="blue"
              className="py-10"
              title={t("dir.emptyTitle")}
              body={t("dir.emptyBodyFilter")}
            />
          ) : (
            <>
              <ul className="[&>li+li]:border-t [&>li+li]:border-app-line">
                {list.slice(0, shown).map((e) => (
                  <PersonRow
                    key={e.id}
                    e={e}
                    onOpen={() =>
                      navigate({ to: "/app/org/$employeeId", params: { employeeId: e.id } })
                    }
                  />
                ))}
              </ul>
              {list.length > shown && (
                <button
                  type="button"
                  onClick={() => setShown((n) => n + PAGE)}
                  className="app-press w-full border-t border-app-line py-3.5 text-[15px] font-semibold text-app-magenta outline-none"
                >
                  {t("dir.showMore", { n: Math.min(PAGE, list.length - shown) })}
                </button>
              )}
            </>
          )}
        </section>
      </ScreenBody>

      <FilterSheet
        open={filterOpen}
        onOpenChange={setFilterOpen}
        companies={companies}
        orgs={orgs}
        onApply={(c, o) => {
          setCompanies(c);
          setOrgs(o);
          setShown(PAGE);
          setFilterOpen(false);
        }}
      />
    </Screen>
  );
}

/** One colleague: who, then call, email and WhatsApp straight from the row. */
function PersonRow({ e, onOpen }: { e: Employee; onOpen: () => void }) {
  const { t } = useT();
  const wa = e.phone.replace(/\D/g, "").replace(/^0/, "62");
  const icon =
    "app-press flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-app-ink-2 outline-none active:bg-app-sunken";
  return (
    <li className="flex items-center gap-3 py-2.5 pr-2 pl-4">
      <button
        type="button"
        onClick={onOpen}
        className="app-press flex min-w-0 flex-1 items-center gap-3 text-left outline-none"
      >
        <Avatar employee={e} size={44} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[16px] font-semibold text-app-ink">
            {e.fullName}
          </span>
          <span className="block truncate text-app-footnote text-app-ink-2">{positionOf(e)}</span>
        </span>
      </button>
      <a href={`tel:${e.phone}`} aria-label={t("dir.call")} className={icon}>
        <Phone size={20} strokeWidth={1.9} />
      </a>
      <a href={`mailto:${workEmailOf(e)}`} aria-label={t("org.email")} className={icon}>
        <Mail size={20} strokeWidth={1.9} />
      </a>
      <a
        href={`https://wa.me/${wa}`}
        target="_blank"
        rel="noreferrer"
        aria-label="WhatsApp"
        className={icon}
      >
        <MessageCircle size={20} strokeWidth={1.9} />
      </a>
    </li>
  );
}

// ── Filter ────────────────────────────────────────────────────────────────

/** Talenta's Filter by: Perusahaan and Organisasi tabs, ticks, then apply. */
function FilterSheet({
  open,
  onOpenChange,
  companies,
  orgs,
  onApply,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  companies: string[];
  orgs: string[];
  onApply: (companies: string[], orgs: string[]) => void;
}) {
  const { t } = useT();
  const [tab, setTab] = useState<"company" | "org">("company");
  const [c, setC] = useState(companies);
  const [o, setO] = useState(orgs);
  const [wasOpen, setWasOpen] = useState(open);
  // Start from what is applied each time the sheet opens.
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setC(companies);
      setO(orgs);
    }
  }

  const options =
    tab === "company"
      ? entities.map((e) => ({ id: e.id, label: e.legalName }))
      : departments.map((d) => ({ id: d.id, label: d.name }));
  const picked = tab === "company" ? c : o;
  const set = tab === "company" ? setC : setO;
  const all = picked.length === options.length;

  return (
    <BottomSheet
      open={open}
      onOpenChange={onOpenChange}
      title={t("dir.filterTitle")}
      footer={
        <div className="flex flex-col gap-2">
          <PillButton block onClick={() => onApply(c, o)}>
            {t("dir.apply")}
          </PillButton>
          <PillButton
            block
            variant="ghost"
            onClick={() => {
              setC([]);
              setO([]);
            }}
          >
            {t("dir.reset")}
          </PillButton>
        </div>
      }
    >
      <SegmentedPills
        tone="surface"
        value={tab}
        onChange={(v) => {
          haptic();
          setTab(v);
        }}
        options={[
          { value: "company", label: t("dir.tab.company"), badge: c.length || undefined },
          { value: "org", label: t("dir.tab.org"), badge: o.length || undefined },
        ]}
      />
      <div className="mt-4 flex items-center justify-between px-1">
        <p className="text-[15px] font-bold text-app-ink">
          {t("dir.selected", { n: picked.length })}
        </p>
        <button
          type="button"
          onClick={() => set(all ? [] : options.map((x) => x.id))}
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
                  set(on ? picked.filter((p) => p !== x.id) : [...picked, x.id]);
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

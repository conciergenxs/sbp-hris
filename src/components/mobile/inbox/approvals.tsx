/**
 * "Perlu persetujuan": the manager's queue, grouped by request type with
 * counts. Simple types (time off, overtime, attendance corrections) can be
 * swiped right to approve (with a few seconds to undo) or approved together
 * from the group header. Below: the team's requests sitting with someone
 * else, and what the manager decided lately. Used by /app/persetujuan and
 * the Persetujuan tab of Kotak masuk.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { ClipboardCheck, LayoutGrid, PartyPopper } from "lucide-react";
import { cn } from "@/lib/app/cn";
import { useApi, useMutation, invalidate } from "@/lib/use-api";
import { useT, type TFn } from "@/lib/app/i18n";
import { useFmt, type Fmt } from "@/lib/app/format";
import { useMe } from "@/lib/app/session";
import { CATEGORY_META, approvalPath } from "@/lib/app/requests";
import { IllustratedTile } from "@/components/mobile/illustrated-icons";
import { isManager } from "@/lib/api/app";
import { APPROVAL_ORDER, approvalQueue, approveMany, approveRequest } from "@/lib/api/app-inbox";
import type { InboxCategory, InboxItem } from "@/mocks/inbox";
import { employeeById } from "@/mocks/data/employees";
import {
  AppLink,
  Avatar,
  BottomSheet,
  ListGroup,
  ListRow,
  LiveStatus,
  PillButton,
  RequestStatusPill,
  SheetOption,
  SkeletonList,
  SuccessScreen,
  EmptyState,
  appToast,
  haptic,
} from "@/components/mobile";
import { SwipeToApprove } from "@/components/mobile/inbox/swipe-row";
import { FilterButton } from "@/components/mobile/inbox/my-requests";
import { ago, describeItem, shortWhat } from "@/components/mobile/inbox/describe";

const ORDER = APPROVAL_ORDER;

/** Types a manager can approve straight from the list. */
const SIMPLE = new Set<InboxCategory>(["Time off", "Overtime", "Attendance"]);

const UNDO_MS = 4000;

/** Row subtitle: what they ask, without repeating the group's type. */
export function askLine(item: InboxItem, t: TFn, f: Fmt): string {
  const line = describeItem(item, t, f);
  if (item.sourceKey === "time-off" || item.sourceKey === "reimbursement")
    return `${line.title}, ${line.subtitle}`;
  return line.subtitle;
}

export function ApprovalsView({ embedded = false }: { embedded?: boolean }) {
  const me = useMe();
  const { t } = useT();
  const f = useFmt();
  const navigate = useNavigate();
  const { data, error, reload } = useApi(() => approvalQueue(me.id), [me.id]);
  const [filter, setFilter] = useState<InboxCategory | "all">("all");
  const [picker, setPicker] = useState(false);
  const [hidden, setHidden] = useState<Set<string>>(new Set());
  const [bulk, setBulk] = useState<{ cat: InboxCategory; items: InboxItem[] } | null>(null);
  const [bulkDone, setBulkDone] = useState<number | null>(null);
  const bulkRun = useMutation((ids: string[]) => approveMany(me.id, ids));
  const manager = useMemo(() => isManager(me.id), [me.id]);

  // Swipe approvals wait a few seconds for an undo, then commit.
  const timers = useRef(new Map<string, number>());
  const commit = (id: string) => {
    timers.current.delete(id);
    approveRequest(me.id, id)
      .then(() => invalidate())
      .catch((e: Error) => {
        appToast.error(e.message);
        setHidden((h) => {
          const n = new Set(h);
          n.delete(id);
          return n;
        });
      });
  };
  useEffect(() => {
    const pending = timers.current;
    return () => {
      // Leaving the screen: send what's still waiting for its undo window.
      for (const [id, tm] of pending) {
        window.clearTimeout(tm);
        approveRequest(me.id, id).then(
          () => invalidate(),
          () => undefined,
        );
      }
      pending.clear();
    };
  }, [me.id]);

  const swipeApprove = (item: InboxItem) => {
    const e = employeeById(item.employeeId);
    setHidden((h) => new Set(h).add(item.id));
    const tm = window.setTimeout(() => commit(item.id), UNDO_MS);
    timers.current.set(item.id, tm);
    appToast.success(
      t("appr.swiped", {
        what: t(CATEGORY_META[item.category].labelKey),
        name: e?.firstName ?? "",
      }),
      {
        duration: UNDO_MS,
        action: {
          label: t("appr.undo"),
          onClick: () => {
            const timer = timers.current.get(item.id);
            if (timer) window.clearTimeout(timer);
            timers.current.delete(item.id);
            setHidden((h) => {
              const n = new Set(h);
              n.delete(item.id);
              return n;
            });
            haptic();
          },
        },
      },
    );
  };

  if (error && !data)
    return (
      <EmptyState
        icon={ClipboardCheck}
        tone="magenta"
        title={t("common.loadFailed")}
        action={
          <PillButton variant="secondary" size="md" onClick={reload}>
            {t("common.retry")}
          </PillButton>
        }
      />
    );
  if (!data)
    return (
      <div className="flex flex-col gap-7">
        <SkeletonList rows={3} />
        <SkeletonList rows={2} />
      </div>
    );

  const actionable = data.actionable.filter((i) => !hidden.has(i.id));
  const groups = ORDER.map((cat) => ({
    cat,
    items: actionable.filter((i) => i.category === cat),
  })).filter((g) => g.items.length);
  // Filtered type that does not exist any more (all approved): back to everything.
  const active = groups.some((g) => g.cat === filter) ? filter : "all";
  const list = active === "all" ? actionable : actionable.filter((i) => i.category === active);
  // "Setujui semua" only for one simple type at a time, so the manager knows what they sign.
  const bulkGroup =
    active !== "all" && SIMPLE.has(active) && list.length > 1 ? { cat: active, items: list } : null;

  return (
    <div className="flex flex-col gap-7">
      {actionable.length === 0 ? (
        <EmptyState
          icon={PartyPopper}
          tone="green"
          title={t("appr.empty")}
          body={t("appr.emptyBody")}
          className="py-6"
          action={
            manager ? (
              <PillButton
                variant="secondary"
                size="md"
                onClick={() => navigate({ to: "/app/tim" })}
              >
                {t("appr.emptyTeam")}
              </PillButton>
            ) : undefined
          }
        />
      ) : (
        <>
          {/* One list of who is waiting on me; a type dropdown when there is more than one type. */}
          {groups.length > 1 && (
            <div className="-mb-2 grid grid-cols-2 gap-2">
              <FilterButton
                icon={filter === "all" ? LayoutGrid : CATEGORY_META[filter].icon}
                active={filter !== "all"}
                label={filter === "all" ? t("mine.filter.type") : t(CATEGORY_META[filter].labelKey)}
                onClick={() => {
                  haptic();
                  setPicker(true);
                }}
              />
            </div>
          )}
          <section>
            <div className="mb-2.5 flex items-baseline gap-2 px-1">
              <h2 className="min-w-0 flex-1 text-[17px] leading-6 font-bold tracking-[-0.01em] text-app-ink">
                {t("appr.waitingYou")}{" "}
                <span className="text-[15px] font-semibold text-app-ink-3 tabular-nums">
                  {list.length}
                </span>
              </h2>
              {bulkGroup && (
                <button
                  type="button"
                  onClick={() => {
                    haptic();
                    setBulk(bulkGroup);
                  }}
                  className="app-press -my-1 rounded-full px-1 py-1 text-[15px] font-semibold text-app-magenta"
                >
                  {t("appr.approveAll")}
                </button>
              )}
            </div>
            <ListGroup
              footer={list.some((i) => SIMPLE.has(i.category)) ? t("appr.swipeHint") : undefined}
            >
              {list.map((item) => (
                <SwipeToApprove
                  key={item.id}
                  enabled={SIMPLE.has(item.category)}
                  label={t("appr.swipeApprove")}
                  onCommit={() => swipeApprove(item)}
                >
                  <ApprovalRow item={item} />
                </SwipeToApprove>
              ))}
            </ListGroup>
          </section>

          <BottomSheet open={picker} onOpenChange={setPicker} title={t("mine.filter.sheet")}>
            <div className="-mx-2 flex flex-col gap-1">
              <SheetOption
                leading={<IllustratedTile name="all" size={40} />}
                title={t("mine.filter.allTypes")}
                selected={filter === "all"}
                trailing={
                  <span className="text-[15px] text-app-ink-3 tabular-nums">
                    {actionable.length}
                  </span>
                }
                onClick={() => {
                  setFilter("all");
                  setPicker(false);
                }}
              />
              {groups.map((g) => (
                <SheetOption
                  key={g.cat}
                  leading={<IllustratedTile name={CATEGORY_META[g.cat].art} size={40} />}
                  title={t(CATEGORY_META[g.cat].labelKey)}
                  selected={filter === g.cat}
                  trailing={
                    <span className="text-[15px] text-app-ink-3 tabular-nums">
                      {g.items.length}
                    </span>
                  }
                  onClick={() => {
                    setFilter(g.cat);
                    setPicker(false);
                  }}
                />
              ))}
            </div>
          </BottomSheet>
        </>
      )}

      {data.inProgress.length > 0 && active === "all" && <InProgress items={data.inProgress} />}

      {data.decided.length > 0 && active === "all" && (
        <ListGroup title={t("appr.decided")}>
          {data.decided.slice(0, embedded ? 4 : 8).map((d) => {
            const e = employeeById(d.item.employeeId);
            if (!e) return null;
            return (
              <ListRow
                key={d.item.id}
                leading={<Avatar employee={e} size={44} />}
                title={e.fullName}
                subtitle={`${shortWhat(d.item, t, f)}, ${ago(d.actedAt, t, f)}`}
                trailing={<RequestStatusPill status={d.decision} />}
                chevron={false}
                to={approvalPath(d.item)}
              />
            );
          })}
        </ListGroup>
      )}

      <BulkSheet
        group={bulk}
        pending={bulkRun.pending}
        onOpenChange={(o) => !o && setBulk(null)}
        onConfirm={async () => {
          if (!bulk) return;
          try {
            const n = await bulkRun.run(bulk.items.map((i) => i.id));
            setBulk(null);
            setBulkDone(n);
          } catch (e) {
            appToast.error((e as Error).message);
          }
        }}
      />
      {bulkDone !== null && (
        <SuccessScreen
          title={t("appr.bulkDone", { n: bulkDone })}
          message={t("appr.bulkDoneBody")}
          primary={{ label: t("common.done"), onClick: () => setBulkDone(null) }}
        />
      )}
    </div>
  );
}

function ApprovalRow({ item }: { item: InboxItem }) {
  const { t } = useT();
  const f = useFmt();
  const e = employeeById(item.employeeId);
  if (!e) return null;
  const line = describeItem(item, t, f);
  return (
    <AppLink
      to={approvalPath(item)}
      draggable={false}
      className="app-press-row relative flex min-h-[72px] w-full items-center gap-3.5 bg-app-surface px-4 py-3 outline-none focus-visible:bg-app-sunken"
    >
      <Avatar employee={e} size={44} />
      <span className="min-w-0 flex-1">
        <span className="flex items-baseline gap-2">
          <span className="min-w-0 flex-1 truncate text-[16px] leading-[22px] font-semibold tracking-[-0.01em] text-app-ink">
            {e.fullName}
          </span>
          <span className="shrink-0 text-[13px] font-medium text-app-ink-3">
            {ago(item.submittedAt, t, f)}
          </span>
        </span>
        <span className="mt-0.5 block truncate text-app-subhead font-medium text-app-ink">
          {line.title}
        </span>
        <span className="block truncate text-app-subhead text-app-ink-2">{line.subtitle}</span>
      </span>
    </AppLink>
  );
}

function InProgress({ items }: { items: InboxItem[] }) {
  const { t } = useT();
  const f = useFmt();
  const [all, setAll] = useState(false);
  const list = all ? items : items.slice(0, 4);
  return (
    <section>
      <ListGroup title={t("appr.inProgress")} footer={t("appr.inProgressFoot")}>
        {list.map((item) => {
          const e = employeeById(item.employeeId);
          const who = employeeById(item.steps.find((s) => s.status === "waiting")?.approverId);
          if (!e) return null;
          return (
            <ListRow
              key={item.id}
              leading={<Avatar employee={e} size={44} />}
              title={e.fullName}
              subtitle={shortWhat(item, t, f)}
              meta={
                <LiveStatus>
                  {who ? t("status.waitingFor", { name: who.fullName }) : t("status.pending")}
                </LiveStatus>
              }
              to={approvalPath(item)}
            />
          );
        })}
        {items.length > 4 && (
          <button
            type="button"
            onClick={() => setAll((a) => !a)}
            className="app-press-row relative flex h-[52px] w-full items-center justify-center text-[15px] font-semibold text-app-magenta"
          >
            {all ? t("common.close") : `${t("common.seeAll")} (${items.length})`}
          </button>
        )}
      </ListGroup>
    </section>
  );
}

function BulkSheet({
  group,
  pending,
  onOpenChange,
  onConfirm,
}: {
  group: { cat: InboxCategory; items: InboxItem[] } | null;
  pending: boolean;
  onOpenChange: (o: boolean) => void;
  onConfirm: () => void;
}) {
  const { t } = useT();
  const f = useFmt();
  const [last, setLast] = useState(group);
  if (group && group !== last) setLast(group);
  const g = group ?? last;
  if (!g) return null;
  const m = CATEGORY_META[g.cat];
  const total = g.cat === "Overtime" ? g.items.reduce((s, i) => s + (i.amount ?? 0), 0) : 0;
  return (
    <BottomSheet
      open={!!group}
      onOpenChange={onOpenChange}
      art={m.art}
      title={t("appr.bulkTitle", { n: g.items.length, what: t(m.labelKey).toLowerCase() })}
      description={t("appr.bulkBody")}
      footer={
        <div className="flex flex-col gap-2">
          <PillButton block loading={pending} onClick={onConfirm}>
            {t("appr.bulkAction", { n: g.items.length })}
          </PillButton>
          <PillButton block variant="secondary" onClick={() => onOpenChange(false)}>
            {t("common.cancel")}
          </PillButton>
        </div>
      }
    >
      <div className="mt-3 overflow-hidden rounded-[20px] bg-app-sunken/70">
        {g.items.map((item, i) => {
          const e = employeeById(item.employeeId);
          if (!e) return null;
          return (
            <div
              key={item.id}
              className={cn(
                "flex items-center gap-3 px-3.5 py-3",
                i > 0 && "border-t border-app-line",
              )}
            >
              <Avatar employee={e} size={36} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-[15px] font-semibold text-app-ink">{e.fullName}</p>
                <p className="truncate text-app-footnote text-app-ink-2">{askLine(item, t, f)}</p>
              </div>
            </div>
          );
        })}
      </div>
      {total > 0 && (
        <div className="mt-3 flex items-center justify-between px-1">
          <span className="text-app-subhead text-app-ink-2">{t("appr.bulkTotal")}</span>
          <span className="text-[16px] font-bold text-app-ink tabular-nums">{f.money(total)}</span>
        </div>
      )}
    </BottomSheet>
  );
}

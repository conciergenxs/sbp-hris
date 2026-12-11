import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { ListChecks, Plus } from "lucide-react";
import { cn } from "@/lib/app/cn";
import { useApi, invalidate } from "@/lib/use-api";
import { useT } from "@/lib/app/i18n";
import { useFmt } from "@/lib/app/format";
import { useMe } from "@/lib/app/session";
import { day, daysBetween } from "@/mocks/dates";
import { employeeById } from "@/mocks/data/employees";
import {
  ACTIVE,
  taskOverview,
  type Task,
  type TaskOverview,
  type TaskStatus,
} from "@/lib/api/app-tasks";
import {
  EmptyState,
  Header,
  ListRow,
  PillButton,
  Screen,
  ScreenBody,
  SegmentedPills,
  Skeleton,
  SkeletonList,
  haptic,
} from "@/components/mobile";
import { IllustratedTile } from "@/components/mobile/illustrated-icons";
import { HistoryGroup, HistoryPanel, LoadError, PlumCard } from "@/components/mobile/requests";
import { StatusMark } from "@/components/mobile/tasks/status-mark";

/**
 * Tugas, laid out like Talenta's Task: where my work stands on the plum card
 * (counts per status, tap one to filter), then the list by due date, then
 * make a new one from the footer.
 */
export const Route = createFileRoute("/app/tugas/")({ component: Tasks });

const STATUSES: TaskStatus[] = ["todo", "progress", "review", "done"];

function Tasks() {
  const me = useMe();
  const { t } = useT();
  const navigate = useNavigate();
  const q = useApi(() => taskOverview(me.id), [me.id]);
  const [tab, setTab] = useState<"mine" | "given">("mine");
  const [filter, setFilter] = useState<TaskStatus | null>(null);

  return (
    <Screen
      header={<Header large title={t("screen.tugas")} backTo="/app" />}
      onRefresh={async () => {
        invalidate();
        await q.reload();
      }}
      footer={
        <PillButton block icon={Plus} onClick={() => navigate({ to: "/app/tugas/baru" })}>
          {t("task.create")}
        </PillButton>
      }
    >
      <ScreenBody>
        {q.error && !q.data ? (
          <LoadError onRetry={q.reload} />
        ) : !q.data ? (
          <>
            <Skeleton className="h-[230px] rounded-app-card" />
            <SkeletonList rows={4} />
          </>
        ) : (
          <>
            <TaskCard
              ov={q.data}
              filter={tab === "mine" ? filter : null}
              onFilter={(s) => {
                haptic();
                setTab("mine");
                setFilter((f) => (f === s ? null : s));
              }}
            />
            <HistoryPanel>
              {q.data.given.length > 0 && (
                <SegmentedPills
                  tone="surface"
                  value={tab}
                  onChange={(v) => {
                    haptic();
                    setTab(v);
                  }}
                  options={[
                    { value: "mine", label: t("task.tab.mine") },
                    { value: "given", label: t("task.tab.given"), badge: q.data.given.length },
                  ]}
                />
              )}
              {tab === "mine" ? (
                <TaskList
                  list={q.data.mine}
                  filter={filter}
                  onClear={() => setFilter(null)}
                  mode="mine"
                />
              ) : (
                <TaskList list={q.data.given} filter={null} mode="given" />
              )}
            </HistoryPanel>
          </>
        )}
      </ScreenBody>
    </Screen>
  );
}

// ── Summary card ──────────────────────────────────────────────────────────

function TaskCard({
  ov,
  filter,
  onFilter,
}: {
  ov: TaskOverview;
  filter: TaskStatus | null;
  onFilter: (s: TaskStatus) => void;
}) {
  const { t } = useT();
  const active = ACTIVE.reduce((n, s) => n + ov.counts[s], 0);
  const line = [
    ov.overdue ? t("task.card.overdue", { n: ov.overdue }) : "",
    ov.dueToday ? t("task.card.today", { n: ov.dueToday }) : "",
  ]
    .filter(Boolean)
    .join(", ");
  return (
    <PlumCard>
      <div className="flex items-center gap-3.5 px-5 pt-5 pb-4">
        <IllustratedTile name="task" size={50} />
        <div className="min-w-0 flex-1">
          <p className="text-[14px] leading-[18px] font-semibold text-white/75">
            {t("task.card.label")}
          </p>
          <p className="truncate text-[28px] leading-9 font-[750] tracking-[-0.04em] text-white tabular-nums">
            {t("task.card.count", { n: active })}
          </p>
          <p
            className={cn(
              "truncate text-[13.5px] leading-[18px]",
              ov.overdue ? "font-semibold text-[#ffb4b4]" : "text-white/70",
            )}
          >
            {line || t("task.card.clear")}
          </p>
        </div>
      </div>
      {/* Counts per status; tap one to show only those below. */}
      <div className="mx-3 mb-3 grid grid-cols-4 gap-1 rounded-[18px] bg-white/12 p-1">
        {STATUSES.map((s) => (
          <button
            key={s}
            type="button"
            aria-pressed={filter === s}
            onClick={() => onFilter(s)}
            className={cn(
              "app-press min-w-0 rounded-[14px] px-2 py-2.5 text-left outline-none transition-colors duration-200",
              filter === s ? "bg-white text-app-plum" : "text-white",
            )}
          >
            <span
              className={cn(
                "block truncate text-[12.5px] font-semibold",
                filter === s ? "text-app-plum/75" : "text-white/75",
              )}
            >
              {t(`task.short.${s}`)}
            </span>
            <span className="mt-0.5 block text-[22px] leading-7 font-[750] tracking-[-0.03em] tabular-nums">
              {ov.counts[s]}
            </span>
          </button>
        ))}
      </div>
    </PlumCard>
  );
}

// ── List ──────────────────────────────────────────────────────────────────

function bucketOf(t: Task): string {
  if (!t.dueDate) return "noDue";
  const d = daysBetween(day(0), t.dueDate);
  if (d < 0) return "overdue";
  if (d === 0) return "today";
  if (d <= 7) return "week";
  return "later";
}

function TaskList({
  list,
  filter,
  onClear,
  mode,
}: {
  list: Task[];
  filter: TaskStatus | null;
  onClear?: () => void;
  mode: "mine" | "given";
}) {
  const { t } = useT();
  const shown = filter ? list.filter((x) => x.status === filter) : list;
  const active = shown.filter((x) => x.status !== "done");
  const done = shown
    .filter((x) => x.status === "done")
    .sort((a, b) => b.history.at(-1)!.at.localeCompare(a.history.at(-1)!.at));

  if (!list.length)
    return (
      <EmptyState
        icon={ListChecks}
        tone="slate"
        title={t("task.emptyTitle")}
        body={mode === "mine" ? t("task.emptyBody") : t("task.emptyGiven")}
        className="py-8"
      />
    );

  const buckets = ["overdue", "today", "week", "later", "noDue"]
    .map((k) => [k, active.filter((x) => bucketOf(x) === k)] as const)
    .filter(([, rows]) => rows.length);

  return (
    <>
      <div className="flex items-baseline justify-between gap-3">
        <p className="text-[16px] font-bold text-app-ink">
          {filter ? t(`task.st.${filter}`) : t("task.list")}{" "}
          <span className="font-semibold text-app-ink-3">· {shown.length}</span>
        </p>
        {filter && onClear && (
          <button
            type="button"
            onClick={onClear}
            className="app-press text-[15px] font-semibold text-app-magenta outline-none"
          >
            {t("task.all")}
          </button>
        )}
      </div>
      {!shown.length && (
        <p className="py-6 text-center text-app-callout text-app-ink-2">{t("task.emptyFilter")}</p>
      )}
      {buckets.map(([k, rows]) => (
        <HistoryGroup key={k} title={t(`task.g.${k}`)}>
          {rows.map((x) => (
            <TaskRow key={x.id} task={x} mode={mode} />
          ))}
        </HistoryGroup>
      ))}
      {done.length > 0 && (
        <HistoryGroup title={t("task.st.done")}>
          {done.map((x) => (
            <TaskRow key={x.id} task={x} mode={mode} />
          ))}
        </HistoryGroup>
      )}
    </>
  );
}

function TaskRow({ task: x, mode }: { task: Task; mode: "mine" | "given" }) {
  const { t } = useT();
  const f = useFmt();
  const other = employeeById(mode === "mine" ? x.creatorId : x.assigneeId);
  const who =
    mode === "given"
      ? t("task.to", { name: other?.firstName ?? "" })
      : x.creatorId !== x.assigneeId
        ? t("task.from", { name: other?.firstName ?? "" })
        : (x.project ?? "");
  const late = x.status !== "done" && x.dueDate && x.dueDate < day(0);
  const due = !x.dueDate
    ? ""
    : late
      ? t("task.late", { n: daysBetween(x.dueDate, day(0)) })
      : x.dueDate === day(0)
        ? t("task.dueToday")
        : t("task.due", { date: f.dayMonth(x.dueDate) });
  const showDue = x.status !== "done" && !!due;
  return (
    <ListRow
      leading={<StatusMark status={x.status} />}
      title={
        <span
          className={cn(
            x.status === "done" && "text-app-ink-2 line-through decoration-app-ink-3/50",
          )}
        >
          {x.title}
        </span>
      }
      subtitle={
        <>
          {who}
          {who && showDue && " · "}
          {showDue && <span className={cn(late && "font-semibold text-app-danger")}>{due}</span>}
        </>
      }
      to={`/app/tugas/${x.id}`}
    />
  );
}

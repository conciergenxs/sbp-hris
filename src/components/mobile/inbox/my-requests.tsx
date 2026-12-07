/**
 * Kotak masuk › Pengajuan saya: every request I raised, across types. Filter
 * by type (a sheet) and status (chips). In-flight requests first, then the
 * rest by month. Each row opens the request detail with its timeline.
 */
import { useMemo, useState } from "react";
import { ChevronDown, ClipboardList, LayoutGrid, Plus } from "lucide-react";
import { cn } from "@/lib/app/cn";
import { useT } from "@/lib/app/i18n";
import { useFmt } from "@/lib/app/format";
import { CATEGORY_META } from "@/lib/app/requests";
import { waitingOn } from "@/lib/api/app";
import type { InboxCategory, InboxItem, InboxStatus } from "@/mocks/inbox";
import {
  BottomSheet,
  EmptyState,
  ListGroup,
  ListRow,
  LiveStatus,
  PillButton,
  SheetOption,
  SkeletonList,
  haptic,
} from "@/components/mobile";
import { describeItem } from "@/components/mobile/inbox/describe";

type StatusFilter = "all" | InboxStatus;

export function requestPath(item: Pick<InboxItem, "id">) {
  return `/app/kotak-masuk/${encodeURIComponent(item.id)}`;
}

export function MyRequests({
  data,
  error,
  onRetry,
  onNew,
}: {
  data: InboxItem[] | undefined;
  error: Error | null;
  onRetry: () => void;
  onNew: () => void;
}) {
  const { t } = useT();
  const f = useFmt();
  const [type, setType] = useState<InboxCategory | "all">("all");
  const [status, setStatus] = useState<StatusFilter>("all");
  const [picker, setPicker] = useState(false);

  const types = useMemo(() => {
    const m = new Map<InboxCategory, number>();
    for (const i of data ?? []) m.set(i.category, (m.get(i.category) ?? 0) + 1);
    return [...m];
  }, [data]);

  if (error && !data)
    return (
      <EmptyState
        icon={ClipboardList}
        title={t("common.loadFailed")}
        action={
          <PillButton variant="secondary" size="md" onClick={onRetry}>
            {t("common.retry")}
          </PillButton>
        }
      />
    );
  if (!data)
    return (
      <div className="flex flex-col gap-7">
        <SkeletonList rows={3} />
        <SkeletonList rows={3} />
      </div>
    );
  if (!data.length)
    return (
      <EmptyState
        icon={ClipboardList}
        tone="blue"
        title={t("inbox.empty.mine")}
        body={t("inbox.empty.mineBody")}
        action={
          <PillButton size="md" icon={Plus} onClick={onNew}>
            {t("inbox.empty.mineAction")}
          </PillButton>
        }
      />
    );

  const byType = type === "all" ? data : data.filter((i) => i.category === type);
  const count = (s: InboxStatus) => byType.filter((i) => i.status === s).length;
  const list = status === "all" ? byType : byType.filter((i) => i.status === status);
  const statuses: StatusFilter[] = ["all", "pending", "approved", "rejected"];
  if (byType.some((i) => i.status === "cancelled")) statuses.push("cancelled");

  // In flight first, then the rest by month submitted.
  const groups: { key: string; title: string; items: InboxItem[] }[] = [];
  const pending = list.filter((i) => i.status === "pending");
  if (pending.length)
    groups.push({ key: "pending", title: t("mine.group.inProgress"), items: pending });
  for (const i of list.filter((x) => x.status !== "pending")) {
    const key = i.submittedAt.slice(0, 7);
    let g = groups.find((x) => x.key === key);
    if (!g) groups.push((g = { key, title: f.month(key), items: [] }));
    g.items.push(i);
  }

  const TypeIcon = type === "all" ? LayoutGrid : CATEGORY_META[type].icon;

  return (
    <div className="flex flex-col gap-7">
      <div className="app-no-scrollbar -mx-5 -mb-2 flex gap-2 overflow-x-auto px-5">
        <button
          type="button"
          onClick={() => {
            haptic();
            setPicker(true);
          }}
          className={cn(
            "app-press inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full pr-3 pl-3 text-[14px] font-semibold whitespace-nowrap",
            type === "all"
              ? "bg-app-surface text-app-ink shadow-app-card"
              : "bg-app-plum text-white",
          )}
        >
          <TypeIcon size={15} strokeWidth={2.3} />
          {type === "all" ? t("mine.filter.type") : t(CATEGORY_META[type].labelKey)}
          <ChevronDown size={15} strokeWidth={2.4} className="opacity-70" />
        </button>
        <span aria-hidden className="my-2 w-px shrink-0 bg-app-line" />
        {statuses.map((s) => {
          const active = status === s;
          const n = s === "all" ? byType.length : count(s);
          return (
            <button
              key={s}
              type="button"
              aria-pressed={active}
              onClick={() => {
                haptic();
                setStatus(s);
              }}
              className={cn(
                "app-press inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-[14px] font-semibold whitespace-nowrap transition-colors",
                active ? "bg-app-ink text-white" : "bg-app-surface text-app-ink shadow-app-card",
              )}
            >
              {t(`mine.filter.${s}`)}
              <span className={cn("tabular-nums", active ? "text-white/60" : "text-app-ink-3")}>
                {n}
              </span>
            </button>
          );
        })}
      </div>

      {groups.length === 0 ? (
        <EmptyState
          icon={ClipboardList}
          title={t("inbox.empty.filtered")}
          body={t("inbox.empty.filteredBody")}
          className="py-6"
          action={
            <PillButton
              variant="secondary"
              size="md"
              onClick={() => {
                setType("all");
                setStatus("all");
              }}
            >
              {t("inbox.empty.reset")}
            </PillButton>
          }
        />
      ) : (
        groups.map((g) => (
          <ListGroup key={g.key} title={g.title}>
            {g.items.map((item) => (
              <MyRequestRow key={item.id} item={item} />
            ))}
          </ListGroup>
        ))
      )}

      <BottomSheet open={picker} onOpenChange={setPicker} title={t("mine.filter.sheet")}>
        <div className="-mx-2 flex flex-col gap-1">
          <SheetOption
            icon={LayoutGrid}
            tone="slate"
            title={t("mine.filter.allTypes")}
            selected={type === "all"}
            trailing={
              <span className="text-[15px] text-app-ink-3 tabular-nums">{data.length}</span>
            }
            onClick={() => {
              setType("all");
              setPicker(false);
            }}
          />
          {types.map(([cat, n]) => {
            const m = CATEGORY_META[cat];
            return (
              <SheetOption
                key={cat}
                icon={m.icon}
                tone={m.tone}
                title={t(m.labelKey)}
                selected={type === cat}
                trailing={<span className="text-[15px] text-app-ink-3 tabular-nums">{n}</span>}
                onClick={() => {
                  setType(cat);
                  setPicker(false);
                }}
              />
            );
          })}
        </div>
      </BottomSheet>
    </div>
  );
}

function MyRequestRow({ item }: { item: InboxItem }) {
  const { t } = useT();
  const f = useFmt();
  const m = CATEGORY_META[item.category];
  const line = describeItem(item, t, f);
  const who = waitingOn(item);
  const decidedAt = [...item.steps].reverse().find((s) => s.actedAt)?.actedAt;
  const meta =
    item.status === "pending" ? (
      <LiveStatus>
        {who ? t("status.waitingFor", { name: who.fullName }) : t("status.pending")}
      </LiveStatus>
    ) : item.status === "rejected" ? (
      <LiveStatus tone="danger">
        {t("status.rejected")}
        {decidedAt ? `, ${f.dayMonth(decidedAt)}` : ""}
      </LiveStatus>
    ) : item.status === "cancelled" ? (
      <span className="text-app-ink-3">{t("status.cancelled")}</span>
    ) : (
      <span className="font-medium text-app-ink-2">
        {t("status.approved")}
        {decidedAt ? `, ${f.dayMonth(decidedAt)}` : ""}
      </span>
    );
  return (
    <ListRow
      icon={m.icon}
      tone={m.tone}
      title={line.title}
      subtitle={line.subtitle}
      meta={meta}
      to={requestPath(item)}
    />
  );
}

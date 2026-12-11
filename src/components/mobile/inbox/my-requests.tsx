/**
 * Kotak masuk › Pengajuan saya: every request I raised, across types. Filter
 * by type (a sheet) and status (chips). In-flight requests first, then the
 * rest by month. Each row opens the request detail with its timeline.
 */
import { useMemo, useState } from "react";
import {
  ChevronDown,
  ClipboardList,
  LayoutGrid,
  ListFilter,
  Plus,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/app/cn";
import { useT } from "@/lib/app/i18n";
import { useFmt } from "@/lib/app/format";
import { CATEGORY_META } from "@/lib/app/requests";
import { IllustratedTile } from "@/components/mobile/illustrated-icons";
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
  const [picker, setPicker] = useState<"type" | "status" | null>(null);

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
      {/* Two dropdowns side by side: type and status, each opening a short sheet. */}
      <div className="-mb-2 grid grid-cols-2 gap-2">
        <FilterButton
          icon={TypeIcon}
          active={type !== "all"}
          label={type === "all" ? t("mine.filter.type") : t(CATEGORY_META[type].labelKey)}
          onClick={() => {
            haptic();
            setPicker("type");
          }}
        />
        <FilterButton
          icon={ListFilter}
          active={status !== "all"}
          label={status === "all" ? t("mine.filter.status") : t(`mine.filter.${status}`)}
          onClick={() => {
            haptic();
            setPicker("status");
          }}
        />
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

      <BottomSheet
        open={picker === "status"}
        onOpenChange={(o) => !o && setPicker(null)}
        title={t("mine.filter.statusSheet")}
      >
        <div className="-mx-2 flex flex-col gap-1">
          {statuses.map((s) => (
            <SheetOption
              key={s}
              title={s === "all" ? t("mine.filter.allStatus") : t(`mine.filter.${s}`)}
              selected={status === s}
              trailing={
                <span className="text-[15px] text-app-ink-3 tabular-nums">
                  {s === "all" ? byType.length : count(s)}
                </span>
              }
              onClick={() => {
                setStatus(s);
                setPicker(null);
              }}
            />
          ))}
        </div>
      </BottomSheet>

      <BottomSheet
        open={picker === "type"}
        onOpenChange={(o) => !o && setPicker(null)}
        title={t("mine.filter.sheet")}
      >
        <div className="-mx-2 flex flex-col gap-1">
          <SheetOption
            leading={<IllustratedTile name="all" size={40} />}
            title={t("mine.filter.allTypes")}
            selected={type === "all"}
            trailing={
              <span className="text-[15px] text-app-ink-3 tabular-nums">{data.length}</span>
            }
            onClick={() => {
              setType("all");
              setPicker(null);
            }}
          />
          {types.map(([cat, n]) => {
            const m = CATEGORY_META[cat];
            return (
              <SheetOption
                key={cat}
                leading={<IllustratedTile name={m.art} size={40} />}
                title={t(m.labelKey)}
                selected={type === cat}
                trailing={<span className="text-[15px] text-app-ink-3 tabular-nums">{n}</span>}
                onClick={() => {
                  setType(cat);
                  setPicker(null);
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
  const decidedAt = [...item.steps].reverse().find((s) => s.actedAt)?.actedAt;
  // "Sedang diproses" already says it is waiting; decided rows say how it ended.
  const meta =
    item.status === "pending" ? undefined : item.status === "rejected" ? (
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
      leading={<IllustratedTile name={m.art} size={40} />}
      title={line.title}
      subtitle={line.subtitle}
      meta={meta}
      chevron={false}
      to={requestPath(item)}
    />
  );
}

export function FilterButton({
  icon: Icon,
  label,
  active,
  onClick,
}: {
  icon: LucideIcon;
  label: string;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "app-press flex h-11 min-w-0 items-center gap-2 rounded-full px-4 text-[14.5px] font-semibold outline-none transition-colors",
        active ? "bg-app-magenta text-white" : "bg-app-surface text-app-ink shadow-app-card",
      )}
    >
      <Icon size={16} strokeWidth={2.3} className="shrink-0" />
      <span className="min-w-0 flex-1 truncate text-left">{label}</span>
      <ChevronDown size={16} strokeWidth={2.4} className="shrink-0 opacity-70" />
    </button>
  );
}

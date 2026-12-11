/**
 * Bits shared by the Kasbon screens and the assigned-overtime claim form:
 * the labelled form section, the expense lines without a total row (the
 * total sits on the plum summary), and the tile per category.
 */
import type { ReactNode } from "react";
import { Plus, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/app/cn";
import { useT } from "@/lib/app/i18n";
import { useFmt } from "@/lib/app/format";
import type { ExpenseLine } from "@/lib/api/app-requests";
import { IconTile } from "@/components/mobile/icon-tile";
import { EXPENSE_ICON, slug } from "@/components/mobile/requests/meta";

/** A labelled block of a form; the id is where a failed submit scrolls to. */
export function FormSection({
  id,
  label,
  hint,
  aside,
  error,
  children,
}: {
  id?: string;
  label: string;
  /** A quiet line under the label. */
  hint?: string;
  /** A figure on the right of the label, e.g. a total. */
  aside?: string;
  error?: string | null;
  children: ReactNode;
}) {
  return (
    <section id={id} className="flex scroll-mt-24 flex-col gap-2.5">
      <div className="px-1">
        <div className="flex items-baseline justify-between gap-3">
          <p className="min-w-0 text-[15px] font-semibold text-app-ink">{label}</p>
          {aside && (
            <span className="shrink-0 rounded-full whitespace-nowrap bg-app-magenta-tint px-2.5 py-0.5 text-[14px] font-bold text-app-magenta tabular-nums">
              {aside}
            </span>
          )}
        </div>
        {hint && <p className="mt-0.5 text-app-footnote text-app-ink-2">{hint}</p>}
      </div>
      {children}
      {error && (
        <p role="alert" className="px-1 text-app-footnote font-medium text-app-danger">
          {error}
        </p>
      )}
    </section>
  );
}

/** Expense lines to tap and edit, with an add row; `trailing` adds a receipt button. */
export function ExpenseLines({
  lines,
  onEdit,
  onAdd,
  addLabel,
  invalid,
  trailing,
}: {
  lines: ExpenseLine[];
  onEdit: (i: number) => void;
  onAdd: () => void;
  addLabel: string;
  invalid?: boolean;
  trailing?: (i: number) => ReactNode;
}) {
  const { t } = useT();
  const f = useFmt();
  return (
    <div
      className={cn(
        "overflow-hidden rounded-app-card bg-app-surface shadow-app-card",
        invalid && "ring-[1.5px] ring-app-danger/60",
      )}
    >
      {lines.map((l, i) => (
        <div key={i} className="flex items-center gap-3 border-b border-app-line px-4 py-3">
          <button
            type="button"
            onClick={() => onEdit(i)}
            className="app-press flex min-w-0 flex-1 items-center gap-3 text-left outline-none"
          >
            <IconTile icon={EXPENSE_ICON[l.type] ?? Plus} tone="amber" />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[15px] font-semibold text-app-ink">
                {l.description || t(`ca.type.${slug(l.type)}`)}
              </span>
              <span className="block truncate text-app-footnote text-app-ink-2">
                {t(`ca.type.${slug(l.type)}`)}
              </span>
            </span>
            <span className="shrink-0 text-[15px] font-bold text-app-ink tabular-nums">
              {f.money(l.amount)}
            </span>
          </button>
          {trailing?.(i)}
        </div>
      ))}
      <button
        type="button"
        onClick={onAdd}
        className="app-press-row flex min-h-[60px] w-full items-center gap-3 px-4 text-left text-[15px] font-semibold text-app-magenta outline-none"
      >
        <span className="flex h-10 w-10 items-center justify-center rounded-[12px] border-[1.5px] border-dashed border-app-magenta/40">
          <Plus size={20} strokeWidth={2.4} />
        </span>
        {addLabel}
      </button>
    </div>
  );
}

/** Settle-by chip on the plum card: white, amber when close, red when late. */
export function DueChip({ days }: { days: number }) {
  const { t } = useT();
  return (
    <span
      className={cn(
        "shrink-0 rounded-full px-2.5 py-1 text-[13px] font-bold",
        days < 0
          ? "bg-[#ff8a80]/22 text-[#ffc2bb]"
          : days <= 2
            ? "bg-app-amber/22 text-app-amber"
            : "bg-white/16 text-white",
      )}
    >
      {days < 0
        ? t("ca.overdueBy", { n: -days })
        : days === 0
          ? t("ca.dueToday")
          : t("ca.dueIn", { n: days })}
    </span>
  );
}

/** Who decides and what happens after, as a short line of steps. */
export function FlowList({ steps }: { steps: { lead: ReactNode; title: string; sub: string }[] }) {
  return (
    <ol className="rounded-app-card bg-app-surface px-4 py-2 shadow-app-card">
      {steps.map((s, i) => (
        <li key={i} className="relative flex gap-3.5 py-2.5">
          {i < steps.length - 1 && (
            <span
              aria-hidden
              className="absolute top-[52px] bottom-[-6px] left-[17px] w-0.5 rounded-full bg-app-line"
            />
          )}
          <span className="relative shrink-0">{s.lead}</span>
          <span className="min-w-0 flex-1 pt-0.5">
            <span className="block text-[15px] leading-5 font-semibold text-app-ink">
              {s.title}
            </span>
            <span className="block text-app-footnote text-app-ink-2">{s.sub}</span>
          </span>
        </li>
      ))}
    </ol>
  );
}

export function FlowIcon({ icon: Icon }: { icon: LucideIcon }) {
  return (
    <span className="flex h-9 w-9 items-center justify-center rounded-full bg-app-plum-tint text-app-plum">
      <Icon size={17} strokeWidth={2.2} />
    </span>
  );
}

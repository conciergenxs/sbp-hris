/**
 * The filter bar over a request history (Talenta's "period" and "filter"):
 * a period button that fills the row, a round filter button, and their
 * sheets. The period is one month or a run of months.
 */
import { useState, type ReactNode } from "react";
import {
  CalendarDays,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  SlidersHorizontal,
} from "lucide-react";
import { cn } from "@/lib/app/cn";
import { useT } from "@/lib/app/i18n";
import { useFmt, type Fmt } from "@/lib/app/format";
import { todayYmd } from "@/lib/api/app-requests";
import { BottomSheet, SheetOption } from "@/components/mobile/bottom-sheet";
import { PillButton } from "@/components/mobile/pill-button";

import { IllustratedTile, type IllustratedKey } from "@/components/mobile/illustrated-icons";

/** A month or a run of months, as inclusive `YYYY-MM` keys; null is all time. */
export type Period = { from: string; to: string } | null;
type T = ReturnType<typeof useT>["t"];

/**
 * The white sheet the history sits on: rounded top corners, full width,
 * running to the bottom of the screen (under the footer button).
 */
export function HistoryPanel({
  noFooter,
  className,
  children,
}: {
  /** The screen has no footer button (detail screens): less room at the bottom. */
  noFooter?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section
      className={cn(
        "app-panel -mx-5 flex min-h-[78dvh] flex-col gap-5 rounded-t-[28px] bg-app-surface px-5 pt-5 shadow-[0_-1px_0_rgb(42_13_39/0.04),0_-8px_24px_-12px_rgb(42_13_39/0.12)]",
        noFooter
          ? "-mb-[calc(var(--app-sab)+28px)] pb-[calc(var(--app-sab)+40px)]"
          : "-mb-[calc(var(--app-sab)+104px)] pb-[calc(var(--app-sab)+120px)]",
        className,
      )}
    >
      {children}
    </section>
  );
}

/** One month (or bucket) of the history: a quiet label, then flat rows. */
export function HistoryGroup({
  title,
  footer,
  children,
}: {
  title?: ReactNode;
  footer?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div>
      {title && <p className="mb-1 px-1 text-[13px] font-semibold text-app-ink-3">{title}</p>}
      <div className="-mx-4 [&>*+*]:before:absolute [&>*+*]:before:top-0 [&>*+*]:before:right-4 [&>*+*]:before:left-[70px] [&>*+*]:before:h-px [&>*+*]:before:bg-app-line [&>*+*]:before:content-['']">
        {children}
      </div>
      {footer && <p className="mt-1 px-1 text-app-footnote text-app-ink-2">{footer}</p>}
    </div>
  );
}

/** Whether a `YYYY-MM-DD` date falls in the period. */
export function inPeriod(p: Period, date: string) {
  const k = date.slice(0, 7);
  return !p || (k >= p.from && k <= p.to);
}

export function HistoryFilters<S extends string>({
  months,
  period = null,
  onPeriod,
  label,
  typeTitle,
  types,
  type,
  onType,
  statuses,
  status,
  onStatus,
}: {
  /** Months that have a request, dotted in the picker. */
  months?: Set<string>;
  period?: Period;
  /** Leave out when the period is picked elsewhere (Lembur's card): `label` shows instead. */
  onPeriod?: (p: Period) => void;
  label?: ReactNode;
  typeTitle: string;
  types: { value: string; label: string; art: IllustratedKey }[];
  type: string | "all";
  onType: (v: string | "all") => void;
  statuses: { value: S; label: string }[];
  status: S | "all";
  onStatus: (v: S | "all") => void;
}) {
  const { t } = useT();
  const f = useFmt();
  const [sheet, setSheet] = useState<"period" | "filter" | null>(null);
  const [nonce, setNonce] = useState(0);
  const filtered = type !== "all" || status !== "all";
  const check = (on: boolean) =>
    on ? <Check size={22} strokeWidth={2.6} className="shrink-0 text-app-magenta" /> : null;

  return (
    <>
      <div className="flex items-center gap-2">
        {onPeriod ? (
          <button
            type="button"
            onClick={() => {
              setNonce((n) => n + 1);
              setSheet("period");
            }}
            className="app-press flex h-11 min-w-0 flex-1 items-center gap-2.5 rounded-full bg-app-sunken px-4 text-[15px] font-semibold text-app-ink outline-none"
          >
            <CalendarDays size={18} className="shrink-0 text-app-ink-2" />
            <span className="flex-1 truncate text-left">{periodLabel(period, f, t)}</span>
            <ChevronDown size={18} className="shrink-0 text-app-ink-3" />
          </button>
        ) : (
          <div className="min-w-0 flex-1 px-1">{label}</div>
        )}
        <button
          type="button"
          aria-label={t("req.filt.label")}
          onClick={() => setSheet("filter")}
          className={cn(
            "app-press relative flex h-11 w-11 shrink-0 items-center justify-center rounded-full outline-none",
            filtered ? "bg-app-magenta text-white" : "bg-app-sunken text-app-ink",
          )}
        >
          <SlidersHorizontal size={18} />
        </button>
      </div>

      {onPeriod && (
        <PeriodSheet
          open={sheet === "period"}
          onClose={() => setSheet(null)}
          nonce={nonce}
          period={period}
          months={months ?? new Set()}
          onApply={onPeriod}
        />
      )}

      <BottomSheet
        open={sheet === "filter"}
        onOpenChange={(o) => !o && setSheet(null)}
        title={t("req.filt.title")}
        footer={
          <div className="flex gap-2">
            <PillButton
              variant="secondary"
              className="flex-1"
              disabled={!filtered}
              onClick={() => {
                onType("all");
                onStatus("all");
              }}
            >
              {t("req.filt.reset")}
            </PillButton>
            <PillButton className="flex-1" onClick={() => setSheet(null)}>
              {t("req.filt.done")}
            </PillButton>
          </div>
        }
      >
        <p className="mb-1 px-1 text-[14px] font-semibold text-app-ink-2">{typeTitle}</p>
        <div className="-mx-2 flex flex-col gap-0.5">
          <SheetOption
            leading={<IllustratedTile name="all" size={40} />}
            title={t("req.filt.allTypes")}
            selected={type === "all"}
            trailing={check(type === "all")}
            onClick={() => onType("all")}
          />
          {types.map((o) => (
            <SheetOption
              key={o.value}
              leading={<IllustratedTile name={o.art} size={40} />}
              title={o.label}
              selected={type === o.value}
              trailing={check(type === o.value)}
              onClick={() => onType(o.value)}
            />
          ))}
        </div>
        <p className="mt-4 mb-1 px-1 text-[14px] font-semibold text-app-ink-2">
          {t("req.filt.status")}
        </p>
        <div className="-mx-2 flex flex-col gap-0.5">
          <SheetOption
            title={t("req.filt.allStatus")}
            selected={status === "all"}
            trailing={check(status === "all")}
            onClick={() => onStatus("all")}
          />
          {statuses.map((o) => (
            <SheetOption
              key={o.value}
              title={o.label}
              selected={status === o.value}
              trailing={check(status === o.value)}
              onClick={() => onStatus(o.value)}
            />
          ))}
        </div>
      </BottomSheet>
    </>
  );
}

/** The period picker in its sheet; bump `nonce` on open to start from `period`. */
export function PeriodSheet({
  open,
  onClose,
  nonce,
  period,
  months,
  onApply,
}: {
  open: boolean;
  onClose: () => void;
  nonce: number;
  period: Period;
  months: Set<string>;
  onApply: (p: Period) => void;
}) {
  const { t } = useT();
  return (
    <BottomSheet open={open} onOpenChange={(o) => !o && onClose()} title={t("req.period.title")}>
      <PeriodPicker
        key={nonce}
        initial={period}
        marked={months}
        onApply={(p) => {
          onApply(p);
          onClose();
        }}
      />
    </BottomSheet>
  );
}

const monthKey = (y: number, m: number) => `${y}-${String(m).padStart(2, "0")}`;

/** "Semua waktu", "Juni 2026", "2026", "Jun – Sep 2026", "Nov 2025 – Feb 2026". */
export function periodLabel(p: Period, f: Fmt, t: T) {
  if (!p) return t("req.period.all");
  if (p.from === p.to) return f.month(p.from);
  const [fy, fm] = p.from.split("-").map(Number) as [number, number];
  const [ty, tm] = p.to.split("-").map(Number) as [number, number];
  const ms = f.monthsShort;
  if (fy === ty) return fm === 1 && tm === 12 ? String(fy) : `${ms[fm - 1]} – ${ms[tm - 1]} ${fy}`;
  return `${ms[fm - 1]} ${fy} – ${ms[tm - 1]} ${ty}`;
}

/**
 * Quick ranges on top, then a year of months: the first tap picks one month,
 * a second tap stretches it into a range.
 */
export function PeriodPicker({
  initial,
  marked,
  onApply,
}: {
  initial: Period;
  /** Months that have leave, marked with a dot. */
  marked: Set<string>;
  onApply: (p: Period) => void;
}) {
  const { t } = useT();
  const f = useFmt();
  const now = todayYmd().slice(0, 7);
  const thisYear = Number(now.slice(0, 4));
  const years = [...marked].map((k) => Number(k.slice(0, 4)));
  // A few years back and one ahead (approved leave can sit next year).
  const minYear = Math.min(thisYear - 4, ...years);
  const maxYear = Math.max(thisYear + 1, ...years);
  const [draft, setDraft] = useState<Period>(initial);
  const [anchor, setAnchor] = useState<string | null>(null);
  const [year, setYear] = useState(initial ? Number(initial.to.slice(0, 4)) : thisYear);

  const tap = (k: string) => {
    if (anchor) {
      const [from, to] = [anchor, k].sort() as [string, string];
      setDraft({ from, to });
      setAnchor(null);
    } else {
      setDraft({ from: k, to: k });
      setAnchor(k);
    }
  };

  return (
    <div className="flex flex-col">
      <div className="flex items-center justify-between">
        <button
          type="button"
          aria-label={t("req.period.prev")}
          disabled={year <= minYear}
          onClick={() => setYear((y) => y - 1)}
          className="app-press flex h-10 w-10 items-center justify-center rounded-full bg-app-sunken text-app-ink outline-none disabled:opacity-35"
        >
          <ChevronLeft size={20} />
        </button>
        <span className="text-[17px] font-bold text-app-ink tabular-nums">{year}</span>
        <button
          type="button"
          aria-label={t("req.period.next")}
          disabled={year >= maxYear}
          onClick={() => setYear((y) => y + 1)}
          className="app-press flex h-10 w-10 items-center justify-center rounded-full bg-app-sunken text-app-ink outline-none disabled:opacity-35"
        >
          <ChevronRight size={20} />
        </button>
      </div>

      <div className="mt-2 grid grid-cols-4 gap-1.5">
        {f.monthsShort.map((label, i) => {
          const k = monthKey(year, i + 1);
          const end = !!draft && (k === draft.from || k === draft.to);
          const inside = !!draft && k > draft.from && k < draft.to;
          return (
            <button
              key={k}
              type="button"
              aria-pressed={end || inside}
              onClick={() => tap(k)}
              className={cn(
                "app-press relative flex h-12 flex-col items-center justify-center rounded-[14px] text-[15px] font-semibold outline-none",
                end
                  ? "bg-app-magenta text-white"
                  : inside
                    ? "bg-app-magenta-tint text-app-magenta"
                    : "text-app-ink",
                k === now && !end && "ring-1 ring-app-line ring-inset",
              )}
            >
              {label}
              {marked.has(k) && (
                <span
                  className={cn(
                    "absolute bottom-1.5 h-1 w-1 rounded-full",
                    end ? "bg-white/80" : "bg-app-magenta/60",
                  )}
                />
              )}
            </button>
          );
        })}
      </div>

      <div className="mt-5 flex gap-2">
        <PillButton
          variant="secondary"
          className="flex-1"
          disabled={!draft}
          onClick={() => {
            setDraft(null);
            setAnchor(null);
          }}
        >
          {t("req.filt.reset")}
        </PillButton>
        <PillButton className="flex-1" onClick={() => onApply(draft)}>
          {t("req.period.apply")}
        </PillButton>
      </div>
    </div>
  );
}

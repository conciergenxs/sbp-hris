/**
 * Small building blocks shared by the Ajukan screens: the detail summary
 * card, the load-error card, confirmation sheets, filter chips, the step
 * header of guided forms, meters and the review card.
 */
import { useEffect, useRef, useState, type ReactNode } from "react";
import { AlertCircle, ChevronRight, Info, RotateCw, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/app/cn";
import { useT } from "@/lib/app/i18n";
import { AppLink } from "@/components/mobile/app-link";
import { BottomSheet } from "@/components/mobile/bottom-sheet";
import { PillButton } from "@/components/mobile/pill-button";
import { IconTile, type TileTone } from "@/components/mobile/icon-tile";
import { IllustratedTile, type IllustratedKey } from "@/components/mobile/illustrated-icons";
import { haptic } from "@/components/mobile/haptics";

// ── Detail summary card ───────────────────────────────────────────────────

/**
 * Top of every detail screen: icon tile and status, the title, the key
 * figure in big type with its unit, and one line of context.
 */
export function SummaryCard({
  icon,
  art,
  tone,
  plum,
  status,
  eyebrow,
  title,
  value,
  unit,
  caption,
  children,
}: {
  icon?: LucideIcon;
  /** Illustrated tile instead of the line icon. */
  art?: IllustratedKey;
  tone?: TileTone;
  /** On the plum backdrop (detail screens of Cuti, Lembur, Reimburse). */
  plum?: boolean;
  status?: ReactNode;
  eyebrow?: ReactNode;
  title: ReactNode;
  value?: ReactNode;
  unit?: ReactNode;
  caption?: ReactNode;
  children?: ReactNode;
}) {
  const body = (
    <>
      <div className="flex items-center justify-between gap-3">
        {art ? (
          <IllustratedTile name={art} size={52} />
        ) : (
          icon && <IconTile icon={icon} tone={tone ?? "plum"} size="lg" />
        )}
        {status}
      </div>
      {eyebrow && (
        <p
          className={cn(
            "mt-4 text-app-subhead font-medium",
            plum ? "text-white/75" : "text-app-ink-2",
          )}
        >
          {eyebrow}
        </p>
      )}
      <h2
        className={cn(
          "text-app-title2",
          plum ? "text-white" : "text-app-ink",
          eyebrow ? "mt-0.5" : "mt-4",
        )}
      >
        {title}
      </h2>
      {value !== undefined && (
        <p className="mt-3 flex items-baseline gap-1.5">
          <span
            className={cn(
              "text-[40px] leading-[44px] font-[750] tracking-[-0.045em] tabular-nums",
              plum ? "text-white" : "text-app-ink",
            )}
          >
            {value}
          </span>
          {unit && (
            <span
              className={cn("text-[16px] font-semibold", plum ? "text-white/75" : "text-app-ink-2")}
            >
              {unit}
            </span>
          )}
        </p>
      )}
      {caption && (
        <p className={cn("mt-1.5 text-app-subhead", plum ? "text-white/75" : "text-app-ink-2")}>
          {caption}
        </p>
      )}
      {children}
    </>
  );
  if (plum) return <PlumCard className="p-5">{body}</PlumCard>;
  return (
    <section className="relative overflow-hidden rounded-app-card bg-app-surface p-5 shadow-app-card">
      {body}
    </section>
  );
}

// ── Load error ────────────────────────────────────────────────────────────

export function LoadError({ onRetry, className }: { onRetry: () => void; className?: string }) {
  const { t } = useT();
  return (
    <div
      role="alert"
      className={cn(
        "flex items-center gap-3.5 rounded-app-card bg-app-surface p-4 shadow-app-card",
        className,
      )}
    >
      <IconTile icon={AlertCircle} tone="rose" />
      <p className="min-w-0 flex-1 text-app-callout font-semibold text-app-ink">
        {t("common.loadFailed")}
      </p>
      <PillButton size="sm" variant="secondary" icon={RotateCw} onClick={onRetry}>
        {t("common.retry")}
      </PillButton>
    </div>
  );
}

// ── Confirmation sheet ────────────────────────────────────────────────────

export function ConfirmSheet({
  open,
  onOpenChange,
  icon,
  tone = "rose",
  title,
  description,
  confirmLabel,
  onConfirm,
  loading,
  destructive = true,
  children,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  icon: LucideIcon;
  tone?: TileTone;
  title: ReactNode;
  description?: ReactNode;
  confirmLabel: string;
  onConfirm: () => void;
  loading?: boolean;
  destructive?: boolean;
  children?: ReactNode;
}) {
  const { t } = useT();
  return (
    <BottomSheet
      open={open}
      onOpenChange={onOpenChange}
      icon={icon}
      tone={tone}
      title={title}
      description={description}
      footer={
        <div className="flex flex-col gap-2">
          <PillButton
            block
            variant={destructive ? "destructive" : "primary"}
            loading={loading}
            onClick={onConfirm}
          >
            {confirmLabel}
          </PillButton>
          <PillButton block variant="ghost" onClick={() => onOpenChange(false)}>
            {t("req.keep")}
          </PillButton>
        </div>
      }
    >
      {children}
    </BottomSheet>
  );
}

// ── Filter chips ──────────────────────────────────────────────────────────

export function FilterChips<V extends string>({
  options,
  value,
  onChange,
  className,
}: {
  options: { value: V; label: string; count?: number }[];
  value: V;
  onChange: (v: V) => void;
  className?: string;
}) {
  return (
    <div
      role="tablist"
      className={cn("app-no-scrollbar -mx-5 flex gap-2 overflow-x-auto px-5 py-0.5", className)}
    >
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            role="tab"
            aria-selected={on}
            onClick={() => {
              haptic();
              onChange(o.value);
            }}
            className={cn(
              "app-press flex h-10 shrink-0 items-center gap-1.5 rounded-full px-4 text-[14px] font-semibold whitespace-nowrap outline-none focus-visible:ring-4 focus-visible:ring-app-magenta/20",
              on
                ? "bg-app-plum-night text-white shadow-[0_6px_14px_-8px_rgb(42_13_39/0.7)]"
                : "bg-app-surface text-app-ink-2 shadow-app-card",
            )}
          >
            {o.label}
            {o.count !== undefined && o.count > 0 && (
              <span className={cn("tabular-nums", on ? "text-white/60" : "text-app-ink-3")}>
                {o.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

// ── Choice pills (in forms: Pagi / Siang, categories) ────────────────────

export function ChoicePills<V extends string>({
  options,
  value,
  onChange,
  className,
  wrap,
}: {
  options: { value: V; label: string; icon?: LucideIcon }[];
  value: V | null;
  onChange: (v: V) => void;
  className?: string;
  wrap?: boolean;
}) {
  return (
    <div
      role="radiogroup"
      className={cn(
        "flex gap-2",
        wrap ? "flex-wrap" : "app-no-scrollbar -mx-5 overflow-x-auto px-5 py-0.5",
        className,
      )}
    >
      {options.map((o) => {
        const on = o.value === value;
        const Icon = o.icon;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => {
              haptic();
              onChange(o.value);
            }}
            className={cn(
              "app-press flex h-11 shrink-0 items-center gap-2 rounded-full border px-4 text-[15px] font-semibold whitespace-nowrap outline-none focus-visible:ring-4 focus-visible:ring-app-magenta/20",
              on
                ? "border-app-magenta bg-app-magenta-tint text-app-magenta"
                : "border-app-line bg-app-surface text-app-ink",
            )}
          >
            {Icon && <Icon size={18} strokeWidth={2.2} />}
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

// ── Guided form steps ─────────────────────────────────────────────────────

/** Segmented progress for a guided form ("Langkah 2 dari 4"). */
export function StepProgress({
  step,
  total,
  title,
  subtitle,
}: {
  step: number;
  total: number;
  title: string;
  subtitle?: ReactNode;
}) {
  const { t } = useT();
  return (
    <div className="px-1">
      <div className="flex gap-1.5" aria-hidden>
        {Array.from({ length: total }, (_, i) => (
          <span key={i} className="h-1 flex-1 overflow-hidden rounded-full bg-app-ink/8">
            <span
              className={cn(
                "block h-full rounded-full bg-app-magenta transition-transform duration-500 ease-app-spring",
                i < step ? "translate-x-0" : "-translate-x-full",
              )}
              style={{ transformOrigin: "left" }}
            />
          </span>
        ))}
      </div>
      <p className="mt-4 text-app-footnote font-semibold text-app-ink-3">
        {t("req.step", { n: step, total })}
      </p>
      <h2 className="mt-0.5 text-app-title1 text-app-ink">{title}</h2>
      {subtitle && <p className="mt-1.5 text-app-callout text-app-ink-2">{subtitle}</p>}
    </div>
  );
}

/** Re-runs a gentle slide-in when `stepKey` changes (direction-aware). */
export function StepPane({
  stepKey,
  dir,
  children,
}: {
  stepKey: string | number;
  dir: 1 | -1;
  children: ReactNode;
}) {
  return (
    <div
      key={stepKey}
      className={cn(
        "flex flex-col gap-7",
        dir > 0 ? "animate-[app-step-in_380ms_var(--ease-app-out)_both]" : "animate-app-fade",
      )}
    >
      <style>{`@keyframes app-step-in{from{opacity:0;transform:translateX(28px)}to{opacity:1;transform:none}}@media (prefers-reduced-motion: reduce){@keyframes app-step-in{from{opacity:0}to{opacity:1}}}`}</style>
      {children}
    </div>
  );
}

// ── Meter ─────────────────────────────────────────────────────────────────

/** A slim stacked bar: used (solid), pending (striped), free (track). */
export function Meter({
  used,
  pending = 0,
  total,
  tone = "plum",
  className,
  onDark,
}: {
  used: number;
  pending?: number;
  total: number;
  tone?: "plum" | "green" | "blue" | "violet" | "amber" | "slate";
  className?: string;
  onDark?: boolean;
}) {
  const pct = (n: number) => `${Math.max(0, Math.min(100, total > 0 ? (n / total) * 100 : 0))}%`;
  const fill = {
    plum: "bg-app-plum",
    green: "bg-[#12805c]",
    blue: "bg-[#2a5db0]",
    violet: "bg-[#5a3ec2]",
    amber: "bg-[#d79a00]",
    slate: "bg-[#5d4f5b]",
  }[tone];
  return (
    <div
      aria-hidden
      className={cn(
        "flex h-2 w-full overflow-hidden rounded-full",
        onDark ? "bg-white/14" : "bg-app-sunken",
        className,
      )}
    >
      <span
        className={cn(
          "h-full transition-[width] duration-700 ease-app-out",
          onDark ? "bg-white" : fill,
        )}
        style={{ width: pct(used) }}
      />
      {pending > 0 && (
        <span
          className={cn(
            "h-full transition-[width] duration-700 ease-app-out",
            onDark
              ? "bg-[repeating-linear-gradient(135deg,rgb(255_255_255/0.6)_0_3px,rgb(255_255_255/0.25)_3px_6px)]"
              : "bg-[repeating-linear-gradient(135deg,rgb(163_95_0/0.55)_0_3px,rgb(163_95_0/0.2)_3px_6px)]",
          )}
          style={{ width: pct(pending) }}
        />
      )}
    </div>
  );
}

// ── Review card ───────────────────────────────────────────────────────────

/** A white card of label/value lines for review steps and success screens. */
export function ReviewCard({
  rows,
  className,
}: {
  rows: { label: ReactNode; value: ReactNode }[];
  className?: string;
}) {
  return (
    <dl
      className={cn(
        "overflow-hidden rounded-app-card bg-app-surface shadow-app-card [&>div+div]:border-t [&>div+div]:border-app-line",
        className,
      )}
    >
      {rows.map((r, i) => (
        <div key={i} className="flex items-start justify-between gap-4 px-4 py-3.5">
          <dt className="shrink-0 text-[15px] text-app-ink-2">{r.label}</dt>
          <dd className="min-w-0 text-right text-[15px] font-semibold break-words text-app-ink">
            {r.value}
          </dd>
        </div>
      ))}
    </dl>
  );
}

/** Soft info note (plum tint) with an icon, for guidance inside forms. */
export function Note({
  icon: Icon,
  tone = "plum",
  children,
  action,
  className,
}: {
  icon: LucideIcon;
  tone?: "plum" | "warning" | "info" | "danger" | "success";
  children: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex items-start gap-3 rounded-[20px] px-4 py-3.5",
        tone === "plum" && "bg-app-plum-tint text-app-plum",
        tone === "warning" && "bg-app-warning-tint text-app-warning",
        tone === "info" && "bg-app-info-tint text-app-info",
        tone === "danger" && "bg-app-danger-tint text-app-danger",
        tone === "success" && "bg-app-success-tint text-app-success",
        className,
      )}
    >
      <Icon size={20} strokeWidth={2.2} className="mt-px shrink-0" />
      <div className="min-w-0 flex-1 text-app-subhead font-medium text-app-ink">{children}</div>
      {action}
    </div>
  );
}

// ── Documents ─────────────────────────────────────────────────────────────

/** A full-screen-ish sheet showing a receipt photo taken in the app. */
export function PhotoSheet({
  photo,
  onOpenChange,
}: {
  photo: { name: string; url: string; type: string } | null;
  onOpenChange: (o: boolean) => void;
}) {
  return (
    <BottomSheet open={!!photo} onOpenChange={onOpenChange} title={photo?.name}>
      {photo &&
        (photo.type.startsWith("image/") ? (
          <img
            src={photo.url}
            alt={photo.name}
            className="max-h-[60vh] w-full rounded-[20px] bg-app-plum-night object-contain"
          />
        ) : (
          <iframe title={photo.name} src={photo.url} className="h-[60vh] w-full rounded-[20px]" />
        ))}
    </BottomSheet>
  );
}

// ── Info tip ──────────────────────────────────────────────────────────────

/**
 * A small (i) after a label that opens a short explanation in a bubble
 * under it; a tap anywhere else closes it.
 */
export function InfoTip({
  label,
  onDark,
  children,
}: {
  label: string;
  onDark?: boolean;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, [open]);
  return (
    <span ref={ref} className="relative inline-flex align-middle">
      <button
        type="button"
        aria-label={label}
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className={cn(
          "app-press -m-1.5 flex h-7 w-7 items-center justify-center rounded-full outline-none",
          onDark ? "text-white/70" : "text-app-ink-3",
        )}
      >
        <Info size={15} strokeWidth={2.2} />
      </button>
      {open && (
        <span
          role="tooltip"
          className="absolute top-full -right-3 z-40 mt-2 w-[250px] rounded-[14px] bg-app-ink px-3.5 py-2.5 text-[13px] leading-[18px] font-medium text-white shadow-[0_10px_30px_-8px_rgb(42_13_39/0.45)]"
        >
          <span className="absolute -top-1 right-[17px] h-2.5 w-2.5 rotate-45 rounded-[2px] bg-app-ink" />
          <span className="relative">{children}</span>
        </span>
      )}
    </span>
  );
}

// ── Plum summary card ─────────────────────────────────────────────────────

/** Same backdrop as Beranda's "Gajian berikutnya" card. */
const PLUM_BG = [
  "radial-gradient(90% 120% at 100% 0%, rgb(236 74 166 / 0.55) 0%, transparent 60%)",
  "radial-gradient(80% 100% at 0% 100%, rgb(255 181 71 / 0.25) 0%, transparent 60%)",
  "linear-gradient(135deg, #7a2f75, #4a1745)",
].join(",");

/**
 * The summary card at the top of Cuti, Reimburse and Lembur: the plum
 * payday backdrop with the SBP mark, white text on it.
 */
export function PlumCard({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <section
      className={cn(
        "relative isolate overflow-hidden rounded-app-card text-white shadow-[0_18px_34px_-20px_rgb(101_39_97/0.9)]",
        className,
      )}
      style={{ background: PLUM_BG }}
    >
      <img
        src="/brand/sbp-mark.png"
        alt=""
        aria-hidden
        className="pointer-events-none absolute -top-8 -right-7 -z-10 w-[130px] rotate-[-8deg] opacity-[0.12] mix-blend-screen"
      />
      {children}
    </section>
  );
}

/** A legend dot for the meter on a plum card: solid (used) or hatched (waiting). */
export function PlumDot({ hatched }: { hatched?: boolean }) {
  return (
    <span
      className={cn(
        "h-2 w-2 shrink-0 rounded-full",
        hatched
          ? "bg-[repeating-linear-gradient(135deg,rgb(255_255_255/0.8)_0_2px,rgb(255_255_255/0.3)_2px_4px)]"
          : "bg-white",
      )}
    />
  );
}

/** The way out of a plum card ("Saldo cuti lain", "Lembur ditugaskan"): a frosted row. */
export function PlumLink({
  to,
  leading,
  title,
  subtitle,
  badge,
}: {
  to: string;
  leading: ReactNode;
  title: ReactNode;
  subtitle: ReactNode;
  badge?: ReactNode;
}) {
  return (
    <AppLink
      to={to}
      className="app-press mx-3 mb-3 flex min-h-[64px] items-center gap-3.5 rounded-[18px] bg-white/12 px-4 py-2.5 outline-none backdrop-blur-sm focus-visible:ring-2 focus-visible:ring-white/60"
    >
      {leading}
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] leading-5 font-semibold text-white">{title}</span>
        <span className="block truncate text-[13.5px] text-white/70">{subtitle}</span>
      </span>
      {badge}
      <ChevronRight size={20} className="shrink-0 text-white/60" />
    </AppLink>
  );
}

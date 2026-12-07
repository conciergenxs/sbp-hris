/** Small building blocks shared by the money and profile screens. */
import { useMemo, useState, type ReactNode } from "react";
import { ChevronDown, Info, RotateCw, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/app/cn";
import { useT } from "@/lib/app/i18n";
import { encodeQr, qrPath } from "@/mocks/time/qr";
import { IconTile, type TileTone } from "@/components/mobile/icon-tile";
import { PillButton } from "@/components/mobile/pill-button";
import { StatusPill } from "@/components/mobile/status-pill";
import { haptic } from "@/components/mobile/haptics";

/** A white card whose body folds open (payslip groups). */
export function Collapsible({
  icon,
  tone,
  title,
  subtitle,
  value,
  defaultOpen = false,
  children,
}: {
  icon: LucideIcon;
  tone: TileTone;
  title: ReactNode;
  subtitle?: ReactNode;
  value?: ReactNode;
  defaultOpen?: boolean;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <section className="overflow-hidden rounded-app-card bg-app-surface shadow-app-card">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => {
          haptic();
          setOpen((o) => !o);
        }}
        className="app-press-row flex min-h-[68px] w-full items-center gap-3.5 px-4 py-3 text-left outline-none focus-visible:bg-app-sunken"
      >
        <IconTile icon={icon} tone={tone} size="md" />
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline gap-3">
            <span className="min-w-0 flex-1 truncate text-[16px] leading-[22px] font-semibold text-app-ink">
              {title}
            </span>
            {value !== undefined && (
              <span className="shrink-0 text-[16px] leading-[22px] font-bold text-app-ink tabular-nums">
                {value}
              </span>
            )}
          </span>
          {subtitle && (
            <span className="mt-0.5 block truncate text-app-subhead text-app-ink-2">
              {subtitle}
            </span>
          )}
        </span>
        <ChevronDown
          size={18}
          strokeWidth={2.4}
          className={cn(
            "-mr-1 shrink-0 text-app-ink-3 transition-transform duration-300 ease-app-spring",
            open && "rotate-180",
          )}
        />
      </button>
      <div
        className={cn(
          "grid transition-[grid-template-rows] duration-[380ms] ease-app-spring",
          open ? "grid-rows-[1fr]" : "grid-rows-[0fr]",
        )}
      >
        <div className="min-h-0 overflow-hidden">
          <div className="mx-4 border-t border-dashed border-app-line pt-2 pb-3">{children}</div>
        </div>
      </div>
    </section>
  );
}

/** A label/amount line inside a Collapsible. */
export function AmountLine({
  label,
  hint,
  amount,
  negative,
  strong,
}: {
  label: ReactNode;
  hint?: ReactNode;
  amount: ReactNode;
  negative?: boolean;
  strong?: boolean;
}) {
  return (
    <div className="flex items-start justify-between gap-4 py-2.5">
      <div className="min-w-0">
        <p
          className={cn(
            "text-[15px] leading-[21px]",
            strong ? "font-bold text-app-ink" : "text-app-ink-2",
          )}
        >
          {label}
        </p>
        {hint && <p className="mt-0.5 text-app-footnote text-app-ink-3">{hint}</p>}
      </div>
      <p
        className={cn(
          "shrink-0 text-[15px] leading-[21px] tabular-nums",
          strong ? "font-bold text-app-ink" : "font-semibold text-app-ink",
          negative && !strong && "text-app-ink-2",
        )}
      >
        {amount}
      </p>
    </div>
  );
}

/** "Menunggu persetujuan HR" chip on a field with a pending change. */
export function PendingChip({ label }: { label?: string }) {
  const { t } = useT();
  return (
    <StatusPill tone="pending" live className="h-6 px-2 text-[12px]">
      {label ?? t("profile.pendingHr")}
    </StatusPill>
  );
}

/** Soft note on the canvas: an icon and one or two sentences. */
export function Note({
  icon: Icon = Info,
  tone = "plum",
  children,
  className,
}: {
  icon?: LucideIcon;
  tone?: "plum" | "warning" | "info" | "success";
  children: ReactNode;
  className?: string;
}) {
  const tones = {
    plum: "bg-app-plum-tint text-app-plum",
    warning: "bg-app-warning-tint text-app-warning",
    info: "bg-app-info-tint text-app-info",
    success: "bg-app-success-tint text-app-success",
  };
  return (
    <div
      className={cn(
        "flex items-start gap-3 rounded-[20px] px-4 py-3.5 text-app-subhead",
        tones[tone],
        className,
      )}
    >
      <Icon size={18} strokeWidth={2.2} className="mt-px shrink-0" />
      <div className="min-w-0 flex-1 font-medium text-app-ink">{children}</div>
    </div>
  );
}

/** "Gagal memuat. Coba lagi." card with a retry button. */
export function LoadError({ onRetry }: { onRetry: () => void }) {
  const { t } = useT();
  return (
    <div className="flex flex-col items-center gap-3 rounded-app-card bg-app-surface px-6 py-8 text-center shadow-app-card">
      <p className="text-app-callout text-app-ink-2">{t("common.loadFailed")}</p>
      <PillButton size="sm" variant="secondary" icon={RotateCw} onClick={onRetry}>
        {t("common.retry")}
      </PillButton>
    </div>
  );
}

/** A QR code drawn as SVG. */
export function Qr({ value, size = 180 }: { value: string; size?: number }) {
  const { d, n } = useMemo(() => {
    const q = encodeQr(value);
    return { d: qrPath(q, 0), n: q.size };
  }, [value]);
  return (
    <svg
      viewBox={`0 0 ${n} ${n}`}
      width={size}
      height={size}
      shapeRendering="crispEdges"
      role="img"
      aria-label={value}
    >
      <path d={d} fill="#1e1220" />
    </svg>
  );
}

/** A centered big number with a small unit under a label (stat strips). */
export function Stat({
  value,
  label,
  tone,
}: {
  value: ReactNode;
  label: ReactNode;
  tone?: string;
}) {
  return (
    <div className="flex min-w-0 flex-1 flex-col items-center py-3">
      <span
        className={cn(
          "text-[24px] leading-8 font-[750] tracking-[-0.03em] tabular-nums",
          tone ?? "text-app-ink",
        )}
      >
        {value}
      </span>
      <span className="mt-0.5 text-center text-[13px] leading-4 font-semibold text-app-ink-2">
        {label}
      </span>
    </div>
  );
}

/** Row of Stat cells with hairline dividers. */
export function StatStrip({ children }: { children: ReactNode }) {
  return (
    <div className="flex rounded-app-card bg-app-surface px-2 py-1 shadow-app-card [&>*+*]:relative [&>*+*]:before:absolute [&>*+*]:before:top-4 [&>*+*]:before:bottom-4 [&>*+*]:before:left-0 [&>*+*]:before:w-px [&>*+*]:before:bg-app-line">
      {children}
    </div>
  );
}

/** Reprimand status chip: Aktif, Kedaluwarsa, Dibatalkan. */
export function SpStatus({ status }: { status: "Active" | "Expired" | "Cancelled" }) {
  const { t } = useT();
  return (
    <StatusPill tone={status === "Active" ? "danger" : "neutral"}>
      {t(`sp.status.${status}`)}
    </StatusPill>
  );
}

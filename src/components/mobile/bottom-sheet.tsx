import { useRef, useState, type ReactNode, type PointerEvent as RPointerEvent } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { type LucideIcon } from "lucide-react";
import { cn } from "@/lib/app/cn";
import { useT } from "@/lib/app/i18n";
import { useAppViewport } from "@/components/mobile/device";
import { IconTile, type TileTone } from "@/components/mobile/icon-tile";
import { IllustratedTile, type IllustratedKey } from "@/components/mobile/illustrated-icons";

/**
 * Bottom sheet: a floating card inset from the screen edges, its corners
 * following the phone's, with a grabber on top. Drag down, tap outside or
 * press Escape to close; there is no close button. Forms, pickers,
 * confirmations and request pickers all live in sheets.
 *
 * - `icon` + `title` gives the centred "detail" header (big tile, title,
 *   description).
 * - Without `icon` the title (and description) are centred too.
 * - `footer` is pinned to the bottom (put the one PillButton there).
 * - A sheet with its own header in `children` (no `title`) passes `label`,
 *   the name screen readers announce for it.
 */
export function BottomSheet({
  open,
  onOpenChange,
  title,
  description,
  icon,
  tone = "plum",
  art,
  footer,
  children,
  className,
  bodyClassName,
  descriptionClassName,
  label,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title?: ReactNode;
  /** Accessible name when the sheet draws its own header (no `title`). */
  label?: string;
  description?: ReactNode;
  icon?: LucideIcon;
  tone?: TileTone;
  /** Full-colour icon for the centred header, in place of `icon`. */
  art?: IllustratedKey;
  footer?: ReactNode;
  children?: ReactNode;
  className?: string;
  bodyClassName?: string;
  /** Extra classes for the description, e.g. a wider measure for a text-only sheet. */
  descriptionClassName?: string;
}) {
  const { container } = useAppViewport();
  const { t } = useT();
  const sheetRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const drag = useRef<{ y: number; t: number; active: boolean; fromHandle: boolean } | null>(null);
  const [dragged, setDragged] = useState(false);

  const setY = (y: number, animate: boolean) => {
    const el = sheetRef.current;
    if (!el) return;
    el.style.transition = animate ? "transform 380ms cubic-bezier(0.32,0.72,0,1)" : "none";
    el.style.transform = y ? `translateY(${y}px)` : "";
  };

  const onPointerDown = (e: RPointerEvent<HTMLDivElement>) => {
    const fromHandle = !!(e.target as HTMLElement).closest("[data-sheet-handle]");
    if (e.pointerType === "mouse" && !fromHandle) return;
    if ((e.target as HTMLElement).closest("input,textarea,select,[data-no-drag]")) return;
    drag.current = { y: e.clientY, t: performance.now(), active: false, fromHandle };
  };

  const onPointerMove = (e: RPointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d) return;
    const dy = e.clientY - d.y;
    if (!d.active) {
      const atTop = (bodyRef.current?.scrollTop ?? 0) <= 0;
      if (dy > 6 && (d.fromHandle || atTop)) {
        d.active = true;
        (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      } else if (Math.abs(dy) > 6) {
        drag.current = null;
        return;
      } else return;
    }
    setY(Math.max(0, dy), false);
  };

  const onPointerUp = (e: RPointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    drag.current = null;
    if (!d?.active) return;
    const dy = Math.max(0, e.clientY - d.y);
    const v = dy / Math.max(1, performance.now() - d.t);
    const h = sheetRef.current?.offsetHeight ?? 400;
    if (dy > h * 0.28 || v > 0.6) {
      setDragged(true);
      setY(h + 40, true);
      window.setTimeout(() => onOpenChange(false), 200);
    } else setY(0, true);
  };

  const handleOpenChange = (o: boolean) => {
    if (o) {
      setDragged(false);
      setY(0, false);
    }
    onOpenChange(o);
  };

  return (
    <Dialog.Root open={open} onOpenChange={handleOpenChange}>
      <Dialog.Portal container={container}>
        <Dialog.Overlay className="app-overlay absolute inset-0 z-[60] bg-[#1a0718]/35 backdrop-blur-[3px]" />
        <Dialog.Content
          ref={sheetRef}
          data-dragged={dragged || undefined}
          aria-describedby={undefined}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          onOpenAutoFocus={(e) => e.preventDefault()}
          className={cn(
            "app-sheet sbp-app absolute inset-x-2 bottom-2 z-[61] flex max-h-[calc(100%-var(--app-sat)-16px)] flex-col overflow-hidden rounded-[38px] bg-app-surface shadow-[0_24px_60px_-20px_rgb(42_13_39/0.45)] outline-none",
            className,
          )}
        >
          <div
            data-sheet-handle
            className="flex shrink-0 cursor-grab justify-center pt-3 pb-2 active:cursor-grabbing"
          >
            <span className="h-[5px] w-10 rounded-full bg-app-ink/12" />
          </div>

          {icon || art ? (
            <div
              data-sheet-handle
              className="flex shrink-0 flex-col items-center px-7 pt-4 pb-3 text-center"
            >
              {art ? (
                <IllustratedTile name={art} size={72} />
              ) : (
                icon && <IconTile icon={icon} tone={tone} size="xl" />
              )}
              <Dialog.Title className="mt-5 text-[19px] leading-6 font-bold tracking-[-0.015em] text-app-ink">
                {title}
              </Dialog.Title>
              {description && (
                <Dialog.Description
                  className={cn(
                    "mt-2 max-w-[300px] text-[15px] leading-[22px] text-app-ink-2",
                    descriptionClassName,
                  )}
                >
                  {description}
                </Dialog.Description>
              )}
            </div>
          ) : title ? (
            <div
              data-sheet-handle
              className="flex shrink-0 flex-col items-center px-7 pt-2 pb-4 text-center"
            >
              <Dialog.Title className="text-[19px] leading-6 font-bold tracking-[-0.015em] text-app-ink">
                {title}
              </Dialog.Title>
              {description && (
                <Dialog.Description
                  className={cn(
                    "mt-1.5 max-w-[300px] text-[15px] leading-[22px] text-app-ink-2",
                    descriptionClassName,
                  )}
                >
                  {description}
                </Dialog.Description>
              )}
            </div>
          ) : (
            <Dialog.Title className="sr-only">{label ?? t("common.options")}</Dialog.Title>
          )}

          <div
            ref={bodyRef}
            className={cn(
              "app-no-scrollbar min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-4",
              !footer && "pb-[calc(max(var(--app-sab)_-_8px,0px)_+_20px)]",
              bodyClassName,
            )}
          >
            {children}
          </div>

          {footer && (
            <div className="flex shrink-0 flex-col gap-2.5 px-5 pt-3 pb-[calc(max(var(--app-sab)_-_8px,0px)_+_18px)]">
              {footer}
            </div>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

/** A choice row inside a sheet (request types, select options, actions). */
export function SheetOption({
  icon,
  leading,
  tone,
  title,
  hint,
  selected,
  onClick,
  trailing,
}: {
  icon?: LucideIcon;
  /** Custom leading element (e.g. an Avatar) instead of an icon tile. */
  leading?: ReactNode;
  tone?: TileTone;
  title: ReactNode;
  hint?: ReactNode;
  selected?: boolean;
  onClick: () => void;
  trailing?: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      className={cn(
        "app-press flex min-h-[64px] w-full items-center gap-3.5 rounded-[18px] px-3 py-2.5 text-left outline-none",
        "active:bg-app-sunken focus-visible:bg-app-sunken",
        selected && "bg-app-magenta-tint",
      )}
    >
      {leading ?? (icon && <IconTile icon={icon} tone={tone} size="md" />)}
      <span className="min-w-0 flex-1">
        <span className="block text-[16px] leading-[22px] font-semibold text-app-ink">{title}</span>
        {hint && <span className="mt-0.5 block text-app-subhead text-app-ink-2">{hint}</span>}
      </span>
      {trailing}
    </button>
  );
}

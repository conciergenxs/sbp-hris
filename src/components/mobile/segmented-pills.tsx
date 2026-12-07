import { useLayoutEffect, useRef, useState } from "react";
import { cn } from "@/lib/app/cn";

export interface SegmentOption<V extends string> {
  value: V;
  label: string;
  badge?: number;
}

/**
 * Pill segmented control with a sliding thumb. For 2–4 views of the same
 * content (tabs inside a screen), never for navigation between screens.
 *
 * Segments share the width equally. When the labels don't fit (a 360px
 * phone, English, a badge), the pills first tighten their padding and type,
 * then size to their labels and the track scrolls sideways, keeping the
 * chosen pill in view.
 */
export function SegmentedPills<V extends string>({
  options,
  value,
  onChange,
  className,
  tone = "canvas",
}: {
  options: SegmentOption<V>[];
  value: V;
  onChange: (v: V) => void;
  className?: string;
  /** "canvas" sits on the tinted canvas; "surface" sits inside a white card. */
  tone?: "canvas" | "surface";
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [thumb, setThumb] = useState<{ left: number; width: number } | null>(null);
  const [fit, setFit] = useState<"even" | "tight" | "scroll">("even");
  const labels = options.map((o) => `${o.label}|${o.badge ?? ""}`).join(",");

  // Pick the roomiest layout whose labels fit, re-checking on resize.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => {
      const buttons = [...el.querySelectorAll<HTMLElement>("[data-value]")];
      if (!buttons.length) return;
      const room = (el.clientWidth - 8) / buttons.length;
      // Natural label widths, normalised to the 14px "even" size.
      const scale = el.dataset.fit === "even" || !el.dataset.fit ? 1 : 13 / 14;
      const widths = buttons.map((b) => {
        const label = b.querySelector<HTMLElement>("[data-label]")?.offsetWidth ?? 0;
        const badge = b.querySelector<HTMLElement>("[data-badge]");
        return { label: label / scale, badge: badge ? badge.offsetWidth + 6 : 0 };
      });
      const need = (pad: number, k: number) =>
        Math.max(...widths.map((w) => w.label * k + w.badge + pad * 2));
      setFit(need(12, 1) <= room ? "even" : need(8, 13 / 14) <= room ? "tight" : "scroll");
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [labels]);

  useLayoutEffect(() => {
    const el = ref.current?.querySelector<HTMLElement>(`[data-value="${value}"]`);
    if (!el) return;
    setThumb({ left: el.offsetLeft, width: el.offsetWidth });
    if (fit === "scroll") el.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [value, options.length, fit, labels]);

  return (
    <div
      ref={ref}
      role="tablist"
      data-fit={fit}
      className={cn(
        "relative flex h-11 items-stretch rounded-full p-1",
        fit === "scroll" && "app-no-scrollbar overflow-x-auto overscroll-x-contain",
        tone === "canvas" ? "bg-[#e9e2e8]" : "bg-app-sunken",
        className,
      )}
    >
      {thumb && (
        <span
          aria-hidden
          className="absolute top-1 bottom-1 rounded-full bg-app-surface shadow-[0_1px_2px_rgb(42_13_39/0.08),0_4px_12px_-4px_rgb(42_13_39/0.18)] transition-[left,width] duration-300 ease-app-spring"
          style={{ left: thumb.left, width: thumb.width }}
        />
      )}
      {options.map((o) => {
        const active = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            role="tab"
            aria-selected={active}
            data-value={o.value}
            onClick={() => onChange(o.value)}
            className={cn(
              "relative z-10 flex items-center justify-center gap-1.5 rounded-full font-semibold whitespace-nowrap transition-colors duration-200 outline-none focus-visible:ring-2 focus-visible:ring-app-magenta/30",
              fit === "scroll" ? "flex-none px-3.5" : "min-w-0 flex-1",
              fit === "even" && "px-3 text-[14px]",
              fit === "tight" && "px-2 text-[13px]",
              fit === "scroll" && "text-[13px]",
              active ? "text-app-ink" : "text-app-ink-2",
            )}
          >
            <span data-label>{o.label}</span>
            {!!o.badge && (
              <span
                data-badge
                className="flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-app-magenta px-1 text-[11px] font-bold text-white"
              >
                {o.badge}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

import { useRef, useState, type ReactNode, type PointerEvent as RPointerEvent } from "react";
import { Check } from "lucide-react";
import { cn } from "@/lib/app/cn";
import { haptic } from "@/components/mobile";

const THRESHOLD = 0.36;

/**
 * Swipe right to approve. The row follows the finger over a green track;
 * past about a third of the width the check pops and a release commits:
 * the row slides out, folds away, then `onCommit` runs. A short drag springs
 * back. Taps still go through to the row inside; a drag never opens it.
 */
export function SwipeToApprove({
  enabled = true,
  label,
  onCommit,
  children,
}: {
  enabled?: boolean;
  label: string;
  onCommit: () => void;
  children: ReactNode;
}) {
  const root = useRef<HTMLDivElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number; lock: "h" | "v" | null; moved: boolean } | null>(
    null,
  );
  const [dx, setDx] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [phase, setPhase] = useState<"idle" | "out" | "fold">("idle");
  const armed = useRef(false);

  const width = () => track.current?.offsetWidth ?? 360;

  const onDown = (e: RPointerEvent<HTMLDivElement>) => {
    if (!enabled || phase !== "idle") return;
    if (e.pointerType === "mouse" && e.button !== 0) return;
    drag.current = { x: e.clientX, y: e.clientY, lock: null, moved: false };
  };

  const onMove = (e: RPointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d) return;
    const mx = e.clientX - d.x;
    const my = e.clientY - d.y;
    if (!d.lock) {
      if (Math.abs(my) > 8 && Math.abs(my) > Math.abs(mx)) {
        drag.current = null;
        return;
      }
      if (mx > 8 && mx > Math.abs(my) * 1.2) {
        d.lock = "h";
        d.moved = true;
        setDragging(true);
        e.currentTarget.setPointerCapture(e.pointerId);
      } else return;
    }
    const w = width();
    const raw = Math.max(0, mx);
    // Rubber band past 70% of the width.
    const x = raw > w * 0.7 ? w * 0.7 + (raw - w * 0.7) * 0.35 : raw;
    const nowArmed = x > w * THRESHOLD;
    if (nowArmed !== armed.current) {
      armed.current = nowArmed;
      haptic();
    }
    setDx(x);
  };

  const onUp = () => {
    const d = drag.current;
    drag.current = null;
    setDragging(false);
    if (!d?.lock) return;
    if (armed.current) {
      armed.current = false;
      haptic("success");
      setPhase("out");
      setDx(width() + 24);
      window.setTimeout(() => setPhase("fold"), 260);
      window.setTimeout(onCommit, 520);
    } else {
      armed.current = false;
      setDx(0);
    }
  };

  const progress = Math.min(1, dx / (width() * THRESHOLD));
  const isArmed = progress >= 1;

  return (
    <div
      ref={root}
      className={cn(
        "relative grid transition-[grid-template-rows,opacity] duration-300 ease-app-spring",
        phase === "fold" ? "grid-rows-[0fr] opacity-0" : "grid-rows-[1fr]",
      )}
      style={{ "--inset": "74px" } as React.CSSProperties}
    >
      <div className="min-h-0 overflow-hidden">
        <div ref={track} className="relative">
          {enabled && (
            <div
              aria-hidden
              className={cn(
                "absolute inset-0 flex items-center gap-2.5 pl-5 text-white transition-colors duration-200",
                isArmed ? "bg-app-success" : "bg-[#8cc9b1]",
              )}
              style={{ opacity: dx ? 1 : 0 }}
            >
              <span
                className={cn(
                  "flex h-9 w-9 items-center justify-center rounded-full bg-white/20 transition-transform duration-200 ease-app-spring",
                  isArmed ? "scale-110" : "scale-90",
                )}
                style={{ transform: `scale(${0.7 + progress * 0.4})` }}
              >
                <Check size={20} strokeWidth={3} />
              </span>
              <span className="text-[15px] font-bold" style={{ opacity: progress }}>
                {label}
              </span>
            </div>
          )}
          <div
            onPointerDown={onDown}
            onPointerMove={onMove}
            onPointerUp={onUp}
            onPointerCancel={onUp}
            onClickCapture={(e) => {
              if (dx > 0 || phase !== "idle") {
                e.preventDefault();
                e.stopPropagation();
              }
            }}
            className="relative bg-app-surface"
            style={{
              transform: dx ? `translateX(${dx}px)` : undefined,
              transition: dragging ? "none" : "transform 380ms cubic-bezier(0.32,0.72,0,1)",
              touchAction: enabled ? "pan-y" : undefined,
            }}
          >
            {children}
          </div>
        </div>
      </div>
    </div>
  );
}

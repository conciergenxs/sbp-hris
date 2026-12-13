/**
 * Screen anatomy for every /app route:
 *
 *   <Screen header={<Header title="Cuti" />} footer={<PillButton block>…</PillButton>}>
 *     …content (single column, 20px gutters via <ScreenBody>)…
 *   </Screen>
 *
 * The Screen owns the scroll container. The header is sticky, transparent at
 * the top and frosted once content scrolls under it. `footer` pins the
 * screen's one primary action above the home indicator. When the tab bar is
 * showing (tab roots), the bottom padding makes room for it automatically.
 */
import {
  createContext,
  useCallback,
  useContext,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
  type UIEvent,
} from "react";
import { useCanGoBack, useNavigate, useRouter, useRouterState } from "@tanstack/react-router";
import { ChevronLeft, Loader2 } from "lucide-react";
import { cn } from "@/lib/app/cn";
import { useT } from "@/lib/app/i18n";
import { useStatusBar, type StatusBarTone } from "@/components/mobile/device";
import { IconButton } from "@/components/mobile/pill-button";

interface ScrollState {
  scrolled: boolean;
  pastTitle: boolean;
}
const ScrollContext = createContext<ScrollState>({ scrolled: false, pastTitle: false });

/** Set by the /app layout: whether the tab bar is on screen. */
export const TabBarContext = createContext(false);

/** Height reserved for the tab bar, including the bottom safe area. */
export const TAB_BAR_SPACE = "calc(var(--app-sab) + 84px)";

export function Screen({
  header,
  footer,
  children,
  statusBar = "dark",
  background = "canvas",
  onRefresh,
  bleed = false,
  className,
}: {
  header?: ReactNode;
  footer?: ReactNode;
  children: ReactNode;
  statusBar?: StatusBarTone;
  background?: "canvas" | "surface" | "night";
  /** Pull to refresh. Resolve when the data is back. */
  onRefresh?: () => Promise<unknown> | void;
  /**
   * Content runs up under the status bar (no top inset): for screens whose
   * first block is a full-bleed backdrop, like Beranda. Once the backdrop has
   * scrolled away the status bar turns dark over a frosted strip.
   */
  bleed?: boolean;
  className?: string;
}) {
  const [past, setPast] = useState(false);
  useStatusBar(bleed && past ? "dark" : statusBar);
  const tabBar = useContext(TabBarContext);
  const [scroll, setScroll] = useState<ScrollState>({ scrolled: false, pastTitle: false });
  const scrollRef = useRef<HTMLDivElement>(null);

  const remember = useScrollMemory(scrollRef);

  const onScroll = useCallback(
    (e: UIEvent<HTMLDivElement>) => {
      const y = e.currentTarget.scrollTop;
      remember(y);
      const next = { scrolled: y > 4, pastTitle: y > 46 };
      if (bleed) setPast((p) => (p === y > 300 ? p : y > 300));
      setScroll((s) => (s.scrolled === next.scrolled && s.pastTitle === next.pastTitle ? s : next));
    },
    [remember, bleed],
  );

  const pull = usePullToRefresh(scrollRef, onRefresh);

  return (
    <ScrollContext.Provider value={scroll}>
      <div
        className={cn(
          "absolute inset-0 flex flex-col",
          background === "canvas" && "bg-app-canvas",
          background === "surface" && "bg-app-surface",
          background === "night" && "app-night-surface text-white",
        )}
      >
        <div
          ref={scrollRef}
          onScroll={onScroll}
          {...pull.handlers}
          className="app-no-scrollbar relative min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-contain"
          style={{
            paddingTop: header || bleed ? undefined : "var(--app-sat)",
            paddingBottom: footer
              ? "calc(var(--app-sab) + 104px)"
              : tabBar
                ? TAB_BAR_SPACE
                : "calc(var(--app-sab) + 28px)",
          }}
        >
          {onRefresh && <PullIndicator distance={pull.distance} refreshing={pull.refreshing} />}
          {header}
          <div
            className={cn("relative", className)}
            style={
              pull.distance || pull.refreshing
                ? {
                    transform: `translateY(${pull.refreshing ? 52 : pull.distance}px)`,
                    transition: pull.dragging ? "none" : "transform 380ms var(--ease-app-spring)",
                  }
                : undefined
            }
          >
            {children}
          </div>
        </div>
        {!header && background !== "night" && (
          <div
            aria-hidden
            className={cn(
              "pointer-events-none absolute inset-x-0 top-0 z-30 h-[var(--app-sat)] backdrop-blur-xl transition-opacity duration-300",
              background === "surface" ? "bg-app-surface/85" : "bg-app-canvas/80",
              (bleed ? past : scroll.scrolled) ? "opacity-100" : "opacity-0",
            )}
          />
        )}
        {footer && <ScreenFooter background={background}>{footer}</ScreenFooter>}
      </div>
    </ScrollContext.Provider>
  );
}

// ── Scroll memory ─────────────────────────────────────────────────────────

/** Scroll position of each history entry (by its key), for the session. */
const positions = new Map<string, number>();

interface EntryState {
  __TSR_key?: string;
  key?: string;
  __TSR_index?: number;
}

/**
 * Each screen has its own scroller (remounted per route), so the router's
 * scroll restoration alone can't tell one screen's scroller from the next. A pushed screen (a new history entry) starts at the top; a
 * popped one (Back) returns to where the person left it, waiting for the
 * content to load if the saved position is further down than it is tall
 * yet. A `replace` (same index) keeps the current position.
 */
function useScrollMemory(ref: React.RefObject<HTMLDivElement | null>) {
  const state = useRouterState({ select: (s) => s.location.state as EntryState | undefined });
  const path = useRouterState({ select: (s) => s.location.pathname });
  const key = state?.__TSR_key ?? state?.key ?? "";
  const index = state?.__TSR_index ?? 0;
  // The route this screen belongs to: while it is being replaced by another
  // route it still renders once with the new location, which must not move it.
  const own = useRef(path);
  const current = useRef<{ key: string; index: number } | null>(null);

  // Still following late content towards the saved offset.
  const pending = useRef(false);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || path !== own.current) return;
    // Tag the scroller with its history entry, so the router's own scroll
    // restoration (which matches elements by selector) never carries one
    // screen's offset over to the next.
    el.setAttribute("data-scroll-restoration-id", `app-${key}`);
    const before = current.current;
    current.current = { key, index };
    const same = before?.key === key;
    // A `replace` (same index) keeps the position; so does a re-run for the
    // same entry, unless a restore is still under way.
    if (before && !same && before.index === index) return;
    if (same && !pending.current) return;
    const target = positions.get(key) ?? 0;
    if (!same) el.scrollTop = target;
    if (target <= 0 || Math.abs(el.scrollTop - target) < 2) {
      pending.current = false;
      return;
    }
    // Content often arrives a moment later: follow it until we get there.
    pending.current = true;
    const content = el.lastElementChild ?? el;
    const ro = new ResizeObserver(() => {
      el.scrollTop = target;
      if (Math.abs(el.scrollTop - target) < 2) pending.current = false;
      if (!pending.current) ro.disconnect();
    });
    const quit = () => {
      pending.current = false;
      ro.disconnect();
    };
    const timer = window.setTimeout(quit, 2500);
    ro.observe(content);
    el.addEventListener("touchstart", quit, { passive: true });
    el.addEventListener("wheel", quit, { passive: true });
    return () => {
      ro.disconnect();
      window.clearTimeout(timer);
      el.removeEventListener("touchstart", quit);
      el.removeEventListener("wheel", quit);
    };
  }, [key, index, path, ref]);

  return useCallback((y: number) => {
    if (current.current) positions.set(current.current.key, y);
  }, []);
}

/** Standard content column: 20px gutters and 28px between sections. */
export function ScreenBody({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <div className={cn("app-screen-body flex flex-col gap-7 px-5 pt-2", className)}>{children}</div>
  );
}

function ScreenFooter({
  children,
  background,
}: {
  children: ReactNode;
  background: "canvas" | "surface" | "night";
}) {
  const fade =
    background === "surface"
      ? "from-app-surface via-app-surface"
      : background === "night"
        ? "from-[#2a0d27] via-[#2a0d27]"
        : "from-app-canvas via-app-canvas";
  return (
    <div
      className={cn(
        "pointer-events-none absolute inset-x-0 bottom-0 z-20 bg-gradient-to-t via-70% to-transparent px-5 pt-8 pb-[calc(var(--app-sab)+12px)]",
        fade,
      )}
    >
      <div className="pointer-events-auto flex flex-col gap-2">{children}</div>
    </div>
  );
}

/**
 * Stack header: back button, centred title, optional action on the right.
 * `large` with `back={false}` (tab roots) shows the big title on the left
 * with the actions in the same row instead.
 */
export function Header({
  title,
  subtitle,
  back = true,
  backTo = "/app",
  action,
  large = false,
  tone = "default",
  onBack,
}: {
  title?: ReactNode;
  subtitle?: ReactNode;
  /** Show the back button. */
  back?: boolean;
  /** Where back goes when there is no history (deep link). */
  backTo?: string;
  /**
   * Overrides the back button, e.g. a multi-step form going to its previous
   * step instead of leaving the screen.
   */
  onBack?: () => void;
  action?: ReactNode;
  large?: boolean;
  /** "light" for headers over a dark (night/hero) background. */
  tone?: "default" | "light";
}) {
  const { scrolled } = useContext(ScrollContext);
  const { t } = useT();
  const goBack = useGoBack(backTo);
  // Screens with a back button use the compact bar (title centred beside
  // the button); tab roots get the large title row below.
  const isLarge = large && !back;
  // Tab roots: the big title on the left and the actions on the right, in
  // one row that stays at the top (frosted once content scrolls under it).
  if (isLarge)
    return (
      <>
        <header
          className={cn(
            "sticky top-0 z-30 pt-[var(--app-sat)] transition-[background-color,box-shadow,backdrop-filter] duration-300",
            scrolled && tone === "default"
              ? "bg-app-canvas/80 shadow-[0_1px_0_var(--color-app-line)] backdrop-blur-xl backdrop-saturate-150"
              : "bg-transparent",
          )}
        >
          <div className="flex h-[60px] items-center gap-3 px-5">
            <h1
              className={cn(
                "min-w-0 flex-1 truncate text-app-title1",
                tone === "light" ? "text-white" : "text-app-ink",
              )}
            >
              {title}
            </h1>
            {action && <div className="-mr-1 flex shrink-0 items-center gap-2">{action}</div>}
          </div>
        </header>
        {subtitle && (
          <p
            className={cn(
              "-mt-1.5 px-5 pb-3 text-app-callout",
              tone === "light" ? "text-white/70" : "text-app-ink-2",
            )}
          >
            {subtitle}
          </p>
        )}
      </>
    );
  return (
    <>
      <header
        className={cn(
          "sticky top-0 z-30 pt-[var(--app-sat)] transition-[background-color,box-shadow,backdrop-filter] duration-300",
          scrolled && tone === "default"
            ? "bg-app-canvas/80 shadow-[0_1px_0_var(--color-app-line)] backdrop-blur-xl backdrop-saturate-150"
            : "bg-transparent",
        )}
      >
        <div className="relative flex h-[52px] items-center gap-2 px-4">
          <div className="flex w-12 shrink-0 justify-start">
            {back && (
              <IconButton
                icon={ChevronLeft}
                label={t("common.back")}
                onClick={onBack ?? goBack}
                tone={tone === "light" ? "glass" : "brand"}
              />
            )}
          </div>
          <div className={cn("min-w-0 flex-1 text-center")}>
            {title && (
              <h1
                className={cn(
                  "truncate text-[17px] leading-[22px] font-bold tracking-[-0.015em]",
                  tone === "light" ? "text-white" : "text-app-ink",
                )}
              >
                {title}
              </h1>
            )}
            {subtitle && (
              <p
                className={cn(
                  "truncate text-[13px] font-medium",
                  tone === "light" ? "text-white/70" : "text-app-ink-2",
                )}
              >
                {subtitle}
              </p>
            )}
          </div>
          <div className="flex min-w-12 shrink-0 justify-end gap-2">{action}</div>
        </div>
      </header>
    </>
  );
}

/** Back with history, or to a fallback route when opened from a deep link. */
export function useGoBack(fallback = "/app") {
  const router = useRouter();
  const canGoBack = useCanGoBack();
  const navigate = useNavigate();
  return useCallback(() => {
    if (canGoBack) router.history.back();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    else navigate({ to: fallback as any, replace: true });
  }, [canGoBack, router, navigate, fallback]);
}

// ── Pull to refresh (touch only) ──────────────────────────────────────────

function usePullToRefresh(
  ref: React.RefObject<HTMLDivElement | null>,
  onRefresh?: () => Promise<unknown> | void,
) {
  const [distance, setDistance] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const [dragging, setDragging] = useState(false);
  const start = useRef<number | null>(null);

  if (!onRefresh) return { distance: 0, refreshing: false, dragging: false, handlers: {} };

  const handlers = {
    onTouchStart: (e: React.TouchEvent) => {
      if ((ref.current?.scrollTop ?? 1) <= 0 && !refreshing) start.current = e.touches[0]!.clientY;
    },
    onTouchMove: (e: React.TouchEvent) => {
      if (start.current === null) return;
      const dy = e.touches[0]!.clientY - start.current;
      if (dy <= 0) {
        setDistance(0);
        return;
      }
      setDragging(true);
      setDistance(Math.min(96, dy * 0.45));
    },
    onTouchEnd: async () => {
      if (start.current === null) return;
      start.current = null;
      setDragging(false);
      if (distance >= 60) {
        setRefreshing(true);
        setDistance(0);
        try {
          await Promise.all([onRefresh(), new Promise((r) => setTimeout(r, 700))]);
        } finally {
          setRefreshing(false);
        }
      } else setDistance(0);
    },
  };
  return { distance, refreshing, dragging, handlers };
}

function PullIndicator({ distance, refreshing }: { distance: number; refreshing: boolean }) {
  if (!distance && !refreshing) return null;
  return (
    <div
      aria-hidden
      className="absolute inset-x-0 z-0 flex justify-center"
      style={{ top: "calc(var(--app-sat) + 14px)" }}
    >
      <span
        className="flex h-9 w-9 items-center justify-center rounded-full bg-app-surface text-app-magenta shadow-app-card"
        style={{ opacity: refreshing ? 1 : Math.min(1, distance / 60) }}
      >
        <Loader2
          size={18}
          strokeWidth={2.4}
          className={refreshing ? "animate-spin" : ""}
          style={refreshing ? undefined : { transform: `rotate(${distance * 4}deg)` }}
        />
      </span>
    </div>
  );
}

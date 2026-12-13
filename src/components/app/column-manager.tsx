/**
 * Column layout for DataTable, in the spirit of Notion's properties: show or
 * hide a column, drag to reorder (in the panel or straight on the header),
 * and freeze the first columns so they stay put while the table scrolls
 * sideways. Remembered per table in this browser.
 */
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
  type RefObject,
} from "react";
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  Columns3,
  Eye,
  EyeOff,
  GripVertical,
  Pin,
  PinOff,
  RotateCcw,
} from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { titleCase } from "@/lib/title-case";

export interface ManagedColumn {
  key: string;
  label: string;
  /** Hidden until switched on. */
  startsHidden: boolean;
  /** The title column: can move but never hides. */
  locked: boolean;
}

export interface ColumnLayout {
  order: string[];
  hidden: string[];
  /** Columns up to and including this key stay in view. */
  frozen: string | null;
}

const storeKey = (k: string) => `sbp.table-layout.${k}`;

function initial(cols: ManagedColumn[]): ColumnLayout {
  return {
    order: cols.map((c) => c.key),
    hidden: cols.filter((c) => c.startsHidden).map((c) => c.key),
    frozen: null,
  };
}

/** Keeps a saved layout in step with the table's current columns. */
function reconcile(saved: ColumnLayout, cols: ManagedColumn[]): ColumnLayout {
  const keys = new Set(cols.map((c) => c.key));
  const order = saved.order.filter((k) => keys.has(k));
  cols.forEach((c, i) => {
    if (!order.includes(c.key)) order.splice(Math.min(i, order.length), 0, c.key);
  });
  const known = new Set(saved.order);
  const hidden = [
    ...saved.hidden.filter((k) => keys.has(k)),
    ...cols.filter((c) => c.startsHidden && !known.has(c.key)).map((c) => c.key),
  ].filter((k) => !cols.find((c) => c.key === k)?.locked);
  const frozen = saved.frozen && keys.has(saved.frozen) ? saved.frozen : null;
  return { order, hidden, frozen };
}

export function useColumnLayout(cols: ManagedColumn[], persistKey?: string) {
  const sig = cols.map((c) => c.key).join("|");
  const [layout, setLayout] = useState<ColumnLayout>(() => {
    if (persistKey) {
      try {
        const raw = localStorage.getItem(storeKey(persistKey));
        if (raw) return reconcile(JSON.parse(raw) as ColumnLayout, cols);
      } catch {
        /* ignore */
      }
    }
    return initial(cols);
  });
  // Columns can change with the view (e.g. switching a tab).
  useEffect(() => {
    setLayout((l) => reconcile(l, cols));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sig]);
  useEffect(() => {
    if (!persistKey) return;
    try {
      localStorage.setItem(storeKey(persistKey), JSON.stringify(layout));
    } catch {
      /* ignore */
    }
  }, [layout, persistKey]);

  const actions = useMemo(
    () => ({
      toggle: (key: string) =>
        setLayout((l) => {
          if (cols.find((c) => c.key === key)?.locked) return l;
          const hidden = l.hidden.includes(key)
            ? l.hidden.filter((k) => k !== key)
            : [...l.hidden, key];
          // Hiding the frozen edge moves it to the last shown column before it.
          let frozen = l.frozen;
          if (frozen === key && hidden.includes(key)) {
            const shown = l.order.filter((k) => !hidden.includes(k));
            const before = l.order.slice(0, l.order.indexOf(key)).filter((k) => shown.includes(k));
            frozen = before[before.length - 1] ?? null;
          }
          return { ...l, hidden, frozen };
        }),
      move: (from: string, to: string, side: "before" | "after") =>
        setLayout((l) => {
          if (from === to) return l;
          const order = l.order.filter((k) => k !== from);
          const at = order.indexOf(to) + (side === "after" ? 1 : 0);
          order.splice(at, 0, from);
          return { ...l, order };
        }),
      freeze: (key: string | null) => setLayout((l) => ({ ...l, frozen: key })),
      showAll: () => setLayout((l) => ({ ...l, hidden: [] })),
      reset: () => setLayout(initial(cols)),
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [sig],
  );

  const shown = layout.order.filter((k) => !layout.hidden.includes(k));
  const frozenCount = layout.frozen ? shown.indexOf(layout.frozen) + 1 : 0;
  return { layout, shown, frozenCount, ...actions };
}

export type ColumnLayoutApi = ReturnType<typeof useColumnLayout>;

const DRAG_THRESHOLD = 4;

function lockPage(on: boolean) {
  document.body.style.userSelect = on ? "none" : "";
  document.body.style.cursor = on ? "grabbing" : "";
}

/**
 * Sortable list with fixed-height rows: the grabbed row follows the pointer
 * and the others slide out of its way, then the move is committed on release.
 */
export function useSortableRows(
  keys: string[],
  rowHeight: number,
  onMove: (from: string, to: string, side: "before" | "after") => void,
) {
  const [drag, setDrag] = useState<{ index: number; dy: number } | null>(null);
  const target = drag
    ? Math.max(0, Math.min(keys.length - 1, drag.index + Math.round(drag.dy / rowHeight)))
    : -1;

  const start = (index: number) => (e: ReactPointerEvent) => {
    if (e.button !== 0) return;
    e.preventDefault();
    const y0 = e.clientY;
    let moved = false;
    let last = { index, dy: 0 };
    const move = (ev: PointerEvent) => {
      const dy = ev.clientY - y0;
      if (!moved && Math.abs(dy) < DRAG_THRESHOLD) return;
      if (!moved) lockPage(true);
      moved = true;
      last = { index, dy };
      setDrag(last);
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      lockPage(false);
      if (moved) {
        const to = Math.max(
          0,
          Math.min(keys.length - 1, last.index + Math.round(last.dy / rowHeight)),
        );
        if (to !== last.index)
          onMove(keys[last.index], keys[to], to > last.index ? "after" : "before");
      }
      setDrag(null);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };

  /** Transform for row i while dragging. */
  const styleFor = (i: number): CSSProperties | undefined => {
    if (!drag) return undefined;
    if (i === drag.index) return { transform: `translateY(${drag.dy}px)`, zIndex: 10 };
    if (drag.index < i && i <= target) return { transform: `translateY(${-rowHeight}px)` };
    if (target <= i && i < drag.index) return { transform: `translateY(${rowHeight}px)` };
    return { transform: "translateY(0)" };
  };
  return { dragging: drag?.index ?? -1, target, start, styleFor };
}

export interface ColumnDragState {
  key: string;
  label: string;
  /** Pointer position, for the floating chip. */
  x: number;
  y: number;
  /** Drop line, relative to the table frame. */
  lineX: number | null;
  to: { key: string; side: "before" | "after" } | null;
}

/**
 * Drag a column by its header: a chip follows the pointer, a line shows where
 * it lands across the whole table, and the table scrolls near its edges.
 */
export function useColumnDrag({
  frameRef,
  scrollerRef,
  heads,
  order,
  onMove,
}: {
  frameRef: RefObject<HTMLElement | null>;
  scrollerRef: () => HTMLElement | null;
  heads: RefObject<Map<string, HTMLElement>>;
  order: string[];
  onMove: (from: string, to: string, side: "before" | "after") => void;
}) {
  const [state, setState] = useState<ColumnDragState | null>(null);
  const suppressClick = useRef(false);

  const locate = (x: number, from: string) => {
    const frame = frameRef.current?.getBoundingClientRect();
    if (!frame) return { lineX: null, to: null };
    for (let i = 0; i < order.length; i++) {
      const el = heads.current?.get(order[i]);
      if (!el) continue;
      const r = el.getBoundingClientRect();
      const last = i === order.length - 1;
      if (x < r.left + r.width / 2 || last) {
        const side: "before" | "after" = x < r.left + r.width / 2 ? "before" : "after";
        const key = order[i];
        // Dropping next to itself changes nothing.
        const fromIdx = order.indexOf(from);
        const same =
          key === from ||
          (side === "before" && i === fromIdx + 1) ||
          (side === "after" && i === fromIdx - 1);
        const edge = side === "before" ? r.left : r.right;
        return {
          lineX: same ? null : Math.max(0, Math.min(frame.width, edge - frame.left)),
          to: same ? null : { key, side },
        };
      }
    }
    return { lineX: null, to: null };
  };

  const start = (key: string, label: string) => (e: ReactPointerEvent) => {
    if (e.button !== 0) return;
    if ((e.target as HTMLElement).closest("[data-no-drag]")) return;
    const x0 = e.clientX;
    const y0 = e.clientY;
    let moved = false;
    let last: ColumnDragState | null = null;
    let raf = 0;
    let px = x0;
    const autoScroll = () => {
      const sc = scrollerRef();
      if (sc && last) {
        const r = sc.getBoundingClientRect();
        const edge = 56;
        const speed =
          px > r.right - edge
            ? (px - (r.right - edge)) / 3
            : px < r.left + edge
              ? -(r.left + edge - px) / 3
              : 0;
        if (speed) {
          sc.scrollLeft += speed;
          last = { ...last, ...locate(px, key) };
          setState(last);
        }
      }
      raf = requestAnimationFrame(autoScroll);
    };
    const move = (ev: PointerEvent) => {
      px = ev.clientX;
      if (!moved && Math.hypot(ev.clientX - x0, ev.clientY - y0) < DRAG_THRESHOLD) return;
      if (!moved) {
        moved = true;
        lockPage(true);
        raf = requestAnimationFrame(autoScroll);
      }
      last = { key, label, x: ev.clientX, y: ev.clientY, ...locate(ev.clientX, key) };
      setState(last);
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      cancelAnimationFrame(raf);
      if (moved) {
        lockPage(false);
        suppressClick.current = true;
        setTimeout(() => (suppressClick.current = false), 0);
        if (last?.to) onMove(key, last.to.key, last.to.side);
      }
      setState(null);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };

  return { state, start, suppressClick };
}

const ROW_H = 36;

export function ColumnManager({
  columns,
  api,
}: {
  columns: ManagedColumn[];
  api: ColumnLayoutApi;
}) {
  const byKey = new Map(columns.map((c) => [c.key, c]));
  const { layout } = api;
  const shown = layout.order.filter((k) => !layout.hidden.includes(k));
  const hidden = layout.order.filter((k) => layout.hidden.includes(k));
  const frozenIdx = layout.frozen ? shown.indexOf(layout.frozen) : -1;
  const sort = useSortableRows(shown, ROW_H, api.move);

  const shownRow = (key: string, i: number) => {
    const c = byKey.get(key);
    if (!c) return null;
    const frozen = i <= frozenIdx;
    const lifted = sort.dragging === i;
    return (
      <li
        key={key}
        style={sort.styleFor(i)}
        className={cn(
          "group/prop relative flex h-9 items-center gap-2 rounded-md pl-1 pr-1 text-sm",
          sort.dragging >= 0 && !lifted && "transition-transform duration-150 ease-out",
          lifted
            ? "bg-card shadow-[0_8px_24px_rgba(58,18,54,0.16),0_0_0_1px_var(--border)]"
            : frozen
              ? "bg-magenta-soft/40 hover:bg-magenta-soft/60"
              : "hover:bg-muted/60",
        )}
      >
        <button
          type="button"
          aria-label={`Drag ${c.label}`}
          onPointerDown={sort.start(i)}
          onMouseDown={(e) => e.preventDefault()}
          className={cn(
            "flex h-7 w-6 shrink-0 touch-none items-center justify-center rounded text-muted-foreground/60 hover:bg-muted hover:text-foreground",
            lifted ? "cursor-grabbing" : "cursor-grab",
          )}
        >
          <GripVertical className="h-4 w-4" />
        </button>
        <span className="min-w-0 flex-1 truncate">{titleCase(c.label)}</span>
        <button
          type="button"
          title={frozenIdx === i ? "Unfreeze" : "Freeze up to this column"}
          aria-label={frozenIdx === i ? `Unfreeze ${c.label}` : `Freeze up to ${c.label}`}
          onClick={() => api.freeze(frozenIdx === i ? null : key)}
          className={cn(
            "rounded p-1 hover:bg-muted",
            frozen
              ? "text-primary"
              : "text-muted-foreground opacity-0 hover:text-foreground focus-visible:opacity-100 group-hover/prop:opacity-100",
          )}
        >
          {frozenIdx === i ? <PinOff className="h-3.5 w-3.5" /> : <Pin className="h-3.5 w-3.5" />}
        </button>
        <button
          type="button"
          disabled={c.locked}
          title={c.locked ? "Always shown" : "Hide"}
          aria-label={`Hide ${c.label}`}
          onClick={() => api.toggle(key)}
          className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-30 disabled:hover:bg-transparent"
        >
          <Eye className="h-3.5 w-3.5" />
        </button>
      </li>
    );
  };

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="outline" size="sm" className="h-9 gap-1.5">
          <Columns3 /> Columns
          {layout.hidden.length ? (
            <span className="text-muted-foreground tabular">
              {shown.length}/{layout.order.length}
            </span>
          ) : null}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-72 p-0">
        <div className="flex items-center justify-between border-b px-4 py-3">
          <div>
            <p className="text-sm font-semibold">Columns</p>
            <p className="text-[13px] text-muted-foreground">Drag to reorder, pin to freeze.</p>
          </div>
          <button
            type="button"
            onClick={api.reset}
            className="inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-[13px] font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            <RotateCcw className="h-3.5 w-3.5" /> Reset
          </button>
        </div>
        <div className="max-h-[440px] overflow-y-auto overflow-x-hidden p-2">
          <div className="flex h-6 items-center justify-between px-1.5">
            <span className="text-[12px] font-medium text-muted-foreground">Shown in table</span>
            {frozenIdx >= 0 ? (
              <button
                type="button"
                onClick={() => api.freeze(null)}
                className="inline-flex items-center gap-1 text-[12px] font-medium text-primary hover:underline"
              >
                <Pin className="h-3 w-3" /> {frozenIdx + 1} frozen, unfreeze
              </button>
            ) : null}
          </div>
          <ul className="relative mt-1 space-y-0">{shown.map(shownRow)}</ul>
          {hidden.length ? (
            <>
              <div className="mt-2 flex h-8 items-center justify-between border-t px-1.5 pt-2">
                <span className="text-[12px] font-medium text-muted-foreground">Hidden</span>
                <button
                  type="button"
                  onClick={api.showAll}
                  className="text-[12px] font-medium text-primary hover:underline"
                >
                  Show All
                </button>
              </div>
              <ul className="mt-1">
                {hidden.map((key) => {
                  const c = byKey.get(key);
                  if (!c) return null;
                  return (
                    <li
                      key={key}
                      className="flex h-9 items-center gap-2 rounded-md pl-2.5 pr-1 text-sm text-muted-foreground hover:bg-muted/60"
                    >
                      <span className="min-w-0 flex-1 truncate">{titleCase(c.label)}</span>
                      <button
                        type="button"
                        title="Show"
                        aria-label={`Show ${c.label}`}
                        onClick={() => api.toggle(key)}
                        className="rounded p-1 hover:bg-muted hover:text-foreground"
                      >
                        <EyeOff className="h-3.5 w-3.5" />
                      </button>
                    </li>
                  );
                })}
              </ul>
            </>
          ) : null}
        </div>
      </PopoverContent>
    </Popover>
  );
}

/** The small menu on a column header: sort, freeze, hide. */
export function HeaderMenu({
  label,
  canSort,
  sortDir,
  onSort,
  isFrozenEdge,
  onFreeze,
  canHide,
  onHide,
}: {
  label: string;
  canSort: boolean;
  sortDir: "asc" | "desc" | null;
  onSort: (dir: "asc" | "desc" | null) => void;
  isFrozenEdge: boolean;
  onFreeze: (on: boolean) => void;
  canHide: boolean;
  onHide: () => void;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label={`${label} column options`}
          data-no-drag
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => e.stopPropagation()}
          className="ml-1 inline-flex rounded p-0.5 text-muted-foreground opacity-0 transition-opacity hover:bg-muted hover:text-foreground focus-visible:opacity-100 group-hover/head:opacity-100 data-[state=open]:opacity-100"
        >
          <ChevronDown className="h-3.5 w-3.5" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-52">
        {canSort ? (
          <>
            <DropdownMenuItem onClick={() => onSort(sortDir === "asc" ? null : "asc")}>
              <ArrowUp /> {sortDir === "asc" ? "Clear sort" : "Sort ascending"}
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => onSort(sortDir === "desc" ? null : "desc")}>
              <ArrowDown /> {sortDir === "desc" ? "Clear sort" : "Sort descending"}
            </DropdownMenuItem>
            <DropdownMenuSeparator />
          </>
        ) : null}
        <DropdownMenuItem onClick={() => onFreeze(!isFrozenEdge)}>
          {isFrozenEdge ? <PinOff /> : <Pin />}
          {isFrozenEdge ? "Unfreeze columns" : "Freeze up to here"}
        </DropdownMenuItem>
        {canHide ? (
          <DropdownMenuItem onClick={onHide}>
            <EyeOff /> Hide column
          </DropdownMenuItem>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

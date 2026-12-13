/**
 * The card every Home widget sits in. The title row has no rule under it;
 * an (i) explains what the numbers count, and a Filter button appears only
 * on cards that can be filtered. Lists inside use inset separators.
 */
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { ChevronRight, Info, SlidersHorizontal } from "lucide-react";
import { TAB_LIST, TabCount, tabItem } from "@/components/app/page";
import { cn } from "@/lib/utils";
import { Button, buttonVariants } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { titleNode } from "@/lib/title-case";

export function HomeCard({
  title,
  tabs,
  info,
  actions,
  note,
  children,
  className,
  id,
}: {
  title?: ReactNode;
  /** Tabs in place of the title (Talenta's tabbed cards). */
  tabs?: ReactNode;
  /** One or two sentences on what the card counts. */
  info?: string;
  actions?: ReactNode;
  /** A muted line under the title, e.g. the active filter. */
  note?: ReactNode;
  children: ReactNode;
  className?: string;
  id?: string;
}) {
  return (
    <section
      id={id}
      className={cn(
        "flex h-full scroll-mt-24 flex-col rounded-2xl border border-border/70 bg-card shadow-[0_1px_3px_rgba(58,18,54,0.05)]",
        className,
      )}
    >
      <header
        className={cn(
          "flex min-h-[3.75rem] shrink-0 gap-1 px-6 pt-5 pb-3",
          // With a note under the title, actions line up with the title, not the pair.
          note ? "items-start" : "items-center",
        )}
      >
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            {tabs ?? <h2 className="truncate text-base font-semibold">{titleNode(title)}</h2>}
            {info ? <InfoTip text={info} /> : null}
          </div>
          {note ? (
            <p className="mt-0.5 truncate text-[13px] text-muted-foreground">{note}</p>
          ) : null}
        </div>
        {actions ? <div className="flex shrink-0 items-center gap-2">{actions}</div> : null}
      </header>
      <div className="flex min-h-0 flex-1 flex-col">{children}</div>
    </section>
  );
}

export function InfoTip({ text }: { text: string }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          aria-label="About this card"
          className="inline-flex shrink-0 cursor-help text-muted-foreground/70 transition-colors hover:text-foreground"
        >
          <Info className="h-3.5 w-3.5" />
        </button>
      </TooltipTrigger>
      <TooltipContent side="top" className="max-w-64 text-[13px] leading-snug">
        {text}
      </TooltipContent>
    </Tooltip>
  );
}

/**
 * A text button in a card's corner: text with a chevron, and a soft tint on
 * hover so it reads as something to click without looking like a button.
 */
export const TEXT_LINK =
  "group/link -my-1 -mr-2 inline-flex shrink-0 items-center gap-0.5 rounded-md py-1 pr-1.5 pl-2 text-[14px] font-medium whitespace-nowrap text-primary transition-colors hover:bg-[#fbeef6] focus-visible:bg-[#fbeef6] focus-visible:outline-none";

export function TextLinkChevron() {
  return <ChevronRight className="h-4 w-4 transition-transform group-hover/link:translate-x-0.5" />;
}

/** A text link in a card header. */
export function CardLink({
  to,
  search,
  params,
  children,
}: {
  to: string;
  search?: Record<string, string>;
  params?: Record<string, string>;
  children: ReactNode;
}) {
  return (
    <Link to={to} search={search} params={params} className={TEXT_LINK}>
      {titleNode(children)}
      <TextLinkChevron />
    </Link>
  );
}

/** List body: separators are inset to the card's padding, not edge to edge. */
export const LIST = "px-6";
/** A row; the last one has no separator. */
export const ROW = "flex h-12 items-center gap-3 border-b border-border/60 text-sm last:border-0";
/** A clickable row inside an <li> that carries the separator. */
export const ROW_LINK =
  "-mx-3 flex h-12 items-center gap-3 rounded-lg px-3 text-sm transition-colors hover:bg-muted/60";
export const LI = "border-b border-border/60 last:border-0";

/** "View all 44" at the bottom of a card: a full-width outline button. */
export function CardFoot({
  to,
  search,
  onClick,
  children,
}: {
  to?: string;
  search?: Record<string, string>;
  onClick?: () => void;
  children: ReactNode;
}) {
  const cls = cn(buttonVariants({ variant: "outline", size: "sm" }), "w-full");
  return (
    <div className="mt-auto px-6 pt-3 pb-6">
      {to ? (
        <Link to={to} search={search} className={cls}>
          {children}
        </Link>
      ) : (
        <button type="button" onClick={onClick} className={cls}>
          {children}
        </button>
      )}
    </div>
  );
}

export function CardEmpty({ children }: { children: ReactNode }) {
  return (
    <p className="flex flex-1 items-center justify-center px-6 pt-4 pb-8 text-center text-sm text-muted-foreground">
      {children}
    </p>
  );
}

export interface FilterField {
  key: string;
  label: string;
  all: string;
  options: { value: string; label: string }[];
}

/**
 * Talenta's "Filter" on Home cards: one button that opens the card's
 * filters. It shows how many are on; the card names them under its title.
 */
export function CardFilter({
  fields,
  value,
  onChange,
}: {
  fields: FilterField[];
  value: Record<string, string>;
  onChange: (v: Record<string, string>) => void;
}) {
  const [open, setOpen] = useState(false);
  const active = fields.filter((f) => value[f.key] && value[f.key] !== "all").length;
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <Tooltip>
        <TooltipTrigger asChild>
          <PopoverTrigger asChild>
            <Button
              variant="ghost"
              size="sm"
              aria-label="Filter"
              className={cn(
                "relative -mr-1.5 h-7 w-7 p-0",
                active ? "bg-[#fbeef6] text-primary hover:bg-[#f8e2ef]" : "text-muted-foreground",
              )}
            >
              <SlidersHorizontal className="h-4 w-4" />
              {active ? (
                <span className="absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-semibold text-primary-foreground">
                  {active}
                </span>
              ) : null}
            </Button>
          </PopoverTrigger>
        </TooltipTrigger>
        <TooltipContent>Filter</TooltipContent>
      </Tooltip>
      <PopoverContent align="end" className="w-72 space-y-4 p-4">
        {fields.map((f) => (
          <div key={f.key} className="grid gap-1.5">
            <Label className="text-[13px]">{titleNode(f.label)}</Label>
            <Select
              value={value[f.key] ?? "all"}
              onValueChange={(v) => onChange({ ...value, [f.key]: v })}
            >
              <SelectTrigger className="h-9">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{f.all}</SelectItem>
                {f.options.map((o) => (
                  <SelectItem key={o.value} value={o.value}>
                    {titleNode(o.label)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        ))}
        <div className="flex justify-between pt-1">
          <Button variant="ghost" size="sm" disabled={!active} onClick={() => onChange({})}>
            Reset
          </Button>
          <Button size="sm" onClick={() => setOpen(false)}>
            Done
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}

/** "Gudang Dadap, Production": the active filters, for the card's note. */
export function filterNote(fields: FilterField[], value: Record<string, string>) {
  const parts = fields
    .map((f) => f.options.find((o) => o.value === value[f.key])?.label)
    .filter(Boolean);
  return parts.length ? parts.join(", ") : undefined;
}

/** Segmented tabs for a card's header. */
export function CardTabs<T extends string>({
  value,
  onChange,
  options,
}: {
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: string; count?: number }[];
}) {
  return (
    <div role="tablist" className={cn(TAB_LIST, "min-w-0")}>
      {options.map((o) => {
        const on = value === o.value;
        return (
          <button
            key={o.value}
            role="tab"
            type="button"
            aria-selected={on}
            onClick={() => onChange(o.value)}
            className={tabItem(on)}
          >
            {titleNode(o.label)}
            {o.count ? <TabCount on={on}>{o.count}</TabCount> : null}
          </button>
        );
      })}
    </div>
  );
}

/**
 * A list that scrolls inside its card, with a white fade at the bottom while
 * there is more below (as on Job level). `className` sets the height: a
 * max-height, or `flex-1` to fill what the card has left.
 */
export function CardScroll({ children, className }: { children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [more, setMore] = useState(false);
  const check = () => {
    const el = ref.current;
    if (el) setMore(el.scrollTop + el.clientHeight < el.scrollHeight - 4);
  };
  useEffect(() => {
    check();
    const el = ref.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(check);
    ro.observe(el);
    if (el.firstElementChild) ro.observe(el.firstElementChild);
    return () => ro.disconnect();
  }, [children]);
  return (
    <div className={cn("relative min-h-0", className)}>
      <div
        ref={ref}
        onScroll={check}
        className="scrollbar-thin h-full max-h-[inherit] overflow-y-auto"
      >
        {children}
      </div>
      {more ? (
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-12 rounded-b-2xl bg-gradient-to-t from-card to-transparent" />
      ) : null}
    </div>
  );
}

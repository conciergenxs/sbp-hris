/**
 * The pieces every Time detail sheet is built from, so Attendance detail,
 * Attendance request and Review clock-in read the same way: who and what at
 * the top, one line saying what needs to happen, titled sections, and the
 * actions pinned to the bottom. Mirrors the employee transfer sheet.
 */
import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { AlertTriangle, Check, Clock, Info, X } from "lucide-react";
import { PersonAvatar } from "@/components/app/person";
import { SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";
import { titleCase } from "@/lib/title-case";
import { entityById } from "@/mocks/data/company";
import { employeeById } from "@/mocks/data/employees";

export function DetailHeader({
  employeeId,
  badges,
  aside,
}: {
  employeeId: string;
  /** Status badges and a short context line, under the name. */
  badges?: ReactNode;
  /** Top right, left of the close button (e.g. queue navigation). */
  aside?: ReactNode;
}) {
  const e = employeeById(employeeId);
  if (!e) return null;
  return (
    <SheetHeader className="space-y-3 border-b px-6 pb-4 pt-5 text-left">
      <div className="flex items-center gap-3 pr-10">
        <PersonAvatar id={e.id} name={e.fullName} hue={e.avatarHue} size={44} />
        <div className="min-w-0 flex-1">
          <SheetTitle className="truncate text-lg">
            <Link
              to="/employees/$employeeId"
              params={{ employeeId: e.id }}
              className="hover:text-primary"
            >
              {e.fullName}
            </Link>
          </SheetTitle>
          <SheetDescription className="truncate">
            {e.employeeId}, {entityById(e.entityId)?.legalName}
          </SheetDescription>
        </div>
        {aside}
      </div>
      {badges ? <div className="flex flex-wrap items-center gap-2">{badges}</div> : null}
    </SheetHeader>
  );
}

export type BannerTone = "action" | "wait" | "info" | "done" | "bad" | "off";

/** One sentence on where things stand and what, if anything, needs doing. */
export function Banner({
  tone,
  children,
  action,
}: {
  tone: BannerTone;
  children: ReactNode;
  action?: ReactNode;
}) {
  const Icon =
    tone === "done"
      ? Check
      : tone === "bad"
        ? X
        : tone === "action"
          ? AlertTriangle
          : tone === "wait"
            ? Clock
            : Info;
  return (
    <div
      className={cn(
        "flex items-start gap-2.5 rounded-lg px-3.5 py-3 text-sm",
        tone === "action" && "bg-magenta-soft/70",
        tone === "wait" && "bg-warning-soft",
        tone === "info" && "bg-info-soft",
        tone === "done" && "bg-success-soft",
        tone === "bad" && "bg-danger-soft",
        tone === "off" && "bg-muted text-muted-foreground",
      )}
    >
      <Icon
        className={cn(
          "mt-0.5 h-4 w-4 shrink-0",
          tone === "done" ? "text-success" : tone === "bad" ? "text-danger" : "opacity-70",
        )}
      />
      <span className="min-w-0 flex-1">{children}</span>
      {action ? <span className="-my-1 shrink-0">{action}</span> : null}
    </div>
  );
}

export function Section({
  title,
  aside,
  children,
}: {
  title: string;
  aside?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section>
      <div className="mb-2.5 flex items-baseline justify-between gap-3">
        <h3 className="text-sm font-semibold">{titleCase(title)}</h3>
        {aside ? <span className="text-[13px] text-muted-foreground">{aside}</span> : null}
      </div>
      {children}
    </section>
  );
}

/** Label-over-value pairs in a grid; empty values are left out by the caller. */
export function Facts({
  items,
  columns = 2,
}: {
  items: { label: string; value: ReactNode; wide?: boolean }[];
  columns?: 2 | 4;
}) {
  return (
    <dl
      className={cn(
        "grid gap-x-6 gap-y-4 text-sm",
        columns === 4 ? "grid-cols-2 sm:grid-cols-4" : "grid-cols-2",
      )}
    >
      {items.map((i) => (
        <div key={i.label} className={cn("min-w-0", i.wide && "col-span-2")}>
          <dt className="text-[12px] text-muted-foreground">{titleCase(i.label)}</dt>
          <dd className="mt-0.5">{i.value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function DetailBody({ children }: { children: ReactNode }) {
  return <div className="min-h-0 flex-1 space-y-6 overflow-y-auto px-6 py-5">{children}</div>;
}

/** The drawer's action bar: equal-width buttons, helper text above them. */
export { SheetActions as DetailFooter } from "@/components/app/sheet-actions";

/** Small number cards in a 2-column grid (balances, history totals). */
export function StatGrid({
  items,
  columns = 2,
}: {
  items: { label: string; value: ReactNode; foot?: ReactNode; tone?: "danger" }[];
  columns?: 2 | 3;
}) {
  return (
    <div className={cn("grid gap-3", columns === 3 ? "grid-cols-3" : "grid-cols-2")}>
      {items.map((x) => (
        <div key={x.label} className="min-w-0 rounded-lg border px-3.5 py-3">
          <p className="text-[12px] text-muted-foreground">{titleCase(x.label)}</p>
          <p
            className={cn(
              "mt-0.5 text-lg font-semibold tabular",
              x.tone === "danger" && "text-danger",
            )}
          >
            {x.value}
          </p>
          {x.foot ? <p className="truncate text-[12px] text-muted-foreground">{x.foot}</p> : null}
        </div>
      ))}
    </div>
  );
}

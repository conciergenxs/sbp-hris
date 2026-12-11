/**
 * The action bar pinned to the bottom of a drawer. The buttons share the
 * whole width equally: one button fills it, two take half each, three a third.
 * Put secondary or destructive actions first and the primary action last.
 * Helper text or a toggle (e.g. "Add a note") goes in `note`, above the
 * buttons, so nothing sits beside them. A child marked `data-fixed` (an icon
 * "more" menu) keeps its own width.
 */
import { Children, type ReactNode } from "react";
import { cn } from "@/lib/utils";

export function SheetActions({
  children,
  note,
  className,
}: {
  children: ReactNode;
  note?: ReactNode;
  className?: string;
}) {
  const hasButtons = Children.toArray(children).length > 0;
  return (
    <div className={cn("shrink-0 space-y-3 border-t bg-card px-6 py-4", className)}>
      {note}
      {hasButtons ? (
        <div className="flex gap-2 [&>*:not([data-fixed])]:min-w-0 [&>*:not([data-fixed])]:flex-1">
          {children}
        </div>
      ) : null}
    </div>
  );
}

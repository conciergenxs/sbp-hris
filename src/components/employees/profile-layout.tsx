/**
 * The employee profile's building blocks, so every tab lines up the same:
 * one card per tab, sections split by a line inset to the card padding, a title row with
 * its action on the right, and fields on a three-column grid.
 */
import type { ReactNode } from "react";
import { Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { titleCase, titleNode } from "@/lib/title-case";

export function ProfileCard({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={cn(
        "overflow-hidden rounded-xl border bg-card shadow-[0_1px_2px_rgba(58,18,54,0.04)]",
        className,
      )}
    >
      {children}
    </div>
  );
}

export function ProfileSection({
  title,
  action,
  children,
}: {
  title: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    // The line between sections stops at the card padding instead of running edge to edge.
    <section className="px-6">
      <div className="pb-6 pt-5 [section+section>&]:border-t">
        <div className="mb-5 flex min-h-8 items-center justify-between gap-3">
          <h2 className="text-[1.0625rem] font-semibold text-foreground">{titleNode(title)}</h2>
          {action ? <div className="-mr-2 flex items-center gap-1">{action}</div> : null}
        </div>
        {children}
      </div>
    </section>
  );
}

/** The section's one action: "Edit" (or another verb) as a quiet button. */
export function SectionAction({
  onClick,
  label = "Edit",
  icon = <Pencil />,
}: {
  onClick: () => void;
  label?: string;
  icon?: ReactNode;
}) {
  return (
    <Button size="sm" variant="ghost" onClick={onClick}>
      {icon} {titleNode(label)}
    </Button>
  );
}

export interface FieldItem {
  label: string;
  value: ReactNode;
  /** Columns the value takes on wide screens (an address, a long line). */
  span?: 2 | 3;
}

const empty = (v: ReactNode) => v === null || v === undefined || v === "" || v === "-";

/** Label above value, three to a row. Blank values read "-". */
export function Fields({ items }: { items: FieldItem[] }) {
  return (
    <dl className="grid gap-x-10 gap-y-6 sm:grid-cols-2 lg:grid-cols-3">
      {items.map((it) => (
        <div
          key={it.label}
          className={cn(
            "min-w-0",
            it.span === 2 && "sm:col-span-2",
            it.span === 3 && "sm:col-span-2 lg:col-span-3",
          )}
        >
          <dt className="text-[13px] text-muted-foreground">{titleCase(it.label)}</dt>
          <dd className="mt-1 break-words text-[15px] font-medium text-foreground">
            {empty(it.value) ? (
              <span className="font-normal text-muted-foreground">-</span>
            ) : (
              it.value
            )}
          </dd>
        </div>
      ))}
    </dl>
  );
}

export interface TableColumn<T> {
  header: string;
  cell: (row: T) => ReactNode;
  className?: string;
}

/** A plain table that sits inside a section's padding. */
export function ProfileTable<T>({
  columns,
  rows,
  rowKey,
  empty: emptyText,
}: {
  columns: TableColumn<T>[];
  rows: T[];
  rowKey: (row: T) => string;
  empty: string;
}) {
  if (!rows.length) return <p className="text-sm text-muted-foreground">{emptyText}</p>;
  return (
    <div className="-mx-6 overflow-x-auto px-6">
      <table className="w-full text-[15px]">
        <thead>
          <tr className="border-b text-left text-[13px] text-muted-foreground">
            {columns.map((c) => (
              <th key={c.header} className={cn("pb-2.5 pr-6 font-normal last:pr-0", c.className)}>
                {titleCase(c.header)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={rowKey(r)} className="border-b last:border-b-0">
              {columns.map((c) => (
                <td key={c.header} className={cn("py-3 pr-6 align-middle last:pr-0", c.className)}>
                  {c.cell(r)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

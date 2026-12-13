/**
 * A table row's single "Action ▾" button (magenta), the payroll pages' take on
 * the Employee Directory rule: one button per row instead of buttons plus "...".
 * Takes the same items as RowMenu. Clicks never reach the row.
 */
import { ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { MenuItem } from "@/components/payroll/common";
import { titleNode } from "@/lib/title-case";

export function ActionMenu({ items }: { items: (MenuItem | null | false | undefined)[] }) {
  const list = items.filter(Boolean) as MenuItem[];
  if (!list.length) return null;
  return (
    <div className="flex justify-end" onClick={(e) => e.stopPropagation()}>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button size="sm" className="h-8 gap-1">
            Action <ChevronDown className="-mr-0.5 opacity-80" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="min-w-52">
          {list.map((it) =>
            it.href ? (
              <DropdownMenuItem key={it.label} asChild disabled={it.disabled}>
                <a href={it.href}>{titleNode(it.label)}</a>
              </DropdownMenuItem>
            ) : (
              <DropdownMenuItem
                key={it.label}
                disabled={it.disabled}
                onSelect={it.onSelect}
                className={it.destructive ? "text-danger focus:text-danger" : undefined}
              >
                {titleNode(it.label)}
              </DropdownMenuItem>
            ),
          )}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}

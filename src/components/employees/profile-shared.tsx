import type { ReactNode } from "react";
import { SheetActions } from "@/components/app/sheet-actions";
import { Loader2, Pencil } from "lucide-react";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Panel } from "@/components/app/page";
import type { Session } from "@/lib/session";
import type { EmployeeProfile } from "@/lib/api/employees";
import { titleNode } from "@/lib/title-case";

export interface ProfileTabContext {
  profile: EmployeeProfile;
  session: Session;
  /** HR can edit personal and employment data. */
  canEdit: boolean;
  /** Salary, bank and BPJS are visible (payroll access or Super Admin). */
  canSeePayroll: boolean;
  canEditPayroll: boolean;
}

/**
 * Wrap a tab's sections in one card: the sections lose their own borders and
 * sit in the same container, separated by a line, so a profile tab reads as
 * one document instead of a stack of boxes.
 */
export const SECTION_GROUP =
  "divide-y overflow-hidden rounded-xl border bg-card shadow-[0_1px_2px_rgba(58,18,54,0.04)] [&_section]:rounded-none [&_section]:border-0 [&_section]:shadow-none [&_section>header]:border-b-0 [&_section>header]:pb-0 [&_section>header+div:not(:empty)]:pt-4";

/** Panel with an Edit button in the header. */
export function SectionCard({
  title,
  description,
  onEdit,
  children,
  actions,
}: {
  title: string;
  description?: string;
  onEdit?: () => void;
  children: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <Panel
      title={title}
      description={description}
      actions={
        <>
          {actions}
          {onEdit ? (
            <Button
              size="sm"
              variant="ghost"
              onClick={onEdit}
              aria-label={`Edit ${title.toLowerCase()}`}
            >
              <Pencil /> Edit
            </Button>
          ) : null}
        </>
      }
    >
      {children}
    </Panel>
  );
}

/** Right-hand sheet with a form body and Save / Cancel. */
export function EditSheet({
  open,
  onOpenChange,
  title,
  description,
  children,
  onSave,
  saving,
  saveLabel = "Save changes",
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  title: string;
  description?: string;
  children: ReactNode;
  onSave: () => void;
  saving?: boolean;
  saveLabel?: string;
}) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="flex w-full flex-col gap-0 p-0 sm:max-w-xl">
        <SheetHeader className="border-b px-6 py-4">
          <SheetTitle>{titleNode(title)}</SheetTitle>
          {description ? <SheetDescription>{description}</SheetDescription> : null}
        </SheetHeader>
        <form
          className="flex min-h-0 flex-1 flex-col"
          onSubmit={(e) => {
            e.preventDefault();
            onSave();
          }}
        >
          <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5">{children}</div>
          <SheetActions>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? <Loader2 className="animate-spin" /> : null}
              {saveLabel}
            </Button>
          </SheetActions>
        </form>
      </SheetContent>
    </Sheet>
  );
}

export function mask(value: string, keep = 4) {
  if (!value) return "-";
  return `${"•".repeat(Math.max(4, value.length - keep))}${value.slice(-keep)}`;
}

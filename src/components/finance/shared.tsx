import { useEffect, useRef, useState, type ReactNode } from "react";
import { SheetActions } from "@/components/app/sheet-actions";
import { Paperclip, Plus, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { StatusBadge, type Tone } from "@/components/app/status-badge";
import { MoneyInput, RowMenu, type MenuItem } from "@/components/payroll/common";
import { idr, num } from "@/lib/format";
import { invalidate } from "@/lib/use-api";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { EXPENSE_LINE_TYPES, type ExpenseLine } from "@/lib/api/finance";
import { titleNode } from "@/lib/title-case";

/** Dialog that asks for a note before a consequential action. */
export function ReasonDialog({
  open,
  onOpenChange,
  title,
  description,
  label = "Reason",
  required = true,
  confirmLabel,
  destructive,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  title: string;
  description: ReactNode;
  label?: string;
  required?: boolean;
  confirmLabel: string;
  destructive?: boolean;
  onConfirm: (note: string) => Promise<boolean>;
}) {
  const [note, setNote] = useState("");
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (open) {
      setNote("");
      setTried(false);
    }
  }, [open]);
  const missing = required && !note.trim();
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{titleNode(title)}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <div className="space-y-1.5">
          <label htmlFor="reason-note" className="text-sm font-medium">
            {titleNode(label)}
            {required ? null : (
              <span className="font-normal text-muted-foreground"> (optional)</span>
            )}
          </label>
          <Textarea
            id="reason-note"
            rows={3}
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
          {tried && missing ? (
            <p className="text-xs text-danger">Add a {label.toLowerCase()}.</p>
          ) : null}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            variant={destructive ? "destructive" : "default"}
            disabled={busy}
            onClick={async () => {
              setTried(true);
              if (missing) return;
              setBusy(true);
              const ok = await onConfirm(note.trim());
              setBusy(false);
              if (ok) onOpenChange(false);
            }}
          >
            {busy ? "Saving" : confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** File picker that keeps a list of attached receipt names. */
export function ReceiptPicker({
  files,
  onChange,
  invalid,
}: {
  files: string[];
  onChange: (f: string[]) => void;
  invalid?: boolean;
}) {
  const ref = useRef<HTMLInputElement>(null);
  return (
    <div className="space-y-2">
      <input
        ref={ref}
        type="file"
        multiple
        accept="image/*,application/pdf"
        className="hidden"
        onChange={(e) => {
          const names = Array.from(e.target.files ?? []).map((f) => f.name);
          onChange([...files, ...names.filter((n) => !files.includes(n))]);
          e.target.value = "";
        }}
      />
      {files.length ? (
        <ul className="space-y-1.5">
          {files.map((f) => (
            <li
              key={f}
              className="flex items-center gap-2 rounded-md border bg-muted/30 px-3 py-1.5 text-sm"
            >
              <Paperclip className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
              <span className="min-w-0 flex-1 truncate">{f}</span>
              <button
                type="button"
                aria-label={`Remove ${f}`}
                className="text-muted-foreground hover:text-foreground"
                onClick={() => onChange(files.filter((x) => x !== f))}
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      <Button
        type="button"
        variant="outline"
        size="sm"
        className={invalid ? "border-danger" : undefined}
        onClick={() => ref.current?.click()}
      >
        <Paperclip /> {files.length ? "Add more receipts" : "Attach receipts"}
      </Button>
    </div>
  );
}

/** Editable list of expense lines with a running total. */
export function ExpenseLinesEditor({
  lines,
  onChange,
  compareTo,
}: {
  lines: ExpenseLine[];
  onChange: (l: ExpenseLine[]) => void;
  compareTo?: number;
}) {
  const total = lines.reduce((s, l) => s + (l.amount || 0), 0);
  const set = (i: number, patch: Partial<ExpenseLine>) =>
    onChange(lines.map((l, j) => (j === i ? { ...l, ...patch } : l)));
  return (
    <div className="space-y-2">
      {lines.map((l, i) => (
        <div
          key={i}
          className="grid grid-cols-[1fr_auto] gap-2 rounded-lg border p-2 sm:grid-cols-[10rem_1fr_9rem_auto] sm:border-0 sm:p-0"
        >
          <Select value={l.type} onValueChange={(v) => set(i, { type: v })}>
            <SelectTrigger className="col-span-2 sm:col-span-1" aria-label="Expense type">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {EXPENSE_LINE_TYPES.map((t) => (
                <SelectItem key={t} value={t}>
                  {t}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Input
            className="col-span-2 sm:col-span-1"
            value={l.description}
            onChange={(e) => set(i, { description: e.target.value })}
            placeholder="Description"
            aria-label="Description"
          />
          <MoneyInput
            value={l.amount || ""}
            onChange={(v) => set(i, { amount: v === "" ? 0 : v })}
          />
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="Remove line"
            disabled={lines.length === 1}
            onClick={() => onChange(lines.filter((_, j) => j !== i))}
          >
            <Trash2 />
          </Button>
        </div>
      ))}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => onChange([...lines, { type: "Other", description: "", amount: 0 }])}
        >
          <Plus /> Add line
        </Button>
        <div className="text-right text-sm">
          <span className="text-muted-foreground">Total </span>
          <span className="font-semibold text-foreground">{idr(total)}</span>
          {compareTo !== undefined ? (
            <p
              className={
                total > compareTo
                  ? "text-xs text-danger"
                  : total < compareTo
                    ? "text-xs text-success"
                    : "text-xs text-muted-foreground"
              }
            >
              {total === compareTo
                ? "Matches the advance"
                : total > compareTo
                  ? `${idr(total - compareTo)} over the advance`
                  : `${idr(compareTo - total)} under the advance`}
            </p>
          ) : null}
        </div>
      </div>
    </div>
  );
}

/**
 * Request status for finance lists. Every state is a badge so a column reads
 * alike; the calm ones (paid, settled, cancelled) are neutral.
 */
export function RequestStatus({ status, overdue }: { status: string; overdue?: boolean }) {
  if (overdue) return <StatusBadge tone="danger">Settlement overdue</StatusBadge>;
  if (status === "Pending")
    return (
      <StatusBadge tone="warning" dot>
        Waiting for approval
      </StatusBadge>
    );
  if (status === "Rejected") return <StatusBadge tone="danger">Rejected</StatusBadge>;
  const tone: Tone =
    status === "Approved"
      ? "success"
      : status === "Disbursed" || status === "Active"
        ? "info"
        : "neutral";
  return <StatusBadge tone={tone}>{status}</StatusBadge>;
}

/** The single text action on a row (Review, Disburse, Settle). Doesn't trigger the row click. */
export function RowAction({ children, onClick }: { children: ReactNode; onClick: () => void }) {
  return (
    <Button
      variant="outline"
      size="sm"
      className="h-7"
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
    >
      {children}
    </Button>
  );
}

/**
 * Bulk approve or reject for the selected rows that are waiting approval. Rejecting asks once
 * for a reason that goes on every request.
 */
export function BulkDecision<T extends { id: string; status: string }>({
  selected,
  clear,
  decide,
  noun,
}: {
  selected: T[];
  clear: () => void;
  decide: (row: T, d: "approved" | "rejected", note?: string) => Promise<void>;
  /** Singular and plural, e.g. ["request", "requests"]. */
  noun: [string, string];
}) {
  const [busy, setBusy] = useState(false);
  const [rejecting, setRejecting] = useState(false);
  const pending = selected.filter((r) => r.status === "Pending");
  const word = (n: number) => `${num(n)} ${n === 1 ? noun[0] : noun[1]}`;
  const run = async (d: "approved" | "rejected", note?: string) => {
    setBusy(true);
    const res = await Promise.allSettled(pending.map((r) => decide(r, d, note)));
    const ok = res.filter((x) => x.status === "fulfilled").length;
    const failed = res.length - ok;
    setBusy(false);
    invalidate();
    if (ok) toast.success(`${word(ok)} ${d === "approved" ? "approved" : "rejected"}`);
    if (failed) toast.error(`${word(failed)} couldn't be updated. Open them to check.`);
    clear();
    return ok > 0;
  };
  if (!pending.length)
    return <span className="text-muted-foreground">None of these are waiting approval</span>;
  return (
    <>
      <Button size="sm" disabled={busy} onClick={() => run("approved")}>
        {busy ? "Saving" : `Approve ${word(pending.length)}`}
      </Button>
      <Button size="sm" variant="outline" disabled={busy} onClick={() => setRejecting(true)}>
        Reject
      </Button>
      <ReasonDialog
        open={rejecting}
        onOpenChange={setRejecting}
        title={`Reject ${word(pending.length)}?`}
        description="Each employee sees this reason."
        confirmLabel={`Reject ${word(pending.length)}`}
        destructive
        onConfirm={(note) => run("rejected", note)}
      />
    </>
  );
}

/**
 * Detail sheet with a fixed header and a footer for the actions, so Approve and Reject stay in
 * reach however long the content is.
 */
export function DetailSheet({
  open,
  onOpenChange,
  title,
  status,
  description,
  children,
  primary,
  secondary,
  menu,
  wide,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  title: ReactNode;
  status?: ReactNode;
  description?: ReactNode;
  children: ReactNode;
  primary?: ReactNode;
  secondary?: ReactNode;
  menu?: (MenuItem | null | false | undefined)[];
  wide?: boolean;
}) {
  const hasFooter = primary || secondary || menu?.some(Boolean);
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        className={cn("flex w-full flex-col gap-0 p-0", wide ? "sm:max-w-2xl" : "sm:max-w-lg")}
      >
        <div className="border-b px-6 py-5 pr-12">
          <SheetTitle className="flex flex-wrap items-center gap-2 text-lg">
            {titleNode(title)} {status}
          </SheetTitle>
          {description ? (
            <SheetDescription className="mb-0 mt-1">{description}</SheetDescription>
          ) : null}
        </div>
        <div className="min-h-0 flex-1 space-y-6 overflow-y-auto px-6 py-5">{children}</div>
        {hasFooter ? (
          <SheetActions>
            {secondary}
            {primary}
            {menu?.some(Boolean) ? (
              <div data-fixed>
                <RowMenu items={menu ?? []} variant="outline" />
              </div>
            ) : null}
          </SheetActions>
        ) : null}
      </SheetContent>
    </Sheet>
  );
}

/** Label and value rows divided by lines, for the top of a detail sheet. */
export function FactList({ items }: { items: { label: string; value: ReactNode }[] }) {
  return (
    <dl className="divide-y rounded-lg border text-sm">
      {items.map((it) => (
        <div key={it.label} className="flex items-start justify-between gap-6 px-3 py-2">
          <dt className="shrink-0 text-muted-foreground">{titleNode(it.label)}</dt>
          <dd className="min-w-0 text-right text-foreground">{it.value ?? "-"}</dd>
        </div>
      ))}
    </dl>
  );
}

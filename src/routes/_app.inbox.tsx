import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { SheetActions } from "@/components/app/sheet-actions";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  Check,
  ChevronDown,
  ChevronUp,
  Download,
  Loader2,
  Paperclip,
  Search,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { DetailList, EmptyState, LoadingBlock, PageHeader, Segmented } from "@/components/app/page";
import { PersonAvatar } from "@/components/app/person";
import { StatusBadge } from "@/components/app/status-badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useApi, useMutation } from "@/lib/use-api";
import {
  approveInboxItem,
  bulkApprove,
  listInbox,
  rejectInboxItem,
  type InboxItem,
} from "@/lib/api/inbox";
import { useScope, useSession } from "@/lib/session";
import { fmtDateTime, fmtRelative, idr, num } from "@/lib/format";
import { employeeById } from "@/mocks/data/employees";
import { positionById } from "@/mocks/data/company";
import { cn } from "@/lib/utils";
import { titleNode } from "@/lib/title-case";

export const Route = createFileRoute("/_app/inbox")({
  validateSearch: (s: Record<string, unknown>): { item?: string } => ({
    item: typeof s.item === "string" ? s.item : undefined,
  }),
  component: InboxPage,
});

type StatusView = "pending" | "approved" | "rejected" | "all";

const STATUS_LABEL: Record<string, string> = {
  pending: "Pending",
  approved: "Approved",
  rejected: "Rejected",
  cancelled: "Cancelled",
  waiting: "Waiting",
};

/** Rows shown per type before "Show more" when every type is listed. */
const GROUP_CAP = 8;

function matchesView(i: InboxItem, view: StatusView) {
  return view === "all" || i.status === view || (view === "rejected" && i.status === "cancelled");
}

function isTyping(t: EventTarget | null) {
  const el = t as HTMLElement | null;
  if (!el) return false;
  return (
    el.tagName === "INPUT" ||
    el.tagName === "TEXTAREA" ||
    el.isContentEditable ||
    el.getAttribute("role") === "combobox"
  );
}

function InboxPage() {
  const session = useSession();
  const scope = useScope();
  const search = Route.useSearch();
  const navigate = useNavigate();
  const { data, loading } = useApi(listInbox, []);
  const [view, setView] = useState<StatusView>("pending");
  const [category, setCategory] = useState<string>("all");
  const [q, setQ] = useState("");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [focusId, setFocusId] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(search.item ?? null);
  const [rejecting, setRejecting] = useState<InboxItem[] | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  const approve = useMutation(approveInboxItem);
  const bulk = useMutation(bulkApprove);
  const reject = useMutation(rejectInboxItem);

  const visible = useMemo(() => scope.byEmployee(data ?? []), [data, scope]);

  const categories = useMemo(() => {
    const pending = new Map<string, number>();
    for (const i of visible)
      if (i.status === "pending") pending.set(i.category, (pending.get(i.category) ?? 0) + 1);
    return [...new Set(visible.map((i) => i.category))]
      .sort()
      .map((c) => ({ name: c, pending: pending.get(c) ?? 0 }));
  }, [visible]);

  const counts = useMemo(() => {
    const inCat = visible.filter((i) => category === "all" || i.category === category);
    return {
      pending: inCat.filter((i) => i.status === "pending").length,
      approved: inCat.filter((i) => i.status === "approved").length,
      rejected: inCat.filter((i) => i.status === "rejected" || i.status === "cancelled").length,
      all: inCat.length,
    };
  }, [visible, category]);

  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const out = visible.filter(
      (i) =>
        matchesView(i, view) &&
        (category === "all" || i.category === category) &&
        (!needle ||
          `${employeeById(i.employeeId)?.fullName} ${i.title} ${i.summary} ${i.category}`
            .toLowerCase()
            .includes(needle)),
    );
    // A queue works oldest first; history reads newest first.
    return out.sort((a, b) =>
      view === "pending"
        ? a.submittedAt.localeCompare(b.submittedAt)
        : b.submittedAt.localeCompare(a.submittedAt),
    );
  }, [visible, view, category, q]);

  const groups = useMemo(() => {
    const withAmount = (items: InboxItem[]) => items.some((i) => i.amount);
    if (category !== "all")
      return [{ name: category, items: rows, shown: rows, hasAmount: withAmount(rows) }];
    const m = new Map<string, InboxItem[]>();
    for (const r of rows) m.set(r.category, [...(m.get(r.category) ?? []), r]);
    return [...m.entries()]
      .sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]))
      .map(([name, items]) => ({
        name,
        items,
        shown: expanded.has(name) ? items : items.slice(0, GROUP_CAP),
        hasAmount: withAmount(items),
      }));
  }, [rows, category, expanded]);

  /** Every row on screen, in order, for keyboard movement. */
  const flat = useMemo(() => groups.flatMap((g) => g.shown), [groups]);
  const selectable = view === "pending";
  const selectedRows = rows.filter((r) => selected.has(r.id));
  // Super Admin gives the final word; anyone else only acts on their own turn.
  const isSuper = session.role.key === "super-admin";
  const canDecide = (it: InboxItem) =>
    it.status === "pending" &&
    (isSuper ||
      it.steps.find((x) => x.status === "waiting" || x.status === "pending")?.approverId ===
        session.employee.id);
  const decidable = selectedRows.filter(canDecide);

  // Drop selections that left the list (approved, filtered out).
  useEffect(() => {
    setSelected((s) => {
      const ids = new Set(rows.map((r) => r.id));
      const next = new Set([...s].filter((id) => ids.has(id)));
      return next.size === s.size ? s : next;
    });
  }, [rows]);

  const open = visible.find((r) => r.id === openId) ?? null;
  const openIndex = open ? flat.findIndex((r) => r.id === open.id) : -1;

  const closeSheet = useCallback(() => {
    setOpenId(null);
    if (search.item) navigate({ to: "/inbox", search: {}, replace: true });
  }, [navigate, search.item]);

  const openRow = (r: InboxItem) => {
    setFocusId(r.id);
    setOpenId(r.id);
  };

  const step = (delta: number) => {
    if (!flat.length) return;
    const cur = flat.findIndex((r) => r.id === (openId ?? focusId));
    const next = flat[Math.min(flat.length - 1, Math.max(0, cur + delta))]!;
    setFocusId(next.id);
    if (openId) setOpenId(next.id);
  };

  const toggle = (id: string, on?: boolean) =>
    setSelected((s) => {
      const n = new Set(s);
      if (on ?? !n.has(id)) n.add(id);
      else n.delete(id);
      return n;
    });

  const doApprove = async (item: InboxItem) => {
    if (!canDecide(item)) {
      toast.error("Only Super Admin or the approver whose turn it is can approve this.");
      return;
    }
    const idx = flat.findIndex((r) => r.id === item.id);
    const next = view === "pending" ? (flat[idx + 1] ?? flat[idx - 1]) : null;
    try {
      await approve.run(item.id, session.employee.id);
      toast.success("Request approved", {
        description: `${item.title} for ${employeeById(item.employeeId)?.fullName}`,
      });
      if (view === "pending") {
        if (next) {
          setOpenId(next.id);
          setFocusId(next.id);
        } else closeSheet();
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't approve this request.");
    }
  };

  const doBulkApprove = async () => {
    const ids = decidable.map((r) => r.id);
    try {
      const n = await bulk.run(ids, session.employee.id);
      toast.success(n === 1 ? "Request approved" : `${num(n)} requests approved`);
      setSelected(new Set());
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't approve these requests.");
    }
  };

  const exportCsv = () => {
    const esc = (v: unknown) => {
      const s = v === null || v === undefined ? "" : String(v);
      return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const header = ["Requested by", "Type", "Request", "Details", "Amount", "Submitted", "Status"];
    const body = rows.map((r) =>
      [
        employeeById(r.employeeId)?.fullName,
        r.category,
        r.title,
        r.summary,
        r.amount ?? "",
        fmtDateTime(r.submittedAt),
        STATUS_LABEL[r.status] ?? r.status,
      ]
        .map(esc)
        .join(","),
    );
    const blob = new Blob([[header.join(","), ...body].join("\n")], {
      type: "text/csv;charset=utf-8",
    });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "inbox-requests.csv";
    a.click();
    toast.success(`Exported ${num(rows.length)} requests`);
  };

  // Keyboard: J/K or arrows move, Enter opens, X selects, A/R decide in the sheet.
  const keyState = useRef({
    step,
    doApprove,
    openRow,
    toggle,
    flat,
    focusId,
    open,
    rejecting,
    canDecide,
  });
  keyState.current = {
    step,
    doApprove,
    openRow,
    toggle,
    flat,
    focusId,
    open,
    rejecting,
    canDecide,
  };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const k = keyState.current;
      if (e.metaKey || e.ctrlKey || e.altKey || k.rejecting || isTyping(e.target)) return;
      const key = e.key.toLowerCase();
      if (key === "/") {
        e.preventDefault();
        searchRef.current?.focus();
      } else if (key === "j" || e.key === "ArrowDown") {
        e.preventDefault();
        k.step(1);
      } else if (key === "k" || e.key === "ArrowUp") {
        e.preventDefault();
        k.step(-1);
      } else if (!k.open && (e.key === "Enter" || key === "o")) {
        const r = k.flat.find((x) => x.id === k.focusId) ?? k.flat[0];
        if (r) {
          e.preventDefault();
          k.openRow(r);
        }
      } else if (!k.open && key === "x" && k.focusId) {
        k.toggle(k.focusId);
      } else if (!k.open && e.key === "Escape") {
        setSelected(new Set());
      } else if (k.open?.status === "pending" && key === "a") {
        e.preventDefault();
        k.doApprove(k.open);
      } else if (k.open && k.canDecide(k.open) && key === "r") {
        e.preventDefault();
        setRejecting([k.open]);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    if (focusId && !openId)
      document.getElementById(`row-${focusId}`)?.scrollIntoView({ block: "nearest" });
  }, [focusId, openId]);

  const allSelected = rows.length > 0 && selectedRows.length === rows.length;
  const pendingTotal = visible.filter((i) => i.status === "pending").length;

  return (
    <div className="pb-20">
      <PageHeader
        title="Inbox"
        actions={
          <Button variant="outline" onClick={exportCsv} disabled={!rows.length}>
            <Download /> Export
          </Button>
        }
        className="mb-4"
      />
      <Segmented
        value={view}
        onChange={(v) => {
          setView(v);
          setSelected(new Set());
          setFocusId(null);
        }}
        options={[
          { value: "pending", label: "Pending", count: counts.pending },
          { value: "approved", label: "Approved", count: counts.approved },
          { value: "rejected", label: "Rejected", count: counts.rejected },
          { value: "all", label: "All", count: counts.all },
        ]}
      />

      <div className="mt-6 grid gap-6 lg:grid-cols-[200px_minmax(0,1fr)]">
        <nav aria-label="Request types" className="hidden lg:block">
          <div className="mb-2 px-3 text-xs font-medium text-muted-foreground">Request type</div>
          <div className="space-y-0.5">
            <TypeButton
              active={category === "all"}
              onClick={() => setCategory("all")}
              label="All types"
              count={pendingTotal}
            />
            {categories.map((c) => (
              <TypeButton
                key={c.name}
                active={category === c.name}
                onClick={() => setCategory(c.name)}
                label={c.name}
                count={c.pending}
              />
            ))}
          </div>
        </nav>

        <section className="min-w-0 rounded-xl border bg-card shadow-[0_1px_2px_rgba(58,18,54,0.04)]">
          <div className="flex flex-wrap items-center gap-3 border-b px-4 py-3">
            {selectable ? (
              <Checkbox
                aria-label="Select all requests"
                checked={allSelected ? true : selectedRows.length ? "indeterminate" : false}
                onCheckedChange={(v) => setSelected(v ? new Set(rows.map((r) => r.id)) : new Set())}
                disabled={!rows.length}
              />
            ) : null}
            <div className="relative w-full sm:w-64">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                ref={searchRef}
                value={q}
                onChange={(e) => setQ(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Escape") {
                    setQ("");
                    e.currentTarget.blur();
                  }
                }}
                placeholder="Search requests"
                className="h-9 pl-8"
              />
            </div>
            <div className="w-full sm:w-48 lg:hidden">
              <Select value={category} onValueChange={setCategory}>
                <SelectTrigger className="h-9">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All types</SelectItem>
                  {categories.map((c) => (
                    <SelectItem key={c.name} value={c.name}>
                      {c.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="ml-auto hidden items-center gap-3 text-xs text-muted-foreground xl:flex">
              <span>
                <Kbd>J</Kbd> <Kbd>K</Kbd> move
              </span>
              <span>
                <Kbd>Enter</Kbd> review
              </span>
              {selectable ? (
                <span>
                  <Kbd>X</Kbd> select
                </span>
              ) : null}
            </div>
          </div>

          {loading && !data ? (
            <LoadingBlock />
          ) : !rows.length ? (
            <EmptyState
              icon={q ? Search : Check}
              title={
                q
                  ? "No requests match your search."
                  : view === "pending"
                    ? "You're all caught up."
                    : "No requests here."
              }
              action={
                q ? (
                  <Button variant="outline" size="sm" onClick={() => setQ("")}>
                    Clear search
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <div role="listbox" aria-label="Requests" aria-multiselectable={selectable}>
              {groups.map((g) => {
                const groupSelected = g.items.filter((r) => selected.has(r.id)).length;
                return (
                  <div key={g.name} role="group" aria-label={g.name}>
                    {category === "all" ? (
                      <div className="flex h-9 items-center gap-3 border-b bg-muted/40 px-4 text-[14px]">
                        {selectable ? (
                          <Checkbox
                            aria-label={`Select all ${g.name} requests`}
                            checked={
                              groupSelected === g.items.length
                                ? true
                                : groupSelected
                                  ? "indeterminate"
                                  : false
                            }
                            onCheckedChange={(v) =>
                              setSelected((s) => {
                                const n = new Set(s);
                                g.items.forEach((r) => (v ? n.add(r.id) : n.delete(r.id)));
                                return n;
                              })
                            }
                          />
                        ) : null}
                        <span className="font-medium">{g.name}</span>
                        <span className="text-muted-foreground tabular">{num(g.items.length)}</span>
                      </div>
                    ) : null}
                    {g.shown.map((r) => (
                      <RequestRow
                        key={r.id}
                        item={r}
                        focused={focusId === r.id}
                        selectable={selectable}
                        selected={selected.has(r.id)}
                        showStatus={view !== "pending"}
                        hasAmount={g.hasAmount}
                        onSelect={(v) => toggle(r.id, v)}
                        onOpen={() => openRow(r)}
                      />
                    ))}
                    {g.items.length > g.shown.length ? (
                      <button
                        type="button"
                        onClick={() => setExpanded((s) => new Set(s).add(g.name))}
                        className="flex h-10 w-full cursor-pointer items-center border-b px-4 text-left text-sm text-muted-foreground hover:bg-muted/40 hover:text-foreground"
                      >
                        Show {num(g.items.length - g.shown.length)} More
                      </button>
                    ) : null}
                  </div>
                );
              })}
              <div className="px-4 py-2.5 text-xs text-muted-foreground tabular">
                {num(rows.length)} {rows.length === 1 ? "request" : "requests"}
              </div>
            </div>
          )}
        </section>
      </div>

      {selectable && selectedRows.length ? (
        <div className="fixed inset-x-0 bottom-6 z-30 flex justify-center px-4 lg:pl-[248px]">
          <div className="flex items-center gap-2 rounded-xl border bg-card p-2 pl-4 shadow-lg">
            <span className="mr-2 text-sm font-medium tabular">
              {num(selectedRows.length)} selected
            </span>
            {decidable.length ? (
              <>
                <Button variant="outline" size="sm" onClick={() => setRejecting(decidable)}>
                  Reject
                </Button>
                <Button size="sm" onClick={doBulkApprove} disabled={bulk.pending}>
                  {bulk.pending ? <Loader2 className="animate-spin" /> : <Check />}
                  Approve{" "}
                  {decidable.length === 1 ? "1 request" : `${num(decidable.length)} requests`}
                </Button>
              </>
            ) : (
              <span className="px-1 text-sm text-muted-foreground">
                Waiting for Super Admin or the approver
              </span>
            )}
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8"
              onClick={() => setSelected(new Set())}
              aria-label="Clear selection"
            >
              <X />
            </Button>
          </div>
        </div>
      ) : null}

      <Sheet open={!!open} onOpenChange={(o) => !o && closeSheet()}>
        <SheetContent className="flex w-full flex-col gap-0 p-0 sm:max-w-lg">
          {open ? (
            <RequestDetail
              item={open}
              me={session.employee.id}
              position={openIndex >= 0 ? { index: openIndex, total: flat.length } : null}
              onPrev={() => step(-1)}
              onNext={() => step(1)}
              canDecide={canDecide(open)}
              onApprove={() => doApprove(open)}
              onReject={() => setRejecting([open])}
              busy={approve.pending}
            />
          ) : null}
        </SheetContent>
      </Sheet>

      <RejectDialog
        items={rejecting}
        onClose={() => setRejecting(null)}
        onConfirm={async (note) => {
          if (!rejecting) return;
          const single = rejecting.length === 1 ? rejecting[0]! : null;
          const idx = single ? flat.findIndex((r) => r.id === single.id) : -1;
          const next = single && view === "pending" ? (flat[idx + 1] ?? flat[idx - 1]) : null;
          try {
            for (const it of rejecting) await reject.run(it.id, session.employee.id, note);
            toast.success(
              rejecting.length > 1 ? `${rejecting.length} requests rejected` : "Request rejected",
            );
            if (rejecting.length > 1) setSelected(new Set());
            if (single && openId === single.id && view === "pending") {
              if (next) {
                setOpenId(next.id);
                setFocusId(next.id);
              } else closeSheet();
            }
            setRejecting(null);
          } catch (e) {
            toast.error(e instanceof Error ? e.message : "Couldn't reject this request.");
          }
        }}
        busy={reject.pending}
      />
    </div>
  );
}

function Kbd({ children }: { children: ReactNode }) {
  return (
    <kbd className="inline-flex h-5 min-w-5 items-center justify-center rounded border bg-muted px-1 font-sans text-[12px] font-medium text-muted-foreground">
      {children}
    </kbd>
  );
}

function TypeButton({
  active,
  onClick,
  label,
  count,
}: {
  active: boolean;
  onClick: () => void;
  label: string;
  count: number;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-current={active}
      className={cn(
        "flex h-8 w-full cursor-pointer items-center justify-between gap-3 rounded-lg px-3 text-left text-sm transition-colors",
        active
          ? "bg-card font-medium text-foreground shadow-sm ring-1 ring-border"
          : "text-muted-foreground hover:bg-card/70 hover:text-foreground",
      )}
    >
      <span className="truncate">{titleNode(label)}</span>
      {count ? <span className="text-xs text-muted-foreground tabular">{num(count)}</span> : null}
    </button>
  );
}

function RequestRow({
  item,
  focused,
  selectable,
  selected,
  showStatus,
  hasAmount,
  onSelect,
  onOpen,
}: {
  item: InboxItem;
  focused: boolean;
  selectable: boolean;
  selected: boolean;
  showStatus: boolean;
  hasAmount: boolean;
  onSelect: (v: boolean) => void;
  onOpen: () => void;
}) {
  const e = employeeById(item.employeeId);
  return (
    <div
      id={`row-${item.id}`}
      role="option"
      aria-selected={selected}
      tabIndex={-1}
      onClick={onOpen}
      className={cn(
        "relative flex h-11 cursor-pointer items-center gap-3 border-b px-4 text-sm transition-colors hover:bg-muted/50",
        selected && "bg-magenta-soft/40 hover:bg-magenta-soft/60",
        focused &&
          "bg-muted/60 before:absolute before:inset-y-0 before:left-0 before:w-0.5 before:bg-primary",
      )}
    >
      {selectable ? (
        <span onClick={(ev) => ev.stopPropagation()} className="flex">
          <Checkbox
            aria-label={`Select request from ${e?.fullName}`}
            checked={selected}
            onCheckedChange={(v) => onSelect(!!v)}
          />
        </span>
      ) : null}
      <span className="flex w-32 shrink-0 items-center gap-2.5 sm:w-40">
        {e ? <PersonAvatar id={e.id} name={e.fullName} hue={e.avatarHue} size={24} /> : null}
        <span className="truncate font-medium">{e?.fullName ?? "-"}</span>
      </span>
      <span className="min-w-0 flex-1 truncate md:max-w-[15rem] md:flex-none md:basis-[13rem] xl:basis-[15rem]">
        {item.title}
      </span>
      <span className="hidden min-w-0 flex-1 truncate text-muted-foreground md:block">
        {item.summary}
      </span>
      {hasAmount ? (
        <span className="hidden w-32 shrink-0 whitespace-nowrap text-right tabular lg:block">
          {item.amount ? idr(item.amount) : ""}
        </span>
      ) : null}
      {showStatus ? (
        <span className="hidden w-24 shrink-0 text-right sm:block">
          {item.status === "approved" ? (
            <StatusBadge tone="success">Approved</StatusBadge>
          ) : (
            <StatusBadge>{STATUS_LABEL[item.status] ?? item.status}</StatusBadge>
          )}
        </span>
      ) : null}
      <span className="hidden w-[5.5rem] shrink-0 whitespace-nowrap text-right text-muted-foreground tabular sm:block">
        {fmtRelative(item.submittedAt)}
      </span>
    </div>
  );
}

function RequestDetail({
  item,
  me,
  position,
  onPrev,
  onNext,
  onApprove,
  onReject,
  busy,
  canDecide,
}: {
  canDecide: boolean;
  item: InboxItem;
  me: string;
  position: { index: number; total: number } | null;
  onPrev: () => void;
  onNext: () => void;
  onApprove: () => void;
  onReject: () => void;
  busy: boolean;
}) {
  const e = employeeById(item.employeeId);
  const current =
    item.status === "pending"
      ? item.steps.findIndex((s) => s.status === "pending" || s.status === "waiting")
      : -1;
  return (
    <>
      <SheetHeader className="space-y-1 border-b px-6 pb-5 pt-5 text-left">
        <div className="flex items-center gap-2 pr-8 text-xs text-muted-foreground">
          <span>{item.category}</span>
          {position ? (
            <span className="ml-auto flex items-center gap-1">
              <span className="tabular">
                {num(position.index + 1)} of {num(position.total)}
              </span>
              <Button
                variant="ghost"
                size="icon"
                className="h-7 w-7"
                onClick={onPrev}
                disabled={position.index === 0}
                aria-label="Previous request"
              >
                <ChevronUp />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                className="h-7 w-7"
                onClick={onNext}
                disabled={position.index >= position.total - 1}
                aria-label="Next request"
              >
                <ChevronDown />
              </Button>
            </span>
          ) : null}
        </div>
        <SheetTitle className="text-lg leading-snug">{item.title}</SheetTitle>
        <SheetDescription>{item.summary}</SheetDescription>
        {item.status !== "pending" ? (
          <div className="pt-1">
            <StatusBadge>{STATUS_LABEL[item.status] ?? item.status}</StatusBadge>
          </div>
        ) : null}
      </SheetHeader>

      <div className="flex-1 space-y-6 overflow-y-auto px-6 py-5">
        {e ? (
          <div className="flex items-center gap-3">
            <PersonAvatar id={e.id} name={e.fullName} hue={e.avatarHue} size={36} />
            <div className="min-w-0 flex-1 leading-tight">
              <Link
                to="/employees/$employeeId"
                params={{ employeeId: e.id }}
                className="block truncate text-sm font-medium hover:text-primary"
              >
                {e.fullName}
              </Link>
              <div className="truncate text-xs text-muted-foreground">
                {positionById(e.positionId)?.name}, {e.employeeId}
              </div>
            </div>
          </div>
        ) : null}

        <DetailList
          columns={2}
          items={[
            ...(item.amount ? [{ label: "Amount", value: idr(item.amount) }] : []),
            ...item.details,
            { label: "Submitted", value: fmtDateTime(item.submittedAt) },
          ]}
        />

        {item.attachmentPath ? (
          <a
            href={item.attachmentPath}
            className="inline-flex items-center gap-2 text-sm font-medium text-primary hover:underline"
          >
            <Paperclip className="h-4 w-4" /> View attachment
          </a>
        ) : null}

        <section>
          <h3 className="mb-3 text-[16px] font-semibold">Approval Chain</h3>
          <ol>
            {item.steps.map((s, i) => {
              const a = employeeById(s.approverId);
              const isCurrent = i === current;
              const done = s.status === "approved";
              const bad = s.status === "rejected" || s.status === "cancelled";
              return (
                <li key={i} className="relative flex gap-3 pb-5 last:pb-0">
                  {i < item.steps.length - 1 ? (
                    <span className="absolute left-[11px] top-7 h-[calc(100%-1.75rem)] w-px bg-border" />
                  ) : null}
                  <span
                    className={cn(
                      "mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[12px] font-semibold",
                      done && "bg-success-soft text-success",
                      bad && "bg-danger-soft text-danger",
                      isCurrent && "bg-magenta-soft text-primary ring-2 ring-primary/30",
                      !done && !bad && !isCurrent && "bg-muted text-muted-foreground",
                    )}
                  >
                    {done ? (
                      <Check className="h-3.5 w-3.5" />
                    ) : bad ? (
                      <X className="h-3.5 w-3.5" />
                    ) : (
                      i + 1
                    )}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-3">
                      <span className="truncate text-sm font-medium">
                        {a?.fullName ?? "Approver"}
                        {s.approverId === me ? (
                          <span className="font-normal text-muted-foreground"> (you)</span>
                        ) : null}
                      </span>
                      <span className="shrink-0 text-xs text-muted-foreground">
                        {isCurrent
                          ? "Waiting now"
                          : s.actedAt
                            ? fmtDateTime(s.actedAt)
                            : (STATUS_LABEL[s.status] ?? s.status)}
                      </span>
                    </div>
                    <div className="truncate text-xs text-muted-foreground">
                      {a ? positionById(a.positionId)?.name : ""}
                      {done ? ", approved" : bad ? `, ${s.status}` : ""}
                    </div>
                    {s.note ? (
                      <p className="mt-2 rounded-md bg-muted px-3 py-2 text-sm">{s.note}</p>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ol>
        </section>

        {item.href ? (
          <Link
            to={item.href}
            className="inline-block text-sm font-medium text-primary hover:underline"
          >
            Open in {item.category}
          </Link>
        ) : null}
      </div>

      {item.status === "pending" && !canDecide ? (
        <div className="border-t px-6 py-4 text-sm text-muted-foreground">
          Waiting for{" "}
          <span className="font-medium text-foreground">
            {employeeById(item.steps[current]?.approverId)?.fullName ?? "the approver"}
          </span>
          . Only Super Admin or the approver whose turn it is can approve or reject.
        </div>
      ) : item.status === "pending" ? (
        <SheetActions
          note={
            <p className="hidden text-xs text-muted-foreground sm:block">
              <Kbd>A</Kbd> approve <Kbd>R</Kbd> reject
            </p>
          }
        >
          <Button variant="outline" className="text-danger hover:text-danger" onClick={onReject}>
            <X /> Reject
          </Button>
          <Button onClick={onApprove} disabled={busy}>
            {busy ? <Loader2 className="animate-spin" /> : <Check />} Approve
          </Button>
        </SheetActions>
      ) : null}
    </>
  );
}

function RejectDialog({
  items,
  onClose,
  onConfirm,
  busy,
}: {
  items: InboxItem[] | null;
  onClose: () => void;
  onConfirm: (note: string) => Promise<void>;
  busy: boolean;
}) {
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const submit = async () => {
    if (note.trim().length < 5) {
      setError("Write a short reason so the employee knows what to change.");
      return;
    }
    await onConfirm(note.trim());
    setNote("");
  };
  const single = items && items.length === 1 ? items[0]! : null;
  return (
    <Dialog
      open={!!items}
      onOpenChange={(o) => {
        if (!o) {
          onClose();
          setNote("");
          setError(null);
        }
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {single ? "Reject request" : `Reject ${items?.length ?? 0} requests`}
          </DialogTitle>
          <DialogDescription>
            {single
              ? `${single.title} for ${employeeById(single.employeeId)?.fullName}. They see your reason in the app and by email.`
              : "Each employee sees your reason in the app and by email."}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-1.5">
          <Label htmlFor="reject-note">Reason</Label>
          <Textarea
            id="reject-note"
            value={note}
            autoFocus
            onChange={(e) => {
              setNote(e.target.value);
              setError(null);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
                e.preventDefault();
                void submit();
              }
            }}
            placeholder="For example: overlaps with the stock opname schedule"
            rows={3}
          />
          {error ? <p className="text-xs text-danger">{error}</p> : null}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="destructive" disabled={busy} onClick={submit}>
            {busy ? <Loader2 className="animate-spin" /> : null}
            {single ? "Reject request" : `Reject ${items?.length ?? 0} requests`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

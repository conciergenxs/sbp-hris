import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { SheetActions } from "@/components/app/sheet-actions";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { BellRing, Check, ChevronDown, ChevronUp, Loader2, Paperclip, X } from "lucide-react";
import { toast } from "sonner";
import { DetailList, PageHeader, Segmented } from "@/components/app/page";
import { DataTable, type Column } from "@/components/app/data-table";
import { EmployeeCell, PersonAvatar } from "@/components/app/person";
import { StatusBadge } from "@/components/app/status-badge";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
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
import { remindHiringUser } from "@/lib/api/recruitment";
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

type StatusView = "pending" | "approved" | "rejected";

/** The left rail groups request types by the module they come from. */
const TYPE_GROUPS: { label: string; types: string[] }[] = [
  { label: "Time", types: ["Time off", "Overtime", "Attendance", "Change shift"] },
  { label: "Finance", types: ["Reimbursement", "Loan"] },
  {
    label: "Employee",
    types: ["Employee data", "Transfer", "Resignation", "Manpower planning"],
  },
  { label: "Payroll", types: ["Payroll"] },
  { label: "Recruitment", types: ["Recruitment"] },
];

const STATUS_LABEL: Record<string, string> = {
  pending: "Pending",
  approved: "Approved",
  rejected: "Rejected",
  cancelled: "Cancelled",
  waiting: "Waiting",
};

function matchesView(i: InboxItem, view: StatusView) {
  return i.status === view || (view === "rejected" && i.status === "cancelled");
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
  const [category, setCategory] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(search.item ?? null);
  const [rejecting, setRejecting] = useState<InboxItem[] | null>(null);

  const approve = useMutation(approveInboxItem);
  const bulk = useMutation(bulkApprove);
  const reject = useMutation(rejectInboxItem);

  const visible = useMemo(() => scope.byEmployee(data ?? []), [data, scope]);
  /** Types that have requests, grouped for the rail; anything unlisted goes under Other. */
  const groups = useMemo(() => {
    const present = new Set(visible.map((i) => i.category as string));
    const known = new Set(TYPE_GROUPS.flatMap((g) => g.types));
    const other = [...present].filter((c) => !known.has(c)).sort();
    return [
      ...TYPE_GROUPS.map((g) => ({ ...g, types: g.types.filter((t) => present.has(t)) })),
      { label: "Other", types: other },
    ].filter((g) => g.types.length);
  }, [visible]);

  const counts = useMemo(() => {
    const inCat = visible.filter((i) => !category || i.category === category);
    return {
      pending: inCat.filter((i) => matchesView(i, "pending")).length,
      approved: inCat.filter((i) => matchesView(i, "approved")).length,
      rejected: inCat.filter((i) => matchesView(i, "rejected")).length,
    };
  }, [visible, category]);

  // A queue works oldest first; history reads newest first.
  const rows = useMemo(
    () =>
      visible
        .filter((i) => matchesView(i, view))
        .sort((a, b) =>
          view === "pending"
            ? a.submittedAt.localeCompare(b.submittedAt)
            : b.submittedAt.localeCompare(a.submittedAt),
        ),
    [visible, view],
  );

  const perType = useMemo(() => {
    const m = new Map<string, number>();
    for (const i of rows) m.set(i.category, (m.get(i.category) ?? 0) + 1);
    return m;
  }, [rows]);

  /** The rows the table shows, in order, for previous/next in the review drawer. */
  const queue = useMemo(
    () => rows.filter((i) => !category || i.category === category),
    [rows, category],
  );

  // Super Admin gives the final word; anyone else only acts on their own turn.
  // Payroll is the exception: there a Super Admin skips the chain on the run
  // page instead of approving in the approver's place.
  const isSuper = session.role.key === "super-admin";
  const canDecide = (it: InboxItem) =>
    it.status === "pending" &&
    // Hiring decisions are made in Recruitment, where the full review is.
    !it.decideIn &&
    ((isSuper && it.category !== "Payroll") ||
      it.steps.find((x) => x.status === "waiting" || x.status === "pending")?.approverId ===
        session.employee.id);

  const open = visible.find((r) => r.id === openId) ?? null;
  const openIndex = open ? queue.findIndex((r) => r.id === open.id) : -1;

  const closeSheet = useCallback(() => {
    setOpenId(null);
    if (search.item) navigate({ to: "/inbox", search: {}, replace: true });
  }, [navigate, search.item]);

  const step = (delta: number) => {
    if (openIndex < 0) return;
    const next = queue[Math.min(queue.length - 1, Math.max(0, openIndex + delta))];
    if (next) setOpenId(next.id);
  };

  /** After a decision on the pending tab, move straight to the next request. */
  const advanceFrom = (item: InboxItem) => {
    if (view !== "pending" || openId !== item.id) return;
    const idx = queue.findIndex((r) => r.id === item.id);
    const next = queue[idx + 1] ?? queue[idx - 1];
    if (next) setOpenId(next.id);
    else closeSheet();
  };

  const doApprove = async (item: InboxItem) => {
    if (!canDecide(item)) {
      toast.error("Only Super Admin or the approver whose turn it is can approve this.");
      return;
    }
    try {
      await approve.run(item.id, session.employee.id);
      toast.success("Request approved", {
        description: `${item.title} for ${employeeById(item.employeeId)?.fullName}`,
      });
      advanceFrom(item);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't approve this request.");
    }
  };

  const doBulkApprove = async (items: InboxItem[], clear: () => void) => {
    try {
      const n = await bulk.run(
        items.map((r) => r.id),
        session.employee.id,
      );
      toast.success(n === 1 ? "Request approved" : `${num(n)} requests approved`);
      clear();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't approve these requests.");
    }
  };

  // In the drawer: arrows or J/K step through the list, A approves, R rejects.
  const keyState = useRef({ step, doApprove, open, rejecting, canDecide });
  keyState.current = { step, doApprove, open, rejecting, canDecide };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const k = keyState.current;
      if (!k.open || e.metaKey || e.ctrlKey || e.altKey || k.rejecting || isTyping(e.target))
        return;
      const key = e.key.toLowerCase();
      if (key === "j" || e.key === "ArrowDown") {
        e.preventDefault();
        k.step(1);
      } else if (key === "k" || e.key === "ArrowUp") {
        e.preventDefault();
        k.step(-1);
      } else if (k.canDecide(k.open) && key === "a") {
        e.preventDefault();
        k.doApprove(k.open);
      } else if (k.canDecide(k.open) && key === "r") {
        e.preventDefault();
        setRejecting([k.open]);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const columns: Column<InboxItem>[] = [
    {
      key: "employee",
      header: "Employee name",
      cell: (r) =>
        r.subject ? (
          <span className="flex min-w-0 items-center gap-2.5">
            <PersonAvatar name={r.subject.name} hue={r.subject.hue} size={28} />
            <span className="truncate font-medium">{r.subject.name}</span>
          </span>
        ) : (
          <EmployeeCell employeeId={r.employeeId} link={false} />
        ),
      sort: (r) => r.subject?.name ?? employeeById(r.employeeId)?.fullName,
      className: "max-w-[220px]",
    },
    {
      key: "request",
      // The title already names the kind of request, so it doubles as the type column.
      header: "Type",
      cell: (r) => (
        <span className="block max-w-[200px] truncate" title={r.title}>
          {r.title}
        </span>
      ),
      sort: (r) => r.title,
    },
    {
      key: "details",
      header: "Details",
      cell: (r) => (
        <span className="block max-w-[220px] truncate text-muted-foreground" title={r.summary}>
          {r.summary}
        </span>
      ),
      hideOnMobile: true,
    },
    {
      key: "submitted",
      header: "Submitted",
      cell: (r) => (
        <span
          className="whitespace-nowrap text-muted-foreground"
          title={fmtDateTime(r.submittedAt)}
        >
          {fmtRelative(r.submittedAt)}
        </span>
      ),
      sort: (r) => r.submittedAt,
    },
    ...(view === "rejected"
      ? [
          {
            key: "status",
            header: "Status",
            cell: (r: InboxItem) => <StatusBadge>{STATUS_LABEL[r.status] ?? r.status}</StatusBadge>,
          },
        ]
      : []),
  ];

  const statusTabs = (
    <Segmented
      value={view}
      onChange={(v) => setView(v)}
      options={[
        { value: "pending", label: "Pending", count: counts.pending },
        { value: "approved", label: "Approved", count: counts.approved },
        { value: "rejected", label: "Rejected", count: counts.rejected },
      ]}
    />
  );

  return (
    <div className="pb-20">
      <PageHeader title="Inbox" className="mb-4" />
      <div className="grid items-start gap-8 lg:grid-cols-[216px_minmax(0,1fr)]">
        <nav aria-label="Request types" className="space-y-5 lg:sticky lg:top-20">
          <ul>
            <TypeItem
              label="All requests"
              count={rows.length}
              active={!category}
              onClick={() => setCategory(null)}
            />
          </ul>
          {groups.map((g) => (
            <div key={g.label}>
              <p className="mb-1 px-2.5 text-xs font-medium text-muted-foreground">{g.label}</p>
              <ul className="space-y-0.5">
                {g.types.map((t) => (
                  <TypeItem
                    key={t}
                    label={t}
                    count={perType.get(t) ?? 0}
                    active={category === t}
                    onClick={() => setCategory(t)}
                  />
                ))}
              </ul>
            </div>
          ))}
        </nav>

        <div className="min-w-0">
          <DataTable
            layout="detached"
            key={`${view}-${category ?? "all"}`}
            toolbarStart={statusTabs}
            rows={data ? queue : undefined}
            loading={loading}
            columns={columns}
            rowKey={(r) => r.id}
            onRowClick={(r) => setOpenId(r.id)}
            searchText={(r) => {
              const e = employeeById(r.employeeId);
              return `${r.subject?.name ?? ""} ${e?.fullName} ${e?.employeeId} ${r.category} ${r.title} ${r.summary}`;
            }}
            searchPlaceholder="Search requests"
            selectable={view === "pending"}
            bulkActions={(sel, clear) => {
              const decidable = sel.filter(canDecide);
              if (!decidable.length)
                return (
                  <span className="px-1 text-sm text-muted-foreground">
                    {sel.every((i) => i.decideIn)
                      ? "Decided in Recruitment"
                      : "Waiting for Super Admin or the approver"}
                  </span>
                );
              return (
                <>
                  <Button
                    size="sm"
                    variant="outline"
                    className="text-danger hover:text-danger"
                    onClick={() => setRejecting(decidable)}
                  >
                    <X /> Reject
                  </Button>
                  <Button
                    size="sm"
                    onClick={() => doBulkApprove(decidable, clear)}
                    disabled={bulk.pending}
                  >
                    {bulk.pending ? <Loader2 className="animate-spin" /> : <Check />}
                    Approve{" "}
                    {decidable.length === 1 ? "1 Request" : `${num(decidable.length)} Requests`}
                  </Button>
                </>
              );
            }}
            emptyTitle={view === "pending" ? "You're all caught up." : "No requests here."}
          />
        </div>
      </div>

      <Sheet open={!!open} onOpenChange={(o) => !o && closeSheet()}>
        <SheetContent className="flex w-full flex-col gap-0 p-0 sm:max-w-lg">
          {open ? (
            <RequestDetail
              item={open}
              me={session.employee.id}
              position={openIndex >= 0 ? { index: openIndex, total: queue.length } : null}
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
          try {
            for (const it of rejecting) await reject.run(it.id, session.employee.id, note);
            toast.success(
              rejecting.length > 1 ? `${rejecting.length} requests rejected` : "Request rejected",
            );
            if (single) advanceFrom(single);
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

/** One request type in the left rail, styled like the Settings navigation. */
function TypeItem({
  label,
  count,
  active,
  onClick,
}: {
  label: string;
  count: number;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <li>
      <button
        type="button"
        onClick={onClick}
        aria-current={active ? "true" : undefined}
        className={cn(
          "flex h-8 w-full cursor-pointer items-center gap-2 rounded-lg px-2.5 text-left text-sm transition-colors",
          active
            ? "bg-card font-medium text-foreground shadow-[0_1px_2px_rgba(58,18,54,0.08)] ring-1 ring-border"
            : "text-muted-foreground hover:bg-card/70 hover:text-foreground",
        )}
      >
        <span className="min-w-0 flex-1 truncate">{titleNode(label)}</span>
        {count ? <span className="shrink-0 text-xs tabular">{num(count)}</span> : null}
      </button>
    </li>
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
        <SheetDescription className="sr-only">{item.summary}</SheetDescription>
        {item.status !== "pending" ? (
          <div className="pt-1">
            <StatusBadge>{STATUS_LABEL[item.status] ?? item.status}</StatusBadge>
          </div>
        ) : null}
      </SheetHeader>

      <div className="flex-1 space-y-6 overflow-y-auto px-6 py-5">
        {item.subject ? (
          <div className="flex items-center gap-3">
            <PersonAvatar name={item.subject.name} hue={item.subject.hue} size={36} />
            <div className="min-w-0 flex-1 leading-tight">
              <div className="truncate text-sm font-medium">{item.subject.name}</div>
              <div className="truncate text-xs text-muted-foreground">Candidate</div>
            </div>
          </div>
        ) : e ? (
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
            // Skip Amount when a detail already shows the same figure (payroll net pay).
            ...(item.amount && !item.details.some((d) => d.value === idr(item.amount!))
              ? [{ label: "Amount", value: idr(item.amount) }]
              : []),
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

        {item.href && !item.decideIn ? (
          <Link
            to={item.href}
            className="inline-block text-sm font-medium text-primary hover:underline"
          >
            Open in {item.category}
          </Link>
        ) : null}
      </div>

      {item.status === "pending" && item.decideIn ? (
        <DecideInModule item={item} canRemind={item.steps[current]?.approverId !== me} />
      ) : item.status === "pending" && !canDecide ? (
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

/** "Yesterday" → "yesterday"; dates ("12 Oct 2026") stay as they are. */
const lowerFirst = (t: string) =>
  /^[A-Z][a-z]+( |$)/.test(t) && !/^[A-Z][a-z]{2} \d/.test(t)
    ? t[0]!.toLowerCase() + t.slice(1)
    : t;

/**
 * Footer for a request decided in its own module (a hiring decision): the
 * reminder HR can send the hiring user, and the way to Recruitment, where the
 * user (or a Super Admin) decides with the full review in front of them.
 */
function DecideInModule({ item, canRemind }: { item: InboxItem; canRemind: boolean }) {
  const remind = useMutation(remindHiringUser);
  const navigate = useNavigate();
  const user = employeeById(item.steps.find((s) => s.status === "waiting")?.approverId);
  const first = user?.fullName.split(" ")[0] ?? "the hiring user";
  const sent = item.reminder;
  return (
    <SheetActions
      note={
        <p className="text-xs text-muted-foreground">
          {sent
            ? `Reminded ${lowerFirst(fmtRelative(sent.at))}${sent.count > 1 ? `, ${sent.count} times` : ""}`
            : `Waiting for ${first}`}
        </p>
      }
    >
      {canRemind ? (
        <Button
          variant="outline"
          disabled={remind.pending}
          onClick={async () => {
            try {
              const r = await remind.run(item.recordId);
              toast.success(`Reminder sent to ${r.name}`, {
                description: "As an app notification and an email.",
              });
            } catch (e) {
              toast.error(e instanceof Error ? e.message : "Couldn't send the reminder.");
            }
          }}
        >
          {remind.pending ? <Loader2 className="animate-spin" /> : <BellRing />} Remind {first}
        </Button>
      ) : null}
      <Button onClick={() => navigate({ href: item.decideIn!.href })}>
        {item.decideIn!.label}
      </Button>
    </SheetActions>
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

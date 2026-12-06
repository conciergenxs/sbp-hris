import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { Check, Loader2, Paperclip, X } from "lucide-react";
import { toast } from "sonner";
import { PageHeader, Panel, Segmented, DetailList } from "@/components/app/page";
import { DataTable, type Column } from "@/components/app/data-table";
import { EmployeeCell, PersonAvatar } from "@/components/app/person";
import { StatusBadge } from "@/components/app/status-badge";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from "@/components/ui/sheet";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogDescription,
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
import { Link } from "@tanstack/react-router";

export const Route = createFileRoute("/_app/inbox")({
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

function InboxPage() {
  const session = useSession();
  const scope = useScope();
  const { data, loading } = useApi(listInbox, []);
  const [view, setView] = useState<StatusView>("pending");
  const [category, setCategory] = useState<string>("all");
  const [openId, setOpenId] = useState<string | null>(null);
  const [rejecting, setRejecting] = useState<InboxItem[] | null>(null);

  const visible = useMemo(() => scope.byEmployee(data ?? []), [data, scope]);
  const categories = useMemo(() => {
    const m = new Map<string, number>();
    for (const i of visible)
      if (i.status === "pending") m.set(i.category, (m.get(i.category) ?? 0) + 1);
    const all = [...new Set(visible.map((i) => i.category))].sort();
    return all.map((c) => ({ name: c, pending: m.get(c) ?? 0 }));
  }, [visible]);

  const rows = useMemo(
    () =>
      visible.filter(
        (i) =>
          (category === "all" || i.category === category) &&
          (view === "all" ||
            i.status === view ||
            (view === "rejected" && i.status === "cancelled")),
      ),
    [visible, category, view],
  );

  const counts = useMemo(() => {
    const inCat = visible.filter((i) => category === "all" || i.category === category);
    return {
      pending: inCat.filter((i) => i.status === "pending").length,
      approved: inCat.filter((i) => i.status === "approved").length,
      rejected: inCat.filter((i) => i.status === "rejected" || i.status === "cancelled").length,
      all: inCat.length,
    };
  }, [visible, category]);

  const approve = useMutation(approveInboxItem);
  const bulk = useMutation(bulkApprove);
  const reject = useMutation(rejectInboxItem);

  const open = rows.find((r) => r.id === openId) ?? visible.find((r) => r.id === openId) ?? null;

  const doApprove = async (item: InboxItem) => {
    try {
      await approve.run(item.id, session.employee.id);
      toast.success("Request approved", {
        description: `${item.title} for ${employeeById(item.employeeId)?.fullName}`,
      });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't approve this request.");
    }
  };

  const columns: Column<InboxItem>[] = [
    {
      key: "employee",
      header: "Requested by",
      cell: (r) => <EmployeeCell employeeId={r.employeeId} link={false} />,
      sort: (r) => employeeById(r.employeeId)?.fullName,
      csv: (r) => employeeById(r.employeeId)?.fullName,
    },
    {
      key: "request",
      header: "Request",
      cell: (r) => (
        <div className="min-w-0 max-w-[26rem]">
          <div className="truncate font-medium">{r.title}</div>
          <div className="truncate text-xs text-muted-foreground">{r.summary}</div>
        </div>
      ),
      sort: (r) => r.title,
      csv: (r) => `${r.title} (${r.summary})`,
    },
    {
      key: "category",
      header: "Type",
      cell: (r) => <span className="text-sm text-muted-foreground">{r.category}</span>,
      sort: (r) => r.category,
      hideOnMobile: true,
    },
    {
      key: "amount",
      header: "Amount",
      align: "right",
      cell: (r) => (r.amount ? idr(r.amount) : <span className="text-muted-foreground">-</span>),
      sort: (r) => r.amount ?? 0,
      hideOnMobile: true,
    },
    {
      key: "submitted",
      header: "Submitted",
      cell: (r) => (
        <span className="whitespace-nowrap text-sm text-muted-foreground">
          {fmtRelative(r.submittedAt)}
        </span>
      ),
      sort: (r) => r.submittedAt,
      csv: (r) => fmtDateTime(r.submittedAt),
    },
    {
      key: "status",
      header: "Status",
      cell: (r) => <StatusBadge>{STATUS_LABEL[r.status] ?? r.status}</StatusBadge>,
      sort: (r) => r.status,
    },
    {
      key: "actions",
      header: "",
      align: "right",
      cell: (r) =>
        r.status === "pending" ? (
          <div className="flex justify-end gap-1" onClick={(e) => e.stopPropagation()}>
            <Button size="sm" variant="outline" className="h-8" onClick={() => setRejecting([r])}>
              Reject
            </Button>
            <Button
              size="sm"
              className="h-8"
              onClick={() => doApprove(r)}
              disabled={approve.pending}
            >
              Approve
            </Button>
          </div>
        ) : null,
    },
  ];

  return (
    <div>
      <PageHeader
        title="Inbox"
        description="Requests waiting for your decision, from every company you manage."
        actions={
          <Segmented
            value={view}
            onChange={setView}
            options={[
              { value: "pending", label: "Pending", count: counts.pending },
              { value: "approved", label: "Approved", count: counts.approved },
              { value: "rejected", label: "Rejected", count: counts.rejected },
              { value: "all", label: "All", count: counts.all },
            ]}
          />
        }
      />
      <div className="grid gap-5 lg:grid-cols-[220px_minmax(0,1fr)]">
        <nav className="flex gap-1 overflow-x-auto lg:flex-col lg:overflow-visible">
          <CategoryButton
            active={category === "all"}
            onClick={() => setCategory("all")}
            label="All requests"
            count={visible.filter((i) => i.status === "pending").length}
          />
          {categories.map((c) => (
            <CategoryButton
              key={c.name}
              active={category === c.name}
              onClick={() => setCategory(c.name)}
              label={c.name}
              count={c.pending}
            />
          ))}
        </nav>
        <Panel flush>
          <DataTable
            rows={loading && !data ? undefined : rows}
            loading={loading}
            columns={columns}
            rowKey={(r) => r.id}
            searchText={(r) =>
              `${employeeById(r.employeeId)?.fullName} ${r.title} ${r.summary} ${r.category}`
            }
            searchPlaceholder="Search name or request"
            onRowClick={(r) => setOpenId(r.id)}
            selectable={view === "pending"}
            exportName="inbox-requests"
            emptyTitle={view === "pending" ? "You're all caught up" : "No requests here"}
            emptyDescription={
              view === "pending" ? "New requests from employees will appear here." : undefined
            }
            bulkActions={(sel, clear) => (
              <>
                <Button
                  size="sm"
                  className="h-8"
                  disabled={bulk.pending}
                  onClick={async () => {
                    const n = await bulk.run(
                      sel.map((s) => s.id),
                      session.employee.id,
                    );
                    toast.success(`${num(n)} requests approved`);
                    clear();
                  }}
                >
                  {bulk.pending ? <Loader2 className="animate-spin" /> : <Check />} Approve selected
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  className="h-8"
                  onClick={() => setRejecting(sel)}
                >
                  <X /> Reject selected
                </Button>
              </>
            )}
          />
        </Panel>
      </div>

      <Sheet open={!!open} onOpenChange={(o) => !o && setOpenId(null)}>
        <SheetContent className="flex w-full flex-col gap-0 p-0 sm:max-w-lg">
          {open ? (
            <RequestDetail
              item={open}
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
          for (const it of rejecting) await reject.run(it.id, session.employee.id, note);
          toast.success(
            rejecting.length > 1 ? `${rejecting.length} requests rejected` : "Request rejected",
          );
          setRejecting(null);
        }}
        busy={reject.pending}
      />
    </div>
  );
}

function CategoryButton({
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
      className={cn(
        "flex shrink-0 cursor-pointer items-center justify-between gap-3 rounded-lg px-3 py-2 text-left text-sm transition-colors",
        active
          ? "bg-card font-semibold text-foreground shadow-sm ring-1 ring-border"
          : "text-muted-foreground hover:bg-card/70 hover:text-foreground",
      )}
    >
      <span className="whitespace-nowrap">{label}</span>
      {count ? (
        <span
          className={cn(
            "rounded-full px-1.5 text-[11px] font-semibold tabular",
            active ? "bg-primary text-white" : "bg-muted text-muted-foreground",
          )}
        >
          {count}
        </span>
      ) : null}
    </button>
  );
}

function RequestDetail({
  item,
  onApprove,
  onReject,
  busy,
}: {
  item: InboxItem;
  onApprove: () => void;
  onReject: () => void;
  busy: boolean;
}) {
  const e = employeeById(item.employeeId);
  return (
    <>
      <SheetHeader className="border-b px-6 py-5 text-left">
        <div className="flex items-center gap-2">
          <span className="text-xs font-medium text-muted-foreground">{item.category}</span>
          <StatusBadge>{STATUS_LABEL[item.status] ?? item.status}</StatusBadge>
        </div>
        <SheetTitle className="text-lg">{item.title}</SheetTitle>
        <SheetDescription>{item.summary}</SheetDescription>
      </SheetHeader>
      <div className="flex-1 space-y-6 overflow-y-auto px-6 py-5">
        {e ? (
          <div className="flex items-center justify-between gap-3 rounded-lg border bg-muted/40 p-3">
            <EmployeeCell
              employee={e}
              sub={`${positionById(e.positionId)?.name}, ${e.employeeId}`}
              size={38}
            />
            <span className="whitespace-nowrap text-xs text-muted-foreground">
              {fmtDateTime(item.submittedAt)}
            </span>
          </div>
        ) : null}
        <DetailList
          columns={2}
          items={[
            ...(item.amount ? [{ label: "Amount", value: idr(item.amount) }] : []),
            ...item.details,
          ]}
        />
        {item.attachmentPath ? (
          <a
            href={item.attachmentPath}
            className="inline-flex items-center gap-2 rounded-md border px-3 py-2 text-sm font-medium hover:border-primary/40 hover:text-primary"
          >
            <Paperclip className="h-4 w-4" /> View attachment
          </a>
        ) : null}
        <div>
          <h3 className="mb-3 text-sm font-semibold">Approval flow</h3>
          <ol className="space-y-0">
            {item.steps.map((s, i) => {
              const a = employeeById(s.approverId);
              return (
                <li key={i} className="relative flex gap-3 pb-5 last:pb-0">
                  {i < item.steps.length - 1 ? (
                    <span className="absolute left-4 top-9 h-[calc(100%-2.25rem)] w-px bg-border" />
                  ) : null}
                  {a ? (
                    <PersonAvatar name={a.fullName} hue={a.avatarHue} size={32} />
                  ) : (
                    <span className="h-8 w-8 rounded-full bg-muted" />
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-medium">{a?.fullName ?? "Approver"}</span>
                      <StatusBadge>{STATUS_LABEL[s.status] ?? s.status}</StatusBadge>
                    </div>
                    <div className="text-xs text-muted-foreground">
                      {a ? positionById(a.positionId)?.name : ""}
                      {s.actedAt ? `, ${fmtDateTime(s.actedAt)}` : ""}
                    </div>
                    {s.note ? (
                      <p className="mt-1.5 rounded-md bg-muted px-2.5 py-1.5 text-sm">{s.note}</p>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ol>
        </div>
        {item.href ? (
          <Link
            to={item.href}
            className="inline-block text-sm font-medium text-primary hover:underline"
          >
            Open in {item.category}
          </Link>
        ) : null}
      </div>
      {item.status === "pending" ? (
        <div className="flex gap-2 border-t px-6 py-4">
          <Button variant="outline" className="flex-1" onClick={onReject}>
            Reject
          </Button>
          <Button className="flex-1" onClick={onApprove} disabled={busy}>
            {busy ? <Loader2 className="animate-spin" /> : <Check />} Approve
          </Button>
        </div>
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
            {items && items.length > 1 ? `Reject ${items.length} requests` : "Reject request"}
          </DialogTitle>
          <DialogDescription>
            The employee sees your reason in the app and by email.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-1.5">
          <Label htmlFor="reject-note">Reason</Label>
          <Textarea
            id="reject-note"
            value={note}
            onChange={(e) => {
              setNote(e.target.value);
              setError(null);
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
          <Button
            variant="destructive"
            disabled={busy}
            onClick={async () => {
              if (note.trim().length < 5) {
                setError("Write a short reason so the employee knows what to change.");
                return;
              }
              await onConfirm(note.trim());
              setNote("");
            }}
          >
            {busy ? <Loader2 className="animate-spin" /> : null} Reject
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

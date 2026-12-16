import { useEffect, useMemo, useState } from "react";
import { SheetActions } from "@/components/app/sheet-actions";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import {
  ArrowDownUp,
  ArrowRight,
  Ban,
  Building2,
  CalendarClock,
  Check,
  ChevronDown,
  Download,
  Eye,
  FileText,
  MoreHorizontal,
  Paperclip,
  Plus,
  Tag,
  Upload,
  UserRound,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { DirectoryHeader } from "@/components/employees/directory-nav";
import { DataTable, type Column, type Filter } from "@/components/app/data-table";
import { EmployeeCell, PersonAvatar } from "@/components/app/person";
import { Textarea } from "@/components/ui/textarea";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { StatusBadge, type Tone } from "@/components/app/status-badge";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { TransferDialog } from "@/components/employees/transfer-dialog";
import { ApprovalSteps, canActOn } from "@/components/employees/approval-steps";
import { DecisionDialog } from "@/components/employees/decision-dialog";
import { errorMessage } from "@/components/employees/fields";
import { downloadCsv } from "@/components/employees/csv";
import {
  cancelTransfer,
  listTransfers,
  TRANSFER_TYPES,
  type TransferRecord,
} from "@/lib/api/employees";
import { approveInboxItem, rejectInboxItem } from "@/lib/api/inbox";
import { useApi, useMutation } from "@/lib/use-api";
import { useScope, useSession } from "@/lib/session";
import { employeeById } from "@/mocks/data/employees";
import { entities, entityById } from "@/mocks/data/company";
import { placementDiff, placementSummary, positionName } from "@/mocks/employees/labels";
import { fmtDate, idr } from "@/lib/format";
import {
  companyTransferExtrasOf,
  previewNewEmployeeId,
} from "@/lib/api/employees-company-transfer";
import { day, today } from "@/mocks/dates";
import { SHOW_TRANSFER_IMPORT } from "@/lib/features";

export const Route = createFileRoute("/_app/employees/transfers/")({
  validateSearch: (s: Record<string, unknown>): { open?: string } => ({
    open: typeof s.open === "string" ? s.open : undefined,
  }),
  component: Page,
});

const STATUSES = [
  "Waiting for approval",
  "Approved",
  "In effect",
  "Rejected",
  "Cancelled",
] as const;

function transferState(t: TransferRecord): { label: (typeof STATUSES)[number]; tone: Tone } {
  if (t.status === "pending") return { label: "Waiting for approval", tone: "warning" };
  if (t.status === "rejected") return { label: "Rejected", tone: "danger" };
  if (t.status === "cancelled") return { label: "Cancelled", tone: "neutral" };
  if (t.applied) return { label: "In effect", tone: "success" };
  return { label: "Approved", tone: "info" };
}

const cancellable = (t: TransferRecord) =>
  t.status === "pending" || (t.status === "approved" && !t.applied);

/** Effective date ranges, as quick picks (Talenta: Select effective date). */
const DATE_RANGES: { value: string; label: string; match: (d: string) => boolean }[] = [
  {
    value: "this-month",
    label: "This month",
    match: (d) => d.slice(0, 7) === day(0).slice(0, 7),
  },
  { value: "next-30", label: "Next 30 days", match: (d) => d >= day(0) && d <= day(30) },
  { value: "last-90", label: "Last 3 months", match: (d) => d >= day(-90) && d <= day(0) },
  {
    value: "this-year",
    label: `This year (${today().getFullYear()})`,
    match: (d) => d.startsWith(String(today().getFullYear())),
  },
  {
    value: "last-year",
    label: `Last year (${today().getFullYear() - 1})`,
    match: (d) => d.startsWith(String(today().getFullYear() - 1)),
  },
];

const REACH_LABEL = {
  all: "All transfers",
  within: "Within a company",
  between: "Between companies",
} as const;

function Page() {
  const search = Route.useSearch();
  const navigate = useNavigate();
  const session = useSession();
  const scope = useScope();
  const canEdit = session.role.key === "super-admin" || session.role.key === "hr-admin";
  const { data, loading } = useApi(listTransfers, []);
  const cancel = useMutation(cancelTransfer);
  const [creating, setCreating] = useState(false);
  const [filterValues, setFilterValues] = useState<Record<string, string>>({});
  const [bulkCancel, setBulkCancel] = useState<{
    rows: TransferRecord[];
    clear: () => void;
  } | null>(null);
  // A transfer belongs to every company it touches, so site HR sees moves in and out.
  const [reach, setReach] = useState<"all" | "within" | "between">("all");
  const scoped = useMemo(
    () =>
      data?.filter(
        (t) =>
          employeeById(t.employeeId) &&
          (scope.entityIds.includes(t.from.entityId) || scope.entityIds.includes(t.to.entityId)),
      ),
    [data, scope],
  );
  const between = (t: TransferRecord) => t.from.entityId !== t.to.entityId;
  const rows = useMemo(
    () =>
      scoped?.filter((t) =>
        reach === "all" ? true : reach === "between" ? between(t) : !between(t),
      ),
    [scoped, reach],
  );
  const entityOpts = entities.filter((e) => scope.entityIds.includes(e.id));
  const selected =
    rows?.find((t) => t.id === search.open) ?? data?.find((t) => t.id === search.open);
  const setOpen = (id?: string) =>
    navigate({ to: "/employees/transfers", search: { open: id }, replace: true });
  const canReview = (t: TransferRecord) =>
    t.status === "pending" &&
    canActOn(t.steps, session.employee.id, session.role.key === "super-admin");

  const filters: Filter<TransferRecord>[] = [
    {
      key: "status",
      label: "Statuses",
      options: STATUSES.map((s) => ({ value: s, label: s })),
      match: (t, v) => transferState(t).label === v,
    },
    {
      key: "effective",
      label: "Effective dates",
      options: DATE_RANGES.map((r) => ({ value: r.value, label: r.label })),
      match: (t, v) => DATE_RANGES.find((r) => r.value === v)?.match(t.effectiveDate) ?? true,
    },
    {
      key: "type",
      label: "Transfer types",
      options: TRANSFER_TYPES.map((t) => ({ value: t, label: t })),
      match: (t, v) => t.type === v,
    },
    ...(entityOpts.length > 1
      ? [
          {
            key: "company",
            label: "Companies",
            options: entityOpts.map((e) => ({ value: e.id, label: e.shortName })),
            match: (t: TransferRecord, v: string) => t.from.entityId === v || t.to.entityId === v,
          },
        ]
      : []),
  ];

  const columns: Column<TransferRecord>[] = [
    {
      key: "number",
      header: "Transaction ID",
      icon: null,
      cell: (t) => <span className="whitespace-nowrap">{t.number}</span>,
      sort: (t) => t.createdAt,
      csv: (t) => t.number,
    },
    {
      key: "employee",
      header: "Employee name",
      icon: UserRound,
      cell: (t) => <EmployeeCell employeeId={t.employeeId} />,
      sort: (t) => employeeById(t.employeeId)?.fullName,
      csv: (t) => employeeById(t.employeeId)?.fullName,
      className: "max-w-[176px]",
    },
    {
      key: "employeeId",
      header: "Employee ID",
      cell: (t) => (
        <span className="whitespace-nowrap tabular">
          {t.previousEmployeeId ? (
            <span className="text-muted-foreground">{t.previousEmployeeId} → </span>
          ) : null}
          {employeeById(t.employeeId)?.employeeId}
        </span>
      ),
      sort: (t) => employeeById(t.employeeId)?.employeeId,
      csv: (t) => employeeById(t.employeeId)?.employeeId,
    },
    {
      key: "type",
      header: "Transfer type",
      icon: Tag,
      cell: (t) => <span className="whitespace-nowrap">{t.type}</span>,
      sort: (t) => t.type,
    },
    {
      key: "change",
      header: "Change",
      cell: (t) => (
        <span className="block max-w-[300px] truncate">{placementSummary(t.from, t.to)}</span>
      ),
      csv: (t) => placementSummary(t.from, t.to),
      optional: "hidden",
    },
    {
      key: "created",
      header: "Created date",
      cell: (t) => <span className="whitespace-nowrap tabular">{fmtDate(t.createdAt)}</span>,
      sort: (t) => t.createdAt,
      csv: (t) => t.createdAt.slice(0, 10),
      optional: "hidden",
    },
    {
      key: "effective",
      header: "Effective date",
      cell: (t) => <span className="whitespace-nowrap tabular">{fmtDate(t.effectiveDate)}</span>,
      sort: (t) => t.effectiveDate,
      csv: (t) => t.effectiveDate,
    },
    {
      key: "status",
      header: "Status",
      cell: (t) => {
        const s = transferState(t);
        const done = t.steps.filter((x) => x.status === "approved").length;
        return (
          <span className="flex flex-col items-start gap-0.5 whitespace-nowrap">
            <StatusBadge tone={s.tone} dot={t.status === "pending"}>
              {t.status === "pending" && t.steps.length > 1
                ? `Waiting ${done}/${t.steps.length}`
                : s.label}
            </StatusBadge>
          </span>
        );
      },
      sort: (t) => STATUSES.indexOf(transferState(t).label),
      csv: (t) => transferState(t).label,
    },
    {
      key: "attachment",
      header: "Attachment",
      icon: Paperclip,
      cell: (t) =>
        t.status === "approved" ? (
          <a
            href={`/docs/transfer-letter/${t.id}`}
            onClick={(e) => e.stopPropagation()}
            title={`${t.type} decree (SK), PDF`}
            className="inline-flex items-center gap-1.5 whitespace-nowrap text-primary hover:underline"
          >
            <FileText className="h-3.5 w-3.5" /> SK.pdf
          </a>
        ) : (
          <span className="text-muted-foreground">-</span>
        ),
      csv: (t) => (t.status === "approved" ? "SK letter" : ""),
      hideOnMobile: true,
      // The SK letter is also in the transfer drawer; one click away in Columns here.
      optional: "hidden",
    },
    {
      key: "createdBy",
      header: "Created by",
      cell: (t) => (
        <span className="whitespace-nowrap">{employeeById(t.createdById)?.fullName}</span>
      ),
      sort: (t) => employeeById(t.createdById)?.fullName,
      optional: "hidden",
    },
  ];

  const exportRows = () => {
    const list = (rows ?? []).filter((t) =>
      filters.every((f) => {
        const v = filterValues[f.key];
        return !v || v === "__all" || f.match(t, v);
      }),
    );
    downloadCsv(
      "employee-transfers",
      [
        "Transaction ID",
        "Employee name",
        "Employee ID",
        "Transfer type",
        "Change",
        "Created date",
        "Effective date",
        "Status",
        "Reason",
      ],
      list.map((t) => [
        t.number,
        employeeById(t.employeeId)?.fullName,
        employeeById(t.employeeId)?.employeeId,
        t.type,
        placementSummary(t.from, t.to),
        t.createdAt.slice(0, 10),
        t.effectiveDate,
        transferState(t).label,
        t.reason,
      ]),
    );
  };

  return (
    <div>
      <DirectoryHeader
        actions={
          <>
            {canEdit ? (
              <Button onClick={() => setCreating(true)}>
                <Plus /> Create transfer
              </Button>
            ) : null}
          </>
        }
      />
      <div>
        <DataTable
          key={reach}
          layout="detached"
          toolbar={
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" size="sm" className="h-9 gap-1.5">
                  <Building2 /> {REACH_LABEL[reach]}
                  <ChevronDown className="-mr-0.5 opacity-60" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-60">
                <DropdownMenuRadioGroup
                  value={reach}
                  onValueChange={(v) => setReach(v as typeof reach)}
                >
                  {(["all", "within", "between"] as const).map((r) => (
                    <DropdownMenuRadioItem key={r} value={r}>
                      <span className="flex-1">{REACH_LABEL[r]}</span>
                      <span className="ml-3 text-xs text-muted-foreground tabular">
                        {r === "all"
                          ? scoped?.length
                          : r === "between"
                            ? scoped?.filter(between).length
                            : scoped?.filter((t) => !between(t)).length}
                      </span>
                    </DropdownMenuRadioItem>
                  ))}
                </DropdownMenuRadioGroup>
              </DropdownMenuContent>
            </DropdownMenu>
          }
          toolbarEnd={
            SHOW_TRANSFER_IMPORT ? (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="outline" size="sm" className="h-9 gap-1.5">
                    <ArrowDownUp /> Import / export
                    <ChevronDown className="-mr-0.5 opacity-60" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-52">
                  {canEdit ? (
                    <DropdownMenuItem asChild>
                      <Link to="/employees/transfers/import">
                        <Upload /> Import transfers
                      </Link>
                    </DropdownMenuItem>
                  ) : null}
                  <DropdownMenuItem onClick={exportRows} disabled={!rows}>
                    <Download /> Export to CSV
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            ) : (
              <Button
                variant="outline"
                size="sm"
                className="h-9 gap-1.5"
                onClick={exportRows}
                disabled={!rows}
              >
                <Download /> Export to CSV
              </Button>
            )
          }
          rows={rows}
          loading={loading}
          columns={columns}
          rowKey={(t) => t.id}
          searchText={(t) =>
            `${t.number} ${employeeById(t.employeeId)?.fullName} ${employeeById(t.employeeId)?.employeeId} ${t.previousEmployeeId ?? ""}`
          }
          searchPlaceholder="Search employee or ID"
          filters={filters}
          filterValues={filterValues}
          onFilterValuesChange={setFilterValues}
          onRowClick={(t) => setOpen(t.id)}
          selectable={canEdit}
          bulkActions={(sel, clear) => {
            const one = sel.length === 1 ? sel[0] : null;
            const n = sel.filter(cancellable).length;
            return (
              <>
                {one ? (
                  <Button size="sm" variant="outline" onClick={() => setOpen(one.id)}>
                    <Eye /> {canReview(one) ? "Review" : "View details"}
                  </Button>
                ) : null}
                {one ? (
                  <Button size="sm" variant="outline" asChild>
                    <Link to="/employees/$employeeId" params={{ employeeId: one.employeeId }}>
                      <UserRound /> Open profile
                    </Link>
                  </Button>
                ) : null}
                {n ? (
                  <Button
                    size="sm"
                    variant="outline"
                    className="text-danger hover:text-danger"
                    onClick={() => setBulkCancel({ rows: sel.filter(cancellable), clear })}
                  >
                    <Ban /> Cancel {n} {n === 1 ? "transfer" : "transfers"}
                  </Button>
                ) : !one ? (
                  <span className="text-muted-foreground">
                    Only transfers waiting for approval or scheduled can be cancelled.
                  </span>
                ) : null}
              </>
            );
          }}
          initialSort={{ key: "number", dir: "desc" }}
          emptyTitle="No transfers yet"
          emptyDescription="Create a transfer for a promotion, mutation or status change."
        />
      </div>

      <TransferDetail transfer={selected} onClose={() => setOpen(undefined)} />
      <TransferDialog
        open={creating}
        onOpenChange={setCreating}
        defaultReach={reach === "between" ? "between" : "within"}
      />
      <DecisionDialog
        open={!!bulkCancel}
        onOpenChange={(v) => !v && setBulkCancel(null)}
        title={`Cancel ${bulkCancel?.rows.length ?? 0} ${bulkCancel?.rows.length === 1 ? "transfer" : "transfers"}?`}
        description="Placements stay as they are and approvers are notified. Transfers already in effect are not affected."
        confirmLabel="Cancel transfers"
        destructive
        noteLabel="Reason (optional)"
        onConfirm={async (note) => {
          if (!bulkCancel) return;
          let ok = 0;
          for (const t of bulkCancel.rows) {
            try {
              await cancel.run(t.id, note);
              ok += 1;
            } catch (err) {
              toast.error(errorMessage(err));
            }
          }
          if (ok) toast.success(`${ok} ${ok === 1 ? "transfer" : "transfers"} cancelled`);
          bulkCancel.clear();
        }}
      />
    </div>
  );
}

const ALL_FIELDS = [
  "Company",
  "Site",
  "Department",
  "Job position",
  "Job level",
  "Employment status",
  "Manager",
  "Basic salary",
];
const nice = (v: string) => (/^\d{4}-\d{2}-\d{2}$/.test(v) ? fmtDate(v) : v);
const daysTo = (d: string) => Math.round((new Date(d).getTime() - today().getTime()) / 86_400_000);
const relative = (d: string) => {
  const n = daysTo(d);
  return n === 0 ? "today" : n > 0 ? `in ${n} ${n === 1 ? "day" : "days"}` : `${-n} days ago`;
};

function TransferDetail({
  transfer: t,
  onClose,
}: {
  transfer?: TransferRecord;
  onClose: () => void;
}) {
  const session = useSession();
  const [decision, setDecision] = useState<"reject" | "cancel" | null>(null);
  const [noteOpen, setNoteOpen] = useState(false);
  const [note, setNote] = useState("");
  const cancel = useMutation(cancelTransfer);
  const approve = useMutation(approveInboxItem);
  const reject = useMutation(rejectInboxItem);
  const canEdit = session.role.key === "super-admin" || session.role.key === "hr-admin";
  const e = employeeById(t?.employeeId);
  const state = t ? transferState(t) : null;
  const diff = t ? placementDiff(t.from, t.to) : [];
  const same = ALL_FIELDS.filter((f) => !diff.some((d) => d.label === f));
  const canAct = t
    ? t.status === "pending" &&
      canActOn(t.steps, session.employee.id, session.role.key === "super-admin")
    : false;
  const currentIdx = t ? t.steps.findIndex((x) => x.status === "waiting") : -1;
  const currentApprover =
    t && currentIdx >= 0 ? employeeById(t.steps[currentIdx]!.approverId) : null;
  const isCancellable = !!t && canEdit && cancellable(t);
  const extras = t ? companyTransferExtrasOf(t.id) : null;

  useEffect(() => {
    setNote("");
    setNoteOpen(false);
  }, [t?.id]);

  const doApprove = async () => {
    if (!t) return;
    try {
      await approve.run(`emp-transfer:${t.id}`, session.employee.id, note.trim() || undefined);
      toast.success(
        currentIdx === t.steps.length - 1
          ? `Transfer approved. It takes effect on ${fmtDate(t.effectiveDate)}.`
          : "Approved. Sent to the next approver.",
      );
      setNote("");
      setNoteOpen(false);
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  // What the reader should know first, in one line.
  const banner =
    !t || !state
      ? null
      : t.status === "pending"
        ? canAct
          ? currentApprover && currentApprover.id !== session.employee.id
            ? {
                tone: "action" as const,
                text:
                  t.steps.length > 1
                    ? `Step ${currentIdx + 1} of ${t.steps.length} is with ${currentApprover.fullName}. As Super Admin you can decide on their behalf.`
                    : `Waiting for ${currentApprover.fullName}. As Super Admin you can decide on their behalf.`,
              }
            : {
                tone: "action" as const,
                text:
                  t.steps.length > 1
                    ? `Your decision is needed. Step ${currentIdx + 1} of ${t.steps.length}.`
                    : "Your approval is needed. Once approved, it takes effect on the effective date.",
              }
          : {
              tone: "wait" as const,
              text:
                t.steps.length > 1
                  ? `Waiting for ${currentApprover?.fullName ?? "the approver"}, step ${currentIdx + 1} of ${t.steps.length}.`
                  : `Waiting for ${currentApprover?.fullName ?? "the Super Admin"} to approve.`,
            }
        : t.status === "approved" && !t.applied
          ? {
              tone: "info" as const,
              text: `Approved. Takes effect on ${fmtDate(t.effectiveDate)} (${relative(t.effectiveDate)}).`,
            }
          : t.applied
            ? {
                tone: "done" as const,
                text: `In effect since ${fmtDate(t.appliedAt)}. The profile shows the new placement.`,
              }
            : t.status === "rejected"
              ? {
                  tone: "bad" as const,
                  text: `Rejected${t.steps.find((x) => x.status === "rejected")?.note ? `: ${t.steps.find((x) => x.status === "rejected")?.note}` : "."}`,
                }
              : {
                  tone: "off" as const,
                  text: "Cancelled. The employee's placement did not change.",
                };

  return (
    <Sheet open={!!t} onOpenChange={(v) => !v && onClose()}>
      <SheetContent className="flex w-full flex-col gap-0 p-0 sm:max-w-xl">
        {t && e && state && banner ? (
          <>
            <SheetHeader className="space-y-3 border-b px-6 pb-4 pt-5 text-left">
              <div className="flex items-center gap-3 pr-16">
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
                    {e.employeeId}, {positionName(t.from.positionId)}
                  </SheetDescription>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <StatusBadge tone="neutral">{t.type}</StatusBadge>
                <StatusBadge tone={state.tone} dot={t.status === "pending"}>
                  {state.label}
                </StatusBadge>
                <span className="text-[13px] text-muted-foreground tabular">{t.number}</span>
              </div>
              {isCancellable ? (
                <div className="absolute right-14 top-4">
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button variant="ghost" size="icon" className="h-8 w-8" aria-label="More">
                        <MoreHorizontal />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="w-48">
                      <DropdownMenuItem asChild>
                        <Link to="/employees/$employeeId" params={{ employeeId: e.id }}>
                          <UserRound /> Open profile
                        </Link>
                      </DropdownMenuItem>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem
                        className="text-danger"
                        onClick={() => setDecision("cancel")}
                      >
                        <Ban /> Cancel transfer
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
              ) : null}
            </SheetHeader>

            <div className="min-h-0 flex-1 space-y-6 overflow-y-auto px-6 py-5">
              <div
                className={cn(
                  "flex items-start gap-2.5 rounded-lg px-3.5 py-3 text-sm",
                  banner.tone === "action" && "bg-magenta-soft/70 text-foreground",
                  banner.tone === "wait" && "bg-warning-soft text-foreground",
                  banner.tone === "info" && "bg-info-soft text-foreground",
                  banner.tone === "done" && "bg-success-soft text-foreground",
                  banner.tone === "bad" && "bg-danger-soft text-foreground",
                  banner.tone === "off" && "bg-muted text-muted-foreground",
                )}
              >
                {banner.tone === "done" ? (
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-success" />
                ) : banner.tone === "bad" ? (
                  <X className="mt-0.5 h-4 w-4 shrink-0 text-danger" />
                ) : (
                  <CalendarClock className="mt-0.5 h-4 w-4 shrink-0 opacity-70" />
                )}
                <span>{banner.text}</span>
              </div>

              <section>
                <h3 className="mb-2.5 text-sm font-semibold">What Changes</h3>
                <div className="overflow-hidden rounded-lg border">
                  <div className="grid grid-cols-[minmax(0,1fr)_20px_minmax(0,1fr)] gap-x-3 border-b bg-muted/45 px-4 py-2 text-[12px] font-medium text-muted-foreground">
                    <span>Now</span>
                    <span />
                    <span>From {fmtDate(t.effectiveDate)}</span>
                  </div>
                  <ul className="divide-y">
                    {diff.map((d) => (
                      <li key={d.label} className="px-4 py-3">
                        <p className="text-[12px] text-muted-foreground">{d.label}</p>
                        <div className="mt-0.5 grid grid-cols-[minmax(0,1fr)_20px_minmax(0,1fr)] items-center gap-x-3 text-sm">
                          <span className="text-muted-foreground">{nice(d.from)}</span>
                          <ArrowRight className="h-3.5 w-3.5 text-muted-foreground" />
                          <span className="font-semibold">{nice(d.to)}</span>
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>
                {same.length ? (
                  <p className="mt-2 text-[13px] text-muted-foreground">
                    Stays the same: {same.map((f, i) => (i ? f.toLowerCase() : f)).join(", ")}.
                  </p>
                ) : null}
              </section>

              {t.from.entityId !== t.to.entityId ? (
                <section className="rounded-xl border border-plum/20 bg-plum/[0.04] p-4">
                  <h3 className="flex items-center gap-2 text-sm font-semibold">
                    <Building2 className="h-4 w-4 text-plum" />
                    Between Companies
                  </h3>
                  <dl className="mt-3 grid grid-cols-2 gap-x-6 gap-y-3 text-sm">
                    <div>
                      <dt className="text-[12px] text-muted-foreground">Employee ID</dt>
                      <dd className="mt-0.5 tabular">
                        {t.previousEmployeeId ? (
                          <>
                            <span className="text-muted-foreground">{t.previousEmployeeId}</span>
                            {" → "}
                            <span className="font-semibold">{e.employeeId}</span>
                          </>
                        ) : (
                          <>
                            {e.employeeId}
                            <span className="text-muted-foreground">
                              {" → "}
                              {t.status === "cancelled" || t.status === "rejected"
                                ? "unchanged"
                                : `${previewNewEmployeeId(t.to.entityId)} on the effective date`}
                            </span>
                          </>
                        )}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[12px] text-muted-foreground">Join Date</dt>
                      <dd className="mt-0.5">
                        {extras?.keepJoinDate === false
                          ? `Restarts on ${fmtDate(t.effectiveDate)}`
                          : `Kept, ${fmtDate(e.joinDate)}`}
                      </dd>
                    </div>
                    <div className="col-span-2">
                      <dt className="text-[12px] text-muted-foreground">Carried Over</dt>
                      <dd className="mt-0.5">
                        {extras
                          ? [
                              ...extras.timeOff.map((x) => `${x.policy} ${x.days} days`),
                              ...extras.reimbursement.map((x) => `${x.policy} ${idr(x.remaining)}`),
                              ...(extras.loanRemaining
                                ? [`Loan ${idr(extras.loanRemaining)}`]
                                : []),
                            ].join(", ") || "Nothing"
                          : "-"}
                      </dd>
                    </div>
                    {extras ? (
                      <div className="col-span-2">
                        <dt className="text-[12px] text-muted-foreground">Notified</dt>
                        <dd className="mt-0.5">
                          {[
                            extras.notifyManager ? "Manager" : null,
                            extras.notifySuperAdmin
                              ? `Super Admin of ${entityById(t.to.entityId)?.shortName}`
                              : null,
                          ]
                            .filter(Boolean)
                            .join(", ") || "Nobody"}
                        </dd>
                      </div>
                    ) : null}
                  </dl>
                </section>
              ) : null}

              <section>
                <h3 className="mb-2.5 text-sm font-semibold">Details</h3>
                <dl className="grid grid-cols-2 gap-x-6 gap-y-4 text-sm">
                  <div>
                    <dt className="text-[12px] text-muted-foreground">Effective Date</dt>
                    <dd className="mt-0.5">
                      {fmtDate(t.effectiveDate)}{" "}
                      <span className="text-muted-foreground">({relative(t.effectiveDate)})</span>
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[12px] text-muted-foreground">Created</dt>
                    <dd className="mt-0.5">
                      {fmtDate(t.createdAt)}
                      <span className="text-muted-foreground">
                        , {employeeById(t.createdById)?.fullName}
                      </span>
                    </dd>
                  </div>
                  {t.previousEmployeeId ? (
                    <div>
                      <dt className="text-[12px] text-muted-foreground">Previous Employee ID</dt>
                      <dd className="mt-0.5 tabular">{t.previousEmployeeId}</dd>
                    </div>
                  ) : null}
                  <div className="col-span-2">
                    <dt className="text-[12px] text-muted-foreground">Reason</dt>
                    <dd className="mt-0.5 leading-relaxed">{t.reason || "-"}</dd>
                  </div>
                </dl>
              </section>

              <section>
                <h3 className="mb-3 text-sm font-semibold">Approval</h3>
                <ApprovalSteps
                  steps={t.steps}
                  submittedAt={t.createdAt}
                  submittedById={t.createdById}
                  me={session.employee.id}
                />
              </section>

              <section>
                <h3 className="mb-2.5 text-sm font-semibold">Documents</h3>
                {t.status === "approved" ? (
                  <a
                    href={`/docs/transfer-letter/${t.id}`}
                    className="flex items-center gap-3 rounded-lg border p-3 text-sm hover:border-primary/40 hover:bg-magenta-soft/30"
                  >
                    <span className="flex h-9 w-9 items-center justify-center rounded-md bg-danger-soft text-danger">
                      <FileText className="h-4 w-4" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block font-medium">{t.type} decree (SK)</span>
                      <span className="block text-[13px] text-muted-foreground">
                        {t.number}.pdf
                      </span>
                    </span>
                    <Download className="h-4 w-4 text-muted-foreground" />
                  </a>
                ) : (
                  <p className="rounded-lg border border-dashed px-3.5 py-3 text-[13px] text-muted-foreground">
                    {t.status === "pending"
                      ? "The decree (SK) is generated once every approver agrees."
                      : "No decree was issued for this transfer."}
                  </p>
                )}
              </section>
            </div>

            {canAct ? (
              <SheetActions
                note={
                  noteOpen ? (
                    <Textarea
                      autoFocus
                      value={note}
                      onChange={(ev) => setNote(ev.target.value)}
                      placeholder="Note for the next approver and HR (optional)"
                      rows={2}
                    />
                  ) : (
                    <button
                      type="button"
                      onClick={() => setNoteOpen(true)}
                      className="text-sm font-medium text-primary hover:underline"
                    >
                      Add a Note
                    </button>
                  )
                }
              >
                <Button
                  variant="outline"
                  className="text-danger hover:text-danger"
                  onClick={() => setDecision("reject")}
                >
                  <X /> Reject
                </Button>
                <Button onClick={doApprove} disabled={approve.pending}>
                  <Check /> Approve
                </Button>
              </SheetActions>
            ) : null}

            <DecisionDialog
              open={decision === "reject"}
              onOpenChange={(v) => !v && setDecision(null)}
              title="Reject transfer"
              description={`${e.fullName} keeps the current placement. The requester is notified.`}
              confirmLabel="Reject"
              destructive
              noteRequired
              noteLabel="Reason"
              onConfirm={async (n) => {
                try {
                  await reject.run(`emp-transfer:${t.id}`, session.employee.id, n);
                  toast.success("Transfer rejected");
                } catch (err) {
                  toast.error(errorMessage(err));
                }
              }}
            />
            <DecisionDialog
              open={decision === "cancel"}
              onOpenChange={(v) => !v && setDecision(null)}
              title="Cancel this transfer?"
              description="The employee's placement stays as it is. Approvers are notified."
              confirmLabel="Cancel transfer"
              destructive
              noteLabel="Reason (optional)"
              onConfirm={async (n) => {
                try {
                  await cancel.run(t.id, n);
                  toast.success("Transfer cancelled");
                } catch (err) {
                  toast.error(errorMessage(err));
                }
              }}
            />
          </>
        ) : null}
      </SheetContent>
    </Sheet>
  );
}

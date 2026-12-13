/**
 * Reprimand (Talenta: Employees › Reprimand). The reprimand list and the type
 * settings sit side by side as two views of one page; a reprimand opens in a
 * sheet with its letter, feedback and the employee's other letters.
 */
import { SheetActions } from "@/components/app/sheet-actions";
import { useMemo, useState, type ReactNode } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import {
  Ban,
  CalendarRange,
  ChevronDown,
  Eye,
  FileText,
  Paperclip,
  Pencil,
  Plus,
  Power,
  ShieldPlus,
  Tags,
  Trash2,
  Upload,
  ArrowDownUp,
  Download,
} from "lucide-react";
import { toast } from "sonner";
import { Metric, PageHeader, Segmented } from "@/components/app/page";
import { DataTable, type Column, downloadTableCsv } from "@/components/app/data-table";
import { EmployeeCell, PersonAvatar } from "@/components/app/person";
import { companyColumn } from "@/components/app/company";
import { StatusBadge, type Tone } from "@/components/app/status-badge";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { RowActions } from "@/components/employees/ui";
import { ReprimandDialog, ReprimandTypeDialog } from "@/components/employees/reprimand-dialog";
import { DecisionDialog } from "@/components/employees/decision-dialog";
import { errorMessage } from "@/components/employees/fields";
import { ImportFlow } from "@/components/employees/import-flow";
import { cancelReprimand, listReprimands, type ReprimandRow } from "@/lib/api/employees";
import {
  addMonths,
  deleteReprimandType,
  importReprimands,
  listReprimandTypes,
  MAX_REPRIMAND_MONTHS,
  reprimandExtrasOf,
  setReprimandFeedback,
  setReprimandTypeActive,
  type ReprimandInput,
  type ReprimandTypeRow,
} from "@/lib/api/employees-reprimand";
import { useApi, useMutation } from "@/lib/use-api";
import { useScope, useSession } from "@/lib/session";
import { employeeById, employees } from "@/mocks/data/employees";
import { reprimandTypeByName } from "@/mocks/employees/reprimand-types";
import { personName, positionName } from "@/mocks/employees/labels";
import { entityById } from "@/mocks/data/company";
import { fmtDate, fmtDateTime, num } from "@/lib/format";
import { day, today } from "@/mocks/dates";

type View = "list" | "types";

export const Route = createFileRoute("/_app/employees/reprimands")({
  validateSearch: (s: Record<string, unknown>): { open?: string; view?: View } => ({
    open: typeof s.open === "string" ? s.open : undefined,
    view: s.view === "types" ? "types" : undefined,
  }),
  component: Page,
});

const STATUSES = ["Active", "Expired", "Cancelled"] as const;
const statusTone: Record<ReprimandRow["status"], Tone> = {
  Active: "warning",
  Expired: "neutral",
  Cancelled: "neutral",
};

export function ReprimandTypeBadge({ type }: { type: string }) {
  const level = reprimandTypeByName(type)?.level;
  const tone: Tone =
    level === 4
      ? "danger"
      : level === 2 || level === 3
        ? "warning"
        : level === 1
          ? "neutral"
          : "plum";
  return <StatusBadge tone={tone}>{type}</StatusBadge>;
}

const daysTo = (d: string) => Math.round((new Date(d).getTime() - today().getTime()) / 86_400_000);

function Page() {
  const search = Route.useSearch();
  const navigate = useNavigate();
  const view: View = search.view ?? "list";
  const session = useSession();
  const scope = useScope();
  const canEdit = session.role.key === "super-admin" || session.role.key === "hr-admin";
  const { data, loading } = useApi(() => listReprimands(), []);
  const types = useApi(listReprimandTypes, []);
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<ReprimandRow | null>(null);
  const [cancelling, setCancelling] = useState<ReprimandRow | null>(null);
  const [typeDialog, setTypeDialog] = useState<{ type?: ReprimandTypeRow } | null>(null);
  const [importing, setImporting] = useState(false);
  const [filters, setFilters] = useState<Record<string, string>>({});
  const cancel = useMutation(cancelReprimand);

  const all = useMemo(() => (data ? scope.byEmployee(data) : undefined), [data, scope]);
  const selected = all?.find((r) => r.id === search.open);
  const go = (next: { open?: string; view?: View }) =>
    navigate({
      to: "/employees/reprimands",
      search: {
        view: next.view === "types" ? "types" : undefined,
        open: next.open,
      },
      replace: true,
    });
  const setOpen = (id?: string) => go({ view, open: id });

  const active = all?.filter((r) => r.status === "Active") ?? [];
  const metrics = {
    active: active.length,
    final: active.filter((r) => reprimandTypeByName(r.type)?.level === 4).length,
    ending: active.filter((r) => daysTo(r.endDate) <= 60).length,
    month: (all ?? []).filter((r) => r.issuedAt.slice(0, 7) === day(0).slice(0, 7)).length,
  };
  const [breakdown, setBreakdown] = useState<Breakdown | null>(null);
  const cards: (Breakdown & { value: number; tone?: "warning" | "danger" })[] = [
    {
      title: "Active",
      description: "Letters still in force",
      rows: active,
      value: metrics.active,
      tone: "warning",
    },
    {
      title: "Final warnings",
      description: "Active SP3, next step is dismissal",
      rows: active.filter((r) => reprimandTypeByName(r.type)?.level === 4),
      value: metrics.final,
      tone: "danger",
    },
    {
      title: "Ending soon",
      description: "Active letters ending in 60 days",
      rows: active.filter((r) => daysTo(r.endDate) <= 60),
      value: metrics.ending,
    },
    {
      title: "Issued this month",
      description: today().toLocaleString("en-GB", { month: "long", year: "numeric" }),
      rows: (all ?? []).filter((r) => r.issuedAt.slice(0, 7) === day(0).slice(0, 7)),
      value: metrics.month,
    },
  ];

  const columns: Column<ReprimandRow>[] = [
    {
      key: "employee",
      header: "Employee",
      cell: (r) => <EmployeeCell employeeId={r.employeeId} />,
      sort: (r) => employeeById(r.employeeId)?.fullName,
      csv: (r) => employeeById(r.employeeId)?.fullName,
      className: "max-w-[200px]",
    },
    companyColumn((r) => employeeById(r.employeeId)?.entityId),
    {
      key: "type",
      header: "Type",
      cell: (r) => <ReprimandTypeBadge type={r.type} />,
      sort: (r) => reprimandTypeByName(r.type)?.level ?? 9,
      csv: (r) => r.type,
    },
    {
      key: "reason",
      header: "Violation",
      cell: (r) => <span className="text-muted-foreground">{r.reason}</span>,
      csv: (r) => r.reason,
      maxWidth: 128,
      hideOnMobile: true,
    },
    {
      // One column for the period the letter is valid, so the row stays on one line.
      key: "effective",
      header: "Valid",
      icon: CalendarRange,
      cell: (r) => (
        <span className="whitespace-nowrap tabular">
          {fmtDate(r.effectiveDate)} – {fmtDate(r.endDate)}
        </span>
      ),
      sort: (r) => r.effectiveDate,
      csv: (r) => `${r.effectiveDate} to ${r.endDate}`,
    },
    {
      key: "status",
      header: "Status",
      cell: (r) => (
        <StatusBadge tone={statusTone[r.status]} dot={r.status === "Active"}>
          {r.status}
        </StatusBadge>
      ),
      sort: (r) => STATUSES.indexOf(r.status),
      csv: (r) => r.status,
    },
  ];

  // The view tabs sit in the table toolbar, with search and Filter on the right.
  const tabs = (
    <Segmented
      value={view}
      onChange={(v) => go({ view: v })}
      options={[
        { value: "list", label: "Reprimand list", count: all?.length },
        { value: "types", label: "Type settings", count: types.data?.length },
      ]}
    />
  );

  return (
    <div>
      <PageHeader
        title="Reprimand"
        actions={
          <>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline">
                  <ArrowDownUp /> Import / export <ChevronDown className="-mr-1 opacity-60" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-52">
                {canEdit ? (
                  <DropdownMenuItem onClick={() => setImporting(true)}>
                    <Upload /> Import reprimands
                  </DropdownMenuItem>
                ) : null}
                <DropdownMenuItem
                  disabled={!all?.length}
                  onClick={() => downloadTableCsv(columns, all ?? [], "reprimands")}
                >
                  <Download /> Export to CSV
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
            {canEdit ? (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button>
                    <Plus /> Create <ChevronDown className="-mr-1 opacity-80" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-52">
                  <DropdownMenuItem onClick={() => setCreating(true)}>
                    <ShieldPlus /> Create reprimand
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => setTypeDialog({})}>
                    <Tags /> Create type
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            ) : null}
          </>
        }
      />

      {view === "list" ? (
        <>
          <div className="mb-7 grid grid-cols-2 gap-5 lg:grid-cols-4">
            {cards.map((c) => (
              <Metric
                key={c.title}
                label={c.title}
                value={num(c.value)}
                foot={c.description}
                tone={c.tone}
                arrow
                onClick={() => setBreakdown(c)}
              />
            ))}
          </div>
          <DataTable
            layout="detached"
            toolbarStart={tabs}
            rows={data ? all : undefined}
            loading={loading}
            columns={columns}
            rowKey={(r) => r.id}
            searchText={(r) =>
              `${r.number} ${employeeById(r.employeeId)?.fullName} ${employeeById(r.employeeId)?.employeeId} ${r.reason}`
            }
            searchPlaceholder="Search name or violation"
            filters={[
              {
                key: "status",
                label: "Statuses",
                options: STATUSES.map((s) => ({ value: s, label: s })),
                match: (r, v) => r.status === v,
              },
              {
                key: "type",
                label: "Types",
                options: (types.data ?? []).map((t) => ({ value: t.name, label: t.name })),
                match: (r, v) => r.type === v,
              },
            ]}
            filterValues={filters}
            onFilterValuesChange={setFilters}
            onRowClick={(r) => setOpen(r.id)}
            selectable={canEdit}
            bulkActions={(sel, clear) => {
              // The same actions the row menu had; each works on one letter.
              const one = sel.length === 1 ? sel[0] : null;
              return one ? (
                <>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setOpen(one.id);
                      clear();
                    }}
                  >
                    <Eye /> See details
                  </Button>
                  {one.status === "Active" ? (
                    <>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setEditing(one);
                          clear();
                        }}
                      >
                        <Pencil /> Edit
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        className="text-danger hover:text-danger"
                        onClick={() => {
                          setCancelling(one);
                          clear();
                        }}
                      >
                        <Ban /> Cancel reprimand
                      </Button>
                    </>
                  ) : null}
                </>
              ) : (
                <span className="text-[13px] text-muted-foreground">
                  Select one letter to see, edit or cancel it.
                </span>
              );
            }}
            initialSort={{ key: "effective", dir: "desc" }}
            emptyTitle="No reprimands yet"
            emptyDescription="Warning letters you create are listed here."
          />
        </>
      ) : (
        <TypeSettings
          tabs={tabs}
          rows={types.data}
          loading={types.loading}
          canEdit={canEdit}
          onEdit={(t) => setTypeDialog({ type: t })}
        />
      )}

      <BreakdownSheet
        data={breakdown}
        onClose={() => setBreakdown(null)}
        onOpen={(id) => {
          setBreakdown(null);
          setOpen(id);
        }}
      />
      <ReprimandDetail
        reprimand={selected}
        canEdit={canEdit}
        onClose={() => setOpen(undefined)}
        onEdit={(r) => setEditing(r)}
        onCancel={(r) => setCancelling(r)}
      />
      <ReprimandDialog open={creating} onOpenChange={setCreating} />
      <ReprimandDialog
        open={!!editing}
        onOpenChange={(v) => !v && setEditing(null)}
        reprimand={editing ?? undefined}
      />
      <ReprimandTypeDialog
        open={!!typeDialog}
        onOpenChange={(v) => !v && setTypeDialog(null)}
        type={typeDialog?.type}
      />
      <DecisionDialog
        open={!!cancelling}
        onOpenChange={(v) => !v && setCancelling(null)}
        title={`Cancel ${cancelling?.number ?? "this reprimand"}?`}
        description="The letter stays in the employee's history, marked as cancelled, and no longer counts toward the next warning level."
        confirmLabel="Cancel reprimand"
        destructive
        noteRequired
        noteLabel="Reason"
        onConfirm={async (note) => {
          if (!cancelling) return;
          try {
            await cancel.run(cancelling.id, note);
            toast.success(`${cancelling.number} cancelled`);
          } catch (err) {
            toast.error(errorMessage(err));
            throw err;
          }
        }}
      />
      <ImportSheet open={importing} onOpenChange={setImporting} />
    </div>
  );
}

// ── Type settings ─────────────────────────────────────────────────────────

function TypeSettings({
  tabs,
  rows,
  loading,
  canEdit,
  onEdit,
}: {
  tabs: ReactNode;
  rows?: ReprimandTypeRow[];
  loading: boolean;
  canEdit: boolean;
  onEdit: (t: ReprimandTypeRow) => void;
}) {
  const toggle = useMutation(setReprimandTypeActive);
  const remove = useMutation(deleteReprimandType);
  const columns: Column<ReprimandTypeRow>[] = [
    {
      key: "name",
      header: "Type name",
      cell: (t) => <span className="font-medium">{t.name}</span>,
      sort: (t) => t.level ?? 99,
      csv: (t) => t.name,
    },
    {
      key: "level",
      header: "Level",
      icon: null,
      cell: (t) =>
        t.level !== null ? (
          <span className="tabular">Level {t.level}</span>
        ) : (
          <span className="text-muted-foreground">Custom</span>
        ),
      sort: (t) => t.level ?? 99,
      csv: (t) => (t.level !== null ? `Level ${t.level}` : "Custom"),
    },
    {
      key: "months",
      header: "Default duration",
      cell: (t) => (
        <span className="whitespace-nowrap tabular">
          {t.months} {t.months === 1 ? "month" : "months"}
        </span>
      ),
      sort: (t) => t.months,
    },
    {
      key: "used",
      header: "Letters",
      cell: (t) => (
        <span className="whitespace-nowrap tabular">
          {num(t.activeCount)} active
          <span className="text-muted-foreground"> of {num(t.totalCount)}</span>
        </span>
      ),
      sort: (t) => t.totalCount,
      csv: (t) => `${t.activeCount}/${t.totalCount}`,
    },
    {
      key: "status",
      header: "Status",
      cell: (t) =>
        t.active ? (
          <StatusBadge tone="success">Active</StatusBadge>
        ) : (
          <StatusBadge tone="neutral">Inactive</StatusBadge>
        ),
      sort: (t) => (t.active ? 0 : 1),
      csv: (t) => (t.active ? "Active" : "Inactive"),
    },
    {
      key: "actions",
      header: "",
      cell: (t) =>
        canEdit ? (
          <RowActions>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button size="sm" className="h-8 gap-1">
                  Action <ChevronDown className="-mr-0.5 opacity-80" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-48">
                <DropdownMenuItem onClick={() => onEdit(t)}>
                  <Pencil /> Edit
                </DropdownMenuItem>
                <DropdownMenuItem
                  onClick={async () => {
                    try {
                      await toggle.run(t.id, !t.active);
                      toast.success(`${t.name} ${t.active ? "deactivated" : "activated"}`);
                    } catch (e) {
                      toast.error(errorMessage(e));
                    }
                  }}
                >
                  <Power /> {t.active ? "Deactivate" : "Activate"}
                </DropdownMenuItem>
                {!t.active && t.level === null ? (
                  <>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      className="text-danger"
                      onClick={async () => {
                        try {
                          await remove.run(t.id);
                          toast.success(`${t.name} deleted`);
                        } catch (e) {
                          toast.error(errorMessage(e));
                        }
                      }}
                    >
                      <Trash2 /> Delete
                    </DropdownMenuItem>
                  </>
                ) : null}
              </DropdownMenuContent>
            </DropdownMenu>
          </RowActions>
        ) : null,
      align: "right",
    },
  ];
  return (
    <div>
      <DataTable
        layout="detached"
        toolbarStart={tabs}
        rows={rows}
        loading={loading}
        columns={columns}
        rowKey={(t) => t.id}
        onRowClick={canEdit ? onEdit : undefined}
        initialSort={{ key: "name", dir: "asc" }}
        emptyTitle="No types yet"
      />
      <p className="mt-3 px-1 text-[13px] text-muted-foreground">
        Verbal warning, SP1, SP2 and SP3 are the statutory levels used to suggest the next letter. A
        type has to be deactivated before it can be deleted.
      </p>
    </div>
  );
}

// ── KPI breakdown ─────────────────────────────────────────────────────────

interface Breakdown {
  title: string;
  description: string;
  rows: ReprimandRow[];
}

/**
 * What a KPI card counts: one strip with the total and each letter type,
 * how it splits by company, and the letters themselves (soonest to end first).
 */
function BreakdownSheet({
  data,
  onClose,
  onOpen,
}: {
  data: Breakdown | null;
  onClose: () => void;
  onOpen: (id: string) => void;
}) {
  const typeNames = data
    ? [...new Set(data.rows.map((r) => r.type))].sort(
        (a, b) => (reprimandTypeByName(a)?.level ?? 9) - (reprimandTypeByName(b)?.level ?? 9),
      )
    : [];
  const byCompany = data
    ? [...new Set(data.rows.map((r) => employeeById(r.employeeId)?.entityId ?? ""))]
        .map((id) => ({
          entity: entityById(id),
          count: data.rows.filter((r) => employeeById(r.employeeId)?.entityId === id).length,
        }))
        .sort((a, b) => b.count - a.count)
    : [];
  const total = data?.rows.length ?? 0;
  const strip = [
    { label: "Total", value: total },
    ...typeNames.map((t) => ({ label: t, value: data!.rows.filter((r) => r.type === t).length })),
  ];
  const sorted = data ? [...data.rows].sort((a, b) => a.endDate.localeCompare(b.endDate)) : [];

  return (
    <Sheet open={!!data} onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="flex w-full flex-col gap-0 p-0 sm:max-w-2xl">
        {data ? (
          <>
            <SheetHeader className="space-y-1 px-6 pb-5 pt-6 text-left">
              <SheetTitle>{data.title}</SheetTitle>
              <SheetDescription>{data.description}</SheetDescription>
            </SheetHeader>
            <div className="min-h-0 flex-1 space-y-7 overflow-y-auto px-6 pb-8">
              <dl
                className="grid overflow-hidden rounded-xl border"
                style={{
                  gridTemplateColumns: `repeat(${Math.min(strip.length, 6)}, minmax(0, 1fr))`,
                }}
              >
                {strip.slice(0, 6).map((x, i) => (
                  <div key={x.label} className={i > 0 ? "border-l px-4 py-3.5" : "px-4 py-3.5"}>
                    <dt className="truncate text-[12.5px] text-muted-foreground">{x.label}</dt>
                    <dd
                      className={
                        i === 0
                          ? "mt-1 text-2xl font-semibold tracking-[-0.02em] tabular"
                          : "mt-1 text-xl font-medium tabular"
                      }
                    >
                      {num(x.value)}
                    </dd>
                  </div>
                ))}
              </dl>

              {byCompany.length ? (
                <section>
                  <h3 className="mb-3 text-sm font-semibold">By company</h3>
                  <ul className="space-y-4">
                    {byCompany.map(({ entity, count }) => (
                      <li key={entity?.id ?? "none"}>
                        <div className="flex items-baseline justify-between gap-3 text-sm">
                          <span className="truncate font-medium">{entity?.legalName ?? "-"}</span>
                          <span className="shrink-0 tabular">
                            <span className="font-semibold">{num(count)}</span>
                            <span className="ml-2 text-muted-foreground">
                              {total ? Math.round((count / total) * 100) : 0}%
                            </span>
                          </span>
                        </div>
                        <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-muted">
                          <div
                            className="h-full rounded-full bg-plum-chart"
                            style={{ width: `${total ? (count / total) * 100 : 0}%` }}
                          />
                        </div>
                      </li>
                    ))}
                  </ul>
                </section>
              ) : null}

              <section>
                <h3 className="mb-1 flex items-baseline justify-between text-sm font-semibold">
                  Letters
                  <span className="text-[12.5px] font-normal text-muted-foreground">
                    {num(sorted.length)} {sorted.length === 1 ? "letter" : "letters"}
                  </span>
                </h3>
                {sorted.length === 0 ? (
                  <p className="py-6 text-center text-sm text-muted-foreground">
                    Nothing here right now.
                  </p>
                ) : (
                  <ul className="divide-y">
                    {sorted.map((r) => (
                      <li key={r.id}>
                        <button
                          type="button"
                          onClick={() => onOpen(r.id)}
                          className="-mx-2 flex w-[calc(100%+1rem)] cursor-pointer items-center gap-3 rounded-md px-2 py-3 text-left hover:bg-muted/60"
                        >
                          <EmployeeCell
                            employeeId={r.employeeId}
                            sub={r.reason}
                            size={32}
                            link={false}
                            className="flex-1"
                          />
                          <ReprimandTypeBadge type={r.type} />
                          <div className="w-24 shrink-0 text-right">
                            <div className="text-[12px] text-muted-foreground">Ends</div>
                            <div className="text-sm tabular">{fmtDate(r.endDate)}</div>
                          </div>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </div>
          </>
        ) : null}
      </SheetContent>
    </Sheet>
  );
}

// ── Detail ────────────────────────────────────────────────────────────────

function ReprimandDetail({
  reprimand: r,
  canEdit,
  onClose,
  onEdit,
  onCancel,
}: {
  reprimand?: ReprimandRow;
  canEdit: boolean;
  onClose: () => void;
  onEdit: (r: ReprimandRow) => void;
  onCancel: (r: ReprimandRow) => void;
}) {
  const session = useSession();
  const save = useMutation(setReprimandFeedback);
  const [draft, setDraft] = useState<string | null>(null);
  const e = employeeById(r?.employeeId);
  const history = useApi(
    () => (r ? listReprimands(r.employeeId) : Promise.resolve([] as ReprimandRow[])),
    [r?.employeeId, r?.id],
  );
  const others = (history.data ?? []).filter((x) => x.id !== r?.id);
  const x = r ? reprimandExtrasOf(r.id) : {};
  const feedback = x.feedback;

  return (
    <Sheet
      open={!!r}
      onOpenChange={(v) => {
        if (!v) {
          setDraft(null);
          onClose();
        }
      }}
    >
      <SheetContent className="flex w-full flex-col gap-0 p-0 sm:max-w-lg">
        {r && e ? (
          <>
            <SheetHeader className="space-y-3 border-b px-6 pb-4 pt-5 text-left">
              <div className="flex items-center gap-3 pr-8">
                <PersonAvatar id={e.id} name={e.fullName} hue={e.avatarHue} size={44} />
                <div className="min-w-0">
                  <SheetTitle className="truncate text-lg">
                    <Link
                      to="/employees/$employeeId"
                      params={{ employeeId: e.id }}
                      search={{ tab: "history" }}
                      className="hover:text-primary"
                    >
                      {e.fullName}
                    </Link>
                  </SheetTitle>
                  <SheetDescription className="truncate">
                    {e.employeeId}, {positionName(e.positionId)}
                  </SheetDescription>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <ReprimandTypeBadge type={r.type} />
                <StatusBadge tone={statusTone[r.status]} dot={r.status === "Active"}>
                  {r.status}
                </StatusBadge>
                <span className="text-[13px] text-muted-foreground tabular">{r.number}</span>
              </div>
            </SheetHeader>

            <div className="min-h-0 flex-1 space-y-6 overflow-y-auto px-6 py-5">
              <dl className="grid grid-cols-2 gap-x-6 gap-y-4 text-sm">
                <div>
                  <dt className="text-[12px] text-muted-foreground">Effective Date</dt>
                  <dd className="mt-0.5">{fmtDate(r.effectiveDate)}</dd>
                </div>
                <div>
                  <dt className="text-[12px] text-muted-foreground">End Date</dt>
                  <dd className="mt-0.5">
                    {fmtDate(r.endDate)}
                    {r.status === "Active" ? (
                      <span className="text-muted-foreground">
                        {" "}
                        ({daysTo(r.endDate) <= 0 ? "today" : `in ${daysTo(r.endDate)} days`})
                      </span>
                    ) : null}
                  </dd>
                </div>
                <div className="col-span-2">
                  <dt className="text-[12px] text-muted-foreground">Violation</dt>
                  <dd className="mt-0.5 leading-relaxed">{r.reason}</dd>
                </div>
                {r.notes ? (
                  <div className="col-span-2">
                    <dt className="text-[12px] text-muted-foreground">Notes</dt>
                    <dd className="mt-0.5 leading-relaxed">{r.notes}</dd>
                  </div>
                ) : null}
                {r.cancelled ? (
                  <div className="col-span-2">
                    <dt className="text-[12px] text-muted-foreground">Cancellation Reason</dt>
                    <dd className="mt-0.5">{r.cancelledReason || "-"}</dd>
                  </div>
                ) : null}
                <div>
                  <dt className="text-[12px] text-muted-foreground">Issued</dt>
                  <dd className="mt-0.5">
                    {fmtDate(r.issuedAt)}
                    <span className="text-muted-foreground">, {personName(r.issuedById)}</span>
                  </dd>
                </div>
                <div>
                  <dt className="text-[12px] text-muted-foreground">Emailed To</dt>
                  <dd className="mt-0.5">
                    {[
                      x.notifyManager ? "Manager" : null,
                      x.notifyApprovers ? "Approval line" : null,
                    ]
                      .filter(Boolean)
                      .join(", ") || "Nobody"}
                  </dd>
                </div>
                {x.editedAt ? (
                  <div className="col-span-2 text-[13px] text-muted-foreground">
                    Edited {fmtDateTime(x.editedAt)} by {personName(x.editedById)}
                  </div>
                ) : null}
              </dl>

              <section className="space-y-2">
                <h3 className="text-sm font-semibold">Documents</h3>
                {!r.cancelled ? (
                  <a
                    href={`/docs/reprimand-letter/${r.id}`}
                    className="flex items-center gap-3 rounded-lg border p-3 text-sm hover:border-primary/40 hover:bg-magenta-soft/30"
                  >
                    <span className="flex h-8 w-8 items-center justify-center rounded-md bg-danger-soft text-danger">
                      <FileText className="h-4 w-4" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block font-medium">Reprimand letter</span>
                      <span className="block text-[13px] text-muted-foreground">
                        {r.number}.pdf
                      </span>
                    </span>
                  </a>
                ) : null}
                {x.attachmentName ? (
                  <div className="flex items-center gap-3 rounded-lg border p-3 text-sm">
                    <span className="flex h-8 w-8 items-center justify-center rounded-md bg-muted text-muted-foreground">
                      <Paperclip className="h-4 w-4" />
                    </span>
                    <span className="min-w-0 flex-1 truncate">{x.attachmentName}</span>
                  </div>
                ) : r.cancelled ? (
                  <p className="text-[13px] text-muted-foreground">No documents.</p>
                ) : null}
              </section>

              <section>
                <h3 className="mb-2 text-sm font-semibold">Feedback</h3>
                {draft === null && feedback ? (
                  <div className="rounded-lg bg-muted/50 px-3.5 py-3 text-sm">
                    <p className="leading-relaxed">{feedback.text}</p>
                    <p className="mt-1.5 text-[12px] text-muted-foreground">
                      {personName(feedback.byId)}, {fmtDateTime(feedback.at)}
                      {canEdit ? (
                        <>
                          {" · "}
                          <button
                            type="button"
                            onClick={() => setDraft(feedback.text)}
                            className="font-medium text-primary hover:underline"
                          >
                            Edit
                          </button>
                        </>
                      ) : null}
                    </p>
                  </div>
                ) : canEdit && (draft !== null || !feedback) ? (
                  <div className="space-y-2">
                    <Textarea
                      rows={3}
                      value={draft ?? ""}
                      onChange={(ev) => setDraft(ev.target.value)}
                      placeholder="How did the employee respond? Any improvement since the letter?"
                    />
                    <div className="flex justify-end gap-2">
                      {draft !== null && feedback ? (
                        <Button size="sm" variant="ghost" onClick={() => setDraft(null)}>
                          Cancel
                        </Button>
                      ) : null}
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={!draft?.trim() || save.pending}
                        onClick={async () => {
                          try {
                            await save.run(r.id, draft ?? "", session.employee.id);
                            toast.success("Feedback saved");
                            setDraft(null);
                          } catch (err) {
                            toast.error(errorMessage(err));
                          }
                        }}
                      >
                        Save feedback
                      </Button>
                    </div>
                  </div>
                ) : (
                  <p className="text-[13px] text-muted-foreground">No feedback yet.</p>
                )}
              </section>

              <section>
                <h3 className="mb-2 text-sm font-semibold">
                  Other Reprimands for {e.fullName.split(" ")[0]}
                </h3>
                {others.length ? (
                  <ul className="divide-y rounded-lg border text-sm">
                    {others.map((o) => (
                      <li
                        key={o.id}
                        className="flex items-center justify-between gap-3 px-3.5 py-2.5"
                      >
                        <span className="flex min-w-0 items-center gap-2">
                          <ReprimandTypeBadge type={o.type} />
                          <span className="truncate text-[13px] text-muted-foreground">
                            {fmtDate(o.effectiveDate)} to {fmtDate(o.endDate)}
                          </span>
                        </span>
                        <span className="text-[13px] text-muted-foreground">{o.status}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-[13px] text-muted-foreground">None on record.</p>
                )}
              </section>
            </div>

            {canEdit && r.status === "Active" ? (
              <SheetActions>
                <Button
                  variant="outline"
                  className="text-danger hover:text-danger"
                  onClick={() => onCancel(r)}
                >
                  <Ban /> Cancel reprimand
                </Button>
                <Button variant="outline" onClick={() => onEdit(r)}>
                  <Pencil /> Edit
                </Button>
              </SheetActions>
            ) : null}
          </>
        ) : null}
      </SheetContent>
    </Sheet>
  );
}

// ── Import ────────────────────────────────────────────────────────────────

const COLUMNS = [
  { key: "employeeId", label: "Employee ID", required: true },
  { key: "type", label: "Reprimand type", required: true, hint: "a type name from Type settings" },
  { key: "effective", label: "Effective date", required: true, hint: "YYYY-MM-DD" },
  { key: "end", label: "End date", hint: "empty uses the type's default duration" },
  { key: "reason", label: "Violation", required: true },
  { key: "notes", label: "Notes" },
];

function ImportSheet({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
}) {
  const session = useSession();
  const scope = useScope();
  const sample = useMemo(() => {
    const pick = employees.filter(
      (e) => e.active && !e.resignDate && scope.visibleEmployee(e) && e.branchId === "br-cikupa",
    );
    const [a, b, c] = pick.slice(30);
    const d = day(-2);
    return [
      [
        a?.employeeId ?? "",
        "Verbal warning",
        d,
        "",
        "Late arrival 5 times in November",
        "Coached by the line leader",
      ],
      [
        b?.employeeId ?? "",
        "Safety warning (K3)",
        d,
        "",
        "No ear protection in the stamping area",
        "",
      ],
      [
        c?.employeeId ?? "",
        "SP1",
        d,
        "",
        "Left the line without permission during the shift",
        "Meeting held with HR",
      ],
      ["BHJ-0999", "SP1", d, "", "Absent without notice for 2 days", ""],
      [a?.employeeId ?? "", "Final warning", d, "", "Repeated lateness", ""],
    ];
  }, [scope]);

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-full overflow-y-auto p-0 sm:max-w-3xl">
        <SheetHeader className="border-b px-6 py-5">
          <SheetTitle>Import reprimands</SheetTitle>
          <SheetDescription>
            Create many letters at once from a spreadsheet. Each row becomes an active reprimand.
          </SheetDescription>
        </SheetHeader>
        <div className="p-6">
          <ImportFlow<ReprimandInput>
            templateName="Template_Reprimand"
            columns={COLUMNS}
            sampleRows={sample}
            check={(v, all) => {
              const errors: string[] = [];
              const e = employees.find(
                (x) => x.employeeId.toLowerCase() === v.employeeId.toLowerCase(),
              );
              if (!e) errors.push(`Employee ID ${v.employeeId || "(empty)"} doesn't exist.`);
              else if (!e.active) errors.push(`${e.fullName} is no longer active.`);
              const t = reprimandTypeByName(v.type);
              if (!t) errors.push(`Type "${v.type}" isn't in Type settings.`);
              else if (!t.active) errors.push(`${t.name} is deactivated.`);
              const ymdOk = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s);
              if (!ymdOk(v.effective)) errors.push("Effective date must be YYYY-MM-DD.");
              const end =
                v.end || (t && ymdOk(v.effective) ? addMonths(v.effective, t.months) : "");
              if (v.end && !ymdOk(v.end)) errors.push("End date must be YYYY-MM-DD.");
              else if (end && ymdOk(v.effective)) {
                if (end <= v.effective) errors.push("End date must be after the effective date.");
                else if (end > addMonths(v.effective, MAX_REPRIMAND_MONTHS))
                  errors.push(`At most ${MAX_REPRIMAND_MONTHS} months (PP 35/2021).`);
              }
              if (!v.reason) errors.push("Write the violation.");
              const dup = all.filter(
                (x) => x.employeeId === v.employeeId && x.type === v.type,
              ).length;
              if (dup > 1) errors.push("The same employee and type appear twice in the file.");
              return {
                errors,
                parsed:
                  e && t
                    ? {
                        employeeId: e.id,
                        type: t.name,
                        effectiveDate: v.effective,
                        endDate: end,
                        reason: v.reason,
                        notes: v.notes,
                        notifyManager: true,
                        notifyApprovers: false,
                        byId: session.employee.id,
                      }
                    : undefined,
              };
            }}
            previewColumns={[
              { key: "employeeId", label: "Employee ID" },
              { key: "type", label: "Type" },
              { key: "effective", label: "Effective" },
              { key: "reason", label: "Violation" },
            ]}
            noun={["reprimand", "reprimands"]}
            submitLabel={(n) => `Create ${num(n)} ${n === 1 ? "reprimand" : "reprimands"}`}
            successMessage={(n) => `${num(n)} ${n === 1 ? "reprimand" : "reprimands"} created`}
            onSubmit={importReprimands}
            renderDone={(n, reset) => (
              <div className="rounded-xl border bg-card p-6 text-center">
                <p className="text-lg font-semibold">
                  {num(n)} {n === 1 ? "reprimand" : "reprimands"} created
                </p>
                <p className="mt-1 text-sm text-muted-foreground">
                  Each employee's manager was emailed and the letters are in their app.
                </p>
                <div className="mt-4 flex justify-center gap-2">
                  <Button variant="outline" onClick={reset}>
                    Import another file
                  </Button>
                  <Button onClick={() => onOpenChange(false)}>Back to the list</Button>
                </div>
              </div>
            )}
          />
        </div>
      </SheetContent>
    </Sheet>
  );
}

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
  ChevronRight,
  Eye,
  FileText,
  Paperclip,
  Pencil,
  Plus,
  Power,
  ShieldPlus,
  Tags,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { Metric, PageHeader, Segmented } from "@/components/app/page";
import { DataTable, type Column } from "@/components/app/data-table";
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
import { EFFECT_ICON, ReprimandEffects } from "@/components/employees/reprimand-effects";
import { activeReprimandTypes, effectInfo } from "@/lib/api/employees-reprimand";
import { cn } from "@/lib/utils";
import { titleCase } from "@/lib/title-case";
import { DecisionDialog } from "@/components/employees/decision-dialog";
import { errorMessage } from "@/components/employees/fields";
import { cancelReprimand, listReprimands, type ReprimandRow } from "@/lib/api/employees";
import {
  deleteReprimandType,
  listReprimandTypes,
  reprimandExtrasOf,
  setReprimandFeedback,
  setReprimandTypeActive,
  type ReprimandTypeRow,
} from "@/lib/api/employees-reprimand";
import { useApi, useMutation } from "@/lib/use-api";
import { useScope, useSession } from "@/lib/session";
import { employeeById } from "@/mocks/data/employees";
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
const daysBetween = (a: string, b: string) =>
  Math.round((new Date(b).getTime() - new Date(a).getTime()) / 86_400_000);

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
  const [typeOpen, setTypeOpen] = useState<string | null>(null);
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
          onOpen={(t) => setTypeOpen(t.id)}
        />
      )}
      <TypeSheet
        type={types.data?.find((t) => t.id === typeOpen)}
        letters={all}
        canEdit={canEdit}
        onClose={() => setTypeOpen(null)}
        onEdit={(t) => setTypeDialog({ type: t })}
        onOpenLetter={(id) => {
          setTypeOpen(null);
          setOpen(id);
        }}
      />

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
        onOpenLetter={setOpen}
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
  onOpen,
}: {
  tabs: ReactNode;
  rows?: ReprimandTypeRow[];
  loading: boolean;
  canEdit: boolean;
  onEdit: (t: ReprimandTypeRow) => void;
  onOpen: (t: ReprimandTypeRow) => void;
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
      key: "effects",
      header: "While active",
      icon: null,
      cell: (t) =>
        t.effects.length ? (
          <span className="flex items-center gap-1.5">
            {t.effects.map((k) => {
              const Icon = EFFECT_ICON[k];
              return (
                <span
                  key={k}
                  title={effectInfo(k).label}
                  className="flex h-6 w-6 items-center justify-center rounded-md bg-danger-soft text-danger"
                >
                  <Icon className="h-3.5 w-3.5" />
                </span>
              );
            })}
            <span className="ml-0.5 whitespace-nowrap text-[13px] text-muted-foreground">
              {t.effects.length} {t.effects.length === 1 ? "effect" : "effects"}
            </span>
          </span>
        ) : (
          <span className="text-muted-foreground">Record only</span>
        ),
      sort: (t) => t.effects.length,
      csv: (t) => t.effects.map((k) => effectInfo(k).label).join("; ") || "Record only",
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
        onRowClick={onOpen}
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

// ── Type detail ───────────────────────────────────────────────────────────

/** A type's policy: how long a letter lasts, what changes meanwhile, and what comes next. */
function TypeSheet({
  type: t,
  letters,
  canEdit,
  onClose,
  onEdit,
  onOpenLetter,
}: {
  type?: ReprimandTypeRow;
  /** Every letter on record, to list who has one of this type active. */
  letters?: ReprimandRow[];
  canEdit: boolean;
  onClose: () => void;
  onEdit: (t: ReprimandTypeRow) => void;
  onOpenLetter: (id: string) => void;
}) {
  const toggle = useMutation(setReprimandTypeActive);
  const active = (letters ?? []).filter((r) => r.type === t?.name && r.status === "Active");
  const ladder = activeReprimandTypes().filter((x) => x.level !== null);
  const sample = t ? `${t.code}/${day(0).slice(0, 4)}/${day(0).slice(5, 7)}/0001` : "";
  return (
    <Sheet open={!!t} onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="flex w-full flex-col gap-0 p-0 sm:max-w-lg">
        {t ? (
          <>
            <SheetHeader className="space-y-1.5 border-b px-6 pb-4 pt-5 text-left">
              <div className="flex items-center gap-2 pr-10">
                <SheetTitle className="text-lg">{t.name}</SheetTitle>
                {t.active ? (
                  <StatusBadge tone="success">Active</StatusBadge>
                ) : (
                  <StatusBadge tone="neutral">Inactive</StatusBadge>
                )}
              </div>
              <SheetDescription>{t.description || "No description"}</SheetDescription>
            </SheetHeader>

            <div className="min-h-0 flex-1 space-y-6 overflow-y-auto px-6 py-5">
              <section className="space-y-2.5">
                <SectionTitle>Warning ladder</SectionTitle>
                {t.level !== null ? (
                  <ol className="flex items-center gap-1.5">
                    {ladder.map((x, i) => {
                      const on = x.id === t.id;
                      const past = x.level! < t.level!;
                      return (
                        <li key={x.id} className="flex min-w-0 flex-1 items-center gap-1.5">
                          <span
                            className={cn(
                              "flex h-9 min-w-0 flex-1 items-center justify-center rounded-lg border px-2 text-[13px] font-medium",
                              on
                                ? "border-primary bg-primary text-primary-foreground"
                                : past
                                  ? "bg-muted/60 text-muted-foreground"
                                  : "text-foreground",
                            )}
                          >
                            <span className="truncate">
                              {x.name === "Verbal warning" ? "Verbal" : x.name}
                            </span>
                          </span>
                          {i < ladder.length - 1 ? (
                            <ChevronRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                          ) : null}
                        </li>
                      );
                    })}
                  </ol>
                ) : (
                  <p className="rounded-lg bg-muted/50 px-3.5 py-3 text-sm text-muted-foreground">
                    A custom type sits outside the ladder, so it doesn't change the next level
                    suggested for an employee.
                  </p>
                )}
              </section>

              <dl className="grid grid-cols-[1fr_1.5fr_1fr] divide-x rounded-xl border text-sm">
                <Fact
                  label="Valid for"
                  value={`${t.months} ${t.months === 1 ? "month" : "months"}`}
                />
                <Fact
                  label="Letter number"
                  value={<span className="whitespace-nowrap">{sample}</span>}
                />
                <Fact
                  label="Letters"
                  value={
                    <>
                      {num(t.activeCount)} active
                      <span className="block text-[12px] font-normal text-muted-foreground">
                        of {num(t.totalCount)} issued
                      </span>
                    </>
                  }
                />
              </dl>

              <section className="space-y-2.5">
                <SectionTitle>While a letter is active</SectionTitle>
                <div className="rounded-xl border p-4">
                  <ReprimandEffects type={t} />
                </div>
              </section>

              <section className="space-y-2.5">
                <SectionTitle>Active now</SectionTitle>
                {active.length ? (
                  <ul className="divide-y rounded-xl border">
                    {active.map((r) => {
                      const emp = employeeById(r.employeeId);
                      return (
                        <li key={r.id}>
                          <button
                            type="button"
                            onClick={() => onOpenLetter(r.id)}
                            className="flex w-full items-center gap-3 px-3.5 py-2.5 text-left hover:bg-muted/50"
                          >
                            <PersonAvatar
                              id={emp?.id}
                              name={emp?.fullName ?? ""}
                              hue={emp?.avatarHue}
                              size={28}
                            />
                            <span className="min-w-0 flex-1">
                              <span className="block truncate text-sm font-medium">
                                {emp?.fullName}
                              </span>
                              <span className="block truncate text-[12px] text-muted-foreground">
                                {r.reason}
                              </span>
                            </span>
                            <span className="shrink-0 text-[12px] text-muted-foreground">
                              until {fmtDate(r.endDate)}
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                ) : (
                  <p className="text-[13px] text-muted-foreground">
                    Nobody has an active {t.name} letter.
                  </p>
                )}
              </section>
            </div>

            {canEdit ? (
              <SheetActions>
                <Button
                  variant="outline"
                  onClick={async () => {
                    try {
                      await toggle.run(t.id, !t.active);
                      toast.success(`${t.name} ${t.active ? "deactivated" : "activated"}`);
                    } catch (err) {
                      toast.error(errorMessage(err));
                    }
                  }}
                >
                  <Power /> {t.active ? "Deactivate" : "Activate"}
                </Button>
                <Button
                  onClick={() => {
                    onClose();
                    onEdit(t);
                  }}
                >
                  <Pencil /> Edit type
                </Button>
              </SheetActions>
            ) : null}
          </>
        ) : null}
      </SheetContent>
    </Sheet>
  );
}

function SectionTitle({ children }: { children: ReactNode }) {
  return <h3 className="text-sm font-semibold">{children}</h3>;
}

function Fact({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="min-w-0 px-3.5 py-3">
      <dt className="text-[12px] text-muted-foreground">{titleCase(label)}</dt>
      <dd className="mt-0.5 font-medium tabular">{value}</dd>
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

/** From effective to end date, with how far along the letter is. */
function Validity({ r }: { r: ReprimandRow }) {
  const total = Math.max(1, daysBetween(r.effectiveDate, r.endDate));
  const left = Math.max(0, daysTo(r.endDate));
  const pct = r.status === "Active" ? Math.min(100, ((total - left) / total) * 100) : 100;
  return (
    <div className="rounded-xl border p-4">
      <div className="flex items-baseline justify-between gap-3">
        <p className="text-sm">
          <span className="font-medium">{fmtDate(r.effectiveDate)}</span>
          <span className="text-muted-foreground"> to </span>
          <span className="font-medium">{fmtDate(r.endDate)}</span>
        </p>
        <p
          className={cn(
            "shrink-0 text-sm font-medium",
            r.status === "Active" ? "text-danger" : "text-muted-foreground",
          )}
        >
          {r.status === "Active"
            ? left === 0
              ? "Ends today"
              : `${left} ${left === 1 ? "day" : "days"} left`
            : r.status === "Cancelled"
              ? "Cancelled"
              : "Ended"}
        </p>
      </div>
      <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-muted">
        <div
          className={cn(
            "h-full rounded-full",
            r.status === "Active" ? "bg-danger" : "bg-muted-foreground/40",
          )}
          style={{ width: `${r.status === "Cancelled" ? 0 : pct}%` }}
        />
      </div>
    </div>
  );
}

function ReprimandDetail({
  reprimand: r,
  canEdit,
  onClose,
  onEdit,
  onCancel,
  onOpenLetter,
}: {
  reprimand?: ReprimandRow;
  canEdit: boolean;
  onClose: () => void;
  onEdit: (r: ReprimandRow) => void;
  onCancel: (r: ReprimandRow) => void;
  onOpenLetter: (id: string) => void;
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
              <Validity r={r} />

              {r.cancelled ? (
                <div className="rounded-xl border border-danger/20 bg-danger-soft px-4 py-3 text-sm">
                  <p className="font-medium text-danger">Cancelled</p>
                  <p className="mt-0.5 text-foreground/80">
                    {r.cancelledReason || "No reason given."}
                  </p>
                </div>
              ) : null}

              <section className="space-y-2.5">
                <SectionTitle>Violation</SectionTitle>
                <div className="rounded-xl bg-muted/50 px-4 py-3.5 text-sm">
                  <p className="font-medium leading-relaxed">{r.reason}</p>
                  {r.notes ? (
                    <p className="mt-1.5 leading-relaxed text-muted-foreground">{r.notes}</p>
                  ) : null}
                </div>
              </section>

              {!r.cancelled && reprimandTypeByName(r.type) ? (
                <section className="space-y-2.5">
                  <SectionTitle>
                    {r.status === "Active" ? "While this letter is active" : "While it was active"}
                  </SectionTitle>
                  <div className="rounded-xl border p-4">
                    <ReprimandEffects type={reprimandTypeByName(r.type)!} />
                  </div>
                </section>
              ) : null}

              <section className="space-y-2.5">
                <SectionTitle>Documents</SectionTitle>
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

              <section className="space-y-2.5">
                <SectionTitle>Feedback</SectionTitle>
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

              <section className="space-y-2.5">
                <SectionTitle>Record</SectionTitle>
                <dl className="grid grid-cols-2 gap-x-6 gap-y-4 rounded-xl border px-4 py-3.5 text-sm">
                  <div>
                    <dt className="text-[12px] text-muted-foreground">Issued By</dt>
                    <dd className="mt-0.5 font-medium">{personName(r.issuedById)}</dd>
                    <dd className="text-[12px] text-muted-foreground">{fmtDate(r.issuedAt)}</dd>
                  </div>
                  <div>
                    <dt className="text-[12px] text-muted-foreground">Emailed To</dt>
                    <dd className="mt-0.5 font-medium">
                      {[
                        x.notifyManager ? "Manager" : null,
                        x.notifyApprovers ? "Approval line" : null,
                      ]
                        .filter(Boolean)
                        .join(", ") || "Nobody"}
                    </dd>
                  </div>
                  {x.editedAt ? (
                    <div className="col-span-2 text-[12px] text-muted-foreground">
                      Edited {fmtDateTime(x.editedAt)} by {personName(x.editedById)}
                    </div>
                  ) : null}
                </dl>
              </section>

              <section className="space-y-2.5">
                <SectionTitle>Other reprimands for {e.fullName.split(" ")[0]}</SectionTitle>
                {others.length ? (
                  <ul className="divide-y rounded-xl border text-sm">
                    {others.map((o) => (
                      <li key={o.id}>
                        <button
                          type="button"
                          onClick={() => onOpenLetter(o.id)}
                          className="flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left hover:bg-muted/50"
                        >
                          <span className="flex min-w-0 items-center gap-2">
                            <ReprimandTypeBadge type={o.type} />
                            <span className="truncate text-[13px] text-muted-foreground">
                              {fmtDate(o.effectiveDate)} to {fmtDate(o.endDate)}
                            </span>
                          </span>
                          <StatusBadge tone={statusTone[o.status]} dot={o.status === "Active"}>
                            {o.status}
                          </StatusBadge>
                        </button>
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

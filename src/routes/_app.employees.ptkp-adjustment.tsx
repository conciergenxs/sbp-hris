/**
 * PTKP status adjustment (Talenta: Employee directory > PTKP status
 * adjustment). HR records a marriage or a new dependant ahead of time; the new
 * status applies from 1 January of the next tax year, so one year's PPh 21 is
 * never computed on two statuses.
 */
import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { ArrowRight, Minus, Plus, Trash2, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { Panel } from "@/components/app/page";
import { DataTable, type Column } from "@/components/app/data-table";
import { EmployeeCell } from "@/components/app/person";
import { StatusBadge } from "@/components/app/status-badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { DirectoryHeader } from "@/components/employees/directory-nav";
import { EmployeeMultiPicker } from "@/components/employees/employee-multi-picker";
import { errorMessage } from "@/components/employees/fields";
import { useApi, useMutation } from "@/lib/use-api";
import { useScope, useSession } from "@/lib/session";
import {
  adjustableTaxYears,
  createPtkpAdjustment,
  listPtkpChanges,
  removePtkpChange,
  type PtkpChangeRow,
} from "@/lib/api/employees-ptkp";
import { PTKP_OPTIONS, ptkpChangeLabel } from "@/mocks/employees/ptkp";
import { employeeById, type Employee, type Ptkp } from "@/mocks/data/employees";
import { positionName } from "@/mocks/employees/labels";
import { fmtDate, num } from "@/lib/format";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_app/employees/ptkp-adjustment")({
  component: Page,
});

function PtkpPair({ from, to }: { from: Ptkp; to: Ptkp }) {
  return (
    <span className="inline-flex items-center gap-2 whitespace-nowrap tabular">
      <span className="text-muted-foreground">{from}</span>
      <ArrowRight className="h-3.5 w-3.5 text-muted-foreground" />
      <span className="font-semibold">{to}</span>
    </span>
  );
}

interface Period {
  year: number;
  rows: PtkpChangeRow[];
  applied: boolean;
  latest: PtkpChangeRow;
}

/** "4 marriages, 5 new dependants": the kinds of change in a period, counted. */
function changeSummary(rows: PtkpChangeRow[]) {
  const kind = (r: PtkpChangeRow): [string, string] => {
    const fs = r.from.split("/")[0];
    const ts = r.to.split("/")[0];
    const fn = Number(r.from.split("/")[1]);
    const tn = Number(r.to.split("/")[1]);
    if (fs === "TK" && ts === "K") return ["marriage", "marriages"];
    if (fs === "K" && ts === "TK") return ["divorce or bereavement", "divorces or bereavements"];
    if (tn > fn) return ["new dependant", "new dependants"];
    return ["dependant removed", "dependants removed"];
  };
  const m = new Map<string, { n: number; forms: [string, string] }>();
  rows.forEach((r) => {
    const f = kind(r);
    const cur = m.get(f[0]) ?? { n: 0, forms: f };
    m.set(f[0], { ...cur, n: cur.n + 1 });
  });
  return [...m.values()]
    .sort((a, b) => b.n - a.n)
    .map(({ n, forms }) => `${n} ${n === 1 ? forms[0] : forms[1]}`)
    .join(", ");
}

function PeriodStatus({ p }: { p: Pick<Period, "applied" | "year"> }) {
  return p.applied ? (
    <StatusBadge tone="neutral">In effect</StatusBadge>
  ) : (
    <StatusBadge tone="info">{`Scheduled from 1 Jan ${p.year}`}</StatusBadge>
  );
}

function Page() {
  const session = useSession();
  const scope = useScope();
  const canEdit = session.role.key === "super-admin" || session.role.key === "hr-admin";
  const { data, loading } = useApi(listPtkpChanges, []);
  const [creating, setCreating] = useState(false);
  const [openYear, setOpenYear] = useState<number | null>(null);

  const periods = useMemo<Period[] | undefined>(() => {
    if (!data) return undefined;
    const rows = scope.byEmployee(data);
    const years = [...new Set(rows.map((r) => r.taxYear))].sort((a, b) => b - a);
    return years.map((year) => {
      const rs = rows
        .filter((r) => r.taxYear === year)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      return { year, rows: rs, applied: rs[0]!.applied, latest: rs[0]! };
    });
  }, [data, scope]);
  const open = periods?.find((p) => p.year === openYear) ?? null;

  const columns: Column<Period>[] = [
    {
      key: "period",
      header: "Period",
      cell: (p) => <span className="font-semibold">Tax year {p.year}</span>,
      sort: (p) => p.year,
      csv: (p) => p.year,
    },
    {
      key: "count",
      header: "Employees adjusted",
      cell: (p) => <span className="tabular">{num(p.rows.length)}</span>,
      sort: (p) => p.rows.length,
      csv: (p) => p.rows.length,
    },
    {
      key: "summary",
      header: "Changes",
      cell: (p) => (
        <span className="block max-w-[340px] truncate text-muted-foreground">
          {changeSummary(p.rows)}
        </span>
      ),
      csv: (p) => changeSummary(p.rows),
      hideOnMobile: true,
    },
    {
      key: "recorded",
      header: "Last recorded",
      cell: (p) => (
        <span className="whitespace-nowrap text-muted-foreground">
          {fmtDate(p.latest.createdAt)}, {employeeById(p.latest.createdById)?.firstName}
        </span>
      ),
      sort: (p) => p.latest.createdAt,
      csv: (p) => p.latest.createdAt.slice(0, 10),
      hideOnMobile: true,
    },
    {
      key: "status",
      header: "Status",
      cell: (p) => <PeriodStatus p={p} />,
      sort: (p) => (p.applied ? 1 : 0),
      csv: (p) => (p.applied ? "In effect" : "Scheduled"),
    },
    {
      key: "open",
      header: "",
      align: "right",
      cell: (p) => (
        <Button
          size="sm"
          variant="outline"
          className="h-8"
          onClick={(e) => {
            e.stopPropagation();
            setOpenYear(p.year);
          }}
        >
          Details
        </Button>
      ),
      className: "w-24",
    },
  ];

  return (
    <div>
      <DirectoryHeader
        actions={
          canEdit ? (
            <Button onClick={() => setCreating(true)}>
              <Plus /> Create adjustment
            </Button>
          ) : null
        }
      />

      <Panel flush>
        <DataTable
          rows={periods}
          loading={loading}
          columns={columns}
          rowKey={(p) => String(p.year)}
          onRowClick={(p) => setOpenYear(p.year)}
          exportName="ptkp-adjustments"
          initialSort={{ key: "period", dir: "desc" }}
          emptyTitle="Adjustment history"
          emptyDescription={
            <span className="flex flex-col items-center gap-4">
              Adjustments you create show up here, one row per tax year.
              {canEdit ? (
                <Button onClick={() => setCreating(true)}>
                  <Plus /> Create adjustment
                </Button>
              ) : null}
            </span>
          }
        />
      </Panel>

      <PeriodSheet period={open} canEdit={canEdit} onClose={() => setOpenYear(null)} />
      <CreateAdjustmentDialog open={creating} onOpenChange={setCreating} />
    </div>
  );
}

function PeriodSheet({
  period,
  canEdit,
  onClose,
}: {
  period: Period | null;
  canEdit: boolean;
  onClose: () => void;
}) {
  const remove = useMutation(removePtkpChange);
  const columns: Column<PtkpChangeRow>[] = [
    {
      key: "employee",
      header: "Employee",
      cell: (r) => (
        <EmployeeCell
          employeeId={r.employeeId}
          sub={`${employeeById(r.employeeId)?.employeeId}, ${positionName(employeeById(r.employeeId)?.positionId ?? "")}`}
        />
      ),
      sort: (r) => employeeById(r.employeeId)?.fullName,
      csv: (r) => employeeById(r.employeeId)?.fullName,
      className: "min-w-[230px]",
    },
    {
      key: "change",
      header: "PTKP status",
      icon: null,
      cell: (r) => <PtkpPair from={r.from} to={r.to} />,
      sort: (r) => r.to,
      csv: (r) => `${r.from} to ${r.to}`,
    },
    {
      key: "reason",
      header: "Change",
      cell: (r) => (
        <span className="whitespace-nowrap text-muted-foreground">
          {ptkpChangeLabel(r.from, r.to)}
        </span>
      ),
      sort: (r) => ptkpChangeLabel(r.from, r.to),
    },
    {
      key: "number",
      header: "Reference",
      cell: (r) => <span className="whitespace-nowrap">{r.number}</span>,
      sort: (r) => r.number,
      optional: "hidden",
    },
    {
      key: "recorded",
      header: "Recorded",
      cell: (r) => (
        <span className="whitespace-nowrap text-muted-foreground">
          {fmtDate(r.createdAt)}, {employeeById(r.createdById)?.firstName}
        </span>
      ),
      sort: (r) => r.createdAt,
      csv: (r) => r.createdAt.slice(0, 10),
    },
    {
      key: "actions",
      header: "",
      align: "right",
      cell: (r) =>
        canEdit && !r.applied ? (
          <Button
            size="sm"
            variant="ghost"
            className="h-8 text-muted-foreground hover:text-danger"
            disabled={remove.pending}
            aria-label={`Remove the change for ${employeeById(r.employeeId)?.fullName}`}
            onClick={async (e) => {
              e.stopPropagation();
              try {
                await remove.run(r.adjustmentId, r.employeeId);
                toast.success(
                  `Removed the ${r.taxYear} change for ${employeeById(r.employeeId)?.fullName}`,
                );
              } catch (err) {
                toast.error(errorMessage(err));
              }
            }}
          >
            <Trash2 />
          </Button>
        ) : null,
      className: "w-14",
    },
  ];

  return (
    <Sheet open={!!period} onOpenChange={(v) => !v && onClose()}>
      <SheetContent className="flex w-full flex-col gap-0 p-0 sm:max-w-[820px]">
        {period ? (
          <>
            <SheetHeader className="border-b px-6 py-5">
              <div className="flex flex-wrap items-center gap-3 pr-8">
                <SheetTitle>PTKP adjustment, tax year {period.year}</SheetTitle>
                <PeriodStatus p={period} />
              </div>
              <SheetDescription>
                {num(period.rows.length)} {period.rows.length === 1 ? "employee" : "employees"}.{" "}
                {period.applied
                  ? `In effect since 1 January ${period.year} and used for that year's PPh 21.`
                  : `Takes effect on 1 January ${period.year}. Until then payroll keeps using the current status.`}
              </SheetDescription>
            </SheetHeader>
            <div className="min-h-0 flex-1 overflow-y-auto">
              <DataTable
                rows={period.rows}
                columns={columns}
                rowKey={(r) => `${r.adjustmentId}-${r.employeeId}`}
                searchText={(r) =>
                  `${employeeById(r.employeeId)?.fullName} ${employeeById(r.employeeId)?.employeeId} ${r.number}`
                }
                searchPlaceholder="Search employees"
                filters={[
                  {
                    key: "to",
                    label: "New statuses",
                    options: PTKP_OPTIONS.map((p) => ({ value: p, label: p })),
                    match: (r, v) => r.to === v,
                  },
                ]}
                exportName={`ptkp-adjustment-${period.year}`}
                initialSort={{ key: "recorded", dir: "desc" }}
                emptyTitle="No changes left for this year"
              />
            </div>
          </>
        ) : null}
      </SheetContent>
    </Sheet>
  );
}

interface Draft {
  employeeId: string;
  to: Ptkp | "";
}

function CreateAdjustmentDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
}) {
  const session = useSession();
  const create = useMutation(createPtkpAdjustment);
  const years = adjustableTaxYears();
  const [taxYear, setTaxYear] = useState(years[0]);
  const [rows, setRows] = useState<Draft[]>([]);
  const [checked, setChecked] = useState<Set<string>>(new Set());
  const [bulkTo, setBulkTo] = useState<Ptkp | "">("");
  const [picking, setPicking] = useState(false);

  const reset = () => {
    setRows([]);
    setChecked(new Set());
    setBulkTo("");
  };
  const emp = (id: string) => employeeById(id) as Employee;
  const problem = (r: Draft) =>
    !r.to ? "Pick the new status" : r.to === emp(r.employeeId).ptkp ? "Same as now" : null;
  const ready = rows.length > 0 && rows.every((r) => !problem(r));
  const allChecked = rows.length > 0 && rows.every((r) => checked.has(r.employeeId));

  return (
    <>
      <Dialog
        open={open}
        onOpenChange={(v) => {
          if (!v) reset();
          onOpenChange(v);
        }}
      >
        <DialogContent className="max-w-3xl gap-0 p-0">
          <DialogHeader className="border-b px-6 py-5">
            <DialogTitle>Create PTKP adjustment</DialogTitle>
            <DialogDescription>
              The new status applies from 1 January of the tax year. Until then payroll keeps using
              the current one.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-5 px-6 py-5">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div className="space-y-1.5">
                <p className="text-sm font-medium">Tax year</p>
                <Select value={String(taxYear)} onValueChange={(v) => setTaxYear(Number(v))}>
                  <SelectTrigger className="h-9 w-32">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {years.map((y) => (
                      <SelectItem key={y} value={String(y)}>
                        {y}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <Button variant="outline" onClick={() => setPicking(true)}>
                <UserPlus /> {rows.length ? "Add or remove employees" : "Select employees"}
              </Button>
            </div>

            {rows.length ? (
              <div className="rounded-lg border">
                <div className="flex min-h-12 flex-wrap items-center gap-3 border-b bg-muted/45 px-4 py-2">
                  <Checkbox
                    aria-label="Select all"
                    checked={allChecked ? true : checked.size ? "indeterminate" : false}
                    onCheckedChange={(v) =>
                      setChecked(v ? new Set(rows.map((r) => r.employeeId)) : new Set())
                    }
                  />
                  {checked.size ? (
                    <>
                      <span className="text-sm font-medium text-primary">
                        {num(checked.size)} selected
                      </span>
                      <Select value={bulkTo} onValueChange={(v) => setBulkTo(v as Ptkp)}>
                        <SelectTrigger className="h-8 w-28 bg-card">
                          <SelectValue placeholder="Status" />
                        </SelectTrigger>
                        <SelectContent>
                          {PTKP_OPTIONS.map((p) => (
                            <SelectItem key={p} value={p}>
                              {p}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-8 bg-card"
                        disabled={!bulkTo}
                        onClick={() =>
                          setRows((rs) =>
                            rs.map((r) =>
                              checked.has(r.employeeId) ? { ...r, to: bulkTo as Ptkp } : r,
                            ),
                          )
                        }
                      >
                        Bulk update
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-8 text-danger hover:text-danger"
                        onClick={() => {
                          setRows((rs) => rs.filter((r) => !checked.has(r.employeeId)));
                          setChecked(new Set());
                        }}
                      >
                        Remove
                      </Button>
                    </>
                  ) : (
                    <span className="text-[13px] font-medium text-muted-foreground">
                      {num(rows.length)} {rows.length === 1 ? "employee" : "employees"}. Tick
                      several, then changing one ticked row changes them all.
                    </span>
                  )}
                </div>
                <ul className="max-h-[320px] divide-y overflow-y-auto">
                  {rows.map((r) => {
                    const e = emp(r.employeeId);
                    const p = problem(r);
                    return (
                      <li key={r.employeeId} className="flex items-center gap-3 px-4 py-2.5">
                        <Checkbox
                          aria-label={`Select ${e.fullName}`}
                          checked={checked.has(r.employeeId)}
                          onCheckedChange={(v) =>
                            setChecked((s) => {
                              const n = new Set(s);
                              if (v) n.add(r.employeeId);
                              else n.delete(r.employeeId);
                              return n;
                            })
                          }
                        />
                        <EmployeeCell
                          employee={e}
                          sub={e.employeeId}
                          link={false}
                          className="flex-1"
                        />
                        <span className="w-12 text-right text-sm text-muted-foreground tabular">
                          {e.ptkp}
                        </span>
                        <ArrowRight className="h-3.5 w-3.5 text-muted-foreground" />
                        <div className="w-28">
                          <Select
                            value={r.to}
                            onValueChange={(v) =>
                              setRows((rs) =>
                                rs.map((x) =>
                                  // A ticked row changes every ticked row.
                                  x.employeeId === r.employeeId ||
                                  (checked.has(r.employeeId) && checked.has(x.employeeId))
                                    ? { ...x, to: v as Ptkp }
                                    : x,
                                ),
                              )
                            }
                          >
                            <SelectTrigger
                              className={cn("h-8", p && r.to && "border-danger text-danger")}
                            >
                              <SelectValue placeholder="New" />
                            </SelectTrigger>
                            <SelectContent>
                              {PTKP_OPTIONS.map((o) => (
                                <SelectItem key={o} value={o} disabled={o === e.ptkp}>
                                  {o}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>
                        <span className="hidden w-36 truncate text-[13px] text-muted-foreground md:block">
                          {r.to && !p ? ptkpChangeLabel(e.ptkp, r.to) : (p ?? "")}
                        </span>
                        <button
                          type="button"
                          aria-label={`Remove ${e.fullName}`}
                          onClick={() =>
                            setRows((rs) => rs.filter((x) => x.employeeId !== r.employeeId))
                          }
                          className="rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
                        >
                          <Minus className="h-4 w-4" />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setPicking(true)}
                className="flex w-full flex-col items-center gap-1 rounded-lg border border-dashed px-4 py-10 text-center text-sm hover:border-primary/40 hover:bg-muted/40"
              >
                <UserPlus className="h-5 w-5 text-plum" />
                <span className="font-medium">Select the employees whose status changes</span>
                <span className="text-muted-foreground">
                  For example someone who married or had a child this year.
                </span>
              </button>
            )}
          </div>

          <DialogFooter className="border-t px-6 py-4 sm:items-center">
            {rows.length && !ready ? (
              <p className="mr-auto text-sm text-muted-foreground">
                {(() => {
                  const missing = rows.filter((r) => !r.to).length;
                  const same = rows.filter((r) => r.to && r.to === emp(r.employeeId).ptkp).length;
                  return [
                    missing ? `${missing} still need a new status` : null,
                    same ? `${same} already ${same === 1 ? "has" : "have"} that status` : null,
                  ]
                    .filter(Boolean)
                    .join(", ");
                })()}
              </p>
            ) : null}
            <Button variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button
              disabled={!ready || create.pending}
              onClick={async () => {
                try {
                  const a = await create.run({
                    taxYear,
                    changes: rows.map((r) => ({ employeeId: r.employeeId, to: r.to as Ptkp })),
                    byId: session.employee.id,
                  });
                  toast.success(
                    `${a.number} saved. ${num(a.changes.length)} ${a.changes.length === 1 ? "change applies" : "changes apply"} from 1 January ${taxYear}.`,
                  );
                  reset();
                  onOpenChange(false);
                } catch (e) {
                  toast.error(errorMessage(e));
                }
              }}
            >
              {rows.length ? `Submit ${num(rows.length)} changes` : "Submit"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <EmployeeMultiPicker
        open={picking}
        onOpenChange={setPicking}
        value={rows.map((r) => r.employeeId)}
        onChange={(ids) =>
          setRows((rs) =>
            ids.map((id) => rs.find((r) => r.employeeId === id) ?? { employeeId: id, to: "" }),
          )
        }
        title="Select employees"
        description="Pick everyone whose PTKP status changes in this tax year."
      />
    </>
  );
}

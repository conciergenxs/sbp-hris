import { SHOW_COST_CENTER, SHOW_SALARY_BAND } from "@/lib/features";
import { useMemo, useState, type ReactNode } from "react";
import {
  ChevronDown,
  ChevronRight,
  Loader2,
  MoreHorizontal,
  Pencil,
  Plus,
  Power,
  Trash2,
  X,
} from "lucide-react";
import { useApi, useMutation } from "@/lib/use-api";
import {
  deleteDepartment,
  deleteEmploymentStatus,
  deleteLevel,
  deletePosition,
  getOrganization,
  saveDepartment,
  saveEmploymentStatus,
  saveLevel,
  savePosition,
  setDepartmentActive,
  type DepartmentInput,
  type DepartmentRow,
  type LevelRow,
  type PositionRow,
  type StatusInput,
  type StatusRow,
} from "@/lib/api/settings";
import { idr, idrShort, num } from "@/lib/format";
import { useSession } from "@/lib/session";
import { entities } from "@/mocks/data/company";
import { employeeById } from "@/mocks/data/employees";
import { LoadingBlock, Segmented } from "@/components/app/page";
import { RowActions } from "@/components/employees/ui";
import { DataTable, type Column } from "@/components/app/data-table";
import { StatusBadge } from "@/components/app/status-badge";
import { PersonAvatar } from "@/components/app/person";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Checkbox } from "@/components/ui/checkbox";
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
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { SettingsHeader } from "@/components/settings/nav";
import { ConfirmDialog, EmployeePicker, Field, attempt } from "@/components/settings/shared";
import { cn } from "@/lib/utils";

type View = "departments" | "levels" | "positions" | "statuses";

export function OrganizationPage() {
  const { data, loading } = useApi(getOrganization, []);
  const session = useSession();
  const [view, setView] = useState<View>("departments");
  const [dialog, setDialog] = useState<{ kind: View; row?: unknown; parentId?: string } | null>(
    null,
  );

  const inView = (ids: string[]) => ids.some((id) => session.entityIdsInView.includes(id));
  const deps = useMemo(
    () => (data?.departments ?? []).filter((d) => inView(d.entityIds)),
    [data, session.entityIdsInView],
  );
  const depIds = new Set(deps.map((d) => d.id));
  const positions = (data?.positions ?? []).filter((p) => depIds.has(p.departmentId));

  const addLabel = {
    departments: "Add department",
    levels: "Add job level",
    positions: "Add position",
    statuses: "Add employment status",
  }[view];

  return (
    <div>
      <SettingsHeader
        title="Organization"
        description="Departments, job levels, positions and employment statuses. Changes apply everywhere."
        actions={
          <Button onClick={() => setDialog({ kind: view })}>
            <Plus /> {addLabel}
          </Button>
        }
      />
      <Segmented
        className="mb-6"
        value={view}
        onChange={setView}
        options={[
          { value: "departments", label: "Departments" },
          { value: "levels", label: "Job levels" },
          { value: "positions", label: "Positions" },
          { value: "statuses", label: "Employment statuses" },
        ]}
      />
      {!data ? (
        loading ? (
          <LoadingBlock />
        ) : null
      ) : view === "departments" ? (
        <DepartmentTree
          rows={deps}
          onEdit={(row) => setDialog({ kind: "departments", row })}
          onAddChild={(parentId) => setDialog({ kind: "departments", parentId })}
        />
      ) : view === "levels" ? (
        <Levels rows={data.levels} onEdit={(row) => setDialog({ kind: "levels", row })} />
      ) : view === "positions" ? (
        <Positions
          rows={positions}
          deps={data.departments}
          levels={data.levels}
          onEdit={(row) => setDialog({ kind: "positions", row })}
        />
      ) : (
        <Statuses rows={data.statuses} onEdit={(row) => setDialog({ kind: "statuses", row })} />
      )}
      {data ? (
        <>
          <DepartmentDialog
            open={dialog?.kind === "departments"}
            row={dialog?.row as DepartmentRow | undefined}
            parentId={dialog?.parentId}
            deps={data.departments}
            onClose={() => setDialog(null)}
          />
          <LevelDialog
            open={dialog?.kind === "levels"}
            row={dialog?.row as LevelRow | undefined}
            onClose={() => setDialog(null)}
          />
          <PositionDialog
            open={dialog?.kind === "positions"}
            row={dialog?.row as PositionRow | undefined}
            deps={data.departments}
            levels={data.levels}
            onClose={() => setDialog(null)}
          />
          <StatusDialog
            open={dialog?.kind === "statuses"}
            row={dialog?.row as StatusRow | undefined}
            onClose={() => setDialog(null)}
          />
        </>
      ) : null}
    </div>
  );
}

/** Resets local form state whenever the dialog opens for a different row. */
/** Department list columns; cost centre and cost type only when shown. */
const DEPT_COLS = SHOW_COST_CENTER
  ? "md:grid-cols-[minmax(0,1.6fr)_5.5rem_5rem_minmax(0,1.2fr)_8rem_5rem_2.5rem]"
  : "md:grid-cols-[minmax(0,1.6fr)_minmax(0,1.2fr)_8rem_5rem_2.5rem]";

function useFormReset<T>(
  open: boolean,
  key: string,
  init: () => T,
): [T, (f: T | ((p: T) => T)) => void] {
  const [form, setForm] = useState<T>(init);
  const [seen, setSeen] = useState<string | null>(null);
  const k = open ? key : null;
  if (k !== seen) {
    setSeen(k);
    if (open) setForm(init());
  }
  return [form, setForm];
}

// ── Departments ────────────────────────────────────────────────────────────

function DepartmentTree({
  rows,
  onEdit,
  onAddChild,
}: {
  rows: DepartmentRow[];
  onEdit: (r: DepartmentRow) => void;
  onAddChild: (id: string) => void;
}) {
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const [confirm, setConfirm] = useState<{
    kind: "deactivate" | "delete";
    row: DepartmentRow;
  } | null>(null);
  const active = useMutation(setDepartmentActive);
  const del = useMutation(deleteDepartment);
  const ids = new Set(rows.map((r) => r.id));
  const roots = rows.filter((r) => !r.parentId || !ids.has(r.parentId));
  const children = (id: string) =>
    rows.filter((r) => r.parentId === id).sort((a, b) => a.costCenter.localeCompare(b.costCenter));

  const render = (r: DepartmentRow, depth: number): ReactNode[] => {
    const kids = children(r.id);
    const open = !collapsed.has(r.id);
    const head = employeeById(r.headId);
    const row = (
      <div
        key={r.id}
        role="button"
        tabIndex={0}
        onClick={() => onEdit(r)}
        onKeyDown={(e) => (e.key === "Enter" ? onEdit(r) : undefined)}
        className={cn(
          "grid h-14 cursor-pointer grid-cols-[minmax(0,1fr)_auto] items-center gap-4 border-b px-6 last:border-b-0 hover:bg-muted/30 focus-visible:bg-muted/30 focus-visible:outline-none",
          DEPT_COLS,
          !r.active && "opacity-60",
        )}
      >
        <div className="flex min-w-0 items-center gap-1.5" style={{ paddingLeft: depth * 22 }}>
          {kids.length ? (
            <button
              type="button"
              aria-label={open ? "Collapse" : "Expand"}
              className="flex h-6 w-6 cursor-pointer items-center justify-center rounded hover:bg-muted"
              onClick={(e) => {
                e.stopPropagation();
                setCollapsed((s) => {
                  const n = new Set(s);
                  if (n.has(r.id)) n.delete(r.id);
                  else n.add(r.id);
                  return n;
                });
              }}
            >
              {open ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
            </button>
          ) : (
            <span className="w-6" />
          )}
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="truncate text-sm font-medium">{r.name}</span>
              {!r.active ? (
                <StatusBadge tone="neutral" dot={false}>
                  Inactive
                </StatusBadge>
              ) : null}
            </div>
          </div>
        </div>
        {SHOW_COST_CENTER ? (
          <>
            <div className="hidden font-mono text-[14px] md:block">{r.costCenter}</div>
            <div className="hidden text-sm text-muted-foreground md:block">{r.costType}</div>
          </>
        ) : null}
        <div className="hidden min-w-0 items-center gap-2 md:flex">
          {head ? (
            <>
              <PersonAvatar id={head.id} name={head.fullName} hue={head.avatarHue} size={24} />
              <span className="truncate text-sm">{head.fullName}</span>
            </>
          ) : (
            <span className="text-sm text-muted-foreground">No head assigned</span>
          )}
        </div>
        <div className="hidden truncate text-sm text-muted-foreground md:block">
          {r.entityIds.length === entities.length
            ? "All companies"
            : r.entityIds.map((id) => entities.find((e) => e.id === id)?.code).join(", ")}
        </div>
        <div
          className="hidden text-sm tabular md:block"
          title={kids.length ? `${num(r.headcount)} directly in ${r.name}` : undefined}
        >
          {num(r.totalHeadcount)}
        </div>
        <RowActions>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8"
                aria-label={`Actions for ${r.name}`}
              >
                <MoreHorizontal />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onSelect={() => onEdit(r)}>
                <Pencil /> Edit
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => onAddChild(r.id)}>
                <Plus /> Add sub-department
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              {r.active ? (
                <DropdownMenuItem onSelect={() => setConfirm({ kind: "deactivate", row: r })}>
                  <Power /> Deactivate
                </DropdownMenuItem>
              ) : (
                <DropdownMenuItem
                  onSelect={() => void attempt(() => active.run(r.id, true), `${r.name} activated`)}
                >
                  <Power /> Activate
                </DropdownMenuItem>
              )}
              <DropdownMenuItem
                className="text-danger focus:text-danger"
                onSelect={() => setConfirm({ kind: "delete", row: r })}
              >
                <Trash2 /> Delete
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </RowActions>
      </div>
    );
    return [row, ...(open ? kids.flatMap((k) => render(k, depth + 1)) : [])];
  };

  return (
    <div className="overflow-hidden rounded-xl border bg-card shadow-[0_1px_3px_rgba(58,18,54,0.05)]">
      <div
        className={cn(
          "hidden h-11 items-center gap-4 border-b bg-muted/45 px-6 text-[13px] font-medium text-muted-foreground md:grid",
          DEPT_COLS,
        )}
      >
        <span className="pl-7">Department</span>
        {SHOW_COST_CENTER ? (
          <>
            <span>Cost Center</span>
            <span>Type</span>
          </>
        ) : null}
        <span>Head</span>
        <span>Companies</span>
        <span>Headcount</span>
        <span />
      </div>
      {roots.flatMap((r) => render(r, 0))}
      <ConfirmDialog
        open={!!confirm}
        onOpenChange={(o) => !o && setConfirm(null)}
        title={
          confirm?.kind === "delete"
            ? `Delete ${confirm.row.name}?`
            : `Deactivate ${confirm?.row.name}?`
        }
        description={
          confirm?.kind === "delete"
            ? "Only departments with no employees, positions or sub-departments can be deleted."
            : "It can no longer be chosen for new employees or transfers. Departments with active employees can't be deactivated."
        }
        confirmLabel={confirm?.kind === "delete" ? "Delete department" : "Deactivate"}
        onConfirm={() =>
          confirm!.kind === "delete"
            ? attempt(() => del.run(confirm!.row.id), "Department deleted")
            : attempt(() => active.run(confirm!.row.id, false), "Department deactivated")
        }
      />
    </div>
  );
}

function DepartmentDialog({
  open,
  row,
  parentId,
  deps,
  onClose,
}: {
  open: boolean;
  row?: DepartmentRow;
  parentId?: string;
  deps: DepartmentRow[];
  onClose: () => void;
}) {
  const [form, setForm] = useFormReset<DepartmentInput>(
    open,
    row?.id ?? `new-${parentId ?? ""}`,
    () =>
      row
        ? {
            id: row.id,
            name: row.name,
            parentId: row.parentId,
            entityIds: row.entityIds,
            costCenter: row.costCenter,
            headId: row.headId,
            costType: row.costType,
          }
        : {
            name: "",
            parentId: parentId ?? "dep-bod",
            entityIds: parentId
              ? (deps.find((d) => d.id === parentId)?.entityIds ?? [])
              : ["ent-sbp"],
            costCenter:
              `CC-${Math.max(...deps.map((d) => Number(d.costCenter.slice(3)) || 0)) + 10}`.slice(
                0,
                6,
              ),
            headId: null,
            costType: "Indirect",
          },
  );
  const [touched, setTouched] = useState(false);
  const save = useMutation(saveDepartment);
  const set = <K extends keyof DepartmentInput>(k: K, v: DepartmentInput[K]) =>
    setForm((f) => ({ ...f, [k]: v }));
  const errs = {
    name: form.name.trim().length < 2 ? "Enter the department name." : null,
    cc:
      SHOW_COST_CENTER && !/^CC-\d{3}$/.test(form.costCenter.trim())
        ? "Use a code like CC-410."
        : null,
    ent: !form.entityIds.length ? "Choose at least one company." : null,
  };
  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (!o) {
          onClose();
          setTouched(false);
        }
      }}
    >
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{row ? `Edit ${row.name}` : "Add department"}</DialogTitle>
          <DialogDescription>
            {SHOW_COST_CENTER
              ? "Departments group positions and carry the cost center used in payroll journals."
              : "Departments group positions and people."}
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-5">
          <Field label="Department name" htmlFor="dep-name" error={touched ? errs.name : null}>
            <Input
              id="dep-name"
              value={form.name}
              onChange={(e) => set("name", e.target.value)}
              placeholder="Research and Development"
            />
          </Field>
          <div className="grid gap-5 sm:grid-cols-2">
            <Field label="Parent department">
              <Select
                value={form.parentId ?? "__root"}
                onValueChange={(v) => set("parentId", v === "__root" ? null : v)}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="max-h-72">
                  <SelectItem value="__root">None (top level)</SelectItem>
                  {deps
                    .filter((d) => d.id !== row?.id)
                    .map((d) => (
                      <SelectItem key={d.id} value={d.id}>
                        {d.name}
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
            </Field>
            <Field label="Head of department" optional>
              <EmployeePicker
                value={form.headId}
                onChange={(id) => set("headId", id)}
                placeholder="Choose a person"
              />
            </Field>
            {SHOW_COST_CENTER ? (
              <>
                <Field label="Cost center" htmlFor="dep-cc" error={touched ? errs.cc : null}>
                  <Input
                    id="dep-cc"
                    className="font-mono"
                    value={form.costCenter}
                    onChange={(e) => set("costCenter", e.target.value.toUpperCase())}
                  />
                </Field>
                <Field label="Cost type" hint="Direct costs go to cost of goods sold">
                  <Select
                    value={form.costType}
                    onValueChange={(v) => set("costType", v as "Direct" | "Indirect")}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="Direct">Direct</SelectItem>
                      <SelectItem value="Indirect">Indirect</SelectItem>
                    </SelectContent>
                  </Select>
                </Field>
              </>
            ) : null}
          </div>
          <Field label="Used by" error={touched ? errs.ent : null}>
            <div className="grid gap-1.5 rounded-lg border p-3 sm:grid-cols-2">
              {entities.map((e) => (
                <label key={e.id} className="flex cursor-pointer items-center gap-2 text-sm">
                  <Checkbox
                    checked={form.entityIds.includes(e.id)}
                    onCheckedChange={(v) =>
                      set(
                        "entityIds",
                        v ? [...form.entityIds, e.id] : form.entityIds.filter((x) => x !== e.id),
                      )
                    }
                  />
                  {e.legalName}
                </label>
              ))}
            </div>
          </Field>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            disabled={save.pending}
            onClick={async () => {
              setTouched(true);
              if (errs.name || errs.cc || errs.ent) return;
              if (
                await attempt(() => save.run(form), row ? "Department saved" : "Department added")
              ) {
                setTouched(false);
                onClose();
              }
            }}
          >
            {save.pending ? <Loader2 className="animate-spin" /> : null}{" "}
            {row ? "Save changes" : "Add department"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ── Job levels ─────────────────────────────────────────────────────────────

function Levels({ rows, onEdit }: { rows: LevelRow[]; onEdit: (r: LevelRow) => void }) {
  const [deleting, setDeleting] = useState<LevelRow | null>(null);
  const del = useMutation(deleteLevel);
  const max = Math.max(...rows.map((r) => Math.max(r.salaryMax, r.actualMax ?? 0)));
  // Square-root scale keeps operator bands readable next to director bands.
  const x = (v: number) => `${(Math.sqrt(v) / Math.sqrt(max)) * 100}%`;
  return (
    <div>
      {SHOW_SALARY_BAND ? (
        <p className="mb-4 text-sm text-muted-foreground">
          Salary bands per level guide offers and increments.
        </p>
      ) : null}
      <div className="overflow-hidden rounded-xl border bg-card shadow-[0_1px_3px_rgba(58,18,54,0.05)]">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-sm">
            <thead>
              <tr className="h-11 border-b bg-muted/45 text-[13px] text-muted-foreground">
                <th className="px-6 text-left font-medium">Level</th>
                <th className="px-3 text-left font-medium">Grade</th>
                {SHOW_SALARY_BAND ? (
                  <>
                    <th className="px-3 text-left font-medium">Salary Band</th>
                    <th className="w-[26%] px-3 text-left font-medium">
                      <span className="sr-only">Band chart</span>
                    </th>
                  </>
                ) : null}
                <th className="px-3 text-left font-medium">Positions</th>
                <th className="px-3 text-left font-medium">Employees</th>
                {SHOW_SALARY_BAND ? (
                  <th className="px-3 text-left font-medium">Outside Band</th>
                ) : null}
                <th className="w-14 pr-6" />
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr
                  key={r.id}
                  onClick={() => onEdit(r)}
                  className="h-14 cursor-pointer border-b last:border-b-0 hover:bg-muted/30"
                >
                  <td className="whitespace-nowrap px-6 font-medium">{r.name}</td>
                  <td className="px-3 text-muted-foreground">{r.grade}</td>
                  {SHOW_SALARY_BAND ? (
                    <>
                      <td className="whitespace-nowrap px-3 tabular">
                        {idrShort(r.salaryMin)} to {idrShort(r.salaryMax)}
                      </td>
                      <td className="px-3">
                        <div className="relative h-2 rounded-full bg-muted">
                          <div
                            className="absolute inset-y-0 rounded-full bg-plum/25"
                            style={{
                              left: x(r.salaryMin),
                              width: `calc(${x(r.salaryMax)} - ${x(r.salaryMin)})`,
                            }}
                          />
                          {r.actualMin !== null && r.actualMax !== null ? (
                            <div
                              className="absolute top-1/2 h-1 -translate-y-1/2 rounded-full bg-primary"
                              style={{
                                left: x(r.actualMin),
                                width: `max(4px, calc(${x(r.actualMax)} - ${x(r.actualMin)}))`,
                              }}
                              title={`Actual ${idr(r.actualMin)} to ${idr(r.actualMax)}`}
                            />
                          ) : null}
                        </div>
                      </td>
                    </>
                  ) : null}
                  <td className="px-3 tabular">{num(r.positions)}</td>
                  <td className="px-3 tabular">{num(r.headcount)}</td>
                  {SHOW_SALARY_BAND ? (
                    <td className="whitespace-nowrap px-3">
                      {r.belowBand + r.aboveBand ? (
                        <StatusBadge
                          tone="warning"
                          dot={false}
                        >{`${r.belowBand} below, ${r.aboveBand} above`}</StatusBadge>
                      ) : (
                        <span className="text-muted-foreground">None</span>
                      )}
                    </td>
                  ) : null}
                  <td className="pr-6 pl-2">
                    <RowActions>
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8"
                            aria-label={`Actions for ${r.name}`}
                          >
                            <MoreHorizontal />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem onSelect={() => onEdit(r)}>
                            <Pencil /> {SHOW_SALARY_BAND ? "Edit band" : "Edit"}
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            className="text-danger focus:text-danger"
                            onSelect={() => setDeleting(r)}
                          >
                            <Trash2 /> Delete
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </RowActions>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      {SHOW_SALARY_BAND ? (
        <div className="flex flex-wrap gap-4 px-1 pt-3 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-4 rounded-full bg-plum/25" /> Salary band
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-1 w-4 rounded-full bg-primary" /> Actual range of employees
          </span>
        </div>
      ) : null}
      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(null)}
        title={`Delete ${deleting?.name}?`}
        description="Levels that have employees or positions can't be deleted."
        confirmLabel="Delete level"
        onConfirm={() => attempt(() => del.run(deleting!.id), "Job level deleted")}
      />
    </div>
  );
}

function MoneyInput({
  id,
  value,
  onChange,
}: {
  id?: string;
  value: number;
  onChange: (n: number) => void;
}) {
  return (
    <div className="relative">
      <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">
        Rp
      </span>
      <Input
        id={id}
        inputMode="numeric"
        className="pl-9 tabular"
        value={value ? num(value) : ""}
        onChange={(e) => onChange(Number(e.target.value.replace(/\D/g, "")) || 0)}
      />
    </div>
  );
}

function LevelDialog({
  open,
  row,
  onClose,
}: {
  open: boolean;
  row?: LevelRow;
  onClose: () => void;
}) {
  const [form, setForm] = useFormReset(open, row?.id ?? "new", () => ({
    name: row?.name ?? "",
    grade: row?.grade ?? "G10",
    salaryMin: row?.salaryMin ?? 0,
    salaryMax: row?.salaryMax ?? 0,
  }));
  const [touched, setTouched] = useState(false);
  const save = useMutation(saveLevel);
  const errs = {
    name: !form.name.trim() ? "Enter the level name." : null,
    grade: !/^G\d{1,2}$/.test(form.grade) ? "Use a grade like G5." : null,
    band: !SHOW_SALARY_BAND
      ? null
      : !form.salaryMin
        ? "Enter the minimum."
        : form.salaryMax <= form.salaryMin
          ? "The maximum must be higher than the minimum."
          : null,
  };
  const spread = form.salaryMin
    ? Math.round(((form.salaryMax - form.salaryMin) / form.salaryMin) * 100)
    : 0;
  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (!o) {
          onClose();
          setTouched(false);
        }
      }}
    >
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{row ? `Edit ${row.name}` : "Add job level"}</DialogTitle>
          {SHOW_SALARY_BAND ? (
            <DialogDescription>
              The minimum can't be below the lowest UMK of SBP's sites.
            </DialogDescription>
          ) : null}
        </DialogHeader>
        <div className="grid gap-5">
          <div className="grid grid-cols-[1fr_7rem] gap-3">
            <Field label="Level name" htmlFor="lv-name" error={touched ? errs.name : null}>
              <Input
                id="lv-name"
                value={form.name}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              />
            </Field>
            <Field label="Grade" htmlFor="lv-grade" error={touched ? errs.grade : null}>
              <Input
                id="lv-grade"
                value={form.grade}
                onChange={(e) => setForm((f) => ({ ...f, grade: e.target.value.toUpperCase() }))}
              />
            </Field>
          </div>
          {SHOW_SALARY_BAND ? (
            <>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Band minimum" htmlFor="lv-min">
                  <MoneyInput
                    id="lv-min"
                    value={form.salaryMin}
                    onChange={(n) => setForm((f) => ({ ...f, salaryMin: n }))}
                  />
                </Field>
                <Field label="Band maximum" htmlFor="lv-max">
                  <MoneyInput
                    id="lv-max"
                    value={form.salaryMax}
                    onChange={(n) => setForm((f) => ({ ...f, salaryMax: n }))}
                  />
                </Field>
              </div>
              {touched && errs.band ? (
                <p className="-mt-2 text-xs text-danger">{errs.band}</p>
              ) : form.salaryMin && form.salaryMax > form.salaryMin ? (
                <p className="-mt-2 text-xs text-muted-foreground">Band spread {spread}%</p>
              ) : null}
              {row && (row.belowBand || row.aboveBand) ? (
                <p className="rounded-lg bg-warning-soft p-3 text-xs text-warning">
                  {row.belowBand} employees are below and {row.aboveBand} above the current band.
                </p>
              ) : null}
            </>
          ) : null}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            disabled={save.pending}
            onClick={async () => {
              setTouched(true);
              if (errs.name || errs.grade || errs.band) return;
              if (
                await attempt(
                  () => save.run({ id: row?.id, ...form }),
                  row
                    ? SHOW_SALARY_BAND
                      ? "Salary band saved"
                      : "Job level saved"
                    : "Job level added",
                )
              ) {
                setTouched(false);
                onClose();
              }
            }}
          >
            {save.pending ? <Loader2 className="animate-spin" /> : null}{" "}
            {row ? (SHOW_SALARY_BAND ? "Save band" : "Save") : "Add level"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ── Positions ──────────────────────────────────────────────────────────────

function Positions({
  rows,
  deps,
  levels,
  onEdit,
}: {
  rows: PositionRow[];
  deps: DepartmentRow[];
  levels: LevelRow[];
  onEdit: (r: PositionRow) => void;
}) {
  const [deleting, setDeleting] = useState<PositionRow | null>(null);
  const del = useMutation(deletePosition);
  const dep = (id: string) => deps.find((d) => d.id === id);
  const lv = (id: string) => levels.find((l) => l.id === id);
  const columns: Column<PositionRow>[] = [
    {
      key: "name",
      header: "Position",
      cell: (p) => <span className="font-medium">{p.name}</span>,
      sort: (p) => p.name,
    },
    {
      key: "dep",
      header: "Department",
      cell: (p) => dep(p.departmentId)?.name ?? "-",
      sort: (p) => dep(p.departmentId)?.name ?? "",
    },
    ...(SHOW_COST_CENTER
      ? [
          {
            key: "cc",
            header: "Cost center",
            cell: (p: PositionRow) => (
              <span className="font-mono text-[14px]">{dep(p.departmentId)?.costCenter}</span>
            ),
            csv: (p: PositionRow) => dep(p.departmentId)?.costCenter,
            // Follows the department; one click away in Columns.
            optional: "hidden" as const,
          },
        ]
      : []),
    {
      key: "level",
      header: "Job level",
      cell: (p) => (
        <span>
          {lv(p.levelId)?.name}{" "}
          <span className="text-muted-foreground">{lv(p.levelId)?.grade}</span>
        </span>
      ),
      sort: (p) => lv(p.levelId)?.rank ?? 99,
      csv: (p) => lv(p.levelId)?.name,
    },
    {
      key: "count",
      header: "Employees",
      cell: (p) => <span className="tabular">{num(p.headcount)}</span>,
      sort: (p) => p.headcount,
    },
    {
      key: "actions",
      header: "",
      align: "right",
      cell: (p) => (
        <RowActions>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8"
                aria-label={`Actions for ${p.name}`}
              >
                <MoreHorizontal />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onSelect={() => onEdit(p)}>
                <Pencil /> Edit
              </DropdownMenuItem>
              <DropdownMenuItem
                className="text-danger focus:text-danger"
                onSelect={() => setDeleting(p)}
              >
                <Trash2 /> Delete
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </RowActions>
      ),
    },
  ];
  return (
    <>
      <DataTable
        layout="detached"
        onRowClick={onEdit}
        rows={rows}
        columns={columns}
        rowKey={(p) => p.id}
        searchText={(p) => `${p.name} ${dep(p.departmentId)?.name}`}
        searchPlaceholder="Search positions"
        filters={[
          {
            key: "dep",
            label: "Departments",
            options: deps.map((d) => ({ value: d.id, label: d.name })),
            match: (p, v) => p.departmentId === v,
          },
          {
            key: "lv",
            label: "Levels",
            options: levels.map((l) => ({ value: l.id, label: `${l.name} (${l.grade})` })),
            match: (p, v) => p.levelId === v,
          },
        ]}
        initialSort={{ key: "level", dir: "asc" }}
      />
      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(null)}
        title={`Delete ${deleting?.name}?`}
        description="Positions held by employees can't be deleted."
        confirmLabel="Delete position"
        onConfirm={() => attempt(() => del.run(deleting!.id), "Position deleted")}
      />
    </>
  );
}

function PositionDialog({
  open,
  row,
  deps,
  levels,
  onClose,
}: {
  open: boolean;
  row?: PositionRow;
  deps: DepartmentRow[];
  levels: LevelRow[];
  onClose: () => void;
}) {
  const [form, setForm] = useFormReset(open, row?.id ?? "new", () => ({
    name: row?.name ?? "",
    departmentId: row?.departmentId ?? "dep-prod",
    levelId: row?.levelId ?? "lv-7",
  }));
  const [touched, setTouched] = useState(false);
  const save = useMutation(savePosition);
  const err = form.name.trim().length < 2 ? "Enter the position name." : null;
  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (!o) {
          onClose();
          setTouched(false);
        }
      }}
    >
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{row ? `Edit ${row.name}` : "Add job position"}</DialogTitle>
          <DialogDescription>
            Positions appear in the employee form, org chart and manpower planning.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-5">
          <Field label="Position name" htmlFor="pos-name" error={touched ? err : null}>
            <Input
              id="pos-name"
              value={form.name}
              onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              placeholder="Laser Engraving Operator"
            />
          </Field>
          <Field label="Department">
            <Select
              value={form.departmentId}
              onValueChange={(v) => setForm((f) => ({ ...f, departmentId: v }))}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="max-h-72">
                {deps.map((d) => (
                  <SelectItem key={d.id} value={d.id}>
                    {d.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field label="Job level">
            <Select
              value={form.levelId}
              onValueChange={(v) => setForm((f) => ({ ...f, levelId: v }))}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="max-h-72">
                {levels.map((l) => (
                  <SelectItem key={l.id} value={l.id}>
                    {l.name} ({l.grade})
                    {SHOW_SALARY_BAND
                      ? `, ${idrShort(l.salaryMin)} to ${idrShort(l.salaryMax)}`
                      : ""}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            disabled={save.pending}
            onClick={async () => {
              setTouched(true);
              if (err) return;
              if (
                await attempt(
                  () => save.run({ id: row?.id, ...form }),
                  row ? "Position saved" : "Position added",
                )
              ) {
                setTouched(false);
                onClose();
              }
            }}
          >
            {save.pending ? <Loader2 className="animate-spin" /> : null}{" "}
            {row ? "Save changes" : "Add position"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ── Employment statuses ────────────────────────────────────────────────────

function Statuses({ rows, onEdit }: { rows: StatusRow[]; onEdit: (r: StatusRow) => void }) {
  const [deleting, setDeleting] = useState<StatusRow | null>(null);
  const del = useMutation(deleteEmploymentStatus);
  return (
    <>
      <div className="overflow-hidden rounded-xl border bg-card shadow-[0_1px_3px_rgba(58,18,54,0.05)]">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-sm">
            <thead>
              <tr className="h-11 border-b bg-muted/45 text-[13px] text-muted-foreground">
                <th className="px-6 text-left font-medium">Status</th>
                <th className="px-3 text-left font-medium">Agreement</th>
                <th className="px-3 text-left font-medium">Term</th>
                <th className="px-3 text-left font-medium">Reminders Before End</th>
                <th className="px-3 text-left font-medium">Employees</th>
                <th className="w-12 pr-4" />
              </tr>
            </thead>
            <tbody>
              {rows.map((s) => (
                <tr
                  key={s.id}
                  onClick={() => onEdit(s)}
                  className="h-14 cursor-pointer border-b last:border-b-0 hover:bg-muted/30"
                >
                  <td className="whitespace-nowrap px-6">
                    <span className="font-medium">{s.name}</span>
                    {s.system ? <span className="ml-2 text-muted-foreground">Default</span> : null}
                  </td>
                  <td className="px-3 text-muted-foreground">{s.agreement}</td>
                  <td className="whitespace-nowrap px-3">
                    {s.hasEndDate ? `${s.defaultMonths} months` : "No end date"}
                    {s.probationMonths ? (
                      <span className="text-muted-foreground">
                        , {s.probationMonths} mo probation
                      </span>
                    ) : null}
                  </td>
                  <td className="whitespace-nowrap px-3 tabular">
                    {s.reminderDays.length ? (
                      `${s.reminderDays.join(", ")} days`
                    ) : (
                      <span className="text-muted-foreground">None</span>
                    )}
                  </td>
                  <td className="px-3 tabular">{num(s.headcount)}</td>
                  <td className="pr-4 pl-0">
                    <RowActions>
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8"
                            aria-label={`Actions for ${s.name}`}
                          >
                            <MoreHorizontal />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem onSelect={() => onEdit(s)}>
                            <Pencil /> Edit
                          </DropdownMenuItem>
                          {!s.system ? (
                            <DropdownMenuItem
                              className="text-danger focus:text-danger"
                              onSelect={() => setDeleting(s)}
                            >
                              <Trash2 /> Delete
                            </DropdownMenuItem>
                          ) : null}
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </RowActions>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(null)}
        title={`Delete ${deleting?.name}?`}
        description="It can no longer be chosen for new employees. Existing records keep their status."
        confirmLabel="Delete status"
        onConfirm={() => attempt(() => del.run(deleting!.id), "Employment status deleted")}
      />
    </>
  );
}

function StatusDialog({
  open,
  row,
  onClose,
}: {
  open: boolean;
  row?: StatusRow;
  onClose: () => void;
}) {
  const [form, setForm] = useFormReset<StatusInput>(open, row?.id ?? "new", () =>
    row
      ? {
          id: row.id,
          name: row.name,
          base: row.base,
          agreement: row.agreement,
          hasEndDate: row.hasEndDate,
          defaultMonths: row.defaultMonths,
          probationMonths: row.probationMonths,
          reminderDays: row.reminderDays,
        }
      : {
          name: "",
          base: "Contract",
          agreement: "PKWT",
          hasEndDate: true,
          defaultMonths: 12,
          probationMonths: null,
          reminderDays: [30, 14],
        },
  );
  const [day, setDay] = useState("");
  const [touched, setTouched] = useState(false);
  const save = useMutation(saveEmploymentStatus);
  const err = !form.name.trim()
    ? "Enter the status name."
    : form.hasEndDate && !form.defaultMonths
      ? "Enter the default length."
      : null;
  const addDay = () => {
    const n = Number(day);
    if (n > 0 && n <= 180 && !form.reminderDays.includes(n))
      setForm((f) => ({ ...f, reminderDays: [...f.reminderDays, n].sort((a, b) => b - a) }));
    setDay("");
  };
  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (!o) {
          onClose();
          setTouched(false);
        }
      }}
    >
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{row ? `Edit ${row.name}` : "Add employment status"}</DialogTitle>
          <DialogDescription>
            Defaults pre-fill contract and probation end dates; reminders go to the manager and HR.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-5">
          <Field
            label="Status name"
            htmlFor="es-name"
            error={touched && !form.name.trim() ? "Enter the status name." : null}
          >
            <Input
              id="es-name"
              value={form.name}
              onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              placeholder="Contract 3 months"
            />
          </Field>
          <Field
            label="Agreement type"
            hint={row?.system ? "Default statuses keep their agreement type." : undefined}
          >
            <Select
              value={form.agreement}
              disabled={row?.system}
              onValueChange={(v) =>
                setForm((f) => ({
                  ...f,
                  agreement: v as StatusInput["agreement"],
                  base:
                    v === "PKWTT"
                      ? "Permanent"
                      : v === "PKWT"
                        ? "Contract"
                        : v === "Probation"
                          ? "Probation"
                          : "Internship",
                  hasEndDate: v !== "PKWTT",
                }))
              }
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="PKWTT">PKWTT, permanent</SelectItem>
                <SelectItem value="PKWT">PKWT, fixed-term contract</SelectItem>
                <SelectItem value="Probation">Probation</SelectItem>
                <SelectItem value="Internship">Internship (magang)</SelectItem>
              </SelectContent>
            </Select>
          </Field>
          <div className="flex items-center justify-between rounded-lg border p-3">
            <div>
              <div className="text-sm font-medium">Has an end date</div>
              <div className="text-xs text-muted-foreground">
                Contract and probation end dates trigger reminders
              </div>
            </div>
            <Switch
              checked={form.hasEndDate}
              disabled={form.agreement === "PKWTT"}
              onCheckedChange={(v) => setForm((f) => ({ ...f, hasEndDate: v }))}
              aria-label="Has an end date"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            {form.hasEndDate ? (
              <Field
                label="Default length"
                htmlFor="es-months"
                error={touched && form.hasEndDate && !form.defaultMonths ? "Required" : null}
              >
                <div className="relative">
                  <Input
                    id="es-months"
                    type="number"
                    min={1}
                    max={60}
                    value={form.defaultMonths ?? ""}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, defaultMonths: Number(e.target.value) || null }))
                    }
                    className="pr-16"
                  />
                  <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">
                    months
                  </span>
                </div>
              </Field>
            ) : null}
            {form.agreement === "PKWTT" ? (
              <Field label="Probation before" htmlFor="es-prob">
                <Select
                  value={String(form.probationMonths ?? 0)}
                  onValueChange={(v) =>
                    setForm((f) => ({ ...f, probationMonths: Number(v) || null }))
                  }
                >
                  <SelectTrigger id="es-prob">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="0">No probation</SelectItem>
                    <SelectItem value="1">1 month</SelectItem>
                    <SelectItem value="2">2 months</SelectItem>
                    <SelectItem value="3">3 months</SelectItem>
                  </SelectContent>
                </Select>
              </Field>
            ) : null}
          </div>
          {form.hasEndDate ? (
            <Field label="Reminders before the end date" hint="Up to 180 days">
              <div className="flex flex-wrap items-center gap-1.5">
                {form.reminderDays.map((d) => (
                  <span
                    key={d}
                    className="inline-flex items-center gap-1 rounded-full bg-amber-soft py-0.5 pl-2 pr-1 text-xs font-medium text-warning"
                  >
                    {d} days
                    <button
                      type="button"
                      aria-label={`Remove ${d} days`}
                      className="cursor-pointer rounded-full p-0.5 hover:bg-warning/10"
                      onClick={() =>
                        setForm((f) => ({
                          ...f,
                          reminderDays: f.reminderDays.filter((x) => x !== d),
                        }))
                      }
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ))}
                <form
                  className="flex items-center gap-1"
                  onSubmit={(e) => {
                    e.preventDefault();
                    addDay();
                  }}
                >
                  <Input
                    type="number"
                    min={1}
                    max={180}
                    value={day}
                    onChange={(e) => setDay(e.target.value)}
                    placeholder="Days"
                    className="h-7 w-20 text-xs"
                    aria-label="Reminder days"
                  />
                  <Button type="submit" variant="outline" size="sm" className="h-7" disabled={!day}>
                    Add
                  </Button>
                </form>
              </div>
            </Field>
          ) : null}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            disabled={save.pending}
            onClick={async () => {
              setTouched(true);
              if (err) return;
              if (
                await attempt(
                  () => save.run(form),
                  row ? "Employment status saved" : "Employment status added",
                )
              ) {
                setTouched(false);
                onClose();
              }
            }}
          >
            {save.pending ? <Loader2 className="animate-spin" /> : null}{" "}
            {row ? "Save changes" : "Add status"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

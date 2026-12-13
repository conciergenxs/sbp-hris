/**
 * Employee directory › Mass resignation (Talenta). Resigns several people in
 * one go, typically when a PKWT batch ends or a line closes. People come into
 * one list either by picking them or by importing a spreadsheet; the list is
 * then adjusted per row or with Batch fill, and submitted together.
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import {
  CalendarClock,
  CircleAlert,
  CircleCheck,
  Info,
  ListChecks,
  Loader2,
  Minus,
  Search,
  Upload,
  UserPlus,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { Panel } from "@/components/app/page";
import { DirectoryHeader } from "@/components/employees/directory-nav";
import { PersonAvatar } from "@/components/app/person";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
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
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { DateField } from "@/components/time/shared";
import { Field, SelectField, errorMessage } from "@/components/employees/fields";
import { EmployeeMultiPicker } from "@/components/employees/employee-multi-picker";
import { ImportFlow, type ImportColumn } from "@/components/employees/import-flow";
import { TERMINATION_REASONS } from "@/lib/api/employees-severance";
import {
  estimatedLeaveBalance,
  listResignations,
  previewSeverance,
  submitResignation,
} from "@/lib/api/employees";
import { useApi, useMutation } from "@/lib/use-api";
import { useScope, useSession } from "@/lib/session";
import { employeeById, employees, type Employee } from "@/mocks/data/employees";
import { positionName } from "@/mocks/employees/labels";
import { day } from "@/mocks/dates";
import { fmtDate, idr, num } from "@/lib/format";
import { cn } from "@/lib/utils";
import { titleNode } from "@/lib/title-case";

export const Route = createFileRoute("/_app/employees/mass-resign")({
  // `ids`: employees selected on the employee list (comma separated), loaded into the batch.
  validateSearch: (s: Record<string, unknown>): { ids?: string } => ({
    ids: typeof s.ids === "string" && s.ids ? s.ids : undefined,
  }),
  component: Page,
});

type PayPeriod = "This period" | "Next period";

interface Draft {
  employeeId: string;
  lastDay: string;
  reasonKey: string;
  leave: number;
  payPeriod: PayPeriod;
  offboard: boolean;
  note: string;
}

interface Outcome {
  done: { employeeId: string; lastDay: string }[];
  failed: { employeeId: string; message: string }[];
}

const REASON_OPTIONS = TERMINATION_REASONS.map((r) => ({ value: r.key, label: r.label }));
const PERIOD_OPTIONS = [
  { value: "This period", label: "This period" },
  { value: "Next period", label: "Next period" },
];

/** A sensible starting point: contract staff leave on their contract end date. */
function draftFor(e: Employee): Draft {
  const pkwt = e.status === "Contract" && !!e.contractEnd && e.contractEnd >= day(0);
  return {
    employeeId: e.id,
    lastDay: pkwt ? e.contractEnd! : day(30),
    reasonKey: pkwt ? "pkwt-end" : "voluntary",
    leave: estimatedLeaveBalance(e.id),
    payPeriod: "This period",
    offboard: true,
    note: "",
  };
}

/** Reasons that only fit one employment status. */
function reasonMismatch(e: Employee, reasonKey: string): string | null {
  if (reasonKey === "pkwt-end" && e.status !== "Contract")
    return `End of PKWT only applies to contract staff. ${e.fullName.split(" ")[0]} is ${e.status.toLowerCase()}.`;
  if (reasonKey === "probation-fail" && e.status !== "Probation")
    return `${e.fullName.split(" ")[0]} isn't on probation.`;
  return null;
}

const severanceOf = (d: Draft) =>
  d.lastDay ? previewSeverance(d.employeeId, d.reasonKey, d.lastDay, d.leave) : null;

function Page() {
  const session = useSession();
  const scope = useScope();
  const { data: resignations } = useApi(listResignations, []);
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [q, setQ] = useState("");
  const [picking, setPicking] = useState(false);
  const [importing, setImporting] = useState(false);
  const [batch, setBatch] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [showErrors, setShowErrors] = useState(false);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const resign = useMutation(submitResignation);

  const inProcess = useMemo(
    () =>
      new Set(
        (resignations ?? [])
          .filter((r) => r.status === "pending" || r.status === "approved")
          .map((r) => r.employeeId),
      ),
    [resignations],
  );
  const eligible = useCallback(
    (e: Employee) => e.active && !e.resignDate && !inProcess.has(e.id),
    [inProcess],
  );
  const endingContracts = useMemo(
    () =>
      employees.filter(
        (e) =>
          eligible(e) &&
          scope.visibleEmployee(e) &&
          e.status === "Contract" &&
          !!e.contractEnd &&
          e.contractEnd >= day(0) &&
          e.contractEnd <= day(30),
      ),
    [eligible, scope],
  );

  // People picked on the employee list arrive in the URL once; load them, then clear it.
  const search = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  useEffect(() => {
    if (!search.ids) return;
    const ids = search.ids.split(",").filter((id) => {
      const e = employeeById(id);
      return !!e && eligible(e);
    });
    setDrafts((cur) => [
      ...cur.filter((d) => !ids.includes(d.employeeId)),
      ...ids.map((id) => draftFor(employeeById(id)!)),
    ]);
    navigate({ search: {}, replace: true });
  }, [search.ids, eligible, navigate]);

  const setPicked = (ids: string[]) => {
    setDrafts((cur) =>
      ids.map((id) => cur.find((d) => d.employeeId === id) ?? draftFor(employeeById(id)!)),
    );
    setSelected((s) => new Set([...s].filter((id) => ids.includes(id))));
  };
  const addDrafts = (items: Draft[]) =>
    setDrafts((cur) => [
      ...cur.filter((d) => !items.some((x) => x.employeeId === d.employeeId)),
      ...items,
    ]);
  // Editing a ticked row edits every ticked row, like a spreadsheet selection.
  const patch = (id: string, p: Partial<Draft>) =>
    setDrafts((cur) =>
      cur.map((d) =>
        d.employeeId === id || (selected.has(id) && selected.has(d.employeeId))
          ? { ...d, ...p }
          : d,
      ),
    );
  /** For per-person values (leave balance) that never spread to other rows. */
  const patchOne = (id: string, p: Partial<Draft>) =>
    setDrafts((cur) => cur.map((d) => (d.employeeId === id ? { ...d, ...p } : d)));

  const problems = (d: Draft) => {
    const e = employeeById(d.employeeId)!;
    if (!d.lastDay) return "Choose the resign date.";
    if (d.lastDay < e.joinDate) return `Can't be before the join date, ${fmtDate(e.joinDate)}.`;
    return reasonMismatch(e, d.reasonKey);
  };
  const invalid = drafts.filter((d) => problems(d));
  const totals = useMemo(() => {
    let net = 0;
    for (const d of drafts) net += severanceOf(d)?.net ?? 0;
    return { net };
  }, [drafts]);
  const needle = q.trim().toLowerCase();
  const shown = needle
    ? drafts.filter((d) => {
        const e = employeeById(d.employeeId)!;
        return `${e.fullName} ${e.employeeId}`.toLowerCase().includes(needle);
      })
    : drafts;

  const submit = async () => {
    setBusy(true);
    const out: Outcome = { done: [], failed: [] };
    for (const d of drafts) {
      try {
        await resign.run({
          employeeId: d.employeeId,
          lastDay: d.lastDay,
          reasonKey: d.reasonKey,
          note: d.note,
          leaveBalance: d.leave,
          payPeriod: d.payPeriod,
          setOffboarding: d.offboard,
          byId: session.employee.id,
        });
        out.done.push({ employeeId: d.employeeId, lastDay: d.lastDay });
      } catch (e) {
        out.failed.push({ employeeId: d.employeeId, message: errorMessage(e) });
      }
    }
    setBusy(false);
    setConfirm(false);
    setOutcome(out);
    if (out.done.length) toast.success(`${num(out.done.length)} employees resigned`);
    if (out.failed.length) toast.error(`${num(out.failed.length)} could not be resigned`);
  };

  const restart = () => {
    setOutcome(null);
    setDrafts([]);
    setSelected(new Set());
    setShowErrors(false);
    setQ("");
  };

  const allSelected = shown.length > 0 && shown.every((d) => selected.has(d.employeeId));
  const th = "whitespace-nowrap px-3 py-3 font-medium";

  return (
    <div>
      <DirectoryHeader />

      {outcome ? (
        <Done outcome={outcome} onRestart={restart} />
      ) : (
        <Panel bodyClassName="p-0">
          <div className="space-y-5 px-6 pt-6">
            <div className="flex items-start gap-3 rounded-xl border border-plum/15 bg-plum/[0.04] px-5 py-3.5 text-sm">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-plum" />
              <p>
                Final pay goes into the payroll period of each person&apos;s resign date. If that
                period is already closed, choose Next period for them.
              </p>
            </div>

            <div className="flex items-center gap-2">
              <h2 className="text-[1.0625rem] font-semibold">Resigned Employees</h2>
              <span className="rounded-full bg-magenta-soft px-2 py-0.5 text-[12px] font-semibold text-primary tabular">
                {num(drafts.length)}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button variant="outline" onClick={() => setPicking(true)}>
                <UserPlus /> Select employee
              </Button>
              <Button variant="outline" onClick={() => setImporting(true)}>
                <Upload /> Import
              </Button>
              <div className="ml-auto flex flex-wrap items-center gap-2">
                <Button variant="outline" disabled={!drafts.length} onClick={() => setBatch(true)}>
                  <ListChecks /> Batch fill
                </Button>
                <div className="relative w-full sm:w-60">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    value={q}
                    onChange={(e) => setQ(e.target.value)}
                    placeholder="Search"
                    className="h-9 pl-8"
                    disabled={!drafts.length}
                  />
                </div>
              </div>
            </div>
          </div>

          {selected.size > 1 ? (
            <div className="mx-6 mt-4 flex flex-wrap items-center gap-2 rounded-lg bg-magenta-soft/60 px-4 py-2.5 text-sm">
              <ListChecks className="h-4 w-4 text-primary" />
              <span>
                <span className="font-medium">{num(selected.size)} rows ticked.</span> Edit one and
                the change goes to all {num(selected.size)}, except leave balance.
              </span>
              <button
                type="button"
                onClick={() => setSelected(new Set())}
                className="ml-auto text-[13px] font-medium text-primary hover:underline"
              >
                Untick All
              </button>
            </div>
          ) : null}

          <div className="mt-4 overflow-x-auto border-y">
            <table className="w-full min-w-[2080px] text-sm">
              <thead className="bg-muted/45 text-left text-[13px] text-muted-foreground">
                <tr>
                  <th className="sticky left-0 z-[2] w-[300px] bg-[#f8f5f8] shadow-[inset_-1px_0_0_hsl(var(--border))] py-3 pl-6 pr-3 font-medium">
                    <span className="flex items-center gap-3">
                      <Checkbox
                        aria-label="Select all"
                        disabled={!shown.length}
                        checked={allSelected ? true : selected.size ? "indeterminate" : false}
                        onCheckedChange={(v) =>
                          setSelected(v ? new Set(shown.map((d) => d.employeeId)) : new Set())
                        }
                      />
                      Employee name
                    </span>
                  </th>
                  <th className={th}>Join Date</th>
                  <th className={th}>Resign Date</th>
                  <th className={th}>Resign Reason</th>
                  <th className={cn(th, "text-right")}>Merit Pay</th>
                  <th className={cn(th, "text-right")}>Severance</th>
                  <th className={cn(th, "text-right")}>Compensation Pay</th>
                  <th className={th}>Time Off Balance</th>
                  <th className={cn(th, "text-right")}>Amount per Day</th>
                  <th className={cn(th, "text-right")}>Time Off Compensation</th>
                  <th className={th}>Pay Period</th>
                  <th className={th}>Offboarding</th>
                  <th className={th}>Notes</th>
                  <th className="w-14 py-3 pr-6" />
                </tr>
              </thead>
              <tbody className="divide-y">
                {shown.map((d) => {
                  const e = employeeById(d.employeeId)!;
                  const sev = severanceOf(d);
                  const line = (k: string) =>
                    sev?.lines
                      .filter((l) => k.split(",").includes(l.key))
                      .reduce((s, l) => s + l.amount, 0) ?? 0;
                  const uph = line("uph");
                  const perDay = uph && d.leave ? Math.round(uph / d.leave) : 0;
                  const problem = showErrors ? problems(d) : null;
                  const money = (n: number) =>
                    n ? idr(n) : <span className="text-muted-foreground">-</span>;
                  const on = selected.has(d.employeeId);
                  return (
                    <tr key={d.employeeId} className={cn("align-top", on && "bg-magenta-soft/30")}>
                      <td
                        className={cn(
                          "sticky left-0 z-[1] w-[300px] py-4 pl-6 pr-3 shadow-[inset_-1px_0_0_hsl(var(--border))]",
                          on ? "bg-[#fcf3f8]" : "bg-card",
                        )}
                      >
                        <div className="flex items-start gap-3">
                          <Checkbox
                            className="mt-2"
                            aria-label={`Select ${e.fullName}`}
                            checked={on}
                            onCheckedChange={(v) =>
                              setSelected((s) => {
                                const n = new Set(s);
                                if (v) n.add(d.employeeId);
                                else n.delete(d.employeeId);
                                return n;
                              })
                            }
                          />
                          <PersonAvatar id={e.id} name={e.fullName} hue={e.avatarHue} size={32} />
                          <div className="min-w-0">
                            <p className="truncate font-medium">{e.fullName}</p>
                            <p className="truncate text-[13px] text-muted-foreground">
                              {e.employeeId}, {positionName(e.positionId)}
                            </p>
                            <p className="text-[13px] text-muted-foreground">
                              {e.status}
                              {e.contractEnd && e.status === "Contract"
                                ? `, ends ${fmtDate(e.contractEnd)}`
                                : ""}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-3 py-4 pt-6 tabular">
                        {fmtDate(e.joinDate)}
                      </td>
                      <td className="w-[200px] px-3 py-4">
                        <div
                          className={cn(
                            problem &&
                              !reasonMismatch(e, d.reasonKey) &&
                              "[&_button]:border-danger",
                          )}
                        >
                          <DateField
                            value={d.lastDay}
                            min={e.joinDate}
                            onChange={(v) => patch(d.employeeId, { lastDay: v })}
                          />
                        </div>
                        {problem && !reasonMismatch(e, d.reasonKey) ? (
                          <p className="mt-1 text-[12px] text-danger">{problem}</p>
                        ) : null}
                      </td>
                      <td className="w-[260px] px-3 py-4">
                        <SelectField
                          value={d.reasonKey}
                          onChange={(v) => patch(d.employeeId, { reasonKey: v })}
                          options={REASON_OPTIONS}
                          invalid={showErrors && !!reasonMismatch(e, d.reasonKey)}
                        />
                        {showErrors && reasonMismatch(e, d.reasonKey) ? (
                          <p className="mt-1 max-w-[240px] text-[12px] text-danger">
                            {reasonMismatch(e, d.reasonKey)}
                          </p>
                        ) : null}
                      </td>
                      <td className="whitespace-nowrap px-3 py-4 pt-6 text-right tabular">
                        {money(line("upmk"))}
                      </td>
                      <td className="whitespace-nowrap px-3 py-4 pt-6 text-right tabular">
                        {money(line("up,separation"))}
                      </td>
                      <td className="whitespace-nowrap px-3 py-4 pt-6 text-right tabular">
                        {money(line("pkwt"))}
                      </td>
                      <td className="w-[128px] px-3 py-4">
                        <div className="relative">
                          <Input
                            type="number"
                            min={0}
                            max={24}
                            value={d.leave}
                            aria-label={`Time off balance for ${e.fullName}`}
                            onChange={(ev) =>
                              patchOne(d.employeeId, {
                                leave: Math.max(0, Number(ev.target.value) || 0),
                              })
                            }
                            className="h-9 w-[104px] pr-11 tabular"
                          />
                          <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[13px] text-muted-foreground">
                            days
                          </span>
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-3 py-4 pt-6 text-right tabular">
                        {money(perDay)}
                      </td>
                      <td className="whitespace-nowrap px-3 py-4 pt-6 text-right tabular">
                        {money(uph)}
                      </td>
                      <td className="w-[150px] px-3 py-4">
                        <SelectField
                          value={d.payPeriod}
                          onChange={(v) => patch(d.employeeId, { payPeriod: v as PayPeriod })}
                          options={PERIOD_OPTIONS}
                        />
                      </td>
                      <td className="px-3 py-4">
                        <div className="flex h-9 items-center">
                          <Switch
                            aria-label="Set offboarding"
                            checked={d.offboard}
                            onCheckedChange={(v) => patch(d.employeeId, { offboard: v })}
                          />
                        </div>
                      </td>
                      <td className="w-[220px] px-3 py-4">
                        <Input
                          value={d.note}
                          placeholder="Optional"
                          onChange={(ev) => patch(d.employeeId, { note: ev.target.value })}
                          className="h-9"
                        />
                      </td>
                      <td className="py-4 pr-6">
                        <button
                          type="button"
                          aria-label={`Remove ${e.fullName}`}
                          onClick={() =>
                            setPicked(
                              drafts.map((x) => x.employeeId).filter((x) => x !== d.employeeId),
                            )
                          }
                          className="mt-1.5 flex h-7 w-7 items-center justify-center rounded-full border text-muted-foreground transition-colors hover:border-danger/40 hover:text-danger"
                        >
                          <Minus className="h-4 w-4" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {!drafts.length ? (
            <div className="flex flex-col items-center px-6 py-14 text-center">
              <span className="flex h-12 w-12 items-center justify-center rounded-full bg-magenta-soft text-primary">
                <Users className="h-6 w-6" />
              </span>
              <p className="mt-4 font-semibold">No Employee Selected</p>
              <p className="mt-1 max-w-md text-sm text-muted-foreground">
                People you pick to resign show up here. Set their resign date and reason per row, or
                use Batch fill for everyone at once.
              </p>
              {endingContracts.length ? (
                <button
                  type="button"
                  onClick={() => setPicked(endingContracts.map((e) => e.id))}
                  className="mt-4 inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline"
                >
                  <CalendarClock className="h-4 w-4" /> Add the {num(endingContracts.length)}{" "}
                  contracts ending in the next 30 days
                </button>
              ) : null}
            </div>
          ) : !shown.length ? (
            <p className="px-6 py-10 text-center text-sm text-muted-foreground">
              Nobody in the list matches &ldquo;{q}&rdquo;.
            </p>
          ) : null}

          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 px-6 py-4">
            {drafts.length ? (
              <p className="text-sm">
                <span className="font-semibold">{num(drafts.length)}</span>{" "}
                {drafts.length === 1 ? "employee" : "employees"}, estimated pay-out after tax{" "}
                <span className="font-semibold tabular">{idr(totals.net)}</span>
              </p>
            ) : null}
            {showErrors && invalid.length ? (
              <p className="inline-flex items-center gap-1.5 text-sm text-danger">
                <CircleAlert className="h-4 w-4" /> Fix {num(invalid.length)}{" "}
                {invalid.length === 1 ? "row" : "rows"} first
              </p>
            ) : null}
            <div className="ml-auto flex gap-2">
              <Button variant="ghost" asChild>
                <Link to="/employees">Cancel</Link>
              </Button>
              <Button
                disabled={!drafts.length}
                onClick={() => {
                  setShowErrors(true);
                  if (!invalid.length) setConfirm(true);
                }}
              >
                Submit
              </Button>
            </div>
          </div>
        </Panel>
      )}

      <EmployeeMultiPicker
        open={picking}
        onOpenChange={setPicking}
        value={drafts.map((d) => d.employeeId)}
        onChange={setPicked}
        eligible={eligible}
        title="Select employees to resign"
        description="People who already have a resignation in process aren't listed."
      />

      <Sheet open={importing} onOpenChange={setImporting}>
        <SheetContent className="w-full overflow-y-auto bg-canvas sm:max-w-[880px]">
          <SheetHeader className="mb-5">
            <SheetTitle>Import employees to resign</SheetTitle>
            <SheetDescription>
              Rows that pass the check are added to the list on the page, where you can still change
              them before submitting.
            </SheetDescription>
          </SheetHeader>
          <ImportMethod
            eligible={eligible}
            taken={new Set(drafts.map((d) => d.employeeId))}
            onAdd={(items) => {
              addDrafts(items);
              setImporting(false);
            }}
          />
        </SheetContent>
      </Sheet>

      <BatchFill
        open={batch}
        onOpenChange={setBatch}
        selectedCount={selected.size}
        onApply={(p, scope) => {
          setDrafts((cur) =>
            cur.map((d) => (scope === "all" || selected.has(d.employeeId) ? { ...d, ...p } : d)),
          );
          toast.success(
            scope === "all"
              ? `Applied to all ${num(drafts.length)} employees`
              : `Applied to ${num(selected.size)} selected`,
          );
        }}
      />

      <AlertDialog open={confirm} onOpenChange={(v) => !busy && setConfirm(v)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Resign {num(drafts.length)} employees?</AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="space-y-3">
                <p>
                  Their resignations are recorded as approved. Final pay, with an estimated pay-out
                  of {idr(totals.net)}, goes into the payroll period you chose for each person.
                </p>
                <p>
                  Approval lines that point to these people need a new approver. Pending transfers
                  for them are cancelled.
                </p>
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              disabled={busy}
              onClick={(e) => {
                e.preventDefault();
                void submit();
              }}
            >
              {busy ? <Loader2 className="animate-spin" /> : null}
              Proceed
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function BatchFill({
  open,
  onOpenChange,
  selectedCount,
  onApply,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  selectedCount: number;
  onApply: (p: Partial<Draft>, scope: "selected" | "all") => void;
}) {
  const [lastDay, setLastDay] = useState("");
  const [reasonKey, setReasonKey] = useState("");
  const [payPeriod, setPayPeriod] = useState("");
  const [offboard, setOffboard] = useState<"" | "yes" | "no">("");
  const [note, setNote] = useState("");

  const values = (): Partial<Draft> => {
    const p: Partial<Draft> = {};
    if (lastDay) p.lastDay = lastDay;
    if (reasonKey) p.reasonKey = reasonKey;
    if (payPeriod) p.payPeriod = payPeriod as PayPeriod;
    if (offboard) p.offboard = offboard === "yes";
    if (note.trim()) p.note = note.trim();
    return p;
  };
  const empty = Object.keys(values()).length === 0;
  const apply = (scope: "selected" | "all") => {
    onApply(values(), scope);
    onOpenChange(false);
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        if (v) {
          setLastDay("");
          setReasonKey("");
          setPayPeriod("");
          setOffboard("");
          setNote("");
        }
        onOpenChange(v);
      }}
    >
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Batch fill</DialogTitle>
          <DialogDescription>
            Fill only what should be the same for everyone. Empty fields keep each row as it is.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Last working day">
            <DateField value={lastDay} onChange={setLastDay} />
          </Field>
          <Field label="Pay period">
            <SelectField
              value={payPeriod}
              onChange={setPayPeriod}
              options={PERIOD_OPTIONS}
              placeholder="Keep as is"
            />
          </Field>
          <Field label="Resign reason" className="sm:col-span-2">
            <SelectField
              value={reasonKey}
              onChange={setReasonKey}
              options={REASON_OPTIONS}
              placeholder="Keep as is"
            />
          </Field>
          <Field label="Set offboarding" className="sm:col-span-2">
            <SelectField
              value={offboard}
              onChange={(v) => setOffboard(v as "yes" | "no")}
              options={[
                { value: "yes", label: "Yes, create an offboarding checklist" },
                { value: "no", label: "No offboarding" },
              ]}
              placeholder="Keep as is"
            />
          </Field>
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="batch-note">Notes</Label>
            <Textarea
              id="batch-note"
              rows={2}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="For example: End of PKWT batch, Plating line 2"
            />
          </div>
        </div>
        <DialogFooter className="gap-2 sm:gap-2">
          <Button
            variant="outline"
            disabled={empty || !selectedCount}
            onClick={() => apply("selected")}
          >
            Apply to selected{selectedCount ? ` (${num(selectedCount)})` : ""}
          </Button>
          <Button disabled={empty} onClick={() => apply("all")}>
            Apply to all
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

const IMPORT_COLUMNS: ImportColumn[] = [
  { key: "id", label: "Employee ID", required: true },
  { key: "lastDay", label: "Last working day", required: true, hint: "YYYY-MM-DD" },
  { key: "reason", label: "Resign reason", required: true, hint: "a reason from the list" },
  { key: "leave", label: "Leave balance", hint: "days, blank to use the system balance" },
  { key: "period", label: "Pay period", hint: "This period or Next period" },
  { key: "offboard", label: "Set offboarding", hint: "Yes or No" },
  { key: "note", label: "Notes" },
];

function ImportMethod({
  eligible,
  taken,
  onAdd,
}: {
  eligible: (e: Employee) => boolean;
  /** Already in the list on the page. */
  taken: Set<string>;
  onAdd: (items: Draft[]) => void;
}) {
  const scope = useScope();
  const sample = useMemo(() => {
    const ending = employees
      .filter(
        (e) =>
          eligible(e) &&
          scope.visibleEmployee(e) &&
          e.status === "Contract" &&
          !!e.contractEnd &&
          e.contractEnd >= day(0),
      )
      .sort((a, b) => a.contractEnd!.localeCompare(b.contractEnd!))
      .slice(0, 4);
    const rows = ending.map((e) => [
      e.employeeId,
      e.contractEnd!,
      "End of fixed-term contract (PKWT)",
      "",
      "This period",
      "Yes",
      "End of PKWT batch",
    ]);
    if (rows[2])
      rows[2] = [rows[2][0]!, rows[2][1]!, "Contract ended", "", "This period", "Yes", ""];
    const idPrefix = ending[0]?.employeeId.split("-")[0] ?? "SBP";
    rows.push([`${idPrefix}-9921`, day(20), "Voluntary resignation", "3", "Next period", "No", ""]);
    return rows;
  }, [eligible, scope]);

  return (
    <ImportFlow<Draft>
      templateName="mass-resign-template"
      columns={IMPORT_COLUMNS}
      sampleRows={sample}
      templateNote={
        <details className="mt-3 text-sm">
          <summary className="cursor-pointer font-medium text-primary">
            Valid resign reasons ({TERMINATION_REASONS.length})
          </summary>
          <ul className="mt-2 grid gap-x-6 gap-y-1 text-muted-foreground sm:grid-cols-2">
            {TERMINATION_REASONS.map((r) => (
              <li key={r.key}>{titleNode(r.label)}</li>
            ))}
          </ul>
        </details>
      }
      noun={["employee", "employees"]}
      successMessage={(n) => `${n} ${n === 1 ? "employee" : "employees"} added to the list`}
      previewColumns={[
        { key: "id", label: "Employee ID" },
        { key: "lastDay", label: "Last working day" },
        { key: "reason", label: "Resign reason" },
        { key: "period", label: "Pay period" },
        { key: "offboard", label: "Offboarding" },
      ]}
      check={(v, all) => {
        const errors: string[] = [];
        const e = employees.find((x) => x.employeeId === v.id);
        if (!v.id) errors.push("Employee ID is empty.");
        else if (!e || !scope.visibleEmployee(e)) errors.push("No employee has this ID.");
        else if (!e.active) errors.push(`${e.fullName} has already left.`);
        else if (!eligible(e)) errors.push(`${e.fullName} already has a resignation in process.`);
        else if (taken.has(e.id)) errors.push(`${e.fullName} is already in the list.`);
        if (v.id && all.filter((x) => x.id === v.id).length > 1)
          errors.push("This employee is in the file more than once.");
        if (!/^\d{4}-\d{2}-\d{2}$/.test(v.lastDay) || Number.isNaN(Date.parse(v.lastDay)))
          errors.push("Last working day must be a date like 2027-01-31.");
        else if (e && v.lastDay < e.joinDate)
          errors.push(`Last working day is before the join date, ${fmtDate(e.joinDate)}.`);
        const reason = TERMINATION_REASONS.find(
          (r) =>
            r.label.toLowerCase() === v.reason.toLowerCase() || r.key === v.reason.toLowerCase(),
        );
        if (!v.reason) errors.push("Resign reason is empty.");
        else if (!reason) errors.push(`"${v.reason}" isn't a resign reason from the list.`);
        else if (e && reasonMismatch(e, reason.key)) errors.push(reasonMismatch(e, reason.key)!);
        if (v.period && !/^(this|next) period$/i.test(v.period))
          errors.push("Pay period must be This period or Next period.");
        if (v.offboard && !/^(yes|no)$/i.test(v.offboard))
          errors.push("Set offboarding must be Yes or No.");
        if (v.leave && !(Number(v.leave) >= 0)) errors.push("Leave balance must be a number.");
        return {
          errors,
          parsed:
            e && reason
              ? {
                  employeeId: e.id,
                  lastDay: v.lastDay,
                  reasonKey: reason.key,
                  leave: v.leave ? Number(v.leave) : estimatedLeaveBalance(e.id),
                  payPeriod: /^next/i.test(v.period) ? "Next period" : "This period",
                  offboard: !/^no$/i.test(v.offboard),
                  note: v.note,
                }
              : undefined,
        };
      }}
      submitLabel={(n) => `Add ${num(n)} to the list`}
      onSubmit={async (items) => {
        onAdd(items);
        return items.length;
      }}
      renderDone={() => null}
    />
  );
}

function Done({ outcome, onRestart }: { outcome: Outcome; onRestart: () => void }) {
  return (
    <Panel>
      <div className="flex flex-col items-center pt-4 text-center">
        <span className="flex h-12 w-12 items-center justify-center rounded-full bg-success/10 text-success">
          <CircleCheck className="h-6 w-6" />
        </span>
        <p className="mt-4 text-lg font-semibold">
          {num(outcome.done.length)} {outcome.done.length === 1 ? "employee" : "employees"} resigned
        </p>
        <p className="mt-1 max-w-md text-sm text-muted-foreground">
          They show as leaving in the employee list until their last day. Offboarding checklists are
          ready to start.
        </p>
      </div>
      <div className="mx-auto mt-6 max-w-xl divide-y rounded-lg border">
        {outcome.done.map((d) => {
          const e = employeeById(d.employeeId)!;
          return (
            <div key={d.employeeId} className="flex items-center gap-3 px-4 py-2.5">
              <PersonAvatar id={e.id} name={e.fullName} hue={e.avatarHue} size={28} />
              <span className="min-w-0 flex-1 truncate text-sm font-medium">{e.fullName}</span>
              <span className="text-[13px] text-muted-foreground">
                Last day {fmtDate(d.lastDay)}
              </span>
            </div>
          );
        })}
        {outcome.failed.map((f) => {
          const e = employeeById(f.employeeId);
          return (
            <div key={f.employeeId} className="flex items-start gap-3 bg-danger/[0.04] px-4 py-2.5">
              <CircleAlert className="mt-0.5 h-4 w-4 shrink-0 text-danger" />
              <span className="min-w-0 flex-1 text-sm">
                <span className="font-medium">{e?.fullName}</span>
                <span className="block text-[13px] text-danger">{f.message}</span>
              </span>
            </div>
          );
        })}
      </div>
      <div className="mt-6 flex flex-wrap justify-center gap-2 pb-2">
        <Button variant="outline" onClick={onRestart}>
          Resign more
        </Button>
        <Button variant="outline" asChild>
          <Link to="/employees">Back to employee list</Link>
        </Button>
        <Button asChild>
          <Link to="/employees/offboarding">Open offboarding</Link>
        </Button>
      </div>
    </Panel>
  );
}

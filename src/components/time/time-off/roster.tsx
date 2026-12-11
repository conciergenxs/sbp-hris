/**
 * Roster leave: the employees on the roster policy, how many days each has
 * worked since the last conversion, and Convert balance for the ticked rows.
 * A second view lists past conversions.
 */
import { employeeCompanyFilter } from "@/components/app/company";
import { useMemo, useState } from "react";
import { MoreHorizontal, Repeat, UserMinus } from "lucide-react";
import { toast } from "sonner";
import { Metric, Panel, Segmented } from "@/components/app/page";
import { DataTable, type Column } from "@/components/app/data-table";
import { EmployeeCell } from "@/components/app/person";
import { EmployeeMultiPicker } from "@/components/employees/employee-multi-picker";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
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
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { fmtDate, num } from "@/lib/format";
import { useApi, useMutation } from "@/lib/use-api";
import { useScope, useSession } from "@/lib/session";
import {
  addRosterEmployees,
  convertRosterBalance,
  listRosterConversions,
  listRosterLeave,
  removeRosterEmployee,
  rosterPolicy,
  type RosterConversion,
  type RosterRow,
} from "@/lib/api/time-roster";
import { departments } from "@/mocks/data/company";
import { employeeById } from "@/mocks/data/employees";
import { day } from "@/mocks/dates";
import { addMonths } from "@/mocks/time/roster-leave";

const days = (n: number) => `${num(n, 0)} ${n === 1 ? "day" : "days"}`;

export function RosterLeaveView({
  pickerOpen,
  onPickerOpenChange,
}: {
  pickerOpen: boolean;
  onPickerOpenChange: (v: boolean) => void;
}) {
  const [view, setView] = useState<"employees" | "history">("employees");
  const { data: rows } = useApi(listRosterLeave, []);
  const { data: conversions } = useApi(listRosterConversions, []);
  const scope = useScope();
  const mine = useMemo(() => scope.byEmployee(rows ?? []), [rows, scope]);
  const add = useMutation(addRosterEmployees);

  return (
    <div className="space-y-4">
      <Segmented
        variant="pill"
        value={view}
        onChange={setView}
        options={[
          { value: "employees", label: "Employees", count: mine.length || undefined },
          { value: "history", label: "Conversion history" },
        ]}
      />
      {view === "employees" ? (
        <RosterEmployees rows={rows ? mine : undefined} />
      ) : (
        <ConversionHistory rows={conversions} />
      )}
      <EmployeeMultiPicker
        open={pickerOpen}
        onOpenChange={onPickerOpenChange}
        value={[]}
        eligible={(e) => e.active && !(rows ?? []).some((r) => r.employeeId === e.id)}
        title="Add employees to roster leave"
        description="Their days worked count from today."
        onChange={(ids) => {
          if (!ids.length) return;
          add.run(ids).then((n) => {
            toast.success(`${n} ${n === 1 ? "employee" : "employees"} added to roster leave`);
          });
        }}
      />
    </div>
  );
}

function RosterEmployees({ rows }: { rows: RosterRow[] | undefined }) {
  const session = useSession();
  const scope = useScope();
  const convert = useMutation(convertRosterBalance);
  const remove = useMutation(removeRosterEmployee);
  const [confirm, setConfirm] = useState<{ rows: RosterRow[]; clear: () => void } | null>(null);
  const [removing, setRemoving] = useState<RosterRow | null>(null);
  const [onlyReady, setOnlyReady] = useState(false);

  const all = rows ?? [];
  const ready = all.filter((r) => r.convertible > 0);
  const shown = onlyReady ? ready : all;
  const totals = {
    readyDays: ready.reduce((s, r) => s + r.convertible, 0),
    balance: all.reduce((s, r) => s + r.balance, 0),
    expiring: all.filter((r) => r.expiresOn && r.expiresOn <= day(30)).length,
  };

  const columns: Column<RosterRow>[] = [
    {
      key: "employee",
      header: "Employee",
      cell: (r) => <EmployeeCell employeeId={r.employeeId} link={false} />,
      sort: (r) => employeeById(r.employeeId)?.fullName,
      csv: (r) => employeeById(r.employeeId)?.fullName,
      className: "min-w-[13rem]",
    },
    {
      key: "period",
      header: "Counting from",
      cell: (r) => <span className="whitespace-nowrap">{fmtDate(r.periodStart)}</span>,
      sort: (r) => r.periodStart,
      csv: (r) => r.periodStart,
    },
    {
      key: "worked",
      header: "Days worked",
      align: "right",
      cell: (r) => (
        <span className="tabular">
          {num(r.workedDays)}
          {r.carriedDays ? (
            <span className="ml-1 text-xs text-muted-foreground">
              (incl. {r.carriedDays} carried)
            </span>
          ) : null}
        </span>
      ),
      sort: (r) => r.workedDays,
      csv: (r) => r.workedDays,
    },
    {
      key: "convertible",
      header: "Ready to convert",
      align: "right",
      cell: (r) =>
        r.convertible ? (
          <span className="font-medium tabular text-primary">+{days(r.convertible)}</span>
        ) : (
          <span className="whitespace-nowrap text-muted-foreground">{r.toNext} more to 1 day</span>
        ),
      sort: (r) => r.convertible * 1000 - r.toNext,
      csv: (r) => r.convertible,
    },
    {
      key: "balance",
      header: "Balance",
      align: "right",
      cell: (r) =>
        r.balance ? (
          <span className="tabular">{days(r.balance)}</span>
        ) : (
          <span className="text-muted-foreground">-</span>
        ),
      sort: (r) => r.balance,
      csv: (r) => r.balance,
    },
    {
      key: "expires",
      header: "Expires",
      cell: (r) =>
        r.expiresOn ? (
          <span className="whitespace-nowrap">{fmtDate(r.expiresOn)}</span>
        ) : (
          <span className="text-muted-foreground">-</span>
        ),
      sort: (r) => r.expiresOn ?? "9999",
      csv: (r) => r.expiresOn ?? "",
    },
    {
      key: "last",
      header: "Last converted",
      optional: "hidden",
      cell: (r) =>
        r.lastConvertedOn ? (
          <span className="whitespace-nowrap text-muted-foreground">
            {fmtDate(r.lastConvertedOn)}
          </span>
        ) : (
          <span className="text-muted-foreground">Never</span>
        ),
      sort: (r) => r.lastConvertedOn ?? "",
      csv: (r) => r.lastConvertedOn ?? "",
    },
    {
      key: "menu",
      header: "",
      icon: null,
      cell: (r) => (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8"
              aria-label="More"
              onClick={(ev) => ev.stopPropagation()}
            >
              <MoreHorizontal />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem
              disabled={!r.convertible}
              onClick={() => setConfirm({ rows: [r], clear: () => {} })}
            >
              <Repeat /> Convert balance
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => setRemoving(r)}>
              <UserMinus /> Remove from roster leave
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      ),
    },
  ];

  const pending = confirm ? confirm.rows.filter((r) => r.convertible > 0) : [];
  const pendingDays = pending.reduce((s, r) => s + r.convertible, 0);

  return (
    <>
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-3">
        <Metric
          label="Ready to convert"
          value={num(ready.length)}
          foot={`${days(totals.readyDays)} of leave in total`}
          tone={ready.length ? "brand" : "default"}
          active={onlyReady}
          onClick={() => setOnlyReady(!onlyReady)}
        />
        <Metric
          label="Unused balance"
          value={days(totals.balance)}
          foot="Converted, not yet taken"
        />
        <Metric
          label="Expiring in 30 days"
          value={num(totals.expiring)}
          foot="Employees with days about to lapse"
          tone={totals.expiring ? "warning" : "default"}
        />
      </div>
      <Panel flush>
        <DataTable
          rows={rows ? shown : undefined}
          loading={!rows}
          columns={columns}
          rowKey={(r) => r.employeeId}
          searchText={(r) => {
            const e = employeeById(r.employeeId);
            return `${e?.fullName} ${e?.employeeId}`;
          }}
          searchPlaceholder="Search employees"
          filters={[
            ...employeeCompanyFilter(scope.entityIds),
            {
              key: "dept",
              label: "Departments",
              options: departments.map((d) => ({ value: d.id, label: d.name })),
              match: (r, v) => employeeById(r.employeeId)?.departmentId === v,
            },
          ]}
          selectable
          bulkActions={(sel, clear) => (
            <Button size="sm" onClick={() => setConfirm({ rows: sel, clear })}>
              <Repeat /> Convert balance
            </Button>
          )}
          emptyTitle="No one is on roster leave"
          emptyDescription="Add the employees who work a roster to start counting their days."
          exportName="roster-leave"
          initialSort={{ key: "convertible", dir: "desc" }}
        />
      </Panel>

      <AlertDialog open={!!confirm} onOpenChange={(v) => !v && setConfirm(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {pending.length
                ? `Convert ${days(pendingDays)} for ${pending.length} ${pending.length === 1 ? "employee" : "employees"}?`
                : "Nothing to convert yet"}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {pending.length ? (
                <>
                  The days are added to their roster leave balance and expire on{" "}
                  {fmtDate(addMonths(day(0), rosterPolicy.expiryMonths))}. Days worked beyond each
                  full {rosterPolicy.daysPerLeave} carry into the next period.
                  {confirm && confirm.rows.length > pending.length
                    ? ` ${confirm.rows.length - pending.length} selected ${confirm.rows.length - pending.length === 1 ? "employee hasn't" : "employees haven't"} worked ${rosterPolicy.daysPerLeave} days yet and will be skipped.`
                    : ""}
                </>
              ) : (
                `None of the selected employees has worked ${rosterPolicy.daysPerLeave} days since their last conversion.`
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{pending.length ? "Cancel" : "Close"}</AlertDialogCancel>
            {pending.length ? (
              <AlertDialogAction
                disabled={convert.pending}
                onClick={() => {
                  const c = confirm!;
                  convert
                    .run(
                      pending.map((r) => r.employeeId),
                      session.employee.id,
                    )
                    .then((res) => {
                      c.clear();
                      toast.success(
                        `Converted ${days(res.days)} for ${res.employees} ${res.employees === 1 ? "employee" : "employees"}`,
                      );
                    });
                }}
              >
                Convert balance
              </AlertDialogAction>
            ) : null}
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={!!removing} onOpenChange={(v) => !v && setRemoving(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Remove {employeeById(removing?.employeeId ?? "")?.fullName} from roster leave?
            </AlertDialogTitle>
            <AlertDialogDescription>
              Their days worked stop counting. Days already converted stay in their balance until
              they expire.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                const r = removing!;
                remove.run(r.employeeId).then(() => toast.success("Removed from roster leave"));
              }}
            >
              Remove
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

function ConversionHistory({ rows }: { rows: RosterConversion[] | undefined }) {
  const scope = useScope();
  const [openId, setOpenId] = useState<string | null>(null);
  const list = useMemo(
    () =>
      rows?.map((c) => ({ ...c, items: scope.byEmployee(c.items) })).filter((c) => c.items.length),
    [rows, scope],
  );
  const open = list?.find((c) => c.id === openId) ?? null;
  const columns: Column<RosterConversion>[] = [
    {
      key: "number",
      header: "Conversion",
      icon: null,
      cell: (c) => <span className="whitespace-nowrap font-medium">{c.number}</span>,
      sort: (c) => c.date,
      csv: (c) => c.number,
    },
    {
      key: "date",
      header: "Date",
      cell: (c) => <span className="whitespace-nowrap">{fmtDate(c.date)}</span>,
      sort: (c) => c.date,
      csv: (c) => c.date,
    },
    {
      key: "employees",
      header: "Employees",
      align: "right",
      cell: (c) => num(c.items.length),
      sort: (c) => c.items.length,
      csv: (c) => c.items.length,
    },
    {
      key: "days",
      header: "Leave added",
      align: "right",
      cell: (c) => days(c.items.reduce((s, i) => s + i.days, 0)),
      sort: (c) => c.items.reduce((s, i) => s + i.days, 0),
      csv: (c) => c.items.reduce((s, i) => s + i.days, 0),
    },
    {
      key: "by",
      header: "Converted by",
      cell: (c) => employeeById(c.byId)?.fullName ?? "-",
      csv: (c) => employeeById(c.byId)?.fullName ?? "",
    },
  ];
  return (
    <Panel flush>
      <DataTable
        rows={list}
        loading={!list}
        columns={columns}
        rowKey={(c) => c.id}
        onRowClick={(c) => setOpenId(c.id)}
        emptyTitle="No conversions yet"
        exportName="roster-leave-conversions"
        initialSort={{ key: "date", dir: "desc" }}
      />
      <Sheet open={!!open} onOpenChange={(v) => !v && setOpenId(null)}>
        <SheetContent className="flex w-full flex-col gap-0 p-0 sm:max-w-xl">
          {open ? (
            <>
              <SheetHeader className="border-b px-6 py-5 text-left">
                <SheetTitle>{open.number}</SheetTitle>
                <SheetDescription>
                  {fmtDate(open.date)}, by {employeeById(open.byId)?.fullName}
                </SheetDescription>
              </SheetHeader>
              <div className="min-h-0 flex-1 overflow-y-auto">
                <table className="w-full text-sm">
                  <thead className="sticky top-0 bg-muted/60 text-left text-xs text-muted-foreground">
                    <tr>
                      <th className="px-6 py-2 font-medium">Employee</th>
                      <th className="px-3 py-2 text-right font-medium">Days worked</th>
                      <th className="px-6 py-2 text-right font-medium">Leave added</th>
                    </tr>
                  </thead>
                  <tbody>
                    {open.items.map((i) => (
                      <tr key={i.employeeId} className="border-t">
                        <td className="px-6 py-2.5">
                          <EmployeeCell employeeId={i.employeeId} link={false} />
                        </td>
                        <td className="px-3 py-2.5 text-right tabular">{num(i.workedDays)}</td>
                        <td className="px-6 py-2.5 text-right tabular">+{days(i.days)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          ) : null}
        </SheetContent>
      </Sheet>
    </Panel>
  );
}

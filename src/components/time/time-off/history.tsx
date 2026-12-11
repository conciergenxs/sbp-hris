/**
 * Talenta's Time off › Time off transaction and Balance history › Log
 * balance: the admin transactions behind a balance, and every movement of it.
 */
import { employeeCompanyFilter } from "@/components/app/company";
import { SheetActions } from "@/components/app/sheet-actions";
import { useMemo, useState } from "react";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Panel } from "@/components/app/page";
import { DataTable, type Column } from "@/components/app/data-table";
import { EmployeeCell } from "@/components/app/person";
import { StatusBadge, type Tone } from "@/components/app/status-badge";
import { Button } from "@/components/ui/button";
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
import { useApi, useMutation } from "@/lib/use-api";
import { useScope, useSession } from "@/lib/session";
import {
  deleteTimeOffTransaction,
  listBalanceLog,
  listTimeOffTransactions,
  type BalanceLogRow,
  type TimeOffTransaction,
} from "@/lib/api/time-off";
import { employeeById } from "@/mocks/data/employees";
import { fmtDate, num } from "@/lib/format";

const signed = (n: number) =>
  n > 0 ? `+${num(n, 1).replace(/\.0$/, "")}` : num(n, 1).replace(/\.0$/, "");

export function TransactionsView() {
  const session = useSession();
  const scope = useScope();
  const { data, loading } = useApi(listTimeOffTransactions, []);
  const del = useMutation(deleteTimeOffTransaction);
  const [openKey, setOpenKey] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<TimeOffTransaction | null>(null);
  const canEdit = session.role.key === "super-admin" || session.role.key === "hr-admin";

  // A transaction is visible when it touches someone in scope.
  const rows = useMemo(
    () =>
      data?.map((t) => ({ ...t, items: scope.byEmployee(t.items) })).filter((t) => t.items.length),
    [data, scope],
  );
  const open = rows?.find((t) => t.key === openKey) ?? null;

  const columns: Column<TimeOffTransaction>[] = [
    {
      key: "number",
      header: "Transaction ID",
      icon: null,
      cell: (t) => <span className="whitespace-nowrap">{t.number}</span>,
      sort: (t) => t.createdAt,
      csv: (t) => t.number,
    },
    {
      key: "type",
      header: "Type",
      cell: (t) => <span className="whitespace-nowrap">{t.type}</span>,
      sort: (t) => t.type,
    },
    {
      key: "policy",
      header: "Policy",
      cell: (t) => <span className="whitespace-nowrap">{t.policyName}</span>,
      sort: (t) => t.policyName,
    },
    {
      key: "description",
      header: "Description",
      cell: (t) => <span className="text-muted-foreground">{t.description}</span>,
      maxWidth: 210,
      csv: (t) => t.description,
    },
    {
      key: "employees",
      header: "Employees",
      align: "right",
      cell: (t) => num(t.items.length),
      sort: (t) => t.items.length,
    },
    {
      key: "days",
      header: "Adjustment",
      align: "right",
      cell: (t) =>
        t.days === null ? (
          <span className="text-muted-foreground">Varies</span>
        ) : (
          <span className={t.days < 0 ? "text-danger" : "text-success"}>
            {signed(t.days)} {Math.abs(t.days) === 1 ? "day" : "days"}
          </span>
        ),
      sort: (t) => t.days ?? 0,
      csv: (t) => t.days ?? "",
    },
    {
      key: "effective",
      header: "Effective date",
      cell: (t) => <span className="whitespace-nowrap tabular">{fmtDate(t.effectiveDate)}</span>,
      sort: (t) => t.effectiveDate,
    },
    {
      key: "created",
      header: "Created by",
      cell: (t) => (
        <span className="whitespace-nowrap text-muted-foreground">
          {employeeById(t.createdById)?.firstName}, {fmtDate(t.createdAt)}
        </span>
      ),
      sort: (t) => t.createdAt,
      optional: "hidden",
    },
  ];

  return (
    <>
      <Panel flush>
        <DataTable
          rows={rows}
          loading={loading}
          columns={columns}
          rowKey={(t) => t.key}
          searchText={(t) =>
            `${t.number} ${t.description} ${t.items.map((x) => employeeById(x.employeeId)?.fullName).join(" ")}`
          }
          searchPlaceholder="Search transactions or employees"
          filters={[
            {
              key: "sign",
              label: "Directions",
              options: [
                { value: "add", label: "Days added" },
                { value: "deduct", label: "Days deducted" },
              ],
              match: (t, v) => (v === "add" ? (t.days ?? 0) > 0 : (t.days ?? 0) < 0),
            },
          ]}
          onRowClick={(t) => setOpenKey(t.key)}
          exportName="time-off-transactions"
          initialSort={{ key: "number", dir: "desc" }}
          emptyTitle="No transactions yet"
          emptyDescription="Balance adjustments you save show up here, one row per save."
        />
      </Panel>

      <Sheet open={!!open} onOpenChange={(v) => !v && setOpenKey(null)}>
        <SheetContent className="flex w-full flex-col gap-0 p-0 sm:max-w-lg">
          {open ? (
            <>
              <SheetHeader className="border-b px-6 py-5 text-left">
                <SheetTitle>{open.number}</SheetTitle>
                <SheetDescription>
                  {open.type}, {open.policyName}, effective {fmtDate(open.effectiveDate)}
                </SheetDescription>
              </SheetHeader>
              <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-6 py-5">
                <div className="rounded-lg bg-muted/50 px-4 py-3 text-sm">{open.description}</div>
                <div>
                  <p className="mb-2 text-sm font-semibold">
                    {num(open.items.length)} {open.items.length === 1 ? "employee" : "employees"}
                  </p>
                  <ul className="divide-y rounded-lg border">
                    {open.items.map((x) => (
                      <li key={x.id} className="flex items-center gap-3 px-4 py-2.5">
                        <EmployeeCell
                          employeeId={x.employeeId}
                          sub={employeeById(x.employeeId)?.employeeId}
                          className="flex-1"
                        />
                        <span
                          className={`text-sm font-semibold tabular ${x.days < 0 ? "text-danger" : "text-success"}`}
                        >
                          {signed(x.days)} {Math.abs(x.days) === 1 ? "day" : "days"}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
                <p className="text-[13px] text-muted-foreground">
                  Saved by {employeeById(open.createdById)?.fullName} on {fmtDate(open.createdAt)}.
                </p>
              </div>
              {canEdit ? (
                <SheetActions>
                  <Button
                    variant="outline"
                    className="text-danger hover:text-danger"
                    onClick={() => setDeleting(open)}
                  >
                    <Trash2 /> Delete transaction
                  </Button>
                </SheetActions>
              ) : null}
            </>
          ) : null}
        </SheetContent>
      </Sheet>

      <AlertDialog open={!!deleting} onOpenChange={(v) => !v && setDeleting(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete {deleting?.number}?</AlertDialogTitle>
            <AlertDialogDescription>
              The adjustment is taken back from {num(deleting?.items.length ?? 0)}{" "}
              {deleting?.items.length === 1 ? "balance" : "balances"}. This can't be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep it</AlertDialogCancel>
            <AlertDialogAction
              className="bg-danger text-white hover:bg-danger/90"
              onClick={async () => {
                if (!deleting) return;
                try {
                  await del.run(deleting.key);
                  toast.success(`${deleting.number} deleted`);
                  setOpenKey(null);
                } catch (e) {
                  toast.error(e instanceof Error ? e.message : "Couldn't delete it.");
                }
              }}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

const SOURCE_TONE: Record<BalanceLogRow["source"], Tone> = {
  Entitlement: "success",
  "Carry forward": "info",
  "Time off request": "neutral",
  "Cuti bersama": "plum",
  Adjustment: "brand",
  Expired: "warning",
};

export function BalanceLogView() {
  const scope = useScope();
  const { data, loading } = useApi(listBalanceLog, []);
  const rows = useMemo(() => (data ? scope.byEmployee(data) : undefined), [data, scope]);

  const columns: Column<BalanceLogRow>[] = [
    {
      key: "date",
      header: "Date",
      cell: (r) => <span className="whitespace-nowrap tabular">{fmtDate(r.date)}</span>,
      sort: (r) => r.date,
    },
    {
      key: "employee",
      header: "Employee",
      cell: (r) => (
        <EmployeeCell employeeId={r.employeeId} sub={employeeById(r.employeeId)?.employeeId} />
      ),
      sort: (r) => employeeById(r.employeeId)?.fullName,
      csv: (r) => employeeById(r.employeeId)?.fullName,
      className: "max-w-[220px]",
    },
    {
      key: "source",
      header: "Source",
      cell: (r) => <StatusBadge tone={SOURCE_TONE[r.source]}>{r.source}</StatusBadge>,
      sort: (r) => r.source,
      csv: (r) => r.source,
    },
    {
      key: "label",
      header: "Description",
      cell: (r) => <span className="text-muted-foreground">{r.label}</span>,
      maxWidth: 280,
      csv: (r) => r.label,
    },
    {
      key: "days",
      header: "Days",
      align: "right",
      cell: (r) => (
        <span className={r.days < 0 ? "text-danger" : "text-success"}>{signed(r.days)}</span>
      ),
      sort: (r) => r.days,
    },
    {
      key: "balance",
      header: "Balance",
      align: "right",
      cell: (r) => <span className="font-medium">{num(r.balance, 1).replace(/\.0$/, "")}</span>,
      sort: (r) => r.balance,
    },
  ];

  return (
    <Panel flush>
      <DataTable
        rows={rows}
        loading={loading}
        columns={columns}
        rowKey={(r) => r.key}
        searchText={(r) => {
          const e = employeeById(r.employeeId);
          return `${e?.fullName} ${e?.employeeId} ${r.label}`;
        }}
        searchPlaceholder="Search employees"
        filters={[
          {
            key: "source",
            label: "Sources",
            options: (Object.keys(SOURCE_TONE) as BalanceLogRow["source"][]).map((s) => ({
              value: s,
              label: s,
            })),
            match: (r, v) => r.source === v,
          },
          ...employeeCompanyFilter(scope.entityIds),
        ]}
        exportName="time-off-balance-log"
        initialSort={{ key: "date", dir: "desc" }}
        emptyTitle="No balance movements"
      />
    </Panel>
  );
}

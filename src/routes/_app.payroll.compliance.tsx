import { useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Landmark } from "lucide-react";
import { PageHeader, Panel, Metric, LoadingBlock, Segmented } from "@/components/app/page";
import { DataTable, type Column } from "@/components/app/data-table";
import { EmployeeCell } from "@/components/app/person";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useApi, useMutation } from "@/lib/use-api";
import { useScope, useSession } from "@/lib/session";
import { fmtDate, fmtMonth, idr, idrShort, num, pct } from "@/lib/format";
import {
  bpjsDetail,
  exportEBupot,
  listA1,
  payrollMonths,
  recordStatutoryPayment,
  statutorySummary,
  taxDetail,
  type A1Row,
  type BpjsDetailRow,
  type StatutoryRow,
  type TaxDetailRow,
} from "@/lib/api/payroll";
import {
  Field,
  MonthSelect,
  PayrollStatus,
  RowMenu,
  downloadText,
  entityCode,
  entityName,
  withToast,
} from "@/components/payroll/common";
import { employeeById } from "@/mocks/data/employees";
import { entities } from "@/mocks/data/company";
import { day, monthKey } from "@/mocks/dates";

export const Route = createFileRoute("/_app/payroll/compliance")({
  component: Page,
});

const shortName = (id: string) => entities.find((e) => e.id === id)?.shortName ?? id;
const fmtMonthShort = (m: string) =>
  fmtMonth(m)
    .replace(/ \d{4}$/, "")
    .slice(0, 3);
const TYPE_TO = {
  "PPh 21": "DJP Online (e-Billing)",
  "BPJS Ketenagakerjaan": "SIPP Online",
  "BPJS Kesehatan": "e-Dabu",
} as const;

type Tab = "monthly" | "a1";

function Page() {
  const [tab, setTab] = useState<Tab>("monthly");
  return (
    <>
      <PageHeader
        title="Tax and BPJS"
        description="PPh 21 is due on the 15th and BPJS on the 10th of the following month."
      />
      <Segmented
        value={tab}
        onChange={setTab}
        className="mb-6"
        options={[
          { value: "monthly", label: "Monthly deposits" },
          { value: "a1", label: "1721-A1" },
        ]}
      />
      {tab === "monthly" ? <Monthly /> : <AnnualA1 />}
    </>
  );
}

type View = "all" | "open" | "Overdue" | "Paid";

function Monthly() {
  const scope = useScope();
  const months = useApi(() => payrollMonths(), []);
  const [month, setMonth] = useState(monthKey(-1));
  const [view, setView] = useState<View>("all");
  const data = useApi(() => statutorySummary(month), [month]);
  const [detail, setDetail] = useState<StatutoryRow | null>(null);
  const [paying, setPaying] = useState<StatutoryRow | null>(null);
  const ebupot = useMutation(exportEBupot);

  const rows = useMemo(
    () => data.data?.filter((r) => scope.entityIds.includes(r.entityId)),
    [data.data, scope.entityIds],
  );
  const open = (rows ?? []).filter((r) => r.state === "Due" || r.state === "Overdue");
  const overdue = open.filter((r) => r.state === "Overdue");
  const paid = (rows ?? []).filter((r) => r.state === "Paid");
  const sum = (xs: StatutoryRow[]) => xs.reduce((s, r) => s + r.amount, 0);
  const shown = useMemo(
    () =>
      view === "all"
        ? rows
        : view === "open"
          ? rows?.filter((r) => r.state === "Due" || r.state === "Overdue")
          : rows?.filter((r) => r.state === view),
    [rows, view],
  );
  const toggle = (v: View) => setView((x) => (x === v ? "all" : v));

  const downloadEBupot = async (r: StatutoryRow) => {
    const res = await withToast(
      ebupot.run(r.entityId, r.month),
      "e-Bupot file ready for upload to DJP",
    );
    if (res.ok && res.value) downloadText(res.value.filename, res.value.content);
  };

  const columns: Column<StatutoryRow>[] = [
    {
      key: "co",
      header: "Company",
      cell: (r) => (
        <span className="text-foreground">
          {shortName(r.entityId)}{" "}
          <span className="text-muted-foreground">{entityCode(r.entityId)}</span>
        </span>
      ),
      sort: (r) => entityCode(r.entityId),
      csv: (r) => entityName(r.entityId),
      maxWidth: 200,
    },
    {
      key: "type",
      header: "Obligation",
      cell: (r) => r.type,
      sort: (r) => r.type,
    },
    {
      key: "hc",
      header: "Employees",
      align: "right",
      cell: (r) => num(r.headcount),
      sort: (r) => r.headcount,
      hideOnMobile: true,
    },
    {
      key: "amt",
      header: "Amount",
      align: "right",
      cell: (r) =>
        r.runId && r.headcount ? idr(r.amount) : <span className="text-muted-foreground">-</span>,
      sort: (r) => r.amount,
    },
    {
      key: "due",
      header: "Due date",
      align: "right",
      cell: (r) => fmtDate(r.dueDate),
      sort: (r) => r.dueDate,
      hideOnMobile: true,
    },
    {
      key: "state",
      header: "Status",
      cell: (r) =>
        r.state === "Paid" ? (
          <span className="text-muted-foreground" title={r.reference ?? undefined}>
            Paid {r.paidAt ? fmtDate(r.paidAt) : ""}
          </span>
        ) : r.state === "Awaiting payroll" ? (
          <span className="text-muted-foreground">Awaiting payroll</span>
        ) : (
          <PayrollStatus status={r.state} />
        ),
      sort: (r) => r.state,
      csv: (r) => [r.state, r.paidAt?.slice(0, 10), r.reference].filter(Boolean).join(" "),
    },
    {
      key: "act",
      header: "",
      align: "right",
      cell: (r) => (
        <div className="flex items-center justify-end gap-1" onClick={(e) => e.stopPropagation()}>
          {r.state === "Due" || r.state === "Overdue" ? (
            <Button variant="outline" size="sm" onClick={() => setPaying(r)}>
              Record payment
            </Button>
          ) : null}
          <RowMenu
            items={[
              !!r.headcount && { label: "View breakdown", onSelect: () => setDetail(r) },
              r.type === "PPh 21" &&
                (r.runStatus === "Locked" || r.runStatus === "Paid") && {
                  label: "Download e-Bupot",
                  onSelect: () => downloadEBupot(r),
                  disabled: ebupot.pending,
                },
            ]}
          />
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-7">
      <div className="grid grid-cols-2 gap-5 lg:grid-cols-4">
        <Metric
          label="To deposit"
          tone={open.length ? "warning" : undefined}
          value={num(open.length)}
          foot={
            open.length
              ? `${idr(sum(open))}, next due ${fmtDate(open.map((r) => r.dueDate).sort()[0])}`
              : "All deposits recorded"
          }
          onClick={() => toggle("open")}
          active={view === "open"}
        />
        {overdue.length ? (
          <Metric
            label="Overdue"
            tone="danger"
            value={num(overdue.length)}
            foot={idr(sum(overdue))}
            onClick={() => toggle("Overdue")}
            active={view === "Overdue"}
          />
        ) : null}
        <Metric
          label="Deposited"
          value={num(paid.length)}
          foot={`${idr(sum(paid))} of ${idr(sum(rows ?? []))}`}
          onClick={() => toggle("Paid")}
          active={view === "Paid"}
        />
      </div>
      <Panel title={`Obligations for ${fmtMonth(month)}`} flush>
        <DataTable
          rows={shown}
          loading={data.loading}
          columns={columns}
          rowKey={(r) => `${r.entityId}-${r.type}`}
          onRowClick={(r) => r.headcount && setDetail(r)}
          filters={[
            {
              key: "type",
              label: "Obligations",
              options: ["PPh 21", "BPJS Ketenagakerjaan", "BPJS Kesehatan"].map((v) => ({
                value: v,
                label: v,
              })),
              match: (r, v) => r.type === v,
            },
            {
              key: "co",
              label: "Companies",
              options: scope.entityIds.map((id) => ({ value: id, label: shortName(id) })),
              match: (r, v) => r.entityId === v,
            },
          ]}
          toolbar={
            <MonthSelect
              value={month}
              onChange={setMonth}
              months={months.data ?? [month]}
              className="w-44"
            />
          }
          exportName={`statutory-${month}`}
          emptyTitle="No payroll for this month"
        />
      </Panel>
      <DetailSheet row={detail} onOpenChange={(v) => !v && setDetail(null)} />
      <PaymentDialog row={paying} onOpenChange={(v) => !v && setPaying(null)} />
    </div>
  );
}

function DetailSheet({
  row,
  onOpenChange,
}: {
  row: StatutoryRow | null;
  onOpenChange: (v: boolean) => void;
}) {
  return (
    <Sheet open={!!row} onOpenChange={onOpenChange}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-4xl">
        {row ? (
          <>
            <SheetHeader>
              <SheetTitle>
                {row.type}, {fmtMonth(row.month)}
              </SheetTitle>
              <SheetDescription>
                {entityName(row.entityId)}. Total {idr(row.amount)} for {num(row.headcount)}{" "}
                employees, due {fmtDate(row.dueDate)}.
                {row.runId ? (
                  <>
                    {" "}
                    <Link
                      to="/payroll/run/$runId"
                      params={{ runId: row.runId }}
                      className="font-medium text-plum hover:underline"
                    >
                      Open payroll run
                    </Link>
                  </>
                ) : null}
              </SheetDescription>
            </SheetHeader>
            <div className="-mx-6 border-t">
              {row.type === "PPh 21" ? <TaxTable row={row} /> : <BpjsTable row={row} />}
            </div>
          </>
        ) : null}
      </SheetContent>
    </Sheet>
  );
}

function TaxTable({ row }: { row: StatutoryRow }) {
  const d = useApi(() => taxDetail(row.entityId, row.month), [row.entityId, row.month]);
  const columns: Column<TaxDetailRow>[] = [
    {
      key: "emp",
      header: "Employee",
      cell: (r) => <EmployeeCell employeeId={r.employeeId} />,
      sort: (r) => employeeById(r.employeeId)?.fullName,
      csv: (r) => employeeById(r.employeeId)?.fullName,
    },
    {
      key: "npwp",
      header: "NPWP",
      cell: (r) => (
        <span className="text-muted-foreground tabular">
          {employeeById(r.employeeId)?.npwp ?? "-"}
        </span>
      ),
      csv: (r) => employeeById(r.employeeId)?.npwp,
      hideOnMobile: true,
    },
    { key: "ptkp", header: "PTKP", cell: (r) => r.ptkp, sort: (r) => r.ptkp },
    {
      key: "method",
      header: "Method",
      cell: (r) =>
        r.method === "TER" ? `TER ${r.category} ${pct(r.rate, 2)}` : "Annual (Pasal 17)",
      csv: (r) => `${r.method} ${r.category}`,
      hideOnMobile: true,
    },
    {
      key: "gross",
      header: "Gross",
      align: "right",
      className: "whitespace-nowrap",
      cell: (r) => idr(r.gross),
      sort: (r) => r.gross,
    },
    {
      key: "pph",
      header: "PPh 21",
      align: "right",
      cell: (r) => <span className="font-medium text-foreground">{idr(r.pph21)}</span>,
      sort: (r) => r.pph21,
    },
  ];
  return (
    <DataTable
      rows={d.data}
      loading={d.loading}
      columns={columns}
      rowKey={(r) => r.employeeId}
      searchText={(r) => employeeById(r.employeeId)?.fullName ?? ""}
      searchPlaceholder="Search employee"
      exportName={`pph21-${row.entityId}-${row.month}`}
      initialSort={{ key: "pph", dir: "desc" }}
      dense
    />
  );
}

function BpjsTable({ row }: { row: StatutoryRow }) {
  const d = useApi(() => bpjsDetail(row.entityId, row.month), [row.entityId, row.month]);
  const tk = row.type === "BPJS Ketenagakerjaan";
  const columns: Column<BpjsDetailRow>[] = tk
    ? [
        {
          key: "emp",
          header: "Employee",
          cell: (r) => <EmployeeCell employeeId={r.employeeId} />,
          sort: (r) => employeeById(r.employeeId)?.fullName,
          csv: (r) => employeeById(r.employeeId)?.fullName,
        },
        {
          key: "no",
          header: "KPJ number",
          cell: (r) => <span className="text-muted-foreground tabular">{r.bpjsTk}</span>,
          csv: (r) => r.bpjsTk,
          hideOnMobile: true,
        },
        {
          key: "wage",
          header: "Wage",
          align: "right",
          className: "whitespace-nowrap",
          cell: (r) => idr(r.wage),
          sort: (r) => r.wage,
          hideOnMobile: true,
        },
        {
          key: "jht",
          header: "JHT",
          align: "right",
          className: "whitespace-nowrap",
          cell: (r) => idr(r.jhtCo + r.jhtEe),
          sort: (r) => r.jhtCo + r.jhtEe,
          hideOnMobile: true,
        },
        {
          key: "jp",
          header: "JP",
          align: "right",
          className: "whitespace-nowrap",
          cell: (r) => idr(r.jpCo + r.jpEe),
          sort: (r) => r.jpCo + r.jpEe,
          hideOnMobile: true,
        },
        {
          key: "jkk",
          header: "JKK",
          align: "right",
          className: "whitespace-nowrap",
          cell: (r) => idr(r.jkk),
          sort: (r) => r.jkk,
          hideOnMobile: true,
        },
        {
          key: "jkm",
          header: "JKM",
          align: "right",
          className: "whitespace-nowrap",
          cell: (r) => idr(r.jkm),
          sort: (r) => r.jkm,
          hideOnMobile: true,
        },
        {
          key: "tot",
          header: "Total",
          align: "right",
          className: "whitespace-nowrap",
          cell: (r) => <span className="font-medium text-foreground">{idr(r.tkTotal)}</span>,
          sort: (r) => r.tkTotal,
        },
      ]
    : [
        {
          key: "emp",
          header: "Employee",
          cell: (r) => <EmployeeCell employeeId={r.employeeId} />,
          sort: (r) => employeeById(r.employeeId)?.fullName,
          csv: (r) => employeeById(r.employeeId)?.fullName,
        },
        {
          key: "no",
          header: "Card number",
          cell: (r) => <span className="text-muted-foreground tabular">{r.bpjsKes}</span>,
          csv: (r) => r.bpjsKes,
          hideOnMobile: true,
        },
        {
          key: "base",
          header: "Base wage",
          align: "right",
          className: "whitespace-nowrap",
          cell: (r) => idr(r.kesBase),
          sort: (r) => r.kesBase,
          hideOnMobile: true,
        },
        {
          key: "co",
          header: "Company 4%",
          align: "right",
          className: "whitespace-nowrap",
          cell: (r) => idr(r.kesCo),
          sort: (r) => r.kesCo,
          hideOnMobile: true,
        },
        {
          key: "ee",
          header: "Employee 1%",
          align: "right",
          className: "whitespace-nowrap",
          cell: (r) => idr(r.kesEe),
          sort: (r) => r.kesEe,
          hideOnMobile: true,
        },
        {
          key: "tot",
          header: "Total",
          align: "right",
          className: "whitespace-nowrap",
          cell: (r) => <span className="font-medium text-foreground">{idr(r.kesTotal)}</span>,
          sort: (r) => r.kesTotal,
        },
      ];
  return (
    <div>
      <p className="border-b px-6 py-3 text-sm text-muted-foreground">
        Company share{" "}
        <span className="font-medium text-foreground tabular">{idr(row.company)}</span>, employee
        share <span className="font-medium text-foreground tabular">{idr(row.employee)}</span>
      </p>
      <DataTable
        rows={d.data}
        loading={d.loading}
        columns={columns}
        rowKey={(r) => r.employeeId}
        searchText={(r) => employeeById(r.employeeId)?.fullName ?? ""}
        searchPlaceholder="Search employee"
        exportName={`${tk ? "bpjs-tk" : "bpjs-kes"}-${row.entityId}-${row.month}`}
        dense
      />
    </div>
  );
}

function PaymentDialog({
  row,
  onOpenChange,
}: {
  row: StatutoryRow | null;
  onOpenChange: (v: boolean) => void;
}) {
  const actor = useSession().employee.id;
  const [paidOn, setPaidOn] = useState(day(0));
  const [reference, setReference] = useState("");
  const save = useMutation(recordStatutoryPayment);
  const isTax = row?.type === "PPh 21";
  return (
    <Dialog
      open={!!row}
      onOpenChange={(v) => {
        if (v) return;
        setReference("");
        setPaidOn(day(0));
        onOpenChange(false);
      }}
    >
      <DialogContent>
        {row ? (
          <>
            <DialogHeader>
              <DialogTitle>Record {row.type} payment</DialogTitle>
              <DialogDescription>
                {entityName(row.entityId)}, {fmtMonth(row.month)}. Amount {idr(row.amount)}, paid
                through {TYPE_TO[row.type]}.
              </DialogDescription>
            </DialogHeader>
            <div className="grid gap-5">
              <Field label="Payment date" htmlFor="paid-on">
                <Input
                  id="paid-on"
                  type="date"
                  value={paidOn}
                  max={day(0)}
                  onChange={(e) => setPaidOn(e.target.value)}
                />
              </Field>
              <Field
                label={isTax ? "NTPN" : "Payment reference"}
                htmlFor="ref"
                hint={
                  isTax
                    ? "16-character state revenue number printed on the payment receipt."
                    : "Virtual account payment reference from the bank receipt."
                }
              >
                <Input
                  id="ref"
                  value={reference}
                  onChange={(e) => setReference(e.target.value.toUpperCase())}
                  placeholder={isTax ? "e.g. 0A1B2C3D4E5F6G7H" : "e.g. 8888012345678901"}
                />
              </Field>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => onOpenChange(false)}>
                Cancel
              </Button>
              <Button
                disabled={save.pending}
                onClick={async () => {
                  const r = await withToast(
                    save.run(
                      {
                        entityId: row.entityId,
                        month: row.month,
                        type: row.type,
                        paidOn,
                        reference,
                      },
                      actor,
                    ),
                    `${row.type} payment recorded`,
                  );
                  if (r.ok) {
                    setReference("");
                    onOpenChange(false);
                  }
                }}
              >
                <Landmark /> Record payment
              </Button>
            </DialogFooter>
          </>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function AnnualA1() {
  const scope = useScope();
  const lastYear = new Date().getFullYear() - 1;
  const [year, setYear] = useState(String(lastYear));
  const d = useApi(() => listA1(Number(year), scope.entityIds), [year, scope.entityIds.join()]);
  const rows = useMemo(
    () => d.data?.filter((r) => scope.visibleEmployee({ id: r.employeeId, entityId: r.entityId })),
    [d.data, scope],
  );
  const totals = useMemo(
    () =>
      (rows ?? []).reduce(
        (a, r) => ({
          gross: a.gross + r.gross,
          tax: a.tax + r.annualTax,
          withheld: a.withheld + r.withheld,
        }),
        { gross: 0, tax: 0, withheld: 0 },
      ),
    [rows],
  );

  const columns: Column<A1Row>[] = [
    {
      key: "emp",
      header: "Employee",
      cell: (r) => <EmployeeCell employeeId={r.employeeId} />,
      sort: (r) => employeeById(r.employeeId)?.fullName,
      csv: (r) => employeeById(r.employeeId)?.fullName,
    },
    {
      key: "co",
      header: "Company",
      cell: (r) => entityCode(r.entityId),
      sort: (r) => entityCode(r.entityId),
      hideOnMobile: true,
    },
    {
      key: "period",
      header: "Period",
      cell: (r) => `${fmtMonthShort(r.periodFrom)} to ${fmtMonthShort(r.periodTo)}`,
      sort: (r) => r.months,
      csv: (r) => `${r.periodFrom} ${r.periodTo}`,
      hideOnMobile: true,
    },
    {
      key: "gross",
      header: "Gross income",
      align: "right",
      className: "whitespace-nowrap",
      cell: (r) => idr(r.gross),
      sort: (r) => r.gross,
    },
    { key: "ptkp", header: "PTKP", cell: (r) => r.ptkp, sort: (r) => r.ptkp, hideOnMobile: true },
    {
      key: "pkp",
      header: "Taxable income",
      align: "right",
      className: "whitespace-nowrap",
      cell: (r) => idr(r.pkp),
      sort: (r) => r.pkp,
      hideOnMobile: true,
    },
    {
      key: "tax",
      header: "PPh 21 due",
      align: "right",
      className: "whitespace-nowrap",
      cell: (r) => <span className="font-medium text-foreground">{idr(r.annualTax)}</span>,
      sort: (r) => r.annualTax,
    },
    {
      key: "pdf",
      header: "",
      align: "right",
      cell: (r) => <RowMenu items={[{ label: "Download 1721-A1 (PDF)", href: r.pdfPath }]} />,
    },
  ];

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-5 lg:grid-cols-4">
        <Metric
          label="Forms"
          value={rows ? num(rows.length) : "-"}
          foot={`Tax year ${year}, due to employees by 31 Jan`}
        />
        <Metric label="PPh 21 due" value={idrShort(totals.tax)} foot="Annual Pasal 17" />
        <Metric
          label="Withheld during the year"
          value={idrShort(totals.withheld)}
          foot={
            totals.withheld === totals.tax
              ? "Fully reconciled in December"
              : `Difference ${idr(totals.tax - totals.withheld)}`
          }
        />
      </div>
      {d.loading && !d.data ? (
        <LoadingBlock />
      ) : (
        <Panel flush>
          <DataTable
            rows={rows}
            columns={columns}
            rowKey={(r) => `${r.entityId}-${r.employeeId}`}
            searchText={(r) =>
              `${employeeById(r.employeeId)?.fullName} ${employeeById(r.employeeId)?.employeeId}`
            }
            searchPlaceholder="Search employee"
            filters={[
              {
                key: "co",
                label: "Companies",
                options: scope.entityIds.map((id) => ({ value: id, label: entityCode(id) })),
                match: (r, v) => r.entityId === v,
              },
            ]}
            toolbar={
              <Select value={year} onValueChange={setYear}>
                <SelectTrigger className="h-9 w-28" aria-label="Tax year">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={String(lastYear)}>{lastYear}</SelectItem>
                </SelectContent>
              </Select>
            }
            exportName={`1721-a1-${year}`}
            emptyTitle="No forms for this year"
          />
        </Panel>
      )}
    </div>
  );
}

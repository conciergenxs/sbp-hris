import { useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileText,
  HeartPulse,
  Landmark,
  Receipt,
  ShieldCheck,
} from "lucide-react";
import { PageHeader, Panel, Metric, LoadingBlock } from "@/components/app/page";
import { DataTable, type Column } from "@/components/app/data-table";
import { EmployeeCell } from "@/components/app/person";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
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
  downloadText,
  entityCode,
  entityName,
  withToast,
} from "@/components/payroll/common";
import { employeeById } from "@/mocks/data/employees";
import { day, monthKey } from "@/mocks/dates";

export const Route = createFileRoute("/_app/payroll/compliance")({
  component: Page,
});

const TYPE_ICON = {
  "PPh 21": Receipt,
  "BPJS Ketenagakerjaan": ShieldCheck,
  "BPJS Kesehatan": HeartPulse,
} as const;
const TYPE_TO = {
  "PPh 21": "DJP Online (e-Billing)",
  "BPJS Ketenagakerjaan": "SIPP Online",
  "BPJS Kesehatan": "e-Dabu",
} as const;

function Page() {
  const [tab, setTab] = useState("monthly");
  return (
    <>
      <PageHeader
        title="Tax and BPJS"
        description="Monthly PPh 21 and BPJS obligations from locked payroll, deposit tracking, e-Bupot export and annual 1721-A1 forms."
      />
      <Tabs value={tab} onValueChange={setTab}>
        <TabsList>
          <TabsTrigger value="monthly">Monthly obligations</TabsTrigger>
          <TabsTrigger value="a1">1721-A1</TabsTrigger>
        </TabsList>
        <TabsContent value="monthly">
          <Monthly />
        </TabsContent>
        <TabsContent value="a1">
          <AnnualA1 />
        </TabsContent>
      </Tabs>
    </>
  );
}

function Monthly() {
  const scope = useScope();
  const months = useApi(() => payrollMonths(), []);
  const [month, setMonth] = useState(monthKey(-1));
  const data = useApi(() => statutorySummary(month), [month]);
  const [detail, setDetail] = useState<StatutoryRow | null>(null);
  const [paying, setPaying] = useState<StatutoryRow | null>(null);
  const ebupot = useMutation(exportEBupot);

  const rows = useMemo(
    () => data.data?.filter((r) => scope.entityIds.includes(r.entityId)),
    [data.data, scope.entityIds],
  );
  const sum = (t: StatutoryRow["type"]) =>
    (rows ?? []).filter((r) => r.type === t).reduce((s, r) => s + r.amount, 0);
  const open = (rows ?? []).filter((r) => r.state === "Due" || r.state === "Overdue");
  const overdue = open.filter((r) => r.state === "Overdue").length;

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
        <div className="whitespace-nowrap">
          <p className="font-medium text-foreground">{entityCode(r.entityId)}</p>
          <p className="hidden text-xs text-muted-foreground 2xl:block">{entityName(r.entityId)}</p>
        </div>
      ),
      sort: (r) => entityCode(r.entityId),
      csv: (r) => entityName(r.entityId),
    },
    {
      key: "type",
      header: "Obligation",
      cell: (r) => {
        const Icon = TYPE_ICON[r.type];
        return (
          <div className="flex items-center gap-2 whitespace-nowrap">
            <Icon className="h-4 w-4 text-muted-foreground" />
            <span className="text-foreground">{r.type}</span>
          </div>
        );
      },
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
      className: "whitespace-nowrap",
      cell: (r) =>
        r.runId && r.headcount ? (
          <span className="font-medium text-foreground">{idr(r.amount)}</span>
        ) : (
          <span className="text-muted-foreground">-</span>
        ),
      sort: (r) => r.amount,
    },
    {
      key: "due",
      header: "Due date",
      cell: (r) => <span className="whitespace-nowrap">{fmtDate(r.dueDate)}</span>,
      sort: (r) => r.dueDate,
      hideOnMobile: true,
    },
    {
      key: "state",
      header: "Payment",
      cell: (r) => (
        <div className="whitespace-nowrap">
          <PayrollStatus status={r.state} />
          {r.paidAt ? (
            <p className="mt-0.5 text-xs text-muted-foreground">{fmtDate(r.paidAt)}</p>
          ) : null}
          {r.reference ? (
            <p className="font-mono text-[11px] text-muted-foreground">{r.reference}</p>
          ) : null}
        </div>
      ),
      sort: (r) => r.state,
      csv: (r) => [r.state, r.paidAt?.slice(0, 10), r.reference].filter(Boolean).join(" "),
    },
    {
      key: "act",
      header: "",
      cell: (r) => (
        <div
          className="flex justify-end gap-1 whitespace-nowrap"
          onClick={(e) => e.stopPropagation()}
        >
          {r.type === "PPh 21" && (r.runStatus === "Locked" || r.runStatus === "Paid") ? (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => downloadEBupot(r)}
              disabled={ebupot.pending}
            >
              <Download /> e-Bupot
            </Button>
          ) : null}
          {r.state === "Due" || r.state === "Overdue" ? (
            <Button variant="outline" size="sm" onClick={() => setPaying(r)} title="Record payment">
              Record
            </Button>
          ) : null}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          PPh 21 is due on the 15th and BPJS on the 10th of the following month.
        </p>
        <MonthSelect
          value={month}
          onChange={setMonth}
          months={months.data ?? [month]}
          className="w-48"
        />
      </div>
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Metric
          label="PPh 21 withheld"
          icon={Receipt}
          value={idrShort(sum("PPh 21"))}
          foot={fmtMonth(month)}
        />
        <Metric
          label="BPJS Ketenagakerjaan"
          icon={ShieldCheck}
          value={idrShort(sum("BPJS Ketenagakerjaan"))}
          foot="JHT, JP, JKK and JKM"
        />
        <Metric
          label="BPJS Kesehatan"
          icon={HeartPulse}
          value={idrShort(sum("BPJS Kesehatan"))}
          foot="Company 4%, employee 1%"
        />
        <Metric
          label="Open deposits"
          icon={overdue ? AlertTriangle : CheckCircle2}
          tone={overdue ? "danger" : undefined}
          value={num(open.length)}
          foot={
            overdue
              ? `${num(overdue)} past the due date`
              : open.length
                ? `Next due ${fmtDate(open.map((r) => r.dueDate).sort()[0])}`
                : "All deposits recorded"
          }
        />
      </div>
      <Panel
        title={`Obligations for ${fmtMonth(month)}`}
        description="Select a row to see the per-employee breakdown"
        flush
      >
        <DataTable
          rows={rows}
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
              key: "state",
              label: "Payment",
              options: ["Paid", "Due", "Overdue", "Awaiting payroll"].map((v) => ({
                value: v,
                label: v,
              })),
              match: (r, v) => r.state === v,
            },
          ]}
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
      <SheetContent className="w-full overflow-y-auto sm:max-w-3xl">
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
            <div className="px-4 pb-6">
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
      cell: (r) => (
        <EmployeeCell
          employeeId={r.employeeId}
          sub={
            employeeById(r.employeeId)?.npwp
              ? `NPWP ${employeeById(r.employeeId)?.npwp}`
              : employeeById(r.employeeId)?.employeeId
          }
        />
      ),
      sort: (r) => employeeById(r.employeeId)?.fullName,
      csv: (r) => employeeById(r.employeeId)?.fullName,
      className: "min-w-[13rem]",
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
      className: "whitespace-nowrap",
      cell: (r) => (
        <span className={r.pph21 < 0 ? "text-success" : "font-medium text-foreground"}>
          {idr(r.pph21)}
        </span>
      ),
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
          cell: (r) => <EmployeeCell employeeId={r.employeeId} sub={r.bpjsTk} />,
          sort: (r) => employeeById(r.employeeId)?.fullName,
          csv: (r) => employeeById(r.employeeId)?.fullName,
          className: "min-w-[13rem]",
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
          cell: (r) => <EmployeeCell employeeId={r.employeeId} sub={r.bpjsKes} />,
          sort: (r) => employeeById(r.employeeId)?.fullName,
          csv: (r) => employeeById(r.employeeId)?.fullName,
          className: "min-w-[13rem]",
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
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 text-sm">
        <div className="rounded-lg border bg-muted/30 px-4 py-3">
          <p className="text-muted-foreground">Company share</p>
          <p className="text-base font-semibold text-foreground">{idr(row.company)}</p>
        </div>
        <div className="rounded-lg border bg-muted/30 px-4 py-3">
          <p className="text-muted-foreground">Employee share</p>
          <p className="text-base font-semibold text-foreground">{idr(row.employee)}</p>
        </div>
      </div>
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
            <div className="grid gap-4">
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
      cell: (r) => <EmployeeCell employeeId={r.employeeId} sub={entityCode(r.entityId)} />,
      sort: (r) => employeeById(r.employeeId)?.fullName,
      csv: (r) => employeeById(r.employeeId)?.fullName,
      className: "min-w-[13rem]",
    },
    {
      key: "period",
      header: "Period",
      cell: (r) => (
        <span className="whitespace-nowrap">
          {fmtMonth(r.periodFrom)} to {fmtMonth(r.periodTo)}
        </span>
      ),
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
    {
      key: "neto",
      header: "Net income",
      align: "right",
      className: "whitespace-nowrap",
      cell: (r) => idr(r.neto),
      sort: (r) => r.neto,
      hideOnMobile: true,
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
      cell: (r) => (
        <Button variant="ghost" size="sm" asChild>
          <a href={r.pdfPath} onClick={(e) => e.stopPropagation()}>
            <FileText /> PDF
          </a>
        </Button>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-2xl text-sm text-muted-foreground">
          Bukti potong 1721-A1 for every employee paid during the year. Employees receive their form
          by the end of January for their SPT Tahunan.
        </p>
        <Select value={year} onValueChange={setYear}>
          <SelectTrigger className="w-32" aria-label="Tax year">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={String(lastYear)}>{lastYear}</SelectItem>
          </SelectContent>
        </Select>
      </div>
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Metric
          label="Forms"
          icon={FileText}
          value={rows ? num(rows.length) : "-"}
          foot={`Tax year ${year}`}
        />
        <Metric label="Gross income" value={idrShort(totals.gross)} foot="All forms" />
        <Metric
          label="PPh 21 due"
          value={idrShort(totals.tax)}
          foot="Annual Pasal 17 calculation"
        />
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
            exportName={`1721-a1-${year}`}
            emptyTitle="No forms for this year"
          />
        </Panel>
      )}
    </div>
  );
}

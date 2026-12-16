/**
 * The Bank Transfer tab of a payroll or THR run (hidden by
 * SHOW_BANK_TRANSFER_TAB). Salaries go out through KlikBCA Bisnis Multi
 * Payroll from the company's own BCA account: HR downloads the transfer list
 * here as Excel, turns it into BCA's upload file with BCA's converter and
 * checksum apps, the approver authorises it in KlikBCA Bisnis, and HR marks
 * the run paid once BCA shows the transfers succeeded.
 */
import type { ReactNode } from "react";
import { Check, CheckCircle2, Download } from "lucide-react";
import { Panel } from "@/components/app/page";
import { Button } from "@/components/ui/button";
import type { TransferFile } from "@/lib/api/payroll";
import { fmtDate, fmtDateTime, idr, num } from "@/lib/format";
import { cn } from "@/lib/utils";
import { titleCase } from "@/lib/title-case";

export function BcaTransferTab({
  file,
  approved,
  paid,
  paidAt,
  downloadedAt,
  downloading,
  onDownload,
  onMarkPaid,
}: {
  /** The file as it would download now (a preview; downloading logs it). */
  file?: TransferFile;
  approved: boolean;
  paid: boolean;
  paidAt?: string | null;
  downloadedAt: string | null;
  downloading: boolean;
  onDownload: () => void;
  onMarkPaid: () => void;
}) {
  const ready = approved || paid;
  const [head, ...body] = file?.sheet.rows ?? [];
  const steps: { title: string; body: ReactNode; action?: ReactNode; done?: boolean }[] = [
    {
      title: "Download the transfer list",
      body: file
        ? `${num(file.count)} transfers, ${idr(file.total)}, effective ${fmtDate(file.effectiveDate)}.`
        : "One row per employee, paid into their BCA account.",
      done: !!downloadedAt,
      action: ready ? (
        <Button size="sm" variant="outline" onClick={onDownload} disabled={downloading}>
          <Download /> {downloading ? "Preparing" : "Download Excel"}
        </Button>
      ) : null,
    },
    {
      title: "Convert it in BCA's converter",
      body: "Open it in Multi Auto Transaksi as Multi Payroll, enter the details on the right, and export the upload file.",
      done: paid,
    },
    {
      title: "Make the checksum",
      body: "Run the upload file through BCA's checksum application. It proves the file hasn't been changed.",
      done: paid,
    },
    {
      title: "Upload both files in KlikBCA Bisnis",
      body: "Multi Transaction › File Upload › Multi Payroll.",
      done: paid,
    },
    {
      title: "Authorise with KeyBCA",
      body: "The company's approver checks the record count and total, then authorises the batch with their KeyBCA token. BCA moves the money on the effective date.",
      done: paid,
    },
    {
      title: "Mark the run as paid",
      body: paid
        ? `Paid ${paidAt ? fmtDateTime(paidAt) : ""}. Payslips are in the employee app.`
        : "Once Status Transaksi shows every transfer succeeded. Employees then get their slip in the app.",
      done: paid,
      action:
        approved && !paid ? (
          <Button size="sm" onClick={onMarkPaid}>
            <CheckCircle2 /> Mark as Paid
          </Button>
        ) : null,
    },
  ];

  return (
    <div className="space-y-6">
      <div className="grid gap-6 lg:grid-cols-3">
        <Panel
          title="Pay through KlikBCA Bisnis"
          description={
            ready
              ? "From the company's own BCA account. Nothing goes through a payment provider."
              : "Available once every approver has approved the run."
          }
          className="lg:col-span-2"
        >
          <ol className="space-y-4">
            {steps.map((st, i) => (
              <li key={st.title} className="flex gap-3.5">
                <span
                  className={cn(
                    "flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold tabular",
                    st.done
                      ? "bg-success-soft text-success"
                      : ready
                        ? "bg-magenta-soft text-primary"
                        : "bg-muted text-muted-foreground",
                  )}
                >
                  {st.done ? <Check className="h-3.5 w-3.5" /> : i + 1}
                </span>
                <div className="min-w-0 flex-1">
                  <p className={cn("text-sm font-medium", !ready && "text-muted-foreground")}>
                    {st.title}
                  </p>
                  <p className="text-[13px] text-muted-foreground">{st.body}</p>
                </div>
                {st.action ? <div className="shrink-0">{st.action}</div> : null}
              </li>
            ))}
          </ol>
        </Panel>

        <Panel title="For the converter" description="Transfer Info, typed in once per file">
          <dl className="space-y-2.5 text-sm">
            <Row label="Company account" value={file?.from.account ?? "-"} mono />
            <Row label="Corporate ID" value={file?.from.corporateId ?? "-"} mono />
            <Row label="Company code" value={file?.from.companyCode ?? "-"} mono />
            <Row label="Effective date" value={file ? fmtDate(file.effectiveDate) : "-"} />
            <Row label="Remarks" value={file?.remarks ?? "-"} mono />
            <Row label="Transfers" value={file ? num(file.count) : "-"} />
            <Row label="Total" value={file ? idr(file.total) : "-"} strong />
            <Row
              label="Last downloaded"
              value={downloadedAt ? fmtDateTime(downloadedAt) : "Not yet"}
            />
          </dl>
        </Panel>
      </div>

      <Panel
        title="File preview"
        description={file ? `${file.filename}: one row per employee.` : undefined}
        bodyClassName="p-0"
      >
        {head && body.length ? (
          <div className="overflow-x-auto">
            <table className="w-full text-[13px]">
              <thead>
                <tr className="border-b text-left text-muted-foreground">
                  {head.map((h) => (
                    <th key={String(h)} className="px-4 py-2.5 font-medium whitespace-nowrap">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y">
                {body.slice(0, 6).map((r) => (
                  <tr key={String(r[0])}>
                    {r.map((v, i) => (
                      <td key={i} className="px-4 py-2 whitespace-nowrap tabular">
                        {typeof v === "number" && i > 0 ? num(v) : v}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
            {body.length > 6 ? (
              <p className="border-t px-4 py-2.5 text-[13px] text-muted-foreground">
                {`… ${num(body.length - 6)} more rows`}
              </p>
            ) : null}
          </div>
        ) : (
          <p className="p-6 text-sm text-muted-foreground">No transfers in this run.</p>
        )}
      </Panel>
    </div>
  );
}

function Row({
  label,
  value,
  mono,
  strong,
}: {
  label: string;
  value: ReactNode;
  mono?: boolean;
  strong?: boolean;
}) {
  return (
    <div className="flex justify-between gap-4">
      <dt className="text-muted-foreground">{titleCase(label)}</dt>
      <dd
        className={cn(
          "text-right text-foreground",
          mono && "font-mono text-[13px]",
          strong && "font-medium tabular",
        )}
      >
        {value}
      </dd>
    </div>
  );
}

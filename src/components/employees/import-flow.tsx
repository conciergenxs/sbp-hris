/**
 * Talenta's spreadsheet import, in three steps: download the template, upload
 * the filled file, then check every row before anything is saved. Rows with
 * problems are listed with the reason, so HR fixes the file instead of
 * guessing. A sample file is offered for demos.
 */
import { useRef, useState, type ReactNode } from "react";
import {
  CircleAlert,
  CircleCheck,
  Download,
  FileSpreadsheet,
  Loader2,
  UploadCloud,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Panel } from "@/components/app/page";
import { StatusBadge } from "@/components/app/status-badge";
import { downloadCsv } from "@/components/employees/csv";
import { errorMessage } from "@/components/employees/fields";
import { num } from "@/lib/format";
import { cn } from "@/lib/utils";
import { titleNode } from "@/lib/title-case";

export interface ImportColumn {
  key: string;
  label: string;
  required?: boolean;
  /** Shown under the template list: allowed values or format. */
  hint?: string;
}

export interface CheckedRow<T> {
  line: number;
  values: Record<string, string>;
  errors: string[];
  parsed?: T;
}

/** Splits CSV text into rows, honouring quoted fields. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === "," || ch === ";") {
      row.push(cell);
      cell = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(cell);
      if (row.some((c) => c.trim())) rows.push(row);
      row = [];
      cell = "";
    } else cell += ch;
  }
  row.push(cell);
  if (row.some((c) => c.trim())) rows.push(row);
  return rows;
}

const norm = (s: string) => s.replace(/\*/g, "").trim().toLowerCase();

function toRecords(rows: string[][], columns: ImportColumn[]) {
  const [head, ...body] = rows;
  if (!head) return { records: [], missing: columns.filter((c) => c.required) };
  const index = new Map(head.map((h, i) => [norm(h), i]));
  const missing = columns.filter((c) => c.required && !index.has(norm(c.label)));
  const records = body.map((r) => {
    const v: Record<string, string> = {};
    for (const c of columns) {
      const i = index.get(norm(c.label));
      v[c.key] = i === undefined ? "" : (r[i] ?? "").trim();
    }
    return v;
  });
  return { records, missing };
}

export function ImportFlow<T>({
  templateName,
  columns,
  templateRows,
  sampleRows,
  check,
  previewColumns,
  noun,
  submitLabel,
  onSubmit,
  renderDone,
  templateNote,
  disabled,
  firstStep = 1,
  successMessage,
}: {
  templateName: string;
  columns: ImportColumn[];
  /** Rows written into the template (e.g. the selected employees). Empty means a blank template. */
  templateRows?: () => string[][];
  /** A ready-made file for demos. */
  sampleRows?: string[][];
  check: (
    values: Record<string, string>,
    all: Record<string, string>[],
  ) => {
    errors: string[];
    parsed?: T;
  };
  previewColumns: { key: string; label: string }[];
  noun: [string, string];
  submitLabel: (n: number) => string;
  onSubmit: (items: T[]) => Promise<number>;
  renderDone: (n: number, reset: () => void) => ReactNode;
  templateNote?: ReactNode;
  /** Locks the flow until an earlier step (like picking employees) is done. */
  disabled?: ReactNode;
  /** Number of the first step, when the page has its own steps before these. */
  firstStep?: number;
  /** Toast after saving; defaults to "N employees imported". */
  successMessage?: (n: number) => string;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [drag, setDrag] = useState(false);
  const [file, setFile] = useState<string | null>(null);
  const [rows, setRows] = useState<CheckedRow<T>[] | null>(null);
  const [onlyErrors, setOnlyErrors] = useState(false);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<number | null>(null);

  const word = (n: number) => (n === 1 ? noun[0] : noun[1]);
  const header = columns.map((c) => (c.required ? `${c.label}*` : c.label));

  const load = (name: string, raw: string[][]) => {
    const { records, missing } = toRecords(raw, columns);
    if (missing.length) {
      toast.error(
        `The file is missing ${missing.map((m) => m.label).join(", ")}. Use the template.`,
      );
      return;
    }
    if (!records.length) {
      toast.error("The file has no rows under the header.");
      return;
    }
    setFile(name);
    setRows(
      records.map((v, i) => {
        const res = check(v, records);
        return { line: i + 2, values: v, errors: res.errors, parsed: res.parsed };
      }),
    );
    setOnlyErrors(false);
  };

  const readFile = (f: File | undefined) => {
    if (!f) return;
    if (!/\.csv$/i.test(f.name)) {
      toast.error("Upload the template as a .csv file.");
      return;
    }
    f.text().then((t) => load(f.name, parseCsv(t)));
  };

  const reset = () => {
    setFile(null);
    setRows(null);
    setDone(null);
  };

  if (done !== null) return <>{renderDone(done, reset)}</>;

  const ok = rows?.filter((r) => !r.errors.length) ?? [];
  const bad = rows?.filter((r) => r.errors.length) ?? [];
  const shown = onlyErrors ? bad : (rows ?? []);

  return (
    <div className="space-y-5">
      <Step n={firstStep} title="Download the template" locked={disabled}>
        <p className="text-sm text-muted-foreground">
          Fill one row per {noun[0]}. Columns marked * are required. Keep the header row as it is.
        </p>
        {templateNote}
        <div className="mt-4 flex flex-wrap gap-x-6 gap-y-2 rounded-lg bg-muted/40 px-4 py-3 text-[13px]">
          {columns.map((c) => (
            <span key={c.key} className="whitespace-nowrap">
              <span className="font-medium">{titleNode(c.label)}</span>
              {c.required ? <span className="text-danger">*</span> : null}
              {c.hint ? <span className="text-muted-foreground">: {c.hint}</span> : null}
            </span>
          ))}
        </div>
        <Button
          variant="outline"
          className="mt-4"
          disabled={!!disabled}
          onClick={() => {
            const rows = templateRows?.() ?? [];
            downloadCsv(
              templateName,
              header,
              rows,
              rows.length ? undefined : "Template downloaded",
            );
          }}
        >
          <Download /> Download template
        </Button>
      </Step>

      <Step n={firstStep + 1} title="Upload the filled file" locked={disabled}>
        {file ? (
          <div className="flex items-center gap-3 rounded-lg border px-4 py-3">
            <FileSpreadsheet className="h-5 w-5 text-plum" />
            <span className="min-w-0 flex-1 truncate text-sm font-medium">{file}</span>
            <span className="text-sm text-muted-foreground">
              {num(rows?.length ?? 0)} {rows?.length === 1 ? "row" : "rows"}
            </span>
            <button
              type="button"
              aria-label="Remove file"
              onClick={reset}
              className="rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        ) : (
          <>
            <button
              type="button"
              disabled={!!disabled}
              onClick={() => fileRef.current?.click()}
              onDragOver={(e) => {
                e.preventDefault();
                setDrag(true);
              }}
              onDragLeave={() => setDrag(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDrag(false);
                readFile(e.dataTransfer.files[0]);
              }}
              className={cn(
                "flex w-full cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border border-dashed px-4 py-8 text-center text-sm transition-colors disabled:cursor-not-allowed disabled:opacity-50",
                drag
                  ? "border-primary bg-magenta-soft/50"
                  : "border-border hover:border-primary/40 hover:bg-muted/40",
              )}
            >
              <UploadCloud className="h-6 w-6 text-plum" />
              <span className="font-medium text-foreground">Drop the file here or browse</span>
              <span className="text-xs text-muted-foreground">
                The template as .csv, up to 5 MB
              </span>
            </button>
            <input
              ref={fileRef}
              type="file"
              accept=".csv,text/csv"
              className="hidden"
              onChange={(e) => {
                readFile(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
            {sampleRows && !disabled ? (
              <p className="mt-3 text-sm text-muted-foreground">
                No file at hand?{" "}
                <button
                  type="button"
                  className="font-medium text-primary hover:underline"
                  onClick={() => load(`${templateName}-sample.csv`, [header, ...sampleRows])}
                >
                  Use a Sample File
                </button>
              </p>
            ) : null}
          </>
        )}
      </Step>

      <Step
        n={firstStep + 2}
        title="Check and import"
        locked={rows ? undefined : "Upload a file first."}
      >
        {rows ? (
          <>
            <div className="mb-4 flex flex-wrap items-center gap-3">
              <span className="inline-flex items-center gap-1.5 text-sm">
                <CircleCheck className="h-4 w-4 text-success" />
                <span className="font-medium">{num(ok.length)}</span> ready
              </span>
              {bad.length ? (
                <span className="inline-flex items-center gap-1.5 text-sm">
                  <CircleAlert className="h-4 w-4 text-danger" />
                  <span className="font-medium">{num(bad.length)}</span> need fixing
                </span>
              ) : null}
              {bad.length ? (
                <label className="ml-auto flex items-center gap-2 text-sm text-muted-foreground">
                  <Switch checked={onlyErrors} onCheckedChange={setOnlyErrors} />
                  Show Rows with Problems Only
                </label>
              ) : null}
            </div>
            <div className="overflow-x-auto rounded-lg border">
              <table className="w-full text-sm">
                <thead className="bg-muted/45 text-left text-[13px] text-muted-foreground">
                  <tr>
                    <th className="px-4 py-2.5 font-medium">Row</th>
                    {previewColumns.map((c) => (
                      <th key={c.key} className="whitespace-nowrap px-4 py-2.5 font-medium">
                        {titleNode(c.label)}
                      </th>
                    ))}
                    <th className="min-w-[260px] px-4 py-2.5 font-medium">Check</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {shown.map((r) => (
                    <tr
                      key={r.line}
                      className={cn("align-top", r.errors.length && "bg-danger/[0.04]")}
                    >
                      <td className="px-4 py-3 text-muted-foreground tabular">{r.line}</td>
                      {previewColumns.map((c) => (
                        <td key={c.key} className="max-w-[180px] truncate px-4 py-3">
                          {r.values[c.key] || <span className="text-muted-foreground">-</span>}
                        </td>
                      ))}
                      <td className="px-4 py-3">
                        {r.errors.length ? (
                          <ul className="space-y-0.5 text-[13px] text-danger">
                            {r.errors.map((e) => (
                              <li key={e}>{e}</li>
                            ))}
                          </ul>
                        ) : (
                          <StatusBadge tone="success">Ready</StatusBadge>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="mt-4 flex flex-wrap items-center justify-end gap-3">
              {bad.length ? (
                <p className="mr-auto text-sm text-muted-foreground">
                  Rows that need fixing are skipped. Fix them in the file and upload it again.
                </p>
              ) : null}
              <Button variant="outline" onClick={reset}>
                Upload another file
              </Button>
              <Button
                disabled={!ok.length || busy}
                onClick={async () => {
                  setBusy(true);
                  try {
                    const n = await onSubmit(ok.map((r) => r.parsed as T));
                    setDone(n);
                    toast.success(successMessage?.(n) ?? `${num(n)} ${word(n)} imported`);
                  } catch (e) {
                    toast.error(errorMessage(e));
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                {busy ? <Loader2 className="animate-spin" /> : null}
                {submitLabel(ok.length)}
              </Button>
            </div>
          </>
        ) : null}
      </Step>
    </div>
  );
}

export function Step({
  n,
  title,
  locked,
  action,
  children,
}: {
  n: number;
  title: string;
  /** Text shown instead of the content while an earlier step is unfinished. */
  locked?: ReactNode;
  action?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <Panel className={cn(locked && "opacity-70")}>
      <div className="flex items-start gap-4">
        <span
          className={cn(
            "flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-sm font-semibold",
            locked ? "bg-muted text-muted-foreground" : "bg-magenta-soft text-primary",
          )}
        >
          {n}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex min-h-7 flex-wrap items-center justify-between gap-2">
            <h2 className="font-semibold">{titleNode(title)}</h2>
            {action}
          </div>
          <div className="mt-2">
            {locked ? <p className="text-sm text-muted-foreground">{locked}</p> : children}
          </div>
        </div>
      </div>
    </Panel>
  );
}

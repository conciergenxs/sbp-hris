/**
 * Employee directory › Import/export prorate (Talenta). One form: pick the
 * employees, download a template already filled with them, change their
 * prorate type, upload it back, check, submit. Each employee's current
 * setting stays visible on their payroll info.
 */
import { useMemo, useRef, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  CircleAlert,
  CircleCheck,
  Download,
  FileSpreadsheet,
  Loader2,
  UploadCloud,
  UserPlus,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Panel } from "@/components/app/page";
import { StatusBadge } from "@/components/app/status-badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { DirectoryHeader } from "@/components/employees/directory-nav";
import { EmployeeMultiPicker } from "@/components/employees/employee-multi-picker";
import { parseCsv } from "@/components/employees/import-flow";
import { downloadCsv } from "@/components/employees/csv";
import { errorMessage } from "@/components/employees/fields";
import { useMutation } from "@/lib/use-api";
import { useScope } from "@/lib/session";
import {
  isCustomProrate,
  PRORATE_TYPES,
  prorateLabel,
  prorateOf,
  updateProrate,
  type ProrateUpdate,
} from "@/lib/api/employees-prorate";
import { employeeById, employees } from "@/mocks/data/employees";
import { num } from "@/lib/format";
import { cn } from "@/lib/utils";
import { titleNode } from "@/lib/title-case";

export const Route = createFileRoute("/_app/employees/prorate")({
  component: Page,
});

const TEMPLATE = "Template_Prorate_Setting";
const HEADER = [
  "Employee ID*",
  "Employee name",
  "Current prorate",
  "New prorate type*",
  "Custom days",
];

const typeByText = (t: string) =>
  PRORATE_TYPES.find((p) => p.toLowerCase() === t.trim().toLowerCase().replace(/\s+/g, " "));

interface Checked {
  line: number;
  id: string;
  name: string;
  current: string;
  type: string;
  days: string;
  errors: string[];
  parsed?: ProrateUpdate;
}

function Section({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: React.ReactNode;
}) {
  return (
    <section>
      <h2 className="text-[1.0625rem] font-semibold">{titleNode(title)}</h2>
      {description ? <p className="mt-0.5 text-sm text-muted-foreground">{description}</p> : null}
      <div className="mt-3">{children}</div>
    </section>
  );
}

function Page() {
  const scope = useScope();
  const save = useMutation(updateProrate);
  const fileRef = useRef<HTMLInputElement>(null);
  const [picked, setPicked] = useState<string[]>([]);
  const [all, setAll] = useState(false);
  const [picking, setPicking] = useState(false);
  const [file, setFile] = useState<string | null>(null);
  const [rows, setRows] = useState<Checked[] | null>(null);
  const [drag, setDrag] = useState(false);
  const [done, setDone] = useState<number | null>(null);

  const everyone = useMemo(
    () => employees.filter((e) => e.active && scope.visibleEmployee(e)),
    [scope],
  );
  const ids = all ? everyone.map((e) => e.id) : picked;
  const people = ids.map((id) => employeeById(id)!).filter(Boolean);

  const check = (raw: string[][], name: string) => {
    const [head, ...body] = raw;
    const norm = (s: string) => s.replace(/\*/g, "").trim().toLowerCase();
    const col = (label: string) => head?.findIndex((h) => norm(h) === norm(label)) ?? -1;
    const at = {
      id: col("Employee ID"),
      name: col("Employee name"),
      current: col("Current prorate"),
      type: col("New prorate type"),
      days: col("Custom days"),
    };
    if (at.id < 0 || at.type < 0) {
      toast.error("The file is missing Employee ID or New prorate type. Use the template.");
      return;
    }
    if (!body.length) {
      toast.error("The file has no rows under the header.");
      return;
    }
    const get = (r: string[], i: number) => (i < 0 ? "" : (r[i] ?? "").trim());
    const idsInFile = body.map((r) => get(r, at.id));
    setFile(name);
    setRows(
      body.map((r, i) => {
        const v = {
          id: get(r, at.id),
          name: get(r, at.name),
          current: get(r, at.current),
          type: get(r, at.type),
          days: get(r, at.days),
        };
        const errors: string[] = [];
        const e = employees.find((x) => x.employeeId === v.id);
        if (!v.id) errors.push("Employee ID is empty.");
        else if (!e || !scope.visibleEmployee(e)) errors.push("No employee has this ID.");
        else if (!e.active) errors.push(`${e.fullName} has resigned.`);
        if (v.id && idsInFile.filter((x) => x === v.id).length > 1)
          errors.push("This employee is in the file more than once.");
        const type = typeByText(v.type);
        if (!v.type) errors.push("New prorate type is empty.");
        else if (!type) errors.push(`"${v.type}" isn't a prorate type.`);
        let days: number | null = null;
        if (type && isCustomProrate(type)) {
          days = Number(v.days);
          if (!v.days) errors.push("A custom prorate needs the number of days.");
          else if (!Number.isInteger(days) || days < 1 || days > 31)
            errors.push("Custom days must be a whole number from 1 to 31.");
        }
        return {
          line: i + 2,
          ...v,
          name: v.name || e?.fullName || "",
          errors,
          parsed: e && type && !errors.length ? { employeeId: e.id, type, days } : undefined,
        };
      }),
    );
  };

  const readFile = (f: File | undefined) => {
    if (!f) return;
    if (!/\.csv$/i.test(f.name)) {
      toast.error("Upload the template as a .csv file.");
      return;
    }
    f.text().then((t) => check(parseCsv(t), f.name));
  };

  const templateRows = () =>
    people.map((e) => {
      const s = prorateOf(e);
      return [e.employeeId, e.fullName, prorateLabel(s), s.type, s.days ? String(s.days) : ""];
    });
  // Demo file: realistic changes for the first people, with one mistake to show the check.
  const sample = () =>
    people.slice(0, 6).map((e, i) => {
      const s = prorateOf(e);
      const base = [e.employeeId, e.fullName, prorateLabel(s)];
      if (i === 2) return [...base, "Custom on working day", ""];
      if (i % 3 === 1)
        return s.type === "Custom on calendar day"
          ? [...base, "Based on calendar day", ""]
          : [...base, "Custom on calendar day", "30"];
      return [
        ...base,
        s.type === "Based on calendar day" ? "Based on working day" : "Based on calendar day",
        "",
      ];
    });

  const reset = () => {
    setFile(null);
    setRows(null);
    setDone(null);
  };
  const ok = rows?.filter((r) => r.parsed) ?? [];
  const bad = rows?.filter((r) => !r.parsed) ?? [];

  return (
    <div>
      <DirectoryHeader />

      <Panel>
        {done !== null ? (
          <div className="mx-auto flex max-w-[720px] flex-col items-center py-10 text-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-success/10 text-success">
              <CircleCheck className="h-6 w-6" />
            </span>
            <p className="mt-4 text-lg font-semibold">
              Prorate Updated for {num(done)} {done === 1 ? "employee" : "employees"}
            </p>
            <p className="mt-1 max-w-md text-sm text-muted-foreground">
              The new setting shows on each employee&apos;s payroll info and applies from the next
              payroll run. Payroll already paid is not recalculated.
            </p>
            <div className="mt-5 flex gap-2">
              <Button
                variant="outline"
                onClick={() => {
                  setPicked([]);
                  setAll(false);
                  reset();
                }}
              >
                Update more
              </Button>
              <Button asChild>
                <Link to="/employees">Back to employee list</Link>
              </Button>
            </div>
          </div>
        ) : (
          <div className="mx-auto max-w-[720px] space-y-8 py-4">
            <Section
              title="Select employee"
              description="Choose the employees whose prorate needs updating."
            >
              <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
                <Button variant="outline" disabled={all} onClick={() => setPicking(true)}>
                  <UserPlus /> {picked.length && !all ? "Change selection" : "Select employee"}
                </Button>
                <label className="flex cursor-pointer items-center gap-2.5 text-sm">
                  <Checkbox
                    checked={all}
                    onCheckedChange={(v) => {
                      setAll(!!v);
                      reset();
                    }}
                  />
                  Select All Employees ({num(everyone.length)})
                </label>
              </div>
              {people.length && !all ? (
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  {people.slice(0, 8).map((e) => (
                    <span
                      key={e.id}
                      className="rounded-full border bg-muted/40 px-2.5 py-1 text-[13px] font-medium"
                    >
                      {e.fullName}
                    </span>
                  ))}
                  {people.length > 8 ? (
                    <span className="text-[13px] text-muted-foreground">
                      and {num(people.length - 8)} more
                    </span>
                  ) : null}
                </div>
              ) : null}
            </Section>

            <Section
              title="Download and complete the template"
              description="The template lists the employees you chose. Fill in their new prorate type."
            >
              <button
                type="button"
                disabled={!people.length}
                onClick={() => downloadCsv(TEMPLATE, HEADER, templateRows(), "Template downloaded")}
                className="group flex w-full items-center gap-4 rounded-lg border bg-muted/40 px-5 py-4 text-left transition-colors hover:border-primary/30 hover:bg-magenta-soft/40 disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:border-border disabled:hover:bg-muted/40"
              >
                <FileSpreadsheet className="h-7 w-7 shrink-0 text-success" />
                <span className="min-w-0 flex-1">
                  <span className="block font-medium">{TEMPLATE}.csv</span>
                  <span className="block text-[13px] text-muted-foreground">
                    {people.length
                      ? `${num(people.length)} ${people.length === 1 ? "employee" : "employees"}`
                      : "Select employees first"}
                  </span>
                </span>
                <Download className="h-5 w-5 text-muted-foreground group-hover:text-primary" />
              </button>
            </Section>

            <Section title="Few tips">
              <ul className="list-disc space-y-1.5 pl-5 text-sm text-muted-foreground">
                <li>Keep the Employee ID as it is. It&apos;s how each row is matched.</li>
                <li>New prorate type is one of: {PRORATE_TYPES.join(", ")}.</li>
                <li>The two custom types also need Custom days, a whole number from 1 to 31.</li>
                <li>
                  Rows you don&apos;t change can stay in the file. They keep today&apos;s setting.
                </li>
              </ul>
            </Section>

            <Section title="Upload spreadsheet">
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
                    disabled={!people.length}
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
                      "flex w-full cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border border-dashed px-4 py-7 text-center text-sm transition-colors disabled:cursor-not-allowed disabled:opacity-50",
                      drag
                        ? "border-primary bg-magenta-soft/50"
                        : "border-border hover:border-primary/40 hover:bg-muted/40",
                    )}
                  >
                    <UploadCloud className="h-6 w-6 text-plum" />
                    <span className="font-medium text-foreground">
                      Drop the file here or browse
                    </span>
                    <span className="text-xs text-muted-foreground">
                      The completed template as .csv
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
                  {people.length ? (
                    <p className="mt-3 text-sm text-muted-foreground">
                      No file at hand?{" "}
                      <button
                        type="button"
                        className="font-medium text-primary hover:underline"
                        onClick={() => check([HEADER, ...sample()], `${TEMPLATE}-sample.csv`)}
                      >
                        Use a Sample File
                      </button>
                    </p>
                  ) : null}
                </>
              )}

              {rows ? (
                <div className="mt-4">
                  <div className="mb-3 flex flex-wrap items-center gap-4 text-sm">
                    <span className="inline-flex items-center gap-1.5">
                      <CircleCheck className="h-4 w-4 text-success" />
                      <span className="font-medium">{num(ok.length)}</span> ready
                    </span>
                    {bad.length ? (
                      <span className="inline-flex items-center gap-1.5">
                        <CircleAlert className="h-4 w-4 text-danger" />
                        <span className="font-medium">{num(bad.length)}</span> need fixing, skipped
                      </span>
                    ) : null}
                  </div>
                  <div className="max-h-[360px] overflow-auto rounded-lg border">
                    <table className="w-full text-sm">
                      <thead className="sticky top-0 bg-[#f8f5f8] text-left text-[13px] text-muted-foreground">
                        <tr>
                          <th className="px-4 py-2.5 font-medium">Employee</th>
                          <th className="px-4 py-2.5 font-medium">New Prorate</th>
                          <th className="px-4 py-2.5 font-medium">Check</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y">
                        {rows.map((r) => (
                          <tr
                            key={r.line}
                            className={cn("align-top", !r.parsed && "bg-danger/[0.04]")}
                          >
                            <td className="px-4 py-3">
                              <span className="block font-medium">{r.name || "-"}</span>
                              <span className="block text-[13px] text-muted-foreground">
                                {r.id || "No ID"}, row {r.line}
                              </span>
                            </td>
                            <td className="px-4 py-3">
                              <span className="block">{r.type || "-"}</span>
                              {r.days ? (
                                <span className="block text-[13px] text-muted-foreground">
                                  {r.days} days
                                </span>
                              ) : null}
                            </td>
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
                </div>
              ) : null}
            </Section>

            <div className="flex justify-end gap-2 border-t pt-5">
              <Button variant="ghost" asChild>
                <Link to="/employees">Cancel</Link>
              </Button>
              <Button
                disabled={!ok.length || save.pending}
                onClick={async () => {
                  try {
                    const n = await save.run(ok.map((r) => r.parsed!));
                    toast.success(`Prorate updated for ${n} ${n === 1 ? "employee" : "employees"}`);
                    setDone(n);
                  } catch (e) {
                    toast.error(errorMessage(e));
                  }
                }}
              >
                {save.pending ? <Loader2 className="animate-spin" /> : null}
                {ok.length ? `Submit ${num(ok.length)}` : "Submit"}
              </Button>
            </div>
          </div>
        )}
      </Panel>

      <EmployeeMultiPicker
        open={picking}
        onOpenChange={setPicking}
        value={picked}
        onChange={(v) => {
          setPicked(v);
          reset();
        }}
        title="Select employees for prorate"
      />
    </div>
  );
}

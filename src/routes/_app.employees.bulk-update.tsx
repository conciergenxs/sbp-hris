/**
 * Bulk update data (Talenta: Employee directory › Bulk update data). Pick the
 * employees and one kind of data, export what's on file, edit it in a
 * spreadsheet and upload it back. Every row shows exactly what will change
 * before anything is saved.
 */
import { useMemo, useRef, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  ArrowRight,
  CircleAlert,
  CircleCheck,
  Download,
  FileSpreadsheet,
  Loader2,
  UploadCloud,
  UsersRound,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { PageHeader, Panel, TAB_LIST, tabItem } from "@/components/app/page";
import { PersonAvatar } from "@/components/app/person";
import { StatusBadge } from "@/components/app/status-badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Switch } from "@/components/ui/switch";
import { EmployeeMultiPicker } from "@/components/employees/employee-multi-picker";
import { parseCsv, Step } from "@/components/employees/import-flow";
import { downloadCsv } from "@/components/employees/csv";
import { errorMessage } from "@/components/employees/fields";
import {
  applyBulkUpdate,
  BULK_CATEGORIES,
  bulkExport,
  checkValue,
  currentValues,
  type BulkCategory,
  type BulkChange,
} from "@/lib/api/employees-bulk";
import { useMutation } from "@/lib/use-api";
import { useScope } from "@/lib/session";
import { employees, type Employee } from "@/mocks/data/employees";
import { num } from "@/lib/format";
import { cn } from "@/lib/utils";
import { titleNode } from "@/lib/title-case";

export const Route = createFileRoute("/_app/employees/bulk-update")({
  component: Page,
});

const CATEGORY_ORDER: BulkCategory[] = [
  "general",
  "emergency",
  "family",
  "education",
  "experience",
];
const PROFILE_TAB: Record<BulkCategory, string> = {
  general: "personal",
  emergency: "personal",
  family: "family-education",
  education: "family-education",
  experience: "family-education",
};

type Checked = {
  line: number;
  employee?: Employee;
  employeeIdText: string;
  recordId: string | null;
  recordLabel: string | null;
  state: "change" | "same" | "error";
  changes: { key: string; label: string; before: string; after: string }[];
  errors: string[];
};

const norm = (s: string) => s.replace(/\*/g, "").trim().toLowerCase();
const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

function Page() {
  const scope = useScope();
  const pool = useMemo(
    () => employees.filter((e) => e.active && scope.visibleEmployee(e)),
    [scope],
  );
  const [ids, setIds] = useState<string[]>([]);
  const [allSelected, setAllSelected] = useState(false);
  const [picking, setPicking] = useState(false);
  const [category, setCategory] = useState<BulkCategory | null>(null);
  const [exported, setExported] = useState(false);
  const [onlySome, setOnlySome] = useState(false);
  const [fields, setFields] = useState<Set<string>>(new Set());
  const [file, setFile] = useState<{ name: string; rows: string[][] } | null>(null);
  const [onlyProblems, setOnlyProblems] = useState(false);
  const [done, setDone] = useState<{ n: number; people: Employee[] } | null>(null);
  const apply = useMutation(applyBulkUpdate);

  const selectedIds = allSelected ? pool.map((e) => e.id) : ids;
  const selected = useMemo(() => {
    const set = new Set(selectedIds);
    return pool.filter((e) => set.has(e.id));
  }, [selectedIds, pool]);
  const cat = category ? BULK_CATEGORIES[category] : null;
  const activeFields = useMemo(
    () => (cat ? cat.fields.filter((f) => !onlySome || fields.has(f.key)) : []),
    [cat, onlySome, fields],
  );

  const chooseCategory = (c: BulkCategory) => {
    setCategory(c);
    setFields(new Set(BULK_CATEGORIES[c].fields.map((f) => f.key)));
    setOnlySome(false);
    setExported(false);
    setFile(null);
  };

  const exportFile = () => {
    if (!category) return;
    const { header, rows } = bulkExport(
      category,
      selected.map((e) => e.id),
    );
    downloadCsv(`bulk-update-${category}`, header, rows);
    setExported(true);
  };

  const checked = useMemo<Checked[] | null>(() => {
    if (!file || !category || !cat) return null;
    const [head, ...body] = file.rows;
    const index = new Map(head.map((h, i) => [norm(h), i]));
    const get = (r: string[], label: string) => {
      const i = index.get(norm(label));
      return i === undefined ? undefined : (r[i] ?? "").trim();
    };
    const pickedSet = new Set(selected.map((e) => e.id));
    const seen = { email: new Map<string, number>(), nik: new Map<string, number>() };
    return body.map((r, i): Checked => {
      const line = i + 2;
      const idText = get(r, "Employee ID") ?? "";
      const errors: string[] = [];
      const e = employees.find((x) => same(x.employeeId, idText));
      if (!idText) errors.push("Employee ID is empty.");
      else if (!e) errors.push(`No employee has the ID ${idText}.`);
      else if (!pickedSet.has(e.id))
        errors.push(`${e.fullName} isn't one of the employees you picked.`);
      const recordId = cat.multi ? get(r, "Record ID") || null : null;
      let before = e ? currentValues(category, e.id, recordId ?? undefined) : undefined;
      if (e && recordId && !before)
        errors.push(`Record ${recordId} doesn't belong to ${e.fullName}.`);
      const isNew = cat.multi && !recordId;
      if (isNew) before = Object.fromEntries(cat.fields.map((f) => [f.key, ""]));
      const changes: Checked["changes"] = [];
      for (const f of activeFields) {
        const after = get(r, f.label);
        if (after === undefined) continue;
        const was = before?.[f.key] ?? "";
        if (same(after, was) && !(isNew && after)) continue;
        if (!after && f.required && !isNew) {
          errors.push(`${f.label} can't be emptied.`);
          continue;
        }
        const problem = checkValue(category, f.key, after);
        if (problem) errors.push(problem);
        if (after || was) changes.push({ key: f.key, label: f.label, before: was, after });
      }
      if (isNew && changes.length) {
        const missing = cat.fields.filter(
          (f) => f.required && !changes.some((c) => c.key === f.key && c.after),
        );
        if (missing.length)
          errors.push(
            `A new record needs ${missing.map((m) => m.label.toLowerCase()).join(", ")}.`,
          );
      }
      for (const k of ["email", "nik"] as const) {
        const c = changes.find((x) => x.key === k);
        if (!c || category !== "general") continue;
        const prev = seen[k].get(c.after);
        if (prev) errors.push(`${c.label} ${c.after} is also on row ${prev}.`);
        else seen[k].set(c.after, line);
        const clash = employees.find(
          (x) => x.id !== e?.id && (k === "email" ? same(x.email, c.after) : x.nik === c.after),
        );
        if (clash) errors.push(`${c.label} ${c.after} already belongs to ${clash.fullName}.`);
      }
      const recordLabel = cat.multi
        ? recordId
          ? (before?.name ?? before?.institution ?? before?.company ?? recordId)
          : changes.length
            ? "New record"
            : "No records on file"
        : null;
      return {
        line,
        employee: e,
        employeeIdText: idText,
        recordId,
        recordLabel,
        state: errors.length ? "error" : changes.length ? "change" : "same",
        changes,
        errors,
      };
    });
  }, [file, category, cat, selected, activeFields]);

  const toApply = checked?.filter((c) => c.state === "change") ?? [];
  const problems = checked?.filter((c) => c.state === "error") ?? [];
  const unchanged = checked?.filter((c) => c.state === "same") ?? [];

  const load = (name: string, rows: string[][]) => {
    if (!category || !cat) return;
    const head = rows[0]?.map(norm) ?? [];
    if (!head.includes("employee id")) {
      toast.error("The file has no Employee ID column. Start from the exported file.");
      return;
    }
    if (!cat.fields.some((f) => head.includes(norm(f.label)))) {
      toast.error(`This file doesn't have ${cat.label.toLowerCase()} columns. Export it again.`);
      return;
    }
    if (rows.length < 2) {
      toast.error("The file has no rows under the header.");
      return;
    }
    setFile({ name, rows });
    setOnlyProblems(false);
  };

  const useSample = () => {
    if (!category) return;
    const { header, rows } = bulkExport(
      category,
      selected.map((e) => e.id),
    );
    load(`bulk-update-${category}-edited.csv`, [header, ...sampleEdits(category, header, rows)]);
  };

  const reset = () => {
    setIds([]);
    setAllSelected(false);
    setCategory(null);
    setExported(false);
    setFile(null);
    setDone(null);
  };

  const header = (
    <PageHeader
      title="Bulk update data"
      description="Change one kind of data for many employees at once through a spreadsheet."
      breadcrumb={[
        { label: "Employee directory", to: "/employees" },
        { label: "Bulk update data" },
      ]}
    />
  );

  if (done && category) {
    return (
      <div className="mx-auto max-w-5xl">
        {titleNode(header)}
        <Panel>
          <div className="flex items-start gap-4">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-success/10 text-success">
              <CircleCheck className="h-5 w-5" />
            </span>
            <div className="min-w-0 flex-1">
              <h2 className="text-lg font-semibold">
                {BULK_CATEGORIES[category].label} updated for {num(done.people.length)}{" "}
                {done.people.length === 1 ? "employee" : "employees"}
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">
                {num(done.n)} {done.n === 1 ? "row was" : "rows were"} saved. The changes show on
                each profile right away.
              </p>
            </div>
          </div>
          <ul className="mt-5 divide-y rounded-lg border">
            {done.people.map((e) => (
              <li key={e.id} className="flex items-center gap-3 px-4 py-3">
                <PersonAvatar id={e.id} name={e.fullName} hue={e.avatarHue} size={30} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">{e.fullName}</span>
                  <span className="block text-[13px] text-muted-foreground">{e.employeeId}</span>
                </span>
                <Link
                  to="/employees/$employeeId"
                  params={{ employeeId: e.id }}
                  search={{ tab: PROFILE_TAB[category] }}
                  className="text-sm font-medium text-primary hover:underline"
                >
                  View profile
                </Link>
              </li>
            ))}
          </ul>
          <div className="mt-5 flex flex-wrap justify-end gap-2">
            <Button variant="outline" onClick={reset}>
              Update more data
            </Button>
            <Button asChild>
              <Link to="/employees">Go to employee directory</Link>
            </Button>
          </div>
        </Panel>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      {titleNode(header)}

      <Step
        n={1}
        title="Select employees"
        action={
          selected.length && !allSelected ? (
            <Button variant="outline" size="sm" onClick={() => setPicking(true)}>
              Change
            </Button>
          ) : null
        }
      >
        <label className="flex w-fit cursor-pointer items-center gap-2.5 text-sm">
          <Checkbox
            checked={allSelected}
            onCheckedChange={(v) => {
              setAllSelected(!!v);
              setFile(null);
            }}
          />
          <span>
            Select all employees{" "}
            <span className="text-muted-foreground">({num(pool.length)} active)</span>
          </span>
        </label>
        {allSelected ? null : selected.length ? (
          <SelectedPeople people={selected} />
        ) : (
          <Button variant="outline" className="mt-4" onClick={() => setPicking(true)}>
            <UsersRound /> Select employees
          </Button>
        )}
      </Step>

      <Step
        n={2}
        title="Choose the data to update"
        locked={selected.length ? undefined : "Select employees first."}
      >
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {CATEGORY_ORDER.map((c) => {
            const on = category === c;
            return (
              <button
                key={c}
                type="button"
                onClick={() => chooseCategory(c)}
                aria-pressed={on}
                className={cn(
                  "flex cursor-pointer items-start gap-3 rounded-lg border px-4 py-3 text-left transition-colors",
                  on
                    ? "border-primary bg-magenta-soft/40 ring-1 ring-primary"
                    : "hover:border-primary/40 hover:bg-muted/40",
                )}
              >
                <span
                  className={cn(
                    "mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border",
                    on ? "border-primary" : "border-muted-foreground/40",
                  )}
                >
                  {on ? <span className="h-2 w-2 rounded-full bg-primary" /> : null}
                </span>
                <span>
                  <span className="block text-sm font-medium">{BULK_CATEGORIES[c].label}</span>
                  <span className="block text-[13px] text-muted-foreground">
                    {BULK_CATEGORIES[c].description}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      </Step>

      <Step
        n={3}
        title="Export the current data"
        locked={selected.length && category ? undefined : "Choose the data to update first."}
      >
        <p className="text-sm text-muted-foreground">
          The file has one row per {cat?.multi ? "record" : "employee"} with what&apos;s on file
          today. Edit the values you want to change and keep Employee ID as it is.
          {cat?.multi
            ? " Record ID marks an existing entry; add a row with a blank Record ID to add a new one."
            : ""}
        </p>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <Button variant="outline" onClick={exportFile}>
            <Download /> Export {cat?.label.toLowerCase()} for {num(selected.length)}{" "}
            {selected.length === 1 ? "employee" : "employees"}
          </Button>
          {exported ? (
            <span className="inline-flex items-center gap-1.5 text-sm text-muted-foreground">
              <CircleCheck className="h-4 w-4 text-success" /> Downloaded
            </span>
          ) : null}
        </div>
      </Step>

      <Step
        n={4}
        title="Upload the edited file"
        locked={selected.length && category ? undefined : "Choose the data to update first."}
      >
        {cat ? (
          <>
            <div className="mb-4 space-y-3">
              <div className={TAB_LIST}>
                {[
                  { v: false, label: "Update all fields" },
                  { v: true, label: "Update only selected fields" },
                ].map((o) => (
                  <button
                    key={o.label}
                    type="button"
                    onClick={() => setOnlySome(o.v)}
                    className={tabItem(onlySome === o.v)}
                  >
                    {titleNode(o.label)}
                  </button>
                ))}
              </div>
              {onlySome ? (
                <div className="flex flex-wrap gap-2">
                  {cat.fields.map((f) => {
                    const on = fields.has(f.key);
                    return (
                      <label
                        key={f.key}
                        className={cn(
                          "flex cursor-pointer items-center gap-2 rounded-full border px-3 py-1 text-[13px] transition-colors",
                          on ? "border-primary/40 bg-magenta-soft/40" : "hover:bg-muted/50",
                        )}
                      >
                        <Checkbox
                          className="h-3.5 w-3.5"
                          checked={on}
                          onCheckedChange={(v) =>
                            setFields((s) => {
                              const n = new Set(s);
                              if (v) n.add(f.key);
                              else n.delete(f.key);
                              return n;
                            })
                          }
                        />
                        {titleNode(f.label)}
                      </label>
                    );
                  })}
                </div>
              ) : (
                <p className="text-[13px] text-muted-foreground">
                  Every column in the file is compared with what&apos;s on file.
                </p>
              )}
            </div>
            {file ? (
              <FileChip
                name={file.name}
                rows={file.rows.length - 1}
                onRemove={() => setFile(null)}
              />
            ) : (
              <DropZone onFile={load} onSample={useSample} />
            )}

            {checked ? (
              <div className="mt-5">
                <div className="mb-3 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
                  <span className="inline-flex items-center gap-1.5">
                    <ArrowRight className="h-4 w-4 text-primary" />
                    <span className="font-medium">{num(toApply.length)}</span> to update
                  </span>
                  <span className="text-muted-foreground">{num(unchanged.length)} no change</span>
                  {problems.length ? (
                    <span className="inline-flex items-center gap-1.5">
                      <CircleAlert className="h-4 w-4 text-danger" />
                      <span className="font-medium">{num(problems.length)}</span> need fixing
                    </span>
                  ) : null}
                  {problems.length ? (
                    <label className="ml-auto flex items-center gap-2 text-muted-foreground">
                      <Switch checked={onlyProblems} onCheckedChange={setOnlyProblems} />
                      Show Rows with Problems Only
                    </label>
                  ) : null}
                </div>
                <ReviewTable
                  rows={[...(onlyProblems ? problems : checked)].sort(
                    (a, b) =>
                      ["error", "change", "same"].indexOf(a.state) -
                        ["error", "change", "same"].indexOf(b.state) || a.line - b.line,
                  )}
                  multi={cat.multi}
                />
                <div className="mt-4 flex flex-wrap items-center justify-end gap-3">
                  {problems.length ? (
                    <p className="mr-auto text-sm text-muted-foreground">
                      Rows that need fixing are skipped.
                    </p>
                  ) : null}
                  <Button variant="outline" onClick={() => setFile(null)}>
                    Upload another file
                  </Button>
                  <Button
                    disabled={!toApply.length || apply.pending}
                    onClick={async () => {
                      const changes: BulkChange[] = toApply.map((c) => ({
                        employeeId: c.employee!.id,
                        recordId: c.recordId,
                        values: Object.fromEntries(c.changes.map((x) => [x.key, x.after])),
                      }));
                      try {
                        const n = await apply.run(category!, changes);
                        const people = [
                          ...new Map(toApply.map((c) => [c.employee!.id, c.employee!])).values(),
                        ];
                        setDone({ n, people });
                        toast.success(`${num(n)} ${n === 1 ? "update" : "updates"} saved`);
                      } catch (e) {
                        toast.error(errorMessage(e));
                      }
                    }}
                  >
                    {apply.pending ? <Loader2 className="animate-spin" /> : null}
                    {toApply.length
                      ? `Apply ${num(toApply.length)} ${toApply.length === 1 ? "update" : "updates"}`
                      : "Nothing to update"}
                  </Button>
                </div>
              </div>
            ) : null}
          </>
        ) : null}
      </Step>

      <EmployeeMultiPicker
        open={picking}
        onOpenChange={setPicking}
        value={ids}
        onChange={(v) => {
          setIds(v);
          setFile(null);
        }}
        title="Select employees to update"
      />
    </div>
  );
}

function SelectedPeople({ people }: { people: Employee[] }) {
  return (
    <div className="mt-4 flex flex-wrap items-center gap-3">
      <div className="flex -space-x-2">
        {people.slice(0, 6).map((e) => (
          <PersonAvatar
            key={e.id}
            name={e.fullName}
            hue={e.avatarHue}
            size={30}
            className="ring-2 ring-card"
          />
        ))}
      </div>
      <p className="text-sm">
        <span className="font-medium">
          {num(people.length)} {people.length === 1 ? "employee" : "employees"}
        </span>
        <span className="text-muted-foreground">
          :{" "}
          {people
            .slice(0, 3)
            .map((e) => e.fullName)
            .join(", ")}
          {people.length > 3 ? ` and ${num(people.length - 3)} more` : ""}
        </span>
      </p>
    </div>
  );
}

function ReviewTable({ rows, multi }: { rows: Checked[]; multi: boolean }) {
  return (
    <div className="overflow-x-auto rounded-lg border">
      <table className="w-full text-sm">
        <thead className="bg-muted/45 text-left text-[13px] text-muted-foreground">
          <tr>
            <th className="w-14 px-4 py-2.5 font-medium">Row</th>
            <th className="px-4 py-2.5 font-medium">Employee</th>
            {multi ? <th className="px-4 py-2.5 font-medium">Record</th> : null}
            <th className="px-4 py-2.5 font-medium">What Changes</th>
          </tr>
        </thead>
        <tbody className="divide-y">
          {rows.map((r) => (
            <tr key={r.line} className={cn("align-top", r.state === "error" && "bg-danger/[0.04]")}>
              <td className="px-4 py-3 text-muted-foreground tabular">{r.line}</td>
              <td className="px-4 py-3">
                {r.employee ? (
                  <span className="flex items-center gap-2.5">
                    <PersonAvatar
                      id={r.employee.id}
                      name={r.employee.fullName}
                      hue={r.employee.avatarHue}
                      size={26}
                    />
                    <span className="min-w-0">
                      <span className="block truncate font-medium">{r.employee.fullName}</span>
                      <span className="block text-[13px] text-muted-foreground">
                        {r.employee.employeeId}
                      </span>
                    </span>
                  </span>
                ) : (
                  <span className="text-muted-foreground">{r.employeeIdText || "-"}</span>
                )}
              </td>
              {multi ? (
                <td className="px-4 py-3">
                  {r.recordLabel === "New record" ? (
                    <StatusBadge tone="info">New record</StatusBadge>
                  ) : (
                    <StatusBadge tone="neutral">{r.recordLabel ?? "-"}</StatusBadge>
                  )}
                </td>
              ) : null}
              <td className="px-4 py-3">
                {r.state === "error" ? (
                  <ul className="space-y-0.5 text-[13px] text-danger">
                    {r.errors.map((e) => (
                      <li key={e}>{e}</li>
                    ))}
                  </ul>
                ) : r.state === "same" ? (
                  <span className="text-muted-foreground">No change</span>
                ) : (
                  <ul className="space-y-1">
                    {r.changes.map((c) => (
                      <li key={c.key} className="flex flex-wrap items-center gap-x-2 text-[13px]">
                        <span className="w-32 shrink-0 text-muted-foreground">
                          {titleNode(c.label)}
                        </span>
                        {c.before ? (
                          <span className="text-muted-foreground line-through decoration-muted-foreground/50">
                            {c.before}
                          </span>
                        ) : null}
                        {c.before ? (
                          <ArrowRight className="h-3.5 w-3.5 text-muted-foreground" />
                        ) : null}
                        <span className="font-medium">{c.after || "(empty)"}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function FileChip({ name, rows, onRemove }: { name: string; rows: number; onRemove: () => void }) {
  return (
    <div className="flex items-center gap-3 rounded-lg border px-4 py-3">
      <FileSpreadsheet className="h-5 w-5 text-plum" />
      <span className="min-w-0 flex-1 truncate text-sm font-medium">{name}</span>
      <span className="text-sm text-muted-foreground">
        {num(rows)} {rows === 1 ? "row" : "rows"}
      </span>
      <button
        type="button"
        aria-label="Remove file"
        onClick={onRemove}
        className="rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}

function DropZone({
  onFile,
  onSample,
}: {
  onFile: (name: string, rows: string[][]) => void;
  onSample: () => void;
}) {
  const ref = useRef<HTMLInputElement>(null);
  const [drag, setDrag] = useState(false);
  const read = (f: File | undefined) => {
    if (!f) return;
    if (!/\.csv$/i.test(f.name)) {
      toast.error("Upload the exported file as .csv.");
      return;
    }
    f.text().then((t) => onFile(f.name, parseCsv(t)));
  };
  return (
    <>
      <button
        type="button"
        onClick={() => ref.current?.click()}
        onDragOver={(e) => {
          e.preventDefault();
          setDrag(true);
        }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDrag(false);
          read(e.dataTransfer.files[0]);
        }}
        className={cn(
          "flex w-full cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border border-dashed px-4 py-8 text-center text-sm transition-colors",
          drag
            ? "border-primary bg-magenta-soft/50"
            : "border-border hover:border-primary/40 hover:bg-muted/40",
        )}
      >
        <UploadCloud className="h-6 w-6 text-plum" />
        <span className="font-medium text-foreground">Drop the edited file here or browse</span>
        <span className="text-xs text-muted-foreground">The exported .csv, up to 5 MB</span>
      </button>
      <input
        ref={ref}
        type="file"
        accept=".csv,text/csv"
        className="hidden"
        onChange={(e) => {
          read(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
      <p className="mt-3 text-sm text-muted-foreground">
        No file at hand?{" "}
        <button
          type="button"
          className="font-medium text-primary hover:underline"
          onClick={onSample}
        >
          Use a Sample of Edits
        </button>
      </p>
    </>
  );
}

/** Edits a real HR person would make to the export, for demos (one with a typo). */
function sampleEdits(category: BulkCategory, header: string[], rows: string[][]): string[][] {
  const col = (label: string) => header.findIndex((h) => norm(h) === norm(label));
  const out = rows.map((r) => [...r]);
  const set = (row: number, label: string, v: string) => {
    if (out[row] && col(label) >= 0) out[row][col(label)] = v;
  };
  const blankRow = (from: string[]) => from.map((v, i) => (i < 2 ? v : ""));
  switch (category) {
    case "general":
      set(0, "Mobile phone", "081377245519");
      set(1, "Address", "Perum Taman Dadap Blok H7 No. 15, Kosambi");
      set(1, "City", "Kabupaten Tangerang");
      set(2, "Marital status", "Married");
      set(3, "Birth date", "14/03/1995");
      break;
    case "emergency":
      set(0, "Contact phone", "081290445871");
      set(1, "Contact name", "Sri Wahyuningsih");
      set(1, "Relation", "Parent");
      set(2, "Contact phone", "0812-3");
      break;
    case "family": {
      const first = out[0];
      if (first) {
        const child = blankRow(first);
        child[col("Name")] = "Alya Putri";
        child[col("Relation")] = "Child";
        child[col("Gender")] = "Female";
        child[col("Birth date")] = "2026-11-18";
        child[col("BPJS covered")] = "Yes";
        out.splice(1, 0, child);
      }
      const spouse = out.findIndex((r) => r[col("Relation")] === "Spouse" && r[col("Record ID")]);
      if (spouse >= 0) out[spouse][col("Occupation")] = "Teacher";
      const last = out[out.length - 1];
      if (last) {
        const bad = blankRow(last);
        bad[col("Name")] = "Rafi";
        bad[col("Relation")] = "Son";
        bad[col("Gender")] = "Male";
        bad[col("Birth date")] = "2025-02-01";
        out.push(bad);
      }
      break;
    }
    case "education": {
      const first = out[0];
      if (first) {
        const rec = blankRow(first);
        rec[col("Level")] = "S1";
        rec[col("Institution")] = "Universitas Terbuka";
        rec[col("Major")] = "Management";
        rec[col("Start year")] = "2022";
        rec[col("End year")] = "2026";
        rec[col("GPA")] = "3.41";
        out.splice(1, 0, rec);
      }
      const withGpa = out.findIndex((r, i) => i > 1 && r[col("Record ID")]);
      if (withGpa >= 0) out[withGpa][col("GPA")] = "3.62";
      const last = out[out.length - 1];
      if (last) {
        const bad = blankRow(last);
        bad[col("Level")] = "Bachelor";
        bad[col("Institution")] = "Politeknik Negeri Jakarta";
        bad[col("Start year")] = "2019";
        bad[col("End year")] = "2022";
        out.push(bad);
      }
      break;
    }
    case "experience": {
      const first = out[0];
      if (first) {
        const rec = blankRow(first);
        rec[col("Company")] = "PT Sinar Mas Aksesoris";
        rec[col("Position")] = "Production Operator";
        rec[col("From")] = "2019-02";
        rec[col("To")] = "2021-08";
        out.splice(1, 0, rec);
      }
      const later = out.findIndex((r, i) => i > 1 && r[col("Record ID")]);
      if (later >= 0) out[later][col("Position")] = "Senior " + out[later][col("Position")];
      const last = out[out.length - 1];
      if (last) {
        const bad = blankRow(last);
        bad[col("Company")] = "CV Maju Jaya";
        bad[col("Position")] = "Admin Gudang";
        bad[col("From")] = "Maret 2018";
        bad[col("To")] = "2020-01";
        out.push(bad);
      }
      break;
    }
  }
  return out;
}

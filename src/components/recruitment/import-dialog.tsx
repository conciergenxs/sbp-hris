import { useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { AlertTriangle, CheckCircle2, Download, FileUp, Loader2, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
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
import { useMutation } from "@/lib/use-api";
import { useSession } from "@/lib/session";
import { cn } from "@/lib/utils";
import { idr } from "@/lib/format";
import { importCandidates, type ImportRow, type JobRow } from "@/lib/api/recruitment";
import { ErrorText, companyCode, siteLabel } from "./shared";

const TEMPLATE = [
  "name,email,phone,city,expected_salary,role",
  "Ayu Lestari,ayu.lestari@gmail.com,+62 812-3456-7781,Cikupa,5800000,Production Operator",
  "Bima Prasetyo,bima.prasetyo@gmail.com,+62 813-2201-4410,Balaraja,6000000,QC Inspector",
].join("\n");

const ALIASES: Record<keyof ImportRow, string[]> = {
  name: ["name", "full name", "full_name", "nama", "candidate"],
  email: ["email", "e-mail", "email address"],
  phone: ["phone", "phone number", "mobile", "whatsapp", "no hp", "telepon"],
  city: ["city", "domicile", "location", "area", "kota"],
  expectedSalary: ["expected_salary", "expected salary", "salary", "expected", "gaji"],
  role: ["role", "position", "applied for", "job", "posisi"],
};

/** Splits one CSV line, honouring double quotes. */
function splitLine(line: string): string[] {
  const out: string[] = [];
  let cur = "";
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]!;
    if (ch === '"') {
      if (quoted && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else quoted = !quoted;
    } else if ((ch === "," || ch === ";") && !quoted) {
      out.push(cur.trim());
      cur = "";
    } else cur += ch;
  }
  out.push(cur.trim());
  return out;
}

interface Parsed {
  rows: (ImportRow & { problem: string | null })[];
  missing: string[];
}

function parseCandidateCsv(text: string): Parsed {
  const lines = text
    .replace(/^\uFEFF/, "")
    .split(/\r?\n/)
    .filter((l) => l.trim());
  if (!lines.length) return { rows: [], missing: ["name", "email"] };
  const head = splitLine(lines[0]!).map((h) => h.toLowerCase());
  const col = (k: keyof ImportRow) => head.findIndex((h) => ALIASES[k].includes(h));
  const idx = Object.fromEntries(
    (Object.keys(ALIASES) as (keyof ImportRow)[]).map((k) => [k, col(k)]),
  ) as Record<keyof ImportRow, number>;
  const missing = (["name", "email"] as const).filter((k) => idx[k] < 0);
  const seen = new Set<string>();
  const rows = lines.slice(1).map((l) => {
    const cells = splitLine(l);
    const get = (k: keyof ImportRow) => (idx[k] >= 0 ? (cells[idx[k]] ?? "") : "");
    const email = get("email").toLowerCase();
    const salary = Number(get("expectedSalary").replace(/[^\d]/g, "")) || 0;
    let problem: string | null = null;
    if (!get("name")) problem = "Name missing";
    else if (!/^\S+@\S+\.\S+$/.test(email)) problem = "Invalid email";
    else if (seen.has(email)) problem = "Duplicate in file";
    seen.add(email);
    return {
      name: get("name"),
      email,
      phone: get("phone"),
      city: get("city"),
      expectedSalary: salary,
      role: get("role"),
      problem,
    };
  });
  return { rows, missing };
}

export function ImportCsvDialog({
  open,
  onOpenChange,
  jobs,
  entityId,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  jobs: JobRow[];
  entityId: string;
}) {
  const session = useSession();
  const inputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<string | null>(null);
  const [parsed, setParsed] = useState<Parsed | null>(null);
  const [target, setTarget] = useState("pool");
  const [err, setErr] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const m = useMutation(importCandidates);
  const open_ = jobs.filter((j) => j.status === "open");
  const valid = useMemo(() => parsed?.rows.filter((r) => !r.problem) ?? [], [parsed]);
  const templateHref = useMemo(
    () => `data:text/csv;charset=utf-8,${encodeURIComponent(TEMPLATE)}`,
    [],
  );

  const reset = () => {
    setFile(null);
    setParsed(null);
    setTarget("pool");
    setErr(null);
  };

  const read = async (f: File | undefined) => {
    if (!f) return;
    setErr(null);
    if (!/\.csv$/i.test(f.name) && f.type !== "text/csv") {
      setErr("Choose a .csv file. Export it from Excel or Google Sheets with File > Download.");
      return;
    }
    const text = await f.text();
    const p = parseCandidateCsv(text);
    if (p.missing.length) {
      setErr(`The file needs a ${p.missing.join(" and ")} column. Use the template as a guide.`);
      return;
    }
    if (!p.rows.length) {
      setErr("The file has a header row but no candidates.");
      return;
    }
    setFile(f.name);
    setParsed(p);
  };

  const submit = async () => {
    if (!parsed || !file) return;
    setErr(null);
    try {
      const r = await m.run(
        { fileName: file, rows: valid, jobId: target === "pool" ? null : target, entityId },
        session.employee.id,
      );
      const job = open_.find((j) => j.id === target);
      toast.success(`${r.imported} candidate${r.imported === 1 ? "" : "s"} imported`, {
        description: job
          ? `Added to ${job.title} at Sourced. AI screening started.${r.skipped ? ` ${r.skipped} skipped.` : ""}`
          : `Added to the talent pool.${r.skipped ? ` ${r.skipped} skipped as duplicates.` : ""}`,
      });
      reset();
      onOpenChange(false);
    } catch (e) {
      setErr((e as Error).message);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        if (!v) reset();
        onOpenChange(v);
      }}
    >
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Import candidates from CSV</DialogTitle>
          <DialogDescription>
            Upload a CSV with a name and email for each candidate. Phone, city, expected salary and
            role are optional.
          </DialogDescription>
        </DialogHeader>

        {!parsed ? (
          <div className="space-y-3">
            <label
              onDragOver={(e) => {
                e.preventDefault();
                setDragOver(true);
              }}
              onDragLeave={() => setDragOver(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragOver(false);
                void read(e.dataTransfer.files[0]);
              }}
              className={cn(
                "flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed px-4 py-10 text-center transition-colors",
                dragOver ? "border-primary bg-magenta-soft/50" : "hover:border-primary/40",
              )}
            >
              <span className="flex h-11 w-11 items-center justify-center rounded-full bg-secondary text-plum">
                <FileUp className="h-5 w-5" />
              </span>
              <span className="text-sm font-medium">Drop a CSV file here, or click to choose</span>
              <span className="text-xs text-muted-foreground">Up to 500 rows, UTF-8</span>
              <input
                ref={inputRef}
                type="file"
                accept=".csv,text/csv"
                className="sr-only"
                aria-label="CSV file"
                onChange={(e) => {
                  void read(e.target.files?.[0]);
                  e.target.value = "";
                }}
              />
            </label>
            <Button variant="link" className="h-auto px-0 text-sm" asChild>
              <a href={templateHref} download="sbp-candidate-import-template.csv">
                <Download /> Download the template
              </a>
            </Button>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-muted/30 px-3 py-2 text-sm">
              <span className="flex min-w-0 items-center gap-2">
                <FileUp className="h-4 w-4 shrink-0 text-plum" />
                <span className="truncate font-medium">{file}</span>
              </span>
              <span className="text-xs text-muted-foreground">
                {valid.length} ready
                {parsed.rows.length - valid.length
                  ? `, ${parsed.rows.length - valid.length} with problems`
                  : ""}
              </span>
              <Button variant="ghost" size="sm" onClick={reset}>
                Choose another file
              </Button>
            </div>
            <div className="max-h-64 overflow-auto rounded-lg border">
              <table className="w-full min-w-[560px] text-sm">
                <thead className="sticky top-0 bg-muted/70 text-xs text-muted-foreground">
                  <tr>
                    <th className="px-3 py-2 text-left font-medium">Name</th>
                    <th className="px-3 py-2 text-left font-medium">Email</th>
                    <th className="px-3 py-2 text-left font-medium">City</th>
                    <th className="whitespace-nowrap px-3 py-2 text-right font-medium">
                      Expected salary
                    </th>
                    <th className="px-3 py-2 text-left font-medium">Check</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {parsed.rows.map((r, i) => (
                    <tr key={i} className={r.problem ? "bg-danger-soft/40" : undefined}>
                      <td className="whitespace-nowrap px-3 py-1.5">{r.name || "-"}</td>
                      <td className="px-3 py-1.5 text-muted-foreground">{r.email || "-"}</td>
                      <td className="px-3 py-1.5">{r.city || "-"}</td>
                      <td className="whitespace-nowrap px-3 py-1.5 text-right tabular">
                        {r.expectedSalary ? idr(r.expectedSalary) : "-"}
                      </td>
                      <td className="px-3 py-1.5">
                        {r.problem ? (
                          <span className="inline-flex items-center gap-1 whitespace-nowrap text-xs text-danger">
                            <AlertTriangle className="h-3.5 w-3.5" /> {r.problem}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-xs text-success">
                            <CheckCircle2 className="h-3.5 w-3.5" /> Ready
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div>
              <Label className="mb-1.5 block">Add them to</Label>
              <Select value={target} onValueChange={setTarget}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="pool">Talent pool, for future openings</SelectItem>
                  {open_.map((j) => (
                    <SelectItem key={j.id} value={j.id}>
                      {j.title}, {companyCode(j.entityId)} {siteLabel(j.branchId)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="mt-1.5 text-xs text-muted-foreground">
                {target === "pool"
                  ? "Profiles go to the talent pool. Add them to a job whenever it fits."
                  : "They join the job at Sourced and the AI scores each one against the requirements."}
              </p>
            </div>
          </div>
        )}
        <ErrorText>{err}</ErrorText>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={!parsed || !valid.length || m.pending}>
            {m.pending ? <Loader2 className="animate-spin" /> : <Upload />} Import{" "}
            {valid.length ? `${valid.length} candidate${valid.length === 1 ? "" : "s"}` : ""}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

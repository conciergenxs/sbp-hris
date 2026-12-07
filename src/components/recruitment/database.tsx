import { useRef, useState } from "react";
import { toast } from "sonner";
import {
  Briefcase,
  Cake,
  FileSpreadsheet,
  FileText,
  Loader2,
  Mail,
  MapPin,
  Phone,
  Tag,
  Upload,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/app/status-badge";
import { invalidate } from "@/lib/use-api";
import { fmtDate, idr, num } from "@/lib/format";
import {
  importCandidateCsv,
  SOURCE_LABEL,
  STAGE_LABEL,
  type DatabaseRow,
  type ImportResult,
  type ImportRowStatus,
} from "@/lib/api/recruitment";
import { CandidatePhoto, FileLink, sourceDetail } from "./shared";

const ROW_STATUS: Record<
  ImportRowStatus,
  { label: string; tone: "success" | "neutral" | "danger" }
> = {
  new: { label: "New", tone: "success" },
  duplicate: { label: "Already imported", tone: "neutral" },
  invalid: { label: "Invalid", tone: "danger" },
};

/** Import CSV: pick a file, review the dry run, then import the new rows. */
export function ImportCsvButton() {
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<ImportResult | null>(null);
  const [reading, setReading] = useState(false);
  const [importing, setImporting] = useState(false);

  const reset = () => {
    setFile(null);
    setPreview(null);
    if (input.current) input.current.value = "";
  };

  const pick = async (f: File | undefined) => {
    if (!f) return;
    setFile(f);
    setReading(true);
    try {
      setPreview(await importCandidateCsv(f, true));
    } catch (e) {
      toast.error("Couldn't read this CSV", { description: (e as Error).message });
      reset();
    } finally {
      setReading(false);
    }
  };

  const doImport = async () => {
    if (!file) return;
    setImporting(true);
    try {
      const res = await importCandidateCsv(file, false);
      invalidate();
      toast.success(
        `Imported ${num(res.importedCount)} candidate${res.importedCount === 1 ? "" : "s"}`,
        {
          description: res.duplicateCount
            ? `They're in the SBP Database now. ${num(res.duplicateCount)} already on file were skipped.`
            : "They're in the SBP Database now, ready for any recruitment that searches it.",
        },
      );
      reset();
    } catch (e) {
      toast.error("Import failed", { description: (e as Error).message });
    } finally {
      setImporting(false);
    }
  };

  return (
    <>
      <input
        ref={input}
        type="file"
        accept=".csv,text/csv"
        className="hidden"
        aria-label="CSV file"
        data-testid="csv-input"
        onChange={(e) => pick(e.target.files?.[0])}
      />
      <Button variant="outline" disabled={reading} onClick={() => input.current?.click()}>
        {reading ? <Loader2 className="animate-spin" /> : <Upload />} Import CSV
      </Button>
      <Dialog open={!!preview} onOpenChange={(v) => !v && !importing && reset()}>
        <DialogContent className="flex max-h-[85vh] max-w-4xl flex-col">
          {preview ? (
            <>
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2">
                  <FileSpreadsheet className="h-5 w-5 text-muted-foreground" /> Import candidates to
                  SBP Database
                </DialogTitle>
                <DialogDescription className="truncate">
                  {preview.fileName}, {num(preview.totalRows)} row
                  {preview.totalRows === 1 ? "" : "s"}
                </DialogDescription>
              </DialogHeader>
              <div className="grid grid-cols-3 gap-2">
                <Tile label="Will be imported" value={preview.newCount} className="text-success" />
                <Tile label="Already imported" value={preview.duplicateCount} />
                <Tile
                  label="Invalid"
                  value={preview.invalidCount}
                  className={preview.invalidCount ? "text-danger" : ""}
                />
              </div>
              <div className="min-h-0 flex-1 overflow-auto rounded-lg border">
                <table className="w-full min-w-[720px] text-sm">
                  <thead className="sticky top-0 bg-card">
                    <tr className="text-left text-xs text-muted-foreground">
                      <th className="px-3 py-2 font-medium">Row</th>
                      <th className="px-3 py-2 font-medium">Candidate</th>
                      <th className="px-3 py-2 font-medium">Position</th>
                      <th className="px-3 py-2 font-medium">Status</th>
                      <th className="px-3 py-2 text-right font-medium">Expected salary</th>
                      <th className="px-3 py-2 text-right font-medium">Applied</th>
                      <th className="px-3 py-2 font-medium">Import</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {preview.rows.map((r) => (
                      <tr key={r.rowNumber} className={r.status === "new" ? "" : "opacity-60"}>
                        <td className="px-3 py-2 tabular text-muted-foreground">{r.rowNumber}</td>
                        <td className="max-w-[200px] px-3 py-2">
                          <div className="truncate font-medium">{r.name || "-"}</div>
                          <div className="truncate text-xs text-muted-foreground">
                            {r.email ?? r.phone ?? "-"}
                          </div>
                        </td>
                        <td className="max-w-[180px] truncate px-3 py-2 text-foreground/80">
                          {r.appliedFor || "-"}
                        </td>
                        <td className="px-3 py-2">
                          <StatusBadge tone="neutral" dot={false}>
                            Not in a recruitment
                          </StatusBadge>
                        </td>
                        <td className="whitespace-nowrap px-3 py-2 text-right tabular text-foreground/80">
                          {r.expectedSalary ? idr(r.expectedSalary) : "-"}
                        </td>
                        <td className="whitespace-nowrap px-3 py-2 text-right tabular text-muted-foreground">
                          {r.appliedAt ? fmtDate(r.appliedAt) : "-"}
                        </td>
                        <td className="whitespace-nowrap px-3 py-2">
                          <span title={r.reason ?? undefined}>
                            <StatusBadge tone={ROW_STATUS[r.status].tone}>
                              {r.reason && r.status !== "new"
                                ? r.reason
                                : ROW_STATUS[r.status].label}
                            </StatusBadge>
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <DialogFooter className="gap-2">
                <Button variant="ghost" onClick={reset} disabled={importing}>
                  Cancel
                </Button>
                <Button onClick={doImport} disabled={importing || !preview.newCount}>
                  {importing ? <Loader2 className="animate-spin" /> : null}
                  {preview.newCount
                    ? `Import ${num(preview.newCount)} candidate${preview.newCount === 1 ? "" : "s"}`
                    : "Nothing new to import"}
                </Button>
              </DialogFooter>
            </>
          ) : null}
        </DialogContent>
      </Dialog>
    </>
  );
}

function Tile({ label, value, className }: { label: string; value: number; className?: string }) {
  return (
    <div className="rounded-lg border bg-card px-3 py-2">
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className={`text-lg font-semibold tabular ${className ?? ""}`}>{num(value)}</div>
    </div>
  );
}

function Row({
  icon: Icon,
  label,
  value,
}: {
  icon?: typeof Mail;
  label: string;
  value: string | null | undefined;
}) {
  if (!value) return null;
  return (
    <div className="min-w-0">
      <div className="flex items-center gap-1 text-xs text-muted-foreground">
        {Icon ? <Icon className="h-3 w-3" /> : null} {label}
      </div>
      <div className="truncate text-foreground">{value}</div>
    </div>
  );
}

/** Read-only candidate detail for the SBP Database. */
export function DatabaseDetailDialog({
  c,
  onClose,
}: {
  c: DatabaseRow | null;
  onClose: () => void;
}) {
  return (
    <Dialog open={!!c} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-h-[85vh] max-w-xl overflow-y-auto">
        {c ? (
          <>
            <DialogHeader>
              <div className="flex items-center gap-3">
                <CandidatePhoto c={c} round className="h-12 w-12 shrink-0 text-sm" />
                <div className="min-w-0 text-left">
                  <DialogTitle className="truncate">{c.name}</DialogTitle>
                  <DialogDescription className="truncate">
                    {c.appliedFor}, sourced via {sourceDetail(c)}
                  </DialogDescription>
                </div>
              </div>
            </DialogHeader>
            <div className="space-y-5">
              <div className="flex flex-wrap gap-2">
                {c.recruitmentId === null ? (
                  <StatusBadge tone="plum" dot={false}>
                    Not in a recruitment
                  </StatusBadge>
                ) : (
                  <StatusBadge tone="neutral" dot={false}>
                    {STAGE_LABEL[c.stage]}
                  </StatusBadge>
                )}
                <StatusBadge tone="plum" dot={false}>
                  {c.employmentStatus}
                </StatusBadge>
                {c.excluded ? <StatusBadge tone="danger">Rejected</StatusBadge> : null}
              </div>
              <div className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
                <Row icon={Mail} label="Email" value={c.email} />
                <Row icon={Phone} label="Phone" value={c.phone} />
                <Row
                  icon={MapPin}
                  label="City"
                  value={[c.area, c.city].filter(Boolean).join(", ")}
                />
                <Row
                  icon={Cake}
                  label="Birth date"
                  value={c.birthDate ? fmtDate(c.birthDate) : null}
                />
                <Row
                  icon={Briefcase}
                  label="Current role"
                  value={
                    c.currentRole
                      ? `${c.currentRole}${c.currentCompany ? `, ${c.currentCompany}` : ""}`
                      : null
                  }
                />
                <Row label="Education" value={c.education} />
                <Row label="Current salary" value={c.currentSalary ? idr(c.currentSalary) : null} />
                <Row
                  label="Expected salary"
                  value={c.expectedSalary ? idr(c.expectedSalary) : null}
                />
                <Row label="Applied" value={fmtDate(c.appliedAt)} />
                <Row label="Match score" value={c.cvMatch ? `${c.cvMatch.score}/100` : null} />
                <Row label="Recruitment" value={c.runLabel} />
                <Row label="Source" value={SOURCE_LABEL[c.source]} />
                <Row
                  label="In SBP Database"
                  value={
                    c.databaseOrigin
                      ? `${c.databaseOrigin.label}, since ${fmtDate(c.databaseOrigin.recordedAt)}`
                      : null
                  }
                />
                <Row label="Imported from" value={c.importFile} />
              </div>
              {c.skills.length ? (
                <div className="flex items-start gap-2">
                  <Tag className="mt-1 h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                  <div className="flex flex-wrap gap-1.5">
                    {c.skills.map((s) => (
                      <StatusBadge key={s} tone="neutral" dot={false}>
                        {s}
                      </StatusBadge>
                    ))}
                  </div>
                </div>
              ) : null}
              {c.assessment?.composite != null ? (
                <div className="space-y-1.5 rounded-lg border bg-card p-4">
                  <div className="text-sm font-semibold">
                    Assessment, {c.assessment.status.replace("-", " ")}
                  </div>
                  <div className="text-sm">Composite score: {c.assessment.composite}</div>
                  {c.assessment.summary ? (
                    <p className="text-sm text-foreground/80">{c.assessment.summary}</p>
                  ) : null}
                </div>
              ) : null}
              {c.offer ? (
                <div className="space-y-1.5 rounded-lg border bg-card p-4">
                  <div className="text-sm font-semibold">
                    Offer,{" "}
                    {
                      {
                        generating: "being drafted",
                        "awaiting-hr": "awaiting HR",
                        sent: "sent",
                        signed: "signed",
                      }[c.offer.status]
                    }
                  </div>
                  <div className="text-sm">
                    {idr(c.offer.salary)} a month, start {fmtDate(c.offer.startDate)}
                  </div>
                </div>
              ) : null}
              {c.intake?.answers.length ? (
                <div className="space-y-3 rounded-lg border bg-card p-4">
                  <div className="text-sm font-semibold">Application answers</div>
                  {c.intake.answers
                    .filter((a) => a.type !== "title" && a.type !== "email")
                    .map((a) => (
                      <div key={a.index} className="space-y-0.5">
                        <div className="text-xs text-muted-foreground">{a.label}</div>
                        <p className="whitespace-pre-wrap text-sm text-foreground/80">
                          {Array.isArray(a.value)
                            ? a.value.join(", ") || "-"
                            : a.type === "rating"
                              ? `${a.value}/10`
                              : a.value || "-"}
                        </p>
                      </div>
                    ))}
                </div>
              ) : null}
              {c.cv ? (
                <FileLink href={c.cv.url} className="text-sm">
                  <FileText className="h-3.5 w-3.5" /> {c.cv.fileName}
                </FileLink>
              ) : null}
            </div>
          </>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

import { useEffect, useRef, useState } from "react";
import { Download, FileSpreadsheet, Loader2, Lock, LockOpen, Upload } from "lucide-react";
import { toast } from "sonner";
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
import { StatusBadge } from "@/components/app/status-badge";
import { FilterSelect, MonthSelect, downloadText } from "@/components/time/shared";
import { cn } from "@/lib/utils";
import { fmtDate, fmtMonth, num } from "@/lib/format";
import { useApi, useMutation } from "@/lib/use-api";
import { useScope, useSession } from "@/lib/session";
import {
  attendanceTemplateCsv,
  importAttendance,
  listLockedMonths,
  parseAttendanceCsv,
  setMonthLock,
  type ImportRow,
} from "@/lib/api/time";
import { branches } from "@/mocks/data/company";
import { monthKey } from "@/mocks/dates";

export function ImportDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
}) {
  const session = useSession();
  const scope = useScope();
  const sites = branches.filter((b) => scope.entityIds.includes(b.entityId));
  const [site, setSite] = useState(sites[0]?.id ?? "br-cikupa");
  const [fileName, setFileName] = useState<string | null>(null);
  const [rows, setRows] = useState<ImportRow[] | null>(null);
  const [reading, setReading] = useState(false);
  const [drag, setDrag] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const m = useMutation(importAttendance);
  useEffect(() => {
    if (open) {
      setFileName(null);
      setRows(null);
    }
  }, [open]);

  const readFile = (f: File) => {
    if (!/\.(csv|txt)$/i.test(f.name)) {
      toast.error("Upload a CSV file exported from the attendance machine.");
      return;
    }
    setReading(true);
    setFileName(f.name);
    f.text()
      .then((t) => {
        const parsed = parseAttendanceCsv(t);
        if (!parsed.length) toast.error("The file has no attendance rows.");
        setRows(parsed);
      })
      .finally(() => setReading(false));
  };
  const valid = rows?.filter((r) => !r.problem) ?? [];
  const invalid = rows?.filter((r) => r.problem) ?? [];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Import from attendance machine</DialogTitle>
          <DialogDescription>
            Upload the CSV export from a fingerprint or face terminal. Rows are matched by employee
            ID and overwrite that day's punches.
          </DialogDescription>
        </DialogHeader>
        {!rows ? (
          <div className="space-y-4">
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDrag(true);
              }}
              onDragLeave={() => setDrag(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDrag(false);
                const f = e.dataTransfer.files[0];
                if (f) readFile(f);
              }}
              onClick={() => input.current?.click()}
              className={cn(
                "flex cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed px-6 py-10 text-center transition-colors",
                drag
                  ? "border-primary bg-magenta-soft/40"
                  : "hover:border-primary/40 hover:bg-muted/40",
              )}
            >
              {reading ? (
                <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
              ) : (
                <Upload className="h-6 w-6 text-plum" />
              )}
              <p className="mt-2 text-sm font-medium">Drop a CSV file here or click to browse</p>
              <p className="mt-1 text-xs text-muted-foreground">
                Columns: employee_id, date (YYYY-MM-DD or DD/MM/YYYY), clock_in, clock_out
              </p>
              <input
                ref={input}
                type="file"
                accept=".csv,.txt,text/csv"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) readFile(f);
                  e.target.value = "";
                }}
              />
            </div>
            <div className="flex flex-wrap items-end gap-2 rounded-lg bg-muted/50 p-3">
              <div className="space-y-1.5">
                <Label className="text-xs">Template for site</Label>
                <FilterSelect
                  value={site}
                  onChange={(v) => setSite(v === "all" ? (sites[0]?.id ?? site) : v)}
                  allLabel="Pick a site"
                  options={sites.map((b) => ({ value: b.id, label: b.name }))}
                />
              </div>
              <Button
                variant="outline"
                onClick={() => {
                  downloadText(`attendance-template-${site}.csv`, attendanceTemplateCsv(site));
                  toast.success("Template downloaded");
                }}
              >
                <Download /> Download template
              </Button>
              <p className="basis-full text-xs text-muted-foreground">
                The template is pre-filled with yesterday's roster for the site, so you can correct
                and re-upload it.
              </p>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <FileSpreadsheet className="h-4 w-4 text-plum" />
              <span className="font-medium">{fileName}</span>
              <StatusBadge tone="success">{`${num(valid.length)} ready`}</StatusBadge>
              {invalid.length ? (
                <StatusBadge tone="danger">{`${num(invalid.length)} skipped`}</StatusBadge>
              ) : null}
              <Button variant="link" size="sm" className="ml-auto" onClick={() => setRows(null)}>
                Choose another file
              </Button>
            </div>
            <div className="max-h-[22rem] overflow-auto rounded-lg border">
              <table className="w-full text-sm">
                <thead className="sticky top-0 bg-muted text-xs text-muted-foreground">
                  <tr>
                    <th className="px-3 py-2 text-left font-medium">Row</th>
                    <th className="px-3 py-2 text-left font-medium">Employee</th>
                    <th className="px-3 py-2 text-left font-medium">Date</th>
                    <th className="px-3 py-2 text-left font-medium">In</th>
                    <th className="px-3 py-2 text-left font-medium">Out</th>
                    <th className="px-3 py-2 text-left font-medium">Result</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.slice(0, 200).map((r) => (
                    <tr key={r.line} className="border-t">
                      <td className="px-3 py-1.5 text-muted-foreground tabular">{r.line}</td>
                      <td className="px-3 py-1.5">
                        <span className="font-medium">{r.employeeName ?? r.employeeCode}</span>
                        {r.employeeName ? (
                          <span className="ml-1 text-xs text-muted-foreground">
                            {r.employeeCode}
                          </span>
                        ) : null}
                      </td>
                      <td className="px-3 py-1.5 whitespace-nowrap">
                        {/^\d{4}-\d{2}-\d{2}$/.test(r.date) ? fmtDate(r.date) : r.date}
                      </td>
                      <td className="px-3 py-1.5 tabular">{r.clockIn ?? "-"}</td>
                      <td className="px-3 py-1.5 tabular">{r.clockOut ?? "-"}</td>
                      <td className="px-3 py-1.5">
                        {r.problem ? (
                          <span className="text-xs text-danger">{r.problem}</span>
                        ) : (
                          <span className="text-xs text-success">Ready</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            disabled={!valid.length || m.pending}
            onClick={async () => {
              try {
                const n = await m.run(valid, session.employee.id, fileName ?? "import.csv");
                toast.success(`Imported ${num(n)} attendance records`, {
                  description: invalid.length
                    ? `${num(invalid.length)} rows were skipped.`
                    : undefined,
                });
                onOpenChange(false);
              } catch (e) {
                toast.error(e instanceof Error ? e.message : "Import failed");
              }
            }}
          >
            {m.pending ? <Loader2 className="animate-spin" /> : null}
            {valid.length ? `Import ${num(valid.length)} records` : "Import"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function LockDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
}) {
  const { data } = useApi(listLockedMonths, []);
  const [month, setMonth] = useState(monthKey(-1));
  const m = useMutation(setMonthLock);
  const isLocked = data?.includes(month) ?? false;
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Attendance locking</DialogTitle>
          <DialogDescription>
            Lock a period before running payroll. Locked attendance can't be edited, imported or
            corrected.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1.5">
            <Label>Period</Label>
            <MonthSelect value={month} onChange={setMonth} back={5} className="w-full" />
          </div>
          <div className="rounded-lg border">
            <p className="border-b px-3 py-2 text-xs font-medium text-muted-foreground">
              Locked periods
            </p>
            {data?.length ? (
              <ul>
                {data.map((k) => (
                  <li key={k} className="flex items-center justify-between px-3 py-2 text-sm">
                    <span className="inline-flex items-center gap-2">
                      <Lock className="h-3.5 w-3.5 text-plum" />
                      {fmtMonth(k)}
                    </span>
                    <StatusBadge tone="plum">Locked</StatusBadge>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="px-3 py-3 text-sm text-muted-foreground">No periods are locked.</p>
            )}
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Close
          </Button>
          <Button
            variant={isLocked ? "outline" : "default"}
            disabled={m.pending}
            onClick={async () => {
              try {
                await m.run(month, !isLocked);
                toast.success(
                  isLocked ? `${fmtMonth(month)} unlocked` : `${fmtMonth(month)} locked`,
                );
              } catch (e) {
                toast.error(e instanceof Error ? e.message : "Something went wrong");
              }
            }}
          >
            {m.pending ? <Loader2 className="animate-spin" /> : isLocked ? <LockOpen /> : <Lock />}
            {isLocked ? `Unlock ${fmtMonth(month)}` : `Lock ${fmtMonth(month)}`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

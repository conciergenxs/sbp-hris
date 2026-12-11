import { toast } from "sonner";

/** Downloads rows as CSV (for exports of a selection). */
export function downloadCsv(
  name: string,
  header: string[],
  rows: (string | number | null | undefined)[][],
  /** Toast text; defaults to the row count. */
  message?: string,
) {
  const esc = (v: unknown) => {
    const s = v === null || v === undefined ? "" : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const body = [header, ...rows].map((r) => r.map(esc).join(",")).join("\n");
  const blob = new Blob([body], { type: "text/csv;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `${name}.csv`;
  a.click();
  toast.success(message ?? `Exported ${rows.length} row${rows.length === 1 ? "" : "s"}`);
}

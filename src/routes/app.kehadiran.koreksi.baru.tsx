import { createFileRoute } from "@tanstack/react-router";
import type { CorrectionCategory } from "@/lib/api/app-attendance";
import { CorrectionList } from "@/components/mobile/attendance/correction-list";

/**
 * T9 Correction form. The form is a sheet over my corrections; this route
 * opens it (from the Ajukan sheet, the Today card or a rejected clock-in),
 * with `?tanggal=YYYY-MM-DD` and `?kategori=` to prefill.
 */
const KINDS: Record<string, CorrectionCategory> = {
  rejected: "Clock-in rejected",
  in: "Forgot to clock in",
  out: "Forgot to clock out",
  station: "Machine offline",
  time: "Wrong time recorded",
};

export const Route = createFileRoute("/app/kehadiran/koreksi/baru")({
  validateSearch: (s: Record<string, unknown>): { tanggal?: string; kategori?: string } => ({
    tanggal:
      typeof s.tanggal === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s.tanggal)
        ? s.tanggal
        : undefined,
    kategori: typeof s.kategori === "string" && s.kategori in KINDS ? s.kategori : undefined,
  }),
  component: NewCorrection,
});

function NewCorrection() {
  const { tanggal, kategori } = Route.useSearch();
  return (
    <CorrectionList
      openForm
      initialDate={tanggal}
      initialCategory={kategori ? KINDS[kategori] : undefined}
    />
  );
}

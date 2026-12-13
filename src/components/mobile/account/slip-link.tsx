import { Link } from "@tanstack/react-router";
import { ChevronRight } from "lucide-react";
import { cn } from "@/lib/app/cn";
import { useT } from "@/lib/app/i18n";
import { useFmt } from "@/lib/app/format";
import { useMe } from "@/lib/app/session";
import { useApi } from "@/lib/use-api";
import { mySlipMonths } from "@/lib/api/app-account";

/**
 * My published payslips by payroll month ("2026-11" → run id), so a loan
 * installment, reimbursement or cash advance can point at the slip it is on.
 */
export function useSlipMonths(): Record<string, string> {
  const me = useMe();
  return useApi(() => mySlipMonths(me.id), [me.id]).data ?? {};
}

/** "Lihat slip gaji November 2026 ›", or nothing while that slip isn't out. */
export function SlipLink({
  month,
  slips,
  className,
}: {
  month: string | null | undefined;
  slips: Record<string, string>;
  className?: string;
}) {
  const { t } = useT();
  const f = useFmt();
  const runId = month ? slips[month] : undefined;
  if (!month || !runId) return null;
  return (
    <Link
      to="/app/slip-gaji/$runId"
      params={{ runId }}
      className={cn(
        "app-press inline-flex items-center gap-0.5 font-semibold text-app-magenta outline-none",
        className,
      )}
    >
      {t("payslip.seeSlip", { month: f.month(month) })}
      <ChevronRight size={15} strokeWidth={2.4} />
    </Link>
  );
}

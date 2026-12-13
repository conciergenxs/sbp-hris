import { Progress } from "@/components/ui/progress";
import { cn } from "@/lib/utils";
import { fmtDuration, idr, num } from "@/lib/format";
import { OT_LIMITS, type OvertimeCalc } from "@/lib/api/time";
import { titleNode } from "@/lib/title-case";

/** Transparent PP 35/2021 calculation: wage base, hourly rate and each multiplier band. */
export function CalcBreakdown({ calc, className }: { calc: OvertimeCalc; className?: string }) {
  return (
    <div className={cn("rounded-lg border", className)}>
      <div className="border-b px-4 py-3">
        <p className="text-sm font-semibold">Overtime Pay</p>
        <p className="mt-0.5 text-xs text-muted-foreground">{calc.rule}</p>
      </div>
      <dl className="grid grid-cols-2 gap-x-4 gap-y-2 px-4 py-3 text-sm">
        <dt className="text-muted-foreground">Monthly Wage Base</dt>
        <dd className="text-right tabular">
          {idr(calc.wageBase)}
          <span className="block text-xs text-muted-foreground">{calc.wageNote}</span>
        </dd>
        <dt className="text-muted-foreground">Hourly Wage (1/173)</dt>
        <dd className="text-right font-medium tabular">{idr(calc.hourlyRate)}</dd>
        <dt className="text-muted-foreground">Day Type</dt>
        <dd className="text-right">
          {calc.dayType}
          {calc.dayType !== "Workday" ? (
            <span className="block text-xs text-muted-foreground">
              {calc.workWeek}-day work week{calc.shortestDay ? ", shortest day" : ""}
            </span>
          ) : null}
        </dd>
      </dl>
      <table className="w-full border-t text-sm">
        <thead className="text-xs text-muted-foreground">
          <tr>
            <th className="px-4 py-2 text-left font-medium">Band</th>
            <th className="px-2 py-2 text-right font-medium">Hours</th>
            <th className="px-2 py-2 text-right font-medium">Multiplier</th>
            <th className="px-4 py-2 text-right font-medium">Amount</th>
          </tr>
        </thead>
        <tbody>
          {calc.tiers.map((t) => (
            <tr key={t.label} className="border-t">
              <td className="px-4 py-2">{titleNode(t.label)}</td>
              <td className="px-2 py-2 text-right tabular">{num(t.hours, 2)}</td>
              <td className="px-2 py-2 text-right tabular">× {t.multiplier}</td>
              <td className="px-4 py-2 text-right tabular">{idr(t.amount)}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr className="border-t bg-muted/40 font-medium">
            <td className="px-4 py-2.5" colSpan={3}>
              Total for {fmtDuration(calc.hours * 60)}
            </td>
            <td className="px-4 py-2.5 text-right tabular">{idr(calc.total)}</td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

export function LimitBars({
  dayTotal,
  weekTotal,
  applies,
}: {
  dayTotal: number;
  weekTotal: number;
  applies: boolean;
}) {
  if (!applies) {
    return (
      <p className="rounded-md bg-muted px-3 py-2 text-xs text-muted-foreground">
        Rest-day and public-holiday overtime doesn't count toward the 4-hour daily and 18-hour
        weekly limits.
      </p>
    );
  }
  const Bar = ({ label, used, max }: { label: string; used: number; max: number }) => (
    <div>
      <div className="mb-1 flex items-center justify-between text-xs">
        <span className="text-muted-foreground">{titleNode(label)}</span>
        <span className={cn("font-medium tabular", used > max && "text-danger")}>
          {fmtDuration(used)} of {fmtDuration(max)}
        </span>
      </div>
      <Progress
        value={Math.min(100, (used / max) * 100)}
        className={cn("h-1.5", used > max && "[&>div]:bg-danger")}
      />
    </div>
  );
  return (
    <div className="space-y-2.5">
      <Bar label="This day (workday limit)" used={dayTotal} max={OT_LIMITS.dailyMinutes} />
      <Bar label="This week (Mon–Sun)" used={weekTotal} max={OT_LIMITS.weeklyMinutes} />
    </div>
  );
}

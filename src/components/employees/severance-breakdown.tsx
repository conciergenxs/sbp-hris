import { idr } from "@/lib/format";
import type { SeveranceResult } from "@/lib/api/employees-severance";

export function SeveranceBreakdown({
  result,
  title = "Severance and compensation estimate",
}: {
  result: SeveranceResult;
  title?: string;
}) {
  return (
    <div className="rounded-lg border">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-2.5">
        <p className="text-sm font-semibold">{title}</p>
        <p className="text-xs text-muted-foreground">
          Service {result.serviceLabel}, {result.reason.label.toLowerCase()}
        </p>
      </div>
      <div className="divide-y text-sm">
        {result.lines.length === 0 ? (
          <p className="px-4 py-3 text-muted-foreground">
            No severance or compensation is due for this reason under PP 35/2021.
          </p>
        ) : (
          result.lines.map((l) => (
            <div key={l.key} className="flex items-start justify-between gap-4 px-4 py-2">
              <div className="min-w-0">
                <p>{l.label}</p>
                <p className="text-xs text-muted-foreground">{l.basis}</p>
              </div>
              <span className="tabular font-medium">{idr(l.amount)}</span>
            </div>
          ))
        )}
        {result.lines.length ? (
          <>
            <div className="flex justify-between gap-4 px-4 py-2 text-muted-foreground">
              <span>Final tax on severance (PP 68/2009)</span>
              <span className="tabular">{result.tax ? `-${idr(result.tax)}` : idr(0)}</span>
            </div>
            <div className="flex justify-between gap-4 bg-muted/40 px-4 py-2.5 font-semibold">
              <span>Net payable</span>
              <span className="tabular text-primary">{idr(result.net)}</span>
            </div>
          </>
        ) : null}
      </div>
    </div>
  );
}

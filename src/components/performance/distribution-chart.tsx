import {
  Bar,
  CartesianGrid,
  Cell,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip as RTooltip,
  XAxis,
  YAxis,
} from "recharts";
import { CHART, axisProps } from "@/lib/chart-colors";
import { bandByKey, type BandKey } from "@/lib/api/performance";

interface Dist {
  band: BandKey;
  actualPct: number;
  calibratedPct: number;
  targetPct: number;
}

/** Two-line category tick so long band names don't collide. */
function BandTick({ x, y, payload }: { x?: number; y?: number; payload?: { value: string } }) {
  const words = (payload?.value ?? "").split(" ");
  return (
    <text x={x} y={(y ?? 0) + 4} textAnchor="middle" fill={CHART.axis} fontSize={10}>
      {words.map((w, i) => (
        <tspan key={i} x={x} dy={i === 0 ? 8 : 13}>
          {w}
        </tspan>
      ))}
    </text>
  );
}

/** Final (calibrated) share per band as bars, optional calculated share, target curve as a dashed line. */
export function DistributionChart({
  distribution,
  showCalculated,
  height = 260,
}: {
  distribution: Dist[];
  showCalculated?: boolean;
  height?: number;
}) {
  const data = [...distribution]
    .sort((a, b) => a.band - b.band)
    .map((d) => ({
      name: bandByKey(d.band).short,
      band: d.band,
      Calculated: d.actualPct,
      Final: d.calibratedPct,
      Target: d.targetPct,
    }));
  return (
    <div style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={data} margin={{ top: 8, right: 8, bottom: 8, left: -12 }}>
          <CartesianGrid stroke={CHART.grid} vertical={false} />
          <XAxis dataKey="name" {...axisProps} interval={0} tick={<BandTick />} height={40} />
          <YAxis unit="%" {...axisProps} />
          <RTooltip formatter={(v) => `${Number(v).toFixed(1)}%`} />
          <Legend wrapperStyle={{ fontSize: 12 }} />
          {showCalculated ? (
            <Bar
              dataKey="Calculated"
              name="Before calibration"
              fill={CHART.slate}
              fillOpacity={0.3}
              radius={[3, 3, 0, 0]}
            />
          ) : null}
          <Bar
            dataKey="Final"
            name={showCalculated ? "After calibration" : "Final rating"}
            fill={CHART.plum}
            radius={[3, 3, 0, 0]}
          >
            {data.map((d) => (
              <Cell key={d.band} fill={bandByKey(d.band).color} />
            ))}
          </Bar>
          <Line
            dataKey="Target"
            name="Target"
            stroke={CHART.magenta}
            strokeDasharray="5 4"
            strokeWidth={2}
            dot={{ r: 3.5, fill: CHART.magenta, strokeWidth: 0 }}
            activeDot={{ r: 5 }}
          />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Compact table: count, share and gap to target per band. */
export function DistributionTable({
  distribution,
}: {
  distribution: (Dist & { count: number; calibrated: number })[];
}) {
  return (
    <table className="w-full text-sm">
      <thead>
        <tr className="border-b text-left text-xs text-muted-foreground">
          <th className="py-2 font-medium">Rating</th>
          <th className="py-2 text-right font-medium">People</th>
          <th className="py-2 text-right font-medium">Share</th>
          <th className="hidden py-2 text-right font-medium sm:table-cell">Target</th>
          <th className="py-2 text-right font-medium">Gap</th>
        </tr>
      </thead>
      <tbody>
        {[...distribution]
          .sort((a, b) => b.band - a.band)
          .map((d) => {
            const gap = d.calibratedPct - d.targetPct;
            const b = bandByKey(d.band);
            return (
              <tr key={d.band} className="border-b last:border-0">
                <td className="py-1.5">
                  <span className="inline-flex items-center gap-2">
                    <span className="h-2.5 w-2.5 rounded-sm" style={{ background: b.color }} />
                    {b.label}
                  </span>
                </td>
                <td className="py-1.5 pl-2 text-right tabular">{d.calibrated}</td>
                <td className="whitespace-nowrap py-1.5 pl-2 text-right font-medium tabular">
                  {d.calibratedPct.toFixed(1)}%
                </td>
                <td className="hidden py-1.5 text-right tabular text-muted-foreground sm:table-cell">
                  {d.targetPct}%
                </td>
                <td
                  className={`whitespace-nowrap py-1.5 pl-2 text-right tabular ${Math.abs(gap) > 5 ? "font-medium text-warning" : "text-muted-foreground"}`}
                >
                  {gap > 0 ? "+" : ""}
                  {gap.toFixed(1)} pts
                </td>
              </tr>
            );
          })}
      </tbody>
    </table>
  );
}

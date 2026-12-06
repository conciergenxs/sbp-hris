import { useMemo, useState } from "react";
import { Lock, Scale } from "lucide-react";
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
import { toast } from "sonner";
import { useMutation } from "@/lib/use-api";
import { useSession } from "@/lib/session";
import { CHART, axisProps } from "@/lib/chart-colors";
import { cn } from "@/lib/utils";
import { departmentById, entityById } from "@/mocks/data/company";
import { employeeById } from "@/mocks/data/employees";
import {
  bandByKey,
  BANDS,
  calibrate,
  type BandKey,
  type CycleDetail,
  type ParticipantRow,
} from "@/lib/api/performance";
import { Panel } from "@/components/app/page";
import { DataTable, type Column } from "@/components/app/data-table";
import { EmployeeCell } from "@/components/app/person";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { BandBadge, ScoreValue } from "@/components/performance/common";

export function CalibrationPanel({
  detail,
  onOpenResult,
}: {
  detail: CycleDetail;
  onOpenResult: (id: string) => void;
}) {
  const { employee } = useSession();
  const c = detail.cycle;
  const editable = c.status === "Calibration";
  const [pending, setPending] = useState<{ row: ParticipantRow; to: BandKey } | null>(null);
  const [reason, setReason] = useState("");
  const m = useMutation(calibrate);

  const scored = detail.rows.filter((r) => r.band !== null);
  const chartData = [...detail.distribution].reverse().map((d) => ({
    name: bandByKey(d.band).short,
    band: d.band,
    "Before calibration": d.actualPct,
    "After calibration": d.calibratedPct,
    Target: d.targetPct,
  }));
  const adjusted = scored.filter((r) => r.calibration).length;

  const deviation = useMemo(
    () =>
      detail.distribution.map((d) => ({
        ...d,
        delta: Math.round(d.calibratedPct - d.targetPct),
        targetCount: Math.round((d.targetPct / 100) * scored.length),
      })),
    [detail.distribution, scored.length],
  );

  const columns: Column<ParticipantRow>[] = [
    {
      key: "emp",
      header: "Employee",
      sort: (r) => employeeById(r.employeeId)?.fullName ?? "",
      csv: (r) => employeeById(r.employeeId)?.fullName ?? "",
      cell: (r) => <EmployeeCell employeeId={r.employeeId} size={28} />,
    },
    {
      key: "dept",
      header: "Department",
      sort: (r) => departmentById(r.departmentId)?.name ?? "",
      csv: (r) => departmentById(r.departmentId)?.name ?? "",
      cell: (r) => <span className="text-sm">{departmentById(r.departmentId)?.name}</span>,
      hideOnMobile: true,
    },
    {
      key: "kpi",
      header: "KPI",
      align: "right",
      sort: (r) => r.kpiScore ?? -1,
      csv: (r) => r.kpiScore ?? "",
      cell: (r) => <ScoreValue score={r.kpiScore} muted />,
    },
    {
      key: "c360",
      header: "360",
      align: "right",
      sort: (r) => r.competencyScore ?? -1,
      csv: (r) => r.competencyScore ?? "",
      cell: (r) => <ScoreValue score={r.competencyScore} muted />,
    },
    {
      key: "final",
      header: "Final",
      align: "right",
      sort: (r) => r.finalScore ?? -1,
      csv: (r) => r.finalScore ?? "",
      cell: (r) => <ScoreValue score={r.finalScore} />,
    },
    {
      key: "band",
      header: "Score band",
      sort: (r) => r.band ?? 0,
      csv: (r) => (r.band ? bandByKey(r.band).label : ""),
      cell: (r) => <BandBadge band={r.band} short />,
    },
    {
      key: "cal",
      header: "Calibrated band",
      sort: (r) => r.finalBand ?? 0,
      csv: (r) => (r.finalBand ? bandByKey(r.finalBand).label : ""),
      cell: (r) =>
        editable && r.band ? (
          <div onClick={(e) => e.stopPropagation()}>
            <Select
              value={String(r.finalBand)}
              onValueChange={(v) => {
                const to = Number(v) as BandKey;
                if (to === r.finalBand) return;
                setReason("");
                setPending({ row: r, to });
              }}
            >
              <SelectTrigger
                className={cn("h-8 w-48", r.calibration && "border-plum/40 bg-secondary")}
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {BANDS.map((b) => (
                  <SelectItem key={b.key} value={String(b.key)}>
                    {b.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        ) : (
          <BandBadge band={r.finalBand} short />
        ),
    },
    {
      key: "reason",
      header: "Reason",
      hideOnMobile: true,
      cell: (r) =>
        r.calibration ? (
          <p className="line-clamp-2 max-w-xs text-xs text-muted-foreground">
            {r.calibration.reason}
          </p>
        ) : (
          <span className="text-xs text-muted-foreground">-</span>
        ),
    },
  ];

  const deptOptions = [...new Set(detail.rows.map((r) => r.departmentId))]
    .map((id) => ({ value: id, label: departmentById(id)?.name ?? id }))
    .sort((a, b) => a.label.localeCompare(b.label));
  const entOptions = [...new Set(detail.rows.map((r) => r.entityId))].map((id) => ({
    value: id,
    label: entityById(id)?.shortName ?? id,
  }));

  const resetTo = pending && pending.row.band === pending.to;

  return (
    <div className="space-y-6">
      {c.status === "In progress" || c.status === "Scheduled" ? (
        <div className="flex items-start gap-3 rounded-lg border border-info/20 bg-info-soft px-4 py-3 text-sm text-info">
          <Scale className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            Calibration opens when reviews close. The distribution below is provisional and only
            counts employees with enough submitted reviews for a final score.
          </span>
        </div>
      ) : c.status === "Published" ? (
        <div className="flex items-start gap-3 rounded-lg border bg-muted/50 px-4 py-3 text-sm text-muted-foreground">
          <Lock className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            Calibration was locked when results were published. {adjusted} rating
            {adjusted === 1 ? " was" : "s were"} adjusted.
          </span>
        </div>
      ) : (
        <div className="flex items-start gap-3 rounded-lg border border-plum/20 bg-secondary px-4 py-3 text-sm text-plum">
          <Scale className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            Calibration is open. Compare the distribution with the target curve and adjust bands
            where evidence supports it. Every change needs a reason and is kept in the employee's
            history.
          </span>
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-[1.6fr_1fr]">
        <Panel
          title="Rating distribution vs target"
          description={`${scored.length} employees with a final score. Bars show share of people per band; the line is the target bell curve.`}
        >
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={chartData} margin={{ top: 8, right: 8, bottom: 0, left: -12 }}>
                <CartesianGrid stroke={CHART.grid} vertical={false} />
                <XAxis
                  dataKey="name"
                  {...axisProps}
                  interval={0}
                  tick={{ fill: CHART.axis, fontSize: 11 }}
                />
                <YAxis {...axisProps} unit="%" />
                <RTooltip formatter={(v) => `${Number(v).toFixed(1)}%`} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar
                  dataKey="Before calibration"
                  fill={CHART.slate}
                  fillOpacity={0.35}
                  radius={[3, 3, 0, 0]}
                />
                <Bar dataKey="After calibration" radius={[3, 3, 0, 0]}>
                  {chartData.map((d) => (
                    <Cell key={d.band} fill={bandByKey(d.band as BandKey).color} />
                  ))}
                </Bar>
                <Line
                  type="monotone"
                  dataKey="Target"
                  stroke={CHART.magenta}
                  strokeWidth={2}
                  strokeDasharray="5 4"
                  dot={{ r: 3 }}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </Panel>
        <Panel title="Against target" description="Headcount per band after calibration.">
          <ul className="space-y-3">
            {deviation.map((d) => (
              <li key={d.band} className="text-sm">
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-2">
                    <span
                      className="h-2.5 w-2.5 rounded-sm"
                      style={{ background: bandByKey(d.band).color }}
                    />
                    {d.label}
                  </span>
                  <span className="tabular">
                    <span className="font-semibold">{d.calibrated}</span>
                    <span className="text-muted-foreground"> / target {d.targetCount}</span>
                  </span>
                </div>
                <div className="mt-1 flex items-center justify-between text-xs text-muted-foreground">
                  <span>
                    {d.calibratedPct.toFixed(0)}% vs {d.targetPct}%
                  </span>
                  <span
                    className={cn(
                      "font-medium tabular",
                      Math.abs(d.delta) <= 3 ? "text-success" : "text-warning",
                    )}
                  >
                    {d.delta > 0 ? `+${d.delta}` : d.delta} pts
                  </span>
                </div>
              </li>
            ))}
          </ul>
          <p className="mt-4 border-t pt-3 text-xs text-muted-foreground">
            The target curve is a guide for the calibration panel, not a forced quota. Bands within
            ±3 points of target are shown in green.
          </p>
        </Panel>
      </div>

      <Panel
        flush
        title="Calibrate ratings"
        description={
          editable
            ? "Change the calibrated band for an employee. The final score stays as calculated."
            : undefined
        }
      >
        <DataTable
          rows={scored}
          columns={columns}
          rowKey={(r) => r.employeeId}
          onRowClick={(r) => onOpenResult(r.employeeId)}
          searchText={(r) => employeeById(r.employeeId)?.fullName ?? ""}
          searchPlaceholder="Search employee"
          filters={[
            ...(entOptions.length > 1
              ? [
                  {
                    key: "ent",
                    label: "Companies",
                    options: entOptions,
                    match: (r: ParticipantRow, v: string) => r.entityId === v,
                  },
                ]
              : []),
            {
              key: "dept",
              label: "Departments",
              options: deptOptions,
              match: (r, v) => r.departmentId === v,
            },
            {
              key: "band",
              label: "Bands",
              options: BANDS.map((b) => ({ value: String(b.key), label: b.label })),
              match: (r, v) => String(r.finalBand) === v,
            },
            {
              key: "adj",
              label: "Adjustments",
              options: [
                { value: "yes", label: "Calibrated only" },
                { value: "no", label: "Not calibrated" },
              ],
              match: (r, v) => (v === "yes" ? !!r.calibration : !r.calibration),
            },
          ]}
          initialSort={{ key: "final", dir: "desc" }}
          exportName={`calibration-${c.id}`}
          emptyTitle="No final scores yet"
          emptyDescription="Employees appear here once enough reviews are submitted to calculate a final score."
        />
      </Panel>

      <Dialog open={!!pending} onOpenChange={(o) => !o && setPending(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{resetTo ? "Remove calibration" : "Calibrate rating"}</DialogTitle>
            <DialogDescription>
              {pending ? (
                <>
                  {employeeById(pending.row.employeeId)?.fullName}: final score{" "}
                  {pending.row.finalScore?.toFixed(2)} (
                  {pending.row.band ? bandByKey(pending.row.band).label : ""}).{" "}
                  {resetTo
                    ? "The band returns to the calculated one."
                    : `Move to ${bandByKey(pending.to).label}.`}
                </>
              ) : null}
            </DialogDescription>
          </DialogHeader>
          {!resetTo ? (
            <div className="grid gap-1.5">
              <Label htmlFor="cal-reason">Reason</Label>
              <Textarea
                id="cal-reason"
                rows={3}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Evidence discussed in the calibration meeting"
              />
            </div>
          ) : null}
          <DialogFooter>
            <Button variant="outline" onClick={() => setPending(null)}>
              Cancel
            </Button>
            <Button
              disabled={m.pending || (!resetTo && !reason.trim())}
              onClick={() =>
                pending &&
                m
                  .run(c.id, pending.row.employeeId, pending.to, reason, employee.id)
                  .then(() => {
                    toast.success(resetTo ? "Calibration removed" : "Rating calibrated");
                    setPending(null);
                  })
                  .catch((e) =>
                    toast.error(e instanceof Error ? e.message : "Couldn't save the calibration."),
                  )
              }
            >
              {resetTo ? "Remove calibration" : "Save calibration"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

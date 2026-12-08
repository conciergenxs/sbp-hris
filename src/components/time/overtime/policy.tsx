import { useMemo, useState } from "react";
import { Panel } from "@/components/app/page";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { EmployeePicker, useVisibleEmployees } from "@/components/time/shared";
import { CalcBreakdown } from "@/components/time/overtime/calc";
import { idr } from "@/lib/format";
import { calcOvertimeFor, type DayType } from "@/lib/api/time";

const RULES: { title: string; rows: [string, string][] }[] = [
  {
    title: "Workday",
    rows: [
      ["First hour", "× 1.5 hourly wage"],
      ["Each following hour", "× 2 hourly wage"],
      ["Limit", "4 hours a day, 18 hours a week"],
    ],
  },
  {
    title: "Rest day or public holiday, 6-day week",
    rows: [
      ["Hours 1–7", "× 2"],
      ["Hour 8", "× 3"],
      ["Hours 9–11", "× 4"],
      ["Holiday on the shortest workday", "Hours 1–5 × 2, hour 6 × 3, hours 7–9 × 4"],
    ],
  },
  {
    title: "Rest day or public holiday, 5-day week",
    rows: [
      ["Hours 1–8", "× 2"],
      ["Hour 9", "× 3"],
      ["Hours 10–12", "× 4"],
    ],
  },
];

export function PolicyView() {
  const options = useVisibleEmployees();
  const [employeeId, setEmployeeId] = useState(
    options.find((e) => ["pos-operator", "pos-sewing", "pos-plating"].includes(e.positionId))?.id ??
      options[0]?.id ??
      "",
  );
  const [dayType, setDayType] = useState<DayType>("Workday");
  const [hours, setHours] = useState(3);
  const calc = useMemo(
    () => (employeeId ? calcOvertimeFor(employeeId, dayType, hours) : null),
    [employeeId, dayType, hours],
  );
  return (
    <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <div className="space-y-4">
        <Panel
          title="Default overtime policy"
          description="PP 35/2021, articles 26 to 33. Applies to every employee."
        >
          <div className="space-y-5">
            {RULES.map((r) => (
              <div key={r.title} className="border-b pb-2">
                <p className="mb-1 text-sm font-semibold">{r.title}</p>
                <dl className="divide-y text-sm">
                  {r.rows.map(([k, v]) => (
                    <div key={k} className="flex justify-between gap-4 py-2">
                      <dt className="text-muted-foreground">{k}</dt>
                      <dd className="text-right">{v}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            ))}
            <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">
              <li>Hourly wage is 1/173 of the monthly wage, and never below the site's UMK.</li>
              <li>Overtime needs a written order (SPL) and the employee's consent.</li>
              <li>4 hours or more: a rest break and a meal of at least 1,400 kcal.</li>
              <li>Rest-day and holiday overtime is outside the daily and weekly limits.</li>
            </ul>
          </div>
        </Panel>
      </div>
      <Panel
        title="Overtime calculator"
        description="What an overtime order costs before you approve it."
      >
        <div className="space-y-3">
          <div className="space-y-1.5">
            <Label>Employee</Label>
            <EmployeePicker value={employeeId} onChange={setEmployeeId} options={options} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Day type</Label>
              <Select value={dayType} onValueChange={(v) => setDayType(v as DayType)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {(["Workday", "Rest day", "Public holiday"] as const).map((d) => (
                    <SelectItem key={d} value={d}>
                      {d}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="calc-h">Hours</Label>
              <Input
                id="calc-h"
                type="number"
                min={0.5}
                max={dayType === "Workday" ? 4 : 12}
                step={0.5}
                value={hours}
                onChange={(e) => setHours(Math.max(0, Math.min(12, Number(e.target.value))))}
              />
            </div>
          </div>
          {calc ? (
            <>
              <CalcBreakdown calc={calc} />
              {dayType === "Workday" && hours > 4 ? (
                <p className="text-xs font-medium text-danger">
                  Workday overtime is limited to 4 hours a day.
                </p>
              ) : null}
              <p className="text-xs text-muted-foreground">
                Monthly equivalent if repeated on 4 days a week: {idr(calc.total * 4 * 4.33)}.
              </p>
            </>
          ) : null}
        </div>
      </Panel>
    </div>
  );
}

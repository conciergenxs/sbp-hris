import { useEffect, useMemo, useState } from "react";
import {
  ArrowDownRight,
  ArrowUpRight,
  CheckCircle2,
  CornerLeftUp,
  GitBranch,
  Lock,
  MessageSquareText,
  Pencil,
  Plus,
  RotateCcw,
  Trash2,
} from "lucide-react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip as RTooltip,
  XAxis,
  YAxis,
} from "recharts";
import { toast } from "sonner";
import { useApi, useMutation } from "@/lib/use-api";
import { useSession } from "@/lib/session";
import { fmtDate, fmtDayMonth, fmtRelative } from "@/lib/format";
import { CHART, axisProps } from "@/lib/chart-colors";
import { cn } from "@/lib/utils";
import { day, today } from "@/mocks/dates";
import { departments, entities, departmentById, entityById } from "@/mocks/data/company";
import { employeeById } from "@/mocks/data/employees";
import {
  achievementOf,
  checkInGoal,
  createGoal,
  decideGoal,
  deleteGoal,
  fmtGoalValue,
  getGoal,
  GOAL_CATEGORIES,
  GOAL_LEVEL_LABEL,
  HEALTH_RULE,
  healthOf,
  ownerWeights,
  requestTargetChange,
  setGoalState,
  type Direction,
  type GoalCategory,
  type GoalLevel,
  type GoalRequestRow,
  type GoalRow,
  type GoalUnit,
} from "@/lib/api/performance";
import { EmployeeCell } from "@/components/app/person";
import { DetailList, LoadingBlock, Segmented } from "@/components/app/page";
import { StatusBadge } from "@/components/app/status-badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  AchievementBar,
  EmployeePicker,
  HealthBadge,
  InfoTip,
  Meter,
} from "@/components/performance/common";

const errMsg = (e: unknown) =>
  e instanceof Error ? e.message : "Something went wrong. Try again.";

export function goalStatusLabel(g: Pick<GoalRow, "approval" | "state" | "health">): string {
  if (g.approval === "pending") return "Pending approval";
  if (g.approval === "rejected") return "Rejected";
  if (g.state === "closed") return "Closed";
  return g.health ?? "On track";
}

export function GoalStatusBadge({
  goal,
}: {
  goal: Pick<GoalRow, "approval" | "state" | "health">;
}) {
  if (goal.approval === "pending")
    return <StatusBadge tone="warning">Pending approval</StatusBadge>;
  if (goal.approval === "rejected") return <StatusBadge tone="danger">Rejected</StatusBadge>;
  if (goal.state === "closed") return <StatusBadge tone="neutral">Closed</StatusBadge>;
  return <HealthBadge health={goal.health} />;
}

export function LevelChip({ level }: { level: GoalLevel }) {
  const cls =
    level === "company"
      ? "bg-plum text-white"
      : level === "department"
        ? "bg-secondary text-plum"
        : "bg-muted text-muted-foreground";
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center rounded px-1.5 py-0.5 text-[10px] font-semibold",
        cls,
      )}
    >
      {GOAL_LEVEL_LABEL[level]}
    </span>
  );
}

export function DirectionIcon({ direction }: { direction: Direction }) {
  return direction === "higher" ? (
    <ArrowUpRight className="h-3.5 w-3.5 text-success" aria-label="Higher is better" />
  ) : (
    <ArrowDownRight className="h-3.5 w-3.5 text-info" aria-label="Lower is better" />
  );
}

// ── Goal detail sheet ─────────────────────────────────────────────────────

export function GoalSheet({
  goalId,
  onOpenChange,
}: {
  goalId: string | null;
  onOpenChange: (open: boolean) => void;
}) {
  const [current, setCurrent] = useState<string | null>(goalId);
  useEffect(() => setCurrent(goalId), [goalId]);
  return (
    <Sheet open={!!goalId} onOpenChange={onOpenChange}>
      <SheetContent className="w-full overflow-y-auto p-0 sm:max-w-2xl">
        {current ? (
          <GoalDetailBody
            id={current}
            onNavigate={setCurrent}
            onDeleted={() => onOpenChange(false)}
          />
        ) : null}
      </SheetContent>
    </Sheet>
  );
}

function GoalDetailBody({
  id,
  onNavigate,
  onDeleted,
}: {
  id: string;
  onNavigate: (id: string) => void;
  onDeleted: () => void;
}) {
  const { data: g, loading } = useApi(() => getGoal(id), [id]);
  const { employee } = useSession();
  const [checkIn, setCheckIn] = useState(false);
  const [change, setChange] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const stateM = useMutation(setGoalState);
  const delM = useMutation(deleteGoal);

  if (!g || (loading && g.id !== id)) return <LoadingBlock className="h-full" />;
  const v = (n: number) => fmtGoalValue(g.unit, g.unitLabel, n);
  const series = [...g.checkIns]
    .reverse()
    .map((c) => ({ date: c.date, label: fmtDayMonth(c.date), value: c.value }));
  const owner = employeeById(g.ownerId);

  return (
    <div className="flex min-h-full flex-col">
      <SheetHeader className="space-y-2 border-b px-6 py-5 text-left">
        <div className="flex flex-wrap items-center gap-2">
          <LevelChip level={g.level} />
          <span className="text-xs text-muted-foreground">{g.category}</span>
          <GoalStatusBadge goal={g} />
        </div>
        <SheetTitle className="pr-8 text-lg leading-snug">{g.name}</SheetTitle>
        <SheetDescription className="text-xs">
          {entityById(g.entityId)?.shortName}
          {g.departmentId ? `, ${departmentById(g.departmentId)?.name}` : ""},{" "}
          {fmtDate(g.periodStart)} to {fmtDate(g.periodEnd)}
        </SheetDescription>
        <div className="flex flex-wrap gap-2 pt-1">
          <Button
            size="sm"
            onClick={() => setCheckIn(true)}
            disabled={g.state === "closed" || g.approval !== "approved"}
          >
            <Plus /> Check in
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => setChange(true)}
            disabled={g.state === "closed" || g.approval !== "approved" || !!g.pendingRequest}
          >
            <Pencil /> Change target
          </Button>
          {g.approval === "approved" ? (
            <Button
              size="sm"
              variant="outline"
              disabled={stateM.pending}
              onClick={() =>
                stateM
                  .run(g.id, g.state === "closed" ? "active" : "closed")
                  .then(() => toast.success(g.state === "closed" ? "Goal reopened" : "Goal closed"))
                  .catch((e) => toast.error(errMsg(e)))
              }
            >
              {g.state === "closed" ? <RotateCcw /> : <Lock />}{" "}
              {g.state === "closed" ? "Reopen goal" : "Close goal"}
            </Button>
          ) : null}
          <Button
            size="sm"
            variant="ghost"
            className="text-danger hover:text-danger"
            onClick={() => setConfirmDelete(true)}
          >
            <Trash2 /> Delete
          </Button>
        </div>
      </SheetHeader>

      <div className="space-y-6 px-6 py-5">
        {g.pendingRequest ? (
          <div className="rounded-lg border border-warning/25 bg-warning-soft px-4 py-3 text-sm text-warning">
            {g.pendingRequest.kind === "New goal"
              ? "This goal is waiting for approval from the employee's manager and HR. Check-ins open once it's approved."
              : `A target change to ${v(g.pendingRequest.toTarget ?? g.target)} is waiting for approval.`}
          </div>
        ) : null}

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Stat
            label="Target"
            value={v(g.target)}
            foot={g.baseline !== null ? `Baseline ${v(g.baseline)}` : "No baseline"}
          />
          <Stat
            label="Actual"
            value={v(g.actual)}
            foot={g.lastCheckIn ? `As of ${fmtDate(g.lastCheckIn.date)}` : "No check-ins yet"}
          />
          <Stat
            label="Achievement"
            value={`${g.achievement.toFixed(1)}%`}
            foot={
              g.cumulative && g.paceAchievement !== g.achievement
                ? `${g.paceAchievement.toFixed(1)}% of pace`
                : g.direction === "higher"
                  ? "Higher is better"
                  : "Lower is better"
            }
          />
          <Stat
            label={g.level === "individual" ? "Weight" : "Aligned goals"}
            value={g.level === "individual" ? `${g.weight ?? 0}%` : String(g.children.length)}
            foot={
              g.level === "individual" ? `KPI set totals ${g.ownerWeightTotal}%` : "Cascaded below"
            }
          />
        </div>

        <div>
          <div className="mb-1 flex items-center gap-1.5 text-xs text-muted-foreground">
            Progress against {g.cumulative ? "pace" : "target"}
            <InfoTip>
              {g.cumulative
                ? "Cumulative KPI: achievement is compared with the share of the period that has passed, so 50% of an annual target by end of June is on pace. "
                : ""}
              {HEALTH_RULE}
            </InfoTip>
          </div>
          <AchievementBar value={g.paceAchievement} health={g.health} />
        </div>

        <div>
          <h3 className="mb-2 text-sm font-semibold">Owner</h3>
          {owner ? <EmployeeCell employee={owner} /> : null}
          {g.description ? (
            <p className="mt-3 text-sm text-muted-foreground">{g.description}</p>
          ) : null}
        </div>

        {series.length > 1 ? (
          <div>
            <h3 className="mb-2 text-sm font-semibold">Trend</h3>
            <div className="h-44 rounded-lg border p-2">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={series} margin={{ top: 8, right: 12, bottom: 0, left: 0 }}>
                  <CartesianGrid stroke={CHART.grid} vertical={false} />
                  <XAxis dataKey="label" {...axisProps} />
                  <YAxis
                    {...axisProps}
                    width={64}
                    tickFormatter={(n: number) => v(n)}
                    domain={["auto", "auto"]}
                  />
                  <RTooltip
                    formatter={(n) => [v(Number(n)), "Value"]}
                    labelFormatter={(l) => String(l)}
                  />
                  {!g.cumulative ? (
                    <ReferenceLine
                      y={g.target}
                      stroke={CHART.green}
                      strokeDasharray="4 4"
                      label={{
                        value: "Target",
                        fontSize: 11,
                        fill: CHART.green,
                        position: "insideTopRight",
                      }}
                    />
                  ) : null}
                  <Line
                    type="monotone"
                    dataKey="value"
                    stroke={CHART.plum}
                    strokeWidth={2}
                    dot={{ r: 3 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>
        ) : null}

        <div>
          <h3 className="mb-2 flex items-center gap-1.5 text-sm font-semibold">
            <GitBranch className="h-4 w-4 text-muted-foreground" /> Alignment
          </h3>
          <div className="space-y-1.5">
            {g.parent ? (
              <button
                type="button"
                onClick={() => onNavigate(g.parent!.id)}
                className="flex w-full cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-left text-sm hover:bg-muted/60"
              >
                <CornerLeftUp className="h-4 w-4 shrink-0 text-muted-foreground" />
                <LevelChip level={g.parent.level} />
                <span className="min-w-0 flex-1 truncate">{g.parent.name}</span>
                <span className="text-xs tabular text-muted-foreground">
                  {g.parent.paceAchievement.toFixed(0)}%
                </span>
              </button>
            ) : (
              <p className="text-sm text-muted-foreground">Not aligned to a higher-level goal.</p>
            )}
            {g.children.length ? (
              <div className="max-h-56 overflow-y-auto rounded-lg border">
                {g.children.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => onNavigate(c.id)}
                    className="flex w-full cursor-pointer items-center gap-2 border-b px-3 py-2 text-left text-sm last:border-b-0 hover:bg-muted/60"
                  >
                    <LevelChip level={c.level} />
                    <span className="min-w-0 flex-1 truncate">
                      {c.name}
                      <span className="text-muted-foreground">
                        {" "}
                        ({employeeById(c.ownerId)?.fullName})
                      </span>
                    </span>
                    <AchievementBar
                      value={c.paceAchievement}
                      health={c.health}
                      className="w-36 min-w-0"
                    />
                  </button>
                ))}
              </div>
            ) : null}
          </div>
        </div>

        <div>
          <h3 className="mb-3 flex items-center gap-1.5 text-sm font-semibold">
            <MessageSquareText className="h-4 w-4 text-muted-foreground" /> Check-ins (
            {g.checkIns.length})
          </h3>
          {g.checkIns.length ? (
            <ol className="relative space-y-4 border-l pl-5">
              {g.checkIns.map((c, i) => {
                const prev = g.checkIns[i + 1];
                const delta = prev ? c.value - prev.value : null;
                const by = employeeById(c.byId);
                return (
                  <li key={c.id} className="relative">
                    <span className="absolute -left-[1.6rem] top-1 h-2.5 w-2.5 rounded-full border-2 border-card bg-plum" />
                    <div className="flex flex-wrap items-baseline gap-x-2 text-sm">
                      <span className="font-semibold tabular">{v(c.value)}</span>
                      {delta !== null && delta !== 0 ? (
                        <span
                          className={cn(
                            "text-xs tabular",
                            delta > 0 === (g.direction === "higher")
                              ? "text-success"
                              : "text-danger",
                          )}
                        >
                          {delta > 0 ? "+" : "-"}
                          {fmtGoalValue(g.unit, g.unitLabel, Math.abs(delta))}
                        </span>
                      ) : null}
                      <span className="text-xs text-muted-foreground">
                        {fmtDate(c.date)}, by {by?.fullName ?? "-"}
                      </span>
                    </div>
                    {c.note ? (
                      <p className="mt-0.5 text-sm text-muted-foreground">{c.note}</p>
                    ) : null}
                  </li>
                );
              })}
            </ol>
          ) : (
            <p className="text-sm text-muted-foreground">No check-ins recorded yet.</p>
          )}
        </div>

        {g.requests.length ? (
          <div>
            <h3 className="mb-2 text-sm font-semibold">Approval history</h3>
            <div className="space-y-2">
              {g.requests.map((r) => (
                <div key={r.id} className="rounded-lg border px-3 py-2.5 text-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-medium">
                      {r.kind}
                      {r.kind === "Target change"
                        ? `: ${v(r.fromTarget ?? 0)} to ${v(r.toTarget ?? 0)}`
                        : ""}
                    </span>
                    <StatusBadge>
                      {r.status === "pending"
                        ? "Pending"
                        : r.status === "approved"
                          ? "Approved"
                          : "Rejected"}
                    </StatusBadge>
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Submitted {fmtDate(r.submittedAt)}. {r.reason}
                  </p>
                  {r.steps
                    .filter((s) => s.note)
                    .map((s, i) => (
                      <p key={i} className="mt-1 text-xs">
                        <span className="font-medium">{employeeById(s.approverId)?.fullName}:</span>{" "}
                        {s.note}
                      </p>
                    ))}
                </div>
              ))}
            </div>
          </div>
        ) : null}

        <DetailList
          columns={3}
          items={[
            {
              label: "Unit",
              value:
                g.unit === "idr"
                  ? "Currency (IDR)"
                  : g.unit === "percent"
                    ? "Percentage"
                    : `Number${g.unitLabel ? ` (${g.unitLabel})` : ""}`,
            },
            {
              label: "Direction",
              value: g.direction === "higher" ? "Higher is better" : "Lower is better",
            },
            {
              label: "Measured",
              value: g.cumulative ? "Cumulative over the period" : "Point in time",
            },
            { label: "Created", value: fmtDate(g.createdAt) },
            { label: "Created by", value: employeeById(g.createdById)?.fullName ?? "-" },
            { label: "Last update", value: g.lastCheckIn ? fmtRelative(g.lastCheckIn.date) : "-" },
          ]}
        />
      </div>

      <CheckInDialog goal={g} open={checkIn} onOpenChange={setCheckIn} actorId={employee.id} />
      <TargetChangeDialog goal={g} open={change} onOpenChange={setChange} actorId={employee.id} />
      <AlertDialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this goal?</AlertDialogTitle>
            <AlertDialogDescription>
              "{g.name}" and its {g.checkIns.length} check-ins will be removed. Review cycles that
              have already frozen KPI results keep their snapshot.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={(e) => {
                e.preventDefault();
                delM
                  .run(g.id)
                  .then(() => {
                    toast.success("Goal deleted");
                    setConfirmDelete(false);
                    onDeleted();
                  })
                  .catch((err) => {
                    toast.error(errMsg(err));
                    setConfirmDelete(false);
                  });
              }}
            >
              Delete goal
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function Stat({ label, value, foot }: { label: string; value: string; foot?: string }) {
  return (
    <div className="rounded-lg border px-3 py-2.5">
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className="mt-0.5 truncate text-base font-bold tabular">{value}</div>
      {foot ? (
        <div className="mt-0.5 truncate text-[11px] text-muted-foreground">{foot}</div>
      ) : null}
    </div>
  );
}

// ── Check-in ──────────────────────────────────────────────────────────────

export function CheckInDialog({
  goal,
  open,
  onOpenChange,
  actorId,
}: {
  goal: GoalRow;
  open: boolean;
  onOpenChange: (o: boolean) => void;
  actorId: string;
}) {
  const [value, setValue] = useState("");
  const [note, setNote] = useState("");
  const [date, setDate] = useState(day(0));
  const m = useMutation(checkInGoal);
  useEffect(() => {
    if (open) {
      setValue(String(goal.actual));
      setNote("");
      setDate(day(0));
    }
  }, [open, goal.actual]);
  const num = Number(value);
  const valid = value.trim() !== "" && Number.isFinite(num) && num >= 0;
  const preview = valid ? achievementOf({ ...goal, actual: num }) : null;
  const share =
    goal.cumulative && goal.paceAchievement > 0 ? goal.achievement / goal.paceAchievement : 1;
  const previewHealth = preview !== null ? healthOf(preview / Math.max(share, 0.02)) : null;
  const submit = () =>
    m
      .run(goal.id, { value: num, note, date }, actorId)
      .then((r) => {
        toast.success(`Check-in saved. ${r.name} is ${r.health?.toLowerCase() ?? "updated"}.`);
        onOpenChange(false);
      })
      .catch((e) => toast.error(errMsg(e)));
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Check in</DialogTitle>
          <DialogDescription>
            {goal.name}. Enter the current total, not the change since the last check-in.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="grid gap-1.5">
              <Label htmlFor="ci-value">
                Current value{" "}
                {goal.unit === "idr"
                  ? "(Rp)"
                  : goal.unit === "percent"
                    ? "(%)"
                    : goal.unitLabel
                      ? `(${goal.unitLabel})`
                      : ""}
              </Label>
              <Input
                id="ci-value"
                type="number"
                inputMode="decimal"
                value={value}
                onChange={(e) => setValue(e.target.value)}
              />
              {!valid && value !== "" ? (
                <p className="text-xs text-danger">Enter a number of 0 or more.</p>
              ) : null}
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="ci-date">Effective date</Label>
              <Input
                id="ci-date"
                type="date"
                max={day(0)}
                value={date}
                onChange={(e) => setDate(e.target.value)}
              />
            </div>
          </div>
          <div className="rounded-lg bg-muted/60 px-3 py-2.5 text-sm">
            <div className="flex items-center justify-between gap-3">
              <span className="text-muted-foreground">
                Target {fmtGoalValue(goal.unit, goal.unitLabel, goal.target)}
              </span>
              {preview !== null ? (
                <span className="flex items-center gap-2 font-medium tabular">
                  {preview.toFixed(1)}% achieved <HealthBadge health={previewHealth} />
                </span>
              ) : null}
            </div>
            {preview !== null ? (
              <Meter
                value={(Math.min(preview, 130) / 130) * 100}
                className="mt-2"
                color={
                  previewHealth === "On track"
                    ? "bg-success"
                    : previewHealth === "At risk"
                      ? "bg-warning"
                      : "bg-danger"
                }
              />
            ) : null}
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="ci-note">Note</Label>
            <Textarea
              id="ci-note"
              rows={3}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="What moved the number, and what's next?"
            />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={!valid || m.pending}>
            {m.pending ? "Saving" : "Save check-in"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function TargetChangeDialog({
  goal,
  open,
  onOpenChange,
  actorId,
}: {
  goal: GoalRow;
  open: boolean;
  onOpenChange: (o: boolean) => void;
  actorId: string;
}) {
  const [target, setTarget] = useState("");
  const [reason, setReason] = useState("");
  const m = useMutation(requestTargetChange);
  useEffect(() => {
    if (open) {
      setTarget(String(goal.target));
      setReason("");
    }
  }, [open, goal.target]);
  const submit = () =>
    m
      .run(goal.id, Number(target), reason, actorId)
      .then(() => {
        toast.success(
          goal.level === "individual" ? "Target change sent for approval" : "Target updated",
        );
        onOpenChange(false);
      })
      .catch((e) => toast.error(errMsg(e)));
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Change target</DialogTitle>
          <DialogDescription>
            {goal.level === "individual"
              ? "Target changes to individual KPIs go to the employee's manager and HR for approval."
              : "Company and department targets change immediately."}
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-4">
          <div className="grid gap-1.5">
            <Label htmlFor="tc-target">New target</Label>
            <Input
              id="tc-target"
              type="number"
              value={target}
              onChange={(e) => setTarget(e.target.value)}
            />
            <p className="text-xs text-muted-foreground">
              Current target {fmtGoalValue(goal.unit, goal.unitLabel, goal.target)}
            </p>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="tc-reason">Reason</Label>
            <Textarea
              id="tc-reason"
              rows={3}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="What changed since the target was set?"
            />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={m.pending || !target || !reason.trim()}>
            {goal.level === "individual" ? "Send for approval" : "Update target"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ── Decide on a goal request ──────────────────────────────────────────────

export function DecideDialog({
  request,
  decision,
  onClose,
}: {
  request: GoalRequestRow | null;
  decision: "approved" | "rejected";
  onClose: () => void;
}) {
  const { employee } = useSession();
  const [note, setNote] = useState("");
  const m = useMutation(decideGoal);
  useEffect(() => setNote(""), [request?.id, decision]);
  if (!request) return null;
  const g = request.goal;
  return (
    <Dialog open={!!request} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {decision === "approved" ? "Approve request" : "Reject request"}
          </DialogTitle>
          <DialogDescription>
            {request.kind}: {g.name} for {employeeById(request.requesterId)?.fullName}.
            {request.kind === "Target change"
              ? ` Target ${fmtGoalValue(g.unit, g.unitLabel, request.fromTarget ?? 0)} to ${fmtGoalValue(g.unit, g.unitLabel, request.toTarget ?? 0)}.`
              : ` Target ${fmtGoalValue(g.unit, g.unitLabel, g.target)}, weight ${g.weight ?? 0}%.`}
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-1.5">
          <Label htmlFor="dec-note">
            {decision === "approved" ? "Note (optional)" : "Reason for rejection"}
          </Label>
          <Textarea id="dec-note" rows={3} value={note} onChange={(e) => setNote(e.target.value)} />
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant={decision === "approved" ? "default" : "destructive"}
            disabled={m.pending || (decision === "rejected" && !note.trim())}
            onClick={() =>
              m
                .run(request.id, decision, employee.id, note || undefined)
                .then(() => {
                  toast.success(decision === "approved" ? "Request approved" : "Request rejected");
                  onClose();
                })
                .catch((e) => toast.error(errMsg(e)))
            }
          >
            {decision === "approved" ? "Approve" : "Reject"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ── New goal ──────────────────────────────────────────────────────────────

export function NewGoalDialog({
  open,
  onOpenChange,
  goals,
  defaultOwnerId,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  goals: GoalRow[];
  defaultOwnerId?: string | null;
}) {
  const session = useSession();
  const Y = today().getFullYear();
  const [level, setLevel] = useState<GoalLevel>("individual");
  const [ownerId, setOwnerId] = useState<string | null>(null);
  const [entityId, setEntityId] = useState(session.entityIdsInView[0] ?? "ent-sbp");
  const [departmentId, setDepartmentId] = useState<string>("");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState<GoalCategory>("Internal process");
  const [parentId, setParentId] = useState<string>("none");
  const [unit, setUnit] = useState<GoalUnit>("percent");
  const [unitLabel, setUnitLabel] = useState("");
  const [direction, setDirection] = useState<Direction>("higher");
  const [baseline, setBaseline] = useState("");
  const [target, setTarget] = useState("");
  const [cumulative, setCumulative] = useState(false);
  const [weight, setWeight] = useState("10");
  const [start, setStart] = useState(`${Y}-01-01`);
  const [end, setEnd] = useState(`${Y}-12-31`);
  const [touched, setTouched] = useState(false);
  const m = useMutation(createGoal);

  useEffect(() => {
    if (!open) return;
    setLevel("individual");
    setOwnerId(defaultOwnerId ?? null);
    setName("");
    setDescription("");
    setParentId("none");
    setBaseline("");
    setTarget("");
    setWeight("10");
    setTouched(false);
  }, [open, defaultOwnerId]);

  const owner = ownerId ? employeeById(ownerId) : undefined;
  const effEntity = level === "individual" ? owner?.entityId : entityId;
  const weights = useApi(
    () => (ownerId && level === "individual" ? ownerWeights(ownerId) : Promise.resolve(null)),
    [ownerId, level, open],
  );

  const parentOptions = useMemo(() => {
    if (!effEntity) return [];
    if (level === "individual")
      return goals.filter(
        (g) =>
          g.approval === "approved" &&
          ((g.level === "department" &&
            g.entityId === effEntity &&
            (!owner || g.departmentId === owner.departmentId)) ||
            (g.level === "company" && g.entityId === effEntity)),
      );
    if (level === "department")
      return goals.filter((g) => g.level === "company" && g.entityId === effEntity);
    return goals.filter((g) => g.level === "company" && g.entityId === "ent-sbp" && !g.parentId);
  }, [goals, level, effEntity, owner]);

  const deptOptions = departments.filter((d) => d.entityIds.includes(entityId));
  const tNum = Number(target);
  const bNum = baseline.trim() === "" ? null : Number(baseline);
  const wNum = Number(weight);
  const used = (weights.data?.approved ?? 0) + (weights.data?.pending ?? 0);
  const errors: Record<string, string> = {};
  if (!name.trim()) errors.name = "Enter a goal name.";
  if (level === "individual" && !ownerId) errors.owner = "Choose the goal owner.";
  if (level !== "individual" && !ownerId) errors.owner = "Choose who owns this goal.";
  if (level === "department" && !departmentId) errors.department = "Choose a department.";
  if (target.trim() === "" || !Number.isFinite(tNum)) errors.target = "Enter a target.";
  if (bNum !== null && Number.isFinite(tNum)) {
    if (direction === "higher" && tNum <= bNum)
      errors.target = "Must be above the baseline for a higher-is-better KPI.";
    if (direction === "lower" && tNum >= bNum)
      errors.target = "Must be below the baseline for a lower-is-better KPI.";
  }
  if (level === "individual") {
    if (!(wNum > 0 && wNum <= 100)) errors.weight = "Enter a weight from 1 to 100.";
    else if (used + wNum > 100)
      errors.weight = `Total would be ${used + wNum}%. Only ${Math.max(0, 100 - used)}% is left.`;
  }
  if (end <= start) errors.end = "Must be after the start date.";
  const show = (k: string) =>
    touched && errors[k] ? <p className="text-xs text-danger">{errors[k]}</p> : null;

  const submit = () => {
    setTouched(true);
    if (Object.keys(errors).length) return;
    m.run(
      {
        level,
        name,
        description,
        category,
        entityId: effEntity ?? entityId,
        departmentId:
          level === "company"
            ? null
            : level === "department"
              ? departmentId
              : (owner?.departmentId ?? null),
        ownerId: ownerId!,
        parentId: parentId === "none" ? null : parentId,
        unit,
        unitLabel: unit === "number" ? unitLabel.trim() : "",
        direction,
        baseline: bNum,
        target: tNum,
        cumulative,
        weight: level === "individual" ? wNum : null,
        periodStart: start,
        periodEnd: end,
      },
      session.employee.id,
    )
      .then((r) => {
        toast.success(r.pendingApproval ? "Goal submitted for approval" : "Goal created");
        onOpenChange(false);
      })
      .catch((e) => toast.error(errMsg(e)));
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>New goal</DialogTitle>
          <DialogDescription>
            Company goals cascade to departments, and department goals cascade to individual KPIs.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-5">
          <div className="grid gap-1.5">
            <Label>Goal level</Label>
            <Segmented
              value={level}
              onChange={(v) => {
                setLevel(v);
                setParentId("none");
                setOwnerId(v === "individual" ? (defaultOwnerId ?? null) : null);
              }}
              options={[
                { value: "individual", label: "Individual KPI" },
                { value: "department", label: "Department" },
                { value: "company", label: "Company" },
              ]}
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            {level !== "individual" ? (
              <div className="grid gap-1.5">
                <Label>Company</Label>
                <Select
                  value={entityId}
                  onValueChange={(v) => {
                    setEntityId(v);
                    setDepartmentId("");
                    setParentId("none");
                  }}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {entities
                      .filter((e) => session.allowedEntities.some((a) => a.id === e.id))
                      .map((e) => (
                        <SelectItem key={e.id} value={e.id}>
                          {e.legalName}
                        </SelectItem>
                      ))}
                  </SelectContent>
                </Select>
              </div>
            ) : null}
            {level === "department" ? (
              <div className="grid gap-1.5">
                <Label>Department</Label>
                <Select value={departmentId} onValueChange={setDepartmentId}>
                  <SelectTrigger>
                    <SelectValue placeholder="Select department" />
                  </SelectTrigger>
                  <SelectContent>
                    {deptOptions.map((d) => (
                      <SelectItem key={d.id} value={d.id}>
                        {d.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {show("department")}
              </div>
            ) : null}
            <div className="grid gap-1.5">
              <Label>{level === "individual" ? "Employee" : "Goal owner"}</Label>
              <EmployeePicker
                value={ownerId}
                onChange={(id) => {
                  setOwnerId(id);
                  setParentId("none");
                }}
                filter={(e) =>
                  session.entityIdsInView.includes(e.entityId) &&
                  (level === "individual" || e.entityId === entityId)
                }
              />
              {show("owner")}
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-[1fr_12rem]">
            <div className="grid gap-1.5">
              <Label htmlFor="ng-name">Goal name</Label>
              <Input
                id="ng-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Picking accuracy"
              />
              {show("name")}
            </div>
            <div className="grid gap-1.5">
              <Label>Category</Label>
              <Select value={category} onValueChange={(v) => setCategory(v as GoalCategory)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {GOAL_CATEGORIES.map((c) => (
                    <SelectItem key={c} value={c}>
                      {c}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="ng-desc">Description</Label>
            <Textarea
              id="ng-desc"
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="How it's measured and where the data comes from"
            />
          </div>

          <div className="grid gap-1.5">
            <Label>Aligned to</Label>
            <Select value={parentId} onValueChange={setParentId} disabled={!effEntity}>
              <SelectTrigger>
                <SelectValue placeholder="Select a parent goal" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">Not aligned</SelectItem>
                {parentOptions.map((g) => (
                  <SelectItem key={g.id} value={g.id}>
                    {GOAL_LEVEL_LABEL[g.level]}: {g.name}
                    {g.departmentId ? ` (${departmentById(g.departmentId)?.name})` : ""}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="grid gap-4 rounded-lg border p-4">
            <div className="grid gap-4 sm:grid-cols-3">
              <div className="grid gap-1.5">
                <Label>Unit</Label>
                <Select value={unit} onValueChange={(v) => setUnit(v as GoalUnit)}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="percent">Percentage</SelectItem>
                    <SelectItem value="number">Number</SelectItem>
                    <SelectItem value="idr">Currency (IDR)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              {unit === "number" ? (
                <div className="grid gap-1.5">
                  <Label htmlFor="ng-ul">Unit label</Label>
                  <Input
                    id="ng-ul"
                    value={unitLabel}
                    onChange={(e) => setUnitLabel(e.target.value)}
                    placeholder="pcs, days, accounts"
                  />
                </div>
              ) : null}
              <div className="grid gap-1.5">
                <Label>Direction</Label>
                <RadioGroup
                  value={direction}
                  onValueChange={(v) => setDirection(v as Direction)}
                  className="flex h-9 items-center gap-4"
                >
                  <label className="flex cursor-pointer items-center gap-2 text-sm">
                    <RadioGroupItem value="higher" /> Higher is better
                  </label>
                  <label className="flex cursor-pointer items-center gap-2 text-sm">
                    <RadioGroupItem value="lower" /> Lower
                  </label>
                </RadioGroup>
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-3">
              <div className="grid gap-1.5">
                <Label htmlFor="ng-base">Baseline (optional)</Label>
                <Input
                  id="ng-base"
                  type="number"
                  value={baseline}
                  onChange={(e) => setBaseline(e.target.value)}
                  placeholder="Starting value"
                />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="ng-target">Target</Label>
                <Input
                  id="ng-target"
                  type="number"
                  value={target}
                  onChange={(e) => setTarget(e.target.value)}
                />
                {show("target")}
              </div>
              {level === "individual" ? (
                <div className="grid gap-1.5">
                  <Label htmlFor="ng-weight">Weight (%)</Label>
                  <Input
                    id="ng-weight"
                    type="number"
                    min={1}
                    max={100}
                    value={weight}
                    onChange={(e) => setWeight(e.target.value)}
                  />
                  {show("weight")}
                </div>
              ) : null}
            </div>
            <label className="flex cursor-pointer items-start gap-2 text-sm">
              <Checkbox
                checked={cumulative}
                onCheckedChange={(v) => setCumulative(!!v)}
                className="mt-0.5"
              />
              <span>
                Cumulative over the period
                <span className="block text-xs text-muted-foreground">
                  For totals that build up, like sales or output. Progress is measured against pace.
                </span>
              </span>
            </label>
            <p className="text-xs text-muted-foreground">
              Achievement is{" "}
              {bNum === null ? "actual ÷ target" : "progress from baseline to target"}
              {direction === "lower" ? ", inverted because lower is better" : ""}, capped at 150%.
            </p>
          </div>

          {level === "individual" && ownerId ? (
            <div className="rounded-lg bg-muted/50 p-4">
              <div className="mb-2 flex items-center justify-between text-sm">
                <span className="font-medium">KPI weights for {owner?.fullName}</span>
                <span
                  className={cn(
                    "tabular",
                    used + (wNum || 0) === 100
                      ? "text-success"
                      : used + (wNum || 0) > 100
                        ? "text-danger"
                        : "text-warning",
                  )}
                >
                  {used + (wNum || 0)}% of 100%
                </span>
              </div>
              <Meter
                value={used + (wNum || 0)}
                color={
                  used + (wNum || 0) > 100
                    ? "bg-danger"
                    : used + (wNum || 0) === 100
                      ? "bg-success"
                      : "bg-warning"
                }
              />
              <ul className="mt-3 space-y-1 text-xs">
                {weights.data?.goals.map((g) => (
                  <li key={g.id} className="flex justify-between gap-3">
                    <span className="truncate text-muted-foreground">
                      {g.name}
                      {g.approval === "pending" ? " (pending)" : ""}
                    </span>
                    <span className="tabular">{g.weight}%</span>
                  </li>
                ))}
                <li className="flex justify-between gap-3 font-medium">
                  <span>{name.trim() || "This goal"}</span>
                  <span className="tabular">{wNum || 0}%</span>
                </li>
              </ul>
            </div>
          ) : null}

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="grid gap-1.5">
              <Label htmlFor="ng-start">Start</Label>
              <Input
                id="ng-start"
                type="date"
                value={start}
                onChange={(e) => setStart(e.target.value)}
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="ng-end">End</Label>
              <Input id="ng-end" type="date" value={end} onChange={(e) => setEnd(e.target.value)} />
              {show("end")}
            </div>
          </div>

          {level === "individual" ? (
            <p className="flex items-start gap-2 text-xs text-muted-foreground">
              <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" /> Individual KPIs go to the
              employee's manager, then HR, for approval. They appear in the Inbox under Goals.
            </p>
          ) : null}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={m.pending}>
            {m.pending ? "Saving" : level === "individual" ? "Submit for approval" : "Create goal"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

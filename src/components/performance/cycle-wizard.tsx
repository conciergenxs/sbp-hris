import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { Check, ChevronLeft, ChevronRight, EyeOff, Users } from "lucide-react";
import { toast } from "sonner";
import { useApi, useMutation } from "@/lib/use-api";
import { useSession } from "@/lib/session";
import { fmtDate, num } from "@/lib/format";
import { cn } from "@/lib/utils";
import { addDays, day, parseYmd, today, ymd } from "@/mocks/dates";
import { departments, entityById } from "@/mocks/data/company";
import {
  createCycle,
  DEFAULT_SCALE,
  listTemplates,
  previewParticipants,
  REVIEWER_LABEL,
  REVIEWER_TYPES,
  type NewCycleInput,
  type ReviewerType,
  type ScaleLevel,
} from "@/lib/api/performance";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Switch } from "@/components/ui/switch";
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
import { REVIEWER_COLOR } from "@/components/performance/common";

const STEPS = ["Basics", "Participants", "Scoring", "Questionnaire", "Timeline"] as const;

const REVIEWER_HELP: Record<ReviewerType, string> = {
  self: "The employee rates themselves. Useful for blind-spot analysis.",
  manager: "The line manager from the reporting line. Required.",
  peer: "Colleagues at a similar level, suggested from the same team, department or another SBP company.",
  report: "People who report to the employee. Skipped automatically for individual contributors.",
};

function initial(): NewCycleInput {
  const Y = today().getFullYear();
  const start = day(7);
  return {
    name: "",
    purpose: "Performance review",
    description: "",
    periodStart: `${Y + 1}-01-01`,
    periodEnd: `${Y + 1}-06-30`,
    reviewStart: start,
    reviewEnd: ymd(addDays(parseYmd(start), 21)),
    selfDue: ymd(addDays(parseYmd(start), 7)),
    calibrationDate: ymd(addDays(parseYmd(start), 28)),
    publishDate: ymd(addDays(parseYmd(start), 35)),
    entityIds: [],
    departmentIds: [],
    includeProbation: false,
    includeOperators: false,
    templateId: "tpl-360",
    scale: DEFAULT_SCALE.map((s) => ({ ...s })),
    weights: { kpi: 60, competency: 40 },
    reviewerTypes: ["self", "manager", "peer", "report"],
    reviewerWeights: { self: 10, manager: 50, peer: 20, report: 20 },
    anonymous: { peer: true, report: true },
    minAnonymous: 2,
    maxPeers: 3,
    reminders: { enabled: true, everyDays: 3, beforeDueDays: 2 },
    launchNow: false,
  };
}

export function CreateCycleDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
}) {
  const session = useSession();
  const navigate = useNavigate();
  const [step, setStep] = useState(0);
  const [f, setF] = useState<NewCycleInput>(initial);
  const [touched, setTouched] = useState(false);
  const templates = useApi(() => listTemplates(), []);
  const m = useMutation(createCycle);

  useEffect(() => {
    if (open) {
      setStep(0);
      setTouched(false);
      setF({ ...initial(), entityIds: session.entityIdsInView });
    }
  }, [open, session.entityIdsInView]);

  const preview = useApi(
    () =>
      previewParticipants({
        entityIds: f.entityIds,
        departmentIds: f.departmentIds,
        includeProbation: f.includeProbation,
        includeOperators: f.includeOperators,
      }),
    [f.entityIds.join(","), f.departmentIds.join(","), f.includeProbation, f.includeOperators],
  );

  const set = <K extends keyof NewCycleInput>(k: K, v: NewCycleInput[K]) =>
    setF((s) => ({ ...s, [k]: v }));
  const rwSum = f.reviewerTypes.reduce((s, t) => s + (f.reviewerWeights[t] || 0), 0);
  const tpl = templates.data?.find((t) => t.id === f.templateId);

  const stepErrors = useMemo(() => {
    const e: string[] = [];
    if (step === 0) {
      if (!f.name.trim()) e.push("Enter a cycle name.");
      if (f.periodEnd <= f.periodStart) e.push("The period must end after it starts.");
    }
    if (step === 1) {
      if (!f.entityIds.length) e.push("Choose at least one company.");
      if (preview.data && preview.data.total === 0) e.push("No employees match these filters.");
    }
    if (step === 2) {
      if (f.weights.kpi + f.weights.competency !== 100)
        e.push("KPI and competency weights must total 100%.");
      if (!f.reviewerTypes.includes("manager")) e.push("Manager review is required.");
      if (rwSum !== 100) e.push(`Reviewer weights total ${rwSum}%. They must total 100%.`);
    }
    if (step === 3) {
      if (f.scale.some((s) => !s.label.trim())) e.push("Give every rating level a label.");
    }
    if (step === 4) {
      if (f.reviewEnd < f.reviewStart) e.push("The review window must end after it opens.");
      if (
        f.reviewerTypes.includes("self") &&
        (f.selfDue < f.reviewStart || f.selfDue > f.reviewEnd)
      )
        e.push("Self reviews must be due inside the review window.");
      if (f.calibrationDate < f.reviewEnd) e.push("Calibration should be after reviews close.");
      if (f.publishDate < f.calibrationDate) e.push("Publish after calibration.");
    }
    return e;
  }, [step, f, rwSum, preview.data]);

  const next = () => {
    setTouched(true);
    if (stepErrors.length) return;
    setTouched(false);
    setStep((s) => s + 1);
  };

  const submit = () => {
    setTouched(true);
    if (stepErrors.length) return;
    m.run(f, session.employee.id)
      .then((r) => {
        toast.success(
          f.launchNow
            ? `Cycle launched for ${num(r.participants)} employees`
            : `Cycle scheduled for ${num(r.participants)} employees`,
        );
        onOpenChange(false);
        navigate({ to: "/performance/reviews/$cycleId", params: { cycleId: r.id } });
      })
      .catch((e) => toast.error(e instanceof Error ? e.message : "Couldn't create the cycle."));
  };

  const toggleType = (t: ReviewerType, on: boolean) => {
    if (t === "manager") return;
    setF((s) => ({
      ...s,
      reviewerTypes: on
        ? REVIEWER_TYPES.filter((x) => x === t || s.reviewerTypes.includes(x))
        : s.reviewerTypes.filter((x) => x !== t),
    }));
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[92vh] flex-col gap-0 p-0 sm:max-w-3xl">
        <DialogHeader className="border-b px-6 pb-4 pt-6">
          <DialogTitle>New review cycle</DialogTitle>
          <DialogDescription>
            Set who is reviewed, how the final score is built and when each step happens.
          </DialogDescription>
          <ol className="mt-3 flex flex-wrap gap-x-4 gap-y-2">
            {STEPS.map((s, i) => (
              <li key={s} className="flex items-center gap-2 text-xs">
                <span
                  className={cn(
                    "flex h-5 w-5 items-center justify-center rounded-full text-[11px] font-semibold",
                    i < step
                      ? "bg-success text-white"
                      : i === step
                        ? "bg-primary text-white"
                        : "bg-muted text-muted-foreground",
                  )}
                >
                  {i < step ? <Check className="h-3 w-3" /> : i + 1}
                </span>
                <span
                  className={cn(
                    i === step ? "font-semibold text-foreground" : "text-muted-foreground",
                  )}
                >
                  {s}
                </span>
              </li>
            ))}
          </ol>
        </DialogHeader>

        <div className="flex-1 overflow-y-auto px-6 py-5">
          {step === 0 ? (
            <div className="grid gap-4">
              <div className="grid gap-1.5">
                <Label htmlFor="cy-name">Cycle name</Label>
                <Input
                  id="cy-name"
                  value={f.name}
                  onChange={(e) => set("name", e.target.value)}
                  placeholder={`e.g. Mid-year review ${today().getFullYear() + 1}`}
                />
              </div>
              <div className="grid gap-1.5">
                <Label>Purpose</Label>
                <Select
                  value={f.purpose}
                  onValueChange={(v) => set("purpose", v as NewCycleInput["purpose"])}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Performance review">
                      Performance review (KPI + 360 competencies)
                    </SelectItem>
                    <SelectItem value="Probation review">Probation review</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="cy-desc">Description</Label>
                <Textarea
                  id="cy-desc"
                  rows={2}
                  value={f.description}
                  onChange={(e) => set("description", e.target.value)}
                  placeholder="Shown to reviewers on their task list"
                />
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="grid gap-1.5">
                  <Label htmlFor="cy-ps">Performance period start</Label>
                  <Input
                    id="cy-ps"
                    type="date"
                    value={f.periodStart}
                    onChange={(e) => set("periodStart", e.target.value)}
                  />
                </div>
                <div className="grid gap-1.5">
                  <Label htmlFor="cy-pe">Performance period end</Label>
                  <Input
                    id="cy-pe"
                    type="date"
                    value={f.periodEnd}
                    onChange={(e) => set("periodEnd", e.target.value)}
                  />
                </div>
              </div>
              <p className="text-xs text-muted-foreground">
                KPIs are scored on achievement within this period. Achievement is frozen when the
                period closes.
              </p>
            </div>
          ) : null}

          {step === 1 ? (
            <div className="grid gap-5">
              <div className="grid gap-2">
                <Label>Companies</Label>
                <div className="grid gap-2 sm:grid-cols-2">
                  {session.allowedEntities.map((e) => (
                    <label
                      key={e.id}
                      className="flex cursor-pointer items-center gap-2.5 rounded-lg border px-3 py-2.5 text-sm hover:bg-muted/50"
                    >
                      <Checkbox
                        checked={f.entityIds.includes(e.id)}
                        onCheckedChange={(v) =>
                          set(
                            "entityIds",
                            v ? [...f.entityIds, e.id] : f.entityIds.filter((x) => x !== e.id),
                          )
                        }
                      />
                      <span className="min-w-0">
                        <span className="block truncate font-medium">{e.legalName}</span>
                        <span className="block truncate text-xs text-muted-foreground">
                          {e.description}
                        </span>
                      </span>
                    </label>
                  ))}
                </div>
              </div>
              <div className="grid gap-2">
                <div className="flex items-center justify-between">
                  <Label>Departments</Label>
                  {f.departmentIds.length ? (
                    <button
                      type="button"
                      className="cursor-pointer text-xs text-primary hover:underline"
                      onClick={() => set("departmentIds", [])}
                    >
                      Include all departments
                    </button>
                  ) : (
                    <span className="text-xs text-muted-foreground">All departments included</span>
                  )}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {departments
                    .filter(
                      (d) => d.entityIds.some((x) => f.entityIds.includes(x)) && d.id !== "dep-bod",
                    )
                    .map((d) => {
                      const on = f.departmentIds.includes(d.id);
                      return (
                        <button
                          key={d.id}
                          type="button"
                          onClick={() =>
                            set(
                              "departmentIds",
                              on
                                ? f.departmentIds.filter((x) => x !== d.id)
                                : [...f.departmentIds, d.id],
                            )
                          }
                          className={cn(
                            "cursor-pointer rounded-full border px-3 py-1 text-xs transition-colors",
                            on
                              ? "border-primary bg-magenta-soft text-primary"
                              : "bg-card text-muted-foreground hover:text-foreground",
                          )}
                        >
                          {d.name}
                        </button>
                      );
                    })}
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="flex cursor-pointer items-start gap-2.5 text-sm">
                  <Switch
                    checked={f.includeOperators}
                    onCheckedChange={(v) => set("includeOperators", v)}
                  />
                  <span>
                    Include operators
                    <span className="block text-xs text-muted-foreground">
                      Production, plating, assembly and warehouse operators.
                    </span>
                  </span>
                </label>
                <label className="flex cursor-pointer items-start gap-2.5 text-sm">
                  <Switch
                    checked={f.includeProbation}
                    onCheckedChange={(v) => set("includeProbation", v)}
                  />
                  <span>
                    Include employees on probation
                    <span className="block text-xs text-muted-foreground">
                      They're normally covered by the rolling probation review.
                    </span>
                  </span>
                </label>
              </div>
              <div className="rounded-lg bg-muted/60 p-4">
                <div className="flex items-center gap-2 text-sm font-semibold">
                  <Users className="h-4 w-4 text-plum" />{" "}
                  {preview.data
                    ? `${num(preview.data.total)} employees will be reviewed`
                    : "Counting employees"}
                </div>
                <div className="mt-2 flex flex-wrap gap-2 text-xs text-muted-foreground">
                  {preview.data?.byEntity.map((x) => (
                    <span key={x.entityId} className="rounded-full bg-card px-2 py-0.5">
                      {entityById(x.entityId)?.code} {num(x.count)}
                    </span>
                  ))}
                </div>
                <p className="mt-2 text-xs text-muted-foreground">
                  Reviewers are suggested automatically from the reporting line, and can be edited
                  per employee after the cycle is created, including reviewers from another SBP
                  company.
                </p>
              </div>
            </div>
          ) : null}

          {step === 2 ? (
            <div className="grid gap-6">
              <div>
                <h4 className="text-sm font-semibold">Final score components</h4>
                <p className="mb-3 text-xs text-muted-foreground">
                  Final score = KPI score × KPI weight + 360 competency score × competency weight.
                </p>
                <div className="grid gap-4 sm:grid-cols-2">
                  <WeightInput
                    label="KPI score"
                    value={f.weights.kpi}
                    onChange={(v) => set("weights", { kpi: v, competency: 100 - v })}
                  />
                  <WeightInput
                    label="360 competency score"
                    value={f.weights.competency}
                    onChange={(v) => set("weights", { competency: v, kpi: 100 - v })}
                  />
                </div>
              </div>
              <div>
                <div className="mb-1 flex items-center justify-between">
                  <h4 className="text-sm font-semibold">Reviewer types and weights</h4>
                  <span
                    className={cn(
                      "text-xs font-medium tabular",
                      rwSum === 100 ? "text-success" : "text-danger",
                    )}
                  >
                    Total {rwSum}%
                  </span>
                </div>
                <p className="mb-3 text-xs text-muted-foreground">
                  Each group's average is weighted into the 360 score. If a group has no usable
                  responses, its weight is shared pro rata among the others.
                </p>
                <div className="space-y-2">
                  {REVIEWER_TYPES.map((t) => {
                    const on = f.reviewerTypes.includes(t);
                    return (
                      <div
                        key={t}
                        className={cn(
                          "flex flex-wrap items-center gap-3 rounded-lg border px-3 py-2.5",
                          !on && "opacity-60",
                        )}
                      >
                        <Switch
                          checked={on}
                          disabled={t === "manager"}
                          onCheckedChange={(v) => toggleType(t, v)}
                          aria-label={`Use ${REVIEWER_LABEL[t]} reviews`}
                        />
                        <span
                          className="h-2.5 w-2.5 rounded-full"
                          style={{ background: REVIEWER_COLOR[t] }}
                        />
                        <div className="min-w-0 flex-1">
                          <div className="text-sm font-medium">{REVIEWER_LABEL[t]}</div>
                          <div className="text-xs text-muted-foreground">{REVIEWER_HELP[t]}</div>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <Input
                            type="number"
                            min={0}
                            max={100}
                            disabled={!on}
                            className="h-8 w-20 text-right"
                            value={on ? f.reviewerWeights[t] : 0}
                            onChange={(e) =>
                              set("reviewerWeights", {
                                ...f.reviewerWeights,
                                [t]: Math.max(0, Math.min(100, Number(e.target.value) || 0)),
                              })
                            }
                            aria-label={`${REVIEWER_LABEL[t]} weight`}
                          />
                          <span className="text-sm text-muted-foreground">%</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
              {f.reviewerTypes.includes("peer") || f.reviewerTypes.includes("report") ? (
                <div className="grid gap-3 rounded-lg border p-4">
                  <h4 className="flex items-center gap-2 text-sm font-semibold">
                    <EyeOff className="h-4 w-4 text-muted-foreground" /> Anonymity
                  </h4>
                  {f.reviewerTypes.includes("peer") ? (
                    <label className="flex cursor-pointer items-center justify-between gap-3 text-sm">
                      Keep peer feedback anonymous
                      <Switch
                        checked={f.anonymous.peer}
                        onCheckedChange={(v) => set("anonymous", { ...f.anonymous, peer: v })}
                      />
                    </label>
                  ) : null}
                  {f.reviewerTypes.includes("report") ? (
                    <label className="flex cursor-pointer items-center justify-between gap-3 text-sm">
                      Keep direct-report feedback anonymous
                      <Switch
                        checked={f.anonymous.report}
                        onCheckedChange={(v) => set("anonymous", { ...f.anonymous, report: v })}
                      />
                    </label>
                  ) : null}
                  <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
                    <span>
                      Minimum responses before an anonymous group is shown
                      <span className="block text-xs text-muted-foreground">
                        Below this, the group's ratings and comments stay hidden and its weight is
                        shared among the other groups.
                      </span>
                    </span>
                    <Select
                      value={String(f.minAnonymous)}
                      onValueChange={(v) => set("minAnonymous", Number(v))}
                    >
                      <SelectTrigger className="h-8 w-20">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {[1, 2, 3].map((n) => (
                          <SelectItem key={n} value={String(n)}>
                            {n}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  {f.reviewerTypes.includes("peer") ? (
                    <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
                      Peers per employee
                      <Select
                        value={String(f.maxPeers)}
                        onValueChange={(v) => set("maxPeers", Number(v))}
                      >
                        <SelectTrigger className="h-8 w-20">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {[2, 3, 4, 5].map((n) => (
                            <SelectItem key={n} value={String(n)}>
                              {n}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  ) : null}
                </div>
              ) : null}
            </div>
          ) : null}

          {step === 3 ? (
            <div className="grid gap-5">
              <div className="grid gap-1.5">
                <Label>Questionnaire template</Label>
                <Select value={f.templateId} onValueChange={(v) => set("templateId", v)}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {templates.data?.map((t) => (
                      <SelectItem key={t.id} value={t.id}>
                        {t.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {tpl ? <p className="text-xs text-muted-foreground">{tpl.description}</p> : null}
              </div>
              {tpl ? (
                <div className="max-h-56 overflow-y-auto rounded-lg border">
                  {tpl.competencies.map((c) => (
                    <div key={c.id} className="border-b px-3 py-2.5 last:border-b-0">
                      <div className="text-sm font-medium">{c.name}</div>
                      <ul className="mt-1 space-y-0.5 text-xs text-muted-foreground">
                        {c.questions.map((q) => (
                          <li key={q.id}>{q.text}</li>
                        ))}
                      </ul>
                    </div>
                  ))}
                  {tpl.openQuestions.map((q) => (
                    <div
                      key={q.id}
                      className="border-b px-3 py-2.5 text-xs text-muted-foreground last:border-b-0"
                    >
                      <span className="font-medium text-foreground">Open question: </span>
                      {q.text}
                    </div>
                  ))}
                </div>
              ) : null}
              <div>
                <h4 className="mb-2 text-sm font-semibold">Rating scale</h4>
                <div className="space-y-2">
                  {f.scale.map((s, i) => (
                    <div key={s.value} className="flex items-center gap-3">
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-secondary text-sm font-bold text-plum">
                        {s.value}
                      </span>
                      <Input
                        value={s.label}
                        onChange={(e) =>
                          set(
                            "scale",
                            f.scale.map((x, j): ScaleLevel =>
                              j === i ? { ...x, label: e.target.value } : x,
                            ),
                          )
                        }
                        aria-label={`Label for rating ${s.value}`}
                      />
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ) : null}

          {step === 4 ? (
            <div className="grid gap-5">
              <div className="grid gap-4 sm:grid-cols-2">
                <DateField
                  label="Reviews open"
                  value={f.reviewStart}
                  onChange={(v) => set("reviewStart", v)}
                />
                {f.reviewerTypes.includes("self") ? (
                  <DateField
                    label="Self reviews due"
                    value={f.selfDue}
                    onChange={(v) => set("selfDue", v)}
                  />
                ) : null}
                <DateField
                  label="All reviews due"
                  value={f.reviewEnd}
                  onChange={(v) => set("reviewEnd", v)}
                />
                <DateField
                  label="Calibration meeting"
                  value={f.calibrationDate}
                  onChange={(v) => set("calibrationDate", v)}
                />
                <DateField
                  label="Publish results"
                  value={f.publishDate}
                  onChange={(v) => set("publishDate", v)}
                />
              </div>
              <div className="grid gap-3 rounded-lg border p-4">
                <label className="flex cursor-pointer items-center justify-between gap-3 text-sm font-medium">
                  Automatic reminders
                  <Switch
                    checked={f.reminders.enabled}
                    onCheckedChange={(v) => set("reminders", { ...f.reminders, enabled: v })}
                  />
                </label>
                {f.reminders.enabled ? (
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="grid gap-1.5">
                      <Label className="text-xs">Remind pending reviewers every</Label>
                      <Select
                        value={String(f.reminders.everyDays)}
                        onValueChange={(v) =>
                          set("reminders", { ...f.reminders, everyDays: Number(v) })
                        }
                      >
                        <SelectTrigger className="h-8">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {[1, 2, 3, 5, 7].map((n) => (
                            <SelectItem key={n} value={String(n)}>
                              {n} day{n > 1 ? "s" : ""}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="grid gap-1.5">
                      <Label className="text-xs">Final reminder before due date</Label>
                      <Select
                        value={String(f.reminders.beforeDueDays)}
                        onValueChange={(v) =>
                          set("reminders", { ...f.reminders, beforeDueDays: Number(v) })
                        }
                      >
                        <SelectTrigger className="h-8">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {[1, 2, 3, 5].map((n) => (
                            <SelectItem key={n} value={String(n)}>
                              {n} day{n > 1 ? "s" : ""} before
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <p className="text-xs text-muted-foreground sm:col-span-2">
                      Sent by email and push notification in the SBP People mobile app.
                    </p>
                  </div>
                ) : null}
              </div>
              <div className="rounded-lg bg-muted/60 p-4 text-sm">
                <h4 className="mb-2 font-semibold">Summary</h4>
                <ul className="space-y-1 text-muted-foreground">
                  <li>
                    <span className="text-foreground">{f.name || "Untitled cycle"}</span>,{" "}
                    {num(preview.data?.total ?? 0)} employees, period {fmtDate(f.periodStart)} to{" "}
                    {fmtDate(f.periodEnd)}
                  </li>
                  <li>
                    Final score: KPI {f.weights.kpi}% and 360 competencies {f.weights.competency}%
                  </li>
                  <li>
                    Reviewers:{" "}
                    {f.reviewerTypes
                      .map((t) => `${REVIEWER_LABEL[t]} ${f.reviewerWeights[t]}%`)
                      .join(", ")}
                  </li>
                  <li>
                    Reviews open {fmtDate(f.reviewStart)} and close {fmtDate(f.reviewEnd)}; results
                    published {fmtDate(f.publishDate)}
                  </li>
                </ul>
                <label className="mt-3 flex cursor-pointer items-center gap-2.5 text-sm text-foreground">
                  <Checkbox checked={f.launchNow} onCheckedChange={(v) => set("launchNow", !!v)} />
                  Open reviews now and notify reviewers
                </label>
              </div>
            </div>
          ) : null}

          {touched && stepErrors.length ? (
            <div className="mt-4 rounded-lg border border-danger/20 bg-danger-soft px-3 py-2 text-sm text-danger">
              {stepErrors.map((e) => (
                <p key={e}>{e}</p>
              ))}
            </div>
          ) : null}
        </div>

        <DialogFooter className="border-t px-6 py-4 sm:justify-between">
          <Button
            variant="outline"
            onClick={() => (step === 0 ? onOpenChange(false) : setStep((s) => s - 1))}
          >
            {step === 0 ? (
              "Cancel"
            ) : (
              <>
                <ChevronLeft /> Back
              </>
            )}
          </Button>
          {step < STEPS.length - 1 ? (
            <Button onClick={next}>
              Next <ChevronRight />
            </Button>
          ) : (
            <Button onClick={submit} disabled={m.pending}>
              {m.pending ? "Creating" : f.launchNow ? "Create and open reviews" : "Create cycle"}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function WeightInput({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
}) {
  return (
    <div className="rounded-lg border p-3">
      <div className="flex items-center justify-between gap-2">
        <Label className="text-sm">{label}</Label>
        <div className="flex items-center gap-1.5">
          <Input
            type="number"
            min={0}
            max={100}
            className="h-8 w-20 text-right"
            value={value}
            onChange={(e) => onChange(Math.max(0, Math.min(100, Number(e.target.value) || 0)))}
            aria-label={`${label} weight`}
          />
          <span className="text-sm text-muted-foreground">%</span>
        </div>
      </div>
      <input
        type="range"
        min={0}
        max={100}
        step={5}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="mt-3 w-full accent-[var(--primary)]"
        aria-label={`${label} slider`}
      />
    </div>
  );
}

function DateField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <div className="grid gap-1.5">
      <Label>{label}</Label>
      <Input type="date" value={value} onChange={(e) => onChange(e.target.value)} />
    </div>
  );
}

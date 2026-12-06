import { useState, type ReactNode } from "react";
import {
  Bell,
  Building2,
  Eye,
  Lightbulb,
  MessageSquareQuote,
  Pencil,
  Scale,
  TrendingDown,
  TrendingUp,
  TriangleAlert,
  Trophy,
  UserCog,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip as RTooltip,
  XAxis,
  YAxis,
} from "recharts";
import { toast } from "sonner";
import { useApi, useMutation } from "@/lib/use-api";
import { fmtDate, fmtDateTime, fmtRelative } from "@/lib/format";
import { CHART, axisProps } from "@/lib/chart-colors";
import { cn } from "@/lib/utils";
import { employeeById } from "@/mocks/data/employees";
import { departmentById, entityById, positionById } from "@/mocks/data/company";
import {
  bandByKey,
  BANDS,
  fmtScore,
  getResult,
  getReviewForm,
  KPI_RATING_RULE,
  remindAssignment,
  REVIEWER_LABEL,
  type ResultDetail,
  type ReviewerType,
} from "@/lib/api/performance";
import { LoadingBlock, Segmented } from "@/components/app/page";
import { PersonAvatar } from "@/components/app/person";
import { StatusBadge } from "@/components/app/status-badge";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { BandBadge, InfoTip, REVIEWER_COLOR, ScoreValue } from "@/components/performance/common";

type Tab = "breakdown" | "feedback" | "reviews";

export function ResultSheet({
  cycleId,
  employeeId,
  onOpenChange,
  onEditReviewers,
}: {
  cycleId: string;
  employeeId: string | null;
  onOpenChange: (o: boolean) => void;
  onEditReviewers?: (employeeId: string) => void;
}) {
  return (
    <Sheet open={!!employeeId} onOpenChange={onOpenChange}>
      <SheetContent className="w-full overflow-y-auto p-0 sm:max-w-3xl">
        {employeeId ? (
          <ResultBody cycleId={cycleId} employeeId={employeeId} onEditReviewers={onEditReviewers} />
        ) : null}
      </SheetContent>
    </Sheet>
  );
}

function ResultBody({
  cycleId,
  employeeId,
  onEditReviewers,
}: {
  cycleId: string;
  employeeId: string;
  onEditReviewers?: (id: string) => void;
}) {
  const q = useApi(() => getResult(cycleId, employeeId), [cycleId, employeeId]);
  const [tab, setTab] = useState<Tab>("breakdown");
  const [form, setForm] = useState<string | null>(null);
  const r = q.data;
  const e = employeeById(employeeId);
  if (!r || r.employeeId !== employeeId || !e) return <LoadingBlock className="h-full" />;
  const fb = r.finalBand ? bandByKey(r.finalBand) : null;

  return (
    <div>
      <SheetHeader className="border-b px-6 py-5 text-left">
        <div className="flex items-start gap-3 pr-8">
          <PersonAvatar name={e.fullName} hue={e.avatarHue} size={48} />
          <div className="min-w-0 flex-1">
            <SheetTitle className="text-lg">{e.fullName}</SheetTitle>
            <SheetDescription className="text-xs">
              {positionById(e.positionId)?.name}, {departmentById(e.departmentId)?.name},{" "}
              {entityById(e.entityId)?.shortName}
            </SheetDescription>
            <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
              <span className="font-medium text-foreground">{r.cycle.name}</span>
              {r.provisional ? (
                <StatusBadge tone="warning">Provisional</StatusBadge>
              ) : (
                <StatusBadge tone="success">
                  {r.cycle.status === "Published" ? "Published" : "Final"}
                </StatusBadge>
              )}
              {r.calibration ? <StatusBadge tone="plum">Calibrated</StatusBadge> : null}
              {r.acknowledgement ? (
                <StatusBadge
                  tone={r.acknowledgement.status === "Acknowledged" ? "success" : "neutral"}
                >
                  {r.acknowledgement.status === "Acknowledged"
                    ? "Acknowledged"
                    : "Awaiting acknowledgement"}
                </StatusBadge>
              ) : null}
            </div>
          </div>
        </div>
      </SheetHeader>

      <div className="px-6 py-5">
        <div className="grid gap-3 sm:grid-cols-[1.2fr_1fr_1fr]">
          <div
            className="rounded-xl border p-4"
            style={fb ? { borderColor: `${fb.color}40`, background: `${fb.color}0d` } : undefined}
          >
            <div className="text-xs text-muted-foreground">Final score</div>
            <div className="mt-1 flex items-baseline gap-2">
              <ScoreValue score={r.fin.score} className="text-3xl" />
              <span className="text-xs text-muted-foreground">of 5.00</span>
            </div>
            <div className="mt-2">
              {r.finalBand ? (
                <BandBadge band={r.finalBand} />
              ) : (
                <span className="text-xs text-muted-foreground">Waiting for reviews</span>
              )}
            </div>
          </div>
          <MiniScore
            label="KPI score"
            score={r.kpi.score}
            weight={r.fin.kpiWeight}
            foot={`${r.kpi.lines.length} KPIs`}
          />
          <MiniScore
            label="360 competency score"
            score={r.r360.score}
            weight={r.fin.compWeight}
            foot={`${r.reviewers.filter((x) => x.status === "Submitted").length} of ${r.reviewers.filter((x) => x.status !== "Declined").length} reviews in`}
          />
        </div>

        {r.recommendation ? (
          <div className="mt-3 flex items-center gap-2 rounded-lg border px-3 py-2 text-sm">
            <UserCog className="h-4 w-4 text-plum" /> Manager recommendation:{" "}
            <span className="font-semibold">{r.recommendation}</span>
          </div>
        ) : null}

        <div className="mt-5">
          <Segmented
            value={tab}
            onChange={setTab}
            options={[
              { value: "breakdown", label: "Score breakdown" },
              { value: "feedback", label: "360 feedback" },
              { value: "reviews", label: "Reviews", count: r.reviewers.length },
            ]}
          />
        </div>

        <div className="mt-5">
          {tab === "breakdown" ? <Breakdown r={r} /> : null}
          {tab === "feedback" ? <Feedback r={r} /> : null}
          {tab === "reviews" ? (
            <Reviews
              r={r}
              onView={setForm}
              onEdit={onEditReviewers ? () => onEditReviewers(employeeId) : undefined}
            />
          ) : null}
        </div>
      </div>
      <ReviewFormDialog assignmentId={form} onOpenChange={(o) => !o && setForm(null)} />
    </div>
  );
}

function MiniScore({
  label,
  score,
  weight,
  foot,
}: {
  label: string;
  score: number | null;
  weight: number;
  foot: string;
}) {
  return (
    <div className="rounded-xl border p-4">
      <div className="flex items-center justify-between text-xs text-muted-foreground">
        <span>{label}</span>
        <span className="rounded bg-muted px-1.5 py-0.5 tabular">{weight}%</span>
      </div>
      <ScoreValue score={score} className="mt-1 block text-2xl" />
      <div className="mt-1 text-xs text-muted-foreground">{foot}</div>
    </div>
  );
}

function StepHead({ n, title, aside }: { n: number; title: string; aside?: ReactNode }) {
  return (
    <div className="mb-2 flex items-center gap-2">
      <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-plum text-[11px] font-bold text-white">
        {n}
      </span>
      <h3 className="text-sm font-semibold">{title}</h3>
      {aside ? <div className="ml-auto">{aside}</div> : null}
    </div>
  );
}

function Breakdown({ r }: { r: ResultDetail }) {
  const groups = r.r360.groups;
  const score = r.fin.score;
  return (
    <div className="space-y-6">
      <section>
        <StepHead n={1} title="KPI score" aside={<InfoTip>{KPI_RATING_RULE}</InfoTip>} />
        {r.kpi.lines.length ? (
          <div className="overflow-x-auto rounded-lg border">
            <table className="w-full min-w-[34rem] text-sm">
              <thead className="bg-muted/50 text-xs text-muted-foreground">
                <tr>
                  <th className="px-3 py-2 text-left font-medium">KPI</th>
                  <th className="px-3 py-2 text-right font-medium">Target</th>
                  <th className="px-3 py-2 text-right font-medium">Actual</th>
                  <th className="px-3 py-2 text-right font-medium">Achievement</th>
                  <th className="px-3 py-2 text-right font-medium">Rating</th>
                  <th className="px-3 py-2 text-right font-medium">Weight</th>
                  <th className="px-3 py-2 text-right font-medium">Points</th>
                </tr>
              </thead>
              <tbody>
                {r.kpi.lines.map((l) => (
                  <tr key={l.goalId} className="border-t">
                    <td className="px-3 py-2">{l.name}</td>
                    <td className="px-3 py-2 text-right tabular text-muted-foreground">
                      {l.targetText}
                    </td>
                    <td className="px-3 py-2 text-right tabular">{l.actualText}</td>
                    <td className="px-3 py-2 text-right tabular">{l.achievement.toFixed(1)}%</td>
                    <td className="px-3 py-2 text-right">
                      <ScoreValue score={l.rating} />
                    </td>
                    <td className="px-3 py-2 text-right tabular">{l.weight}%</td>
                    <td className="px-3 py-2 text-right tabular font-medium">
                      {l.contribution.toFixed(2)}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t bg-muted/30">
                  <td colSpan={5} className="px-3 py-2 text-xs text-muted-foreground">
                    Σ rating × weight ÷ {r.kpi.totalWeight}%
                    {r.kpi.totalWeight !== 100
                      ? " (weights don't total 100%, so they're normalised)"
                      : ""}
                  </td>
                  <td className="px-3 py-2 text-right tabular">{r.kpi.totalWeight}%</td>
                  <td className="px-3 py-2 text-right">
                    <ScoreValue score={r.kpi.score} />
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">
            No weighted KPIs in this period, so the final score uses the 360 score only.
          </p>
        )}
        {r.cycle.status !== "Published" && r.kpi.lines.length ? (
          <p className="mt-1.5 text-xs text-muted-foreground">
            Cumulative KPIs are measured against pace until the period closes on{" "}
            {fmtDate(r.cycle.periodEnd)}.
          </p>
        ) : null}
      </section>

      <section>
        <StepHead
          n={2}
          title="360 competency score"
          aside={
            <InfoTip>
              Each group's score is the average of its competency ratings. Groups are weighted as
              configured; if a group has no usable responses, its weight is shared pro rata among
              the groups that do.
            </InfoTip>
          }
        />
        <div className="overflow-x-auto rounded-lg border">
          <table className="w-full min-w-[34rem] text-sm">
            <thead className="bg-muted/50 text-xs text-muted-foreground">
              <tr>
                <th className="px-3 py-2 text-left font-medium">Reviewer group</th>
                <th className="px-3 py-2 text-right font-medium">Responses</th>
                <th className="px-3 py-2 text-right font-medium">Group score</th>
                <th className="px-3 py-2 text-right font-medium">Set weight</th>
                <th className="px-3 py-2 text-right font-medium">Applied weight</th>
                <th className="px-3 py-2 text-right font-medium">Points</th>
              </tr>
            </thead>
            <tbody>
              {groups.map((g) => (
                <tr key={g.type} className={cn("border-t", !g.counted && "text-muted-foreground")}>
                  <td className="px-3 py-2">
                    <div className="flex items-center gap-2">
                      <span
                        className="h-2.5 w-2.5 rounded-full"
                        style={{ background: REVIEWER_COLOR[g.type] }}
                      />
                      {REVIEWER_LABEL[g.type]}
                    </div>
                    {g.note ? (
                      <div className="mt-0.5 pl-4 text-xs text-muted-foreground">{g.note}</div>
                    ) : null}
                  </td>
                  <td className="px-3 py-2 text-right tabular">
                    {g.submitted}/{g.assigned}
                  </td>
                  <td className="px-3 py-2 text-right">
                    {g.counted ? <ScoreValue score={g.score} /> : "-"}
                  </td>
                  <td className="px-3 py-2 text-right tabular">{g.weight}%</td>
                  <td className="px-3 py-2 text-right tabular">
                    {g.counted ? `${g.effectiveWeight.toFixed(1)}%` : "0%"}
                  </td>
                  <td className="px-3 py-2 text-right tabular font-medium">
                    {g.counted ? g.contribution.toFixed(2) : "-"}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t bg-muted/30">
                <td colSpan={5} className="px-3 py-2 text-xs text-muted-foreground">
                  Σ group score × applied weight
                </td>
                <td className="px-3 py-2 text-right">
                  <ScoreValue score={r.r360.score} />
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </section>

      <section>
        <StepHead n={3} title="Final score" />
        <div className="rounded-lg bg-muted/50 px-4 py-3 font-mono text-sm">
          {r.kpi.score !== null && r.r360.score !== null ? (
            <>
              {fmtScore(r.kpi.score)} × {r.fin.kpiWeight}% + {fmtScore(r.r360.score)} ×{" "}
              {r.fin.compWeight}% = <span className="font-bold">{fmtScore(score)}</span>
            </>
          ) : r.r360.score !== null ? (
            <>
              360 score only (no weighted KPIs) ={" "}
              <span className="font-bold">{fmtScore(score)}</span>
            </>
          ) : (
            <span className="text-muted-foreground">
              Waiting for enough reviews to calculate the 360 score.
            </span>
          )}
        </div>
      </section>

      <section>
        <StepHead n={4} title="Rating band" />
        <BandScale score={score} />
        {r.calibration ? (
          <div className="mt-3 rounded-lg border border-plum/20 bg-secondary px-4 py-3 text-sm">
            <div className="flex flex-wrap items-center gap-2 font-medium text-plum">
              <Scale className="h-4 w-4" /> Calibrated from{" "}
              {bandByKey(r.calibration.fromBand).label} to {bandByKey(r.calibration.toBand).label}
            </div>
            <p className="mt-1 text-muted-foreground">{r.calibration.reason}</p>
            <p className="mt-1 text-xs text-muted-foreground">
              By {employeeById(r.calibration.byId)?.fullName}, {fmtDate(r.calibration.at)}
            </p>
          </div>
        ) : null}
      </section>

      {r.acknowledgement ? (
        <section>
          <h3 className="mb-2 text-sm font-semibold">Employee acknowledgement</h3>
          <div className="rounded-lg border px-4 py-3 text-sm">
            {r.acknowledgement.status === "Acknowledged" ? (
              <>
                <span className="font-medium">
                  Acknowledged {fmtDateTime(r.acknowledgement.at)}
                </span>
                {r.acknowledgement.comment ? (
                  <p className="mt-1 text-muted-foreground">"{r.acknowledgement.comment}"</p>
                ) : null}
              </>
            ) : (
              <span className="text-muted-foreground">
                Not yet acknowledged in the SBP People app.
              </span>
            )}
          </div>
        </section>
      ) : null}

      {r.history.length ? (
        <section>
          <h3 className="mb-2 text-sm font-semibold">Previous cycles</h3>
          <div className="space-y-1.5">
            {r.history.map((h) => (
              <div
                key={h.cycleId}
                className="flex items-center justify-between rounded-lg border px-3 py-2 text-sm"
              >
                <span>{h.cycleName}</span>
                <span className="flex items-center gap-2">
                  <ScoreValue score={h.finalScore} />
                  <BandBadge band={h.band} short />
                </span>
              </div>
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}

function BandScale({ score }: { score: number | null }) {
  const ordered = [...BANDS].reverse();
  const pos = score !== null ? ((score - 1) / 4) * 100 : null;
  return (
    <div>
      <div className="relative">
        <div className="flex h-3 overflow-hidden rounded-full">
          {ordered.map((b) => (
            <div
              key={b.key}
              style={{
                width: `${((b.max - b.min + (b.key === 5 ? 0 : 0.01)) / 4) * 100}%`,
                background: b.color,
                opacity: 0.85,
              }}
            />
          ))}
        </div>
        {pos !== null ? (
          <div
            className="absolute -top-1.5 flex -translate-x-1/2 flex-col items-center"
            style={{ left: `${pos}%` }}
          >
            <div className="h-6 w-1 rounded-full bg-foreground ring-2 ring-card" />
          </div>
        ) : null}
      </div>
      <div className="mt-2 flex text-[11px] text-muted-foreground">
        {ordered.map((b) => (
          <div
            key={b.key}
            className="text-center"
            style={{ width: `${((b.max - b.min + (b.key === 5 ? 0 : 0.01)) / 4) * 100}%` }}
          >
            <div className="truncate px-0.5 font-medium text-foreground">{b.short}</div>
            <div className="tabular">{b.min.toFixed(1)}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

const INSIGHT_ICON = {
  "Top strength": Trophy,
  "Hidden strength": TrendingUp,
  "Blind spot": TriangleAlert,
  "Development area": TrendingDown,
} as const;

function Feedback({ r }: { r: ResultDetail }) {
  const [chart, setChart] = useState<"radar" | "bar">("radar");
  const types = r.r360.groups.filter((g) => g.counted).map((g) => g.type);
  const data = r.competencies.map((c) => ({
    name: c.name,
    ...Object.fromEntries(types.map((t) => [t, c.byType[t] ?? null])),
  }));
  if (!types.length)
    return (
      <p className="rounded-lg border px-4 py-6 text-center text-sm text-muted-foreground">
        No 360 feedback can be shown yet. Groups appear once enough reviewers have submitted.
      </p>
    );
  return (
    <div className="space-y-6">
      <section>
        <div className="mb-2 flex items-center justify-between gap-2">
          <h3 className="text-sm font-semibold">Competency ratings by reviewer group</h3>
          <Segmented
            value={chart}
            onChange={setChart}
            options={[
              { value: "radar", label: "Radar" },
              { value: "bar", label: "Bars" },
            ]}
          />
        </div>
        <div className="h-80 rounded-lg border p-2">
          <ResponsiveContainer width="100%" height="100%">
            {chart === "radar" ? (
              <RadarChart data={data} outerRadius="70%">
                <PolarGrid stroke={CHART.grid} />
                <PolarAngleAxis dataKey="name" tick={{ fill: CHART.axis, fontSize: 11 }} />
                <PolarRadiusAxis
                  domain={[1, 5]}
                  tickCount={5}
                  tick={{ fill: CHART.axis, fontSize: 10 }}
                  angle={90}
                />
                {types.map((t) => (
                  <Radar
                    key={t}
                    name={REVIEWER_LABEL[t]}
                    dataKey={t}
                    stroke={REVIEWER_COLOR[t]}
                    fill={REVIEWER_COLOR[t]}
                    fillOpacity={t === "self" ? 0 : 0.08}
                    strokeWidth={2}
                    strokeDasharray={t === "self" ? "4 3" : undefined}
                  />
                ))}
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <RTooltip formatter={(v) => (typeof v === "number" ? v.toFixed(2) : String(v))} />
              </RadarChart>
            ) : (
              <BarChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -16 }}>
                <CartesianGrid stroke={CHART.grid} vertical={false} />
                <XAxis
                  dataKey="name"
                  {...axisProps}
                  interval={0}
                  tick={{ fill: CHART.axis, fontSize: 10 }}
                />
                <YAxis domain={[0, 5]} {...axisProps} />
                {types.map((t) => (
                  <Bar
                    key={t}
                    name={REVIEWER_LABEL[t]}
                    dataKey={t}
                    fill={REVIEWER_COLOR[t]}
                    radius={[3, 3, 0, 0]}
                  />
                ))}
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <RTooltip formatter={(v) => (typeof v === "number" ? v.toFixed(2) : String(v))} />
              </BarChart>
            )}
          </ResponsiveContainer>
        </div>
      </section>

      {r.insights.length ? (
        <section>
          <h3 className="mb-2 flex items-center gap-1.5 text-sm font-semibold">
            <Lightbulb className="h-4 w-4 text-amber" /> What the 360 says
          </h3>
          <div className="grid gap-2 sm:grid-cols-2">
            {r.insights.map((i, k) => {
              const Icon = INSIGHT_ICON[i.kind];
              const tone =
                i.kind === "Blind spot"
                  ? "text-warning"
                  : i.kind === "Development area"
                    ? "text-danger"
                    : "text-success";
              return (
                <div key={k} className="rounded-lg border px-3 py-2.5">
                  <div className={cn("flex items-center gap-1.5 text-xs font-semibold", tone)}>
                    <Icon className="h-3.5 w-3.5" /> {i.kind}
                  </div>
                  <div className="mt-0.5 text-sm font-medium">{i.competency}</div>
                  <div className="text-xs text-muted-foreground">{i.detail}</div>
                </div>
              );
            })}
          </div>
          <p className="mt-1.5 text-xs text-muted-foreground">
            A blind spot is where the self rating is at least 0.60 above everyone else's weighted
            average; a hidden strength is the reverse.
          </p>
        </section>
      ) : null}

      <section>
        <h3 className="mb-2 text-sm font-semibold">Ratings table</h3>
        <div className="overflow-x-auto rounded-lg border">
          <table className="w-full min-w-[32rem] text-sm">
            <thead className="bg-muted/50 text-xs text-muted-foreground">
              <tr>
                <th className="px-3 py-2 text-left font-medium">Competency</th>
                {types.map((t) => (
                  <th key={t} className="px-3 py-2 text-right font-medium">
                    {REVIEWER_LABEL[t]}
                  </th>
                ))}
                <th className="px-3 py-2 text-right font-medium">Others</th>
              </tr>
            </thead>
            <tbody>
              {r.competencies.map((c) => (
                <tr key={c.id} className="border-t">
                  <td className="px-3 py-2">{c.name}</td>
                  {types.map((t) => (
                    <td key={t} className="px-3 py-2 text-right">
                      <ScoreValue score={c.byType[t] ?? null} />
                    </td>
                  ))}
                  <td className="px-3 py-2 text-right">
                    <ScoreValue score={c.others} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section>
        <h3 className="mb-2 flex items-center gap-1.5 text-sm font-semibold">
          <MessageSquareQuote className="h-4 w-4 text-muted-foreground" /> Comments
        </h3>
        {r.comments.length ? (
          <div className="grid gap-4 sm:grid-cols-2">
            <CommentList
              title="Strengths"
              items={r.comments
                .filter((c) => c.strengths)
                .map((c) => ({ type: c.type, label: c.label, text: c.strengths }))}
            />
            <CommentList
              title="To improve"
              items={r.comments
                .filter((c) => c.improvements)
                .map((c) => ({ type: c.type, label: c.label, text: c.improvements }))}
            />
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">No written comments yet.</p>
        )}
      </section>
    </div>
  );
}

function CommentList({
  title,
  items,
}: {
  title: string;
  items: { type: ReviewerType; label: string; text: string }[];
}) {
  return (
    <div>
      <div className="mb-2 text-xs font-semibold text-muted-foreground">{title}</div>
      <ul className="space-y-2">
        {items.map((c, i) => (
          <li
            key={i}
            className="rounded-lg border-l-[3px] bg-muted/40 px-3 py-2 text-sm"
            style={{ borderLeftColor: REVIEWER_COLOR[c.type] }}
          >
            <p>{c.text}</p>
            <p className="mt-1 text-[11px] text-muted-foreground">{c.label}</p>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Reviews({
  r,
  onView,
  onEdit,
}: {
  r: ResultDetail;
  onView: (id: string) => void;
  onEdit?: () => void;
}) {
  const remind = useMutation(remindAssignment);
  const canRemind = r.cycle.status === "In progress";
  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-muted-foreground">
          Peer and direct-report names are hidden from the employee and their manager. Their forms
          are shown without names.
        </p>
        {onEdit && (r.cycle.status === "In progress" || r.cycle.status === "Scheduled") ? (
          <Button size="sm" variant="outline" onClick={onEdit}>
            <Pencil /> Edit reviewers
          </Button>
        ) : null}
      </div>
      <div className="divide-y rounded-lg border">
        {r.reviewers.map((rv) => {
          const person = employeeById(rv.reviewerId);
          return (
            <div key={rv.assignmentId} className="flex flex-wrap items-center gap-3 px-3 py-2.5">
              <span
                className="h-2.5 w-2.5 shrink-0 rounded-full"
                style={{ background: REVIEWER_COLOR[rv.type] }}
              />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5 text-sm font-medium">
                  {rv.anonymous
                    ? rv.label
                    : rv.type === "self"
                      ? `${person?.fullName} (self)`
                      : rv.label}
                  {rv.crossCompany && !rv.anonymous ? (
                    <span className="inline-flex items-center gap-1 rounded bg-info-soft px-1.5 py-0.5 text-[10px] font-medium text-info">
                      <Building2 className="h-3 w-3" /> {entityById(person?.entityId ?? "")?.code}
                    </span>
                  ) : null}
                </div>
                <div className="text-xs text-muted-foreground">
                  {REVIEWER_LABEL[rv.type]}
                  {rv.submittedAt
                    ? `, submitted ${fmtDate(rv.submittedAt)}`
                    : rv.lastRemindedAt
                      ? `, reminded ${fmtRelative(rv.lastRemindedAt)}`
                      : ""}
                </div>
              </div>
              <StatusBadge>{rv.status}</StatusBadge>
              {rv.status === "Submitted" || rv.status === "Draft" ? (
                <Button size="sm" variant="ghost" onClick={() => onView(rv.assignmentId)}>
                  <Eye /> View form
                </Button>
              ) : null}
              {canRemind && (rv.status === "Not started" || rv.status === "Draft") ? (
                <Button
                  size="sm"
                  variant="outline"
                  disabled={remind.pending}
                  onClick={() =>
                    remind
                      .run(rv.assignmentId)
                      .then(() =>
                        toast.success(
                          `Reminder sent to ${rv.anonymous ? "the reviewer" : (person?.fullName ?? "the reviewer")}`,
                        ),
                      )
                      .catch((e) =>
                        toast.error(e instanceof Error ? e.message : "Couldn't send the reminder."),
                      )
                  }
                >
                  <Bell /> Remind
                </Button>
              ) : null}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function ReviewFormDialog({
  assignmentId,
  onOpenChange,
}: {
  assignmentId: string | null;
  onOpenChange: (o: boolean) => void;
}) {
  return (
    <Dialog open={!!assignmentId} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-2xl">
        {assignmentId ? <FormBody id={assignmentId} /> : null}
      </DialogContent>
    </Dialog>
  );
}

function FormBody({ id }: { id: string }) {
  const q = useApi(() => getReviewForm(id), [id]);
  const f = q.data;
  if (!f || f.assignment.id !== id) return <LoadingBlock />;
  const reviewee = employeeById(f.revieweeId);
  const answered = Object.keys(f.assignment.answers).length;
  const total = f.template.competencies.reduce((s, c) => s + c.questions.length, 0);
  const reviewerName = f.reviewer.anonymous
    ? `${f.reviewer.label} (anonymous)`
    : f.reviewer.type === "self"
      ? `${reviewee?.fullName} (self review)`
      : f.reviewer.label;
  return (
    <>
      <DialogHeader>
        <DialogTitle>
          {f.cycleName}: review of {reviewee?.fullName}
        </DialogTitle>
        <DialogDescription>
          {reviewerName}, {REVIEWER_LABEL[f.reviewer.type].toLowerCase()} review.{" "}
          {f.assignment.status === "Submitted"
            ? `Submitted ${fmtDateTime(f.assignment.submittedAt)}.`
            : `Draft, ${answered} of ${total} questions answered.`}
        </DialogDescription>
      </DialogHeader>
      <div className="flex items-center justify-between rounded-lg bg-muted/50 px-4 py-2.5 text-sm">
        <span className="text-muted-foreground">Overall average</span>
        <ScoreValue score={f.overall} className="text-lg" />
      </div>
      <div className="space-y-4">
        {f.template.competencies.map((c) => (
          <div key={c.id} className="rounded-lg border">
            <div className="flex items-center justify-between border-b bg-muted/30 px-4 py-2">
              <div>
                <div className="text-sm font-semibold">{c.name}</div>
                <div className="text-xs text-muted-foreground">{c.description}</div>
              </div>
              <ScoreValue score={f.competencyScores[c.id] ?? null} />
            </div>
            <ul className="divide-y">
              {c.questions.map((qq) => {
                const v = f.assignment.answers[qq.id];
                return (
                  <li
                    key={qq.id}
                    className="flex flex-col gap-2 px-4 py-2.5 sm:flex-row sm:items-center"
                  >
                    <p className="flex-1 text-sm">{qq.text}</p>
                    <div className="flex shrink-0 items-center gap-2">
                      <div className="flex gap-1">
                        {f.scale.map((s) => (
                          <span
                            key={s.value}
                            title={s.label}
                            className={cn(
                              "flex h-6 w-6 items-center justify-center rounded text-[11px] font-semibold",
                              v === s.value
                                ? "bg-plum text-white"
                                : "bg-muted text-muted-foreground",
                            )}
                          >
                            {s.value}
                          </span>
                        ))}
                      </div>
                      <span className="w-36 truncate text-xs text-muted-foreground">
                        {v ? f.scale.find((s) => s.value === v)?.label : "Not answered"}
                      </span>
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
        {f.template.openQuestions.map((oq) => {
          const text = f.assignment.comments[oq.id];
          return (
            <div key={oq.id}>
              <div className="mb-1 text-sm font-semibold">{oq.text}</div>
              <p
                className={cn(
                  "rounded-lg border bg-muted/30 px-3 py-2 text-sm",
                  !text && "text-muted-foreground",
                )}
              >
                {text || "Not answered"}
              </p>
            </div>
          );
        })}
      </div>
    </>
  );
}

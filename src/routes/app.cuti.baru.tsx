import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, ArrowRight, Check, Info, Layers, TreePalm } from "lucide-react";
import { cn } from "@/lib/app/cn";
import { useApi, useMutation } from "@/lib/use-api";
import { useT } from "@/lib/app/i18n";
import { useFmt } from "@/lib/app/format";
import { useMe } from "@/lib/app/session";
import {
  BLOCK_LEAVE_MIN_DAYS,
  addDaysYmd,
  delegateCandidates,
  holdsApprovals,
  leaveCalendarSync,
  leaveTypes,
  myApprovers,
  needsAttachment,
  previewLeave,
  requestError,
  submitLeave,
  todayYmd,
  workdaysBetween,
  type LeavePolicy,
} from "@/lib/api/app-requests";
import { positionOf } from "@/lib/api/app";
import {
  AttachField,
  Avatar,
  BottomSheet,
  Header,
  IconTile,
  PillButton,
  Screen,
  ScreenBody,
  SelectField,
  SheetOption,
  Skeleton,
  SuccessScreen,
  TextAreaField,
  Toggle,
  appToast,
  haptic,
  type Attachment,
  type DateRange,
} from "@/components/mobile";
import {
  ChoicePills,
  LEAVE_ICON,
  LeaveCalendar,
  Meter,
  Note,
  ReviewCard,
  StepPane,
  StepProgress,
  useStepDirection,
  useStepBack,
} from "@/components/mobile/requests";

type Step = 1 | 2 | 3 | 4;

export const Route = createFileRoute("/app/cuti/baru")({
  validateSearch: (s: Record<string, unknown>): { policy?: string; step?: Step } => ({
    policy: typeof s.policy === "string" ? s.policy : undefined,
    step: [1, 2, 3, 4].includes(Number(s.step)) ? (Number(s.step) as Step) : undefined,
  }),
  component: LeaveForm,
});

const COMMON = ["lp-annual", "lp-sick"];

function LeaveForm() {
  const me = useMe();
  const { t, lang } = useT();
  const f = useFmt();
  const navigate = useNavigate();
  const search = Route.useSearch();
  const types = useApi(() => leaveTypes(me.id), [me.id]);

  const [policyId, setPolicyId] = useState<string | null>(search.policy ?? null);
  const [range, setRange] = useState<DateRange | null>(null);
  const [half, setHalf] = useState<"morning" | "afternoon" | null>(null);
  const [block, setBlock] = useState(false);
  const [reason, setReason] = useState("");
  const [files, setFiles] = useState<Attachment[]>([]);
  const [delegate, setDelegate] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string | null>>({});
  const [blockInfo, setBlockInfo] = useState(false);
  const [done, setDone] = useState<{ id: string } | null>(null);
  const send = useMutation(submitLeave);

  const policy = types.data?.find((x) => x.policy.id === policyId)?.policy ?? null;
  const today = todayYmd();

  // Deep links can't skip ahead of what's been filled in.
  const wanted: Step = search.step ?? (search.policy ? 2 : 1);
  const step: Step = !policy ? 1 : wanted >= 3 && !range ? 2 : wanted;
  const dir = useStepDirection(step);

  const go = (s: Step, replace = false) =>
    navigate({ to: "/app/cuti/baru", search: { policy: policyId ?? undefined, step: s }, replace });
  const stepBack = useStepBack(step, 1, (s, replace) => go(s as Step, replace));

  const marks = useMemo(
    () => leaveCalendarSync(me.id, addDaysYmd(today, -45), addDaysYmd(today, 400)),
    [me.id, today],
  );
  const single = !!half;
  const preview =
    policy && range ? previewLeave(me.id, policy.id, range.start, range.end, !!half) : null;
  const canHalf = !!policy?.halfDay && !!range && range.start === range.end;
  useEffect(() => {
    if (!canHalf && half) setHalf(null);
  }, [canHalf, half]);
  useEffect(() => {
    if (policy?.id !== "lp-annual" && block) setBlock(false);
  }, [policy?.id, block]);

  const approvers = myApprovers(me.id);
  const delegates = useMemo(() => delegateCandidates(me.id), [me.id]);
  const canDelegate = holdsApprovals(me.id) && delegates.length > 0;

  const dateProblem = (): string | null => {
    if (!policy || !range || !preview) return t("leave.form.pickDates");
    if (preview.days <= 0) return t("req.err.leave.dayOff");
    if (preview.overlap) return t("req.err.leave.overlap");
    if (preview.overMax) return t("req.err.leave.max", { n: policy.maxPerRequest ?? 0 });
    if (!preview.enough)
      return t("req.err.leave.balance", { a: f.num(preview.available ?? 0, 1), d: preview.days });
    if (block && workdaysBetween(me.id, range.start, range.end) < BLOCK_LEAVE_MIN_DAYS)
      return t("req.err.leave.blockMin", { n: BLOCK_LEAVE_MIN_DAYS });
    return null;
  };

  const next = async () => {
    if (step === 1) {
      if (!policy) return setErrors({ type: t("leave.form.pickType") });
      return go(2);
    }
    if (step === 2) {
      const p = dateProblem();
      setErrors({ dates: p });
      if (!p) go(3);
      return;
    }
    if (step === 3) {
      const e: Record<string, string | null> = {
        reason: reason.trim() ? null : t("req.err.reason"),
        attach:
          policy && preview && needsAttachment(policy, preview.days) && !files.length
            ? t("leave.form.attachRequired")
            : null,
      };
      setErrors(e);
      if (!e.reason && !e.attach) go(4);
      return;
    }
    if (!policy || !range) return;
    try {
      const r = await send.run({
        employeeId: me.id,
        policyId: policy.id,
        startDate: range.start,
        endDate: range.end,
        halfDay: half,
        reason,
        delegateId: delegate,
        attachmentName: files[0]?.name ?? null,
        block,
      });
      setDone({ id: r.id });
    } catch (e) {
      appToast.error(requestError(e, t, lang));
    }
  };

  const titles: Record<Step, [string, string]> = {
    1: [t("leave.form.typeTitle"), t("leave.form.typeSub")],
    2: [
      t("leave.form.datesTitle"),
      half ? t("leave.form.datesSubSingle") : t("leave.form.datesSub"),
    ],
    3: [t("leave.form.detailsTitle"), t("leave.form.detailsSub")],
    4: [t("leave.form.reviewTitle"), t("leave.form.reviewSub")],
  };

  if (done) {
    const who = approvers[0];
    return (
      <SuccessScreen
        title={t("leave.form.successTitle")}
        message={t("leave.form.successBody", { name: who?.fullName ?? "HR" })}
        primary={{
          label: t("common.done"),
          onClick: () => navigate({ to: "/app/cuti", replace: true }),
        }}
        secondary={{
          label: t("req.viewRequest"),
          onClick: () => navigate({ to: "/app/cuti/$id", params: { id: done.id }, replace: true }),
        }}
      >
        {policy && range && preview && (
          <ReviewCard
            rows={[
              { label: t("leave.form.type"), value: t(`policy.${policy.id}`) },
              { label: t("leave.form.dates"), value: f.range(range.start, range.end) },
              { label: t("leave.form.duration"), value: f.days(preview.days) },
            ]}
          />
        )}
      </SuccessScreen>
    );
  }

  return (
    <Screen
      header={<Header title={t("screen.cuti.baru")} backTo="/app/cuti" onBack={stepBack} />}
      footer={
        step > 1 || policy ? (
          <PillButton
            block
            loading={send.pending}
            onClick={next}
            icon={step === 4 ? TreePalm : undefined}
          >
            {step === 4 ? t("leave.form.submit") : t("common.next")}
          </PillButton>
        ) : undefined
      }
    >
      <ScreenBody className="gap-6">
        <StepProgress step={step} total={4} title={titles[step][0]} subtitle={titles[step][1]} />
        <StepPane stepKey={step} dir={dir}>
          {step === 1 && (
            <TypeStep
              types={types.data}
              value={policyId}
              error={errors.type}
              onPick={(id) => {
                setPolicyId(id);
                setRange(null);
                setHalf(null);
                setErrors({});
                window.setTimeout(
                  () => navigate({ to: "/app/cuti/baru", search: { policy: id, step: 2 } }),
                  160,
                );
              }}
            />
          )}

          {step === 2 && policy && (
            <>
              <Note icon={LEAVE_ICON[policy.id] ?? TreePalm}>
                <span className="font-semibold">{t(`policy.${policy.id}`)}.</span>{" "}
                <span className="text-app-ink-2">{t(`leave.desc.${policy.id}`)}</span>
              </Note>
              <div className="flex flex-col gap-3">
                <LeaveCalendar
                  value={range}
                  onChange={(r) => {
                    setRange(r);
                    setErrors({});
                  }}
                  marks={marks}
                  today={today}
                  min={policy.id === "lp-sick" ? addDaysYmd(today, -30) : today}
                  max={addDaysYmd(today, 365)}
                  single={single}
                />
                <DatesSummary policy={policy} range={range} days={preview?.days ?? 0} half={half} />
                {errors.dates && (
                  <Note icon={AlertTriangle} tone="danger">
                    {errors.dates}
                  </Note>
                )}
              </div>

              {(policy.halfDay || policy.id === "lp-annual") && (
                <div className="overflow-hidden rounded-app-card bg-app-surface shadow-app-card [&>*+*]:border-t [&>*+*]:border-app-line">
                  {policy.halfDay && (
                    <div className="px-4 py-3.5">
                      <div className="flex min-h-11 items-center gap-3">
                        <div className="min-w-0 flex-1">
                          <p className="text-[16px] font-semibold text-app-ink">
                            {t("leave.form.halfDay")}
                          </p>
                          <p className="text-app-footnote text-app-ink-2">
                            {t("leave.form.halfDayHint")}
                          </p>
                        </div>
                        <Toggle
                          label={t("leave.form.halfDay")}
                          checked={!!half}
                          onChange={(v) => {
                            setHalf(v ? "morning" : null);
                            if (v) {
                              setBlock(false);
                              if (range && range.start !== range.end)
                                setRange({ start: range.start, end: range.start });
                            }
                          }}
                        />
                      </div>
                      {half && (
                        <ChoicePills
                          wrap
                          className="mt-3"
                          value={half}
                          onChange={setHalf}
                          options={[
                            { value: "morning", label: t("leave.form.morning") },
                            { value: "afternoon", label: t("leave.form.afternoon") },
                          ]}
                        />
                      )}
                    </div>
                  )}
                  {policy.id === "lp-annual" && (
                    <div className="flex min-h-[72px] items-center gap-3 px-4 py-3.5">
                      <IconTile icon={Layers} tone="blue" />
                      <div className="min-w-0 flex-1">
                        <p className="text-[16px] font-semibold text-app-ink">
                          {t("leave.form.block")}
                        </p>
                        <p className="text-app-footnote text-app-ink-2">
                          {t("leave.form.blockHint", { n: BLOCK_LEAVE_MIN_DAYS })}{" "}
                          <button
                            type="button"
                            onClick={() => setBlockInfo(true)}
                            className="font-semibold text-app-magenta"
                          >
                            {t("leave.form.learn")}
                          </button>
                        </p>
                      </div>
                      <Toggle
                        label={t("leave.form.block")}
                        checked={block}
                        disabled={!!half}
                        onChange={(v) => {
                          setBlock(v);
                          setErrors({});
                        }}
                      />
                    </div>
                  )}
                </div>
              )}
            </>
          )}

          {step === 3 && policy && (
            <>
              <TextAreaField
                label={t("req.reason")}
                placeholder={t("leave.form.reasonPh")}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                error={errors.reason}
              />
              <AttachField
                label={
                  <span className="flex items-center gap-2">
                    {t("req.attachment")}
                    {preview && needsAttachment(policy, preview.days) ? (
                      <span className="rounded-full bg-app-magenta-tint px-2 py-0.5 text-[12px] font-bold text-app-magenta">
                        {t("req.required")}
                      </span>
                    ) : (
                      <span className="font-medium text-app-ink-3">({t("common.optional")})</span>
                    )}
                  </span>
                }
                value={files}
                onChange={setFiles}
                error={errors.attach}
                hint={
                  policy.attachment === "over-1-day"
                    ? t("leave.form.attachHintSick")
                    : policy.attachment === "required"
                      ? t("leave.form.attachHintRequired", { policy: t(`policy.${policy.id}`) })
                      : undefined
                }
                max={3}
              />
              {canDelegate && (
                <SelectField
                  label={t("leave.form.delegate")}
                  optional
                  hint={t("leave.form.delegateHint")}
                  value={delegate ?? "none"}
                  onChange={(v) => setDelegate(v === "none" ? null : v)}
                  options={[
                    { value: "none", label: t("leave.form.delegateNone") },
                    ...delegates.map((d) => ({
                      value: d.id,
                      label: d.fullName,
                      hint: positionOf(d),
                    })),
                  ]}
                />
              )}
            </>
          )}

          {step === 4 && policy && range && preview && (
            <Review
              policy={policy}
              range={range}
              half={half}
              block={block}
              days={preview.days}
              available={preview.available}
              after={preview.afterRequest}
              used={types.data?.find((x) => x.policy.id === policy.id)?.used ?? 0}
              reason={reason}
              files={files}
              delegate={delegates.find((d) => d.id === delegate)?.fullName ?? null}
              approvers={approvers}
              onEdit={(s) => go(s)}
            />
          )}
        </StepPane>
      </ScreenBody>

      <BottomSheet
        open={blockInfo}
        onOpenChange={setBlockInfo}
        icon={Layers}
        tone="blue"
        title={t("leave.form.blockTitle")}
        description={t("leave.form.blockBody")}
        footer={
          <PillButton block variant="secondary" onClick={() => setBlockInfo(false)}>
            {t("leave.form.gotIt")}
          </PillButton>
        }
      >
        <ul className="mt-2 flex flex-col gap-3 px-1">
          {[1, 2, 3].map((n) => (
            <li key={n} className="flex items-center gap-3 text-app-callout text-app-ink">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-app-success-tint text-app-success">
                <Check size={16} strokeWidth={2.6} />
              </span>
              {t(`leave.form.blockRule${n}`)}
            </li>
          ))}
        </ul>
      </BottomSheet>
    </Screen>
  );
}

// ── Step 1: type ──────────────────────────────────────────────────────────

type TypeRow = Awaited<ReturnType<typeof leaveTypes>>[number];

function availabilityHint(
  x: TypeRow,
  t: (k: string, v?: Record<string, string | number>) => string,
  num: (n: number, d?: number) => string,
): string {
  const p = x.policy;
  if (p.tracksBalance) return t("leave.form.left", { n: num(x.available ?? 0, 1) });
  if (p.id === "lp-unpaid") return t("leave.form.unpaidHint", { n: p.maxPerRequest ?? 14 });
  if (p.period === "month") return t("leave.form.leftMonth", { n: x.available ?? 0 });
  if (p.period === "event") return t("leave.form.perEvent", { n: p.entitlement ?? 0 });
  if (p.period === "employment") return t("leave.form.perJob", { n: p.entitlement ?? 0 });
  return p.attachment === "over-1-day" ? t("leave.form.noLimitDoc") : t("leave.form.noLimit");
}

function TypeStep({
  types,
  value,
  error,
  onPick,
}: {
  types: TypeRow[] | undefined;
  value: string | null;
  error?: string | null;
  onPick: (id: string) => void;
}) {
  const { t } = useT();
  const f = useFmt();
  if (!types)
    return (
      <div className="flex flex-col gap-3">
        <Skeleton className="h-[148px] rounded-app-card" />
        <Skeleton className="h-[300px] rounded-app-card" />
      </div>
    );
  const option = (x: TypeRow) => {
    const on = x.policy.id === value;
    return (
      <SheetOption
        key={x.policy.id}
        icon={LEAVE_ICON[x.policy.id] ?? TreePalm}
        tone="blue"
        title={t(`policy.${x.policy.id}`)}
        hint={availabilityHint(x, t, f.num)}
        selected={on}
        onClick={() => {
          haptic();
          onPick(x.policy.id);
        }}
        trailing={
          <span
            className={cn(
              "flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2",
              on ? "border-app-plum bg-app-plum text-white" : "border-app-line",
            )}
          >
            {on && <Check size={14} strokeWidth={3} />}
          </span>
        }
      />
    );
  };
  return (
    <>
      {error && (
        <Note icon={AlertTriangle} tone="danger">
          {error}
        </Note>
      )}
      <section>
        <p className="mb-2 px-1 text-[14px] font-semibold text-app-ink-2">
          {t("leave.form.common")}
        </p>
        <div className="flex flex-col gap-0.5 rounded-app-card bg-app-surface p-2 shadow-app-card">
          {types.filter((x) => COMMON.includes(x.policy.id)).map(option)}
        </div>
      </section>
      <section>
        <p className="mb-2 px-1 text-[14px] font-semibold text-app-ink-2">{t("leave.form.more")}</p>
        <div className="flex flex-col gap-0.5 rounded-app-card bg-app-surface p-2 shadow-app-card">
          {types.filter((x) => !COMMON.includes(x.policy.id)).map(option)}
        </div>
      </section>
    </>
  );
}

// ── Step 2: summary pill under the calendar ───────────────────────────────

function DatesSummary({
  policy,
  range,
  days,
  half,
}: {
  policy: LeavePolicy;
  range: DateRange | null;
  days: number;
  half: "morning" | "afternoon" | null;
}) {
  const { t } = useT();
  const f = useFmt();
  if (!range) return null;
  return (
    <div className="flex items-center gap-3 rounded-[20px] bg-app-plum-night px-4 py-3.5 text-white">
      <div className="min-w-0 flex-1">
        <p className="truncate text-[15px] font-semibold">
          {range.start === range.end ? (
            f.weekdayDate(range.start)
          ) : (
            <span className="inline-flex items-center gap-1.5">
              {f.weekdayShort(range.start)}, {f.dayMonth(range.start)}
              <ArrowRight size={15} className="text-white/60" />
              {f.weekdayShort(range.end)}, {f.dayMonth(range.end)}
            </span>
          )}
        </p>
        {half && (
          <p className="text-app-footnote text-white/65">
            {t(half === "morning" ? "leave.form.morning" : "leave.form.afternoon")}
          </p>
        )}
      </div>
      <span className="shrink-0 rounded-full bg-white/14 px-3 py-1.5 text-[14px] font-bold tabular-nums">
        {policy.countBy === "calendar"
          ? t("leave.form.calDays", { n: days })
          : t("leave.form.workdays", { n: f.num(days, 1) })}
      </span>
    </div>
  );
}

// ── Step 4: review ────────────────────────────────────────────────────────

function Review({
  policy,
  range,
  half,
  block,
  days,
  available,
  after,
  used,
  reason,
  files,
  delegate,
  approvers,
  onEdit,
}: {
  policy: LeavePolicy;
  range: DateRange;
  half: "morning" | "afternoon" | null;
  block: boolean;
  days: number;
  available: number | null;
  after: number | null;
  used: number;
  reason: string;
  files: Attachment[];
  delegate: string | null;
  approvers: ReturnType<typeof myApprovers>;
  onEdit: (s: Step) => void;
}) {
  const { t } = useT();
  const f = useFmt();
  const dates =
    range.start === range.end
      ? half
        ? t("leave.form.halfOf", {
            part: t(half === "morning" ? "leave.form.morning" : "leave.form.afternoon"),
            date: f.weekdayDate(range.start),
          })
        : f.weekdayDate(range.start)
      : f.range(range.start, range.end);
  const editBtn = (s: Step) => (
    <button
      type="button"
      onClick={() => onEdit(s)}
      className="app-press -my-1 rounded-full px-2 py-1 text-[14px] font-semibold text-app-magenta"
    >
      {t("req.edit")}
    </button>
  );
  return (
    <>
      <BalanceImpact policy={policy} available={available} after={after} days={days} used={used} />

      <section>
        <div className="mb-2 flex items-center justify-between px-1">
          <p className="text-[14px] font-semibold text-app-ink-2">{t("req.summary")}</p>
          {editBtn(2)}
        </div>
        <ReviewCard
          rows={[
            { label: t("leave.form.type"), value: t(`policy.${policy.id}`) },
            { label: t("leave.form.dates"), value: dates },
            {
              label: t("leave.form.duration"),
              value: `${f.days(days)}${block ? `, ${t("leave.blockShort")}` : ""}`,
            },
          ]}
        />
      </section>
      <section>
        <div className="mb-2 flex items-center justify-between px-1">
          <p className="text-[14px] font-semibold text-app-ink-2">{t("req.details")}</p>
          {editBtn(3)}
        </div>
        <ReviewCard
          rows={[
            { label: t("req.reason"), value: <span className="font-medium">{reason}</span> },
            {
              label: t("leave.form.attach"),
              value: files.length
                ? files.map((x) => x.name).join(", ")
                : t("leave.form.attachNone"),
            },
            ...(delegate ? [{ label: t("leave.form.delegateTo"), value: delegate }] : []),
          ]}
        />
      </section>
      {approvers.length > 0 && (
        <section>
          <p className="mb-2 px-1 text-[14px] font-semibold text-app-ink-2">{t("req.approvers")}</p>
          <div className="flex items-center gap-3 rounded-app-card bg-app-surface p-4 shadow-app-card">
            <div className="flex -space-x-2.5">
              {approvers.map((a) => (
                <Avatar key={a.id} employee={a} size={40} className="ring-[3px] ring-app-surface" />
              ))}
            </div>
            <p className="min-w-0 flex-1 text-app-subhead text-app-ink-2">
              {approvers.length > 1 ? (
                t("req.approversLine", {
                  a: approvers[0]!.fullName,
                  b: approvers[1]!.fullName,
                })
              ) : (
                <span className="font-semibold text-app-ink">{approvers[0]!.fullName}</span>
              )}
            </p>
          </div>
        </section>
      )}
    </>
  );
}

function BalanceImpact({
  policy,
  available,
  after,
  days,
  used,
}: {
  policy: LeavePolicy;
  available: number | null;
  after: number | null;
  days: number;
  used: number;
}) {
  const { t } = useT();
  const f = useFmt();
  if (available === null || after === null)
    return (
      <Note icon={Info} tone="info">
        <span className="font-semibold">{t("leave.form.noBalance")}.</span>{" "}
        <span className="text-app-ink-2">{t("leave.form.usedSoFar", { n: f.num(used, 1) })}</span>
      </Note>
    );
  const total = Math.max(available, 1);
  return (
    <section className="rounded-app-card bg-app-surface p-5 shadow-app-card">
      <div className="grid grid-cols-[1fr_auto_1fr] items-start gap-2">
        <div>
          <p className="text-app-footnote font-semibold text-app-ink-2">
            {t("leave.form.balanceNow")}
          </p>
          <p className="flex h-12 items-end text-[30px] leading-9 font-[750] tracking-[-0.03em] text-app-ink-3 tabular-nums">
            {f.num(available, 1)}
          </p>
        </div>
        <span className="mt-7 flex h-8 items-center gap-1 rounded-full bg-app-plum-tint px-3 text-[14px] font-bold text-app-plum tabular-nums">
          −{f.num(days, 1)}
          <ArrowRight size={14} strokeWidth={2.6} />
        </span>
        <div className="text-right">
          <p className="text-app-footnote font-semibold text-app-ink-2">
            {t("leave.form.balanceAfter")}
          </p>
          <p
            className={cn(
              "flex h-12 items-end justify-end gap-1 text-[40px] leading-[44px] font-[750] tracking-[-0.045em] tabular-nums",
              after < 0 ? "text-app-danger" : "text-app-ink",
            )}
          >
            {f.num(after, 1)}
            <span className="pb-1.5 text-[15px] leading-5 font-semibold tracking-normal text-app-ink-2">
              {t("leave.unitDays")}
            </span>
          </p>
        </div>
      </div>
      <Meter
        className="mt-4"
        used={Math.max(0, after)}
        pending={Math.min(days, Math.max(0, available))}
        total={total}
        tone="blue"
      />
      <p className="mt-2.5 text-app-footnote text-app-ink-2">
        {t(`policy.${policy.id}`)}
        {after < 0 ? `. ${t("leave.form.minusNote")}` : ""}
      </p>
    </section>
  );
}

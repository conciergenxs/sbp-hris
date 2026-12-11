import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useMemo, useState, type ReactNode } from "react";
import { AlertTriangle, ArrowRight, Check, ChevronDown, Info, TreePalm } from "lucide-react";
import { cn } from "@/lib/app/cn";
import { useApi, useMutation } from "@/lib/use-api";
import { useT } from "@/lib/app/i18n";
import { useFmt } from "@/lib/app/format";
import { useMe } from "@/lib/app/session";
import {
  addDaysYmd,
  delegateCandidates,
  holdsApprovals,
  leaveTypes,
  myApprovers,
  needsAttachment,
  previewLeave,
  requestError,
  submitLeave,
  todayYmd,
  type LeavePolicy,
} from "@/lib/api/app-requests";
import { positionOf } from "@/lib/api/app";
import {
  AttachField,
  Avatar,
  BottomSheet,
  Header,
  PillButton,
  Screen,
  ScreenBody,
  SelectField,
  SheetOption,
  Skeleton,
  SuccessScreen,
  TextAreaField,
  appToast,
  haptic,
  type Attachment,
  type DateRange,
} from "@/components/mobile";
import { IllustratedTile } from "@/components/mobile/illustrated-icons";
import { LeaveCalendar, Meter, Note, ReviewCard, leaveArt } from "@/components/mobile/requests";

export const Route = createFileRoute("/app/cuti/baru")({
  validateSearch: (s: Record<string, unknown>): { policy?: string } => ({
    policy: typeof s.policy === "string" ? s.policy : undefined,
  }),
  component: LeaveForm,
});

const COMMON = ["lp-annual", "lp-sick"];

type TypeRow = Awaited<ReturnType<typeof leaveTypes>>[number];

/**
 * Ajukan cuti on one page, in Talenta's order: type, dates, reason,
 * attachment, delegate. The summary at the bottom shows what it does to the
 * balance, so there is no separate review step.
 */
function LeaveForm() {
  const me = useMe();
  const { t, lang } = useT();
  const f = useFmt();
  const navigate = useNavigate();
  const search = Route.useSearch();
  const types = useApi(() => leaveTypes(me.id), [me.id]);

  const [policyId, setPolicyId] = useState<string | null>(search.policy ?? null);
  const [typeSheet, setTypeSheet] = useState(false);
  const [range, setRange] = useState<DateRange | null>(null);
  const [reason, setReason] = useState("");
  const [files, setFiles] = useState<Attachment[]>([]);
  const [delegate, setDelegate] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string | null>>({});
  const [done, setDone] = useState<{ id: string } | null>(null);
  const send = useMutation(submitLeave);

  const row = types.data?.find((x) => x.policy.id === policyId) ?? null;
  const policy = row?.policy ?? null;
  const today = todayYmd();
  const minDate = policy?.id === "lp-sick" ? addDaysYmd(today, -30) : today;

  const preview =
    policy && range ? previewLeave(me.id, policy.id, range.start, range.end, false) : null;

  const approvers = myApprovers(me.id);
  const delegates = useMemo(() => delegateCandidates(me.id), [me.id]);
  const canDelegate = holdsApprovals(me.id) && delegates.length > 0;
  const attachNeeded = !!policy && !!preview && needsAttachment(policy, preview.days);

  const dateProblem = (): string | null => {
    if (!range) return t("leave.form.pickDates");
    if (!policy || !preview) return null;
    if (preview.days <= 0) return t("req.err.leave.dayOff");
    if (preview.overlap) return t("req.err.leave.overlap");
    if (preview.overMax) return t("req.err.leave.max", { n: policy.maxPerRequest ?? 0 });
    if (!preview.enough)
      return t("req.err.leave.balance", { a: f.num(preview.available ?? 0, 1), d: preview.days });
    return null;
  };
  // Date problems show as soon as they exist; the rest wait for "Ajukan".
  const liveDateProblem = range && policy ? dateProblem() : null;

  const pickType = (id: string) => {
    haptic();
    setPolicyId(id);
    setTypeSheet(false);
    setErrors((e) => ({ ...e, type: null, attach: null }));
    const min = id === "lp-sick" ? addDaysYmd(today, -30) : today;
    if (range && range.start < min) setRange(null);
  };

  const submit = async () => {
    const e: Record<string, string | null> = {
      type: policy ? null : t("leave.form.pickType"),
      dates: dateProblem(),
      reason: reason.trim() ? null : t("req.err.reason"),
      attach: attachNeeded && !files.length ? t("leave.form.attachRequired") : null,
    };
    setErrors(e);
    const first = (["type", "dates", "reason", "attach"] as const).find((k) => e[k]);
    if (first) {
      document
        .getElementById(`leave-${first}`)
        ?.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }
    if (!policy || !range) return;
    try {
      const r = await send.run({
        employeeId: me.id,
        policyId: policy.id,
        startDate: range.start,
        endDate: range.end,
        halfDay: null,
        reason,
        delegateId: delegate,
        attachmentName: files[0]?.name ?? null,
        block: false,
      });
      setDone({ id: r.id });
    } catch (err) {
      appToast.error(requestError(err, t, lang));
    }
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
      header={<Header title={t("screen.cuti.baru")} backTo="/app/cuti" />}
      footer={
        <PillButton block loading={send.pending} onClick={submit} icon={TreePalm}>
          {t("leave.form.submit")}
        </PillButton>
      }
    >
      <ScreenBody className="gap-6">
        {/* 1. Type */}
        <Section id="leave-type" label={t("leave.form.typeLabel")} error={errors.type}>
          {!types.data ? (
            <Skeleton className="h-[68px] rounded-app-field" />
          ) : (
            <button
              type="button"
              onClick={() => setTypeSheet(true)}
              aria-invalid={!!errors.type || undefined}
              className={cn(
                "app-press flex min-h-[68px] w-full items-center gap-3 rounded-app-field border bg-app-surface px-3.5 py-2.5 text-left outline-none",
                errors.type ? "border-app-danger/60" : "border-app-line",
              )}
            >
              <IllustratedTile name={policy ? leaveArt(policy.id) : "leave"} size={44} />
              <span className="min-w-0 flex-1">
                {row ? (
                  <>
                    <span className="block truncate text-[16px] font-semibold text-app-ink">
                      {t(`policy.${row.policy.id}`)}
                    </span>
                    <span className="block truncate text-app-footnote text-app-ink-2">
                      {availabilityHint(row, t, f.num)}
                    </span>
                  </>
                ) : (
                  <span className="block text-[16px] font-medium text-app-ink-3">
                    {t("leave.form.typePh")}
                  </span>
                )}
              </span>
              <ChevronDown size={20} className="shrink-0 text-app-ink-3" />
            </button>
          )}
          {policy && (
            <p className="px-1 text-app-footnote text-app-ink-2">{t(`leave.desc.${policy.id}`)}</p>
          )}
        </Section>

        {/* 2. Dates */}
        <Section id="leave-dates" label={t("leave.form.datesLabel")}>
          <LeaveCalendar
            value={range}
            onChange={(r) => {
              setRange(r);
              setErrors((e) => ({ ...e, dates: null }));
            }}
            today={today}
            min={minDate}
            max={addDaysYmd(today, 365)}
          />
          {range && <DatesSummary policy={policy} range={range} days={preview?.days ?? 0} />}
          {(errors.dates || liveDateProblem) && (
            <Note icon={AlertTriangle} tone="danger">
              {errors.dates ?? liveDateProblem}
            </Note>
          )}
        </Section>

        {/* 3. Reason */}
        <div id="leave-reason">
          <TextAreaField
            label={t("req.reason")}
            placeholder={t("leave.form.reasonPh")}
            value={reason}
            onChange={(e) => {
              setReason(e.target.value);
              if (errors.reason) setErrors((x) => ({ ...x, reason: null }));
            }}
            error={errors.reason}
          />
        </div>

        {/* 4. Attachment: required or optional by policy and length */}
        <div id="leave-attach">
          <AttachField
            label={
              <span className="flex items-center gap-2">
                {t("req.attachment")}
                {attachNeeded ? (
                  <span className="rounded-full bg-app-magenta-tint px-2 py-0.5 text-[12px] font-bold text-app-magenta">
                    {t("req.required")}
                  </span>
                ) : (
                  <span className="font-medium text-app-ink-3">({t("common.optional")})</span>
                )}
              </span>
            }
            value={files}
            onChange={(v) => {
              setFiles(v);
              if (errors.attach) setErrors((x) => ({ ...x, attach: null }));
            }}
            error={errors.attach}
            hint={
              policy?.attachment === "over-1-day"
                ? t("leave.form.attachHintSick")
                : policy?.attachment === "required"
                  ? t("leave.form.attachHintRequired", { policy: t(`policy.${policy.id}`) })
                  : undefined
            }
            max={3}
          />
        </div>

        {/* 5. Delegate, for people who approve others */}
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
                leading: <Avatar employee={d} size={40} />,
              })),
            ]}
          />
        )}

        {/* 6. What it does to the balance, and who approves */}
        {policy && range && preview && preview.days > 0 && (
          <Section label={t("req.summary")}>
            <BalanceImpact
              policy={policy}
              available={preview.available}
              after={preview.afterRequest}
              days={preview.days}
              used={row?.used ?? 0}
            />
          </Section>
        )}
      </ScreenBody>

      <TypeSheet
        open={typeSheet}
        onOpenChange={setTypeSheet}
        types={types.data}
        value={policyId}
        onPick={pickType}
      />
    </Screen>
  );
}

/** A labelled block of the form; the id is where a failed submit scrolls to. */
function Section({
  id,
  label,
  aside,
  error,
  children,
}: {
  id?: string;
  label: string;
  aside?: string;
  error?: string | null;
  children: ReactNode;
}) {
  return (
    <section id={id} className="flex scroll-mt-24 flex-col gap-2.5">
      <div className="flex items-baseline justify-between gap-3 px-1">
        <p className="text-[15px] font-semibold text-app-ink">{label}</p>
        {aside && <p className="truncate text-app-footnote text-app-ink-3">{aside}</p>}
      </div>
      {children}
      {error && (
        <p role="alert" className="px-1 text-app-footnote font-medium text-app-danger">
          {error}
        </p>
      )}
    </section>
  );
}

// ── Type sheet ────────────────────────────────────────────────────────────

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

function TypeSheet({
  open,
  onOpenChange,
  types,
  value,
  onPick,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  types: TypeRow[] | undefined;
  value: string | null;
  onPick: (id: string) => void;
}) {
  const { t } = useT();
  const f = useFmt();
  const option = (x: TypeRow) => {
    const on = x.policy.id === value;
    return (
      <SheetOption
        key={x.policy.id}
        leading={<IllustratedTile name={leaveArt(x.policy.id)} size={44} />}
        title={t(`policy.${x.policy.id}`)}
        hint={availabilityHint(x, t, f.num)}
        selected={on}
        onClick={() => onPick(x.policy.id)}
        trailing={
          on ? <Check size={22} strokeWidth={2.6} className="shrink-0 text-app-magenta" /> : null
        }
      />
    );
  };
  return (
    <BottomSheet open={open} onOpenChange={onOpenChange} title={t("leave.form.typeTitle")}>
      {types && (
        <>
          <p className="mb-1 px-1 text-[14px] font-semibold text-app-ink-2">
            {t("leave.form.common")}
          </p>
          <div className="-mx-2 flex flex-col gap-0.5">
            {types.filter((x) => COMMON.includes(x.policy.id)).map(option)}
          </div>
          <p className="mt-4 mb-1 px-1 text-[14px] font-semibold text-app-ink-2">
            {t("leave.form.more")}
          </p>
          <div className="-mx-2 flex flex-col gap-0.5">
            {types.filter((x) => !COMMON.includes(x.policy.id)).map(option)}
          </div>
        </>
      )}
    </BottomSheet>
  );
}

// ── The picked dates, under the calendar ──────────────────────────────────

function DatesSummary({
  policy,
  range,
  days,
}: {
  policy: LeavePolicy | null;
  range: DateRange | null;
  days: number;
}) {
  const { t } = useT();
  const f = useFmt();
  if (!range) return null;
  const count = !policy
    ? null
    : policy.countBy === "calendar"
      ? t("leave.form.calDays", { n: days })
      : t("leave.form.workdays", { n: f.num(days, 1) });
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
      </div>
      {count && (
        <span className="shrink-0 rounded-full bg-white/14 px-3 py-1.5 text-[14px] font-bold tabular-nums">
          {count}
        </span>
      )}
    </div>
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

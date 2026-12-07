import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import {
  CalendarCheck,
  Check,
  DoorOpen,
  FileSignature,
  Info,
  MessageCircleHeart,
  Phone,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { cn } from "@/lib/app/cn";
import { useApi, useMutation } from "@/lib/use-api";
import { useT } from "@/lib/app/i18n";
import { useFmt } from "@/lib/app/format";
import { useMe } from "@/lib/app/session";
import {
  RESIGN_REASONS,
  addDaysYmd,
  requestError,
  resignationInfo,
  submitResignationRequest,
  todayYmd,
  type ResignReason,
} from "@/lib/api/app-requests";
import { siteOf } from "@/lib/api/app";
import { parseYmd, ymd } from "@/mocks/dates";
import {
  AttachField,
  Avatar,
  DateField,
  Header,
  IconTile,
  PillButton,
  Screen,
  ScreenBody,
  Skeleton,
  SuccessScreen,
  TextAreaField,
  appToast,
  haptic,
  type Attachment,
} from "@/components/mobile";
import {
  ChoicePills,
  LoadError,
  Note,
  ReviewCard,
  StepPane,
  StepProgress,
  useStepDirection,
  useStepBack,
} from "@/components/mobile/requests";

type Step = 0 | 1 | 2 | 3;

export const Route = createFileRoute("/app/resign/")({
  validateSearch: (s: Record<string, unknown>): { step?: Step } => ({
    step: [0, 1, 2, 3].includes(Number(s.step)) ? (Number(s.step) as Step) : undefined,
  }),
  component: ResignForm,
});

function ResignForm() {
  const me = useMe();
  const { t, lang } = useT();
  const f = useFmt();
  const navigate = useNavigate();
  const search = Route.useSearch();
  const info = useApi(() => resignationInfo(me.id), [me.id]);
  const today = todayYmd();

  const [lastDay, setLastDay] = useState<string | null>(null);
  const [earlyReason, setEarlyReason] = useState("");
  const [reason, setReason] = useState<ResignReason | null>(null);
  const [note, setNote] = useState("");
  const [letter, setLetter] = useState<Attachment[]>([]);
  const [agree, setAgree] = useState(false);
  const [errors, setErrors] = useState<Record<string, string | null>>({});
  const [done, setDone] = useState(false);
  const send = useMutation(submitResignationRequest);

  const wanted: Step = search.step ?? 0;
  const step: Step = wanted >= 2 && !lastDay ? 1 : wanted === 3 && !reason ? 2 : wanted;
  const dir = useStepDirection(step);
  const go = (s: Step, replace = false) =>
    navigate({ to: "/app/resign", search: { step: s }, replace });
  const stepBack = useStepBack(step, 0, (s, replace) => go(s as Step, replace));

  // Someone with a request in progress sees its status instead.
  useEffect(() => {
    if (info.data?.current && !done) navigate({ to: "/app/resign/status", replace: true });
  }, [info.data, done, navigate]);

  const earliest = info.data?.earliest ?? addDaysYmd(today, 30);
  const early = !!lastDay && lastDay < earliest;
  const quick = useMemo(() => {
    // Last days fall on working days: the notice date moves forward to a
    // weekday, month ends move back to the last weekday of the month.
    const shift = (d: Date, step: 1 | -1) => {
      while (d.getDay() === 0 || d.getDay() === 6) d.setDate(d.getDate() + step);
      return ymd(d);
    };
    const e = parseYmd(earliest);
    const first = shift(new Date(e), 1);
    const monthEnd = shift(new Date(e.getFullYear(), e.getMonth() + 1, 0), -1);
    const nextEnd = shift(new Date(e.getFullYear(), e.getMonth() + 2, 0), -1);
    return [
      { value: first, label: t("rs.quick.notice", { n: info.data?.noticeDays ?? 30 }) },
      ...(monthEnd > first
        ? [
            {
              value: monthEnd,
              label: t("rs.quick.monthEnd", { month: f.monthsLong[e.getMonth()]! }),
            },
          ]
        : []),
      {
        value: nextEnd,
        label: t("rs.quick.monthEnd", { month: f.monthsLong[(e.getMonth() + 1) % 12]! }),
      },
    ];
  }, [earliest, info.data?.noticeDays, f.monthsLong, t]);

  const header = <Header title={t("screen.resign")} backTo="/app/akun" onBack={stepBack} />;
  if (info.error && !info.data)
    return (
      <Screen header={header}>
        <ScreenBody>
          <LoadError onRetry={info.reload} />
        </ScreenBody>
      </Screen>
    );
  if (!info.data || (info.data.current && !done))
    return (
      <Screen header={header}>
        <ScreenBody>
          <Skeleton className="h-[260px] rounded-app-card" />
          <Skeleton className="h-[200px] rounded-app-card" />
        </ScreenBody>
      </Screen>
    );

  const d = info.data;
  const hr = d.approvers[d.approvers.length - 1];
  const days = lastDay
    ? Math.round((parseYmd(lastDay).getTime() - parseYmd(today).getTime()) / 86_400_000)
    : 0;

  const next = async () => {
    if (step === 0) return go(1);
    if (step === 1) {
      const e = {
        date: lastDay ? null : t("rs.pickDate"),
        early: early && !earlyReason.trim() ? t("req.err.rs.early", { n: d.noticeDays }) : null,
      };
      setErrors(e);
      if (!e.date && !e.early) go(2);
      return;
    }
    if (step === 2) {
      const e = { reason: reason ? null : t("rs.pickReason") };
      setErrors(e);
      if (!e.reason) go(3);
      return;
    }
    if (!agree) return setErrors({ agree: t("rs.confirmErr") });
    try {
      await send.run({
        employeeId: me.id,
        lastDay: lastDay!,
        reason: reason!,
        note,
        earlyReason: early ? earlyReason : "",
        letterName: letter[0]?.name ?? null,
      });
      setDone(true);
    } catch (e) {
      appToast.error(requestError(e, t, lang));
    }
  };

  if (done)
    return (
      <SuccessScreen
        title={t("rs.successTitle")}
        message={t("rs.successBody", { name: d.approvers[0]?.fullName ?? "HR" })}
        primary={{
          label: t("rs.viewStatus"),
          onClick: () => navigate({ to: "/app/resign/status", replace: true }),
        }}
        secondary={{
          label: t("common.backHome"),
          onClick: () => navigate({ to: "/app", replace: true }),
        }}
      />
    );

  const titles: Record<Exclude<Step, 0>, [string, string]> = {
    1: [t("rs.dateTitle"), t("rs.dateSub", { n: d.noticeDays })],
    2: [t("rs.reasonTitle"), t("rs.reasonSub")],
    3: [t("rs.reviewTitle"), t("rs.reviewSub")],
  };

  return (
    <Screen
      header={header}
      footer={
        <PillButton
          block
          loading={send.pending}
          onClick={next}
          icon={step === 3 ? DoorOpen : undefined}
        >
          {step === 0 ? t("rs.start") : step === 3 ? t("rs.submit") : t("common.next")}
        </PillButton>
      }
    >
      <ScreenBody className="gap-6">
        {step === 0 ? (
          <StepPane stepKey={0} dir={dir}>
            <div className="flex flex-col items-center px-4 pt-4 text-center">
              <span className="relative flex h-20 w-20 items-center justify-center rounded-[26px] bg-[#fde7eb] text-[#be2848]">
                <MessageCircleHeart size={36} strokeWidth={1.8} />
                <span className="absolute -top-1 -right-1 h-3 w-3 rounded-full bg-app-amber ring-[3px] ring-app-canvas" />
              </span>
              <h2 className="mt-5 text-app-title1 text-app-ink">{t("rs.introTitle")}</h2>
              <p className="mt-2 text-app-callout text-app-ink-2">{t("rs.introBody")}</p>
            </div>
            <ol className="flex flex-col gap-0.5 rounded-app-card bg-app-surface p-2 shadow-app-card">
              {[CalendarCheck, FileSignature, ShieldCheck, Sparkles].map((Icon, i) => (
                <li key={i} className="flex min-h-[60px] items-center gap-3.5 px-3 py-2">
                  <IconTile icon={Icon} tone="rose" />
                  <span className="text-[15px] font-semibold text-app-ink">
                    {t(`rs.how${i + 1}`)}
                  </span>
                </li>
              ))}
            </ol>
            {hr && (
              <section className="flex items-center gap-3.5 rounded-app-card bg-app-surface p-4 shadow-app-card">
                <Avatar employee={hr} size={48} />
                <div className="min-w-0 flex-1">
                  <p className="text-app-headline text-app-ink">{t("rs.talkTitle")}</p>
                  <p className="truncate text-app-subhead font-semibold text-app-ink">
                    {hr.fullName}
                  </p>
                  <p className="truncate text-app-footnote text-app-ink-2">
                    {t("rs.talkBody", { site: siteOf(hr) })}
                  </p>
                </div>
                <a
                  href={`tel:${hr.phone}`}
                  aria-label={t("rs.call")}
                  className="app-press flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-app-plum-tint text-app-plum"
                >
                  <Phone size={19} />
                </a>
              </section>
            )}
          </StepPane>
        ) : (
          <>
            <StepProgress
              step={step}
              total={3}
              title={titles[step][0]}
              subtitle={titles[step][1]}
            />
            <StepPane stepKey={step} dir={dir}>
              {step === 1 && (
                <>
                  <div
                    role="radiogroup"
                    aria-label={t("rs.lastDay")}
                    className="flex flex-col gap-0.5 rounded-app-card bg-app-surface p-2 shadow-app-card"
                  >
                    {quick.map((q) => {
                      const on = q.value === lastDay;
                      return (
                        <button
                          key={q.value}
                          type="button"
                          role="radio"
                          aria-checked={on}
                          onClick={() => {
                            haptic();
                            setLastDay(q.value);
                            setErrors({});
                          }}
                          className={cn(
                            "app-press flex min-h-[64px] items-center gap-3.5 rounded-[18px] px-3 py-2.5 text-left outline-none",
                            on ? "bg-app-plum-tint" : "active:bg-app-sunken",
                          )}
                        >
                          <span className="flex h-11 w-11 shrink-0 flex-col items-center justify-center rounded-[14px] bg-[#fde7eb] text-[#be2848]">
                            <span className="text-[11px] leading-3 font-bold">
                              {f.monthsShort[parseYmd(q.value).getMonth()]}
                            </span>
                            <span className="text-[18px] leading-5 font-[750] tabular-nums">
                              {parseYmd(q.value).getDate()}
                            </span>
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block text-[16px] font-semibold text-app-ink">
                              {f.weekdayDate(q.value)}
                            </span>
                            <span className="block text-app-subhead text-app-ink-2">{q.label}</span>
                          </span>
                          <span
                            className={cn(
                              "flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2",
                              on ? "border-app-plum bg-app-plum text-white" : "border-app-line",
                            )}
                          >
                            {on && <Check size={14} strokeWidth={3} />}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                  <DateField
                    label={t("rs.pickOther")}
                    value={quick.some((q) => q.value === lastDay) ? null : lastDay}
                    onChange={(v) => {
                      setLastDay(v);
                      setErrors({});
                    }}
                    min={addDaysYmd(today, 1)}
                    max={addDaysYmd(today, 180)}
                    error={errors.date}
                    hint={t("rs.earliest", { date: f.weekdayDate(earliest) })}
                  />
                  {lastDay && (
                    <div className="flex items-center gap-3 rounded-[20px] bg-app-plum-night px-4 py-3.5 text-white">
                      <CalendarCheck size={20} className="shrink-0 text-white/70" />
                      <p className="min-w-0 flex-1 truncate text-[15px] font-semibold">
                        {f.weekdayDate(lastDay)} {parseYmd(lastDay).getFullYear()}
                      </p>
                      <span className="rounded-full bg-white/14 px-3 py-1 text-[13px] font-bold tabular-nums">
                        {t("rs.daysAway", { n: days })}
                      </span>
                    </div>
                  )}
                  {early && (
                    <>
                      <Note icon={Info} tone="warning">
                        {t("rs.earlyNote", { n: d.noticeDays })}
                      </Note>
                      <TextAreaField
                        label={t("rs.earlyReason")}
                        placeholder={t("rs.earlyReasonPh")}
                        value={earlyReason}
                        onChange={(e) => setEarlyReason(e.target.value)}
                        error={errors.early}
                      />
                    </>
                  )}
                  {d.status === "Contract" && d.contractEnd && (
                    <Note icon={Info} tone="info">
                      {t("rs.contractNote", { date: f.date(d.contractEnd) })}
                    </Note>
                  )}
                </>
              )}

              {step === 2 && (
                <>
                  <div className="flex flex-col gap-2">
                    <p className="px-1 text-[15px] font-semibold text-app-ink">{t("rs.reason")}</p>
                    <ChoicePills
                      wrap
                      value={reason}
                      onChange={(v) => {
                        setReason(v);
                        setErrors({});
                      }}
                      options={RESIGN_REASONS.map((r) => ({ value: r, label: t(`rs.r.${r}`) }))}
                    />
                    {errors.reason && (
                      <p
                        role="alert"
                        className="px-1 text-app-footnote font-medium text-app-danger"
                      >
                        {errors.reason}
                      </p>
                    )}
                  </div>
                  <TextAreaField
                    label={t("rs.note")}
                    optional
                    maxLength={500}
                    placeholder={t("rs.notePh")}
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                  />
                  <AttachField
                    label={t("rs.letter")}
                    optional
                    hint={t("rs.letterHint")}
                    value={letter}
                    onChange={setLetter}
                    max={1}
                  />
                </>
              )}

              {step === 3 && lastDay && reason && (
                <>
                  <ReviewCard
                    rows={[
                      {
                        label: t("rs.lastDay"),
                        value: `${f.weekdayDate(lastDay)} ${parseYmd(lastDay).getFullYear()}`,
                      },
                      ...(early ? [{ label: t("rs.status.early"), value: earlyReason }] : []),
                      { label: t("rs.reason"), value: t(`rs.r.${reason}`) },
                      {
                        label: t("rs.status.note"),
                        value: (
                          <span className="font-medium">{note.trim() || t("rs.noteNone")}</span>
                        ),
                      },
                      {
                        label: t("rs.status.letter"),
                        value: letter[0]?.name ?? t("rs.letterNone"),
                      },
                    ]}
                  />
                  <section>
                    <p className="mb-2 px-1 text-[14px] font-semibold text-app-ink-2">
                      {t("rs.afterTitle")}
                    </p>
                    <ul className="flex flex-col gap-3 rounded-app-card bg-app-surface p-4 shadow-app-card">
                      {[
                        t("rs.afterLeave", { n: f.num(d.leaveLeft, 1) }),
                        ...(d.loansOpen || d.openAdvances ? [t("rs.afterLoan")] : []),
                        t("rs.afterDocs"),
                      ].map((line) => (
                        <li key={line} className="flex gap-3 text-app-subhead text-app-ink">
                          <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-app-plum-tint text-app-plum">
                            <Check size={12} strokeWidth={3} />
                          </span>
                          {line}
                        </li>
                      ))}
                    </ul>
                  </section>
                  {d.approvers.length > 0 && (
                    <section className="flex items-center gap-3 rounded-app-card bg-app-surface p-4 shadow-app-card">
                      <div className="flex -space-x-2.5">
                        {d.approvers.map((a) => (
                          <Avatar
                            key={a.id}
                            employee={a}
                            size={40}
                            className="ring-[3px] ring-app-surface"
                          />
                        ))}
                      </div>
                      <p className="min-w-0 flex-1 text-app-subhead text-app-ink-2">
                        {d.approvers.length > 1
                          ? t("req.approversLine", {
                              a: d.approvers[0]!.fullName,
                              b: d.approvers[1]!.fullName,
                            })
                          : d.approvers[0]!.fullName}
                      </p>
                    </section>
                  )}
                  <button
                    type="button"
                    role="checkbox"
                    aria-checked={agree}
                    onClick={() => {
                      haptic();
                      setAgree((a) => !a);
                      setErrors({});
                    }}
                    className={cn(
                      "app-press flex items-start gap-3 rounded-[20px] border bg-app-surface p-4 text-left outline-none",
                      errors.agree
                        ? "border-app-danger/60"
                        : agree
                          ? "border-app-plum"
                          : "border-app-line",
                    )}
                  >
                    <span
                      className={cn(
                        "mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-[8px] border-2 transition-colors",
                        agree ? "border-app-plum bg-app-plum text-white" : "border-app-ink-3/50",
                      )}
                    >
                      {agree && <Check size={15} strokeWidth={3} />}
                    </span>
                    <span className="text-app-callout font-medium text-app-ink">
                      {t("rs.confirm")}
                    </span>
                  </button>
                  {errors.agree && (
                    <p
                      role="alert"
                      className="-mt-5 px-1 text-app-footnote font-medium text-app-danger"
                    >
                      {errors.agree}
                    </p>
                  )}
                </>
              )}
            </StepPane>
          </>
        )}
      </ScreenBody>
    </Screen>
  );
}

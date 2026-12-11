import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { AlertTriangle, ArrowRight, Timer, TimerOff } from "lucide-react";
import { useMutation } from "@/lib/use-api";
import { useT } from "@/lib/app/i18n";
import { useFmt } from "@/lib/app/format";
import { useMe } from "@/lib/app/session";
import {
  OVERTIME_AHEAD_DAYS,
  addDaysYmd,
  canRequestOvertime,
  myApprovers,
  previewOvertime,
  requestError,
  submitOvertime,
  todayYmd,
} from "@/lib/api/app-requests";
import { OT_LIMITS, fromMin, shiftOn, toMin } from "@/lib/api/time";
import {
  AttachField,
  DateField,
  EmptyState,
  Header,
  NumberStepper,
  PillButton,
  Screen,
  ScreenBody,
  SuccessScreen,
  TextAreaField,
  TimeField,
  appToast,
  type Attachment,
} from "@/components/mobile";
import { IllustratedTile } from "@/components/mobile/illustrated-icons";
import { ChoicePills, Note, PlumCard, ReviewCard } from "@/components/mobile/requests";

export const Route = createFileRoute("/app/lembur/baru")({
  validateSearch: (s: Record<string, unknown>): { date?: string } => ({
    date: typeof s.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s.date) ? s.date : undefined,
  }),
  component: OvertimeForm,
});

type When = "after" | "before";

function OvertimeForm() {
  const me = useMe();
  const { t, lang } = useT();
  const f = useFmt();
  const navigate = useNavigate();
  const search = Route.useSearch();
  const today = todayYmd();

  const [date, setDate] = useState<string>(search.date ?? today);
  const [when, setWhen] = useState<When>("after");
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [brk, setBrk] = useState(0);
  const [reason, setReason] = useState("");
  const [files, setFiles] = useState<Attachment[]>([]);
  const [errors, setErrors] = useState<Record<string, string | null>>({});
  const [done, setDone] = useState<{ id: string } | null>(null);
  const send = useMutation(submitOvertime);

  const shift = useMemo(() => (date ? shiftOn(me, date) : null), [me, date]);
  const workday = shift?.kind === "work";

  // Default times follow the shift: after-shift starts at the shift end,
  // before-shift ends at the shift start. Two hours, or less when the day
  // already has overtime, so the form never opens over the daily limit.
  useEffect(() => {
    if (!shift) return;
    if (shift.kind !== "work") {
      setStart("08:00");
      setEnd("12:00");
      return;
    }
    const probe = previewOvertime(me.id, date, "00:00", "00:30", 0);
    const already = probe?.limits.applies ? probe.limits.dayTotal - probe.minutes : 0;
    const room = OT_LIMITS.dailyMinutes - already;
    const dur = room >= 30 ? Math.min(120, room) : 120;
    if (when === "after") {
      setStart(shift.end);
      setEnd(fromMin((toMin(shift.end) + dur) % 1440));
    } else {
      setStart(fromMin((toMin(shift.start) - dur + 1440) % 1440));
      setEnd(shift.start);
    }
  }, [shift, when, me.id, date]);

  const p = start && end ? previewOvertime(me.id, date, start, end, brk) : null;
  const approvers = myApprovers(me.id);
  // Over a limit shows as soon as the times say so, not only on submit.
  const limitProblem =
    p && p.limits.applies && !p.limits.dailyOk
      ? t("ot.form.overDay", {
          used: f.duration(p.limits.dayTotal),
          max: f.duration(OT_LIMITS.dailyMinutes),
        })
      : p && p.limits.applies && !p.limits.weeklyOk
        ? t("ot.form.overWeek", {
            used: f.duration(p.limits.weekTotal),
            max: f.duration(OT_LIMITS.weeklyMinutes),
          })
        : null;

  if (!canRequestOvertime(me.id))
    return (
      <Screen header={<Header title={t("screen.lembur.baru")} backTo="/app/lembur" />}>
        <ScreenBody>
          <EmptyState
            icon={TimerOff}
            tone="violet"
            title={t("ot.notEligibleTitle")}
            body={t("ot.notEligibleBody")}
          />
        </ScreenBody>
      </Screen>
    );

  const submit = async () => {
    const e: Record<string, string | null> = {
      date: date ? null : t("req.err.ot.date"),
      times: !p
        ? t("req.err.ot.times")
        : p.minutes < 30
          ? t("req.err.ot.min")
          : !p.limits.dailyOk
            ? t("req.err.ot.daily")
            : !p.limits.weeklyOk
              ? t("req.err.ot.weekly")
              : p.dayType !== "Workday" && p.minutes > 660
                ? t("req.err.ot.rest")
                : null,
      reason: reason.trim() ? null : t("req.err.reason"),
    };
    setErrors(e);
    const first = (["date", "times", "reason"] as const).find((k) => e[k]);
    if (first) {
      document
        .getElementById(`ot-${first}`)
        ?.scrollIntoView({ behavior: "smooth", block: "start" });
      return;
    }
    try {
      const r = await send.run({
        employeeId: me.id,
        date,
        startTime: start,
        endTime: end,
        breakMinutes: brk,
        reason,
        attachmentName: files[0]?.name ?? null,
      });
      setDone({ id: r.id });
    } catch (err) {
      appToast.error(requestError(err, t, lang));
    }
  };

  if (done)
    return (
      <SuccessScreen
        title={t("ot.successTitle")}
        message={t("ot.successBody", { name: approvers[0]?.fullName ?? "HR" })}
        primary={{
          label: t("common.done"),
          onClick: () => navigate({ to: "/app/lembur", replace: true }),
        }}
        secondary={{
          label: t("req.viewRequest"),
          onClick: () =>
            navigate({ to: "/app/lembur/$id", params: { id: done.id }, replace: true }),
        }}
      >
        {p && (
          <ReviewCard
            rows={[
              { label: t("ot.date"), value: f.weekdayDate(date) },
              { label: t("ot.time"), value: `${start}–${end}` },
              { label: t("ot.duration"), value: f.duration(p.minutes) },
            ]}
          />
        )}
      </SuccessScreen>
    );

  const dayLine = !shift
    ? null
    : workday
      ? t("ot.form.shiftLine", { time: `${shift.start}–${shift.end}` })
      : shift.kind === "holiday"
        ? t("ot.form.holidayLine")
        : t("ot.form.offLine");

  return (
    <Screen
      header={<Header title={t("screen.lembur.baru")} backTo="/app/lembur" />}
      footer={
        <PillButton block icon={Timer} loading={send.pending} onClick={submit}>
          {t("ot.request")}
        </PillButton>
      }
    >
      <ScreenBody className="gap-6">
        {/* 1. The day, with its shift as a quiet line under it */}
        <Section id="ot-date" label={t("ot.date")}>
          <DateField
            value={date}
            onChange={(d) => {
              setDate(d);
              setErrors({});
            }}
            min={addDaysYmd(today, -30)}
            max={addDaysYmd(today, OVERTIME_AHEAD_DAYS)}
            error={errors.date}
          />
          {dayLine && (
            <p className="px-1 text-app-footnote text-app-ink-2">
              {dayLine}
              {date > today ? ` · ${t("ot.form.aheadShort", { n: OVERTIME_AHEAD_DAYS })}` : ""}
            </p>
          )}
        </Section>

        {/* 2. The hours: when, from–to, break, and the result in one bar */}
        <Section
          id="ot-times"
          label={t("ot.form.timesLabel")}
          aside={
            p && p.minutes > 0 ? t("ot.form.total", { dur: f.duration(p.minutes) }) : undefined
          }
          error={errors.times}
        >
          {workday && (
            <ChoicePills
              value={when}
              onChange={setWhen}
              options={[
                { value: "after", label: t("ot.after") },
                { value: "before", label: t("ot.before") },
              ]}
            />
          )}
          <div className="grid grid-cols-[1fr_auto_1fr] items-end gap-2">
            <TimeField label={t("ot.start")} value={start} onChange={setStart} />
            <ArrowRight size={18} className="mb-[19px] text-app-ink-3" />
            <TimeField label={t("ot.end")} value={end} onChange={setEnd} />
          </div>
          <NumberStepper
            label={
              <>
                {t("ot.break")}{" "}
                <span className="font-medium text-app-ink-3">({t("common.optional")})</span>
              </>
            }
            value={brk}
            onChange={setBrk}
            min={0}
            max={120}
            step={15}
            unit={t("ot.minutes")}
          />
          {limitProblem && !errors.times && (
            <Note icon={AlertTriangle} tone="danger">
              {limitProblem}
            </Note>
          )}
        </Section>

        {/* 3. Reason */}
        <div id="ot-reason" className="scroll-mt-24">
          <TextAreaField
            label={t("req.reason")}
            placeholder={t("ot.reasonPh")}
            value={reason}
            onChange={(e) => {
              setReason(e.target.value);
              if (errors.reason) setErrors((x) => ({ ...x, reason: null }));
            }}
            error={errors.reason}
          />
        </div>

        {/* 4. Attachment */}
        <AttachField label={t("req.attachment")} optional value={files} onChange={setFiles} />

        {/* 5. What it would pay */}
        {p && p.minutes > 0 && (
          <Section label={t("req.summary")}>
            <PayEstimate total={p.calc.total} />
          </Section>
        )}
      </ScreenBody>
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
  /** A figure on the right of the label, e.g. the total hours. */
  aside?: string;
  error?: string | null;
  children: ReactNode;
}) {
  return (
    <section id={id} className="flex scroll-mt-24 flex-col gap-2.5">
      <div className="flex items-baseline justify-between gap-3 px-1">
        <p className="text-[15px] font-semibold text-app-ink">{label}</p>
        {aside && (
          <span className="rounded-full bg-app-magenta-tint px-2.5 py-0.5 text-[14px] font-bold text-app-magenta tabular-nums">
            {aside}
          </span>
        )}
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

/** The estimate on the plum card: one figure and one line on how it is paid. */
function PayEstimate({ total }: { total: number }) {
  const { t } = useT();
  const f = useFmt();
  return (
    <PlumCard>
      <div className="flex items-center gap-3.5 px-5 pt-5 pb-3">
        <IllustratedTile name="overtime" size={50} />
        <div className="min-w-0 flex-1">
          <p className="text-[14px] leading-[18px] font-semibold text-white/75">
            {t("ot.estTitle")}
          </p>
          <p className="truncate text-[28px] leading-8 font-[750] tracking-[-0.04em] tabular-nums">
            {f.money(total)}
          </p>
        </div>
      </div>
      <p className="px-5 pb-4 text-[13px] leading-[18px] text-white/65">{t("ot.form.estFoot")}</p>
    </PlumCard>
  );
}

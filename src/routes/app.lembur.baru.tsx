import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { ArrowRight, CalendarClock, Info, Timer, TimerOff } from "lucide-react";
import { cn } from "@/lib/app/cn";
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
import { ChoicePills, Meter, Note, ReviewCard } from "@/components/mobile/requests";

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
  // before-shift ends at the shift start (2 hours, the common case).
  useEffect(() => {
    if (!shift) return;
    if (shift.kind !== "work") {
      setStart("08:00");
      setEnd("12:00");
    } else if (when === "after") {
      setStart(shift.end);
      setEnd(fromMin((toMin(shift.end) + 120) % 1440));
    } else {
      setStart(fromMin((toMin(shift.start) - 120 + 1440) % 1440));
      setEnd(shift.start);
    }
  }, [shift, when]);

  const p = start && end ? previewOvertime(me.id, date, start, end, brk) : null;
  const approvers = myApprovers(me.id);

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
    if (Object.values(e).some(Boolean)) return;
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

  return (
    <Screen
      header={<Header title={t("screen.lembur.baru")} backTo="/app/lembur" />}
      footer={
        <PillButton block icon={Timer} loading={send.pending} onClick={submit}>
          {t("ot.request")}
        </PillButton>
      }
    >
      <ScreenBody>
        <div className="flex flex-col gap-3">
          <DateField
            label={t("ot.date")}
            value={date}
            onChange={(d) => {
              setDate(d);
              setErrors({});
            }}
            min={addDaysYmd(today, -30)}
            max={addDaysYmd(today, OVERTIME_AHEAD_DAYS)}
            error={errors.date}
            hint={date > today ? t("ot.aheadHint", { n: OVERTIME_AHEAD_DAYS }) : undefined}
          />
          {shift && (
            <div className="flex items-center gap-3 rounded-[20px] bg-app-surface px-4 py-3 shadow-app-card">
              <span
                className={cn(
                  "flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px]",
                  workday ? "bg-[#ece8fd] text-[#5a3ec2]" : "bg-app-amber-tint text-[#9a6200]",
                )}
              >
                <CalendarClock size={20} />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-[15px] font-semibold text-app-ink">
                  {workday
                    ? t("ot.shift", { time: `${shift.start}–${shift.end}` })
                    : shift.kind === "holiday"
                      ? t("ot.day.Public holiday")
                      : t("ot.dayOff")}
                </p>
                <p className="text-app-footnote text-app-ink-2">
                  {workday ? t("ot.shiftHint") : t("ot.restHint")}
                </p>
              </div>
            </div>
          )}
        </div>

        {workday && (
          <ChoicePills
            wrap
            value={when}
            onChange={setWhen}
            options={[
              { value: "after", label: t("ot.after") },
              { value: "before", label: t("ot.before") },
            ]}
          />
        )}

        <div className="flex flex-col gap-2">
          <div className="grid grid-cols-[1fr_auto_1fr] items-end gap-2">
            <TimeField label={t("ot.start")} value={start} onChange={setStart} />
            <ArrowRight size={18} className="mb-[19px] text-app-ink-3" />
            <TimeField label={t("ot.end")} value={end} onChange={setEnd} />
          </div>
          {errors.times && (
            <p role="alert" className="px-1 text-app-footnote font-medium text-app-danger">
              {errors.times}
            </p>
          )}
        </div>

        <NumberStepper
          label={t("ot.break")}
          value={brk}
          onChange={setBrk}
          min={0}
          max={120}
          step={15}
          unit={t("ot.minutes")}
        />

        {p && <LiveSummary p={p} />}

        <TextAreaField
          label={t("req.reason")}
          placeholder={t("ot.reasonPh")}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          error={errors.reason}
        />
        <AttachField label={t("req.attachment")} optional value={files} onChange={setFiles} />
        <Note icon={Info} tone="info">
          {t("ot.matchHint")}
        </Note>
      </ScreenBody>
    </Screen>
  );
}

function LiveSummary({ p }: { p: NonNullable<ReturnType<typeof previewOvertime>> }) {
  const { t } = useT();
  const f = useFmt();
  const day = p.limits.dayTotal;
  const week = p.limits.weekTotal;
  return (
    <section className="rounded-app-card bg-app-surface p-5 shadow-app-card">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-app-footnote font-semibold text-app-ink-2">{t("ot.duration")}</p>
          <p className="mt-0.5 text-[34px] leading-10 font-[750] tracking-[-0.04em] text-app-ink tabular-nums">
            {f.duration(p.minutes)}
          </p>
        </div>
        <span className="rounded-full bg-[#ece8fd] px-3 py-1.5 text-[13px] font-bold text-[#5a3ec2]">
          {t(`ot.day.${p.dayType}`)}
        </span>
      </div>
      <div className="mt-4 flex items-center justify-between rounded-[16px] bg-app-sunken px-4 py-3">
        <span className="text-app-subhead text-app-ink-2">{t("ot.estimatePay")}</span>
        <span className="text-[17px] font-bold text-app-ink tabular-nums">
          {f.money(p.calc.total)}
        </span>
      </div>
      {p.limits.applies && (
        <div className="mt-4 flex flex-col gap-3">
          <LimitRow
            label={t("ot.limitDay")}
            used={day}
            max={OT_LIMITS.dailyMinutes}
            ok={p.limits.dailyOk}
          />
          <LimitRow
            label={t("ot.limitWeek")}
            used={week}
            max={OT_LIMITS.weeklyMinutes}
            ok={p.limits.weeklyOk}
          />
        </div>
      )}
      <p className="mt-3 text-app-footnote text-app-ink-3">
        {p.dayType === "Workday" ? t("ot.ruleWorkday") : t("ot.ruleRest")}
      </p>
    </section>
  );
}

function LimitRow({
  label,
  used,
  max,
  ok,
}: {
  label: string;
  used: number;
  max: number;
  ok: boolean;
}) {
  const f = useFmt();
  return (
    <div>
      <div className="mb-1.5 flex justify-between text-app-footnote">
        <span className="text-app-ink-2">{label}</span>
        <span className={cn("font-semibold tabular-nums", ok ? "text-app-ink" : "text-app-danger")}>
          {f.duration(used)} / {f.duration(max)}
        </span>
      </div>
      <Meter used={Math.min(used, max)} total={max} tone={ok ? "violet" : "amber"} />
    </div>
  );
}

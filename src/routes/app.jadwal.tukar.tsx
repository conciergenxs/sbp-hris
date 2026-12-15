import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { ArrowRight, Check, Repeat2 } from "lucide-react";
import { cn } from "@/lib/app/cn";
import { useApi, useMutation } from "@/lib/use-api";
import { useT } from "@/lib/app/i18n";
import { useFmt } from "@/lib/app/format";
import { useMe } from "@/lib/app/session";
import { holidayName } from "@/lib/app/describe";
import { addDays, day, today, ymd } from "@/mocks/dates";
import { employeeById } from "@/mocks/data/employees";
import { shiftByCode } from "@/mocks/time/shifts";
import { approvalLine } from "@/mocks/time/util";
import {
  eligibleShifts,
  mySchedule,
  submitShiftChange,
  type ScheduleDay,
} from "@/lib/api/app-attendance";
import type { ShiftChangeRequest } from "@/lib/api/time";
import {
  DateField,
  Header,
  PillButton,
  Screen,
  ScreenBody,
  Skeleton,
  SuccessScreen,
  TextAreaField,
  appToast,
  haptic,
} from "@/components/mobile";
import { IllustratedTile } from "@/components/mobile/illustrated-icons";
import { PlumCard, ReviewCard } from "@/components/mobile/requests";
import { shiftName } from "@/components/mobile/attendance/status";

/**
 * S3 Tukar shift, a page laid out like Ajukan lembur: the date, the shift
 * that day has now, the shift wanted instead (Pagi, Siang or Malam), a
 * reason, and the change summed up on the plum card. Goes to the Inbox as a
 * change-shift request (direct manager first).
 */
export const Route = createFileRoute("/app/jadwal/tukar")({
  validateSearch: (s: Record<string, unknown>): { tanggal?: string } => ({
    tanggal:
      typeof s.tanggal === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s.tanggal)
        ? s.tanggal
        : undefined,
  }),
  component: ChangeShift,
});

type Key = "date" | "target" | "reason";

function ChangeShift() {
  const me = useMe();
  const { t } = useT();
  const f = useFmt();
  const navigate = useNavigate();
  const { tanggal } = Route.useSearch();
  const [date, setDate] = useState<string | null>(tanggal && tanggal >= day(0) ? tanggal : null);
  const [target, setTarget] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [errors, setErrors] = useState<Partial<Record<Key, string>>>({});
  const [sent, setSent] = useState<ShiftChangeRequest | null>(null);
  const send = useMutation(submitShiftChange);

  const cur = useApi(
    () => (date ? mySchedule(me.id, date, 1).then((d) => d[0]!) : Promise.resolve(null)),
    [me.id, date],
  );
  const current = cur.data && cur.data.date === date ? cur.data : null;
  const choices = useMemo(() => eligibleShifts(me).map((c) => shiftByCode(c)!), [me]);

  useEffect(() => {
    if (current && target === current.code) setTarget(null);
  }, [current, target]);

  const approver = employeeById(approvalLine(me.id)[0]);
  const to = target ? shiftByCode(target) : null;
  const clear = (k: Key) => errors[k] && setErrors((x) => ({ ...x, [k]: undefined }));

  const submit = async () => {
    const e: Partial<Record<Key, string>> = {};
    if (!date) e.date = t("swap.errDate");
    if (!target) e.target = t("swap.errTarget");
    if (!reason.trim()) e.reason = t("swap.errReason");
    setErrors(e);
    const first = (["date", "target", "reason"] as const).find((k) => e[k]);
    if (first) {
      document
        .getElementById(`swap-${first}`)
        ?.scrollIntoView({ behavior: "smooth", block: "start" });
      return;
    }
    try {
      const r = await send.run(
        { employeeId: me.id, date: date!, toShift: target!, reason, swapWithId: null },
        me.id,
      );
      setSent(r);
    } catch (err) {
      appToast.error(err instanceof Error ? err.message : t("err.generic.title"));
    }
  };

  if (sent)
    return (
      <SuccessScreen
        title={t("swap.sent")}
        message={approver ? t("swap.sentLine", { name: approver.fullName }) : undefined}
        primary={{
          label: t("common.done"),
          onClick: () => navigate({ to: "/app/jadwal/pengajuan", replace: true }),
        }}
        secondary={{
          label: t("swap.view"),
          onClick: () =>
            navigate({ to: "/app/jadwal/pengajuan/$id", params: { id: sent.id }, replace: true }),
        }}
      >
        <ReviewCard
          rows={[
            { label: t("swap.date"), value: f.weekdayDate(sent.date) },
            {
              label: t("swap.target"),
              value: t("swap.summary", {
                from: shiftName(t, sent.fromShift, shiftByCode(sent.fromShift)?.name),
                to: shiftName(t, sent.toShift, shiftByCode(sent.toShift)?.name),
              }),
            },
          ]}
        />
      </SuccessScreen>
    );

  return (
    <Screen
      header={<Header title={t("screen.jadwal.tukar")} backTo="/app/jadwal/pengajuan" />}
      footer={
        <PillButton block icon={Repeat2} loading={send.pending} onClick={submit}>
          {t("swap.submit")}
        </PillButton>
      }
    >
      <ScreenBody className="gap-6">
        {/* 1. The day */}
        <Section id="swap-date" label={t("swap.date")}>
          <DateField
            value={date}
            onChange={(v) => {
              setDate(v);
              clear("date");
            }}
            min={day(0)}
            max={ymd(addDays(today(), 60))}
            error={errors.date}
          />
          {!date && (
            <p className="px-1 text-app-footnote text-app-ink-2">{t("swap.pickDateFirst")}</p>
          )}
        </Section>

        {/* 2. The shift that day has now, so the choice below reads as a change */}
        {date && (
          <Section label={t("swap.current")}>
            {!current ? (
              <Skeleton className="h-[64px] rounded-app-field" />
            ) : (
              <div className="flex min-h-[64px] items-center gap-3.5 rounded-app-field bg-app-sunken px-4 py-3">
                <span
                  className="h-9 w-1.5 shrink-0 rounded-full"
                  style={{
                    background:
                      current.kind === "work"
                        ? (shiftByCode(current.code)?.color ?? "var(--color-app-line)")
                        : "var(--color-app-line)",
                  }}
                />
                <span className="min-w-0 flex-1">
                  <span className="block text-[16px] leading-[22px] font-semibold text-app-ink">
                    {current.kind === "holiday" && current.holiday
                      ? holidayName(current.holiday, t)
                      : shiftName(t, current.code, current.name)}
                  </span>
                  <span className="block text-app-subhead text-app-ink-2 tabular-nums">
                    {current.kind === "work"
                      ? `${current.start}–${current.end}`
                      : t("swap.offHint")}
                  </span>
                </span>
              </div>
            )}
            {current?.pending && (
              <p className="px-1 text-app-footnote font-semibold text-app-warning">
                {t("sch.pendingTo", {
                  code: shiftName(
                    t,
                    current.pending.toShift,
                    shiftByCode(current.pending.toShift)?.name,
                  ),
                })}
              </p>
            )}
          </Section>
        )}

        {/* 3. The shift wanted instead */}
        <Section id="swap-target" label={t("swap.target")} error={errors.target}>
          <div role="radiogroup" className="flex flex-col gap-2">
            {choices.map((s) => {
              const same = current?.code === s.code;
              const on = target === s.code;
              return (
                <button
                  key={s.code}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  disabled={same || !date}
                  onClick={() => {
                    haptic();
                    setTarget(s.code);
                    clear("target");
                  }}
                  className={cn(
                    "app-press flex min-h-[64px] items-center gap-3.5 rounded-app-field border bg-app-surface px-4 py-3 text-left outline-none disabled:opacity-45",
                    on
                      ? "border-app-magenta bg-app-magenta-tint ring-4 ring-app-magenta/10"
                      : "border-app-line",
                  )}
                >
                  <span
                    className="h-9 w-1.5 shrink-0 rounded-full"
                    style={{ background: s.kind === "work" ? s.color : "var(--color-app-line)" }}
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block text-[16px] leading-[22px] font-semibold text-app-ink">
                      {shiftName(t, s.code, s.name)}
                    </span>
                    <span className="block text-app-subhead text-app-ink-2 tabular-nums">
                      {same
                        ? t("swap.sameShift")
                        : s.kind === "work"
                          ? `${s.start}–${s.end}`
                          : t("swap.offHint")}
                    </span>
                  </span>
                  <span
                    className={cn(
                      "flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2",
                      on ? "border-app-magenta bg-app-magenta text-white" : "border-app-line",
                    )}
                  >
                    {on && <Check size={14} strokeWidth={3} />}
                  </span>
                </button>
              );
            })}
          </div>
        </Section>

        {/* 4. Reason */}
        <div id="swap-reason" className="scroll-mt-24">
          <TextAreaField
            label={t("swap.reason")}
            value={reason}
            onChange={(e) => {
              setReason(e.target.value);
              clear("reason");
            }}
            placeholder={t("swap.reasonPlaceholder")}
            maxLength={200}
            error={errors.reason}
          />
        </div>

        {/* 5. The change, summed up */}
        {date && current && to && (
          <Section label={t("req.summary")}>
            <PlumCard>
              <div className="flex items-center gap-3.5 px-5 pt-5 pb-3">
                <IllustratedTile name="shift" size={44} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[17px] leading-[22px] font-bold text-white">
                    {f.weekdayDate(date)}
                  </p>
                  {approver && (
                    <p className="truncate text-[13.5px] leading-[18px] text-white/70">
                      {t("swap.approver", { name: approver.fullName })}
                    </p>
                  )}
                </div>
              </div>
              <div className="mx-3 mb-3 flex items-center rounded-[18px] bg-white/12">
                <ShiftCell label={t("swap.from")} d={current} />
                <ArrowRight size={18} className="shrink-0 text-white/60" />
                <ShiftCell label={t("swap.to")} code={to.code} strong />
              </div>
            </PlumCard>
          </Section>
        )}
      </ScreenBody>
    </Screen>
  );
}

function ShiftCell({
  label,
  d,
  code,
  strong,
}: {
  label: string;
  d?: ScheduleDay;
  code?: string;
  strong?: boolean;
}) {
  const { t } = useT();
  const s = code ? shiftByCode(code) : undefined;
  const name = d
    ? d.kind === "holiday" && d.holiday
      ? holidayName(d.holiday, t)
      : shiftName(t, d.code, d.name)
    : shiftName(t, code ?? "", s?.name);
  const work = d ? d.kind === "work" : s?.kind === "work";
  const hours = d ? `${d.start}–${d.end}` : s ? `${s.start}–${s.end}` : "";
  return (
    <div className="min-w-0 flex-1 px-4 py-3">
      <p className="truncate text-[12.5px] font-semibold text-white/65">{label}</p>
      <p
        className={cn(
          "mt-0.5 truncate text-[17px] leading-6",
          strong ? "font-[750] text-white" : "font-semibold text-white/75",
        )}
      >
        {name}
      </p>
      <p className="truncate text-[13px] leading-[18px] text-white/60 tabular-nums">
        {work ? hours : t("swap.offHint")}
      </p>
    </div>
  );
}

/** A labelled block of the form; the id is where a failed submit scrolls to. */
function Section({
  id,
  label,
  optional,
  error,
  children,
}: {
  id?: string;
  label: string;
  optional?: boolean;
  error?: string | null;
  children: ReactNode;
}) {
  const { t } = useT();
  return (
    <section id={id} className="flex scroll-mt-24 flex-col gap-2.5">
      <p className="px-1 text-[15px] font-semibold text-app-ink">
        {label}
        {optional && <span className="font-medium text-app-ink-3"> ({t("common.optional")})</span>}
      </p>
      {children}
      {error && (
        <p role="alert" className="px-1 text-app-footnote font-medium text-app-danger">
          {error}
        </p>
      )}
    </section>
  );
}

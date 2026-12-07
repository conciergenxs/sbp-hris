import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { Check, Repeat2 } from "lucide-react";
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
  swapCandidates,
} from "@/lib/api/app-attendance";
import type { ShiftChangeRequest } from "@/lib/api/time";
import {
  Avatar,
  BottomSheet,
  DateField,
  Field,
  Header,
  IconTile,
  PillButton,
  Screen,
  ScreenBody,
  SheetOption,
  Skeleton,
  SuccessScreen,
  TextAreaField,
  appToast,
  haptic,
} from "@/components/mobile";
import { shiftName } from "@/components/mobile/attendance/status";

/**
 * S3 Tukar shift: pick a date, the shift you want instead, optionally a
 * colleague to swap with, and a reason. Goes to the Inbox as a change-shift
 * request (direct manager first).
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

function ChangeShift() {
  const me = useMe();
  const { t } = useT();
  const f = useFmt();
  const navigate = useNavigate();
  const { tanggal } = Route.useSearch();
  const [date, setDate] = useState<string | null>(tanggal && tanggal >= day(0) ? tanggal : null);
  const [target, setTarget] = useState<string | null>(null);
  const [swapWith, setSwapWith] = useState<string | null>(null);
  const [swapOpen, setSwapOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [sent, setSent] = useState<ShiftChangeRequest | null>(null);
  const send = useMutation(submitShiftChange);

  const cur = useApi(
    () => (date ? mySchedule(me.id, date, 1).then((d) => d[0]!) : Promise.resolve(null)),
    [me.id, date],
  );
  const current = cur.data && cur.data.date === date ? cur.data : null;
  const mates = useApi(() => swapCandidates(me.id), [me.id]);
  const choices = useMemo(() => eligibleShifts(me).map((c) => shiftByCode(c)!), [me]);

  useEffect(() => {
    if (current && target === current.code) setTarget(null);
  }, [current, target]);

  const approver = employeeById(approvalLine(me.id)[0]);
  const partner = swapWith ? employeeById(swapWith) : null;
  const to = target ? shiftByCode(target) : null;

  const submit = async () => {
    const e: Record<string, string> = {};
    if (!date) e.date = t("swap.errDate");
    if (!target) e.target = t("swap.errTarget");
    if (!reason.trim()) e.reason = t("swap.errReason");
    setErrors(e);
    if (Object.keys(e).length) return;
    try {
      const r = await send.run(
        { employeeId: me.id, date: date!, toShift: target!, reason, swapWithId: swapWith },
        me.id,
      );
      setSent(r);
    } catch (err) {
      appToast.error(err instanceof Error ? err.message : t("err.generic.title"));
    }
  };

  return (
    <Screen
      header={<Header title={t("screen.jadwal.tukar")} backTo="/app/jadwal" />}
      footer={
        <PillButton block loading={send.pending} onClick={submit}>
          {t("swap.submit")}
        </PillButton>
      }
    >
      <ScreenBody className="gap-6">
        <DateField
          label={t("swap.date")}
          value={date}
          onChange={(v) => {
            setDate(v);
            setErrors((x) => ({ ...x, date: "" }));
          }}
          min={day(0)}
          max={ymd(addDays(today(), 60))}
          error={errors.date || null}
        />

        <Field label={t("swap.current")}>
          {!date ? (
            <p className="rounded-app-field bg-app-sunken px-4 py-4 text-app-callout text-app-ink-2">
              {t("swap.pickDateFirst")}
            </p>
          ) : !current ? (
            <Skeleton className="h-14 rounded-app-field" />
          ) : (
            <div className="flex min-h-14 items-center gap-3 rounded-app-field bg-app-sunken px-4">
              <span
                className="h-2.5 w-2.5 shrink-0 rounded-full"
                style={{
                  background: current.kind === "work" ? current.color : "var(--color-app-ink-3)",
                }}
              />
              <span className="min-w-0 flex-1 truncate text-[16px] font-semibold text-app-ink">
                {current.kind === "holiday" && current.holiday
                  ? holidayName(current.holiday, t)
                  : shiftName(t, current.code, current.name)}
              </span>
              {current.kind === "work" && (
                <span className="text-[15px] font-medium text-app-ink-2 tabular-nums">
                  {current.start}–{current.end}
                </span>
              )}
            </div>
          )}
        </Field>

        <Field label={t("swap.target")} error={errors.target || null}>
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
                    setErrors((x) => ({ ...x, target: "" }));
                  }}
                  className={cn(
                    "app-press flex min-h-[64px] items-center gap-3.5 rounded-app-field border bg-app-surface px-4 py-3 text-left outline-none disabled:opacity-45",
                    on
                      ? "border-app-plum bg-app-plum-tint ring-4 ring-app-plum/10"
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
                    <span className="block text-app-subhead text-app-ink-2">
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
                      on ? "border-app-plum bg-app-plum text-white" : "border-app-line",
                    )}
                  >
                    {on && <Check size={14} strokeWidth={3} />}
                  </span>
                </button>
              );
            })}
          </div>
        </Field>

        <Field label={t("swap.with")} optional hint={partner ? t("swap.withHint") : undefined}>
          <button
            type="button"
            onClick={() => setSwapOpen(true)}
            className="app-press flex min-h-14 w-full items-center gap-3 rounded-app-field border border-app-line bg-app-surface px-4 text-left outline-none"
          >
            {partner ? (
              <>
                <Avatar employee={partner} size={32} />
                <span className="min-w-0 flex-1 truncate text-[16px] font-medium text-app-ink">
                  {partner.fullName}
                </span>
              </>
            ) : (
              <span className="flex-1 text-[16px] text-app-ink-3">{t("swap.withPlaceholder")}</span>
            )}
          </button>
        </Field>

        <TextAreaField
          label={t("swap.reason")}
          value={reason}
          onChange={(e) => {
            setReason(e.target.value);
            setErrors((x) => ({ ...x, reason: "" }));
          }}
          placeholder={t("swap.reasonPlaceholder")}
          maxLength={200}
          error={errors.reason || null}
        />

        {/* Live summary */}
        {date && current && to && (
          <div className="flex items-center gap-3.5 rounded-app-card bg-app-surface p-4 shadow-app-card">
            <IconTile icon={Repeat2} tone="teal" size="md" />
            <div className="min-w-0 flex-1">
              <p className="text-app-headline text-app-ink">
                {f.weekday(date)}, {f.dayMonth(date)}
              </p>
              <p className="text-app-subhead text-app-ink-2">
                {t("swap.summary", {
                  from: shiftName(t, current.code, current.name),
                  to: shiftName(t, to.code, to.name),
                })}
              </p>
              {approver && (
                <p className="mt-0.5 text-app-footnote text-app-ink-3">
                  {t("swap.approver", { name: approver.fullName })}
                </p>
              )}
            </div>
          </div>
        )}
      </ScreenBody>

      <BottomSheet open={swapOpen} onOpenChange={setSwapOpen} title={t("swap.with")}>
        <div className="-mx-2 flex flex-col gap-0.5">
          <SheetOption
            title={t("swap.withNone")}
            selected={!swapWith}
            onClick={() => {
              setSwapWith(null);
              setSwapOpen(false);
            }}
            leading={
              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-app-sunken text-app-ink-3">
                –
              </span>
            }
          />
          {(mates.data ?? []).slice(0, 40).map((e) => (
            <SheetOption
              key={e.id}
              title={e.fullName}
              selected={swapWith === e.id}
              leading={<Avatar employee={e} size={40} />}
              onClick={() => {
                haptic();
                setSwapWith(e.id);
                setSwapOpen(false);
              }}
              trailing={
                swapWith === e.id ? (
                  <Check size={22} strokeWidth={2.6} className="shrink-0 text-app-plum" />
                ) : null
              }
            />
          ))}
        </div>
      </BottomSheet>

      {sent && (
        <SuccessScreen
          title={t("swap.sent")}
          message={approver ? t("swap.sentLine", { name: approver.fullName }) : undefined}
          primary={{
            label: t("common.done"),
            onClick: () => navigate({ to: "/app/jadwal", replace: true }),
          }}
          secondary={{
            label: t("swap.view"),
            onClick: () =>
              navigate({
                to: "/app/jadwal/pengajuan/$id",
                params: { id: sent.id },
                replace: true,
              }),
          }}
        />
      )}
    </Screen>
  );
}

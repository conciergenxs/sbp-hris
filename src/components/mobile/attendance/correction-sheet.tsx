/**
 * T9 Koreksi absen, as a tall bottom sheet: date, what was recorded, the
 * category, the right times, a reason and attachments. Sends through the
 * Time module's `createCorrection`, so it lands in the dashboard Inbox with
 * the normal chain (manager, then site HR). Ends in the success screen.
 */
import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { CalendarClock, CalendarX2 } from "lucide-react";
import { useT } from "@/lib/app/i18n";
import { useFmt } from "@/lib/app/format";
import { useMe } from "@/lib/app/session";
import { useApi, useMutation } from "@/lib/use-api";
import { day, monthKey } from "@/mocks/dates";
import { employeeById } from "@/mocks/data/employees";
import { shiftFor } from "@/mocks/time/shifts";
import { approvalLine } from "@/mocks/time/util";
import { getAttendance, type CorrectionRequest } from "@/lib/api/time";
import {
  CORRECTION_CATEGORIES,
  submitCorrection,
  type CorrectionCategory,
} from "@/lib/api/app-attendance";
import {
  AttachField,
  BottomSheet,
  DateField,
  IconTile,
  PillButton,
  SelectField,
  Skeleton,
  SuccessScreen,
  TextAreaField,
  TimeField,
  appToast,
  type Attachment,
} from "@/components/mobile";
import {
  guessCorrection,
  hhmm,
  shiftName,
  statusLabel,
} from "@/components/mobile/attendance/status";

export function CorrectionSheet({
  open,
  onOpenChange,
  initialDate,
  initialCategory,
  onFinished,
}: {
  open: boolean;
  /** `sent` is true when the sheet closes because the correction went out. */
  onOpenChange: (o: boolean, sent?: boolean) => void;
  initialDate?: string;
  initialCategory?: CorrectionCategory;
  /** After the success screen: back to where the sheet was opened. */
  onFinished?: () => void;
}) {
  const me = useMe();
  const { t } = useT();
  const f = useFmt();
  const navigate = useNavigate();
  const [date, setDate] = useState<string | null>(initialDate ?? null);
  const [category, setCategory] = useState<CorrectionCategory | null>(initialCategory ?? null);
  const [clockIn, setClockIn] = useState("");
  const [clockOut, setClockOut] = useState("");
  const [reason, setReason] = useState("");
  const [files, setFiles] = useState<Attachment[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [sent, setSent] = useState<CorrectionRequest | null>(null);
  const send = useMutation(submitCorrection);

  // Fresh form each time the sheet opens.
  useEffect(() => {
    if (!open) return;
    setDate(initialDate ?? null);
    setCategory(initialCategory ?? null);
    setReason("");
    setFiles([]);
    setErrors({});
  }, [open, initialDate, initialCategory]);

  const rec = useApi(
    () => (date ? getAttendance(me.id, date) : Promise.resolve(null)),
    [me.id, date],
  );
  const record = rec.data && rec.data.date === date ? rec.data : null;
  const noShift = !!record && !record.scheduleIn;

  // Prefill from what was recorded on that day.
  useEffect(() => {
    if (!record) return;
    const g = guessCorrection(record);
    setCategory((c) =>
      initialCategory && record.date === initialDate ? initialCategory : (g.category ?? c),
    );
    setClockIn(g.clockIn);
    setClockOut(g.clockOut);
  }, [record, initialCategory, initialDate]);

  const firstOfMonth = `${monthKey(0)}-01`;
  const disabled = useMemo(() => (d: string) => shiftFor(me, d).kind !== "work", [me]);

  const approver = employeeById(approvalLine(me.id)[0]);
  const hasManager = approvalLine(me.id).length > 1;

  const submit = async () => {
    const e: Record<string, string> = {};
    if (!date) e.date = t("cor.errDate");
    else if (noShift) e.date = t("cor.noShift");
    if (!category) e.category = t("cor.errCategory");
    if (!clockIn && !clockOut) e.times = t("cor.errTimes");
    if (!reason.trim()) e.reason = t("cor.errReason");
    setErrors(e);
    if (Object.keys(e).length) return;
    try {
      const req = await send.run(
        {
          employeeId: me.id,
          date: date!,
          clockIn: clockIn || null,
          clockOut: clockOut || null,
          reason,
          category: category!,
          attachments: files.map((x) => x.name),
        },
        me.id,
      );
      setSent(req);
      onOpenChange(false, true);
    } catch (err) {
      appToast.error(err instanceof Error ? err.message : t("err.generic.title"));
    }
  };

  return (
    <>
      <BottomSheet
        open={open}
        onOpenChange={onOpenChange}
        title={t("cor.formTitle")}
        description={t("cor.formLine")}
        footer={
          <PillButton block loading={send.pending} onClick={submit}>
            {t("cor.submit")}
          </PillButton>
        }
      >
        <div className="flex flex-col gap-5 pt-1 pb-2">
          <DateField
            label={t("cor.date")}
            value={date}
            onChange={(v) => {
              setDate(v);
              setErrors((x) => ({ ...x, date: "" }));
            }}
            min={firstOfMonth}
            max={day(0)}
            disabled={disabled}
            error={errors.date || null}
          />

          {date &&
            (!record ? (
              <Skeleton className="h-[76px] rounded-[18px]" />
            ) : noShift ? (
              <div className="flex items-center gap-3 rounded-[18px] bg-app-sunken px-4 py-3.5">
                <CalendarX2 size={20} className="shrink-0 text-app-ink-2" />
                <p className="text-app-callout text-app-ink-2">{t("cor.noShift")}</p>
              </div>
            ) : (
              <div className="rounded-[18px] bg-app-sunken px-4 py-3.5">
                <div className="flex items-baseline justify-between gap-3">
                  <p className="text-[14px] font-semibold text-app-ink-2">{t("cor.recorded")}</p>
                  <p className="truncate text-[14px] font-semibold text-app-ink-2">
                    {statusLabel(t, record.status)}
                  </p>
                </div>
                <p className="mt-1 text-[20px] leading-7 font-[750] tracking-[-0.02em] text-app-ink tabular-nums">
                  {hhmm(record.clockIn?.at ?? record.rejectedIn?.at) || "--:--"}
                  <span className="px-2 text-app-ink-3">–</span>
                  {hhmm(record.clockOut?.at) || "--:--"}
                </p>
                <p className="mt-0.5 text-app-subhead text-app-ink-2">
                  {shiftName(t, record.shiftCode, record.shiftName)}, {record.scheduleIn}–
                  {record.scheduleOut}
                </p>
              </div>
            ))}

          <SelectField
            label={t("cor.category")}
            value={category}
            onChange={(v) => {
              setCategory(v);
              setErrors((x) => ({ ...x, category: "" }));
            }}
            options={CORRECTION_CATEGORIES.map((c) => ({
              value: c,
              label: t(`cor.cat.${c}`),
            }))}
            error={errors.category || null}
          />

          <div>
            <div className="grid grid-cols-2 gap-3">
              <TimeField label={t("cor.in")} value={clockIn} onChange={setClockIn} />
              <TimeField label={t("cor.out")} value={clockOut} onChange={setClockOut} />
            </div>
            {errors.times && (
              <p role="alert" className="mt-2 px-1 text-app-footnote font-medium text-app-danger">
                {errors.times}
              </p>
            )}
          </div>

          <TextAreaField
            label={t("cor.reason")}
            value={reason}
            onChange={(e) => {
              setReason(e.target.value);
              setErrors((x) => ({ ...x, reason: "" }));
            }}
            placeholder={t("cor.reasonPlaceholder")}
            maxLength={200}
            error={errors.reason || null}
          />

          <AttachField
            label={t("cor.attach")}
            hint={t("cor.attachHint")}
            optional
            value={files}
            onChange={setFiles}
            max={5}
            maxSizeMb={5}
          />
        </div>
      </BottomSheet>

      {sent && (
        <SuccessScreen
          title={t("cor.sent")}
          message={
            hasManager && approver
              ? t("cor.sentLine", { name: approver.fullName })
              : t("cor.sentLineHr")
          }
          primary={{
            label: t("common.done"),
            onClick: () => {
              setSent(null);
              if (onFinished) onFinished();
              else navigate({ to: "/app/kehadiran/koreksi", replace: true });
            },
          }}
          secondary={{
            label: t("cor.view"),
            onClick: () => {
              const id = sent.id;
              setSent(null);
              navigate({
                to: "/app/kehadiran/koreksi/$id",
                params: { id },
                replace: true,
              });
            },
          }}
        >
          <div className="mx-auto flex max-w-[320px] items-center gap-3.5 rounded-app-card bg-app-canvas p-4">
            <IconTile icon={CalendarClock} tone="orange" size="md" />
            <div className="min-w-0">
              <p className="truncate text-app-headline text-app-ink">
                {t(`cor.cat.${sent.category}`)}
              </p>
              <p className="truncate text-app-subhead text-app-ink-2">
                {f.weekdayDate(sent.date)}, {sent.clockIn ?? "--:--"} – {sent.clockOut ?? "--:--"}
              </p>
            </div>
          </div>
        </SuccessScreen>
      )}
    </>
  );
}

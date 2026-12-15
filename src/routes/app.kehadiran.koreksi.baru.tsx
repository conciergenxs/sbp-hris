import { createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { CalendarDays, Clock3, PenLine } from "lucide-react";
import { useApi, useMutation } from "@/lib/use-api";
import { useT } from "@/lib/app/i18n";
import { useFmt } from "@/lib/app/format";
import { useMe } from "@/lib/app/session";
import { day, monthKey } from "@/mocks/dates";
import { employeeById } from "@/mocks/data/employees";
import { shiftFor } from "@/mocks/time/shifts";
import { approvalLine } from "@/mocks/time/util";
import { getAttendance, type CorrectionRequest } from "@/lib/api/time";
import { submitCorrection, type CorrectionCategory } from "@/lib/api/app-attendance";
import {
  AttachField,
  Field,
  Header,
  PillButton,
  Screen,
  ScreenBody,
  Skeleton,
  SuccessScreen,
  TextAreaField,
  TimeField,
  appToast,
  type Attachment,
} from "@/components/mobile";
import { ReviewCard } from "@/components/mobile/requests";
import { guessCorrection, shiftName } from "@/components/mobile/attendance/status";

/**
 * T9 Koreksi absen, as plain as Talenta's attendance request. It has no menu
 * of its own: it opens from one day of the attendance log (Riwayat absensi),
 * so the day is fixed and the shift and recorded times come from that day.
 * HR's category is worked out from what was recorded. `?kategori=` can say it
 * outright (a rejected clock-in). Without `?tanggal=` it goes to the log.
 */
const KINDS: Record<string, CorrectionCategory> = {
  rejected: "Attendance rejected",
  in: "Forgot to clock in",
  out: "Forgot to clock out",
  station: "Machine offline",
  time: "Wrong time recorded",
};

export const Route = createFileRoute("/app/kehadiran/koreksi/baru")({
  validateSearch: (s: Record<string, unknown>): { tanggal?: string; kategori?: string } => ({
    tanggal:
      typeof s.tanggal === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s.tanggal)
        ? s.tanggal
        : undefined,
    kategori: typeof s.kategori === "string" && s.kategori in KINDS ? s.kategori : undefined,
  }),
  beforeLoad: ({ search }) => {
    if (!search.tanggal) throw redirect({ to: "/app/kehadiran/riwayat" });
  },
  component: CorrectionForm,
});

type Key = "date" | "times" | "reason";

function CorrectionForm() {
  const me = useMe();
  const { t } = useT();
  const f = useFmt();
  const navigate = useNavigate();
  const search = Route.useSearch();
  const initialCategory = search.kategori ? KINDS[search.kategori] : undefined;
  const firstOfMonth = `${monthKey(0)}-01`;
  const disabled = useMemo(() => (d: string) => shiftFor(me, d).kind !== "work", [me]);
  // The day from the link, else today when it is a working day.
  const initialDate =
    search.tanggal && search.tanggal >= firstOfMonth && search.tanggal <= day(0)
      ? search.tanggal
      : !disabled(day(0))
        ? day(0)
        : null;

  const [date] = useState<string | null>(initialDate);
  const [clockIn, setClockIn] = useState("");
  const [clockOut, setClockOut] = useState("");
  const [reason, setReason] = useState("");
  const [files, setFiles] = useState<Attachment[]>([]);
  const [errors, setErrors] = useState<Partial<Record<Key, string>>>({});
  const [sent, setSent] = useState<CorrectionRequest | null>(null);
  const send = useMutation(submitCorrection);

  const rec = useApi(
    () => (date ? getAttendance(me.id, date) : Promise.resolve(null)),
    [me.id, date],
  );
  const record = rec.data && rec.data.date === date ? rec.data : null;
  const noShift = !!record && !record.scheduleIn;

  // Prefill the times from what was recorded on that day.
  useEffect(() => {
    if (!record) return;
    const g = guessCorrection(record);
    setClockIn(g.clockIn);
    setClockOut(g.clockOut);
  }, [record]);

  const line = approvalLine(me.id);
  const manager = line.length > 1 ? employeeById(line[0]) : undefined;
  const clear = (k: Key) => errors[k] && setErrors((x) => ({ ...x, [k]: undefined }));

  const submit = async () => {
    const e: Partial<Record<Key, string>> = {};
    if (!date) e.date = t("cor.errDate");
    else if (noShift) e.date = t("cor.noShift");
    if (!clockIn && !clockOut) e.times = t("cor.errTimes");
    if (!reason.trim()) e.reason = t("cor.errReason");
    setErrors(e);
    const first = (["date", "times", "reason"] as const).find((k) => e[k]);
    if (first) {
      document
        .getElementById(`cor-${first}`)
        ?.scrollIntoView({ behavior: "smooth", block: "start" });
      return;
    }
    // What went wrong follows from the day's record; the link may say it outright.
    const category: CorrectionCategory =
      (initialCategory && date === initialDate ? initialCategory : null) ??
      (record ? guessCorrection(record).category : null) ??
      "Wrong time recorded";
    try {
      const req = await send.run(
        {
          employeeId: me.id,
          date: date!,
          clockIn: clockIn || null,
          clockOut: clockOut || null,
          reason,
          category,
          attachments: files.map((x) => x.name),
        },
        me.id,
      );
      setSent(req);
    } catch (err) {
      appToast.error(err instanceof Error ? err.message : t("err.generic.title"));
    }
  };

  if (sent)
    return (
      <SuccessScreen
        title={t("cor.sent")}
        message={manager ? t("cor.sentLine", { name: manager.fullName }) : t("cor.sentLineHr")}
        primary={{
          label: t("common.done"),
          onClick: () =>
            navigate({
              to: "/app/kehadiran/riwayat/$tanggal",
              params: { tanggal: sent.date },
              replace: true,
            }),
        }}
        secondary={{
          label: t("cor.view"),
          onClick: () =>
            navigate({ to: "/app/kehadiran/koreksi/$id", params: { id: sent.id }, replace: true }),
        }}
      >
        <ReviewCard
          rows={[
            { label: t("cor.date"), value: f.weekdayDate(sent.date) },
            {
              label: t("cor.form.times"),
              value: `${sent.clockIn ?? "--:--"}–${sent.clockOut ?? "--:--"}`,
            },
          ]}
        />
      </SuccessScreen>
    );

  return (
    <Screen
      header={
        <Header
          title={t("screen.kehadiran.koreksi.baru")}
          backTo={date ? `/app/kehadiran/riwayat/${date}` : "/app/kehadiran/riwayat"}
        />
      }
      footer={
        <PillButton block icon={PenLine} loading={send.pending} onClick={submit}>
          {t("cor.submit")}
        </PillButton>
      }
    >
      <ScreenBody className="gap-5">
        {/* The day comes from the attendance log, so it isn't picked here. */}
        <div id="cor-date" className="scroll-mt-24">
          <Field label={t("cor.form.date")} error={errors.date}>
            <div className="flex min-h-14 items-center gap-3 rounded-app-field bg-app-sunken px-4">
              <CalendarDays size={19} className="shrink-0 text-app-ink-3" />
              <span className="text-[16px] font-semibold text-app-ink">
                {date ? f.weekdayDate(date) : "-"}
              </span>
            </div>
          </Field>
        </div>

        {/* The day's shift, filled in for you. */}
        <Field label={t("cor.form.shift")}>
          <div className="flex min-h-14 items-center gap-3 rounded-app-field bg-app-sunken px-4">
            <Clock3 size={19} className="shrink-0 text-app-ink-3" />
            {!date ? (
              <span className="text-[16px] text-app-ink-3">{t("cor.form.shiftAuto")}</span>
            ) : !record ? (
              <Skeleton className="h-5 w-40 rounded-full" />
            ) : noShift ? (
              <span className="text-[16px] text-app-ink-2">{t("cor.noShift")}</span>
            ) : (
              <span className="min-w-0 truncate text-[16px] text-app-ink">
                <span className="font-semibold">
                  {shiftName(t, record.shiftCode, record.shiftName)}
                </span>
                <span className="text-app-ink-2 tabular-nums">
                  {" "}
                  · {record.scheduleIn}–{record.scheduleOut}
                </span>
              </span>
            )}
          </div>
        </Field>

        <div id="cor-times" className="grid scroll-mt-24 grid-cols-2 gap-3">
          <TimeField
            label={t("cor.in")}
            value={clockIn}
            onChange={(v) => {
              setClockIn(v);
              clear("times");
            }}
            error={errors.times}
          />
          <TimeField
            label={t("cor.out")}
            value={clockOut}
            onChange={(v) => {
              setClockOut(v);
              clear("times");
            }}
          />
        </div>

        <div id="cor-reason" className="scroll-mt-24">
          <TextAreaField
            label={t("cor.reason")}
            value={reason}
            onChange={(e) => {
              setReason(e.target.value);
              clear("reason");
            }}
            placeholder={t("cor.reasonPlaceholder")}
            maxLength={200}
            error={errors.reason}
          />
        </div>

        <AttachField
          label={t("cor.attach")}
          hint={t("cor.attachHint")}
          optional
          value={files}
          onChange={setFiles}
          max={5}
          maxSizeMb={5}
        />
      </ScreenBody>
    </Screen>
  );
}

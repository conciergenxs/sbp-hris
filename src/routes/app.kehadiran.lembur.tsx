import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Camera, LogOut, ShieldCheck, Sparkles } from "lucide-react";
import { useT } from "@/lib/app/i18n";
import { useFmt } from "@/lib/app/format";
import { useAppNow } from "@/lib/app/clock";
import { useMe } from "@/lib/app/session";
import { useApi } from "@/lib/use-api";
import { getTodayCard } from "@/lib/api/app";
import { previewOvertime } from "@/lib/api/app-requests";
import {
  AttachField,
  Header,
  PillButton,
  Screen,
  ScreenBody,
  SkeletonList,
  TextAreaField,
  type Attachment,
} from "@/components/mobile";
import { Note, ReviewCard } from "@/components/mobile/requests";
import { ClockErrorSheet } from "@/components/mobile/attendance/error-sheet";
import { getFlow, updateFlow } from "@/components/mobile/attendance/flow";
import { usePunchSubmit } from "@/components/mobile/attendance/submit";

/**
 * Clock out with overtime: what the system already knows (the day, the
 * shift, the clock-in, the overtime from the shift end to now and what it
 * would pay) is filled in; the employee adds the reason and, if they like,
 * an attachment. Sending clocks out and files the overtime in one go.
 */
export const Route = createFileRoute("/app/kehadiran/lembur")({
  validateSearch: (s: Record<string, unknown>): { next?: "selfie" } =>
    s.next === "selfie" ? { next: "selfie" } : {},
  component: ClockOutOvertime,
});

function ClockOutOvertime() {
  const { t } = useT();
  const f = useFmt();
  const me = useMe();
  const now = useAppNow();
  const navigate = useNavigate();
  const { next } = Route.useSearch();
  const [flow] = useState(getFlow);
  const card = useApi(() => getTodayCard(me.id), [me.id]);
  const submit = usePunchSubmit();
  const [reason, setReason] = useState("");
  const [files, setFiles] = useState<Attachment[]>([]);
  const [error, setError] = useState<string | null>(null);

  // Opened without the location step: start from there.
  useEffect(() => {
    if (!flow || flow.kind !== "out") navigate({ to: "/app/kehadiran/lokasi", replace: true });
  }, [flow, navigate]);

  const c = card.data;
  const from = c?.shift.end ?? "";
  const to = f.time(now);
  const p = c ? previewOvertime(me.id, c.date, from, to, 0) : null;

  const send = () => {
    if (!flow) return;
    if (!reason.trim()) {
      setError(t("req.err.reason"));
      return;
    }
    updateFlow({
      overtime: { reason: reason.trim(), attachmentName: files[0]?.name ?? null },
      // Outside the area a note is required: the overtime reason says why.
      note: flow.note.trim() || flow.location.inside ? flow.note : reason.trim(),
    });
    if (next === "selfie") navigate({ to: "/app/kehadiran/selfie", replace: true });
    else void submit.send();
  };

  return (
    <Screen
      header={<Header title={t("clockOt.formTitle")} backTo="/app/kehadiran/lokasi" />}
      footer={
        <PillButton
          block
          icon={next === "selfie" ? Camera : LogOut}
          loading={submit.sending}
          disabled={!c}
          onClick={send}
        >
          {next === "selfie" ? t("loc.next") : t("clockOt.submit")}
        </PillButton>
      }
    >
      <ScreenBody className="gap-6">
        <section>
          <p className="mb-2 flex items-center gap-1.5 px-1 text-[13.5px] font-medium text-app-ink-2">
            <Sparkles size={15} strokeWidth={2.2} className="text-app-magenta" />
            {t("clockOt.auto")}
          </p>
          {!c ? (
            <SkeletonList rows={4} />
          ) : (
            <ReviewCard
              rows={[
                { label: t("clockOt.r.date"), value: f.weekdayDate(c.date) },
                { label: t("clockOt.r.shift"), value: `${c.shift.start} – ${c.shift.end}` },
                {
                  label: t("clockOt.r.in"),
                  value: c.clockIn ? f.time(c.clockIn.at) : "-",
                },
                {
                  label: t("clockOt.time"),
                  value: (
                    <span className="tabular-nums">
                      {from} – {to}
                      <span className="ml-1.5 font-medium text-app-ink-2">
                        ({f.duration(p?.minutes ?? 0)})
                      </span>
                    </span>
                  ),
                },
                {
                  label: t("clockOt.pay"),
                  value: (
                    <span className="text-[17px] font-bold text-app-magenta tabular-nums">
                      {f.money(p?.calc.total ?? 0)}
                    </span>
                  ),
                },
              ]}
            />
          )}
        </section>

        <TextAreaField
          label={t("req.reason")}
          placeholder={t("clockOt.reasonPh")}
          value={reason}
          onChange={(e) => {
            setReason(e.target.value);
            if (error) setError(null);
          }}
          error={error}
        />

        <AttachField label={t("req.attachment")} optional value={files} onChange={setFiles} />

        <Note icon={ShieldCheck} tone="info">
          {t("clockOt.approval")}
        </Note>
      </ScreenBody>

      <ClockErrorSheet
        error={submit.error}
        onRetry={() => submit.clearError()}
        onClose={() => {
          submit.clearError();
          navigate({ to: "/app/kehadiran", replace: true });
        }}
      />
    </Screen>
  );
}

import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { CalendarClock, CalendarDays, Paperclip, XCircle } from "lucide-react";
import { useApi, useMutation } from "@/lib/use-api";
import { useT } from "@/lib/app/i18n";
import { useFmt } from "@/lib/app/format";
import { useMe } from "@/lib/app/session";
import { cancelCorrection, getCorrection } from "@/lib/api/app-attendance";
import {
  BottomSheet,
  Card,
  DetailRow,
  EmptyState,
  Header,
  IconTile,
  ListGroup,
  ListRow,
  PillButton,
  RequestStatusPill,
  Screen,
  ScreenBody,
  SectionTitle,
  SkeletonCard,
  SkeletonList,
  appToast,
} from "@/components/mobile";
import { StatusTimeline } from "@/components/mobile/attendance/shared";

/** T10 Correction detail: what was asked, where it stands, and cancel while waiting. */
export const Route = createFileRoute("/app/kehadiran/koreksi/$id")({
  component: CorrectionDetail,
});

function CorrectionDetail() {
  const { id } = Route.useParams();
  const me = useMe();
  const { t } = useT();
  const f = useFmt();
  const q = useApi(() => getCorrection(id), [id]);
  const [confirm, setConfirm] = useState(false);
  const cancel = useMutation(cancelCorrection);
  const c = q.data;

  return (
    <Screen
      header={<Header title={t("screen.kehadiran.koreksi.id")} backTo="/app/kehadiran/koreksi" />}
    >
      <ScreenBody>
        {q.error ? (
          <EmptyState icon={CalendarClock} tone="orange" title={t("cor.notFound")} />
        ) : !c ? (
          <>
            <SkeletonCard />
            <SkeletonList rows={4} />
          </>
        ) : (
          <>
            <Card className="p-5">
              <div className="flex items-start justify-between gap-3">
                <IconTile icon={CalendarClock} tone="orange" size="lg" />
                <RequestStatusPill status={c.status} />
              </div>
              <p className="mt-4 text-[15px] font-semibold text-app-ink-2">
                {t(`cor.cat.${c.category}`)}
              </p>
              <p className="mt-0.5 text-app-title2 text-app-ink">{f.weekdayDate(c.date)}</p>
              <div className="mt-4 grid grid-cols-2 gap-3 border-t border-app-line pt-4">
                <div>
                  <p className="text-[13px] font-semibold text-app-ink-3">{t("cor.recorded")}</p>
                  <p className="mt-0.5 text-[20px] leading-7 font-[750] tracking-[-0.02em] text-app-ink-2 tabular-nums">
                    {c.originalIn ?? "--:--"}–{c.originalOut ?? "--:--"}
                  </p>
                </div>
                <div>
                  <p className="text-[13px] font-semibold text-app-ink-3">{t("cor.requested")}</p>
                  <p className="mt-0.5 text-[20px] leading-7 font-[750] tracking-[-0.02em] text-app-ink tabular-nums">
                    {c.clockIn ?? "--:--"}–{c.clockOut ?? "--:--"}
                  </p>
                </div>
              </div>
            </Card>

            <ListGroup title={t("cor.details")}>
              <DetailRow label={t("cor.category")} value={t(`cor.cat.${c.category}`)} />
              <DetailRow label={t("cor.submitted")} value={f.relative(c.submittedAt)} />
              <div className="relative px-4 py-3.5">
                <p className="text-[15px] text-app-ink-2">{t("cor.reason")}</p>
                <p className="mt-1 text-app-body text-app-ink">{c.reason}</p>
              </div>
              {c.attachmentName && (
                <ListRow
                  icon={Paperclip}
                  tone="slate"
                  title={t("cor.attach")}
                  subtitle={c.attachmentName}
                />
              )}
            </ListGroup>

            <section>
              <SectionTitle title={t("cor.status")} />
              <StatusTimeline
                requester={me}
                submittedAt={c.submittedAt}
                status={c.status}
                steps={c.steps}
              />
            </section>

            <ListGroup>
              <ListRow
                icon={CalendarDays}
                tone="plum"
                title={t("day.seeDay")}
                to={`/app/kehadiran/riwayat/${c.date}`}
              />
              {c.status === "pending" && (
                <ListRow
                  icon={XCircle}
                  destructive
                  title={t("cor.cancel")}
                  onClick={() => setConfirm(true)}
                />
              )}
            </ListGroup>
          </>
        )}
      </ScreenBody>

      {c && (
        <BottomSheet
          open={confirm}
          onOpenChange={setConfirm}
          icon={XCircle}
          tone="rose"
          title={t("cor.cancelTitle", { date: f.dayMonth(c.date) })}
          description={t("cor.cancelLine")}
          footer={
            <div className="flex flex-col gap-2">
              <PillButton
                block
                variant="destructive"
                loading={cancel.pending}
                onClick={async () => {
                  try {
                    await cancel.run(c.id, me.id);
                    setConfirm(false);
                    appToast.success(t("cor.cancelled"));
                  } catch (e) {
                    appToast.error(e instanceof Error ? e.message : t("common.loadFailed"));
                  }
                }}
              >
                {t("cor.cancelYes")}
              </PillButton>
              <PillButton block variant="ghost" onClick={() => setConfirm(false)}>
                {t("common.cancel")}
              </PillButton>
            </div>
          }
        />
      )}
    </Screen>
  );
}

import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { ArrowDown, CalendarDays, Repeat2, XCircle } from "lucide-react";
import { useApi, useMutation } from "@/lib/use-api";
import { useT } from "@/lib/app/i18n";
import { useFmt } from "@/lib/app/format";
import { useMe } from "@/lib/app/session";
import { employeeById } from "@/mocks/data/employees";
import { shiftByCode } from "@/mocks/time/shifts";
import { cancelShiftChange, getShiftChange } from "@/lib/api/app-attendance";
import {
  Avatar,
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
import { shiftName } from "@/components/mobile/attendance/status";

/** S4 Shift change detail: from and to, the reason, the approval steps, cancel while waiting. */
export const Route = createFileRoute("/app/jadwal/pengajuan/$id")({
  component: ShiftRequestDetail,
});

function ShiftRequestDetail() {
  const { id } = Route.useParams();
  const me = useMe();
  const { t } = useT();
  const f = useFmt();
  const q = useApi(() => getShiftChange(id), [id]);
  const [confirm, setConfirm] = useState(false);
  const cancel = useMutation(cancelShiftChange);
  const r = q.data;
  const from = r ? shiftByCode(r.fromShift) : undefined;
  const to = r ? shiftByCode(r.toShift) : undefined;
  const partner = r?.swapWithId ? employeeById(r.swapWithId) : undefined;

  const ShiftLine = ({ s, code, dim }: { s: typeof from; code: string; dim?: boolean }) => (
    <div className="flex items-center gap-3">
      <span
        className="h-10 w-1.5 shrink-0 rounded-full"
        style={{ background: s?.kind === "work" ? s.color : "var(--color-app-line)" }}
      />
      <div className="min-w-0">
        <p
          className={
            dim ? "text-[16px] font-semibold text-app-ink-2" : "text-app-headline text-app-ink"
          }
        >
          {shiftName(t, code, s?.name)}
        </p>
        <p className="text-app-subhead text-app-ink-2 tabular-nums">
          {s?.kind === "work" ? `${s.start}–${s.end}` : t("sch.off")}
        </p>
      </div>
    </div>
  );

  return (
    <Screen
      header={<Header title={t("screen.jadwal.pengajuan.id")} backTo="/app/jadwal/pengajuan" />}
    >
      <ScreenBody>
        {q.error ? (
          <EmptyState icon={Repeat2} tone="teal" title={t("cor.notFound")} />
        ) : !r ? (
          <>
            <SkeletonCard />
            <SkeletonList rows={3} />
          </>
        ) : (
          <>
            <Card className="p-5">
              <div className="flex items-start justify-between gap-3">
                <IconTile icon={Repeat2} tone="teal" size="lg" />
                <RequestStatusPill status={r.status} />
              </div>
              <p className="mt-4 text-[15px] font-semibold text-app-ink-2">
                {t("swap.detailTitle")}
              </p>
              <p className="mt-0.5 text-app-title2 text-app-ink">{f.weekdayDate(r.date)}</p>
              <div className="mt-4 flex flex-col gap-2 border-t border-app-line pt-4">
                <ShiftLine s={from} code={r.fromShift} dim />
                <ArrowDown size={16} className="ml-[1px] text-app-ink-3" />
                <ShiftLine s={to} code={r.toShift} />
              </div>
            </Card>

            <ListGroup title={t("cor.details")}>
              <DetailRow label={t("cor.submitted")} value={f.relative(r.submittedAt)} />
              {partner && (
                <ListRow
                  leading={<Avatar employee={partner} size={40} />}
                  title={partner.fullName}
                  subtitle={t("swap.with")}
                />
              )}
              <div className="relative px-4 py-3.5">
                <p className="text-[15px] text-app-ink-2">{t("swap.reason")}</p>
                <p className="mt-1 text-app-body text-app-ink">{r.reason}</p>
              </div>
            </ListGroup>

            <section>
              <SectionTitle title={t("cor.status")} />
              <StatusTimeline
                requester={me}
                submittedAt={r.submittedAt}
                status={r.status}
                steps={r.steps}
              />
            </section>

            <ListGroup>
              <ListRow icon={CalendarDays} tone="teal" title={t("att.schedule")} to="/app/jadwal" />
              {r.status === "pending" && (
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

      {r && (
        <BottomSheet
          open={confirm}
          onOpenChange={setConfirm}
          icon={XCircle}
          tone="rose"
          title={t("swap.cancelTitle", { date: f.dayMonth(r.date) })}
          description={t("cor.cancelLine")}
          footer={
            <div className="flex flex-col gap-2">
              <PillButton
                block
                variant="destructive"
                loading={cancel.pending}
                onClick={async () => {
                  try {
                    await cancel.run(r.id, me.id);
                    setConfirm(false);
                    appToast.success(t("swap.cancelled"));
                  } catch {
                    appToast.error(t("common.loadFailed"));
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

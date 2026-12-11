import { createFileRoute } from "@tanstack/react-router";
import { useState, type ReactNode } from "react";
import { CalendarX2, FileText, Info, SearchX } from "lucide-react";
import { useApi, useMutation } from "@/lib/use-api";
import { useT } from "@/lib/app/i18n";
import { useFmt } from "@/lib/app/format";
import { useMe } from "@/lib/app/session";
import { cancelLeave, getLeave, requestError, todayYmd } from "@/lib/api/app-requests";
import { employeeById } from "@/mocks/data/employees";
import {
  DetailRow,
  EmptyState,
  Header,
  ListGroup,
  ListRow,
  RequestStatusPill,
  Screen,
  ScreenBody,
  SectionTitle,
  Skeleton,
  SkeletonCard,
  appToast,
} from "@/components/mobile";
import {
  ApprovalTimeline,
  ConfirmSheet,
  LoadError,
  SummaryCard,
  HistoryPanel,
  leaveArt,
} from "@/components/mobile/requests";

export const Route = createFileRoute("/app/cuti/$id")({ component: LeaveDetail });

function LeaveDetail() {
  const { id } = Route.useParams();
  const me = useMe();
  const { t, lang } = useT();
  const f = useFmt();
  const q = useApi(() => getLeave(id), [id]);
  const [confirm, setConfirm] = useState(false);
  const cancel = useMutation(cancelLeave);

  const header = <Header title={t("screen.cuti.id")} backTo="/app/cuti" />;
  if (q.error && !q.data) {
    const missing = /not found/i.test(q.error.message);
    return (
      <Screen header={header}>
        <ScreenBody>
          {missing ? (
            <EmptyState
              icon={SearchX}
              tone="blue"
              title={t("req.notFound")}
              body={t("req.notFoundBody")}
            />
          ) : (
            <LoadError onRetry={q.reload} />
          )}
        </ScreenBody>
      </Screen>
    );
  }
  if (!q.data)
    return (
      <Screen header={header}>
        <ScreenBody>
          <SkeletonCard className="h-[220px]" />
          <Skeleton className="h-[200px] rounded-app-card" />
        </ScreenBody>
      </Screen>
    );

  const { request: r, policy } = q.data;
  const range = f.range(r.startDate, r.endDate);
  const longRange =
    r.startDate === r.endDate
      ? f.weekdayDate(r.startDate)
      : `${f.weekdayDate(r.startDate)} – ${f.weekdayDate(r.endDate)}`;
  const delegate = r.delegateId ? employeeById(r.delegateId) : null;
  // As in Talenta: you can withdraw a request while it waits for approval.
  // Once approved, only HR changes it (in the employee's attendance).
  const cancellable = r.employeeId === me.id && r.status === "pending";
  const lockedNote = r.employeeId === me.id && r.status === "approved" && r.endDate >= todayYmd();

  const doCancel = async () => {
    try {
      await cancel.run(r.id);
      setConfirm(false);
      appToast.success(t("leave.detail.cancelled", { range }));
      q.reload();
    } catch (e) {
      appToast.error(requestError(e, t, lang));
    }
  };

  return (
    <Screen header={header}>
      <ScreenBody>
        <SummaryCard
          plum
          art={leaveArt(policy.id)}
          status={<RequestStatusPill status={r.status} />}
          eyebrow={t(`policy.${policy.id}`)}
          title={range}
          value={f.num(r.days, 1)}
          unit={policy.countBy === "calendar" ? t("leave.detail.calDays") : t("leave.detail.days")}
          caption={longRange}
        />
        <HistoryPanel noFooter>
          <ListGroup>
            {r.halfDay && (
              <DetailRow
                label={t("leave.detail.duration")}
                value={t("leave.detail.half", {
                  part: t(r.halfDay === "morning" ? "leave.form.morning" : "leave.form.afternoon"),
                })}
              />
            )}
            {r.block && (
              <DetailRow label={t("leave.detail.block")} value={t("leave.detail.blockYes")} />
            )}
            {r.reason && (
              <DetailRow
                label={t("leave.detail.reason")}
                value={<span className="font-medium">{r.reason}</span>}
              />
            )}
            {r.attachmentName && (
              <DetailRow
                label={t("leave.detail.attachment")}
                value={
                  <span className="inline-flex items-center gap-1.5">
                    <FileText size={16} className="text-app-plum" />
                    {r.attachmentName}
                  </span>
                }
              />
            )}
            {delegate && <DetailRow label={t("leave.detail.delegate")} value={delegate.fullName} />}
            {r.archived ? (
              <DetailRow label={t("leave.detail.recorded")} value={t("leave.detail.byHr")} />
            ) : (
              <DetailRow
                label={t("leave.detail.sent")}
                value={`${f.date(r.submittedAt)}, ${f.time(r.submittedAt)}`}
              />
            )}
          </ListGroup>

          {r.archived ? (
            <Note>{t("leave.detail.archivedNote")}</Note>
          ) : (
            <section>
              <SectionTitle title={t("req.status")} />
              <ApprovalTimeline
                submittedAt={r.submittedAt}
                submitterId={r.filedBy && r.filedBy !== r.employeeId ? r.filedBy : r.employeeId}
                steps={r.steps}
                status={r.status}
              />
              {r.filedBy && r.filedBy !== r.employeeId && (
                <p className="mt-2 px-4 text-app-footnote text-app-ink-2">
                  {t("leave.detail.filedBy")}
                </p>
              )}
            </section>
          )}

          {lockedNote && <Note>{t("leave.detail.approvedNote")}</Note>}

          {cancellable && (
            <ListGroup>
              <ListRow
                icon={CalendarX2}
                destructive
                title={t("leave.detail.cancelPending")}
                onClick={() => setConfirm(true)}
                chevron={false}
              />
            </ListGroup>
          )}
        </HistoryPanel>
      </ScreenBody>

      <ConfirmSheet
        open={confirm}
        onOpenChange={setConfirm}
        icon={CalendarX2}
        title={t("leave.detail.confirmTitle", { range })}
        description={t("leave.detail.confirmPending")}
        confirmLabel={t("leave.detail.cancelPending")}
        loading={cancel.pending}
        onConfirm={doCancel}
      />
    </Screen>
  );
}

/** A quiet info line under the details. */
function Note({ children }: { children: ReactNode }) {
  return (
    <p className="flex gap-2.5 rounded-app-card bg-app-sunken px-4 py-3.5 text-app-subhead text-app-ink-2">
      <Info size={18} className="mt-px shrink-0 text-app-ink-3" />
      <span>{children}</span>
    </p>
  );
}

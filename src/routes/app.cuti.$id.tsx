import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { CalendarX2, FileText, SearchX, TreePalm } from "lucide-react";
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
  LEAVE_ICON,
  LoadError,
  SummaryCard,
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
  const cancellable =
    r.employeeId === me.id &&
    (r.status === "pending" || (r.status === "approved" && r.startDate > todayYmd()));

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
          icon={LEAVE_ICON[policy.id] ?? TreePalm}
          tone="blue"
          status={<RequestStatusPill status={r.status} />}
          eyebrow={t(`policy.${policy.id}`)}
          title={range}
          value={f.num(r.days, 1)}
          unit={policy.countBy === "calendar" ? t("leave.detail.calDays") : t("leave.detail.days")}
          caption={longRange}
        />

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
          <DetailRow
            label={t("leave.detail.reason")}
            value={<span className="font-medium">{r.reason}</span>}
          />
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
          <DetailRow
            label={t("leave.detail.sent")}
            value={`${f.date(r.submittedAt)}, ${f.time(r.submittedAt)}`}
          />
        </ListGroup>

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

        {cancellable && (
          <ListGroup>
            <ListRow
              icon={CalendarX2}
              destructive
              title={
                r.status === "pending"
                  ? t("leave.detail.cancelPending")
                  : t("leave.detail.cancelApproved")
              }
              onClick={() => setConfirm(true)}
              chevron={false}
            />
          </ListGroup>
        )}
      </ScreenBody>

      <ConfirmSheet
        open={confirm}
        onOpenChange={setConfirm}
        icon={CalendarX2}
        title={t("leave.detail.confirmTitle", { range })}
        description={
          r.status === "pending"
            ? t("leave.detail.confirmPending")
            : t("leave.detail.confirmApproved", { n: f.num(r.days, 1) })
        }
        confirmLabel={
          r.status === "pending"
            ? t("leave.detail.cancelPending")
            : t("leave.detail.cancelApproved")
        }
        loading={cancel.pending}
        onConfirm={doCancel}
      />
    </Screen>
  );
}

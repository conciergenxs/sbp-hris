import { UserRoundCheck } from "lucide-react";
import { useApi } from "@/lib/use-api";
import { useT } from "@/lib/app/i18n";
import { useFmt } from "@/lib/app/format";
import { delegatedToMe, todayYmd, type LeaveRequest } from "@/lib/api/app-requests";
import { employeeById } from "@/mocks/data/employees";
import { Avatar } from "@/components/mobile/avatar";
import { EmptyState } from "@/components/mobile/empty-state";
import { ListGroup, ListRow } from "@/components/mobile/list";
import { SkeletonList } from "@/components/mobile/skeleton";
import { LoadError } from "@/components/mobile/requests/parts";
import { RowStatus } from "@/components/mobile/requests/status";
import { HistoryGroup } from "@/components/mobile/requests/history-filters";

/**
 * Colleagues' leave delegated to me: active now, upcoming, past. The
 * "Delegasi" tab of Cuti and the /app/cuti/delegasi deep link.
 */
export function DelegatedLeaveList({
  employeeId,
  flat,
}: {
  employeeId: string;
  /** Quiet labels and flat rows, for the white history panel. */
  flat?: boolean;
}) {
  const { t } = useT();
  const f = useFmt();
  const q = useApi(() => delegatedToMe(employeeId), [employeeId]);
  const today = todayYmd();

  if (q.error && !q.data) return <LoadError onRetry={q.reload} />;
  if (!q.data) return <SkeletonList rows={3} />;
  if (!q.data.length)
    return (
      <EmptyState
        icon={UserRoundCheck}
        tone="blue"
        title={t("leave.deleg.emptyTitle")}
        body={t("leave.deleg.emptyBody")}
        className="py-8"
      />
    );

  const bucket = (r: LeaveRequest) =>
    r.endDate < today ? "past" : r.startDate <= today ? "active" : "upcoming";
  const groups = (["active", "upcoming", "past"] as const)
    .map((k) => [k, q.data!.filter((r) => bucket(r) === k)] as const)
    .filter(([, rows]) => rows.length);

  return (
    <>
      {groups.map(([k, rows]) => {
        const list = rows.map((r) => {
          const who = employeeById(r.employeeId);
          return (
            <ListRow
              key={r.id}
              leading={who ? <Avatar employee={who} size={40} /> : undefined}
              title={who?.fullName ?? ""}
              subtitle={t("leave.deleg.line", {
                policy: t(`policy.${r.policyId}`),
                range: f.range(r.startDate, r.endDate),
              })}
              meta={<RowStatus pill status={r.status} steps={r.steps} />}
            />
          );
        });
        const footer = k === "active" ? t("leave.deleg.note") : undefined;
        return flat ? (
          <HistoryGroup key={k} title={t(`leave.deleg.${k}`)} footer={footer}>
            {list}
          </HistoryGroup>
        ) : (
          <ListGroup
            key={k}
            title={<span className="text-[15px]">{t(`leave.deleg.${k}`)}</span>}
            footer={footer}
          >
            {list}
          </ListGroup>
        );
      })}
    </>
  );
}

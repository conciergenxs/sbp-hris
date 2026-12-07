import { createFileRoute } from "@tanstack/react-router";
import { UserRoundCheck } from "lucide-react";
import { useApi, invalidate } from "@/lib/use-api";
import { useT } from "@/lib/app/i18n";
import { useFmt } from "@/lib/app/format";
import { useMe } from "@/lib/app/session";
import { delegatedToMe, todayYmd, type LeaveRequest } from "@/lib/api/app-requests";
import { employeeById } from "@/mocks/data/employees";
import {
  Avatar,
  EmptyState,
  Header,
  ListGroup,
  ListRow,
  LiveStatus,
  Screen,
  ScreenBody,
  SkeletonList,
} from "@/components/mobile";
import { LoadError } from "@/components/mobile/requests";

export const Route = createFileRoute("/app/cuti/delegasi")({ component: Delegated });

function Delegated() {
  const me = useMe();
  const { t } = useT();
  const f = useFmt();
  const q = useApi(() => delegatedToMe(me.id), [me.id]);
  const today = todayYmd();

  const bucket = (r: LeaveRequest) =>
    r.endDate < today ? "past" : r.startDate <= today ? "active" : "upcoming";
  const groups = (["active", "upcoming", "past"] as const)
    .map((k) => [k, (q.data ?? []).filter((r) => bucket(r) === k)] as const)
    .filter(([, rows]) => rows.length);

  return (
    <Screen
      header={
        <Header
          large
          title={t("leave.deleg.title")}
          subtitle={t("leave.deleg.sub")}
          backTo="/app/cuti"
        />
      }
      onRefresh={async () => {
        invalidate();
        await q.reload();
      }}
    >
      <ScreenBody>
        {q.error && !q.data ? (
          <LoadError onRetry={q.reload} />
        ) : !q.data ? (
          <SkeletonList rows={3} />
        ) : !q.data.length ? (
          <EmptyState
            icon={UserRoundCheck}
            tone="blue"
            title={t("leave.deleg.emptyTitle")}
            body={t("leave.deleg.emptyBody")}
          />
        ) : (
          groups.map(([k, rows]) => (
            <ListGroup
              key={k}
              title={<span className="text-[15px]">{t(`leave.deleg.${k}`)}</span>}
              footer={k === "active" ? t("leave.deleg.note") : undefined}
            >
              {rows.map((r) => {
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
                    meta={
                      r.status === "pending" ? (
                        <LiveStatus>{t("status.pending")}</LiveStatus>
                      ) : r.status === "approved" ? (
                        <span className="text-app-ink-2">{t("status.approved")}</span>
                      ) : (
                        <span className="text-app-danger">{t(`status.${r.status}`)}</span>
                      )
                    }
                  />
                );
              })}
            </ListGroup>
          ))
        )}
      </ScreenBody>
    </Screen>
  );
}

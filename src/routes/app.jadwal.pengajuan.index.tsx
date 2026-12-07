import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Repeat2 } from "lucide-react";
import { useApi, invalidate } from "@/lib/use-api";
import { useT } from "@/lib/app/i18n";
import { useFmt } from "@/lib/app/format";
import { useMe } from "@/lib/app/session";
import { waitingOn } from "@/lib/api/app";
import { myShiftChanges } from "@/lib/api/app-attendance";
import type { ShiftChangeRequest } from "@/lib/api/time";
import {
  EmptyState,
  Header,
  ListGroup,
  ListRow,
  LiveStatus,
  PillButton,
  Screen,
  ScreenBody,
  SkeletonList,
} from "@/components/mobile";
import { shiftName } from "@/components/mobile/attendance/status";
import { shiftByCode } from "@/mocks/time/shifts";

/** S4 My shift change requests: waiting first, then the rest by month. */
export const Route = createFileRoute("/app/jadwal/pengajuan/")({
  component: ShiftRequests,
});

function ShiftRequests() {
  const me = useMe();
  const { t } = useT();
  const f = useFmt();
  const navigate = useNavigate();
  const q = useApi(() => myShiftChanges(me.id), [me.id]);
  const pending = q.data?.filter((r) => r.status === "pending") ?? [];
  const byMonth = new Map<string, ShiftChangeRequest[]>();
  for (const r of q.data?.filter((x) => x.status !== "pending") ?? []) {
    const k = r.date.slice(0, 7);
    byMonth.set(k, [...(byMonth.get(k) ?? []), r]);
  }
  const name = (code: string) => shiftName(t, code, shiftByCode(code)?.name);

  const row = (r: ShiftChangeRequest) => {
    const who = waitingOn(r);
    return (
      <ListRow
        key={r.id}
        icon={Repeat2}
        tone="teal"
        title={`${f.weekdayShort(r.date)} ${f.dayMonth(r.date)}`}
        subtitle={t("swap.summary", { from: name(r.fromShift), to: name(r.toShift) })}
        meta={
          r.status === "pending" ? (
            <LiveStatus>
              {who ? t("status.waitingFor", { name: who.fullName }) : t("status.pending")}
            </LiveStatus>
          ) : (
            <LiveStatus
              tone={
                r.status === "approved" ? "success" : r.status === "rejected" ? "danger" : "neutral"
              }
            >
              {t(`status.${r.status}`)}
            </LiveStatus>
          )
        }
        to={`/app/jadwal/pengajuan/${r.id}`}
      />
    );
  };

  return (
    <Screen
      header={<Header large title={t("screen.jadwal.pengajuan")} backTo="/app/jadwal" />}
      footer={
        <PillButton block onClick={() => navigate({ to: "/app/jadwal/tukar" })}>
          {t("sch.request")}
        </PillButton>
      }
      onRefresh={async () => {
        invalidate();
        await q.reload();
      }}
    >
      <ScreenBody className="pt-0">
        {!q.data ? (
          <SkeletonList rows={4} />
        ) : !q.data.length ? (
          <EmptyState
            icon={Repeat2}
            tone="teal"
            title={t("swap.empty")}
            body={t("swap.emptyLine")}
          />
        ) : (
          <>
            {pending.length > 0 && (
              <ListGroup title={t("cor.pendingGroup")}>{pending.map(row)}</ListGroup>
            )}
            {[...byMonth].map(([k, list]) => (
              <ListGroup key={k} title={f.month(k)}>
                {list.map(row)}
              </ListGroup>
            ))}
          </>
        )}
      </ScreenBody>
    </Screen>
  );
}

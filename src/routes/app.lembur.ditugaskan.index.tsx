import { createFileRoute } from "@tanstack/react-router";
import { ClipboardList } from "lucide-react";
import { useApi, invalidate } from "@/lib/use-api";
import { useT } from "@/lib/app/i18n";
import { useFmt } from "@/lib/app/format";
import { useMe } from "@/lib/app/session";
import { assignedOvertime, type AssignedOvertime } from "@/lib/api/app-requests";
import {
  EmptyState,
  Header,
  ListRow,
  Screen,
  ScreenBody,
  Skeleton,
  SkeletonList,
  StatusPill,
  type StatusTone,
} from "@/components/mobile";
import { IllustratedTile } from "@/components/mobile/illustrated-icons";
import { HistoryGroup, HistoryPanel, LoadError, PlumCard } from "@/components/mobile/requests";

export const Route = createFileRoute("/app/lembur/ditugaskan/")({ component: Assigned });

type State = AssignedOvertime["state"];

const PILL: Record<State, { tone: StatusTone; key: string; live?: boolean }> = {
  unclaimed: { tone: "plum", key: "ot.claimNow" },
  upcoming: { tone: "info", key: "ot.claim.upcoming" },
  claimed: { tone: "pending", key: "status.pending", live: true },
  approved: { tone: "success", key: "ot.claim.approved" },
  declined: { tone: "danger", key: "ot.claim.declined" },
};

/** Overtime my manager planned for me: what to claim on top, the rest below. */
function Assigned() {
  const me = useMe();
  const { t } = useT();
  const q = useApi(() => assignedOvertime(me.id), [me.id]);
  const open = q.data?.filter((a) => a.state === "unclaimed" || a.state === "upcoming") ?? [];
  const rest = q.data?.filter((a) => a.state !== "unclaimed" && a.state !== "upcoming") ?? [];
  const unclaimed = q.data?.filter((a) => a.state === "unclaimed").length ?? 0;
  return (
    <Screen
      header={<Header large title={t("screen.lembur.ditugaskan")} backTo="/app/lembur" />}
      onRefresh={async () => {
        invalidate();
        await q.reload();
      }}
    >
      <ScreenBody>
        {q.error && !q.data ? (
          <LoadError onRetry={q.reload} />
        ) : !q.data ? (
          <>
            <Skeleton className="h-[120px] rounded-app-card" />
            <SkeletonList rows={3} />
          </>
        ) : (
          <>
            <PlumCard className="px-5 pt-5 pb-5">
              <div className="flex items-center gap-3.5">
                <IllustratedTile name="assigned" size={50} />
                <div className="min-w-0 flex-1">
                  <p className="text-[14px] leading-[18px] font-semibold text-white/75">
                    {t("ot.readyTitle")}
                  </p>
                  <p className="flex items-baseline gap-1.5 leading-8">
                    <span className="text-[28px] font-[750] tracking-[-0.04em] text-white tabular-nums">
                      {unclaimed}
                    </span>
                    <span className="text-[15px] font-semibold text-white/75">
                      {t("ot.readyUnit")}
                    </span>
                  </p>
                </div>
              </div>
              <p className="mt-3 text-[13.5px] leading-5 text-white/80">{t("ot.assignedSub")}</p>
            </PlumCard>
            <HistoryPanel noFooter>
              {!q.data.length ? (
                <EmptyState
                  icon={ClipboardList}
                  tone="violet"
                  title={t("ot.assignedEmptyTitle")}
                  body={t("ot.assignedEmptyBody")}
                  className="py-8"
                />
              ) : (
                <>
                  {open.length > 0 && <Group title={t("ot.toClaim")} items={open} />}
                  {rest.length > 0 && <Group title={t("ot.claimedGroup")} items={rest} />}
                </>
              )}
            </HistoryPanel>
          </>
        )}
      </ScreenBody>
    </Screen>
  );
}

function Group({ title, items }: { title: string; items: AssignedOvertime[] }) {
  const { t } = useT();
  const f = useFmt();
  return (
    <HistoryGroup title={title}>
      {items.map((a) => {
        const p = PILL[a.state];
        return (
          <ListRow
            key={a.plan.id}
            leading={<IllustratedTile name="assigned" size={40} />}
            title={a.plan.name}
            subtitle={`${f.weekdayDate(a.plan.date)}, ${a.plan.startTime}–${a.endTime}`}
            metaBelow
            meta={
              <StatusPill tone={p.tone} live={p.live} className="h-6 px-2 text-[12.5px]">
                {t(p.key)}
              </StatusPill>
            }
            to={`/app/lembur/ditugaskan/${a.plan.id}`}
          />
        );
      })}
    </HistoryGroup>
  );
}

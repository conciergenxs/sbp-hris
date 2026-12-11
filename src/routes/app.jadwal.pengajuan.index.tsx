import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Repeat2 } from "lucide-react";
import { useApi, invalidate } from "@/lib/use-api";
import { useT } from "@/lib/app/i18n";
import { useFmt } from "@/lib/app/format";
import { useMe } from "@/lib/app/session";
import { day } from "@/mocks/dates";
import { shiftByCode } from "@/mocks/time/shifts";
import { myShiftChanges } from "@/lib/api/app-attendance";
import type { ShiftChangeRequest } from "@/lib/api/time";
import {
  EmptyState,
  Header,
  ListRow,
  PillButton,
  Screen,
  ScreenBody,
  Skeleton,
  SkeletonList,
} from "@/components/mobile";
import { IllustratedTile } from "@/components/mobile/illustrated-icons";
import {
  HistoryGroup,
  HistoryPanel,
  LoadError,
  PlumCard,
  RowStatus,
} from "@/components/mobile/requests";
import { shiftName } from "@/components/mobile/attendance/status";
import { StateStrip } from "@/components/mobile/attendance/state-strip";

/**
 * S4 Pengajuan tukar shift, laid out like Lembur: the next change to my
 * schedule on the plum card with the requests by outcome, then my requests
 * (waiting first, then by month).
 */
export const Route = createFileRoute("/app/jadwal/pengajuan/")({
  component: ShiftRequests,
});

function useShiftLabel() {
  const { t } = useT();
  return (code: string) => shiftName(t, code, shiftByCode(code)?.name);
}

function ShiftRequests() {
  const me = useMe();
  const { t } = useT();
  const navigate = useNavigate();
  const q = useApi(() => myShiftChanges(me.id), [me.id]);
  return (
    <Screen
      header={<Header large title={t("screen.jadwal.pengajuan")} backTo="/app" />}
      footer={
        <PillButton block icon={Repeat2} onClick={() => navigate({ to: "/app/jadwal/tukar" })}>
          {t("sch.request")}
        </PillButton>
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
          <>
            <Skeleton className="h-[230px] rounded-app-card" />
            <SkeletonList rows={4} />
          </>
        ) : (
          <>
            <NextCard list={q.data} />
            <HistoryPanel>
              <MyRequests list={q.data} />
            </HistoryPanel>
          </>
        )}
      </ScreenBody>
    </Screen>
  );
}

/** The nearest coming change (approved or waiting), and the requests by outcome. */
function NextCard({ list }: { list: ShiftChangeRequest[] }) {
  const { t } = useT();
  const f = useFmt();
  const label = useShiftLabel();
  const next = list
    .filter((r) => r.date >= day(0) && (r.status === "pending" || r.status === "approved"))
    .sort((a, b) => a.date.localeCompare(b.date))[0];
  return (
    <PlumCard>
      <div className="px-5 pt-5 pb-4">
        <div className="flex items-center gap-3.5">
          <IllustratedTile name="shift" size={50} />
          <div className="min-w-0 flex-1">
            <p className="text-[14px] leading-[18px] font-semibold text-white/75">
              {next ? t("swap.card.next") : t("swap.card.label")}
            </p>
            <p className="truncate text-[28px] leading-9 font-[750] tracking-[-0.04em] text-white tabular-nums">
              {next
                ? `${f.weekdayShort(next.date)}, ${f.dayMonth(next.date)}`
                : t("swap.card.count", { n: list.length })}
            </p>
          </div>
        </div>
        <p className="mt-2 truncate text-[13.5px] leading-[18px] text-white/70">
          {next
            ? `${t("swap.summary", { from: label(next.fromShift), to: label(next.toShift) })}, ${t(
                `status.${next.status}`,
              ).toLowerCase()}`
            : t("swap.card.noneNext")}
        </p>
      </div>
      <StateStrip list={list} />
    </PlumCard>
  );
}

function MyRequests({ list }: { list: ShiftChangeRequest[] }) {
  const { t } = useT();
  const f = useFmt();
  if (!list.length)
    return (
      <EmptyState
        icon={Repeat2}
        tone="teal"
        title={t("swap.empty")}
        body={t("swap.emptyLine")}
        className="py-8"
      />
    );
  const pending = list.filter((r) => r.status === "pending");
  const byMonth = new Map<string, ShiftChangeRequest[]>();
  for (const r of list.filter((x) => x.status !== "pending")) {
    const k = r.date.slice(0, 7);
    byMonth.set(k, [...(byMonth.get(k) ?? []), r]);
  }
  return (
    <>
      <p className="text-[16px] font-bold text-app-ink">
        {t("swap.mine")} <span className="font-semibold text-app-ink-3">· {list.length}</span>
      </p>
      {pending.length > 0 && (
        <HistoryGroup title={t("cor.pendingGroup")}>
          {pending.map((r) => (
            <RequestRow key={r.id} r={r} />
          ))}
        </HistoryGroup>
      )}
      {[...byMonth].map(([k, rows]) => (
        <HistoryGroup key={k} title={f.month(k)}>
          {rows.map((r) => (
            <RequestRow key={r.id} r={r} />
          ))}
        </HistoryGroup>
      ))}
    </>
  );
}

function RequestRow({ r }: { r: ShiftChangeRequest }) {
  const { t } = useT();
  const f = useFmt();
  const label = useShiftLabel();
  return (
    <ListRow
      leading={<IllustratedTile name="shift" size={40} />}
      title={`${f.weekdayShort(r.date)}, ${f.dayMonth(r.date)}`}
      subtitle={t("swap.summary", { from: label(r.fromShift), to: label(r.toShift) })}
      // The "Menunggu" group already says it; a pill only for a decided request.
      meta={
        r.status === "pending" ? undefined : <RowStatus pill status={r.status} steps={r.steps} />
      }
      to={`/app/jadwal/pengajuan/${r.id}`}
    />
  );
}

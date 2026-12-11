import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { ChevronRight, PenLine } from "lucide-react";
import { useApi, invalidate } from "@/lib/use-api";
import { useT } from "@/lib/app/i18n";
import { useFmt } from "@/lib/app/format";
import { useMe } from "@/lib/app/session";
import { day, monthKey } from "@/mocks/dates";
import { myCorrections } from "@/lib/api/app-attendance";
import { employeeAttendance, type AttendanceRecord, type CorrectionRequest } from "@/lib/api/time";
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
import { correctionArt, needsCorrection } from "@/components/mobile/attendance/correction-meta";
import { statusLabel } from "@/components/mobile/attendance/status";
import { StateStrip } from "@/components/mobile/attendance/state-strip";

export const Route = createFileRoute("/app/kehadiran/koreksi/")({ component: Corrections });

/**
 * Koreksi absen, laid out like Lembur and Pinjaman: this month on the plum
 * card (what is waiting, approved, rejected, and a day still missing a
 * punch), then my corrections below.
 */
function Corrections() {
  const me = useMe();
  const { t } = useT();
  const navigate = useNavigate();
  const q = useApi(() => myCorrections(me.id), [me.id]);
  const month = useApi(() => employeeAttendance(me.id, monthKey(0)), [me.id]);
  return (
    <Screen
      header={<Header large title={t("screen.kehadiran.koreksi")} backTo="/app/kehadiran" />}
      onRefresh={async () => {
        invalidate();
        await Promise.all([q.reload(), month.reload()]);
      }}
      footer={
        <PillButton
          block
          icon={PenLine}
          onClick={() => navigate({ to: "/app/kehadiran/koreksi/baru" })}
        >
          {t("cor.new")}
        </PillButton>
      }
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
            <MonthCard list={q.data} days={month.data?.days} />
            <HistoryPanel>
              <MyCorrections list={q.data} />
            </HistoryPanel>
          </>
        )}
      </ScreenBody>
    </Screen>
  );
}

// ── Summary card ──────────────────────────────────────────────────────────

function MonthCard({
  list,
  days,
}: {
  list: CorrectionRequest[];
  days: AttendanceRecord[] | undefined;
}) {
  const { t } = useT();
  const f = useFmt();
  const navigate = useNavigate();
  const key = monthKey(0);
  const mine = list.filter((c) => c.date.startsWith(key));
  // Days still missing a punch that no live correction covers, latest first.
  const open = (days ?? [])
    .filter(
      (r) =>
        needsCorrection(r, day(0)) &&
        !list.some((c) => c.date === r.date && (c.status === "pending" || c.status === "approved")),
    )
    .reverse();
  const first = open[0];
  const last = `${key}-${new Date(Number(key.slice(0, 4)), Number(key.slice(5, 7)), 0).getDate()}`;

  return (
    <PlumCard>
      <div className="px-5 pt-5 pb-4">
        <div className="flex items-center gap-3.5">
          <IllustratedTile name="correction" size={50} />
          <div className="min-w-0 flex-1">
            <p className="text-[14px] leading-[18px] font-semibold text-white/75">
              {t("cor.card.label", { month: f.month(key) })}
            </p>
            <p className="truncate text-[28px] leading-9 font-[750] tracking-[-0.04em] text-white tabular-nums">
              {t("cor.card.count", { n: mine.length })}
            </p>
          </div>
        </div>
        <p className="mt-2 text-[13.5px] leading-[18px] text-white/70">
          {t("cor.card.until", { date: f.dayMonth(last) })}
        </p>
      </div>

      <StateStrip list={mine} />

      {/* The day that still needs fixing, one tap from the form. */}
      {first && (
        <button
          type="button"
          onClick={() =>
            navigate({ to: "/app/kehadiran/koreksi/baru", search: { tanggal: first.date } })
          }
          className="app-press mx-3 mb-3 flex min-h-[60px] w-[calc(100%-24px)] items-center gap-3 rounded-[18px] bg-white px-4 py-2.5 text-left outline-none"
        >
          <span className="h-2 w-2 shrink-0 rounded-full bg-app-warning" />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[15px] leading-5 font-semibold text-app-ink">
              {first.status === "Rejected"
                ? t("cor.card.rejected", {
                    date: f.weekdayShort(first.date) + ", " + f.dayMonth(first.date),
                  })
                : t("cor.card.open", {
                    date: f.weekdayShort(first.date) + ", " + f.dayMonth(first.date),
                    status: statusLabel(t, first.status).toLowerCase(),
                  })}
            </span>
            <span className="block truncate text-[13.5px] text-app-ink-2">
              {open.length > 1 ? t("cor.card.more", { n: open.length - 1 }) : t("cor.card.fix")}
            </span>
          </span>
          <ChevronRight size={20} className="shrink-0 text-app-ink-3" />
        </button>
      )}
    </PlumCard>
  );
}

// ── My corrections ────────────────────────────────────────────────────────

function MyCorrections({ list }: { list: CorrectionRequest[] }) {
  const { t } = useT();
  const f = useFmt();
  if (!list.length)
    return (
      <EmptyState
        icon={PenLine}
        tone="orange"
        title={t("cor.empty")}
        body={t("cor.emptyLine")}
        className="py-8"
      />
    );
  const pending = list.filter((c) => c.status === "pending");
  const byMonth = new Map<string, CorrectionRequest[]>();
  for (const c of list.filter((x) => x.status !== "pending")) {
    const k = c.date.slice(0, 7);
    byMonth.set(k, [...(byMonth.get(k) ?? []), c]);
  }
  return (
    <>
      <p className="text-[16px] font-bold text-app-ink">
        {t("cor.mine")} <span className="font-semibold text-app-ink-3">· {list.length}</span>
      </p>
      {pending.length > 0 && (
        <HistoryGroup title={t("cor.pendingGroup")}>
          {pending.map((c) => (
            <CorrectionRow key={c.id} c={c} />
          ))}
        </HistoryGroup>
      )}
      {[...byMonth].map(([k, rows]) => (
        <HistoryGroup key={k} title={f.month(k)}>
          {rows.map((c) => (
            <CorrectionRow key={c.id} c={c} />
          ))}
        </HistoryGroup>
      ))}
    </>
  );
}

function CorrectionRow({ c }: { c: CorrectionRequest }) {
  const { t } = useT();
  const f = useFmt();
  return (
    <ListRow
      leading={<IllustratedTile name={correctionArt(c.category)} size={40} />}
      title={t(`cor.cat.${c.category}`)}
      subtitle={`${f.weekdayShort(c.date)}, ${f.dayMonth(c.date)} · ${c.clockIn ?? "--:--"}–${c.clockOut ?? "--:--"}`}
      // The group says what is waiting; approved is the quiet default, so a pill only when it went no further.
      meta={
        c.status === "rejected" || c.status === "cancelled" ? (
          <RowStatus pill status={c.status} steps={c.steps} />
        ) : undefined
      }
      to={`/app/kehadiran/koreksi/${c.id}`}
    />
  );
}

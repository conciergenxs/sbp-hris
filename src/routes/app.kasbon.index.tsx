import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { HandCoins, ReceiptText } from "lucide-react";
import { useApi, invalidate } from "@/lib/use-api";
import { useT } from "@/lib/app/i18n";
import { useFmt } from "@/lib/app/format";
import { useMe } from "@/lib/app/session";
import { myCashAdvances, todayYmd, type CashAdvanceRow } from "@/lib/api/app-requests";
import {
  EmptyState,
  Header,
  ListRow,
  PillButton,
  Screen,
  ScreenBody,
  Skeleton,
  SkeletonList,
  StatusPill,
} from "@/components/mobile";
import { IllustratedTile } from "@/components/mobile/illustrated-icons";
import {
  HistoryGroup,
  HistoryPanel,
  LoadError,
  PlumCard,
  RowStatus,
} from "@/components/mobile/requests";
import { DueChip } from "@/components/mobile/requests/cash-advance";
import { caArt, daysFromToday } from "@/components/mobile/requests/cash-advance-util";

export const Route = createFileRoute("/app/kasbon/")({ component: CashAdvances });

const OPEN = ["Pending", "Approved", "Disbursed"];

/**
 * Kasbon, laid out like Pinjaman and Reimburse: what needs settling (or
 * what is still in progress) on the plum card, then my advances below.
 */
function CashAdvances() {
  const me = useMe();
  const { t } = useT();
  const navigate = useNavigate();
  const q = useApi(() => myCashAdvances(me.id), [me.id]);
  return (
    <Screen
      header={<Header large title={t("screen.kasbon")} backTo="/app" />}
      onRefresh={async () => {
        invalidate();
        await q.reload();
      }}
      footer={
        <PillButton block icon={HandCoins} onClick={() => navigate({ to: "/app/kasbon/baru" })}>
          {t("ca.request")}
        </PillButton>
      }
    >
      <ScreenBody>
        {q.error && !q.data ? (
          <LoadError onRetry={q.reload} />
        ) : !q.data ? (
          <>
            <Skeleton className="h-[230px] rounded-app-card" />
            <SkeletonList rows={3} />
          </>
        ) : (
          <>
            <TopCard rows={q.data} />
            <HistoryPanel>
              <MyAdvances rows={q.data} />
            </HistoryPanel>
          </>
        )}
      </ScreenBody>
    </Screen>
  );
}

// ── Summary card ──────────────────────────────────────────────────────────

function TopCard({ rows }: { rows: CashAdvanceRow[] }) {
  const toSettle = rows
    .filter((c) => c.status === "Disbursed")
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate))[0];
  return toSettle ? <SettleCard c={toSettle} /> : <OpenCard rows={rows} />;
}

/** A disbursed advance waiting for receipts: the amount, the deadline, the action. */
function SettleCard({ c }: { c: CashAdvanceRow }) {
  const { t } = useT();
  const f = useFmt();
  const navigate = useNavigate();
  return (
    <PlumCard>
      <div className="px-5 pt-5">
        <div className="flex items-center gap-3.5">
          <IllustratedTile name={caArt(c.category)} size={50} />
          <div className="min-w-0 flex-1">
            <p className="text-[14px] leading-[18px] font-semibold text-white/75">
              {t("ca.heroTitle")}
            </p>
            <p className="truncate text-[28px] leading-9 font-[750] tracking-[-0.04em] text-white tabular-nums">
              {f.money(c.amount)}
            </p>
          </div>
        </div>
        <p className="mt-3 line-clamp-1 text-[14px] leading-5 text-white/80">{c.purpose}</p>
      </div>
      <div className="mx-3 mt-4 flex items-center gap-3 rounded-[18px] bg-white/12 px-4 py-3">
        <DueChip days={daysFromToday(c.dueDate, todayYmd())} />
        <span className="truncate text-[14px] text-white/75">
          {t("ca.dueOn", { date: f.dayMonth(c.dueDate) })}
        </span>
      </div>
      <div className="m-3">
        <button
          type="button"
          onClick={() =>
            navigate({ to: "/app/kasbon/$id/pertanggungjawaban", params: { id: c.id } })
          }
          className="app-press flex h-12 w-full items-center justify-center gap-2 rounded-[16px] bg-white text-[15px] font-semibold text-app-plum outline-none"
        >
          <ReceiptText size={18} strokeWidth={2.2} />
          {t("ca.settle")}
        </button>
      </div>
    </PlumCard>
  );
}

/** Nothing to settle: what is still waiting for approval or transfer. */
function OpenCard({ rows }: { rows: CashAdvanceRow[] }) {
  const { t } = useT();
  const f = useFmt();
  const open = rows.filter((c) => OPEN.includes(c.status));
  return (
    <PlumCard className="px-5 pt-5 pb-5">
      <div className="flex items-center gap-3.5">
        <IllustratedTile name="cashAdvance" size={50} />
        <div className="min-w-0 flex-1">
          <p className="text-[14px] leading-[18px] font-semibold text-white/75">
            {t("ca.openTotal")}
          </p>
          <p className="truncate text-[28px] leading-9 font-[750] tracking-[-0.04em] text-white tabular-nums">
            {f.money(open.reduce((s, c) => s + c.amount, 0))}
          </p>
        </div>
      </div>
      <p className="mt-3 text-[13.5px] leading-5 text-white/80">
        {open.length ? t("ca.openCount", { n: open.length }) : t("ca.noneOpen")}
      </p>
    </PlumCard>
  );
}

// ── My advances ───────────────────────────────────────────────────────────

function MyAdvances({ rows }: { rows: CashAdvanceRow[] }) {
  const { t } = useT();
  if (!rows.length)
    return (
      <EmptyState
        icon={HandCoins}
        tone="amber"
        title={t("ca.emptyTitle")}
        body={t("ca.emptyBody")}
        className="py-8"
      />
    );
  const groups: [string, CashAdvanceRow[]][] = [
    [t("ca.open"), rows.filter((c) => OPEN.includes(c.status))],
    [t("ca.closed"), rows.filter((c) => !OPEN.includes(c.status))],
  ];
  return (
    <>
      <p className="text-[16px] font-bold text-app-ink">
        {t("ca.mine")} <span className="font-semibold text-app-ink-3">· {rows.length}</span>
      </p>
      {groups
        .filter(([, xs]) => xs.length)
        .map(([title, xs]) => (
          <HistoryGroup key={title} title={title}>
            {xs.map((c) => (
              <AdvanceRow key={c.id} c={c} />
            ))}
          </HistoryGroup>
        ))}
    </>
  );
}

function AdvanceRow({ c }: { c: CashAdvanceRow }) {
  const { t } = useT();
  const f = useFmt();
  const pill = "h-6 px-2 text-[12.5px]";
  // Where it stands, short; a settled one needs nothing, its group says so.
  const meta =
    c.status === "Disbursed" ? (
      <StatusPill tone={c.overdue ? "danger" : "pending"} className={pill}>
        {c.overdue
          ? t("ca.row.late", { date: f.dayMonth(c.dueDate) })
          : t("ca.row.settleBy", { date: f.dayMonth(c.dueDate) })}
      </StatusPill>
    ) : c.status === "Approved" ? (
      <StatusPill tone="info" className={pill}>
        {t("ca.row.toTransfer")}
      </StatusPill>
    ) : c.status === "Settled" ? undefined : (
      <RowStatus pill status={c.status} steps={c.steps} />
    );
  return (
    <ListRow
      leading={<IllustratedTile name={caArt(c.category)} size={40} />}
      title={c.purpose}
      subtitle={`${f.money(c.amount)}, ${f.dayMonth(c.useDate)}`}
      metaBelow
      meta={meta}
      to={`/app/kasbon/${c.id}`}
    />
  );
}

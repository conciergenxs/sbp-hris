import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { CalendarRange, TreePalm } from "lucide-react";
import { cn } from "@/lib/app/cn";
import { useApi, invalidate } from "@/lib/use-api";
import { useT } from "@/lib/app/i18n";
import { useFmt } from "@/lib/app/format";
import { useMe } from "@/lib/app/session";
import { leaveOverview, type PolicyUse } from "@/lib/api/app-requests";
import type { AnnualBalance } from "@/lib/api/time";
import {
  EmptyState,
  ListRow,
  PillButton,
  Screen,
  ScreenBody,
  Header,
  SegmentedPills,
  Skeleton,
  SkeletonList,
} from "@/components/mobile";
import { IllustratedTile } from "@/components/mobile/illustrated-icons";
import {
  DelegatedLeaveList,
  HistoryFilters,
  HistoryGroup,
  HistoryPanel,
  inPeriod,
  type Period,
  LoadError,
  Meter,
  PlumCard,
  PlumDot,
  PlumLink,
  RowStatus,
  annualFigures,
  leaveArt,
} from "@/components/mobile/requests";

export const Route = createFileRoute("/app/cuti/")({ component: LeaveOverview });

type Tab = "mine" | "deleg";
type Status = "pending" | "approved" | "rejected" | "cancelled";
type Req = Awaited<ReturnType<typeof leaveOverview>>["requests"][number];

/**
 * Cuti, laid out like Talenta's Time Off: one card with the annual balance
 * and a way into the other balances, then "Pengajuan saya" and "Delegasi"
 * tabs over the request list.
 */
function LeaveOverview() {
  const me = useMe();
  const { t } = useT();
  const navigate = useNavigate();
  const q = useApi(() => leaveOverview(me.id), [me.id]);
  const [tab, setTab] = useState<Tab>("mine");
  return (
    <Screen
      header={<Header large title={t("screen.cuti")} backTo="/app" />}
      onRefresh={async () => {
        invalidate();
        await q.reload();
      }}
      footer={
        <PillButton block icon={TreePalm} onClick={() => navigate({ to: "/app/cuti/baru" })}>
          {t("leave.request")}
        </PillButton>
      }
    >
      <ScreenBody>
        {q.error && !q.data ? (
          <LoadError onRetry={q.reload} />
        ) : !q.data ? (
          <>
            <Skeleton className="h-[210px] rounded-app-card" />
            <Skeleton className="h-12 rounded-full" />
            <SkeletonList rows={3} />
          </>
        ) : (
          <>
            <BalanceCard annual={q.data.annual} others={q.data.others} />
            <HistoryPanel>
              <SegmentedPills
                tone="surface"
                value={tab}
                onChange={setTab}
                options={[
                  { value: "mine", label: t("leave.tabMine") },
                  { value: "deleg", label: t("leave.tabDeleg") },
                ]}
              />
              {tab === "mine" ? (
                <MyRequests requests={q.data.requests} />
              ) : (
                <DelegatedLeaveList flat employeeId={me.id} />
              )}
            </HistoryPanel>
          </>
        )}
      </ScreenBody>
    </Screen>
  );
}

// ── Balance card ──────────────────────────────────────────────────────────

/** The other policies to glance at first, in order; the rest are behind "see all". */
const FEATURED = ["lp-sick", "lp-menstrual", "lp-marriage", "lp-paternity", "lp-bereavement"];

function BalanceCard({ annual, others }: { annual: AnnualBalance; others: PolicyUse[] }) {
  const { t, lang } = useT();
  const f = useFmt();
  const fig = annualFigures(annual);
  const featured = [
    ...FEATURED.map((id) => others.find((u) => u.policy.id === id)).filter(
      (u): u is PolicyUse => !!u,
    ),
    ...others.filter((u) => !FEATURED.includes(u.policy.id)),
  ];
  const short = (u: PolicyUse) => {
    const name = t(`policy.${u.policy.id}`);
    return lang === "id" ? name.replace(/^Cuti /, "") : name.replace(/ leave$/i, "");
  };
  const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
  const low = (s: string) => (lang === "id" ? s.toLowerCase() : s);
  const [a, b] = featured;
  const summary =
    a && b
      ? featured.length > 2
        ? t("leave.othersLine", { a: cap(short(a)), b: low(short(b)), n: featured.length - 2 })
        : t("leave.othersLineTwo", { a: cap(short(a)), b: low(short(b)) })
      : a
        ? cap(short(a))
        : "";

  return (
    <PlumCard>
      <div className="px-5 pt-5 pb-4">
        {!annual.eligible && annual.entitlement === 0 ? (
          <div className="flex items-center gap-3.5">
            <IllustratedTile name="leave" size={50} />
            <div className="min-w-0 flex-1">
              <p className="text-[16px] leading-[22px] font-bold">{t("leave.notEligible")}</p>
              <p className="mt-0.5 text-app-subhead text-white/75">
                {t("leave.eligibleFrom", { date: f.date(annual.eligibleFrom) })}
              </p>
            </div>
          </div>
        ) : (
          <>
            {/* The tile is exactly as tall as the two lines beside it. */}
            <div className="flex items-center gap-3.5">
              <IllustratedTile name="leave" size={50} />
              <div className="min-w-0 flex-1">
                <p className="text-[14px] leading-[18px] font-semibold text-white/75">
                  {t("leave.annualYear", { year: annual.year })}
                </p>
                <p className="flex items-baseline gap-1.5 leading-8">
                  <span
                    className={cn(
                      "text-[28px] font-[750] tracking-[-0.04em] tabular-nums",
                      fig.available < 0 ? "text-[#ffc2cf]" : "text-white",
                    )}
                  >
                    {f.days(fig.available)}
                  </span>
                  <span className="text-[15px] font-semibold text-white/75">
                    {t("leave.canTake")}
                  </span>
                </p>
              </div>
            </div>
            <Meter
              onDark
              used={annual.taken}
              pending={annual.pending}
              total={fig.total}
              className="mt-4"
            />
            <p className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13.5px] text-white/80">
              <span className="flex items-center gap-1.5">
                <PlumDot />
                {t("leave.legendUsed", { n: f.num(annual.taken, 1) })}
              </span>
              {annual.pending > 0 && (
                <span className="flex items-center gap-1.5">
                  <PlumDot hatched />
                  {t("leave.legendPending", { n: f.num(annual.pending, 1) })}
                </span>
              )}
              <span className="text-white/60">
                {t("leave.legendOf", { n: f.num(fig.total, 1) })}
              </span>
            </p>
          </>
        )}
      </div>

      {featured.length > 0 && (
        <PlumLink
          to="/app/cuti/saldo"
          leading={
            <span className="flex shrink-0 -space-x-2.5">
              {featured.slice(0, 3).map((u) => (
                <IllustratedTile
                  key={u.policy.id}
                  name={leaveArt(u.policy.id)}
                  size={32}
                  className="ring-2 ring-[#6a2665]"
                />
              ))}
            </span>
          }
          title={t("leave.othersTitle")}
          subtitle={summary}
        />
      )}
    </PlumCard>
  );
}

// ── My requests ───────────────────────────────────────────────────────────

function MyRequests({ requests }: { requests: Req[] }) {
  const { t } = useT();
  const f = useFmt();
  const months = useMemo(() => new Set(requests.map((r) => r.startDate.slice(0, 7))), [requests]);
  const types = useMemo(() => [...new Set(requests.map((r) => r.policyId))], [requests]);
  const [period, setPeriod] = useState<Period>(null);
  const [type, setType] = useState<string | "all">("all");
  const [status, setStatus] = useState<Status | "all">("all");

  const shown = requests.filter(
    (r) =>
      inPeriod(period, r.startDate) &&
      (type === "all" || r.policyId === type) &&
      (status === "all" || r.status === status),
  );
  const groups = new Map<string, Req[]>();
  for (const r of shown) {
    const k = r.startDate.slice(0, 7);
    groups.set(k, [...(groups.get(k) ?? []), r]);
  }

  if (requests.length === 0)
    return (
      <EmptyState
        icon={CalendarRange}
        tone="blue"
        title={t("leave.emptyTitle")}
        body={t("leave.emptyBody")}
        className="py-8"
      />
    );

  return (
    <>
      <HistoryFilters
        months={months}
        period={period}
        onPeriod={setPeriod}
        typeTitle={t("leave.filterType")}
        types={types.map((p) => ({ value: p, label: t(`policy.${p}`), art: leaveArt(p) }))}
        type={type}
        onType={setType}
        statuses={(["pending", "approved", "rejected", "cancelled"] as const).map((v) => ({
          value: v,
          label: t(`status.${v}`),
        }))}
        status={status}
        onStatus={setStatus}
      />

      {shown.length === 0 ? (
        <p className="px-1 py-8 text-center text-app-callout text-app-ink-2">
          {t("req.filter.none")}
        </p>
      ) : (
        [...groups].map(([month, rows]) => (
          <HistoryGroup key={month} title={f.month(month)}>
            {rows.map((r) => (
              <ListRow
                key={r.id}
                leading={<IllustratedTile name={leaveArt(r.policyId)} size={40} />}
                title={t(`policy.${r.policyId}`)}
                subtitle={`${f.range(r.startDate, r.endDate)}, ${f.days(r.days)}${r.block ? `, ${t("leave.blockShort")}` : ""}`}
                meta={<RowStatus pill status={r.status} steps={r.steps} />}
                to={`/app/cuti/${r.id}`}
              />
            ))}
          </HistoryGroup>
        ))
      )}
    </>
  );
}

import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { CalendarRange, Check, ChevronRight, TreePalm, UserRoundCheck } from "lucide-react";
import { cn } from "@/lib/app/cn";
import { useApi, invalidate } from "@/lib/use-api";
import { useT } from "@/lib/app/i18n";
import { useFmt } from "@/lib/app/format";
import { useMe } from "@/lib/app/session";
import { holdsApprovals, leaveOverview, type PolicyUse } from "@/lib/api/app-requests";
import type { AnnualBalance } from "@/lib/api/time";
import { parseYmd, today } from "@/mocks/dates";
import {
  AppLink,
  BottomSheet,
  Card,
  EmptyState,
  HeroCard,
  IconTile,
  ListGroup,
  ListRow,
  PillButton,
  Screen,
  ScreenBody,
  Header,
  SectionTitle,
  SheetOption,
  Skeleton,
  SkeletonList,
} from "@/components/mobile";
import {
  FilterChips,
  LEAVE_ICON,
  LoadError,
  Meter,
  RowStatus,
  policyFigure,
} from "@/components/mobile/requests";

export const Route = createFileRoute("/app/cuti/")({ component: LeaveOverview });

type Filter = "all" | "pending" | "approved" | "rejected" | "cancelled";

function LeaveOverview() {
  const me = useMe();
  const { t } = useT();
  const navigate = useNavigate();
  const q = useApi(() => leaveOverview(me.id), [me.id]);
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
            <Skeleton className="h-[236px] rounded-app-hero" />
            <div className="grid grid-cols-2 gap-3">
              <Skeleton className="h-[120px] rounded-app-card" />
              <Skeleton className="h-[120px] rounded-app-card" />
            </div>
            <SkeletonList rows={3} />
          </>
        ) : (
          <>
            <AnnualHero annual={q.data.annual} />
            <OtherPolicies items={q.data.others} />
            {holdsApprovals(me.id) && (
              <ListGroup>
                <ListRow
                  icon={UserRoundCheck}
                  tone="blue"
                  title={t("leave.delegated")}
                  subtitle={t("leave.delegatedHint")}
                  to="/app/cuti/delegasi"
                />
              </ListGroup>
            )}
            <History requests={q.data.requests} />
          </>
        )}
      </ScreenBody>
    </Screen>
  );
}

// ── Annual leave hero ─────────────────────────────────────────────────────

function AnnualHero({ annual }: { annual: AnnualBalance }) {
  const { t } = useT();
  const f = useFmt();
  const total = Math.max(annual.entitlement + annual.adjustments, annual.taken + annual.remaining);
  const free = annual.remaining - annual.pending;
  const daysToExpiry = Math.round(
    (parseYmd(annual.expiresOn).getTime() - today().getTime()) / 86_400_000,
  );
  return (
    <HeroCard className="pb-5">
      <div className="flex items-center justify-between">
        <p className="text-[15px] font-semibold text-white/75">
          {t("leave.annualYear", { year: annual.year })}
        </p>
        <AppLink
          to="/app/cuti/saldo"
          className="app-press -mr-1 inline-flex h-9 items-center gap-1 rounded-full bg-white/12 pr-2.5 pl-3.5 text-[14px] font-semibold text-white backdrop-blur-md"
        >
          {t("leave.details")}
          <ChevronRight size={16} strokeWidth={2.4} />
        </AppLink>
      </div>
      {!annual.eligible && annual.entitlement === 0 ? (
        <div className="mt-5">
          <p className="text-app-title2 text-white">{t("leave.notEligible")}</p>
          <p className="mt-1.5 text-app-callout text-white/70">
            {t("leave.eligibleFrom", { date: f.date(annual.eligibleFrom) })}
          </p>
        </div>
      ) : (
        <>
          <p className="mt-4 flex items-baseline gap-2">
            <span className="text-[64px] leading-[60px] font-[750] tracking-[-0.05em] text-white tabular-nums">
              {f.num(annual.remaining, 1)}
            </span>
            <span className="text-[17px] font-semibold text-white/75">{t("leave.daysFree")}</span>
          </p>
          <Meter
            onDark
            used={annual.taken}
            pending={annual.pending}
            total={total}
            className="mt-5"
          />
          <div className="mt-4 grid grid-cols-3 gap-2">
            <HeroStat label={t("leave.taken")} value={f.num(annual.taken, 1)} dot="bg-white" />
            <HeroStat
              label={t("leave.pending")}
              value={f.num(annual.pending, 1)}
              dot="bg-[repeating-linear-gradient(135deg,rgb(255_255_255/0.8)_0_2px,rgb(255_255_255/0.3)_2px_4px)]"
            />
            <HeroStat label={t("leave.entitlement")} value={f.num(total, 1)} dot="bg-white/20" />
          </div>
          <p
            className={cn(
              "mt-4 border-t border-white/12 pt-3.5 text-app-footnote font-medium",
              daysToExpiry <= 60 && free > 0 ? "text-app-amber" : "text-white/65",
            )}
          >
            {daysToExpiry <= 60 && free > 0
              ? t("leave.expiresSoon", { n: free, date: f.dayMonth(annual.expiresOn) })
              : t("leave.expires", { date: f.date(annual.expiresOn) })}
            {annual.carryForwardNext > 0 && daysToExpiry <= 60
              ? ` ${t("leave.carryNext", { n: annual.carryForwardNext })}`
              : ""}
          </p>
        </>
      )}
    </HeroCard>
  );
}

function HeroStat({ label, value, dot }: { label: string; value: string; dot: string }) {
  return (
    <div>
      <p className="flex items-center gap-1.5 text-[13px] font-medium text-white/65">
        <span className={cn("h-2 w-2 rounded-full", dot)} />
        {label}
      </p>
      <p className="mt-0.5 pl-3.5 text-[18px] font-bold tracking-[-0.02em] text-white tabular-nums">
        {value}
      </p>
    </div>
  );
}

// ── Other policies ────────────────────────────────────────────────────────

const FEATURED = [
  "lp-sick",
  "lp-menstrual",
  "lp-marriage",
  "lp-bereavement",
  "lp-paternity",
  "lp-unpaid",
];

function OtherPolicies({ items }: { items: PolicyUse[] }) {
  const { t } = useT();
  const f = useFmt();
  const shown = FEATURED.map((id) => items.find((u) => u.policy.id === id))
    .filter((u): u is PolicyUse => !!u)
    .slice(0, 4);
  return (
    <section>
      <SectionTitle
        title={t("leave.otherTypes")}
        action={t("common.seeAll")}
        to="/app/cuti/saldo"
      />
      <div className="grid grid-cols-2 gap-3">
        {shown.map((u) => {
          const fig = policyFigure(u, t, f);
          return (
            <Card
              key={u.policy.id}
              to={`/app/cuti/baru?policy=${u.policy.id}`}
              className="flex min-h-[124px] flex-col p-4"
            >
              <IconTile icon={LEAVE_ICON[u.policy.id] ?? TreePalm} tone="blue" size="sm" />
              <p className="mt-3 line-clamp-2 text-[15px] leading-5 font-semibold text-app-ink">
                {t(`policy.${u.policy.id}`)}
              </p>
              <p className="mt-auto flex items-baseline gap-1 pt-2">
                <span className="text-[24px] leading-7 font-[750] tracking-[-0.03em] text-app-ink tabular-nums">
                  {fig.value}
                </span>
                <span className="text-[14px] font-semibold text-app-ink-2">{fig.unit}</span>
              </p>
              <p className="text-app-footnote text-app-ink-3">{fig.caption}</p>
            </Card>
          );
        })}
      </div>
    </section>
  );
}

// ── History ───────────────────────────────────────────────────────────────

type Req = Awaited<ReturnType<typeof leaveOverview>>["requests"][number];

function History({ requests }: { requests: Req[] }) {
  const { t } = useT();
  const f = useFmt();
  const navigate = useNavigate();
  const [filter, setFilter] = useState<Filter>("all");
  const years = useMemo(
    () => [...new Set(requests.map((r) => Number(r.startDate.slice(0, 4))))].sort((a, b) => b - a),
    [requests],
  );
  const [year, setYear] = useState<number | null>(null);
  const [yearOpen, setYearOpen] = useState(false);
  const y = year ?? years[0] ?? today().getFullYear();

  const inYear = requests.filter((r) => r.startDate.startsWith(String(y)));
  const count = (s: Filter) =>
    s === "all" ? inYear.length : inYear.filter((r) => r.status === s).length;
  const shown = filter === "all" ? inYear : inYear.filter((r) => r.status === filter);
  const groups = new Map<string, Req[]>();
  for (const r of shown) {
    const k = r.startDate.slice(0, 7);
    groups.set(k, [...(groups.get(k) ?? []), r]);
  }

  return (
    <section className="flex flex-col gap-3">
      <SectionTitle
        title={t("leave.history")}
        action={years.length > 1 ? String(y) : undefined}
        onAction={() => setYearOpen(true)}
        className="mb-0"
      />
      {requests.length === 0 ? (
        <Card>
          <EmptyState
            icon={CalendarRange}
            tone="blue"
            title={t("leave.emptyTitle")}
            body={t("leave.emptyBody")}
            className="py-4"
            action={
              <PillButton
                size="md"
                variant="secondary"
                onClick={() => navigate({ to: "/app/cuti/baru" })}
              >
                {t("leave.request")}
              </PillButton>
            }
          />
        </Card>
      ) : (
        <>
          <FilterChips
            value={filter}
            onChange={setFilter}
            options={(["all", "pending", "approved", "rejected", "cancelled"] as Filter[]).map(
              (v) => ({
                value: v,
                label: t(v === "all" ? "req.filter.all" : `status.${v}`),
                count: v === "all" ? undefined : count(v),
              }),
            )}
          />
          {shown.length === 0 ? (
            <p className="px-1 py-8 text-center text-app-callout text-app-ink-2">
              {t("req.filter.none")}
            </p>
          ) : (
            [...groups].map(([month, rows]) => (
              <ListGroup key={month} title={<span className="text-[15px]">{f.month(month)}</span>}>
                {rows.map((r) => (
                  <ListRow
                    key={r.id}
                    icon={LEAVE_ICON[r.policyId] ?? TreePalm}
                    tone="blue"
                    title={t(`policy.${r.policyId}`)}
                    subtitle={`${f.range(r.startDate, r.endDate)}, ${f.days(r.days)}${r.block ? `, ${t("leave.blockShort")}` : ""}`}
                    meta={<RowStatus status={r.status} steps={r.steps} />}
                    to={`/app/cuti/${r.id}`}
                  />
                ))}
              </ListGroup>
            ))
          )}
        </>
      )}
      <BottomSheet open={yearOpen} onOpenChange={setYearOpen} title={t("req.filter.year")}>
        <div className="-mx-2 flex flex-col gap-0.5">
          {years.map((yy) => (
            <SheetOption
              key={yy}
              title={String(yy)}
              selected={yy === y}
              onClick={() => {
                setYear(yy);
                setYearOpen(false);
              }}
              trailing={
                yy === y ? (
                  <Check size={22} strokeWidth={2.6} className="shrink-0 text-app-plum" />
                ) : null
              }
            />
          ))}
        </div>
      </BottomSheet>
    </section>
  );
}

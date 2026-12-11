import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { ChevronDown, ChevronRight } from "lucide-react";
import { cn } from "@/lib/app/cn";
import { useApi, invalidate } from "@/lib/use-api";
import { useT } from "@/lib/app/i18n";
import { useFmt } from "@/lib/app/format";
import { useMe } from "@/lib/app/session";
import { leaveOverview, type PolicyUse } from "@/lib/api/app-requests";
import type { AnnualBalance } from "@/lib/api/time";
import { parseYmd } from "@/mocks/dates";
import {
  AppLink,
  Header,
  Screen,
  ScreenBody,
  SegmentedPills,
  Skeleton,
  SkeletonList,
  pillButtonClass,
} from "@/components/mobile";
import { IllustratedTile } from "@/components/mobile/illustrated-icons";
import {
  HistoryGroup,
  HistoryPanel,
  LoadError,
  Meter,
  PlumCard,
  CARRY_MAX,
  annualFigures,
  leaveArt,
  policyFigure,
} from "@/components/mobile/requests";

export const Route = createFileRoute("/app/cuti/saldo")({ component: Balances });

type Tab = "types" | "ledger";

function Balances() {
  const me = useMe();
  const { t } = useT();
  const q = useApi(() => leaveOverview(me.id), [me.id]);
  const [tab, setTab] = useState<Tab>("types");
  return (
    <Screen
      header={<Header large title={t("screen.cuti.saldo")} backTo="/app/cuti" />}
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
            <Skeleton className="h-[260px] rounded-app-card" />
            <Skeleton className="h-12 rounded-full" />
            <SkeletonList rows={5} />
          </>
        ) : (
          <>
            <Annual annual={q.data.annual} />
            <HistoryPanel noFooter>
              <SegmentedPills
                tone="surface"
                value={tab}
                onChange={setTab}
                options={[
                  { value: "types", label: t("leave.saldo.tabTypes") },
                  { value: "ledger", label: t("leave.saldo.ledger") },
                ]}
              />
              {tab === "types" ? (
                <div className="flex flex-col gap-3">
                  {q.data.others.map((u) => (
                    <PolicyCard key={u.policy.id} u={u} />
                  ))}
                </div>
              ) : (
                <Ledger annual={q.data.annual} employeeId={me.id} />
              )}
            </HistoryPanel>
          </>
        )}
      </ScreenBody>
    </Screen>
  );
}

/** The annual balance: what's left, the split, and when it runs out. */
function Annual({ annual }: { annual: AnnualBalance }) {
  const { t } = useT();
  const f = useFmt();
  const fig = annualFigures(annual);
  const facts: [string, string, boolean?][] = [
    [t("leave.saldo.validUntil"), f.date(annual.expiresOn)],
    [
      t("leave.saldo.carryTo", { year: annual.year + 1 }),
      t("leave.saldo.carryMax", { n: CARRY_MAX }),
    ],
    ...(fig.expiring > 0
      ? ([
          [
            t("leave.saldo.expiring", { date: f.dayMonth(annual.expiresOn) }),
            f.days(fig.expiring),
            true,
          ],
        ] as [string, string, boolean][])
      : []),
  ];
  return (
    <PlumCard>
      <div className="px-5 pt-5 pb-4">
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
              <span className="text-[15px] font-semibold text-white/75">{t("leave.canTake")}</span>
            </p>
          </div>
        </div>
        <Meter
          onDark
          className="mt-4"
          used={annual.taken}
          pending={annual.pending}
          total={fig.total}
        />
        <dl className="mt-4 grid grid-cols-3 gap-x-3">
          {[
            [t("leave.saldo.limit"), annual.entitlement + annual.adjustments],
            [t("leave.saldo.used"), annual.taken],
            [t("leave.saldo.pending"), annual.pending],
          ].map(([k, v]) => (
            <div key={k as string}>
              <dt className="text-app-footnote text-white/70">{k}</dt>
              <dd className="text-[17px] font-bold text-white tabular-nums">
                {f.days(v as number)}
              </dd>
            </div>
          ))}
        </dl>
      </div>
      <dl className="mx-3 mb-3 rounded-[18px] bg-white/12 px-4 py-2">
        {facts.map(([k, v, warn]) => (
          <div key={k} className="flex items-center justify-between gap-4 py-1.5">
            <dt className={cn("text-app-subhead", warn ? "text-[#ffd98a]" : "text-white/75")}>
              {k}
            </dt>
            <dd
              className={cn(
                "text-app-subhead font-semibold tabular-nums",
                warn ? "text-[#ffd98a]" : "text-white",
              )}
            >
              {v}
            </dd>
          </div>
        ))}
      </dl>
    </PlumCard>
  );
}

/**
 * Every change to the annual balance this year, newest first, grouped by
 * month. Each row says what happened and what the balance became; leave
 * taken opens its detail.
 */
function Ledger({ annual, employeeId }: { annual: AnnualBalance; employeeId: string }) {
  const { t } = useT();
  const f = useFmt();
  // Running balance in date order (stable for same-day entries), then newest first.
  let bal = 0;
  const rows = annual.ledger
    .map((l, i) => ({ l, i }))
    .sort((a, b) => a.l.date.localeCompare(b.l.date) || a.i - b.i)
    .map(({ l }) => ({ ...l, after: (bal += l.days) }))
    .reverse();
  if (rows.length === 0)
    return (
      <p className="px-1 py-8 text-center text-app-callout text-app-ink-2">
        {t("leave.saldo.ledgerEmpty")}
      </p>
    );
  const groups = new Map<string, typeof rows>();
  for (const r of rows) {
    const k = r.date.slice(0, 7);
    groups.set(k, [...(groups.get(k) ?? []), r]);
  }
  const label = (src: string) =>
    t(`leave.saldo.src.${src}`, {
      year: src === "Carry forward" ? annual.year - 1 : annual.year,
    });

  return (
    <>
      {[...groups].map(([month, list]) => (
        <HistoryGroup key={month} title={f.month(month)}>
          {list.map((l, i) => {
            const to =
              l.source === "Time off request" && l.days < 0
                ? `/app/cuti/${l.ref ?? `archived-${employeeId}-${l.date}`}`
                : undefined;
            const d = parseYmd(l.date);
            const body = (
              <>
                <span className="flex h-11 w-11 shrink-0 flex-col items-center justify-center rounded-[12px] bg-app-sunken leading-none">
                  <span className="text-[16px] font-bold text-app-ink tabular-nums">
                    {d.getDate()}
                  </span>
                  <span className="mt-0.5 text-[11px] font-semibold text-app-ink-2 uppercase">
                    {f.monthsShort[d.getMonth()]}
                  </span>
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15.5px] leading-[22px] font-semibold text-app-ink">
                    {label(l.source)}
                  </span>
                  <span className="block text-app-subhead text-app-ink-2 tabular-nums">
                    {t("leave.saldo.after", { n: f.days(l.after) })}
                  </span>
                </span>
                <span
                  className={cn(
                    "shrink-0 text-[16px] font-bold tabular-nums",
                    l.days > 0 ? "text-app-success" : "text-app-ink",
                  )}
                >
                  {l.days > 0 ? "+" : l.days < 0 ? "−" : ""}
                  {f.num(Math.abs(l.days), 1)}
                </span>
                {/* Same width with or without the chevron, so the amounts line up. */}
                <span className="-mr-1 flex w-[18px] shrink-0 justify-center">
                  {to && <ChevronRight size={18} strokeWidth={2.2} className="text-app-ink-3" />}
                </span>
              </>
            );
            const cls =
              "relative flex min-h-[64px] w-full items-center gap-3.5 px-4 py-2.5 text-left outline-none";
            return to ? (
              <AppLink key={`${l.date}-${i}`} to={to} className={cn(cls, "app-press-row")}>
                {body}
              </AppLink>
            ) : (
              <div key={`${l.date}-${i}`} className={cls}>
                {body}
              </div>
            );
          })}
        </HistoryGroup>
      ))}
    </>
  );
}

function basis(s: string, lang: string) {
  return lang === "id" ? s.replace("art.", "Pasal") : s;
}

function PolicyCard({ u }: { u: PolicyUse }) {
  const { t, lang } = useT();
  const f = useFmt();
  const [open, setOpen] = useState(false);
  const p = u.policy;
  const fig = policyFigure(u, t, f);
  const limit =
    p.entitlement === null
      ? t("leave.saldo.noLimit")
      : p.period === "month"
        ? t("leave.saldo.perMonth", { n: p.entitlement })
        : p.period === "event"
          ? t("leave.saldo.perEvent", { n: p.entitlement })
          : p.period === "employment"
            ? t("leave.saldo.perJob", { n: p.entitlement })
            : f.days(p.entitlement);
  const rows: [string, string][] = [
    [t("leave.saldo.limit"), limit],
    [t("leave.saldo.used"), f.days(u.used)],
    ...(u.pending ? ([[t("leave.saldo.pending"), f.days(u.pending)]] as [string, string][]) : []),
    [
      t("leave.saldo.counts"),
      p.countBy === "calendar" ? t("leave.saldo.calendar") : t("leave.saldo.workdays"),
    ],
    [
      t("leave.saldo.doc"),
      p.attachment === "required"
        ? t("leave.saldo.docRequired")
        : p.attachment === "over-1-day"
          ? t("leave.saldo.docOver1")
          : t("leave.saldo.docOptional"),
    ],
    [t("leave.saldo.halfDay"), p.halfDay ? t("leave.saldo.yes") : t("leave.saldo.no")],
    ...(p.maxPerRequest
      ? ([[t("leave.saldo.maxPer"), f.days(p.maxPerRequest)]] as [string, string][])
      : []),
    [t("leave.saldo.paid"), p.paid ? t("leave.saldo.yes") : t("leave.saldo.unpaid")],
    [t("leave.saldo.basis"), basis(p.basis, lang)],
  ];
  return (
    <div className="overflow-hidden rounded-app-card bg-app-surface shadow-app-card">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="app-press-row flex min-h-[72px] w-full items-center gap-3.5 px-4 py-3 text-left outline-none"
      >
        <IllustratedTile name={leaveArt(p.id)} size={42} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[16px] font-semibold text-app-ink">
            {t(`policy.${p.id}`)}
          </span>
          <span className="block text-app-subhead text-app-ink-2">{fig.caption}</span>
        </span>
        <span className="text-right">
          <span className="text-[20px] font-[750] tracking-[-0.02em] text-app-ink tabular-nums">
            {fig.value}
          </span>{" "}
          <span className="text-[14px] font-semibold text-app-ink-2">{fig.unit}</span>
        </span>
        <ChevronDown
          size={18}
          className={cn(
            "shrink-0 text-app-ink-3 transition-transform duration-300 ease-app-spring",
            open && "rotate-180",
          )}
        />
      </button>
      <div
        className={cn(
          "grid transition-[grid-template-rows] duration-300 ease-app-spring",
          open ? "grid-rows-[1fr]" : "grid-rows-[0fr]",
        )}
      >
        <div className="overflow-hidden">
          <div className="border-t border-app-line px-4 pt-3.5 pb-4">
            <p className="text-app-subhead text-app-ink-2">{t(`leave.desc.${p.id}`)}</p>
            <dl className="mt-3 flex flex-col">
              {rows.map(([k, v]) => (
                <div key={k} className="flex justify-between gap-4 py-1.5">
                  <dt className="text-app-subhead text-app-ink-2">{k}</dt>
                  <dd className="text-right text-app-subhead font-semibold text-app-ink">{v}</dd>
                </div>
              ))}
            </dl>
            <AppLink
              to={`/app/cuti/baru?policy=${p.id}`}
              className={pillButtonClass({
                variant: "secondary",
                size: "md",
                block: true,
                className: "mt-4",
              })}
            >
              {t("leave.saldo.requestThis", { name: t(`policy.${p.id}`).toLowerCase() })}
            </AppLink>
          </div>
        </div>
      </div>
    </div>
  );
}

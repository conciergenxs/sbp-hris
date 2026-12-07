import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { ChevronDown, Minus, Plus, TreePalm } from "lucide-react";
import { cn } from "@/lib/app/cn";
import { useApi, invalidate } from "@/lib/use-api";
import { useT } from "@/lib/app/i18n";
import { useFmt } from "@/lib/app/format";
import { useMe } from "@/lib/app/session";
import { leaveOverview, type PolicyUse } from "@/lib/api/app-requests";
import type { AnnualBalance } from "@/lib/api/time";
import {
  AppLink,
  Header,
  IconTile,
  Screen,
  ScreenBody,
  SectionTitle,
  Skeleton,
  SkeletonList,
  pillButtonClass,
} from "@/components/mobile";
import { LEAVE_ICON, LoadError, Meter, policyFigure } from "@/components/mobile/requests";

export const Route = createFileRoute("/app/cuti/saldo")({ component: Balances });

function Balances() {
  const me = useMe();
  const { t } = useT();
  const q = useApi(() => leaveOverview(me.id), [me.id]);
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
            <Skeleton className="h-[300px] rounded-app-card" />
            <SkeletonList rows={5} />
          </>
        ) : (
          <>
            <Annual annual={q.data.annual} />
            <section>
              <SectionTitle title={t("leave.saldo.others")} />
              <div className="flex flex-col gap-3">
                {q.data.others.map((u) => (
                  <PolicyCard key={u.policy.id} u={u} />
                ))}
              </div>
            </section>
          </>
        )}
      </ScreenBody>
    </Screen>
  );
}

function Annual({ annual }: { annual: AnnualBalance }) {
  const { t, lang } = useT();
  const f = useFmt();
  const [all, setAll] = useState(false);
  const total = Math.max(annual.entitlement + annual.adjustments, annual.taken + annual.remaining);
  const ledger = [...annual.ledger].reverse();
  const shown = all ? ledger : ledger.slice(0, 5);
  const label = (src: string) =>
    t(`leave.saldo.src.${src}`, {
      year: src === "Carry forward" ? annual.year - 1 : annual.year,
    });
  return (
    <>
      <section className="rounded-app-card bg-app-surface p-5 shadow-app-card">
        <div className="flex items-center gap-3">
          <IconTile icon={TreePalm} tone="blue" size="lg" />
          <div className="min-w-0 flex-1">
            <p className="text-app-headline text-app-ink">{t("leave.saldo.annual")}</p>
            <p className="text-app-subhead text-app-ink-2">{annual.year}</p>
          </div>
        </div>
        <p className="mt-5 flex items-baseline gap-2">
          <span className="text-app-display tracking-[-0.045em] text-app-ink tabular-nums">
            {f.num(annual.remaining, 1)}
          </span>
          <span className="text-[16px] font-semibold text-app-ink-2">{t("leave.saldo.left")}</span>
        </p>
        <Meter
          className="mt-4"
          used={annual.taken}
          pending={annual.pending}
          total={total}
          tone="blue"
        />
        <dl className="mt-5 grid grid-cols-3 gap-x-3 gap-y-3.5">
          {[
            [t("leave.saldo.limit"), annual.entitlement + annual.adjustments],
            [t("leave.saldo.used"), annual.taken],
            [t("leave.saldo.pending"), annual.pending],
          ].map(([k, v]) => (
            <div key={k as string}>
              <dt className="text-app-footnote text-app-ink-2">{k}</dt>
              <dd className="text-[17px] font-bold text-app-ink tabular-nums">
                {f.days(v as number)}
              </dd>
            </div>
          ))}
        </dl>
        {annual.carriedOver > 0 && (
          <p className="mt-4 rounded-[14px] bg-app-sunken px-3.5 py-2.5 text-app-footnote text-app-ink-2">
            {t("leave.saldo.carriedLine", {
              n: annual.carriedOver,
              used: annual.carryUsed,
              year: annual.year - 1,
            })}
          </p>
        )}
        <div className="mt-5 flex flex-col gap-2 border-t border-app-line pt-4 text-app-subhead text-app-ink-2">
          <p>{t("leave.saldo.accrual")}</p>
          <p>{t("leave.saldo.carryRule")}</p>
          <p>{t("leave.saldo.expiryRule")}</p>
          <p className="text-app-footnote text-app-ink-3">
            {t("leave.saldo.basis")}: {basis("UU 13/2003 art. 79(3)", lang)}
          </p>
        </div>
      </section>

      {ledger.length > 0 && (
        <section>
          <SectionTitle
            title={t("leave.saldo.ledger")}
            action={ledger.length > 5 ? (all ? undefined : t("common.seeAll")) : undefined}
            onAction={() => setAll(true)}
          />
          <ol className="overflow-hidden rounded-app-card bg-app-surface shadow-app-card [&>li+li]:border-t [&>li+li]:border-app-line">
            {shown.map((l, i) => (
              <li
                key={`${l.date}-${i}`}
                className="flex min-h-[60px] items-center gap-3.5 px-4 py-2.5"
              >
                <span
                  className={cn(
                    "flex h-9 w-9 shrink-0 items-center justify-center rounded-full",
                    l.days >= 0
                      ? "bg-app-success-tint text-app-success"
                      : "bg-app-sunken text-app-ink-2",
                  )}
                >
                  {l.days >= 0 ? (
                    <Plus size={17} strokeWidth={2.4} />
                  ) : (
                    <Minus size={17} strokeWidth={2.4} />
                  )}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[15px] font-semibold text-app-ink">
                    {label(l.source)}
                  </p>
                  <p className="text-app-footnote text-app-ink-2">{f.date(l.date)}</p>
                </div>
                <span
                  className={cn(
                    "text-[16px] font-bold tabular-nums",
                    l.days >= 0 ? "text-app-success" : "text-app-ink",
                  )}
                >
                  {l.days > 0 ? "+" : l.days < 0 ? "−" : ""}
                  {f.num(Math.abs(l.days), 1)}
                </span>
              </li>
            ))}
          </ol>
        </section>
      )}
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
        <IconTile icon={LEAVE_ICON[p.id] ?? TreePalm} tone="blue" />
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

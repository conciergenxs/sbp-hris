import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/app/cn";
import { useApi, invalidate } from "@/lib/use-api";
import { useT } from "@/lib/app/i18n";
import { useFmt } from "@/lib/app/format";
import { useMe } from "@/lib/app/session";
import {
  benefitBalances,
  reimbursementPolicies,
  type BenefitBalance,
} from "@/lib/api/app-requests";
import {
  AppLink,
  Header,
  Screen,
  ScreenBody,
  Skeleton,
  SkeletonList,
  pillButtonClass,
} from "@/components/mobile";
import { IllustratedTile } from "@/components/mobile/illustrated-icons";
import {
  HistoryPanel,
  LoadError,
  Meter,
  ReimburseBalanceCard,
  benefitArt,
} from "@/components/mobile/requests";

export const Route = createFileRoute("/app/reimburse/saldo")({ component: BenefitBalances });

/** Every benefit I can claim, with what's left; open one for its rules. */
function BenefitBalances() {
  const me = useMe();
  const { t } = useT();
  const q = useApi(() => benefitBalances(me.id), [me.id]);
  return (
    <Screen
      header={<Header large title={t("screen.reimburse.saldo")} backTo="/app/reimburse" />}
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
            <Skeleton className="h-[170px] rounded-app-card" />
            <SkeletonList rows={5} />
          </>
        ) : (
          <>
            <ReimburseBalanceCard link={false} balances={q.data} />
            <HistoryPanel noFooter className="gap-3">
              {q.data.map((b) => (
                <BenefitCard key={b.policyId} b={b} />
              ))}
            </HistoryPanel>
          </>
        )}
      </ScreenBody>
    </Screen>
  );
}

function BenefitCard({ b }: { b: BenefitBalance }) {
  const { t } = useT();
  const f = useFmt();
  const [open, setOpen] = useState(false);
  const p = reimbursementPolicies.find((x) => x.id === b.policyId);
  const name = t(`policy.${b.policyId}`);
  const rows: [string, string][] = [
    [t("re.limitYear"), b.limit === null ? t("re.noLimit") : f.money(b.limit)],
    [t("re.used"), f.money(b.used)],
    ...(b.pending ? ([[t("re.waiting"), f.money(b.pending)]] as [string, string][]) : []),
    ...(b.maxPerRequest
      ? ([[t("re.maxPerClaim"), f.money(b.maxPerRequest)]] as [string, string][])
      : []),
    [t("re.familyOk"), b.family ? t("re.yes") : t("re.no")],
    [
      t("re.receiptRule"),
      p?.requiresReceipt === false ? t("re.receiptOptional") : t("re.receiptRequired"),
    ],
    [t("re.paidBy"), t("re.paidByPayroll")],
    ...(p ? ([[t("re.taxable"), p.taxable ? t("re.yes") : t("re.no")]] as [string, string][]) : []),
  ];
  return (
    <div className="overflow-hidden rounded-app-card bg-app-surface shadow-app-card">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="app-press-row flex min-h-[72px] w-full items-center gap-3.5 px-4 py-3 text-left outline-none"
      >
        <IllustratedTile name={benefitArt(b.policyId)} size={42} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[16px] font-semibold text-app-ink">{name}</span>
          <span className="block truncate text-app-subhead text-app-ink-2">
            {b.limit === null
              ? t("re.noLimitHint")
              : t("re.leftOf", { limit: f.moneyShort(b.limit) })}
          </span>
        </span>
        {b.remaining !== null && (
          <span className="shrink-0 text-[17px] font-[750] tracking-[-0.02em] text-app-ink tabular-nums">
            {f.moneyShort(b.remaining)}
          </span>
        )}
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
            <p className="text-app-subhead text-app-ink-2">{t(`re.desc.${b.policyId}`)}</p>
            {b.limit !== null && (
              <Meter className="mt-3.5" used={b.used} pending={b.pending} total={b.limit} />
            )}
            <dl className="mt-3 flex flex-col">
              {rows.map(([k, v]) => (
                <div key={k} className="flex justify-between gap-4 py-1.5">
                  <dt className="text-app-subhead text-app-ink-2">{k}</dt>
                  <dd className="text-right text-app-subhead font-semibold text-app-ink">{v}</dd>
                </div>
              ))}
            </dl>
            <AppLink
              to={`/app/reimburse/baru?policy=${b.policyId}`}
              className={pillButtonClass({
                variant: "secondary",
                size: "md",
                block: true,
                className: "mt-4",
              })}
            >
              {t("re.requestThis", { name: name.toLowerCase() })}
            </AppLink>
          </div>
        </div>
      </div>
    </div>
  );
}

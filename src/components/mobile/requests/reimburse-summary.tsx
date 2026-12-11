import { useT } from "@/lib/app/i18n";
import { useFmt } from "@/lib/app/format";
import { appNow } from "@/lib/app/clock";
import type { BenefitBalance } from "@/lib/api/app-requests";
import { IllustratedTile } from "@/components/mobile/illustrated-icons";
import { Meter, PlumCard, PlumDot, PlumLink } from "@/components/mobile/requests/parts";
import { benefitArt } from "@/components/mobile/requests/meta";

/**
 * The plum summary of all capped benefits: what's left this year, used and
 * waiting, and (on Reimburse) the way into each benefit's balance.
 */
export function ReimburseBalanceCard({
  balances,
  link = true,
}: {
  balances: BenefitBalance[];
  link?: boolean;
}) {
  const { t, lang } = useT();
  const f = useFmt();
  const capped = balances.filter((b) => b.limit !== null);
  const left = capped.reduce((s, b) => s + (b.remaining ?? 0), 0);
  const limit = capped.reduce((s, b) => s + (b.limit ?? 0), 0);
  const used = capped.reduce((s, b) => s + b.used, 0);
  const pending = capped.reduce((s, b) => s + b.pending, 0);
  const year = appNow().getFullYear();
  const low = (s: string) => (lang === "id" ? s.toLowerCase() : s);
  const [a, b] = balances.map((x) => t(`policy.${x.policyId}`));
  const summary =
    a && b
      ? balances.length > 2
        ? t("re.othersLine", { a, b: low(b), n: balances.length - 2 })
        : t("re.othersLineTwo", { a, b: low(b) })
      : (a ?? "");

  return (
    <PlumCard>
      <div className="px-5 pt-5 pb-4">
        <div className="flex items-center gap-3.5">
          <IllustratedTile name="reimburse" size={50} />
          <div className="min-w-0 flex-1">
            <p className="text-[14px] leading-[18px] font-semibold text-white/75">
              {t("re.balanceYear", { year })}
            </p>
            <p className="flex items-baseline gap-1.5 leading-8">
              <span className="truncate text-[26px] font-[750] tracking-[-0.04em] text-white tabular-nums">
                {f.money(left)}
              </span>
              <span className="shrink-0 text-[15px] font-semibold text-white/75">
                {t("re.left")}
              </span>
            </p>
          </div>
        </div>
        <Meter onDark used={used} pending={pending} total={limit} className="mt-4" />
        <p className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13.5px] text-white/80">
          <span className="flex items-center gap-1.5">
            <PlumDot />
            {t("re.legendUsed", { n: f.moneyShort(used) })}
          </span>
          {pending > 0 && (
            <span className="flex items-center gap-1.5">
              <PlumDot hatched />
              {t("re.legendPending", { n: f.moneyShort(pending) })}
            </span>
          )}
          <span className="text-white/60">{t("re.legendOf", { n: f.moneyShort(limit) })}</span>
        </p>
      </div>

      {link && balances.length > 0 && (
        <PlumLink
          to="/app/reimburse/saldo"
          leading={
            <span className="flex shrink-0 -space-x-2.5">
              {balances.slice(0, 3).map((x) => (
                <IllustratedTile
                  key={x.policyId}
                  name={benefitArt(x.policyId)}
                  size={32}
                  className="ring-2 ring-[#6a2665]"
                />
              ))}
            </span>
          }
          title={t("re.perBenefit")}
          subtitle={summary}
        />
      )}
    </PlumCard>
  );
}

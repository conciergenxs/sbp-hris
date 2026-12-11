import { createFileRoute } from "@tanstack/react-router";
import { ExternalLink, FileText, Info } from "lucide-react";
import { useT } from "@/lib/app/i18n";
import { useFmt } from "@/lib/app/format";
import { useMe } from "@/lib/app/session";
import { useApi } from "@/lib/use-api";
import { myTaxSlips, type TaxSlip } from "@/lib/api/app-account";
import {
  EmptyState,
  Header,
  ListRow,
  Screen,
  ScreenBody,
  Skeleton,
  SkeletonList,
} from "@/components/mobile";
import { IllustratedTile } from "@/components/mobile/illustrated-icons";
import { PayslipGate } from "@/components/mobile/account/payslip-lock";
import { useDocViewer } from "@/components/mobile/doc-context";
import { AmountLine } from "@/components/mobile/account/bits";
import {
  HistoryGroup,
  HistoryPanel,
  LoadError,
  Note,
  PlumCard,
} from "@/components/mobile/requests";

export const Route = createFileRoute("/app/slip-gaji/pajak")({
  component: () => (
    <PayslipGate backTo="/app/slip-gaji">
      <TaxSlips />
    </PayslipGate>
  ),
});

/**
 * Bukti potong 1721-A1: the latest issued year on the plum card, its
 * figures and the other years on the panel, then where to file the SPT.
 */
function TaxSlips() {
  const me = useMe();
  const { t } = useT();
  const q = useApi(() => myTaxSlips(me.id), [me.id]);
  const slips = q.data ?? [];
  const latest = slips.find((s) => s.issued);
  // The card shows the latest issued year, or the running year when none is.
  const others = latest ? slips.filter((s) => s !== latest) : slips.slice(1);
  return (
    <Screen
      header={
        <Header
          title={t("screen.slip-gaji.pajak")}
          subtitle={t("tax.subtitle")}
          large
          backTo="/app/slip-gaji"
        />
      }
    >
      <ScreenBody>
        {q.error && !q.data ? (
          <LoadError onRetry={q.reload} />
        ) : !q.data ? (
          <>
            <Skeleton className="h-[260px] rounded-app-card" />
            <SkeletonList rows={3} />
          </>
        ) : !slips.length ? (
          <EmptyState
            icon={FileText}
            tone="magenta"
            title={t("tax.emptyTitle")}
            body={t("tax.emptyBody")}
          />
        ) : (
          <>
            {latest ? <IssuedCard s={latest} /> : <UpcomingCard s={slips[0]!} />}
            <HistoryPanel noFooter>
              {latest && <Figures s={latest} />}
              {others.length > 0 && (
                <HistoryGroup title={t("tax.otherYears")}>
                  {others.map((s) => (
                    <YearRow key={s.year} s={s} />
                  ))}
                </HistoryGroup>
              )}
              <Note icon={Info}>
                {t("tax.spt")}
                <a
                  href="https://djponline.pajak.go.id"
                  target="_blank"
                  rel="noreferrer"
                  className="mt-1 flex items-center gap-1 font-semibold text-app-magenta"
                >
                  djponline.pajak.go.id
                  <ExternalLink size={14} />
                </a>
              </Note>
            </HistoryPanel>
          </>
        )}
      </ScreenBody>
    </Screen>
  );
}

function useOpenA1() {
  const { t } = useT();
  const open = useDocViewer();
  return (s: TaxSlip) =>
    open({
      path: s.pdfPath!,
      title: t("tax.pdfTitle", { year: s.year }),
      meta: s.companyName,
      fileName: `1721-A1-${s.year}.pdf`,
    });
}

function IssuedCard({ s }: { s: TaxSlip }) {
  const { t } = useT();
  const f = useFmt();
  const openA1 = useOpenA1();
  const a = s.a1!;
  const month = (ymd: string) => f.monthsShort[Number(ymd.slice(5, 7)) - 1];
  return (
    <PlumCard>
      <div className="px-5 pt-5">
        <IllustratedTile name="tax" size={52} />
        <p className="mt-4 text-app-subhead font-medium text-white/75">
          {t("tax.withheldIn", { year: s.year })}
        </p>
        <p className="mt-0.5 truncate text-[38px] leading-[44px] font-[750] tracking-[-0.045em] text-white tabular-nums">
          {f.money(a.withheld)}
        </p>
        <p className="mt-1.5 truncate text-app-subhead text-white/75">
          {`${month(a.periodFrom)}–${month(a.periodTo)} ${s.year}, ${s.companyName}`}
        </p>
      </div>
      <div className="mx-3 mt-4 flex items-center justify-between gap-3 rounded-[18px] bg-white/12 px-4 py-3">
        <span className="text-[14px] font-semibold text-white/80">{t("tax.gross")}</span>
        <span className="text-[17px] font-[750] tracking-[-0.02em] text-white tabular-nums">
          {f.money(a.gross)}
        </span>
      </div>
      <div className="m-3">
        <button
          type="button"
          onClick={() => openA1(s)}
          className="app-press flex h-12 w-full items-center justify-center gap-2 rounded-[16px] bg-white text-[15px] font-semibold text-app-plum outline-none"
        >
          <FileText size={18} strokeWidth={2.2} />
          {t("tax.open")}
        </button>
      </div>
    </PlumCard>
  );
}

/** No 1721-A1 yet: the year is still running. */
function UpcomingCard({ s }: { s: TaxSlip }) {
  const { t } = useT();
  return (
    <PlumCard className="p-5">
      <IllustratedTile name="tax" size={52} />
      <p className="mt-4 text-app-title2 text-white">{t("tax.year", { year: s.year })}</p>
      <p className="mt-1.5 text-app-subhead text-white/75">
        {t("tax.upcoming", { next: s.year + 1 })}
      </p>
    </PlumCard>
  );
}

/** How the withheld tax squares with the tax due for the year. */
function Figures({ s }: { s: TaxSlip }) {
  const { t } = useT();
  const f = useFmt();
  const a = s.a1!;
  const refund = a.withheld - a.annualTax;
  return (
    <div>
      <p className="mb-2 text-[16px] font-bold text-app-ink">{t("tax.detail", { year: s.year })}</p>
      <div className="rounded-[16px] bg-app-sunken px-4 py-1.5">
        <AmountLine label={t("tax.ptkp")} amount={a.ptkp} />
        <AmountLine label={t("tax.annual")} amount={f.money(a.annualTax)} />
        {refund !== 0 && (
          <AmountLine
            label={refund > 0 ? t("tax.over") : t("tax.under")}
            amount={f.money(Math.abs(refund))}
            strong
          />
        )}
      </div>
    </div>
  );
}

function YearRow({ s }: { s: TaxSlip }) {
  const { t } = useT();
  const f = useFmt();
  const openA1 = useOpenA1();
  return (
    <ListRow
      leading={<IllustratedTile name="tax" size={40} />}
      title={t("tax.year", { year: s.year })}
      subtitle={
        s.issued
          ? t("tax.withheldShort", { amount: f.money(s.a1!.withheld) })
          : t("tax.upcomingShort", { next: s.year + 1 })
      }
      onClick={s.issued ? () => openA1(s) : undefined}
    />
  );
}

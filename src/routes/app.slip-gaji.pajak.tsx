import { createFileRoute } from "@tanstack/react-router";
import { CalendarClock, ExternalLink, FileText, Info } from "lucide-react";
import { useT } from "@/lib/app/i18n";
import { useFmt } from "@/lib/app/format";
import { useMe } from "@/lib/app/session";
import { useApi } from "@/lib/use-api";
import { myTaxSlips, type TaxSlip } from "@/lib/api/app-account";
import {
  EmptyState,
  Header,
  IconTile,
  PillButton,
  Screen,
  ScreenBody,
  SkeletonCard,
} from "@/components/mobile";
import { PayslipGate } from "@/components/mobile/account/payslip-lock";
import { DocViewerProvider } from "@/components/mobile/account/doc-viewer";
import { useDocViewer } from "@/components/mobile/account/doc-context";
import { LoadError, Note } from "@/components/mobile/account/bits";

export const Route = createFileRoute("/app/slip-gaji/pajak")({
  component: () => (
    <PayslipGate backTo="/app/slip-gaji">
      <DocViewerProvider>
        <TaxSlips />
      </DocViewerProvider>
    </PayslipGate>
  ),
});

function TaxSlips() {
  const me = useMe();
  const { t } = useT();
  const q = useApi(() => myTaxSlips(me.id), [me.id]);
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
      <ScreenBody className="gap-4 pt-0">
        {q.error ? (
          <LoadError onRetry={q.reload} />
        ) : !q.data ? (
          <>
            <SkeletonCard className="h-[220px]" />
            <SkeletonCard className="h-[120px]" />
          </>
        ) : !q.data.length ? (
          <EmptyState
            icon={FileText}
            tone="magenta"
            title={t("tax.emptyTitle")}
            body={t("tax.emptyBody")}
          />
        ) : (
          <>
            {q.data.map((s) =>
              s.issued ? <Issued key={s.year} s={s} /> : <Upcoming key={s.year} s={s} />,
            )}
            <Note icon={Info} className="mt-3">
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
          </>
        )}
      </ScreenBody>
    </Screen>
  );
}

function Issued({ s }: { s: TaxSlip }) {
  const { t } = useT();
  const f = useFmt();
  const open = useDocViewer();
  const a = s.a1!;
  const refund = a.withheld - a.annualTax;
  return (
    <section className="rounded-app-card bg-app-surface p-5 shadow-app-card">
      <div className="flex items-start gap-3.5">
        <IconTile icon={FileText} tone="magenta" size="lg" />
        <div className="min-w-0 flex-1 pt-0.5">
          <p className="text-app-headline text-app-ink">{t("tax.year", { year: s.year })}</p>
          <p className="mt-0.5 truncate text-app-subhead text-app-ink-2">{s.companyName}</p>
        </div>
      </div>
      <div className="mt-5 grid grid-cols-2 gap-3">
        <Figure label={t("tax.gross")} value={f.money(a.gross)} />
        <Figure label={t("tax.withheld")} value={f.money(a.withheld)} />
      </div>
      <div className="mt-4 flex flex-col gap-2 border-t border-app-line pt-4 text-[15px]">
        <Line
          label={t("tax.period")}
          value={`${f.monthsShort[Number(a.periodFrom.slice(5, 7)) - 1]}–${f.monthsShort[Number(a.periodTo.slice(5, 7)) - 1]} ${s.year}`}
        />
        <Line label={t("tax.ptkp")} value={a.ptkp} />
        <Line label={t("tax.annual")} value={f.money(a.annualTax)} />
        {refund !== 0 && (
          <Line
            label={refund > 0 ? t("tax.over") : t("tax.under")}
            value={f.money(Math.abs(refund))}
          />
        )}
      </div>
      <PillButton
        block
        size="md"
        variant="secondary"
        icon={FileText}
        className="mt-5"
        onClick={() =>
          open({
            path: s.pdfPath!,
            title: t("tax.pdfTitle", { year: s.year }),
            meta: s.companyName,
            fileName: `1721-A1-${s.year}.pdf`,
          })
        }
      >
        {t("tax.open")}
      </PillButton>
    </section>
  );
}

function Upcoming({ s }: { s: TaxSlip }) {
  const { t } = useT();
  return (
    <section className="flex items-start gap-3.5 rounded-app-card bg-app-surface p-5 shadow-app-card">
      <IconTile icon={CalendarClock} tone="slate" size="lg" />
      <div className="min-w-0 flex-1 pt-0.5">
        <p className="text-app-headline text-app-ink">{t("tax.year", { year: s.year })}</p>
        <p className="mt-1 text-app-subhead text-app-ink-2">
          {t("tax.upcoming", { next: s.year + 1 })}
        </p>
      </div>
    </section>
  );
}

function Figure({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-[18px] bg-app-sunken px-3.5 py-3">
      <p className="text-[13px] font-semibold text-app-ink-2">{label}</p>
      <p className="mt-1 truncate text-[17px] font-[750] tracking-[-0.02em] text-app-ink tabular-nums">
        {value}
      </p>
    </div>
  );
}

function Line({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-4">
      <span className="text-app-ink-2">{label}</span>
      <span className="font-semibold text-app-ink tabular-nums">{value}</span>
    </div>
  );
}

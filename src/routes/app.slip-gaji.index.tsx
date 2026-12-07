import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { ChevronRight, Download, Eye, EyeOff, FileText, ShieldCheck, Wallet } from "lucide-react";
import { cn } from "@/lib/app/cn";
import { useT } from "@/lib/app/i18n";
import { useFmt } from "@/lib/app/format";
import { useMe } from "@/lib/app/session";
import { useApi } from "@/lib/use-api";
import { employeePayslips, type EmployeePayslip } from "@/lib/api/payroll";
import { parseYmd, today } from "@/mocks/dates";
import {
  AppLink,
  EmptyState,
  Header,
  HeroCard,
  IconButton,
  ListGroup,
  ListRow,
  Screen,
  ScreenBody,
  Skeleton,
  SkeletonList,
  haptic,
  pillButtonClass,
} from "@/components/mobile";
import { PayslipGate } from "@/components/mobile/account/payslip-lock";
import { DocViewerProvider } from "@/components/mobile/account/doc-viewer";
import { useDocViewer } from "@/components/mobile/account/doc-context";
import { LoadError } from "@/components/mobile/account/bits";

export const Route = createFileRoute("/app/slip-gaji/")({
  component: () => (
    <PayslipGate backTo="/app">
      <DocViewerProvider>
        <PayslipList />
      </DocViewerProvider>
    </PayslipGate>
  ),
});

/** "Rp ••••••" with smaller, evenly spaced dots. */
function Masked({ big }: { big?: boolean }) {
  return (
    <span className="inline-flex items-center gap-[0.18em]">
      Rp
      <span aria-hidden className={cn("tracking-[0.12em]", big ? "text-[0.62em]" : "text-[0.8em]")}>
        ••••••
      </span>
    </span>
  );
}

function PayslipList() {
  const me = useMe();
  const { t } = useT();
  const f = useFmt();
  const q = useApi(() => employeePayslips(me.id), [me.id]);
  const [shown, setShown] = useState(false);
  const slips = useMemo(() => (q.data ?? []).filter((p) => p.published), [q.data]);
  const byYear = useMemo(() => {
    const m = new Map<string, EmployeePayslip[]>();
    for (const p of slips) {
      const y = p.month.slice(0, 4);
      m.set(y, [...(m.get(y) ?? []), p]);
    }
    return [...m];
  }, [slips]);

  const toggle = () => {
    haptic();
    setShown((s) => !s);
  };

  return (
    <Screen
      onRefresh={q.reload}
      header={
        <Header
          title={t("screen.slip-gaji")}
          large
          backTo="/app"
          action={
            <IconButton
              icon={shown ? EyeOff : Eye}
              label={shown ? t("payslip.hideAmounts") : t("payslip.showAmounts")}
              onClick={toggle}
            />
          }
        />
      }
    >
      <ScreenBody className="pt-0">
        {q.error ? (
          <LoadError onRetry={q.reload} />
        ) : !q.data ? (
          <>
            <Skeleton className="h-[264px] rounded-app-hero" />
            <SkeletonList rows={4} />
          </>
        ) : !slips.length ? (
          <EmptyState
            icon={Wallet}
            tone="magenta"
            title={t("payslip.emptyTitle")}
            body={t("payslip.emptyBody")}
          />
        ) : (
          <>
            <LatestHero slips={slips} shown={shown} onToggle={toggle} />
            {byYear.map(([year, list]) => (
              <ListGroup key={year} title={year}>
                {list.map((p, i) => (
                  <ListRow
                    key={p.runId}
                    icon={Wallet}
                    tone="magenta"
                    title={f.monthsLong[Number(p.month.slice(5, 7)) - 1]}
                    meta={
                      year === byYear[0]![0] &&
                      i === 0 &&
                      isFresh(p) && <span className="text-app-magenta">{t("payslip.fresh")}</span>
                    }
                    subtitle={t("payslip.paidOn", { date: f.dayMonth(p.paymentDate) })}
                    to={`/app/slip-gaji/${p.runId}`}
                    trailing={
                      <span
                        className={cn(
                          "shrink-0 text-right text-[15px] font-semibold tabular-nums transition-colors",
                          shown ? "text-app-ink" : "text-app-ink-3",
                        )}
                      >
                        {shown ? f.money(p.net) : <Masked />}
                      </span>
                    }
                  />
                ))}
              </ListGroup>
            ))}
            <ListGroup title={t("payslip.taxSection")}>
              <ListRow
                icon={FileText}
                tone="magenta"
                title={t("payslip.a1Title")}
                subtitle={t("payslip.a1Subtitle")}
                to="/app/slip-gaji/pajak"
              />
            </ListGroup>
            <p className="-mt-3 flex items-start gap-2 px-2 text-app-footnote text-app-ink-2">
              <ShieldCheck size={16} className="mt-px shrink-0 text-app-success" />
              {t("payslip.privacy")}
            </p>
          </>
        )}
      </ScreenBody>
    </Screen>
  );
}

function isFresh(p: EmployeePayslip) {
  return (today().getTime() - parseYmd(p.paymentDate).getTime()) / 86_400_000 <= 20;
}

function LatestHero({
  slips,
  shown,
  onToggle,
}: {
  slips: EmployeePayslip[];
  shown: boolean;
  onToggle: () => void;
}) {
  const { t } = useT();
  const f = useFmt();
  const open = useDocViewer();
  const latest = slips[0]!;
  const recent = slips.slice(0, 6).reverse();
  const max = Math.max(...recent.map((p) => p.net), 1);
  const min = Math.min(...recent.map((p) => p.net)) * 0.85;
  const prev = slips[1];
  const delta = prev ? latest.net - prev.net : 0;
  return (
    <HeroCard className="pb-5">
      <div className="flex items-center justify-between gap-3">
        <p className="text-[15px] font-semibold whitespace-nowrap text-white/70">
          {t("payslip.net")}
        </p>
        <span className="rounded-full bg-white/12 px-2.5 py-1 text-[13px] font-semibold whitespace-nowrap text-white/85 backdrop-blur">
          {f.month(latest.month)}
        </span>
      </div>
      <button
        type="button"
        onClick={onToggle}
        aria-label={shown ? t("payslip.hideAmounts") : t("payslip.showAmounts")}
        className="app-press -ml-1 mt-2 flex items-center gap-2.5 rounded-[14px] px-1 py-0.5 text-left outline-none"
      >
        <span className="text-[38px] leading-[46px] font-[750] tracking-[-0.04em] text-white tabular-nums">
          {shown ? f.money(latest.net) : <Masked big />}
        </span>
        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-white/12 text-white/80">
          {shown ? <EyeOff size={16} /> : <Eye size={16} />}
        </span>
      </button>
      <p className="mt-1 h-5 text-[14px] font-medium text-white/60">
        {shown && prev
          ? delta === 0
            ? t("payslip.sameAsLast")
            : t(delta > 0 ? "payslip.up" : "payslip.down", { amount: f.money(Math.abs(delta)) })
          : t("payslip.paidOnLong", { date: f.weekdayDate(latest.paymentDate) })}
      </p>

      <div className="mt-5 flex h-[72px] items-end gap-2" aria-hidden>
        {recent.map((p) => {
          const h = 14 + ((p.net - min) / Math.max(1, max - min)) * 38;
          const isLatest = p.runId === latest.runId;
          return (
            <div key={p.runId} className="flex flex-1 flex-col items-center gap-1.5">
              <span
                className={cn(
                  "w-full max-w-[34px] rounded-[8px] transition-[height] duration-700 ease-app-spring",
                  isLatest ? "bg-app-amber" : "bg-white/18",
                )}
                style={{ height: h }}
              />
              <span
                className={cn(
                  "text-[12px] leading-4 font-semibold",
                  isLatest ? "text-white" : "text-white/50",
                )}
              >
                {f.monthsShort[Number(p.month.slice(5, 7)) - 1]}
              </span>
            </div>
          );
        })}
      </div>

      <div className="mt-5 flex gap-2.5">
        <AppLink
          to={`/app/slip-gaji/${latest.runId}`}
          className={pillButtonClass({ variant: "light", size: "md", className: "flex-1" })}
        >
          {t("payslip.view")}
          <ChevronRight size={18} strokeWidth={2.4} />
        </AppLink>
        <button
          type="button"
          onClick={() =>
            open({
              path: latest.pdfPath,
              title: t("payslip.pdfTitle", { month: f.month(latest.month) }),
              meta: "PDF",
              fileName: `Slip-gaji-${latest.month}.pdf`,
            })
          }
          className={pillButtonClass({ variant: "glass", size: "md" })}
        >
          <Download size={18} strokeWidth={2.2} />
          PDF
        </button>
      </div>
    </HeroCard>
  );
}

import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { ArrowDownLeft, ArrowUpRight, CircleCheckBig, ReceiptText, SearchX } from "lucide-react";
import { useApi, useMutation } from "@/lib/use-api";
import { useT } from "@/lib/app/i18n";
import { useFmt } from "@/lib/app/format";
import { useMe } from "@/lib/app/session";
import {
  getCashAdvance,
  payrollMonthFor,
  requestError,
  settleCashAdvance,
  todayYmd,
  type ExpenseLine,
} from "@/lib/api/app-requests";
import {
  EmptyState,
  Header,
  PillButton,
  Screen,
  ScreenBody,
  SkeletonCard,
  SuccessScreen,
  Toggle,
  appToast,
  type Attachment,
} from "@/components/mobile";
import { IllustratedTile } from "@/components/mobile/illustrated-icons";
import {
  LineReceipt,
  LineSheet,
  LoadError,
  Note,
  PlumCard,
  ReviewCard,
} from "@/components/mobile/requests";
import { DueChip, ExpenseLines, FormSection } from "@/components/mobile/requests/cash-advance";
import { caArt, daysFromToday } from "@/components/mobile/requests/cash-advance-util";

export const Route = createFileRoute("/app/kasbon/$id/pertanggungjawaban")({
  component: Settlement,
});

type Line = ExpenseLine & { photos: Attachment[] };

function Settlement() {
  const { id } = Route.useParams();
  const me = useMe();
  const { t, lang } = useT();
  const f = useFmt();
  const navigate = useNavigate();
  const q = useApi(() => getCashAdvance(id), [id]);
  const [lines, setLines] = useState<Line[] | null>(null);
  const [returned, setReturned] = useState(false);
  const [editing, setEditing] = useState<number | "new" | null>(null);
  const [showErr, setShowErr] = useState(false);
  const [done, setDone] = useState<{
    resolution: string;
    variance: number;
    month: string | null;
  } | null>(null);
  const send = useMutation(settleCashAdvance);

  useEffect(() => {
    if (q.data && !lines) setLines(q.data.advance.lines.map((l) => ({ ...l, photos: [] })));
  }, [q.data, lines]);

  const header = (
    <Header title={t("screen.kasbon.id.pertanggungjawaban")} backTo={`/app/kasbon/${id}`} />
  );
  if (q.error && !q.data)
    return (
      <Screen header={header}>
        <ScreenBody>
          {/not found/i.test(q.error.message) ? (
            <EmptyState
              icon={SearchX}
              tone="amber"
              title={t("req.notFound")}
              body={t("req.notFoundBody")}
            />
          ) : (
            <LoadError onRetry={q.reload} />
          )}
        </ScreenBody>
      </Screen>
    );
  if (!q.data || !lines)
    return (
      <Screen header={header}>
        <ScreenBody>
          <SkeletonCard className="h-[160px]" />
          <SkeletonCard className="h-[260px]" />
        </ScreenBody>
      </Screen>
    );

  const c = q.data.advance;
  if (c.status !== "Disbursed" && !done)
    return (
      <Screen header={header}>
        <ScreenBody>
          <EmptyState
            icon={CircleCheckBig}
            tone="amber"
            title={c.status === "Settled" ? t("ca.alreadySettled") : t("ca.notDisbursed")}
            body={c.status === "Settled" ? t("ca.alreadySettledBody") : t("ca.notDisbursedBody")}
            action={
              <PillButton
                size="md"
                variant="secondary"
                onClick={() => navigate({ to: "/app/kasbon/$id", params: { id } })}
              >
                {t("req.viewRequest")}
              </PillButton>
            }
          />
        </ScreenBody>
      </Screen>
    );

  const actual = lines.reduce((s, l) => s + l.amount, 0);
  const variance = c.amount - actual;
  const month = payrollMonthFor(me.id);
  const missing = lines.map((l) => l.amount > 0 && !l.photos.length);

  const submit = async () => {
    setShowErr(true);
    if (missing.some(Boolean)) {
      appToast.error(t("req.err.ca.settleReceipts"));
      return;
    }
    try {
      const r = await send.run(
        c.id,
        lines.map((l) => ({
          ...l,
          photos: l.photos.map((p) => ({ name: p.name, type: p.type, url: p.url })),
        })),
        returned,
      );
      setDone({
        resolution: r.settlement?.resolution ?? "Balanced",
        variance: r.settlement?.variance ?? 0,
        month: r.settlement?.payrollMonth ?? null,
      });
    } catch (e) {
      appToast.error(requestError(e, t, lang));
    }
  };

  if (done)
    return (
      <SuccessScreen
        title={t("ca.settleSuccessTitle")}
        message={
          done.resolution === "Balanced"
            ? t("ca.res.balanced")
            : done.resolution === "Returned to company"
              ? t("ca.res.returned", { amount: f.money(done.variance) })
              : done.resolution === "Deduct from payroll"
                ? t("ca.res.deduct", {
                    amount: f.money(done.variance),
                    month: f.month(done.month ?? month),
                  })
                : t("ca.res.topup", {
                    amount: f.money(-done.variance),
                    month: f.month(done.month ?? month),
                  })
        }
        primary={{
          label: t("common.done"),
          onClick: () => navigate({ to: "/app/kasbon", replace: true }),
        }}
        secondary={{
          label: t("req.viewRequest"),
          onClick: () => navigate({ to: "/app/kasbon/$id", params: { id: c.id }, replace: true }),
        }}
      >
        <ReviewCard
          rows={[
            { label: t("ca.disbursed"), value: f.money(c.amount) },
            { label: t("ca.spent"), value: f.money(actual) },
          ]}
        />
      </SuccessScreen>
    );

  return (
    <Screen
      header={header}
      footer={
        <PillButton block icon={ReceiptText} loading={send.pending} onClick={submit}>
          {t("ca.settleSubmit")}
        </PillButton>
      }
    >
      <ScreenBody className="gap-6">
        {/* What was disbursed, and by when to settle it */}
        <PlumCard>
          <div className="px-5 pt-5">
            <div className="flex items-center gap-3.5">
              <IllustratedTile name={caArt(c.category)} size={50} />
              <div className="min-w-0 flex-1">
                <p className="text-[14px] leading-[18px] font-semibold text-white/75">
                  {t("ca.disbursed")}
                </p>
                <p className="truncate text-[28px] leading-9 font-[750] tracking-[-0.04em] text-white tabular-nums">
                  {f.money(c.amount)}
                </p>
              </div>
            </div>
            <p className="mt-3 line-clamp-1 text-[14px] leading-5 text-white/80">{c.purpose}</p>
          </div>
          <div className="m-3 mt-4 flex items-center gap-3 rounded-[18px] bg-white/12 px-4 py-3">
            <DueChip days={daysFromToday(c.dueDate, todayYmd())} />
            <span className="truncate text-[14px] text-white/75">
              {t("ca.dueOn", { date: f.dayMonth(c.dueDate) })}
            </span>
          </div>
        </PlumCard>

        <FormSection
          label={t("ca.actualTitle")}
          hint={t("ca.actualHint")}
          aside={t("ca.spentAside", { amount: f.money(actual) })}
          error={showErr && missing.some(Boolean) ? t("req.err.ca.settleReceipts") : null}
        >
          <ExpenseLines
            lines={lines}
            onEdit={(i) => setEditing(i)}
            onAdd={() => setEditing("new")}
            addLabel={t("ca.line.addSpend")}
            invalid={showErr && missing.some(Boolean)}
            trailing={(i) => (
              <LineReceipt
                value={lines[i]!.photos}
                error={showErr && missing[i]}
                onChange={(p) =>
                  setLines((xs) => xs!.map((x, j) => (j === i ? { ...x, photos: p } : x)))
                }
              />
            )}
          />
        </FormSection>

        <FormSection label={t("req.summary")}>
          <Variance
            variance={variance}
            returned={returned}
            onReturned={setReturned}
            month={month}
          />
        </FormSection>
      </ScreenBody>
      <LineSheet
        open={editing !== null}
        onOpenChange={(o) => !o && setEditing(null)}
        initial={typeof editing === "number" ? (lines[editing] ?? null) : null}
        onSave={(l) =>
          setLines((xs) =>
            typeof editing === "number"
              ? xs!.map((x, i) => (i === editing ? { ...x, ...l } : x))
              : [...xs!, { ...l, photos: [] }],
          )
        }
        onRemove={
          typeof editing === "number"
            ? () => setLines((xs) => xs!.filter((_, i) => i !== editing))
            : undefined
        }
      />
    </Screen>
  );
}

function Variance({
  variance,
  returned,
  onReturned,
  month,
}: {
  variance: number;
  returned: boolean;
  onReturned: (v: boolean) => void;
  month: string;
}) {
  const { t } = useT();
  const f = useFmt();
  if (variance === 0)
    return (
      <Note icon={CircleCheckBig} tone="success">
        {t("ca.res.balanced")}
      </Note>
    );
  const over = variance > 0;
  return (
    <>
      <PlumCard>
        <div className="flex items-center gap-3.5 px-5 pt-5 pb-3">
          <span className="flex h-[50px] w-[50px] shrink-0 items-center justify-center rounded-full bg-white/14 text-white">
            {over ? <ArrowDownLeft size={24} /> : <ArrowUpRight size={24} />}
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[14px] leading-[18px] font-semibold text-white/75">
              {over ? t("ca.leftover") : t("ca.shortfall")}
            </p>
            <p className="truncate text-[28px] leading-8 font-[750] tracking-[-0.04em] tabular-nums">
              {f.money(Math.abs(variance))}
            </p>
          </div>
        </div>
        <p className="px-5 pb-4 text-[13.5px] leading-[19px] text-white/75">
          {!over
            ? t("ca.res.topup", { amount: f.money(-variance), month: f.month(month) })
            : returned
              ? t("ca.res.returned", { amount: f.money(variance) })
              : t("ca.res.deduct", { amount: f.money(variance), month: f.month(month) })}
        </p>
      </PlumCard>
      {over && (
        <div className="flex min-h-[64px] items-center gap-3 rounded-app-card bg-app-surface px-4 py-3 shadow-app-card">
          <div className="min-w-0 flex-1">
            <p className="text-[15px] font-semibold text-app-ink">{t("ca.returnedToggle")}</p>
            <p className="text-app-footnote text-app-ink-2">{t("ca.returnedHint")}</p>
          </div>
          <Toggle label={t("ca.returnedToggle")} checked={returned} onChange={onReturned} />
        </div>
      )}
    </>
  );
}

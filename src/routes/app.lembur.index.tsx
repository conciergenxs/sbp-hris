import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import {
  CalendarDays,
  Check,
  ChevronDown,
  Eye,
  EyeOff,
  Hourglass,
  Timer,
  TimerOff,
} from "lucide-react";
import { cn } from "@/lib/app/cn";
import { useApi, invalidate } from "@/lib/use-api";
import { useT } from "@/lib/app/i18n";
import { useFmt } from "@/lib/app/format";
import { useMe } from "@/lib/app/session";
import {
  canRequestOvertime,
  myOvertime,
  todayYmd,
  type OvertimeItem,
} from "@/lib/api/app-requests";
import {
  EmptyState,
  Header,
  ListRow,
  PillButton,
  Screen,
  ScreenBody,
  Skeleton,
  SkeletonList,
} from "@/components/mobile";
import { IllustratedTile, type IllustratedKey } from "@/components/mobile/illustrated-icons";
import {
  HistoryFilters,
  HistoryGroup,
  HistoryPanel,
  InfoTip,
  LoadError,
  PeriodSheet,
  PlumCard,
  RowStatus,
  inPeriod,
  periodLabel,
  type Period,
} from "@/components/mobile/requests";

export const Route = createFileRoute("/app/lembur/")({ component: OvertimeOverview });

type Status = "pending" | "approved" | "rejected" | "cancelled";

const DAY_ART: Record<string, IllustratedKey> = {
  Workday: "overtime",
  "Rest day": "schedule",
  "Public holiday": "calendar",
};

/**
 * Lembur, laid out like Talenta's Overtime: the period is picked on the pay
 * card, and the pay, the approved and waiting hours and the history below
 * all follow it.
 */
function OvertimeOverview() {
  const me = useMe();
  const { t } = useT();
  const navigate = useNavigate();
  const eligible = canRequestOvertime(me.id);
  const q = useApi(() => myOvertime(me.id), [me.id]);
  const thisMonth = todayYmd().slice(0, 7);
  const [period, setPeriod] = useState<Period>({ from: thisMonth, to: thisMonth });

  if (!eligible)
    return (
      <Screen header={<Header large title={t("screen.lembur")} backTo="/app" />}>
        <ScreenBody>
          <EmptyState
            icon={TimerOff}
            tone="violet"
            title={t("ot.notEligibleTitle")}
            body={t("ot.notEligibleBody")}
          />
        </ScreenBody>
      </Screen>
    );

  const items = q.data?.items.filter((r) => inPeriod(period, r.date)) ?? [];

  return (
    <Screen
      header={<Header large title={t("screen.lembur")} backTo="/app" />}
      onRefresh={async () => {
        invalidate();
        await q.reload();
      }}
      footer={
        <PillButton block icon={Timer} onClick={() => navigate({ to: "/app/lembur/baru" })}>
          {t("ot.request")}
        </PillButton>
      }
    >
      <ScreenBody>
        {q.error && !q.data ? (
          <LoadError onRetry={q.reload} />
        ) : !q.data ? (
          <>
            <Skeleton className="h-[250px] rounded-app-card" />
            <SkeletonList rows={3} />
          </>
        ) : (
          <>
            <SummaryCard
              items={items}
              months={new Set(q.data.items.map((r) => r.date.slice(0, 7)))}
              period={period}
              onPeriod={setPeriod}
            />
            <HistoryPanel>
              <MyRequests key={periodKey(period)} items={items} />
            </HistoryPanel>
          </>
        )}
      </ScreenBody>
    </Screen>
  );
}

const periodKey = (p: Period) => (p ? `${p.from}_${p.to}` : "all");

// ── Summary card ──────────────────────────────────────────────────────────

function SummaryCard({
  items,
  months,
  period,
  onPeriod,
}: {
  items: OvertimeItem[];
  months: Set<string>;
  period: Period;
  onPeriod: (p: Period) => void;
}) {
  const { t } = useT();
  const f = useFmt();
  const [shown, setShown] = useState(false);
  const [sheet, setSheet] = useState(false);
  const [nonce, setNonce] = useState(0);
  const approved = items.filter((r) => r.status === "approved");
  const pending = items.filter((r) => r.status === "pending");
  const sum = (rs: OvertimeItem[], k: "minutes" | "amount") => rs.reduce((s, r) => s + r[k], 0);

  return (
    <PlumCard>
      <div className="px-5 pt-5 pb-4">
        <button
          type="button"
          onClick={() => {
            setNonce((n) => n + 1);
            setSheet(true);
          }}
          className="app-press flex h-11 w-full items-center gap-2.5 rounded-full bg-white/14 px-4 text-[15px] font-semibold text-white outline-none"
        >
          <CalendarDays size={18} className="shrink-0 text-white/80" />
          <span className="flex-1 truncate text-left">{periodLabel(period, f, t)}</span>
          <ChevronDown size={18} className="shrink-0 text-white/70" />
        </button>
        <div className="mt-4 flex items-center gap-3.5">
          <IllustratedTile name="overtime" size={50} />
          <div className="min-w-0 flex-1">
            <p className="flex items-center gap-1.5 text-[14px] leading-[18px] font-semibold text-white/75">
              {t("ot.pay")}
              <InfoTip onDark label={t("ot.payTipLabel")}>
                {t("ot.payTip")}
              </InfoTip>
            </p>
            {/* Pay is hidden until asked for, as on a payslip. */}
            <button
              type="button"
              onClick={() => setShown((s) => !s)}
              className="block max-w-full truncate text-left text-[26px] leading-8 font-[750] tracking-[-0.04em] text-white tabular-nums outline-none"
            >
              {shown ? f.money(sum(approved, "amount")) : "Rp ••••••"}
            </button>
          </div>
          <button
            type="button"
            aria-label={shown ? t("ot.hidePay") : t("ot.showPay")}
            onClick={() => setShown((s) => !s)}
            className="app-press -mr-1 flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/14 text-white outline-none"
          >
            {shown ? <EyeOff size={18} /> : <Eye size={18} />}
          </button>
        </div>
      </div>

      {/* Approved and waiting, each with its own number, one frosted strip. */}
      <div className="mx-3 mb-3 flex rounded-[18px] bg-white/12">
        <StateFigure
          state="approved"
          label={t("status.approved")}
          minutes={sum(approved, "minutes")}
          count={approved.length}
        />
        {/* Inset divider: clear of the strip's top and bottom edges. */}
        <span aria-hidden className="my-4 w-px shrink-0 bg-white/18" />
        <StateFigure
          state="pending"
          label={t("status.pending")}
          minutes={sum(pending, "minutes")}
          count={pending.length}
        />
      </div>

      <PeriodSheet
        open={sheet}
        onClose={() => setSheet(false)}
        nonce={nonce}
        period={period}
        months={months}
        onApply={onPeriod}
      />
    </PlumCard>
  );
}

function StateFigure({
  state,
  label,
  minutes,
  count,
}: {
  state: "approved" | "pending";
  label: string;
  minutes: number;
  count: number;
}) {
  const { t } = useT();
  const f = useFmt();
  return (
    <div className="min-w-0 flex-1 px-4 py-3.5">
      <p className="flex items-center gap-2 text-[14px] font-semibold text-white/85">
        <span
          className={cn(
            "flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-full",
            state === "approved" ? "bg-[#3ccf91] text-[#063d27]" : "bg-[#ffc94d] text-[#5c3b00]",
          )}
        >
          {state === "approved" ? (
            <Check size={13} strokeWidth={3} />
          ) : (
            <Hourglass size={11} strokeWidth={2.6} />
          )}
        </span>
        {label}
      </p>
      <p className="mt-2 text-[22px] leading-7 font-[750] tracking-[-0.03em] text-white tabular-nums">
        {minutes ? f.duration(minutes) : "0j"}
      </p>
      <p className="text-[13px] leading-[18px] text-white/65">{t("ot.countReq", { n: count })}</p>
    </div>
  );
}

// ── My requests ───────────────────────────────────────────────────────────

/** The history for the card's period, with a type and status filter. */
function MyRequests({ items }: { items: OvertimeItem[] }) {
  const { t } = useT();
  const f = useFmt();
  const types = useMemo(() => [...new Set(items.map((r) => r.dayType))], [items]);
  const [type, setType] = useState<string | "all">("all");
  const [status, setStatus] = useState<Status | "all">("all");

  if (!items.length)
    return (
      <EmptyState
        icon={Timer}
        tone="violet"
        title={t("ot.periodEmpty")}
        body={t("ot.emptyBody")}
        className="py-8"
      />
    );

  const shown = items.filter(
    (r) => (type === "all" || r.dayType === type) && (status === "all" || r.status === status),
  );
  const groups = new Map<string, OvertimeItem[]>();
  for (const r of shown) {
    const k = r.date.slice(0, 7);
    groups.set(k, [...(groups.get(k) ?? []), r]);
  }

  return (
    <>
      <HistoryFilters
        label={
          <p className="text-[16px] font-bold text-app-ink">
            {t("ot.historyTitle")}{" "}
            <span className="font-semibold text-app-ink-3">
              · {t("ot.countReq", { n: shown.length })}
            </span>
          </p>
        }
        typeTitle={t("ot.filterType")}
        types={types.map((d) => ({
          value: d,
          label: t(`ot.day.${d}`),
          art: DAY_ART[d] ?? "overtime",
        }))}
        type={type}
        onType={setType}
        statuses={(["pending", "approved", "rejected", "cancelled"] as const).map((v) => ({
          value: v,
          label: t(`status.${v}`),
        }))}
        status={status}
        onStatus={setStatus}
      />

      {!shown.length ? (
        <p className="px-1 py-8 text-center text-app-callout text-app-ink-2">
          {t("req.filter.none")}
        </p>
      ) : (
        [...groups].map(([month, rows]) => (
          <HistoryGroup key={month} title={f.month(month)}>
            {rows.map((r) => (
              <ListRow
                key={r.id}
                leading={<IllustratedTile name={DAY_ART[r.dayType] ?? "overtime"} size={40} />}
                title={f.weekdayDate(r.date)}
                // Day type only when it is not an ordinary workday.
                subtitle={`${r.startTime}–${r.endTime}, ${f.duration(r.minutes)}${r.dayType === "Workday" ? "" : `, ${t(`ot.day.${r.dayType}`).toLowerCase()}`}`}
                meta={<RowStatus pill status={r.status} steps={r.steps} />}
                to={`/app/lembur/${r.id}`}
              />
            ))}
          </HistoryGroup>
        ))
      )}
    </>
  );
}

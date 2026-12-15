import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState, type ReactNode } from "react";
import { AlertTriangle, Banknote, HandCoins, Lock, Wallet } from "lucide-react";
import { cn } from "@/lib/app/cn";
import { useApi, useMutation } from "@/lib/use-api";
import { useT } from "@/lib/app/i18n";
import { useFmt } from "@/lib/app/format";
import { useMe } from "@/lib/app/session";
import {
  loanApprovers,
  loanOverview,
  previewLoan,
  requestError,
  submitLoan,
  type LoanType,
} from "@/lib/api/app-requests";
import {
  Avatar,
  Header,
  MoneyField,
  NumberStepper,
  PillButton,
  Screen,
  ScreenBody,
  Skeleton,
  SuccessScreen,
  TextAreaField,
  appToast,
} from "@/components/mobile";
import { IllustratedTile } from "@/components/mobile/illustrated-icons";
import {
  LoadError,
  Meter,
  Note,
  PlumCard,
  ReviewCard,
  loanArt,
} from "@/components/mobile/requests";
import { IconTile } from "@/components/mobile/icon-tile";

export const Route = createFileRoute("/app/pinjaman/baru")({ component: LoanForm });

/** A sensible first tenor per loan type, inside its range. */
const DEFAULT_TENOR: Record<string, number> = {
  "lp-employee": 12,
  "lp-emergency": 3,
  "lp-vehicle": 24,
};

/**
 * Ajukan pinjaman, built like the Cuti and Lembur forms: the type, the
 * amount and tenor, the purpose, then what it costs a month and who
 * decides, before anything is sent.
 */
function LoanForm() {
  const me = useMe();
  const { t } = useT();
  const q = useApi(() => loanOverview(me.id), [me.id]);
  const header = <Header title={t("screen.pinjaman.baru")} backTo="/app/pinjaman" />;
  if (q.error && !q.data)
    return (
      <Screen header={header}>
        <ScreenBody>
          <LoadError onRetry={q.reload} />
        </ScreenBody>
      </Screen>
    );
  if (!q.data)
    return (
      <Screen header={header}>
        <ScreenBody className="gap-6">
          <Skeleton className="h-[220px] rounded-app-card" />
          <Skeleton className="h-[120px] rounded-app-card" />
        </ScreenBody>
      </Screen>
    );
  return (
    <Form
      header={header}
      types={q.data.types}
      free={Math.max(0, q.data.maxMonthly - q.data.usedMonthly)}
      maxMonthly={q.data.maxMonthly}
    />
  );
}

function Form({
  header,
  types,
  free,
  maxMonthly,
}: {
  header: ReactNode;
  types: LoanType[];
  free: number;
  maxMonthly: number;
}) {
  const me = useMe();
  const { t, lang } = useT();
  const f = useFmt();
  const navigate = useNavigate();
  const first = types.find((x) => x.eligible) ?? types[0]!;
  const [typeId, setTypeId] = useState(first.id);
  const type = types.find((x) => x.id === typeId)!;
  const [amount, setAmount] = useState<number | null>(null);
  const [tenor, setTenor] = useState(DEFAULT_TENOR[first.id] ?? first.minTenor);
  const [purpose, setPurpose] = useState("");
  const [errors, setErrors] = useState<Record<string, string | null>>({});
  const [done, setDone] = useState<{ id: string } | null>(null);
  const send = useMutation(submitLoan);

  const plan = amount ? previewLoan(me.id, typeId, amount, tenor) : [];
  const monthly = plan[0]?.total ?? 0;
  const overMax = !!amount && amount > type.maxAmount;
  const overLimit = monthly > free;

  const pickType = (x: LoanType) => {
    setTypeId(x.id);
    setTenor(DEFAULT_TENOR[x.id] ?? x.minTenor);
    setErrors({});
  };

  const submit = async () => {
    const e: Record<string, string | null> = {
      amount: !amount
        ? t("req.err.ln.amount")
        : overMax
          ? t("req.err.ln.max", { max: f.money(type.maxAmount) })
          : overLimit
            ? t("req.err.ln.limit", { max: f.money(free) })
            : null,
      purpose: purpose.trim() ? null : t("req.err.ln.purpose"),
    };
    setErrors(e);
    const bad = (["amount", "purpose"] as const).find((k) => e[k]);
    if (bad) {
      document.getElementById(`ln-${bad}`)?.scrollIntoView({ behavior: "smooth", block: "start" });
      return;
    }
    try {
      const r = await send.run({
        employeeId: me.id,
        policyId: typeId,
        principal: amount!,
        tenor,
        purpose,
      });
      setDone({ id: r.id });
    } catch (err) {
      appToast.error(requestError(err, t, lang));
    }
  };

  if (done)
    return (
      <SuccessScreen
        title={t("ln.successTitle")}
        message={t("ln.successBody", { name: loanApprovers(me.id)[0]?.fullName ?? "HR" })}
        primary={{
          label: t("common.done"),
          onClick: () => navigate({ to: "/app/pinjaman", replace: true }),
        }}
        secondary={{
          label: t("req.viewRequest"),
          onClick: () =>
            navigate({ to: "/app/pinjaman/$id", params: { id: done.id }, replace: true }),
        }}
      >
        <ReviewCard
          rows={[
            { label: t("ln.type"), value: t(`policy.${typeId}`) },
            { label: t("ln.principal"), value: f.money(amount ?? 0) },
            {
              label: t("ln.monthly"),
              value: `${f.money(monthly)} × ${t("ln.months", { n: tenor })}`,
            },
          ]}
        />
      </SuccessScreen>
    );

  return (
    <Screen
      header={header}
      footer={
        <PillButton block icon={HandCoins} loading={send.pending} onClick={submit}>
          {t("ln.send")}
        </PillButton>
      }
    >
      <ScreenBody className="gap-6">
        {/* 1. Which loan */}
        <Section label={t("ln.type")}>
          <div className="flex flex-col gap-2">
            {types.map((x) => (
              <TypeOption key={x.id} x={x} on={x.id === typeId} onPick={() => pickType(x)} />
            ))}
          </div>
        </Section>

        {/* 2. How much, over how long */}
        <Section id="ln-amount" label={t("ln.amountLabel")} error={errors.amount}>
          <MoneyField
            value={amount}
            onChange={(n) => {
              setAmount(n);
              if (errors.amount) setErrors((x) => ({ ...x, amount: null }));
            }}
            placeholder="0"
            hint={t("ln.maxHint", { max: f.money(type.maxAmount) })}
          />
          <NumberStepper
            label={t("ln.tenor")}
            value={tenor}
            onChange={setTenor}
            min={type.minTenor}
            max={type.maxTenor}
            unit={t("ln.monthUnit")}
          />
        </Section>

        {/* 3. What for */}
        <div id="ln-purpose" className="scroll-mt-24">
          <TextAreaField
            label={t("ln.purpose")}
            placeholder={t("ln.purposePh")}
            value={purpose}
            onChange={(e) => {
              setPurpose(e.target.value);
              if (errors.purpose) setErrors((x) => ({ ...x, purpose: null }));
            }}
            error={errors.purpose}
          />
        </div>

        {/* 4. What it costs a month, against the 30% cap */}
        {amount && !overMax ? (
          <Section label={t("req.summary")}>
            <Estimate
              monthly={monthly}
              plan={plan}
              free={free}
              maxMonthly={maxMonthly}
              interest={type.interestType === "Flat" ? type.annualRate : 0}
            />
            {overLimit && !errors.amount && (
              <Note icon={AlertTriangle} tone="danger">
                {t("req.err.ln.limit", { max: f.money(free) })}
              </Note>
            )}
          </Section>
        ) : null}

        {/* 5. Who decides, and what happens after */}
        <Section label={t("ln.flow")}>
          <Flow firstMonth={plan[0]?.month} />
        </Section>
      </ScreenBody>
    </Screen>
  );
}

/** A labelled block of the form; the id is where a failed submit scrolls to. */
function Section({
  id,
  label,
  error,
  children,
}: {
  id?: string;
  label: string;
  error?: string | null;
  children: ReactNode;
}) {
  return (
    <section id={id} className="flex scroll-mt-24 flex-col gap-2.5">
      <p className="px-1 text-[15px] font-semibold text-app-ink">{label}</p>
      {children}
      {error && (
        <p role="alert" className="px-1 text-app-footnote font-medium text-app-danger">
          {error}
        </p>
      )}
    </section>
  );
}

function TypeOption({ x, on, onPick }: { x: LoanType; on: boolean; onPick: () => void }) {
  const { t } = useT();
  const f = useFmt();
  const terms = [
    t("ln.upTo", { max: f.money(x.maxAmount) }),
    t("ln.tenorRange", { min: x.minTenor, max: x.maxTenor }),
    x.interestType === "None" ? t("ln.noInterest") : t("ln.flat", { r: f.num(x.annualRate, 1) }),
  ].join(" · ");
  return (
    <button
      type="button"
      disabled={!x.eligible}
      aria-pressed={on}
      onClick={onPick}
      className={cn(
        "app-press flex min-h-[72px] w-full items-center gap-3.5 rounded-[20px] bg-app-surface px-4 py-3 text-left shadow-app-card ring-inset outline-none disabled:opacity-60",
        on ? "ring-2 ring-app-magenta" : "ring-1 ring-transparent",
      )}
    >
      <IllustratedTile name={loanArt(x.id)} size={44} />
      <span className="min-w-0 flex-1">
        <span className="block text-[16px] leading-[22px] font-semibold text-app-ink">
          {t(`policy.${x.id}`)}
        </span>
        <span className="mt-0.5 block text-app-footnote text-app-ink-2">
          {x.eligible
            ? terms
            : x.blockedUntil
              ? t("ln.blocked", { date: f.date(x.blockedUntil) })
              : t("ln.needTenure", { n: x.minTenureMonths })}
        </span>
      </span>
      {x.eligible ? (
        <span
          className={cn(
            "flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-full",
            on ? "bg-app-magenta" : "ring-2 ring-app-line ring-inset",
          )}
        >
          {on && <span className="h-2 w-2 rounded-full bg-white" />}
        </span>
      ) : (
        <Lock size={17} className="shrink-0 text-app-ink-3" />
      )}
    </button>
  );
}

/** The monthly deduction on the plum card, with the months and the cap. */
function Estimate({
  monthly,
  plan,
  free,
  maxMonthly,
  interest,
}: {
  monthly: number;
  plan: { month: string; interest: number }[];
  free: number;
  maxMonthly: number;
  interest: number;
}) {
  const { t } = useT();
  const f = useFmt();
  const used = maxMonthly - free;
  const from = plan[0]?.month;
  const to = plan[plan.length - 1]?.month;
  return (
    <PlumCard>
      <div className="flex items-center gap-3.5 px-5 pt-5">
        <IllustratedTile name="loan" size={50} />
        <div className="min-w-0 flex-1">
          <p className="text-[14px] leading-[18px] font-semibold text-white/75">
            {t("ln.estTitle")}
          </p>
          <p className="truncate text-[28px] leading-9 font-[750] tracking-[-0.04em] tabular-nums">
            {f.money(monthly)}
          </p>
        </div>
      </div>
      {from && to && (
        <p className="px-5 pt-1.5 text-[13.5px] leading-[19px] text-white/75">
          {t("ln.estMonths", { from: f.month(from), to: f.month(to) })}
          {interest > 0 &&
            `, ${t("ln.inclInterest", { n: f.money(plan[0]!.interest) })} (${t("ln.flat", { r: f.num(interest, 1) })})`}
        </p>
      )}
      <div className="m-3 mt-4 rounded-[18px] bg-white/12 px-4 py-3">
        <p className="text-[13.5px] font-semibold text-white/80">{t("ln.capLabel")}</p>
        <p className="mt-0.5 text-[15px] font-bold text-white tabular-nums">
          {t("ln.capOf", { used: f.money(used + monthly), max: f.money(maxMonthly) })}
        </p>
        <Meter onDark className="mt-2.5" used={used} pending={monthly} total={maxMonthly} />
        <p className="mt-2 text-[12.5px] leading-[17px] text-white/60">{t("ln.capFoot")}</p>
      </div>
    </PlumCard>
  );
}

/** The approval line with names, then the transfer and the deductions. */
function Flow({ firstMonth }: { firstMonth?: string }) {
  const me = useMe();
  const { t } = useT();
  const f = useFmt();
  const approvers = loanApprovers(me.id);
  const role = (i: number) =>
    i === approvers.length - 1
      ? t("ln.role.finance")
      : i === approvers.length - 2
        ? t("ln.role.hc")
        : t("ln.role.manager");
  const steps: { lead: ReactNode; title: string; sub: string }[] = [
    ...approvers.map((a, i) => ({
      lead: <Avatar employee={a} size={36} />,
      title: a.fullName,
      sub: role(i),
    })),
    {
      lead: <StepIcon icon={Banknote} />,
      title: t("ln.tl.transfer"),
      sub: t("ln.tl.transferSub"),
    },
    {
      lead: <StepIcon icon={Wallet} />,
      title: firstMonth
        ? t("ln.tl.deduct", { month: f.month(firstMonth) })
        : t("ln.tl.deductPlain"),
      sub: t("ln.tl.deductSub"),
    },
  ];
  return (
    <ol className="rounded-app-card bg-app-surface px-4 py-2 shadow-app-card">
      {steps.map((s, i) => (
        <li key={i} className="relative flex gap-3.5 py-2.5">
          {i < steps.length - 1 && (
            <span
              aria-hidden
              className="absolute top-[52px] bottom-[-6px] left-[17px] w-0.5 rounded-full bg-app-line"
            />
          )}
          <span className="relative shrink-0">{s.lead}</span>
          <span className="min-w-0 flex-1 pt-0.5">
            <span className="block text-[15px] leading-5 font-semibold text-app-ink">
              {s.title}
            </span>
            <span className="block text-app-footnote text-app-ink-2">{s.sub}</span>
          </span>
        </li>
      ))}
    </ol>
  );
}

function StepIcon({ icon }: { icon: typeof Wallet }) {
  return <IconTile icon={icon} size="sm" />;
}

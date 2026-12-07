import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { AlertTriangle, HandCoins, MapPin } from "lucide-react";
import { useMutation } from "@/lib/use-api";
import { useT } from "@/lib/app/i18n";
import { useFmt } from "@/lib/app/format";
import { useMe } from "@/lib/app/session";
import {
  CASH_ADVANCE_CATEGORIES,
  SETTLEMENT_DUE_DAYS,
  addDaysYmd,
  hasOverdueAdvance,
  myApprovers,
  requestError,
  submitCashAdvance,
  todayYmd,
  type CashAdvanceCategory,
  type ExpenseLine,
} from "@/lib/api/app-requests";
import {
  DateField,
  Header,
  PillButton,
  Screen,
  ScreenBody,
  SuccessScreen,
  TextField,
  appToast,
} from "@/components/mobile";
import {
  CA_CATEGORY_ICON,
  ChoicePills,
  LineSheet,
  LinesCard,
  Note,
  ReviewCard,
  slug,
} from "@/components/mobile/requests";

export const Route = createFileRoute("/app/kasbon/baru")({ component: CashAdvanceForm });

function CashAdvanceForm() {
  const me = useMe();
  const { t, lang } = useT();
  const f = useFmt();
  const navigate = useNavigate();
  const today = todayYmd();
  const [category, setCategory] = useState<CashAdvanceCategory>("Operational");
  const [purpose, setPurpose] = useState("");
  const [destination, setDestination] = useState("");
  const [useDate, setUseDate] = useState<string | null>(null);
  const [lines, setLines] = useState<ExpenseLine[]>([]);
  const [editing, setEditing] = useState<number | "new" | null>(null);
  const [errors, setErrors] = useState<Record<string, string | null>>({});
  const [done, setDone] = useState<{ id: string } | null>(null);
  const send = useMutation(submitCashAdvance);
  const blocked = hasOverdueAdvance(me.id);
  const approvers = myApprovers(me.id);
  const total = lines.reduce((s, l) => s + l.amount, 0);

  const submit = async () => {
    const e: Record<string, string | null> = {
      purpose: purpose.trim() ? null : t("req.err.ca.purpose"),
      date: useDate ? null : t("req.err.ca.date"),
      lines: lines.some((l) => l.amount > 0) ? null : t("req.err.ca.lines"),
    };
    setErrors(e);
    if (blocked) return appToast.error(t("req.err.ca.overdue"));
    if (Object.values(e).some(Boolean)) return;
    try {
      const r = await send.run({
        employeeId: me.id,
        category,
        purpose,
        destination,
        useDate: useDate!,
        lines,
      });
      setDone({ id: r.id });
    } catch (err) {
      appToast.error(requestError(err, t, lang));
    }
  };

  if (done)
    return (
      <SuccessScreen
        title={t("ca.successTitle")}
        message={t("ca.successBody", { name: approvers[0]?.fullName ?? "Finance" })}
        primary={{
          label: t("common.done"),
          onClick: () => navigate({ to: "/app/kasbon", replace: true }),
        }}
        secondary={{
          label: t("req.viewRequest"),
          onClick: () =>
            navigate({ to: "/app/kasbon/$id", params: { id: done.id }, replace: true }),
        }}
      >
        <ReviewCard
          rows={[
            { label: t("ca.purpose"), value: purpose },
            { label: t("ca.amount"), value: f.money(total) },
            { label: t("ca.useDate"), value: useDate ? f.weekdayDate(useDate) : "" },
          ]}
        />
      </SuccessScreen>
    );

  return (
    <Screen
      header={<Header title={t("screen.kasbon.baru")} backTo="/app/kasbon" />}
      footer={
        <PillButton block icon={HandCoins} loading={send.pending} onClick={submit}>
          {t("ca.request")}
        </PillButton>
      }
    >
      <ScreenBody>
        {blocked && (
          <Note icon={AlertTriangle} tone="danger">
            {t("req.err.ca.overdue")}
          </Note>
        )}
        <div className="flex flex-col gap-2">
          <p className="px-1 text-[15px] font-semibold text-app-ink">{t("ca.category")}</p>
          <ChoicePills
            wrap
            value={category}
            onChange={setCategory}
            options={CASH_ADVANCE_CATEGORIES.map((c) => ({
              value: c,
              label: t(`ca.cat.${slug(c)}`),
              icon: CA_CATEGORY_ICON[c],
            }))}
          />
        </div>
        <TextField
          label={t("ca.purpose")}
          placeholder={t("ca.purposePh")}
          value={purpose}
          onChange={(e) => setPurpose(e.target.value)}
          error={errors.purpose}
        />
        <TextField
          label={t("ca.destination")}
          optional
          icon={MapPin}
          placeholder={t("ca.destinationPh")}
          value={destination}
          onChange={(e) => setDestination(e.target.value)}
        />
        <DateField
          label={t("ca.useDate")}
          value={useDate}
          onChange={(d) => {
            setUseDate(d);
            setErrors((x) => ({ ...x, date: null }));
          }}
          min={today}
          max={addDaysYmd(today, 90)}
          error={errors.date}
          hint={
            useDate
              ? t("ca.dueHint", {
                  date: f.weekdayDate(addDaysYmd(useDate, SETTLEMENT_DUE_DAYS[category])),
                })
              : t("ca.dueRule", { n: SETTLEMENT_DUE_DAYS[category] })
          }
        />
        <div className="flex flex-col gap-2">
          <p className="px-1 text-[15px] font-semibold text-app-ink">{t("ca.lines")}</p>
          <LinesCard
            lines={lines}
            onEdit={(i) => setEditing(i)}
            onAdd={() => setEditing("new")}
            addLabel={t("ca.line.add")}
            totalLabel={t("ca.total")}
            error={errors.lines}
          />
        </div>
      </ScreenBody>
      <LineSheet
        open={editing !== null}
        onOpenChange={(o) => !o && setEditing(null)}
        initial={typeof editing === "number" ? (lines[editing] ?? null) : null}
        onSave={(l) => {
          setLines((xs) =>
            typeof editing === "number" ? xs.map((x, i) => (i === editing ? l : x)) : [...xs, l],
          );
          setErrors((x) => ({ ...x, lines: null }));
        }}
        onRemove={
          typeof editing === "number"
            ? () => setLines((xs) => xs.filter((_, i) => i !== editing))
            : undefined
        }
      />
    </Screen>
  );
}

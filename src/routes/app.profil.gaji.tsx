import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { Eye, EyeOff, Landmark } from "lucide-react";
import { useT } from "@/lib/app/i18n";
import { useMe } from "@/lib/app/session";
import { useApi } from "@/lib/use-api";
import { myDataChanges } from "@/lib/api/app-account";
import { Header, ListGroup, PillButton, Screen, ScreenBody, haptic } from "@/components/mobile";
import { PendingChip } from "@/components/mobile/account/bits";
import { maskTail } from "@/components/mobile/account/text";
import { FieldRow, PendingChanges } from "@/components/mobile/account/profile";

export const Route = createFileRoute("/app/profil/gaji")({
  component: PayInfo,
});

function PayInfo() {
  const me = useMe();
  const { t } = useT();
  const navigate = useNavigate();
  const q = useApi(() => myDataChanges(me.id), [me.id]);
  const [show, setShow] = useState(false);
  const pending = (q.data ?? []).filter(
    (r) => r.status === "pending" && (r.kind === "Bank account" || r.kind === "Marital status"),
  );
  const bankPending = pending.some((r) => r.kind === "Bank account");
  const toggle = () => {
    haptic();
    setShow((s) => !s);
  };
  return (
    <Screen
      header={<Header title={t("screen.profil.gaji")} backTo="/app/akun" />}
      footer={
        <PillButton
          block
          icon={Landmark}
          disabled={bankPending}
          onClick={() => navigate({ to: "/app/profil/ubah-data", search: { jenis: "bank" } })}
        >
          {bankPending ? t("pay.bankPending") : t("pay.changeBank")}
        </PillButton>
      }
    >
      <ScreenBody className="pt-3">
        <section className="relative overflow-hidden rounded-app-card bg-app-surface p-5 shadow-app-card">
          <div
            aria-hidden
            className="pointer-events-none absolute -top-16 -right-16 h-48 w-48 rounded-full bg-app-plum-tint"
          />
          <div className="relative flex items-center justify-between gap-3">
            <span className="flex items-center gap-2.5">
              <span className="flex h-10 w-10 items-center justify-center rounded-[12px] bg-app-plum-night text-white">
                <Landmark size={19} />
              </span>
              <span className="text-app-headline text-app-ink">{me.bank.name}</span>
            </span>
            {bankPending && <PendingChip />}
          </div>
          <p className="relative mt-6 text-[13px] font-semibold text-app-ink-2">
            {t("pay.account")}
          </p>
          <button
            type="button"
            onClick={toggle}
            aria-label={show ? t("profile.hide") : t("profile.show")}
            className="app-press relative -ml-1 mt-1 flex items-center gap-2.5 rounded-[12px] px-1 py-0.5"
          >
            <span className="text-[24px] leading-8 font-[750] tracking-[0.04em] text-app-ink tabular-nums">
              {show
                ? me.bank.accountNumber.replace(/(\d{4})(?=\d)/g, "$1 ")
                : maskTail(me.bank.accountNumber)}
            </span>
            {show ? (
              <EyeOff size={18} className="text-app-ink-3" />
            ) : (
              <Eye size={18} className="text-app-ink-3" />
            )}
          </button>
          <p className="relative mt-4 text-[13px] font-semibold text-app-ink-2">
            {t("pay.holder")}
          </p>
          <p className="relative mt-0.5 text-[15px] font-semibold tracking-[0.02em] text-app-ink">
            {me.bank.accountHolder}
          </p>
        </section>

        <PendingChanges requests={pending} />

        <ListGroup
          title={t("pay.tax")}
          footer={t(`pay.ptkp.${me.ptkp.split("/")[0]}`, { n: me.ptkp.split("/")[1] ?? 0 })}
        >
          <FieldRow label="NPWP" value={show ? me.npwp : maskTail(me.npwp.replace(/\D/g, ""), 4)} />
          <FieldRow
            label={t("pay.ptkpLabel")}
            value={me.ptkp}
            pending={pending.some((r) => r.kind === "Marital status")}
          />
        </ListGroup>

        <ListGroup title="BPJS" footer={t("pay.bpjsNote")}>
          <FieldRow label={t("pay.bpjsKes")} value={me.bpjsKesehatan} />
          <FieldRow label={t("pay.bpjsTk")} value={me.bpjsKetenagakerjaan} />
        </ListGroup>
      </ScreenBody>
    </Screen>
  );
}

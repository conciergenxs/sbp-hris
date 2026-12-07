import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { ArrowRight, Heart, Landmark, MapPin, Smartphone, type LucideIcon } from "lucide-react";
import { useT } from "@/lib/app/i18n";
import { useFmt } from "@/lib/app/format";
import { useMe } from "@/lib/app/session";
import { useApi, useMutation } from "@/lib/use-api";
import {
  myDataChanges,
  reviewerFor,
  submitDataChange,
  type ChangeKind,
} from "@/lib/api/app-account";
import { monthKey } from "@/mocks/dates";
import type { DataChange } from "@/mocks/employees/store";
import type { MaritalStatus } from "@/mocks/data/employees";
import {
  AttachField,
  Avatar,
  Header,
  NumberStepper,
  PillButton,
  Screen,
  ScreenBody,
  SelectField,
  SuccessScreen,
  TextAreaField,
  TextField,
  appToast,
  type Attachment,
} from "@/components/mobile";
import { Note } from "@/components/mobile/account/bits";
import { maskTail } from "@/components/mobile/account/text";
import { valueT } from "@/components/mobile/account/text";

type Jenis = "bank" | "alamat" | "status" | "hp";
const JENIS: Record<Jenis, ChangeKind> = {
  bank: "bank",
  alamat: "address",
  status: "marital",
  hp: "phone",
};

export const Route = createFileRoute("/app/profil/ubah-data")({
  validateSearch: (s: Record<string, unknown>): { jenis?: Jenis } => ({
    jenis: typeof s.jenis === "string" && s.jenis in JENIS ? (s.jenis as Jenis) : undefined,
  }),
  component: ChangeData,
});

const KIND_ICON: Record<ChangeKind, LucideIcon> = {
  bank: Landmark,
  address: MapPin,
  marital: Heart,
  phone: Smartphone,
};
const STORE_KIND: Record<ChangeKind, string> = {
  bank: "Bank account",
  address: "Address",
  marital: "Marital status",
  phone: "Phone number",
};
const BANKS = ["BCA", "Mandiri", "BRI", "BNI", "BSI", "CIMB Niaga", "Permata", "Danamon"];
const MARITAL: MaritalStatus[] = ["Single", "Married", "Divorced", "Widowed"];

function ptkpFor(m: MaritalStatus, kids: number) {
  return `${m === "Married" ? "K" : "TK"}/${Math.min(3, kids)}`;
}

function ChangeData() {
  const me = useMe();
  const { t } = useT();
  const f = useFmt();
  const navigate = useNavigate();
  const { jenis } = Route.useSearch();
  const existing = useApi(() => myDataChanges(me.id), [me.id]);
  const send = useMutation(submitDataChange);
  const reviewer = useMemo(() => reviewerFor(me.id), [me.id]);

  const [kind, setKind] = useState<ChangeKind | null>(jenis ? JENIS[jenis] : null);
  const [bank, setBank] = useState<string | null>(null);
  const [account, setAccount] = useState("");
  const [address, setAddress] = useState("");
  const [city, setCity] = useState(me.city);
  const [marital, setMarital] = useState<MaritalStatus | null>(null);
  const [kids, setKids] = useState(me.children);
  const [phone, setPhone] = useState("");
  const [note, setNote] = useState("");
  const [files, setFiles] = useState<Attachment[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [done, setDone] = useState(false);

  const blocked =
    kind &&
    (existing.data ?? []).some((r) => r.status === "pending" && r.kind === STORE_KIND[kind]);
  const needsProof = kind === "bank" || kind === "marital";

  const changes: DataChange[] = useMemo(() => {
    if (!kind) return [];
    const out: DataChange[] = [];
    if (kind === "bank") {
      if (bank && bank !== me.bank.name)
        out.push({ field: "bank.name", label: "Bank", from: me.bank.name, to: bank });
      if (account && account !== me.bank.accountNumber)
        out.push({
          field: "bank.accountNumber",
          label: "Account number",
          from: me.bank.accountNumber,
          to: account,
        });
    } else if (kind === "address") {
      if (address.trim() && address.trim() !== me.address)
        out.push({ field: "address", label: "Address", from: me.address, to: address.trim() });
      if (city.trim() && city.trim() !== me.city)
        out.push({ field: "city", label: "City", from: me.city, to: city.trim() });
    } else if (kind === "marital") {
      const m = marital ?? me.maritalStatus;
      if (m !== me.maritalStatus)
        out.push({
          field: "maritalStatus",
          label: "Marital status",
          from: me.maritalStatus,
          to: m,
        });
      if (kids !== me.children)
        out.push({
          field: "children",
          label: "Children",
          from: String(me.children),
          to: String(kids),
        });
      const p = ptkpFor(m, kids);
      if (out.length && p !== me.ptkp)
        out.push({ field: "ptkp", label: "PTKP status", from: me.ptkp, to: p });
    } else if (kind === "phone") {
      const v = phone.replace(/[^\d+]/g, "");
      if (v && v !== me.phone)
        out.push({ field: "phone", label: "Mobile phone", from: me.phone, to: v });
    }
    return out;
  }, [kind, bank, account, address, city, marital, kids, phone, me]);

  const submit = async () => {
    const e: Record<string, string> = {};
    if (!kind) e.kind = t("change.kindRequired");
    if (kind === "bank") {
      if (!bank) e.bank = t("change.bankRequired");
      if (account.replace(/\D/g, "").length < 8) e.account = t("change.accountInvalid");
    }
    if (kind === "address" && address.trim().length < 12) e.address = t("change.addressInvalid");
    if (kind === "phone" && phone.replace(/\D/g, "").length < 10)
      e.phone = t("change.phoneInvalid");
    if (kind && !e.bank && !e.account && !e.address && !e.phone && !changes.length)
      e.kind = t("change.nothing");
    if (!note.trim()) e.note = t("change.noteRequired");
    if (needsProof && !files.length) e.files = t(`change.proofRequired.${kind}`);
    setErrors(e);
    if (Object.keys(e).length) return;
    try {
      await send.run({
        employeeId: me.id,
        kind: kind!,
        changes,
        note,
        attachment: files[0] ?? null,
      });
      setDone(true);
    } catch (err) {
      appToast.error((err as Error).message);
    }
  };

  if (done)
    return (
      <SuccessScreen
        title={t("change.sent")}
        message={t("change.sentBody", { name: reviewer.fullName })}
        primary={{
          label: t("common.done"),
          onClick: () => navigate({ to: "/app/akun", replace: true }),
        }}
        secondary={{
          label: t("change.viewRequests"),
          onClick: () =>
            navigate({
              to: "/app/kotak-masuk",
              search: { tab: "pengajuan" } as never,
              replace: true,
            }),
        }}
      />
    );

  return (
    <Screen
      header={<Header title={t("screen.profil.ubah-data")} backTo="/app/akun" />}
      footer={
        <PillButton block loading={send.pending} disabled={!!blocked} onClick={submit}>
          {t("change.submit")}
        </PillButton>
      }
    >
      <ScreenBody className="gap-6 pt-3">
        <SelectField
          label={t("change.kind")}
          placeholder={t("change.kindPlaceholder")}
          sheetTitle={t("change.kindSheet")}
          value={kind}
          error={errors.kind}
          onChange={(v) => {
            setKind(v);
            setErrors({});
            setFiles([]);
          }}
          options={(Object.keys(KIND_ICON) as ChangeKind[]).map((k) => ({
            value: k,
            label: t(`change.kind.${STORE_KIND[k].replace(/\s+/g, "-").toLowerCase()}`),
            hint: t(`change.kindHint.${k}`),
            icon: KIND_ICON[k],
            tone: "slate",
          }))}
        />

        {blocked && <Note tone="warning">{t("change.blocked")}</Note>}

        {kind && !blocked && (
          <>
            <section>
              <p className="mb-2 px-1 text-[15px] font-semibold text-app-ink">
                {t("change.current")}
              </p>
              <div className="rounded-app-field bg-app-sunken px-4 py-3.5 text-[15px] leading-[22px] text-app-ink-2">
                {kind === "bank" &&
                  `${me.bank.name} ${maskTail(me.bank.accountNumber)}, ${me.bank.accountHolder}`}
                {kind === "address" && `${me.address}, ${me.city}`}
                {kind === "marital" &&
                  `${valueT(t, "marital", me.maritalStatus)}, ${t("change.kids", { n: me.children })}, PTKP ${me.ptkp}`}
                {kind === "phone" && me.phone}
              </div>
            </section>

            {kind === "bank" && (
              <>
                <SelectField
                  label={t("change.bank")}
                  value={bank}
                  onChange={setBank}
                  error={errors.bank}
                  options={BANKS.map((b) => ({ value: b, label: b }))}
                />
                <TextField
                  label={t("change.account")}
                  inputMode="numeric"
                  value={account}
                  onChange={(e) => setAccount(e.target.value.replace(/\D/g, ""))}
                  error={errors.account}
                  hint={t("change.holderHint", { name: me.bank.accountHolder })}
                />
              </>
            )}

            {kind === "address" && (
              <>
                <TextAreaField
                  label={t("change.newAddress")}
                  value={address}
                  maxLength={160}
                  placeholder={t("change.addressPlaceholder")}
                  onChange={(e) => setAddress(e.target.value)}
                  error={errors.address}
                />
                <TextField
                  label={t("change.city")}
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                />
              </>
            )}

            {kind === "marital" && (
              <>
                <SelectField
                  label={t("change.newMarital")}
                  value={marital ?? me.maritalStatus}
                  onChange={setMarital}
                  options={MARITAL.map((m) => ({ value: m, label: valueT(t, "marital", m) }))}
                />
                <NumberStepper
                  label={t("change.children")}
                  hint={t("change.childrenHint")}
                  value={kids}
                  onChange={setKids}
                  min={0}
                  max={10}
                />
              </>
            )}

            {kind === "phone" && (
              <TextField
                label={t("change.newPhone")}
                type="tel"
                inputMode="tel"
                placeholder="08xx xxxx xxxx"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                error={errors.phone}
              />
            )}

            <TextAreaField
              label={t("change.note")}
              value={note}
              placeholder={t(`change.notePlaceholder.${kind}`)}
              onChange={(e) => setNote(e.target.value)}
              error={errors.note}
            />

            <AttachField
              label={t(`change.proof.${kind}`)}
              optional={!needsProof}
              value={files}
              onChange={setFiles}
              max={1}
              error={errors.files}
            />

            {changes.length > 0 && (
              <section className="rounded-app-card bg-app-surface p-5 shadow-app-card">
                <p className="text-app-headline text-app-ink">{t("change.summary")}</p>
                <div className="mt-3 flex flex-col gap-3">
                  {changes.map((c) => (
                    <div key={c.field}>
                      <p className="text-[14px] font-semibold text-app-ink-2">
                        {t(`change.field.${c.field}`)}
                      </p>
                      <p className="mt-0.5 text-[14px] text-app-ink-3 line-through decoration-app-ink-3/50">
                        {c.field === "maritalStatus" ? valueT(t, "marital", c.from) : c.from}
                      </p>
                      <p className="flex items-start gap-1.5 text-[15px] font-semibold text-app-ink">
                        <ArrowRight size={14} className="mt-1 shrink-0 text-app-ink-3" />
                        <span className="min-w-0">
                          {c.field === "maritalStatus" ? valueT(t, "marital", c.to) : c.to}
                        </span>
                      </p>
                    </div>
                  ))}
                </div>
                {kind === "marital" && changes.some((c) => c.field === "ptkp") && (
                  <p className="mt-3 text-app-footnote text-app-ink-2">
                    {t("change.ptkpNote", { month: f.month(monthKey(1)) })}
                  </p>
                )}
                <div className="mt-4 flex items-center gap-3 border-t border-app-line pt-4">
                  <Avatar employee={reviewer} size={36} />
                  <p className="min-w-0 flex-1 text-app-subhead text-app-ink-2">
                    {t("change.reviewer", { name: reviewer.fullName })}
                  </p>
                </div>
              </section>
            )}
          </>
        )}
      </ScreenBody>
    </Screen>
  );
}

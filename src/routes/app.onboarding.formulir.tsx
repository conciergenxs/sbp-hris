import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { cn } from "@/lib/app/cn";
import { useT } from "@/lib/app/i18n";
import { useMe } from "@/lib/app/session";
import { useApi, useMutation } from "@/lib/use-api";
import { myOnboarding, submitOnboardingForm } from "@/lib/api/app-account";
import { branchById } from "@/mocks/data/company";
import {
  Header,
  NumberStepper,
  PillButton,
  Screen,
  ScreenBody,
  SectionTitle,
  SelectField,
  SuccessScreen,
  TextField,
  appToast,
  haptic,
} from "@/components/mobile";
import { Note } from "@/components/mobile/account/bits";
import { valueT } from "@/components/mobile/account/text";

export const Route = createFileRoute("/app/onboarding/formulir")({
  component: OnboardingForm,
});

const SIZES = ["S", "M", "L", "XL", "XXL"];
const RELATIONS = ["Spouse", "Parent", "Sibling", "Child", "Relative", "Friend"];

function OnboardingForm() {
  const me = useMe();
  const { t } = useT();
  const navigate = useNavigate();
  const q = useApi(() => myOnboarding(me.id), [me.id]);
  const send = useMutation(submitOnboardingForm);
  const site = branchById(me.branchId);
  const needsShoes = site?.kind !== "office";
  const prev = q.data?.form;

  const [name, setName] = useState(me.emergencyContact.name);
  const [relation, setRelation] = useState<string | null>(me.emergencyContact.relation);
  const [phone, setPhone] = useState(me.emergencyContact.phone);
  const [bpjs, setBpjs] = useState(me.bpjsKesehatan);
  const [faskes, setFaskes] = useState(prev?.faskes ?? "");
  const [shirt, setShirt] = useState<string | null>(prev?.shirtSize ?? null);
  const [shoe, setShoe] = useState(prev?.shoeSize ?? (me.gender === "Male" ? 41 : 38));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [done, setDone] = useState(false);
  const relOptions = useMemo(
    () => RELATIONS.map((r) => ({ value: r, label: valueT(t, "relation", r) })),
    [t],
  );

  const submit = async () => {
    const e: Record<string, string> = {};
    if (!name.trim()) e.name = t("ec.nameRequired");
    if (!relation) e.relation = t("ec.relationRequired");
    if (phone.replace(/\D/g, "").length < 9) e.phone = t("ec.phoneInvalid");
    if (!shirt) e.shirt = t("form.sizeRequired");
    setErrors(e);
    if (Object.keys(e).length) return;
    try {
      await send.run(me.id, {
        emergency: { name, relation: relation!, phone },
        bpjsKesehatan: bpjs,
        faskes,
        shirtSize: shirt!,
        shoeSize: needsShoes ? shoe : 0,
      });
      setDone(true);
    } catch (err) {
      appToast.error((err as Error).message);
    }
  };

  if (done)
    return (
      <SuccessScreen
        title={t("form.sent")}
        message={t("form.sentBody")}
        primary={{
          label: t("form.backToOnboarding"),
          onClick: () => navigate({ to: "/app/onboarding", replace: true }),
        }}
      />
    );

  return (
    <Screen
      header={<Header title={t("screen.onboarding.formulir")} backTo="/app/onboarding" />}
      footer={
        <PillButton block loading={send.pending} onClick={submit}>
          {prev ? t("form.update") : t("form.submit")}
        </PillButton>
      }
    >
      <ScreenBody className="gap-6 pt-3">
        <Note>{t("form.intro")}</Note>

        <section className="flex flex-col gap-4">
          <SectionTitle title={t("screen.profil.kontak-darurat")} className="mb-0" />
          <TextField
            label={t("ec.name")}
            value={name}
            onChange={(e) => setName(e.target.value)}
            error={errors.name}
          />
          <SelectField
            label={t("ec.relation")}
            value={relation}
            onChange={setRelation}
            options={relOptions}
            error={errors.relation}
          />
          <TextField
            label={t("ec.phone")}
            type="tel"
            inputMode="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            error={errors.phone}
          />
        </section>

        <section className="flex flex-col gap-4">
          <SectionTitle title="BPJS Kesehatan" className="mb-0" />
          <TextField
            label={t("form.bpjsNo")}
            inputMode="numeric"
            value={bpjs}
            onChange={(e) => setBpjs(e.target.value.replace(/\D/g, ""))}
            hint={t("form.bpjsHint")}
          />
          <TextField
            label={t("form.faskes")}
            optional
            placeholder={t("form.faskesPlaceholder")}
            value={faskes}
            onChange={(e) => setFaskes(e.target.value)}
          />
        </section>

        <section className="flex flex-col gap-4">
          <SectionTitle title={t("form.uniform")} className="mb-0" />
          <div className="flex flex-col gap-2">
            <p className="px-1 text-[15px] font-semibold text-app-ink">{t("form.shirt")}</p>
            <div className="grid grid-cols-5 gap-2">
              {SIZES.map((s) => (
                <button
                  key={s}
                  type="button"
                  aria-pressed={shirt === s}
                  onClick={() => {
                    haptic();
                    setShirt(s);
                    setErrors((x) => ({ ...x, shirt: "" }));
                  }}
                  className={cn(
                    "app-press h-14 rounded-app-field text-[16px] font-bold transition-colors",
                    shirt === s
                      ? "bg-app-plum text-white shadow-[0_6px_14px_-6px_rgb(101_39_97/0.7)]"
                      : "border border-app-line bg-app-surface text-app-ink",
                  )}
                >
                  {s}
                </button>
              ))}
            </div>
            {errors.shirt && (
              <p className="px-1 text-app-footnote font-medium text-app-danger">{errors.shirt}</p>
            )}
          </div>
          {needsShoes && (
            <NumberStepper
              label={t("form.shoe")}
              hint={t("form.shoeHint")}
              value={shoe}
              onChange={setShoe}
              min={35}
              max={47}
            />
          )}
        </section>
      </ScreenBody>
    </Screen>
  );
}

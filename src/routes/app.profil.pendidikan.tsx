import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { BriefcaseBusiness, GraduationCap } from "lucide-react";
import { useT } from "@/lib/app/i18n";
import { useMe } from "@/lib/app/session";
import { useApi, useMutation } from "@/lib/use-api";
import { addEducation, addExperience, getBackground } from "@/lib/api/employees";
import { today } from "@/mocks/dates";
import {
  BottomSheet,
  Header,
  ListGroup,
  ListRow,
  PillButton,
  Screen,
  ScreenBody,
  SectionTitle,
  SelectField,
  SkeletonList,
  TextField,
  appToast,
} from "@/components/mobile";
import { LoadError } from "@/components/mobile/account/bits";

export const Route = createFileRoute("/app/profil/pendidikan")({
  component: Background,
});

const LEVELS = ["SD", "SMP", "SMA", "SMK", "D3", "S1", "S2"];

function Background() {
  const me = useMe();
  const { t } = useT();
  const q = useApi(() => getBackground(me.id), [me.id]);
  const [sheet, setSheet] = useState<null | "edu" | "exp">(null);
  const edu = [...(q.data?.education ?? [])].sort((a, b) => b.endYear - a.endYear);
  const exp = [...(q.data?.experience ?? [])].sort((a, b) => b.to.localeCompare(a.to));
  return (
    <Screen header={<Header title={t("screen.profil.pendidikan")} backTo="/app/akun" />}>
      <ScreenBody className="pt-3">
        {q.error ? (
          <LoadError onRetry={q.reload} />
        ) : !q.data ? (
          <SkeletonList rows={3} />
        ) : (
          <>
            <section>
              <SectionTitle
                title={t("edu.formal")}
                action={t("edu.addShort")}
                onAction={() => setSheet("edu")}
              />
              <ListGroup>
                {edu.map((e) => (
                  <ListRow
                    key={e.id}
                    icon={GraduationCap}
                    tone="violet"
                    title={e.institution}
                    subtitle={[e.level, e.major !== "-" ? e.major : null]
                      .filter(Boolean)
                      .join(", ")}
                    value={`${e.startYear}–${e.endYear}`}
                  />
                ))}
              </ListGroup>
            </section>

            <section>
              <SectionTitle
                title={t("edu.experience")}
                action={t("edu.addShort")}
                onAction={() => setSheet("exp")}
              />
              <ListGroup>
                {exp.length ? (
                  exp.map((x) => (
                    <ListRow
                      key={x.id}
                      icon={BriefcaseBusiness}
                      tone="blue"
                      title={x.company}
                      subtitle={x.position}
                      value={`${x.from.slice(0, 4)}–${x.to.slice(0, 4)}`}
                    />
                  ))
                ) : (
                  <p className="px-4 py-5 text-app-callout text-app-ink-2">
                    {t("edu.noExperience")}
                  </p>
                )}
              </ListGroup>
            </section>
          </>
        )}
      </ScreenBody>
      <EducationSheet open={sheet === "edu"} onClose={() => setSheet(null)} />
      <ExperienceSheet open={sheet === "exp"} onClose={() => setSheet(null)} />
    </Screen>
  );
}

const thisYear = () => today().getFullYear();

function EducationSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const me = useMe();
  const { t } = useT();
  const m = useMutation(addEducation);
  const [level, setLevel] = useState<string | null>(null);
  const [inst, setInst] = useState("");
  const [major, setMajor] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const reset = () => {
    setLevel(null);
    setInst("");
    setMajor("");
    setFrom("");
    setTo("");
    setErrors({});
  };
  const submit = async () => {
    const e: Record<string, string> = {};
    const a = Number(from);
    const b = Number(to);
    if (!level) e.level = t("edu.levelRequired");
    if (!inst.trim()) e.inst = t("edu.instRequired");
    if (!a || a < 1960 || a > thisYear()) e.from = t("edu.yearInvalid");
    if (!b || b < a || b > thisYear() + 6) e.to = t("edu.yearInvalid");
    setErrors(e);
    if (Object.keys(e).length) return;
    await m.run(me.id, {
      level: level!,
      institution: inst.trim(),
      major: major.trim() || "-",
      startYear: a,
      endYear: b,
      gpa: "-",
    });
    appToast.success(t("edu.added"));
    onClose();
    reset();
  };
  return (
    <BottomSheet
      open={open}
      onOpenChange={(o) => !o && onClose()}
      title={t("edu.add")}
      footer={
        <PillButton block loading={m.pending} onClick={submit}>
          {t("common.save")}
        </PillButton>
      }
    >
      <div className="flex flex-col gap-4 pb-2">
        <SelectField
          label={t("edu.level")}
          value={level}
          options={LEVELS.map((l) => ({ value: l, label: l }))}
          onChange={setLevel}
          error={errors.level}
        />
        <TextField
          label={t("edu.institution")}
          value={inst}
          onChange={(e) => setInst(e.target.value)}
          error={errors.inst}
        />
        <TextField
          label={t("edu.major")}
          optional
          value={major}
          onChange={(e) => setMajor(e.target.value)}
        />
        <div className="grid grid-cols-2 gap-3">
          <TextField
            label={t("edu.from")}
            inputMode="numeric"
            maxLength={4}
            placeholder="2015"
            value={from}
            onChange={(e) => setFrom(e.target.value.replace(/\D/g, ""))}
            error={errors.from}
          />
          <TextField
            label={t("edu.to")}
            inputMode="numeric"
            maxLength={4}
            placeholder="2018"
            value={to}
            onChange={(e) => setTo(e.target.value.replace(/\D/g, ""))}
            error={errors.to}
          />
        </div>
      </div>
    </BottomSheet>
  );
}

function ExperienceSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const me = useMe();
  const { t } = useT();
  const m = useMutation(addExperience);
  const [company, setCompany] = useState("");
  const [position, setPosition] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const submit = async () => {
    const e: Record<string, string> = {};
    const a = Number(from);
    const b = Number(to);
    if (!company.trim()) e.company = t("edu.companyRequired");
    if (!position.trim()) e.position = t("edu.positionRequired");
    if (!a || a < 1970 || a > thisYear()) e.from = t("edu.yearInvalid");
    if (!b || b < a || b > thisYear()) e.to = t("edu.yearInvalid");
    setErrors(e);
    if (Object.keys(e).length) return;
    await m.run(me.id, {
      company: company.trim(),
      position: position.trim(),
      from: `${a}-01`,
      to: `${b}-12`,
    });
    appToast.success(t("edu.expAdded"));
    onClose();
    setCompany("");
    setPosition("");
    setFrom("");
    setTo("");
  };
  return (
    <BottomSheet
      open={open}
      onOpenChange={(o) => !o && onClose()}
      title={t("edu.addExperience")}
      footer={
        <PillButton block loading={m.pending} onClick={submit}>
          {t("common.save")}
        </PillButton>
      }
    >
      <div className="flex flex-col gap-4 pb-2">
        <TextField
          label={t("edu.company")}
          value={company}
          onChange={(e) => setCompany(e.target.value)}
          error={errors.company}
        />
        <TextField
          label={t("edu.positionLabel")}
          value={position}
          onChange={(e) => setPosition(e.target.value)}
          error={errors.position}
        />
        <div className="grid grid-cols-2 gap-3">
          <TextField
            label={t("edu.from")}
            inputMode="numeric"
            maxLength={4}
            placeholder="2018"
            value={from}
            onChange={(e) => setFrom(e.target.value.replace(/\D/g, ""))}
            error={errors.from}
          />
          <TextField
            label={t("edu.to")}
            inputMode="numeric"
            maxLength={4}
            placeholder="2021"
            value={to}
            onChange={(e) => setTo(e.target.value.replace(/\D/g, ""))}
            error={errors.to}
          />
        </div>
      </div>
    </BottomSheet>
  );
}

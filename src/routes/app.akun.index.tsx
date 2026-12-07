import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import {
  BriefcaseBusiness,
  Camera,
  ChevronRight,
  DoorOpen,
  FileWarning,
  FolderOpen,
  GraduationCap,
  Landmark,
  LifeBuoy,
  LogOut,
  Mail,
  MessageCircle,
  PhoneCall,
  QrCode,
  Rocket,
  Settings,
  UserRound,
  Users,
  Wallet,
} from "lucide-react";
import { useT } from "@/lib/app/i18n";
import { useFmt } from "@/lib/app/format";
import { useAppSession, useMe } from "@/lib/app/session";
import { useApi } from "@/lib/use-api";
import { companyOf, positionOf, siteOf } from "@/lib/api/app";
import {
  isNewJoiner,
  kindOf,
  myDataChanges,
  myOnboarding,
  myReprimands,
  reviewerFor,
  tenureOf,
  workEmailOf,
} from "@/lib/api/app-account";
import {
  AppLink,
  Avatar,
  BottomSheet,
  Card,
  IconButton,
  IconTile,
  ListGroup,
  ListRow,
  LiveStatus,
  PillButton,
  Screen,
  ScreenBody,
  SheetOption,
} from "@/components/mobile";
import { Qr } from "@/components/mobile/account/bits";
import { maskTail } from "@/components/mobile/account/text";

export const Route = createFileRoute("/app/akun/")({
  component: Account,
});

function Account() {
  const me = useMe();
  const { t } = useT();
  const { signOut } = useAppSession();
  const navigate = useNavigate();
  const changes = useApi(() => myDataChanges(me.id), [me.id]);
  const sp = useApi(() => myReprimands(me.id), [me.id]);
  const joiner = useMemo(() => isNewJoiner(me), [me]);
  const [qr, setQr] = useState(false);
  const [help, setHelp] = useState(false);
  const [leave, setLeave] = useState(false);

  const pending = (changes.data ?? []).filter((c) => c.status === "pending");
  const activeSp = (sp.data ?? []).filter((r) => r.status === "Active").length;

  return (
    <Screen onRefresh={() => Promise.all([changes.reload(), sp.reload()])}>
      <ScreenBody className="pt-[calc(var(--app-sat)+8px)]">
        <IdCard onQr={() => setQr(true)} />

        {joiner && <OnboardingCard />}

        <ListGroup title={t("account.profile")}>
          <ListRow
            icon={UserRound}
            tone="plum"
            title={t("screen.profil.pribadi")}
            subtitle={t("account.personalHint")}
            to="/app/profil/pribadi"
            meta={
              pending.some((c) => ["address", "marital", "phone"].includes(kindOf(c))) ? (
                <LiveStatus>{t("profile.pendingHr")}</LiveStatus>
              ) : undefined
            }
          />
          <ListRow
            icon={BriefcaseBusiness}
            tone="blue"
            title={t("screen.profil.pekerjaan")}
            subtitle={`${positionOf(me)}`}
            to="/app/profil/pekerjaan"
          />
          <ListRow
            icon={Users}
            tone="teal"
            title={t("screen.profil.keluarga")}
            subtitle={t("account.familyHint")}
            to="/app/profil/keluarga"
          />
          <ListRow
            icon={GraduationCap}
            tone="violet"
            title={t("screen.profil.pendidikan")}
            subtitle={t("account.educationHint")}
            to="/app/profil/pendidikan"
          />
          <ListRow
            icon={PhoneCall}
            tone="orange"
            title={t("screen.profil.kontak-darurat")}
            subtitle={me.emergencyContact.name}
            to="/app/profil/kontak-darurat"
          />
          <ListRow
            icon={Landmark}
            tone="slate"
            title={t("screen.profil.gaji")}
            subtitle={`${me.bank.name} ${maskTail(me.bank.accountNumber)}`}
            to="/app/profil/gaji"
            meta={
              pending.some((c) => c.kind === "Bank account") ? (
                <LiveStatus>{t("profile.pendingHr")}</LiveStatus>
              ) : undefined
            }
          />
        </ListGroup>

        <ListGroup title={t("account.docs")}>
          <ListRow
            icon={Wallet}
            tone="magenta"
            title={t("screen.slip-gaji")}
            subtitle={t("account.payslipHint")}
            to="/app/slip-gaji"
          />
          <ListRow
            icon={FolderOpen}
            tone="blue"
            title={t("account.myDocs")}
            subtitle={t("account.docsHint")}
            to="/app/dokumen"
          />
          <ListRow
            icon={FileWarning}
            tone="rose"
            title={t("screen.akun.surat-peringatan")}
            subtitle={activeSp ? t("account.spActive", { n: activeSp }) : t("account.spNone")}
            to="/app/akun/surat-peringatan"
          />
        </ListGroup>

        <ListGroup title={t("account.more")}>
          <ListRow
            icon={Settings}
            tone="slate"
            title={t("screen.akun.pengaturan")}
            subtitle={t("account.settingsHint")}
            to="/app/akun/pengaturan"
          />
          <ListRow
            icon={LifeBuoy}
            tone="green"
            title={t("account.help")}
            subtitle={t("account.helpHint")}
            onClick={() => setHelp(true)}
          />
          <ListRow
            icon={DoorOpen}
            tone="rose"
            title={t("request.resign")}
            subtitle={t("request.resign.hint")}
            to="/app/resign"
          />
        </ListGroup>

        <ListGroup>
          <ListRow
            icon={LogOut}
            title={t("account.signOut")}
            destructive
            chevron={false}
            onClick={() => setLeave(true)}
          />
        </ListGroup>

        <p className="-mt-2 text-center text-app-footnote text-app-ink-3">
          SBP People 1.0 (2026.12)
        </p>
      </ScreenBody>

      <QrSheet open={qr} onOpenChange={setQr} />
      <HelpSheet open={help} onOpenChange={setHelp} />
      <BottomSheet
        open={leave}
        onOpenChange={setLeave}
        icon={LogOut}
        tone="rose"
        title={t("account.signOutTitle")}
        description={t("account.signOutBody")}
        footer={
          <>
            <PillButton
              block
              variant="destructive"
              onClick={() => {
                setLeave(false);
                signOut();
                navigate({ to: "/app/masuk", replace: true });
              }}
            >
              {t("account.signOut")}
            </PillButton>
            <PillButton block variant="ghost" onClick={() => setLeave(false)}>
              {t("common.cancel")}
            </PillButton>
          </>
        }
      />
    </Screen>
  );
}

// ── Digital ID card ─────────────────────────────────────────────────────────

function IdCard({ onQr }: { onQr: () => void }) {
  const me = useMe();
  const { t } = useT();
  const f = useFmt();
  const ten = tenureOf(me);
  return (
    <section className="app-hero-surface relative isolate overflow-hidden rounded-app-hero p-5 text-white shadow-app-hero">
      <span
        aria-hidden
        className="pointer-events-none absolute inset-x-6 top-0 h-px bg-gradient-to-r from-transparent via-white/40 to-transparent"
      />
      <svg
        aria-hidden
        viewBox="0 0 200 200"
        className="pointer-events-none absolute -right-16 -bottom-20 h-[260px] w-[260px] text-white/[0.05]"
      >
        <circle cx="100" cy="100" r="98" fill="none" stroke="currentColor" strokeWidth="1.5" />
        <circle cx="100" cy="100" r="72" fill="none" stroke="currentColor" strokeWidth="1.5" />
        <circle cx="100" cy="100" r="46" fill="none" stroke="currentColor" strokeWidth="1.5" />
      </svg>
      <div className="flex items-center gap-2.5">
        <img src="/brand/sbp-mark.png" alt="" className="h-7 w-7" />
        <p className="min-w-0 flex-1 truncate text-[14px] font-semibold text-white/75">
          {companyOf(me)}
        </p>
        <IconButton icon={QrCode} label={t("account.qrTitle")} tone="glass" onClick={onQr} />
      </div>
      <div className="mt-5 flex items-center gap-4">
        <AppLink
          to="/app/profil/foto"
          aria-label={t("screen.profil.foto")}
          className="app-press relative shrink-0 rounded-full"
        >
          <Avatar employee={me} size={76} className="ring-[3px] ring-white/25" />
          <span className="absolute -right-0.5 -bottom-0.5 flex h-7 w-7 items-center justify-center rounded-full bg-white text-app-plum-night shadow-app-raised">
            <Camera size={14} strokeWidth={2.4} />
          </span>
        </AppLink>
        <div className="min-w-0 flex-1">
          <h1 className="text-app-title2 text-white">{me.fullName}</h1>
          <p className="mt-0.5 truncate text-[15px] font-medium text-white/70">{positionOf(me)}</p>
          <p className="truncate text-[14px] text-white/55">{siteOf(me)}</p>
        </div>
      </div>
      <div className="mt-5 grid grid-cols-[1.15fr_1fr_1.2fr] rounded-[20px] bg-white/[0.08] py-3 backdrop-blur-sm">
        <Cell label={t("account.id")} value={me.employeeId} />
        <Cell
          label={t("account.joined")}
          value={f.date(me.joinDate).replace(/^\d+ /, "")}
          divider
        />
        <Cell
          label={t("account.tenure")}
          value={
            ten.years
              ? t("account.tenureYm", { y: ten.years, m: ten.months })
              : t("account.tenureM", { m: ten.months })
          }
          divider
        />
      </div>
    </section>
  );
}

function Cell({ label, value, divider }: { label: string; value: string; divider?: boolean }) {
  return (
    <div
      className={
        divider
          ? "relative min-w-0 px-1.5 text-center before:absolute before:top-1 before:bottom-1 before:left-0 before:w-px before:bg-white/15"
          : "min-w-0 px-1.5 text-center"
      }
    >
      <p className="truncate text-[12px] leading-4 font-semibold text-white/55">{label}</p>
      <p className="mt-1 truncate text-[15px] leading-5 font-bold text-white tabular-nums">
        {value}
      </p>
    </div>
  );
}

// ── New joiner ──────────────────────────────────────────────────────────────

function OnboardingCard() {
  const me = useMe();
  const { t } = useT();
  const q = useApi(() => myOnboarding(me.id), [me.id]);
  if (!q.data) return null;
  const mine = [
    ...q.data.myTasks.map((x) => x.done),
    ...q.data.assigned.map((x) => x.status === "Done"),
  ];
  const done = mine.filter(Boolean).length;
  const total = mine.length;
  return (
    <Card to="/app/onboarding" className="flex items-center gap-4">
      <IconTile icon={Rocket} tone="amber" size="lg" />
      <div className="min-w-0 flex-1">
        <p className="text-app-headline text-app-ink">{t("account.onboardingTitle")}</p>
        <p className="mt-0.5 text-app-subhead text-app-ink-2">
          {t("onb.progress", { done, total })}
        </p>
        <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-app-sunken">
          <span
            className="block h-full rounded-full bg-app-amber transition-[width] duration-700 ease-app-spring"
            style={{ width: `${(done / Math.max(1, total)) * 100}%` }}
          />
        </div>
      </div>
      <ChevronRight size={18} strokeWidth={2.2} className="-mr-1 shrink-0 text-app-ink-3" />
    </Card>
  );
}

// ── Sheets ──────────────────────────────────────────────────────────────────

function QrSheet({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const me = useMe();
  const { t } = useT();
  return (
    <BottomSheet open={open} onOpenChange={onOpenChange} title={t("account.qrTitle")}>
      <div className="flex flex-col items-center pt-2 pb-4 text-center">
        <div className="rounded-[28px] bg-app-surface p-5 shadow-app-raised ring-1 ring-app-line">
          <Qr value={`SBP-EMP:${me.employeeId}`} size={200} />
        </div>
        <div className="mt-5 flex items-center gap-3">
          <Avatar employee={me} size={40} />
          <div className="text-left">
            <p className="text-app-headline text-app-ink">{me.fullName}</p>
            <p className="text-app-subhead text-app-ink-2 tabular-nums">{me.employeeId}</p>
          </div>
        </div>
        <p className="mt-4 max-w-[280px] text-app-callout text-app-ink-2">{t("account.qrBody")}</p>
      </div>
    </BottomSheet>
  );
}

function HelpSheet({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const me = useMe();
  const { t } = useT();
  const hr = useMemo(() => reviewerFor(me.id), [me.id]);
  const wa = `https://wa.me/62${hr.phone.replace(/^0/, "").replace(/\D/g, "")}`;
  return (
    <BottomSheet
      open={open}
      onOpenChange={onOpenChange}
      icon={LifeBuoy}
      tone="green"
      title={t("account.helpTitle")}
      description={t("account.helpBody", { name: hr.fullName })}
    >
      <div className="-mx-2 mt-2 flex flex-col gap-0.5">
        <SheetOption
          leading={<Avatar employee={hr} size={40} />}
          title={t("account.helpWa", { name: hr.firstName })}
          hint={t("account.helpWaHint")}
          onClick={() => window.open(wa, "_blank", "noopener")}
          trailing={<MessageCircle size={20} className="shrink-0 text-app-success" />}
        />
        <SheetOption
          icon={Mail}
          tone="blue"
          title={t("account.helpEmail")}
          hint={workEmailOf(hr)}
          onClick={() => window.open(`mailto:${workEmailOf(hr)}`, "_self")}
        />
      </div>
    </BottomSheet>
  );
}

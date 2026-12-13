import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { Camera, ChevronRight, LogOut, Rocket } from "lucide-react";
import { useT } from "@/lib/app/i18n";
import { useFmt } from "@/lib/app/format";
import { useAppSession, useMe } from "@/lib/app/session";
import { useApi } from "@/lib/use-api";
import { positionOf, siteOf } from "@/lib/api/app";
import { entityById } from "@/mocks/data/company";
import {
  isNewJoiner,
  kindOf,
  myDataChanges,
  myOnboarding,
  myReprimands,
  tenureOf,
} from "@/lib/api/app-account";
import {
  Avatar,
  BottomSheet,
  Card,
  Header,
  IconTile,
  ListGroup,
  ListRow,
  LiveStatus,
  PillButton,
  Screen,
  ScreenBody,
} from "@/components/mobile";
import { IllustratedTile, type IllustratedKey } from "@/components/mobile/illustrated-icons";
import { maskTail } from "@/components/mobile/account/text";
import { PhotoSheet } from "@/components/mobile/account/photo-sheet";
import { PlumCard } from "@/components/mobile/requests";

export const Route = createFileRoute("/app/akun/")({
  component: Account,
});

function Account() {
  const me = useMe();
  const { t } = useT();
  const { signOut } = useAppSession();
  const changes = useApi(() => myDataChanges(me.id), [me.id]);
  const sp = useApi(() => myReprimands(me.id), [me.id]);
  const joiner = useMemo(() => isNewJoiner(me), [me]);
  const [leave, setLeave] = useState(false);
  const [photo, setPhoto] = useState(false);

  const pending = (changes.data ?? []).filter((c) => c.status === "pending");
  const activeSp = (sp.data ?? []).filter((r) => r.status === "Active").length;

  return (
    <Screen
      header={<Header large back={false} title={t("tab.account")} />}
      onRefresh={() => Promise.all([changes.reload(), sp.reload()])}
    >
      <ScreenBody>
        <ProfileHeader onPhoto={() => setPhoto(true)} />

        {joiner && <OnboardingCard />}

        <ListGroup title={t("account.profile")} divider="text">
          <ListRow
            leading={<Art name="profile" />}
            title={t("screen.profil.pribadi")}
            to="/app/profil/pribadi"
            meta={
              pending.some((c) => ["address", "marital", "phone"].includes(kindOf(c))) ? (
                <LiveStatus>{t("profile.pendingHr")}</LiveStatus>
              ) : undefined
            }
          />
          <ListRow
            leading={<Art name="job" />}
            title={t("screen.profil.pekerjaan")}
            subtitle={`${positionOf(me)}`}
            to="/app/profil/pekerjaan"
          />
          <ListRow
            leading={<Art name="family" />}
            title={t("screen.profil.keluarga")}
            to="/app/profil/keluarga"
          />
          <ListRow
            leading={<Art name="education" />}
            title={t("screen.profil.pendidikan")}
            to="/app/profil/pendidikan"
          />
          <ListRow
            leading={<Art name="emergency" />}
            title={t("screen.profil.kontak-darurat")}
            subtitle={me.emergencyContact.name}
            to="/app/profil/kontak-darurat"
          />
          <ListRow
            leading={<Art name="bank" />}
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

        <ListGroup title={t("account.docs")} divider="text">
          <ListRow
            leading={<Art name="payslip" />}
            title={t("screen.slip-gaji")}
            to="/app/slip-gaji"
          />
          <ListRow
            leading={<Art name="documents" />}
            title={t("account.myDocs")}
            to="/app/dokumen"
          />
          <ListRow
            leading={<Art name="warning" />}
            title={t("screen.akun.surat-peringatan")}
            subtitle={activeSp ? t("account.spActive", { n: activeSp }) : t("account.spNone")}
            to="/app/akun/surat-peringatan"
          />
        </ListGroup>

        <ListGroup title={t("account.more")} divider="text">
          <ListRow
            leading={<Art name="settings" />}
            title={t("screen.akun.pengaturan")}
            to="/app/akun/pengaturan"
          />
          <ListRow leading={<Art name="resign" />} title={t("request.resign")} to="/app/resign" />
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

      <PhotoSheet open={photo} onOpenChange={setPhoto} />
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
                // The /app gate sends a signed-out person to the sign-in
                // screen; navigating here too raced the session update.
                signOut();
              }}
            >
              {t("account.signOut")}
            </PillButton>
            <PillButton block variant="secondary" onClick={() => setLeave(false)}>
              {t("common.cancel")}
            </PillButton>
          </>
        }
      />
    </Screen>
  );
}

// ── Profile header ──────────────────────────────────────────────────────────

/** The menu icons, in the same illustrated style as Beranda's quick tools. */
function Art({ name }: { name: IllustratedKey }) {
  return <IllustratedTile name={name} size={40} />;
}

/**
 * Who you are, on the plum card the other summaries use (Cuti, Lembur,
 * Pinjaman): photo (tap the camera to change it), name, job and site, then
 * the three numbers people look up here in a frosted strip.
 */
/** The group's name, shown in full for every entity. */
const GROUP = entityById("ent-sbp")?.shortName ?? "";

function ProfileHeader({ onPhoto }: { onPhoto: () => void }) {
  const me = useMe();
  const { t } = useT();
  const f = useFmt();
  const ten = tenureOf(me);
  return (
    <PlumCard>
      <div className="px-5 pt-4 pb-4">
        <p className="flex items-center gap-1.5 text-[13px] font-semibold text-white/65">
          <img src="/brand/sbp-mark.png" alt="" className="h-4 w-4 brightness-0 invert" />
          <span className="truncate">{GROUP}</span>
        </p>
        <div className="mt-4 flex items-center gap-4">
          <button
            type="button"
            onClick={onPhoto}
            aria-label={t("photo.title")}
            className="app-press relative shrink-0 rounded-full outline-none"
          >
            <Avatar employee={me} size={64} className="ring-2 ring-white/35" />
            <span className="absolute -right-0.5 -bottom-0.5 flex h-6 w-6 items-center justify-center rounded-full bg-white text-app-plum shadow-app-card">
              <Camera size={13} strokeWidth={2.4} />
            </span>
          </button>
          <div className="min-w-0 flex-1">
            <h2 className="truncate text-[20px] leading-[26px] font-bold tracking-[-0.02em] text-white">
              {me.fullName}
            </h2>
            <p className="mt-0.5 truncate text-[14px] leading-5 text-white/80">{positionOf(me)}</p>
            <p className="truncate text-[14px] leading-5 text-white/60">{siteOf(me)}</p>
          </div>
        </div>
      </div>
      <div className="mx-3 mb-3 flex rounded-[18px] bg-white/12">
        <Cell label={t("account.id")} value={me.employeeId} />
        <span aria-hidden className="my-3.5 w-px shrink-0 bg-white/18" />
        <Cell label={t("account.joined")} value={f.date(me.joinDate).replace(/^\d+ /, "")} />
        <span aria-hidden className="my-3.5 w-px shrink-0 bg-white/18" />
        <Cell
          label={t("account.tenure")}
          value={
            ten.years
              ? t("account.tenureYm", { y: ten.years, m: ten.months })
              : t("account.tenureM", { m: ten.months })
          }
        />
      </div>
    </PlumCard>
  );
}

function Cell({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0 flex-1 px-2 py-3 text-center">
      <p className="truncate text-[12px] leading-4 font-semibold text-white/65">{label}</p>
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

import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { Eye, EyeOff, UserPen } from "lucide-react";
import { useT } from "@/lib/app/i18n";
import { useFmt } from "@/lib/app/format";
import { useMe } from "@/lib/app/session";
import { useApi } from "@/lib/use-api";
import { myDataChanges } from "@/lib/api/app-account";
import { positionOf } from "@/lib/api/app";
import { Avatar, Header, ListGroup, PillButton, Screen, ScreenBody } from "@/components/mobile";
import { maskTail } from "@/components/mobile/account/text";
import { FieldRow, PendingChanges, StackRow } from "@/components/mobile/account/profile";
import { valueT } from "@/components/mobile/account/text";

export const Route = createFileRoute("/app/profil/pribadi")({
  component: Personal,
});

function Personal() {
  const me = useMe();
  const { t } = useT();
  const f = useFmt();
  const navigate = useNavigate();
  const q = useApi(() => myDataChanges(me.id), [me.id]);
  const [showNik, setShowNik] = useState(false);
  const pending = (q.data ?? []).filter(
    (r) =>
      r.status === "pending" &&
      (r.kind === "Address" || r.kind === "Marital status" || r.kind === "Phone number"),
  );
  const isPending = (k: string) => pending.some((r) => r.kind === k);
  return (
    <Screen
      header={<Header title={t("screen.profil.pribadi")} backTo="/app/akun" />}
      footer={
        <PillButton block icon={UserPen} onClick={() => navigate({ to: "/app/profil/ubah-data" })}>
          {t("profile.requestChange")}
        </PillButton>
      }
    >
      <ScreenBody className="pt-3">
        <div className="flex flex-col items-center text-center">
          <Avatar employee={me} size={84} className="ring-4 ring-app-surface shadow-app-card" />
          <h1 className="mt-3 text-app-title2 text-app-ink">{me.fullName}</h1>
          <p className="mt-0.5 text-app-callout text-app-ink-2">{positionOf(me)}</p>
        </div>

        <PendingChanges requests={pending} />

        <ListGroup title={t("profile.identity")}>
          <FieldRow label={t("profile.firstName")} value={me.firstName} />
          <FieldRow label={t("profile.lastName")} value={me.lastName} />
          <FieldRow label={t("profile.gender")} value={valueT(t, "gender", me.gender)} />
          <FieldRow
            label={t("profile.birth")}
            value={`${me.birthPlace}, ${f.date(me.birthDate)}`}
          />
          <FieldRow label={t("profile.religion")} value={valueT(t, "religion", me.religion)} />
          <FieldRow label={t("profile.blood")} value={me.bloodType} />
          <FieldRow
            label={t("profile.marital")}
            value={valueT(t, "marital", me.maritalStatus)}
            pending={isPending("Marital status")}
          />
          <div className="relative flex min-h-[52px] items-center justify-between gap-4 px-4 py-3">
            <span className="shrink-0 text-[15px] text-app-ink-2">NIK</span>
            <button
              type="button"
              onClick={() => setShowNik((s) => !s)}
              className="app-press -mr-1 flex items-center gap-2 rounded-full px-1 py-1 text-[15px] font-semibold text-app-ink tabular-nums"
              aria-label={showNik ? t("profile.hide") : t("profile.show")}
            >
              {showNik ? me.nik : maskTail(me.nik)}
              {showNik ? (
                <EyeOff size={16} className="text-app-ink-3" />
              ) : (
                <Eye size={16} className="text-app-ink-3" />
              )}
            </button>
          </div>
        </ListGroup>

        <ListGroup title={t("profile.contact")}>
          <FieldRow
            label={t("profile.phone")}
            value={me.phone}
            pending={isPending("Phone number")}
          />
          <StackRow label={t("profile.email")} value={me.email} />
        </ListGroup>

        <ListGroup title={t("profile.address")}>
          <StackRow
            label={t("profile.addressKtp")}
            value={`${me.address}, ${me.city}`}
            pending={isPending("Address")}
          />
        </ListGroup>
      </ScreenBody>
    </Screen>
  );
}

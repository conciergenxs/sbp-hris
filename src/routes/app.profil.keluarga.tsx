import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { Baby, Heart, HeartHandshake, ShieldCheck, UserPen, UserRound, Users } from "lucide-react";
import { useT } from "@/lib/app/i18n";
import { useFmt } from "@/lib/app/format";
import { useMe } from "@/lib/app/session";
import { useApi } from "@/lib/use-api";
import { getBackground } from "@/lib/api/employees";
import { parseYmd, today } from "@/mocks/dates";
import type { FamilyMember } from "@/mocks/employees/store";
import {
  BottomSheet,
  DetailRow,
  EmptyState,
  Header,
  ListGroup,
  ListRow,
  PillButton,
  Screen,
  ScreenBody,
  SkeletonList,
  StatusPill,
} from "@/components/mobile";
import { LoadError, Note } from "@/components/mobile/account/bits";
import { maskTail } from "@/components/mobile/account/text";
import { valueT } from "@/components/mobile/account/text";

export const Route = createFileRoute("/app/profil/keluarga")({
  component: Family,
});

const ICON = { Spouse: Heart, Child: Baby, Father: UserRound, Mother: UserRound, Sibling: Users };

function age(birth: string) {
  const b = parseYmd(birth);
  const t = today();
  let a = t.getFullYear() - b.getFullYear();
  if (t.getMonth() < b.getMonth() || (t.getMonth() === b.getMonth() && t.getDate() < b.getDate()))
    a -= 1;
  return a;
}

function Family() {
  const me = useMe();
  const { t } = useT();
  const f = useFmt();
  const navigate = useNavigate();
  const q = useApi(() => getBackground(me.id), [me.id]);
  const [open, setOpen] = useState<FamilyMember | null>(null);
  const list = q.data?.family ?? [];
  const covered = list.filter((m) => m.bpjsCovered).length;
  return (
    <Screen
      header={<Header title={t("screen.profil.keluarga")} backTo="/app/akun" />}
      footer={
        <PillButton
          block
          icon={UserPen}
          onClick={() => navigate({ to: "/app/profil/ubah-data", search: { jenis: "status" } })}
        >
          {t("family.change")}
        </PillButton>
      }
    >
      <ScreenBody className="pt-3">
        {q.error ? (
          <LoadError onRetry={q.reload} />
        ) : !q.data ? (
          <SkeletonList rows={3} />
        ) : !list.length ? (
          <EmptyState
            icon={HeartHandshake}
            tone="teal"
            title={t("family.emptyTitle")}
            body={t("family.emptyBody")}
          />
        ) : (
          <>
            <section className="flex items-center gap-4 rounded-app-card bg-app-surface p-5 shadow-app-card">
              <div className="flex -space-x-2">
                {list.slice(0, 4).map((m) => {
                  const Icon = ICON[m.relation];
                  return (
                    <span
                      key={m.id}
                      className="flex h-11 w-11 items-center justify-center rounded-full bg-[#dcf1f0] text-[#0c7472] ring-[3px] ring-app-surface"
                    >
                      <Icon size={19} />
                    </span>
                  );
                })}
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-app-headline text-app-ink">
                  {t("family.count", { n: list.length })}
                </p>
                <p className="mt-0.5 text-app-subhead text-app-ink-2">
                  {t("family.covered", { n: covered, ptkp: me.ptkp })}
                </p>
              </div>
            </section>
            <ListGroup>
              {list.map((m) => (
                <ListRow
                  key={m.id}
                  icon={ICON[m.relation]}
                  tone="teal"
                  title={m.name}
                  subtitle={`${valueT(t, "relation", m.relation)}, ${t("family.age", { n: age(m.birthDate) })}`}
                  onClick={() => setOpen(m)}
                  trailing={
                    m.bpjsCovered ? (
                      <StatusPill tone="success" icon={ShieldCheck}>
                        BPJS
                      </StatusPill>
                    ) : undefined
                  }
                />
              ))}
            </ListGroup>
            <Note>{t("family.note")}</Note>
          </>
        )}
      </ScreenBody>

      <BottomSheet
        open={!!open}
        onOpenChange={(o) => !o && setOpen(null)}
        icon={open ? ICON[open.relation] : Users}
        tone="teal"
        title={open?.name}
        description={open ? valueT(t, "relation", open.relation) : undefined}
      >
        {open && (
          <ListGroup className="mt-3">
            <DetailRow label={t("family.birth")} value={f.dateLong(open.birthDate)} />
            <DetailRow label={t("profile.gender")} value={valueT(t, "gender", open.gender)} />
            <DetailRow label="NIK" value={maskTail(open.nik)} />
            <DetailRow label={t("family.job")} value={valueT(t, "job", open.occupation)} />
            <DetailRow
              label={t("family.bpjs")}
              value={open.bpjsCovered ? t("family.yes") : t("family.no")}
            />
          </ListGroup>
        )}
      </BottomSheet>
    </Screen>
  );
}

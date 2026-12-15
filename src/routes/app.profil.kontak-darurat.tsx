import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { MessageCircle, Pencil, Phone, PhoneCall, Plus, Trash2 } from "lucide-react";
import { useT } from "@/lib/app/i18n";
import { useMe } from "@/lib/app/session";
import { useApi, useMutation } from "@/lib/use-api";
import {
  myEmergencyContacts,
  removeEmergencyContact,
  saveEmergencyContact,
  type EmergencyContact,
} from "@/lib/api/app-account";
import {
  BottomSheet,
  EmptyState,
  Header,
  PillButton,
  Screen,
  ScreenBody,
  SelectField,
  SkeletonCard,
  TextField,
  appToast,
  pillButtonClass,
} from "@/components/mobile";
import { LoadError } from "@/components/mobile/account/bits";
import { valueT } from "@/components/mobile/account/text";

export const Route = createFileRoute("/app/profil/kontak-darurat")({
  component: Contacts,
});

const RELATIONS = ["Spouse", "Parent", "Sibling", "Child", "Relative", "Friend"];

function Contacts() {
  const me = useMe();
  const { t } = useT();
  const q = useApi(() => myEmergencyContacts(me.id), [me.id]);
  const [edit, setEdit] = useState<Partial<EmergencyContact> | null>(null);
  const [remove, setRemove] = useState<EmergencyContact | null>(null);
  const del = useMutation(removeEmergencyContact);
  return (
    <Screen
      header={<Header title={t("screen.profil.kontak-darurat")} backTo="/app/akun" />}
      footer={
        <PillButton block icon={Plus} onClick={() => setEdit({})}>
          {t("ec.add")}
        </PillButton>
      }
    >
      <ScreenBody className="gap-4 pt-3">
        {q.error ? (
          <LoadError onRetry={q.reload} />
        ) : !q.data ? (
          <SkeletonCard className="h-[168px]" />
        ) : !q.data.length ? (
          <EmptyState
            icon={PhoneCall}
            tone="orange"
            title={t("ec.emptyTitle")}
            body={t("ec.emptyBody")}
          />
        ) : (
          q.data.map((c) => <ContactCard key={c.id} c={c} onEdit={() => setEdit(c)} />)
        )}
      </ScreenBody>

      <EditSheet
        value={edit}
        onClose={() => setEdit(null)}
        onRemove={(c) => {
          setEdit(null);
          setRemove(c);
        }}
      />

      <BottomSheet
        open={!!remove}
        onOpenChange={(o) => !o && setRemove(null)}
        icon={Trash2}
        tone="rose"
        title={t("ec.removeTitle", { name: remove?.name ?? "" })}
        description={t("ec.removeBody")}
        footer={
          <>
            <PillButton
              block
              variant="destructive"
              loading={del.pending}
              onClick={async () => {
                if (!remove) return;
                await del.run(me.id, remove.id);
                appToast.success(t("ec.removed"));
                setRemove(null);
              }}
            >
              {t("common.delete")}
            </PillButton>
            <PillButton block variant="secondary" onClick={() => setRemove(null)}>
              {t("common.cancel")}
            </PillButton>
          </>
        }
      />
    </Screen>
  );
}

function ContactCard({ c, onEdit }: { c: EmergencyContact; onEdit: () => void }) {
  const { t } = useT();
  const wa = `https://wa.me/62${c.phone.replace(/^\+?62|^0/, "")}`;
  return (
    <section className="rounded-app-card bg-app-surface p-5 shadow-app-card">
      <div className="flex items-start gap-3.5">
        <span className="flex h-[52px] w-[52px] shrink-0 items-center justify-center rounded-full bg-[#ffeadb] text-[18px] font-bold text-[#bd4e0b]">
          {c.name
            .split(" ")
            .slice(0, 2)
            .map((p) => p[0])
            .join("")}
        </span>
        <div className="min-w-0 flex-1 pt-0.5">
          <p className="flex items-center gap-2 text-app-headline text-app-ink">
            <span className="truncate">{c.name}</span>
            {c.primary && (
              <span className="shrink-0 rounded-full bg-app-plum-tint px-2 py-0.5 text-[12px] font-bold text-app-plum">
                {t("ec.primary")}
              </span>
            )}
          </p>
          <p className="mt-0.5 text-app-subhead text-app-ink-2">
            {valueT(t, "relation", c.relation)}
          </p>
          <p className="mt-1 text-[15px] font-semibold text-app-ink tabular-nums">{c.phone}</p>
        </div>
        <button
          type="button"
          onClick={onEdit}
          aria-label={t("ec.edit")}
          className="app-press -mt-1 -mr-1 flex h-10 w-10 items-center justify-center rounded-full text-app-ink-2 active:bg-app-sunken"
        >
          <Pencil size={18} />
        </button>
      </div>
      <div className="mt-4 flex gap-2.5">
        <a
          href={`tel:${c.phone}`}
          className={pillButtonClass({ variant: "secondary", size: "md", className: "flex-1" })}
        >
          <Phone size={17} />
          {t("ec.call")}
        </a>
        <a
          href={wa}
          target="_blank"
          rel="noreferrer"
          className={pillButtonClass({
            variant: "secondary",
            size: "md",
            className: "flex-1 text-app-success ring-app-success/40 active:bg-app-success-tint",
          })}
        >
          <MessageCircle size={17} />
          WhatsApp
        </a>
      </div>
    </section>
  );
}

/** Add or edit a contact; an existing one that isn't the main contact can be deleted here. */
function EditSheet({
  value,
  onClose,
  onRemove,
}: {
  value: Partial<EmergencyContact> | null;
  onClose: () => void;
  onRemove: (c: EmergencyContact) => void;
}) {
  const me = useMe();
  const { t } = useT();
  const save = useMutation(saveEmergencyContact);
  const [draft, setDraft] = useState<{ name: string; relation: string | null; phone: string }>({
    name: "",
    relation: null,
    phone: "",
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [seen, setSeen] = useState<typeof value>(null);
  if (value !== seen) {
    setSeen(value);
    setDraft({
      name: value?.name ?? "",
      relation: value?.relation ?? null,
      phone: value?.phone ?? "",
    });
    setErrors({});
  }
  const submit = async () => {
    const e: Record<string, string> = {};
    if (!draft.name.trim()) e.name = t("ec.nameRequired");
    if (!draft.relation) e.relation = t("ec.relationRequired");
    if (draft.phone.replace(/\D/g, "").length < 9) e.phone = t("ec.phoneInvalid");
    setErrors(e);
    if (Object.keys(e).length) return;
    try {
      await save.run(me.id, {
        id: value?.id,
        name: draft.name,
        relation: draft.relation!,
        phone: draft.phone,
      });
      appToast.success(value?.id ? t("ec.saved") : t("ec.added"));
      onClose();
    } catch (err) {
      appToast.error((err as Error).message);
    }
  };
  return (
    <BottomSheet
      open={!!value}
      onOpenChange={(o) => !o && onClose()}
      title={value?.id ? t("ec.edit") : t("ec.add")}
      footer={
        <>
          <PillButton block loading={save.pending} onClick={submit}>
            {t("common.save")}
          </PillButton>
          {value?.id && !value.primary && (
            <PillButton
              block
              variant="ghost"
              icon={Trash2}
              className="text-app-danger active:bg-app-danger-tint"
              onClick={() => onRemove(value as EmergencyContact)}
            >
              {t("ec.removeAction")}
            </PillButton>
          )}
        </>
      }
    >
      <div className="flex flex-col gap-4 pb-2">
        <TextField
          label={t("ec.name")}
          value={draft.name}
          autoComplete="name"
          onChange={(e) => setDraft({ ...draft, name: e.target.value })}
          error={errors.name}
        />
        <SelectField
          label={t("ec.relation")}
          value={draft.relation}
          options={RELATIONS.map((r) => ({ value: r, label: valueT(t, "relation", r) }))}
          onChange={(v) => setDraft({ ...draft, relation: v })}
          error={errors.relation}
        />
        <TextField
          label={t("ec.phone")}
          type="tel"
          inputMode="tel"
          placeholder="08xx xxxx xxxx"
          value={draft.phone}
          onChange={(e) => setDraft({ ...draft, phone: e.target.value })}
          error={errors.phone}
        />
      </div>
    </BottomSheet>
  );
}

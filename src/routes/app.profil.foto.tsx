import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { Camera, ImageIcon, LockKeyhole, RefreshCw, ScanFace } from "lucide-react";
import { useT } from "@/lib/app/i18n";
import { useFmt } from "@/lib/app/format";
import { useMe } from "@/lib/app/session";
import { useApi, useMutation } from "@/lib/use-api";
import { photoOf } from "@/lib/api/app";
import { kindOf, myDataChanges, reviewerFor, submitPhotoChange } from "@/lib/api/app-account";
import { resolveMockFileUrl } from "@/mocks/files";
import { addDays, parseYmd, ymd } from "@/mocks/dates";
import {
  Avatar,
  Header,
  PillButton,
  Screen,
  ScreenBody,
  SuccessScreen,
  TextAreaField,
  appToast,
  pillButtonClass,
} from "@/components/mobile";
import { Note } from "@/components/mobile/account/bits";

export const Route = createFileRoute("/app/profil/foto")({
  component: PhotoScreen,
});

interface Picked {
  name: string;
  size: number;
  type: string;
  url: string;
}

function PhotoScreen() {
  const me = useMe();
  const { t } = useT();
  const f = useFmt();
  const navigate = useNavigate();
  const q = useApi(() => myDataChanges(me.id), [me.id]);
  const send = useMutation(submitPhotoChange);
  const reviewer = useMemo(() => reviewerFor(me.id), [me.id]);
  const [picked, setPicked] = useState<Picked | null>(null);
  const [note, setNote] = useState("");
  const [done, setDone] = useState(false);
  const camera = useRef<HTMLInputElement>(null);
  const gallery = useRef<HTMLInputElement>(null);
  const pending = (q.data ?? []).find((r) => r.status === "pending" && kindOf(r) === "photo");
  const [pendingUrl, setPendingUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!pending?.attachment) return;
    let live = true;
    void resolveMockFileUrl(pending.attachment).then((u) => live && setPendingUrl(u));
    return () => {
      live = false;
    };
  }, [pending?.attachment]);

  const pick = (list: FileList | null) => {
    const file = list?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) return appToast.error(t("photo.notImage"));
    if (file.size > 10 * 1024 * 1024) return appToast.error(t("fields.fileTooBig", { max: 10 }));
    setPicked({
      name: file.name,
      size: file.size,
      type: file.type,
      url: URL.createObjectURL(file),
    });
  };

  const submit = async () => {
    if (!picked) return;
    try {
      await send.run({ employeeId: me.id, photo: picked, note });
      setDone(true);
    } catch (err) {
      appToast.error((err as Error).message);
    }
  };

  if (done)
    return (
      <SuccessScreen
        title={t("photo.sent")}
        message={t("photo.sentBody", { name: reviewer.fullName })}
        primary={{
          label: t("common.done"),
          onClick: () => navigate({ to: "/app/akun", replace: true }),
        }}
      />
    );

  const registered = ymd(addDays(parseYmd(me.joinDate), 1));

  return (
    <Screen
      header={<Header title={t("screen.profil.foto")} backTo="/app/akun" />}
      footer={
        picked ? (
          <PillButton block loading={send.pending} onClick={submit}>
            {t("photo.submit")}
          </PillButton>
        ) : undefined
      }
    >
      <ScreenBody className="pt-3">
        <section className="flex flex-col items-center text-center">
          <div className="relative">
            {picked ? (
              <img
                src={picked.url}
                alt=""
                className="h-[148px] w-[148px] animate-app-scale-in rounded-full object-cover shadow-app-raised ring-4 ring-app-surface"
              />
            ) : (
              <Avatar
                employee={me}
                size={148}
                className="shadow-app-raised ring-4 ring-app-surface"
              />
            )}
            {picked && (
              <span className="absolute -right-1 bottom-2 rounded-full bg-app-magenta px-2.5 py-1 text-[12px] font-bold text-white shadow-app-card">
                {t("photo.new")}
              </span>
            )}
          </div>
          <h1 className="mt-4 text-app-title3 text-app-ink">
            {picked ? t("photo.previewTitle") : t("photo.currentTitle")}
          </h1>
          <p className="mt-1 max-w-[300px] text-app-callout text-app-ink-2">
            {picked ? t("photo.previewBody") : t("photo.currentBody")}
          </p>
          <div className="mt-5 flex w-full gap-2.5">
            <button
              type="button"
              onClick={() => camera.current?.click()}
              className={pillButtonClass({ variant: "secondary", size: "md", className: "flex-1" })}
            >
              <Camera size={18} />
              {t("photo.camera")}
            </button>
            <button
              type="button"
              onClick={() => gallery.current?.click()}
              className={pillButtonClass({ variant: "secondary", size: "md", className: "flex-1" })}
            >
              {picked ? <RefreshCw size={18} /> : <ImageIcon size={18} />}
              {picked ? t("photo.another") : t("photo.gallery")}
            </button>
          </div>
          <input
            ref={camera}
            type="file"
            accept="image/*"
            capture="user"
            hidden
            onChange={(e) => pick(e.target.files)}
          />
          <input
            ref={gallery}
            type="file"
            accept="image/*"
            hidden
            onChange={(e) => pick(e.target.files)}
          />
        </section>

        {picked && (
          <TextAreaField
            label={t("photo.note")}
            optional
            value={note}
            maxLength={120}
            placeholder={t("photo.notePlaceholder")}
            onChange={(e) => setNote(e.target.value)}
          />
        )}

        {pending && !picked && (
          <section className="flex items-center gap-4 rounded-app-card bg-app-surface p-4 shadow-app-card">
            {pendingUrl ? (
              <img src={pendingUrl} alt="" className="h-14 w-14 rounded-full object-cover" />
            ) : (
              <span className="h-14 w-14 rounded-full bg-app-sunken" />
            )}
            <div className="min-w-0 flex-1">
              <p className="text-app-headline text-app-ink">{t("photo.pendingTitle")}</p>
              <p className="mt-0.5 text-app-subhead text-app-ink-2">
                {t("profile.pendingWith", {
                  name: reviewer.fullName,
                  when: f.relative(pending.submittedAt),
                })}
              </p>
            </div>
          </section>
        )}

        <section>
          <h2 className="mb-3 px-1 text-app-title3 text-app-ink">{t("photo.faceTitle")}</h2>
          <div className="flex items-center gap-4 rounded-app-card bg-app-surface p-4 shadow-app-card">
            <div className="relative shrink-0">
              <img src={photoOf(me)} alt="" className="h-16 w-16 rounded-[18px] object-cover" />
              <span className="absolute -right-1.5 -bottom-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-app-plum-night text-white ring-2 ring-app-surface">
                <ScanFace size={13} />
              </span>
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-app-headline text-app-ink">{t("photo.faceLabel")}</p>
              <p className="mt-0.5 text-app-subhead text-app-ink-2">
                {t("photo.faceRegistered", { date: f.date(registered) })}
              </p>
            </div>
            <LockKeyhole size={18} className="shrink-0 text-app-ink-3" />
          </div>
          <Note className="mt-3">{t("photo.faceNote")}</Note>
        </section>
      </ScreenBody>
    </Screen>
  );
}

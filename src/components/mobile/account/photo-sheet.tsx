/**
 * Changing the profile photo, in a drawer: take one or pick one from the
 * gallery, see it, send it. HR approves it before it replaces the current
 * photo (the same data-change request the dashboard reviews).
 */
import { useRef, useState } from "react";
import { useT } from "@/lib/app/i18n";
import { useMe } from "@/lib/app/session";
import { useMutation, invalidate } from "@/lib/use-api";
import { submitPhotoChange } from "@/lib/api/app-account";
import { BottomSheet, SheetOption } from "@/components/mobile/bottom-sheet";
import { PillButton } from "@/components/mobile/pill-button";
import { appToast } from "@/components/mobile/toast";
import { IllustratedTile } from "@/components/mobile/illustrated-icons";

interface Picked {
  name: string;
  size: number;
  type: string;
  url: string;
}

export function PhotoSheet({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
}) {
  const me = useMe();
  const { t } = useT();
  const send = useMutation(submitPhotoChange);
  const [picked, setPicked] = useState<Picked | null>(null);
  const camera = useRef<HTMLInputElement>(null);
  const gallery = useRef<HTMLInputElement>(null);

  const close = (o: boolean) => {
    onOpenChange(o);
    if (!o) setPicked(null);
  };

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
      await send.run({ employeeId: me.id, photo: picked, note: "" });
      invalidate();
      appToast.success(t("photo.sentToast"));
      close(false);
    } catch (err) {
      appToast.error((err as Error).message);
    }
  };

  return (
    <>
      <BottomSheet
        open={open}
        onOpenChange={close}
        title={picked ? t("photo.previewTitle") : t("photo.title")}
        description={picked ? t("photo.previewBody") : undefined}
        footer={
          picked ? (
            <>
              <PillButton block loading={send.pending} onClick={submit}>
                {t("photo.submit")}
              </PillButton>
              <PillButton block variant="secondary" onClick={() => setPicked(null)}>
                {t("photo.another")}
              </PillButton>
            </>
          ) : undefined
        }
      >
        {picked ? (
          <div className="flex justify-center pt-2 pb-1">
            <img
              src={picked.url}
              alt=""
              className="h-[148px] w-[148px] animate-app-scale-in rounded-full object-cover shadow-app-raised ring-4 ring-app-surface"
            />
          </div>
        ) : (
          <div className="-mx-2 mt-1 flex flex-col gap-0.5">
            <SheetOption
              leading={<IllustratedTile name="camera" size={44} />}
              title={t("photo.camera")}
              onClick={() => camera.current?.click()}
            />
            <SheetOption
              leading={<IllustratedTile name="photo" size={44} />}
              title={t("photo.gallery")}
              onClick={() => gallery.current?.click()}
            />
          </div>
        )}
      </BottomSheet>
      <input
        ref={camera}
        type="file"
        accept="image/*"
        capture="user"
        hidden
        onChange={(e) => {
          pick(e.target.files);
          e.target.value = "";
        }}
      />
      <input
        ref={gallery}
        type="file"
        accept="image/*"
        hidden
        onChange={(e) => {
          pick(e.target.files);
          e.target.value = "";
        }}
      />
    </>
  );
}

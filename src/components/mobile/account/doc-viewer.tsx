/**
 * In-app document viewer: a full-screen page that rises over the app and
 * shows a generated PDF (payslip, 1721-A1, contract, SOP) with a download
 * button. Files come from the mock file server as blob: URLs.
 */
import { useCallback, useEffect, useState, type ReactNode } from "react";
import {
  DocCtx,
  downloadDoc,
  useLightStatusBar,
  type DocToOpen,
} from "@/components/mobile/account/doc-context";
import { createPortal } from "react-dom";
import { Download, FileText, X } from "lucide-react";
import { cn } from "@/lib/app/cn";
import { useT } from "@/lib/app/i18n";
import { resolveMockFileUrl } from "@/mocks/files";
import { useAppViewport } from "@/components/mobile/device";
import { IconButton, PillButton } from "@/components/mobile/pill-button";
import { Skeleton } from "@/components/mobile/skeleton";
import { appToast } from "@/components/mobile/toast";
import { haptic } from "@/components/mobile/haptics";

export function DocViewerProvider({ children }: { children: ReactNode }) {
  const [doc, setDoc] = useState<DocToOpen | null>(null);
  const open = useCallback((d: DocToOpen) => {
    haptic();
    setDoc(d);
  }, []);
  return (
    <DocCtx.Provider value={open}>
      {children}
      {doc && <DocViewer doc={doc} onClose={() => setDoc(null)} />}
    </DocCtx.Provider>
  );
}

function DocViewer({ doc, onClose }: { doc: DocToOpen; onClose: () => void }) {
  const { container } = useAppViewport();
  if (!container) return null;
  return createPortal(<ViewerBody doc={doc} onClose={onClose} />, container);
}

function ViewerBody({ doc, onClose }: { doc: DocToOpen; onClose: () => void }) {
  const { t } = useT();
  useLightStatusBar();
  const [url, setUrl] = useState<string | null>(null);
  const [closing, setClosing] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let live = true;
    void resolveMockFileUrl(doc.path).then((u) => live && setUrl(u));
    return () => {
      live = false;
    };
  }, [doc.path]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const close = () => {
    setClosing(true);
    window.setTimeout(onClose, 230);
  };

  const save = async () => {
    setSaving(true);
    try {
      await downloadDoc(doc.path, doc.fileName ?? doc.title);
      haptic("success");
      appToast.success(t("doc.saved"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal
      aria-label={doc.title}
      className={cn(
        "sbp-app absolute inset-0 z-[70] flex flex-col bg-[#1d0b1b]",
        closing
          ? "animate-[app-sheet-out_240ms_cubic-bezier(0.4,0,1,1)_both]"
          : "animate-[app-sheet-in_460ms_var(--ease-app-spring)_backwards]",
      )}
    >
      <header className="flex shrink-0 items-center gap-3 px-4 pt-[calc(var(--app-sat)+6px)] pb-3">
        <IconButton icon={X} label={t("common.close")} tone="glass" onClick={close} />
        <div className="min-w-0 flex-1 text-center">
          <p className="truncate text-[16px] leading-[22px] font-bold text-white">{doc.title}</p>
          {doc.meta && <p className="truncate text-[13px] font-medium text-white/60">{doc.meta}</p>}
        </div>
        <IconButton
          icon={Download}
          label={t("doc.download")}
          tone="glass"
          onClick={() => void save()}
        />
      </header>
      <div className="relative mx-3 min-h-0 flex-1 overflow-hidden rounded-[22px] bg-[#f2eef1]">
        {url ? (
          <iframe
            title={doc.title}
            src={`${url}#toolbar=0&navpanes=0&view=FitH`}
            className="h-full w-full border-0 bg-white"
          />
        ) : (
          <div className="flex h-full flex-col gap-3 p-6">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-[12px] bg-app-plum-tint text-app-plum">
                <FileText size={20} />
              </span>
              <Skeleton className="h-4 w-40" />
            </div>
            <Skeleton className="mt-4 h-3.5 w-full" />
            <Skeleton className="h-3.5 w-5/6" />
            <Skeleton className="h-3.5 w-4/6" />
            <Skeleton className="mt-4 h-3.5 w-full" />
            <Skeleton className="h-3.5 w-3/6" />
          </div>
        )}
      </div>
      <div className="shrink-0 px-5 pt-3 pb-[calc(var(--app-sab)+12px)]">
        <PillButton block variant="light" icon={Download} loading={saving} onClick={save}>
          {t("doc.download")}
        </PillButton>
      </div>
    </div>
  );
}

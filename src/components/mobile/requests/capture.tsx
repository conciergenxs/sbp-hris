/**
 * Receipt capture and the big amount input used by the money requests
 * (reimburse, kasbon settlement).
 */
import { useId, useRef, useState } from "react";
import { Camera, FileText, ImagePlus, Plus, ScanLine, X } from "lucide-react";
import { cn } from "@/lib/app/cn";
import { useT } from "@/lib/app/i18n";
import { useFmt } from "@/lib/app/format";
import { haptic } from "@/components/mobile/haptics";
import type { Attachment } from "@/components/mobile/fields";

const MAX_MB = 10;

function toAttachments(list: FileList | null, room: number): Attachment[] | "too-big" {
  if (!list?.length) return [];
  const files = Array.from(list).slice(0, room);
  if (files.some((x) => x.size > MAX_MB * 1024 * 1024)) return "too-big";
  return files.map((x) => ({
    id: `${x.name}-${x.size}-${Math.random().toString(36).slice(2, 7)}`,
    name: x.name,
    size: x.size,
    type: x.type,
    url: URL.createObjectURL(x),
  }));
}

/**
 * The first thing on the reimburse form: a big tile to photograph the
 * receipt (camera first, as on the factory floor) or upload it.
 */
export function ReceiptCapture({
  value,
  onChange,
  error,
  max = 5,
}: {
  value: Attachment[];
  onChange: (v: Attachment[]) => void;
  error?: string | null;
  max?: number;
}) {
  const { t } = useT();
  const camera = useRef<HTMLInputElement>(null);
  const upload = useRef<HTMLInputElement>(null);
  const [local, setLocal] = useState<string | null>(null);
  const [active, setActive] = useState(0);
  const id = useId();

  const add = (list: FileList | null) => {
    const r = toAttachments(list, max - value.length);
    if (r === "too-big") {
      setLocal(t("fields.fileTooBig", { max: MAX_MB }));
      return;
    }
    if (!r.length) return;
    haptic("success");
    setLocal(null);
    onChange([...value, ...r]);
    setActive(value.length);
  };
  const remove = (aid: string) => {
    const next = value.filter((a) => a.id !== aid);
    onChange(next);
    setActive((i) => Math.max(0, Math.min(i, next.length - 1)));
  };

  const shown = value[active] ?? value[0];
  const err = error ?? local;

  return (
    <div className="flex flex-col gap-2">
      <input
        ref={camera}
        id={`${id}-cam`}
        type="file"
        accept="image/*"
        capture="environment"
        hidden
        onChange={(e) => {
          add(e.target.files);
          e.target.value = "";
        }}
      />
      <input
        ref={upload}
        type="file"
        accept="image/*,application/pdf"
        multiple
        hidden
        onChange={(e) => {
          add(e.target.files);
          e.target.value = "";
        }}
      />
      {!shown ? (
        <div
          className={cn(
            "relative overflow-hidden rounded-app-card border-[1.5px] border-dashed bg-app-surface p-5 shadow-app-card",
            err ? "border-app-danger/50" : "border-app-plum/25",
          )}
        >
          <div className="flex flex-col items-center pt-3 pb-1 text-center">
            <span className="relative flex h-[72px] w-[72px] items-center justify-center rounded-[24px] bg-app-plum-tint text-app-plum">
              <ScanLine size={34} strokeWidth={1.8} />
              <span className="absolute -top-1 -right-1 h-3 w-3 rounded-full bg-app-amber ring-[3px] ring-app-surface" />
            </span>
            <p className="mt-4 text-app-headline text-app-ink">{t("req.receipt.title")}</p>
            <p className="mt-1 max-w-[260px] text-app-subhead text-app-ink-2">
              {t("req.receipt.body")}
            </p>
          </div>
          <div className="mt-5 grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => camera.current?.click()}
              className="app-press flex h-[52px] items-center justify-center gap-2 rounded-full bg-app-plum-night text-[15px] font-semibold text-white outline-none focus-visible:ring-4 focus-visible:ring-app-magenta/25"
            >
              <Camera size={19} strokeWidth={2.2} />
              {t("req.receipt.camera")}
            </button>
            <button
              type="button"
              onClick={() => upload.current?.click()}
              className="app-press flex h-[52px] items-center justify-center gap-2 rounded-full bg-app-plum-tint text-[15px] font-semibold text-app-plum outline-none focus-visible:ring-4 focus-visible:ring-app-magenta/25"
            >
              <ImagePlus size={19} strokeWidth={2.2} />
              {t("req.receipt.upload")}
            </button>
          </div>
        </div>
      ) : (
        <div className="overflow-hidden rounded-app-card bg-app-surface shadow-app-card">
          <div className="relative h-[220px] bg-app-plum-night">
            {shown.type.startsWith("image/") ? (
              <img src={shown.url} alt={shown.name} className="h-full w-full object-contain" />
            ) : (
              <div className="flex h-full flex-col items-center justify-center gap-2 text-white/80">
                <FileText size={40} strokeWidth={1.6} />
                <span className="max-w-[240px] truncate text-app-subhead">{shown.name}</span>
              </div>
            )}
            <button
              type="button"
              aria-label={t("common.remove")}
              onClick={() => remove(shown.id)}
              className="app-press absolute top-3 right-3 flex h-9 w-9 items-center justify-center rounded-full bg-black/45 text-white backdrop-blur"
            >
              <X size={18} strokeWidth={2.4} />
            </button>
            <span className="absolute bottom-3 left-3 rounded-full bg-black/45 px-3 py-1 text-[13px] font-semibold text-white backdrop-blur">
              {t("req.receipt.count", { n: value.length })}
            </span>
          </div>
          <div className="app-no-scrollbar flex gap-2.5 overflow-x-auto p-3">
            {value.map((a, i) => (
              <button
                key={a.id}
                type="button"
                onClick={() => setActive(i)}
                aria-label={a.name}
                className={cn(
                  "app-press relative h-14 w-14 shrink-0 overflow-hidden rounded-[14px] bg-app-sunken outline-none",
                  i === active &&
                    "ring-[2.5px] ring-app-plum ring-offset-2 ring-offset-app-surface",
                )}
              >
                {a.type.startsWith("image/") ? (
                  <img src={a.url} alt="" className="h-full w-full object-cover" />
                ) : (
                  <FileText size={22} className="m-auto mt-4 text-app-plum" />
                )}
              </button>
            ))}
            {value.length < max && (
              <>
                <button
                  type="button"
                  onClick={() => camera.current?.click()}
                  aria-label={t("req.receipt.camera")}
                  className="app-press flex h-14 w-14 shrink-0 items-center justify-center rounded-[14px] bg-app-plum-tint text-app-plum"
                >
                  <Camera size={22} />
                </button>
                <button
                  type="button"
                  onClick={() => upload.current?.click()}
                  aria-label={t("req.receipt.upload")}
                  className="app-press flex h-14 w-14 shrink-0 items-center justify-center rounded-[14px] border-[1.5px] border-dashed border-app-plum/30 text-app-plum"
                >
                  <Plus size={22} />
                </button>
              </>
            )}
          </div>
        </div>
      )}
      {err ? (
        <p role="alert" className="px-1 text-app-footnote font-medium text-app-danger">
          {err}
        </p>
      ) : (
        <p className="px-1 text-app-footnote text-app-ink-2">
          {t("req.receipt.hint", { max, size: MAX_MB })}
        </p>
      )}
    </div>
  );
}

/** Small per-line receipt button for settlement lines: thumbnail or camera. */
export function LineReceipt({
  value,
  onChange,
  error,
}: {
  value: Attachment[];
  onChange: (v: Attachment[]) => void;
  error?: boolean;
}) {
  const { t } = useT();
  const ref = useRef<HTMLInputElement>(null);
  const first = value[0];
  return (
    <>
      <input
        ref={ref}
        type="file"
        accept="image/*,application/pdf"
        capture="environment"
        hidden
        onChange={(e) => {
          const r = toAttachments(e.target.files, 3 - value.length);
          if (r !== "too-big" && r.length) {
            haptic("success");
            onChange([...value, ...r]);
          }
          e.target.value = "";
        }}
      />
      <button
        type="button"
        onClick={() => (first ? onChange([]) : ref.current?.click())}
        aria-label={first ? t("req.receipt.removeLine") : t("req.receipt.addLine")}
        className={cn(
          "app-press relative flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-[14px] outline-none",
          first
            ? "bg-app-sunken"
            : error
              ? "border-[1.5px] border-dashed border-app-danger/60 bg-app-danger-tint text-app-danger"
              : "border-[1.5px] border-dashed border-app-plum/30 bg-app-plum-tint/60 text-app-plum",
        )}
      >
        {first ? (
          <>
            {first.type.startsWith("image/") ? (
              <img src={first.url} alt="" className="h-full w-full object-cover" />
            ) : (
              <FileText size={20} className="text-app-plum" />
            )}
            <span className="absolute top-0.5 right-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-black/50 text-white">
              <X size={10} strokeWidth={3} />
            </span>
          </>
        ) : (
          <Camera size={20} strokeWidth={2.1} />
        )}
      </button>
    </>
  );
}

/**
 * The amount as the hero of a money form: big centred digits that type
 * like a calculator, with the rupiah sign small beside them.
 */
export function AmountInput({
  value,
  onChange,
  label,
  error,
  hint,
}: {
  value: number | null;
  onChange: (n: number | null) => void;
  label: string;
  error?: string | null;
  hint?: string | null;
}) {
  const f = useFmt();
  const id = useId();
  const shown = value === null ? "" : f.num(value);
  const size = shown.length > 12 ? "text-[30px]" : shown.length > 9 ? "text-[36px]" : "text-[44px]";
  return (
    <div className="flex flex-col gap-2">
      <label
        htmlFor={id}
        className={cn(
          "flex cursor-text flex-col items-center rounded-app-card border bg-app-surface px-5 pt-4 pb-5 shadow-app-card transition-[border-color,box-shadow] focus-within:border-app-magenta/50 focus-within:ring-4 focus-within:ring-app-magenta/10",
          error ? "border-app-danger/60" : "border-transparent",
        )}
      >
        <span className="text-[15px] font-semibold text-app-ink-2">{label}</span>
        <span className="mt-1 flex max-w-full items-baseline justify-center gap-2">
          <span className="text-[22px] font-bold text-app-ink-3">Rp</span>
          <input
            id={id}
            inputMode="numeric"
            autoComplete="off"
            placeholder="0"
            value={shown}
            aria-invalid={!!error || undefined}
            onChange={(e) => {
              const digits = e.target.value.replace(/\D/g, "").slice(0, 11);
              onChange(digits ? Number(digits) : null);
            }}
            style={{ width: `${Math.max(1, shown.length || 1) + 0.6}ch` }}
            className={cn(
              "min-w-[1.6ch] bg-transparent leading-[52px] font-[750] tracking-[-0.04em] text-app-ink tabular-nums outline-none placeholder:text-app-ink-3/60",
              size,
            )}
          />
        </span>
      </label>
      {error ? (
        <p role="alert" className="px-1 text-center text-app-footnote font-medium text-app-danger">
          {error}
        </p>
      ) : hint ? (
        <p className="px-1 text-center text-app-footnote text-app-ink-2">{hint}</p>
      ) : null}
    </div>
  );
}

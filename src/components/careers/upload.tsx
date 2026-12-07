import { useRef } from "react";
import { CheckCircle2, FileUp, ImageUp, X } from "lucide-react";
import { cn } from "@/lib/utils";

export interface Uploaded {
  name: string;
  url: string;
  size: number;
  image: boolean;
}

/** A tap-to-upload box. The file stays in this browser as an object URL. */
export function UploadBox({
  id,
  value,
  onChange,
  accept,
  image,
  hint,
  existing,
}: {
  id: string;
  value: Uploaded | null;
  onChange: (v: Uploaded | null) => void;
  accept: string;
  image?: boolean;
  hint: string;
  existing?: string | null;
}) {
  const input = useRef<HTMLInputElement>(null);
  const pick = (f: File | undefined) => {
    if (!f) return;
    onChange({
      name: f.name,
      url: URL.createObjectURL(f),
      size: f.size,
      image: f.type.startsWith("image/"),
    });
  };
  return (
    <div>
      <input
        ref={input}
        id={id}
        type="file"
        accept={accept}
        className="sr-only"
        onChange={(e) => pick(e.target.files?.[0])}
      />
      {value ? (
        <div className="flex items-center gap-3 rounded-xl border bg-card p-3">
          {value.image ? (
            <img src={value.url} alt="" className="h-14 w-14 shrink-0 rounded-lg object-cover" />
          ) : (
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-success-soft text-success">
              <CheckCircle2 className="h-5 w-5" />
            </span>
          )}
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium">{value.name}</p>
            <p className="text-xs text-muted-foreground">
              {Math.max(1, Math.round(value.size / 1024))} KB, uploaded
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              onChange(null);
              if (input.current) input.current.value = "";
            }}
            aria-label={`Remove ${value.name}`}
            className="rounded-md p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      ) : (
        <label
          htmlFor={id}
          className={cn(
            "flex cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl border-2 border-dashed bg-muted/30 px-4 py-6 text-center transition-colors hover:border-primary/50 hover:bg-magenta-soft/40",
          )}
        >
          {image ? (
            <ImageUp className="h-6 w-6 text-plum" />
          ) : (
            <FileUp className="h-6 w-6 text-plum" />
          )}
          <span className="text-sm font-medium text-foreground">Tap to upload</span>
          <span className="text-xs text-muted-foreground">{hint}</span>
          {existing ? (
            <span className="text-xs text-success">On file: {existing}. Upload to replace it.</span>
          ) : null}
        </label>
      )}
    </div>
  );
}

import { useMemo, useRef, useState, type ReactNode } from "react";
import { Check, ChevronsUpDown, Paperclip, UploadCloud, X } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { PersonAvatar } from "@/components/app/person";
import { cn } from "@/lib/utils";
import { employees, type Employee } from "@/mocks/data/employees";
import { branchById, positionById } from "@/mocks/data/company";

/** Searchable employee combobox. */
export function EmployeePicker({
  value,
  onChange,
  filter,
  placeholder = "Select employee",
  invalid,
  id,
}: {
  value: string | null;
  onChange: (id: string) => void;
  filter?: (e: Employee) => boolean;
  placeholder?: string;
  invalid?: boolean;
  id?: string;
}) {
  const [open, setOpen] = useState(false);
  const options = useMemo(() => employees.filter((e) => e.active && (!filter || filter(e))), [filter]);
  const selected = options.find((e) => e.id === value) ?? employees.find((e) => e.id === value);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          id={id}
          type="button"
          role="combobox"
          aria-expanded={open}
          className={cn(
            "flex h-9 w-full cursor-pointer items-center justify-between gap-2 rounded-md border border-input bg-background px-3 text-left text-sm shadow-sm",
            invalid && "border-danger",
          )}
        >
          {selected ? (
            <span className="flex min-w-0 items-center gap-2">
              <PersonAvatar name={selected.fullName} hue={selected.avatarHue} size={22} />
              <span className="truncate">{selected.fullName}</span>
              <span className="truncate text-xs text-muted-foreground">{selected.employeeId}</span>
            </span>
          ) : (
            <span className="text-muted-foreground">{placeholder}</span>
          )}
          <ChevronsUpDown className="h-4 w-4 shrink-0 opacity-50" />
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-[var(--radix-popover-trigger-width)] min-w-[18rem] p-0" align="start">
        <Command>
          <CommandInput placeholder="Search by name or employee ID" />
          <CommandList className="max-h-72">
            <CommandEmpty>No employee found.</CommandEmpty>
            <CommandGroup>
              {options.map((e) => (
                <CommandItem
                  key={e.id}
                  value={`${e.fullName} ${e.employeeId} ${e.id}`}
                  onSelect={() => {
                    onChange(e.id);
                    setOpen(false);
                  }}
                  className="gap-2"
                >
                  <PersonAvatar name={e.fullName} hue={e.avatarHue} size={24} />
                  <div className="min-w-0 flex-1 leading-tight">
                    <div className="truncate text-sm">{e.fullName}</div>
                    <div className="truncate text-xs text-muted-foreground">
                      {e.employeeId}, {positionById(e.positionId)?.name}, {branchById(e.branchId)?.name}
                    </div>
                  </div>
                  {value === e.id ? <Check className="h-4 w-4 text-primary" /> : null}
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}

/** Label + control + optional hint / error. */
export function Field({
  label,
  htmlFor,
  hint,
  error,
  children,
  className,
  optional,
}: {
  label: string;
  htmlFor?: string;
  hint?: ReactNode;
  error?: string | null;
  children: ReactNode;
  className?: string;
  optional?: boolean;
}) {
  return (
    <div className={cn("grid gap-1.5", className)}>
      <Label htmlFor={htmlFor} className="text-[0.8rem] font-medium">
        {label}
        {optional ? <span className="ml-1 font-normal text-muted-foreground">(optional)</span> : null}
      </Label>
      {children}
      {error ? <p className="text-xs text-danger">{error}</p> : hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
    </div>
  );
}

export function fileSizeLabel(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export interface PickedFile {
  id?: string;
  name: string;
  size: string;
}

/** Drop zone + file list. Files stay in the browser; only name and size are kept. */
export function FileDrop({
  files,
  onChange,
  multiple = true,
  accept,
  maxMb = 10,
  hint,
  onError,
}: {
  files: PickedFile[];
  onChange: (files: PickedFile[]) => void;
  multiple?: boolean;
  accept?: string;
  maxMb?: number;
  hint?: string;
  onError?: (msg: string) => void;
}) {
  const ref = useRef<HTMLInputElement>(null);
  const [drag, setDrag] = useState(false);
  const add = (list: FileList | null) => {
    if (!list) return;
    const next: PickedFile[] = [];
    for (const f of Array.from(list)) {
      if (f.size > maxMb * 1024 * 1024) {
        onError?.(`${f.name} is larger than ${maxMb} MB.`);
        continue;
      }
      next.push({ name: f.name, size: fileSizeLabel(f.size) });
    }
    onChange(multiple ? [...files, ...next] : next.slice(0, 1));
  };
  return (
    <div className="grid gap-2">
      <button
        type="button"
        onClick={() => ref.current?.click()}
        onDragOver={(e) => {
          e.preventDefault();
          setDrag(true);
        }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDrag(false);
          add(e.dataTransfer.files);
        }}
        className={cn(
          "flex cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border border-dashed px-4 py-5 text-center text-sm transition-colors",
          drag ? "border-primary bg-magenta-soft/50" : "border-border hover:border-primary/40 hover:bg-muted/40",
        )}
      >
        <UploadCloud className="h-5 w-5 text-plum" />
        <span className="font-medium text-foreground">Drop files here or browse</span>
        <span className="text-xs text-muted-foreground">{hint ?? `PDF, DOCX, XLSX, JPG or PNG, up to ${maxMb} MB each`}</span>
      </button>
      <input
        ref={ref}
        type="file"
        className="hidden"
        multiple={multiple}
        accept={accept}
        onChange={(e) => {
          add(e.target.files);
          e.target.value = "";
        }}
      />
      {files.length ? (
        <ul className="grid gap-1.5">
          {files.map((f, i) => (
            <li key={`${f.name}-${i}`} className="flex items-center gap-2 rounded-md border bg-muted/30 px-2.5 py-1.5 text-sm">
              <Paperclip className="h-3.5 w-3.5 text-muted-foreground" />
              <span className="min-w-0 flex-1 truncate">{f.name}</span>
              <span className="text-xs text-muted-foreground">{f.size}</span>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-6 w-6"
                aria-label={`Remove ${f.name}`}
                onClick={() => onChange(files.filter((_, j) => j !== i))}
              >
                <X className="h-3.5 w-3.5" />
              </Button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

/** Renders announcement text: "- " lines become bullets, **text** becomes bold. */
export function RichText({ text, className }: { text: string; className?: string }) {
  const blocks: ReactNode[] = [];
  const lines = text.split("\n");
  let bullets: string[] = [];
  const inline = (s: string, key: string) =>
    s.split(/(\*\*[^*]+\*\*)/g).map((part, i) =>
      part.startsWith("**") && part.endsWith("**") ? (
        <strong key={`${key}-${i}`} className="font-semibold text-foreground">
          {part.slice(2, -2)}
        </strong>
      ) : (
        <span key={`${key}-${i}`}>{part}</span>
      ),
    );
  const flush = (k: number) => {
    if (!bullets.length) return;
    blocks.push(
      <ul key={`ul-${k}`} className="my-1 list-disc space-y-0.5 pl-5">
        {bullets.map((b, i) => (
          <li key={i}>{inline(b, `b${k}-${i}`)}</li>
        ))}
      </ul>,
    );
    bullets = [];
  };
  lines.forEach((line, i) => {
    if (/^\s*[-•]\s+/.test(line)) {
      bullets.push(line.replace(/^\s*[-•]\s+/, ""));
      return;
    }
    flush(i);
    if (line.trim()) blocks.push(<p key={`p-${i}`}>{inline(line, `p${i}`)}</p>);
  });
  flush(lines.length);
  return <div className={cn("space-y-2 text-sm leading-relaxed text-foreground/85", className)}>{blocks}</div>;
}

/** Read-rate bar: "312 of 398 read". */
export function ReadBar({ read, total, className }: { read: number; total: number; className?: string }) {
  const p = total ? Math.round((read / total) * 100) : 0;
  const tone = p >= 75 ? "bg-success" : p >= 45 ? "bg-amber" : "bg-primary";
  return (
    <div className={cn("min-w-0", className)}>
      <div className="flex items-baseline justify-between gap-2 text-xs">
        <span className="text-muted-foreground tabular">
          <span className="font-semibold text-foreground">{read}</span> of {total} read
        </span>
        <span className="font-semibold tabular text-foreground">{p}%</span>
      </div>
      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-muted">
        <div className={cn("h-full rounded-full transition-all", tone)} style={{ width: `${p}%` }} />
      </div>
    </div>
  );
}

export function errorMessage(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}

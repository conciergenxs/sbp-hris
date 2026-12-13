/**
 * Form fields for the app. Every field has a visible label above it, a
 * 56px tap target, 16px text (no iOS zoom), and an error line under it.
 * Selects, dates and attachments open bottom sheets, never browser popups.
 */
import {
  forwardRef,
  useId,
  useMemo,
  useRef,
  useState,
  type InputHTMLAttributes,
  type ReactNode,
  type TextareaHTMLAttributes,
} from "react";
import {
  CalendarDays,
  Camera,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  FileText,
  ImageIcon,
  Minus,
  Paperclip,
  Plus,
  Search,
  X,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/app/cn";
import { useT } from "@/lib/app/i18n";
import { useFmt } from "@/lib/app/format";
import { day, parseYmd, ymd } from "@/mocks/dates";
import { BottomSheet, SheetOption } from "@/components/mobile/bottom-sheet";
import { PillButton } from "@/components/mobile/pill-button";
import type { TileTone } from "@/components/mobile/icon-tile";
import { haptic } from "@/components/mobile/haptics";
import { IllustratedTile } from "@/components/mobile/illustrated-icons";

// ── Shell ───────────────────────────────────────────────────────────────────

export function Field({
  label,
  hint,
  error,
  htmlFor,
  optional,
  children,
  className,
}: {
  label?: ReactNode;
  hint?: ReactNode;
  error?: string | null;
  htmlFor?: string;
  /** Adds "(opsional)" after the label. */
  optional?: boolean;
  children: ReactNode;
  className?: string;
}) {
  const { t } = useT();
  return (
    <div className={cn("flex flex-col gap-2", className)}>
      {label && (
        <label htmlFor={htmlFor} className="px-1 text-[15px] font-semibold text-app-ink">
          {label}
          {optional && (
            <span className="font-medium text-app-ink-3"> ({t("common.optional")})</span>
          )}
        </label>
      )}
      {children}
      {error ? (
        <p role="alert" className="px-1 text-app-footnote font-medium text-app-danger">
          {error}
        </p>
      ) : hint ? (
        <p className="px-1 text-app-footnote text-app-ink-2">{hint}</p>
      ) : null}
    </div>
  );
}

const boxBase =
  "flex min-h-14 w-full items-center gap-3 rounded-app-field border bg-app-surface px-4 text-[16px] text-app-ink transition-[border-color,box-shadow] duration-200";
const boxState = (error?: boolean) =>
  error
    ? "border-app-danger/60 focus-within:ring-4 focus-within:ring-app-danger/12"
    : "border-app-line focus-within:border-app-magenta/60 focus-within:ring-4 focus-within:ring-app-magenta/10";

// ── Text ────────────────────────────────────────────────────────────────────

export const TextField = forwardRef<
  HTMLInputElement,
  InputHTMLAttributes<HTMLInputElement> & {
    label?: ReactNode;
    hint?: ReactNode;
    error?: string | null;
    optional?: boolean;
    icon?: LucideIcon;
    /** Text before the value, e.g. "Rp". */
    prefix?: string;
    /** Element after the value (a show/hide button…). */
    trailing?: ReactNode;
  }
>(function TextField(
  { label, hint, error, optional, icon: Icon, prefix, trailing, className, id, ...rest },
  ref,
) {
  const auto = useId();
  const fid = id ?? auto;
  return (
    <Field label={label} hint={hint} error={error} htmlFor={fid} optional={optional}>
      <div className={cn(boxBase, boxState(!!error), className)}>
        {Icon && <Icon size={20} className="shrink-0 text-app-ink-3" />}
        {prefix && <span className="shrink-0 font-semibold text-app-ink-2">{prefix}</span>}
        <input
          ref={ref}
          id={fid}
          aria-invalid={!!error || undefined}
          className="h-14 min-w-0 flex-1 bg-transparent font-medium outline-none placeholder:font-normal placeholder:text-app-ink-3"
          {...rest}
        />
        {trailing}
      </div>
    </Field>
  );
});

/** Rupiah amount: types digits, shows thousands separators. Value is a number. */
export function MoneyField({
  value,
  onChange,
  ...rest
}: {
  value: number | null;
  onChange: (n: number | null) => void;
  label?: ReactNode;
  hint?: ReactNode;
  error?: string | null;
  placeholder?: string;
}) {
  const f = useFmt();
  return (
    <TextField
      {...rest}
      prefix="Rp"
      inputMode="numeric"
      value={value === null ? "" : f.num(value)}
      onChange={(e) => {
        const digits = e.target.value.replace(/\D/g, "");
        onChange(digits ? Number(digits) : null);
      }}
      className="[&_input]:text-[18px] [&_input]:font-semibold [&_input]:tabular-nums"
    />
  );
}

export function TextAreaField({
  label,
  hint,
  error,
  optional,
  maxLength = 200,
  value,
  id,
  className,
  ...rest
}: TextareaHTMLAttributes<HTMLTextAreaElement> & {
  label?: ReactNode;
  hint?: ReactNode;
  error?: string | null;
  optional?: boolean;
  value: string;
}) {
  const auto = useId();
  const fid = id ?? auto;
  return (
    <Field label={label} hint={hint} error={error} htmlFor={fid} optional={optional}>
      <div className={cn(boxBase, boxState(!!error), "relative block px-0", className)}>
        <textarea
          id={fid}
          value={value}
          maxLength={maxLength}
          rows={3}
          aria-invalid={!!error || undefined}
          className="block min-h-[112px] w-full resize-none bg-transparent px-4 pt-3.5 pb-7 font-medium outline-none placeholder:font-normal placeholder:text-app-ink-3"
          {...rest}
        />
        <span className="pointer-events-none absolute right-4 bottom-2.5 text-[12px] font-medium text-app-ink-3 tabular-nums">
          {value.length}/{maxLength}
        </span>
      </div>
    </Field>
  );
}

/**
 * 24-hour time, "HH:MM" with a colon (the app's format everywhere; the
 * native time input follows the phone's locale and shows "07.30" in
 * Indonesian). Opens a sheet with an hour and a minute column.
 */
export function TimeField({
  label,
  value,
  onChange,
  error,
  hint,
  step = 5,
}: {
  label?: ReactNode;
  value: string;
  onChange: (v: string) => void;
  error?: string | null;
  hint?: ReactNode;
  /** Minute step in the picker (the current value is always offered). */
  step?: number;
}) {
  const { t } = useT();
  const fid = useId();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(value || "08:00");
  const [h, m] = (draft || "08:00").split(":");
  const hours = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, "0"));
  const minutes = useMemo(() => {
    const list = Array.from({ length: Math.ceil(60 / step) }, (_, i) =>
      String(i * step).padStart(2, "0"),
    );
    const cur = (value || "").split(":")[1];
    if (cur && !list.includes(cur)) list.push(cur);
    return list.sort();
  }, [step, value]);

  return (
    <Field label={label} hint={hint} error={error} htmlFor={fid}>
      <PickerButton
        id={fid}
        placeholder="--:--"
        display={
          value ? <span className="text-[18px] font-semibold tabular-nums">{value}</span> : null
        }
        error={!!error}
        onClick={() => {
          setDraft(value || "08:00");
          setOpen(true);
        }}
      />
      <BottomSheet
        open={open}
        onOpenChange={setOpen}
        title={typeof label === "string" ? label : t("fields.pickTime")}
        footer={
          <PillButton
            block
            onClick={() => {
              haptic();
              onChange(draft);
              setOpen(false);
            }}
          >
            {t("common.apply")}
          </PillButton>
        }
      >
        <p className="mb-3 text-center text-app-display tracking-[-0.04em] text-app-ink tabular-nums">
          {h}:{m}
        </p>
        <div className="grid grid-cols-2 gap-3">
          <TimeColumn
            label={t("fields.hour")}
            items={hours}
            value={h!}
            onPick={(x) => setDraft(`${x}:${m}`)}
          />
          <TimeColumn
            label={t("fields.minute")}
            items={minutes}
            value={m!}
            onPick={(x) => setDraft(`${h}:${x}`)}
          />
        </div>
      </BottomSheet>
    </Field>
  );
}

function TimeColumn({
  label,
  items,
  value,
  onPick,
}: {
  label: string;
  items: string[];
  value: string;
  onPick: (v: string) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  // Bring the chosen value to the middle when the sheet opens.
  const centred = useRef(false);
  const setRef = (el: HTMLDivElement | null) => {
    ref.current = el;
    if (!el || centred.current) return;
    centred.current = true;
    requestAnimationFrame(() => {
      const sel = el.querySelector<HTMLElement>("[aria-pressed=true]");
      if (sel) el.scrollTop = sel.offsetTop - el.clientHeight / 2 + sel.offsetHeight / 2;
    });
  };
  return (
    <div>
      <p className="mb-1.5 text-center text-app-footnote font-semibold text-app-ink-2">{label}</p>
      <div
        ref={setRef}
        role="group"
        aria-label={label}
        data-no-drag
        className="app-no-scrollbar relative h-[220px] overflow-y-auto overscroll-contain rounded-[18px] bg-app-sunken p-1.5"
      >
        {items.map((x) => (
          <button
            key={x}
            type="button"
            aria-pressed={x === value}
            onClick={() => {
              haptic();
              onPick(x);
            }}
            className={cn(
              "app-press flex h-11 w-full items-center justify-center rounded-[14px] text-[18px] font-semibold tabular-nums outline-none",
              x === value ? "bg-app-surface text-app-magenta shadow-app-card" : "text-app-ink-2",
            )}
          >
            {x}
          </button>
        ))}
      </div>
    </div>
  );
}

// ── Picker trigger (looks like an input, opens a sheet) ─────────────────────

function PickerButton({
  id,
  icon: Icon,
  placeholder,
  display,
  error,
  onClick,
  chevron = ChevronDown,
}: {
  id?: string;
  icon?: LucideIcon;
  placeholder: string;
  display: ReactNode;
  error?: boolean;
  onClick: () => void;
  chevron?: LucideIcon;
}) {
  const Chev = chevron;
  return (
    <button
      id={id}
      type="button"
      onClick={onClick}
      aria-invalid={error || undefined}
      className={cn(
        boxBase,
        boxState(error),
        "app-press text-left outline-none focus-visible:border-app-magenta/60 focus-visible:ring-4 focus-visible:ring-app-magenta/10",
      )}
    >
      {Icon && <Icon size={20} className="shrink-0 text-app-ink-3" />}
      <span className={cn("min-w-0 flex-1 truncate", display ? "font-medium" : "text-app-ink-3")}>
        {display || placeholder}
      </span>
      <Chev size={20} className="shrink-0 text-app-ink-3" />
    </button>
  );
}

// ── Select (sheet) ──────────────────────────────────────────────────────────

export interface SelectOption<V extends string> {
  value: V;
  label: string;
  hint?: string;
  icon?: LucideIcon;
  tone?: TileTone;
  /** Custom leading element in the sheet (an illustrated tile…) instead of the icon. */
  leading?: ReactNode;
  disabled?: boolean;
}

export function SelectField<V extends string>({
  label,
  hint,
  error,
  placeholder,
  sheetTitle,
  options,
  value,
  onChange,
  optional,
  searchable,
}: {
  label?: ReactNode;
  hint?: ReactNode;
  error?: string | null;
  placeholder?: string;
  sheetTitle?: string;
  options: SelectOption<V>[];
  value: V | null;
  onChange: (v: V) => void;
  optional?: boolean;
  /** Adds a search box (on by default past 8 options). */
  searchable?: boolean;
}) {
  const { t } = useT();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const id = useId();
  const selected = options.find((o) => o.value === value);
  const showSearch = searchable ?? options.length > 8;
  const shown = q
    ? options.filter((o) => o.label.toLowerCase().includes(q.trim().toLowerCase()))
    : options;
  return (
    <Field label={label} hint={hint} error={error} htmlFor={id} optional={optional}>
      <PickerButton
        id={id}
        icon={selected?.icon}
        placeholder={placeholder ?? t("common.choose")}
        display={selected?.label}
        error={!!error}
        onClick={() => setOpen(true)}
      />
      <BottomSheet
        open={open}
        onOpenChange={(o) => {
          setOpen(o);
          if (!o) setQ("");
        }}
        title={sheetTitle ?? (typeof label === "string" ? label : t("common.choose"))}
      >
        {showSearch && (
          <div className="sticky top-0 z-10 -mx-1 mb-2 bg-app-surface px-1 pb-2">
            <div className="flex h-12 items-center gap-2 rounded-full bg-app-sunken px-4">
              <Search size={18} className="text-app-ink-3" />
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder={t("common.search")}
                className="min-w-0 flex-1 bg-transparent text-[16px] outline-none placeholder:text-app-ink-3"
              />
            </div>
          </div>
        )}
        <div className="-mx-2 flex flex-col gap-0.5">
          {shown.map((o) => (
            <SheetOption
              key={o.value}
              icon={o.leading ? undefined : o.icon}
              leading={o.leading}
              tone={o.tone}
              title={o.label}
              hint={o.hint}
              selected={o.value === value}
              onClick={() => {
                if (o.disabled) return;
                haptic();
                onChange(o.value);
                setOpen(false);
              }}
              trailing={
                o.value === value ? (
                  <Check size={22} strokeWidth={2.6} className="shrink-0 text-app-magenta" />
                ) : null
              }
            />
          ))}
          {!shown.length && (
            <p className="py-8 text-center text-app-callout text-app-ink-2">
              {t("common.noResults")}
            </p>
          )}
        </div>
      </BottomSheet>
    </Field>
  );
}

// ── Date (sheet calendar) ───────────────────────────────────────────────────

export type DateRange = { start: string; end: string };

/**
 * Single date, or a range with `range`. Values are `YYYY-MM-DD`.
 * `min` / `max` bound the calendar; `disabled(date)` greys out days.
 */
export function DateField(
  props: {
    label?: ReactNode;
    hint?: ReactNode;
    error?: string | null;
    placeholder?: string;
    min?: string;
    max?: string;
    disabled?: (date: string) => boolean;
    optional?: boolean;
  } & (
    | { range?: false; value: string | null; onChange: (v: string) => void }
    | { range: true; value: DateRange | null; onChange: (v: DateRange) => void }
  ),
) {
  const { t } = useT();
  const f = useFmt();
  const [open, setOpen] = useState(false);
  const id = useId();
  const display = props.range
    ? props.value
      ? props.value.start === props.value.end
        ? f.weekdayDate(props.value.start)
        : f.range(props.value.start, props.value.end)
      : ""
    : props.value
      ? f.weekdayDate(props.value)
      : "";
  return (
    <Field
      label={props.label}
      hint={props.hint}
      error={props.error}
      htmlFor={id}
      optional={props.optional}
    >
      <PickerButton
        id={id}
        icon={CalendarDays}
        placeholder={props.placeholder ?? t(props.range ? "fields.pickDates" : "fields.pickDate")}
        display={display}
        error={!!props.error}
        onClick={() => setOpen(true)}
      />
      <BottomSheet
        open={open}
        onOpenChange={setOpen}
        title={typeof props.label === "string" ? props.label : t("fields.pickDate")}
      >
        <CalendarPicker {...props} onDone={() => setOpen(false)} />
      </BottomSheet>
    </Field>
  );
}

function CalendarPicker(
  props: {
    min?: string;
    max?: string;
    disabled?: (date: string) => boolean;
    onDone: () => void;
  } & (
    | { range?: false; value: string | null; onChange: (v: string) => void }
    | { range: true; value: DateRange | null; onChange: (v: DateRange) => void }
  ),
) {
  const { t } = useT();
  const f = useFmt();
  const initial = props.range ? props.value?.start : props.value;
  const [cursor, setCursor] = useState(() => {
    // With nothing picked, open on today, or on the first month with a
    // date that can be picked.
    const from = props.min && props.min > day(0) ? props.min : day(0);
    const d = parseYmd(initial ?? from);
    return new Date(d.getFullYear(), d.getMonth(), 1);
  });
  const [draft, setDraft] = useState<{ start: string | null; end: string | null }>(() =>
    props.range && props.value ? { ...props.value } : { start: null, end: null },
  );

  const cells = useMemo(() => {
    const first = new Date(cursor);
    const lead = (first.getDay() + 6) % 7; // Monday first
    const daysIn = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 0).getDate();
    const out: (string | null)[] = Array.from({ length: lead }, () => null);
    for (let i = 1; i <= daysIn; i++)
      out.push(ymd(new Date(cursor.getFullYear(), cursor.getMonth(), i)));
    return out;
  }, [cursor]);

  const todayStr = day(0);
  const isOff = (d: string) =>
    (props.min && d < props.min) || (props.max && d > props.max) || props.disabled?.(d);

  const pick = (d: string) => {
    haptic();
    if (!props.range) {
      props.onChange(d);
      props.onDone();
      return;
    }
    if (!draft.start || draft.end) setDraft({ start: d, end: null });
    else if (d < draft.start) setDraft({ start: d, end: draft.start });
    else setDraft({ start: draft.start, end: d });
  };

  const sel = props.range ? draft : { start: props.value, end: props.value };
  const weekdays = [1, 2, 3, 4, 5, 6, 0].map((i) => f.daysShort[i]!);
  const shift = (n: number) => setCursor((c) => new Date(c.getFullYear(), c.getMonth() + n, 1));

  return (
    <div>
      <div className="mb-3 flex items-center justify-between">
        <button
          type="button"
          aria-label={t("fields.prevMonth")}
          onClick={() => shift(-1)}
          className="app-press flex h-10 w-10 items-center justify-center rounded-full bg-app-sunken text-app-ink"
        >
          <ChevronLeft size={20} />
        </button>
        <p className="text-app-headline text-app-ink">{f.month(cursor)}</p>
        <button
          type="button"
          aria-label={t("fields.nextMonth")}
          onClick={() => shift(1)}
          className="app-press flex h-10 w-10 items-center justify-center rounded-full bg-app-sunken text-app-ink"
        >
          <ChevronRight size={20} />
        </button>
      </div>
      <div className="grid grid-cols-7 text-center">
        {weekdays.map((w) => (
          <span key={w} className="pb-2 text-[13px] font-semibold text-app-ink-3">
            {w}
          </span>
        ))}
        {cells.map((d, i) => {
          if (!d) return <span key={`e${i}`} />;
          const off = isOff(d);
          const isStart = d === sel.start;
          const isEnd = d === (sel.end ?? sel.start);
          const inRange = !!sel.start && !!sel.end && d > sel.start && d < sel.end;
          const selected = isStart || isEnd;
          const weekend = [0, 6].includes(parseYmd(d).getDay());
          return (
            <div
              key={d}
              className={cn(
                "relative flex h-12 items-center justify-center",
                inRange && "bg-app-plum-tint",
                props.range &&
                  isStart &&
                  sel.end &&
                  sel.end !== sel.start &&
                  "bg-gradient-to-r from-transparent from-50% to-app-magenta-tint to-50%",
                props.range &&
                  isEnd &&
                  sel.start !== sel.end &&
                  sel.end &&
                  "bg-gradient-to-l from-transparent from-50% to-app-magenta-tint to-50%",
              )}
            >
              <button
                type="button"
                disabled={!!off}
                onClick={() => pick(d)}
                aria-pressed={selected}
                className={cn(
                  "app-press relative flex h-11 w-11 items-center justify-center rounded-full text-[16px] font-semibold tabular-nums outline-none",
                  selected
                    ? "bg-app-magenta text-white shadow-[0_6px_14px_-6px_rgb(196_0_122/0.55)]"
                    : weekend
                      ? "text-app-ink-2"
                      : "text-app-ink",
                  off && "text-app-ink-3/50 line-through decoration-app-ink-3/40",
                  !selected && !off && "active:bg-app-sunken",
                )}
              >
                {parseYmd(d).getDate()}
                {d === todayStr && !selected && (
                  <span className="absolute bottom-1.5 h-1 w-1 rounded-full bg-app-magenta" />
                )}
              </button>
            </div>
          );
        })}
      </div>
      {props.range && (
        <div className="mt-5 flex items-center gap-3">
          <p className="min-w-0 flex-1 text-app-callout font-semibold text-app-ink">
            {draft.start ? f.range(draft.start, draft.end ?? draft.start) : t("fields.pickStart")}
          </p>
          <PillButton
            size="md"
            disabled={!draft.start}
            onClick={() => {
              if (!draft.start) return;
              (props.onChange as (v: DateRange) => void)({
                start: draft.start,
                end: draft.end ?? draft.start,
              });
              props.onDone();
            }}
          >
            {t("common.apply")}
          </PillButton>
        </div>
      )}
    </div>
  );
}

// ── Attachments ─────────────────────────────────────────────────────────────

export interface Attachment {
  id: string;
  name: string;
  size: number;
  type: string;
  /** blob: URL for previews (images). */
  url: string;
}

/**
 * Photo / file attachments. Opens a small sheet with Camera, Gallery and
 * File. Images show as thumbnails. Validates count and size.
 */
export function AttachField({
  label,
  hint,
  error,
  value,
  onChange,
  max = 5,
  maxSizeMb = 10,
  accept = "image/*,application/pdf",
  optional,
}: {
  label?: ReactNode;
  hint?: ReactNode;
  error?: string | null;
  value: Attachment[];
  onChange: (v: Attachment[]) => void;
  max?: number;
  maxSizeMb?: number;
  accept?: string;
  optional?: boolean;
}) {
  const { t } = useT();
  const [open, setOpen] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const camera = useRef<HTMLInputElement>(null);
  const gallery = useRef<HTMLInputElement>(null);
  const file = useRef<HTMLInputElement>(null);

  const add = (list: FileList | null) => {
    setOpen(false);
    if (!list?.length) return;
    const room = max - value.length;
    const files = Array.from(list).slice(0, room);
    const tooBig = files.find((x) => x.size > maxSizeMb * 1024 * 1024);
    if (tooBig) {
      setLocalError(t("fields.fileTooBig", { max: maxSizeMb }));
      return;
    }
    setLocalError(null);
    onChange([
      ...value,
      ...files.map((x) => ({
        id: `${x.name}-${x.size}-${Math.random().toString(36).slice(2, 7)}`,
        name: x.name,
        size: x.size,
        type: x.type,
        url: URL.createObjectURL(x),
      })),
    ]);
  };

  const remove = (id: string) => onChange(value.filter((a) => a.id !== id));

  return (
    <Field
      label={label}
      hint={hint ?? t("fields.attachHint", { max, size: maxSizeMb })}
      error={error ?? localError}
      optional={optional}
    >
      {/* Full width: each file is a row, and the add button fills the line. */}
      <div className="flex flex-col gap-2">
        {value.map((a) => (
          <div
            key={a.id}
            className="flex min-h-[64px] items-center gap-3 rounded-[18px] border border-app-line bg-app-surface py-2.5 pr-2 pl-2.5"
          >
            {a.type.startsWith("image/") ? (
              <span className="flex h-11 w-11 shrink-0 overflow-hidden rounded-[12px]">
                <img src={a.url} alt="" className="h-full w-full object-cover" />
              </span>
            ) : (
              <IllustratedTile name="documents" size={44} />
            )}
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[15px] font-semibold text-app-ink">
                {a.name}
              </span>
              <span className="block text-app-footnote text-app-ink-3 tabular-nums">
                {a.size >= 1024 * 1024
                  ? `${(a.size / 1024 / 1024).toFixed(1)} MB`
                  : `${Math.max(1, Math.round(a.size / 1024))} KB`}
              </span>
            </span>
            <button
              type="button"
              aria-label={t("common.remove")}
              onClick={() => remove(a.id)}
              className="app-press flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-app-ink-2 active:bg-app-sunken"
            >
              <X size={18} strokeWidth={2.4} />
            </button>
          </div>
        ))}
        {value.length < max && (
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="app-press flex min-h-[64px] w-full items-center gap-3 rounded-[18px] border-[1.5px] border-dashed border-app-magenta/30 bg-app-magenta-tint/50 py-2.5 pr-4 pl-2.5 text-left outline-none focus-visible:ring-4 focus-visible:ring-app-magenta/15"
          >
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[12px] bg-app-surface text-app-magenta shadow-app-card">
              <Plus size={22} strokeWidth={2.4} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[15px] font-semibold text-app-magenta">
                {t("fields.attachTitle")}
              </span>
              <span className="block text-app-footnote text-app-ink-2">
                {t("fields.attachTypes")}
              </span>
            </span>
          </button>
        )}
      </div>
      <input
        ref={camera}
        type="file"
        accept="image/*"
        capture="environment"
        hidden
        onChange={(e) => add(e.target.files)}
      />
      <input
        ref={gallery}
        type="file"
        accept="image/*"
        multiple
        hidden
        onChange={(e) => add(e.target.files)}
      />
      <input
        ref={file}
        type="file"
        accept={accept}
        multiple
        hidden
        onChange={(e) => add(e.target.files)}
      />
      <BottomSheet open={open} onOpenChange={setOpen} title={t("fields.attachTitle")}>
        <div className="-mx-2 flex flex-col gap-0.5">
          <SheetOption
            icon={Camera}
            tone="magenta"
            title={t("fields.camera")}
            hint={t("fields.cameraHint")}
            onClick={() => camera.current?.click()}
          />
          <SheetOption
            icon={ImageIcon}
            tone="violet"
            title={t("fields.gallery")}
            onClick={() => gallery.current?.click()}
          />
          <SheetOption
            icon={Paperclip}
            tone="blue"
            title={t("fields.file")}
            hint={t("fields.fileHint")}
            onClick={() => file.current?.click()}
          />
        </div>
      </BottomSheet>
    </Field>
  );
}

// ── Number stepper ──────────────────────────────────────────────────────────

export function NumberStepper({
  label,
  hint,
  value,
  onChange,
  min = 0,
  max = 99,
  step = 1,
  unit,
}: {
  label?: ReactNode;
  hint?: ReactNode;
  value: number;
  onChange: (n: number) => void;
  min?: number;
  max?: number;
  step?: number;
  /** Shown after the number, e.g. "menit". */
  unit?: string;
}) {
  const { t } = useT();
  const btn =
    "app-press flex h-11 w-11 items-center justify-center rounded-full bg-app-sunken text-app-ink outline-none disabled:opacity-35 focus-visible:ring-4 focus-visible:ring-app-magenta/15";
  const set = (n: number) => {
    haptic();
    onChange(Math.min(max, Math.max(min, n)));
  };
  return (
    <Field label={label} hint={hint}>
      <div className={cn(boxBase, "border-app-line justify-between px-2")}>
        <button
          type="button"
          aria-label={t("fields.decrease")}
          className={btn}
          disabled={value <= min}
          onClick={() => set(value - step)}
        >
          <Minus size={20} strokeWidth={2.4} />
        </button>
        <span className="text-[20px] font-bold text-app-ink tabular-nums" aria-live="polite">
          {value}
          {unit && <span className="ml-1 text-[15px] font-semibold text-app-ink-2">{unit}</span>}
        </span>
        <button
          type="button"
          aria-label={t("fields.increase")}
          className={btn}
          disabled={value >= max}
          onClick={() => set(value + step)}
        >
          <Plus size={20} strokeWidth={2.4} />
        </button>
      </div>
    </Field>
  );
}

// ── Toggle ──────────────────────────────────────────────────────────────────

/** iOS-style switch. Put it in a ListRow `trailing`, or use ToggleRow. */
export function Toggle({
  checked,
  onChange,
  label,
  disabled,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => {
        haptic();
        onChange(!checked);
      }}
      className={cn(
        "relative h-[31px] w-[51px] shrink-0 rounded-full transition-colors duration-300 ease-app-spring outline-none focus-visible:ring-4 focus-visible:ring-app-magenta/20 disabled:opacity-40",
        checked ? "bg-app-magenta" : "bg-[#e3dae1]",
      )}
    >
      <span
        className={cn(
          "absolute top-[2px] left-[2px] h-[27px] w-[27px] rounded-full bg-white shadow-[0_3px_8px_rgb(0_0_0/0.15),0_1px_1px_rgb(0_0_0/0.16)] transition-transform duration-300 ease-app-spring",
          checked && "translate-x-[20px]",
        )}
      />
    </button>
  );
}

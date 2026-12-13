/**
 * Writing an announcement: a modal with templates, the message with an
 * attachment, who gets it, and a preview of the employee's phone. Opened from
 * Home's Announcements card.
 */
import { useRef, useState } from "react";
import {
  CalendarStar,
  FileText,
  HardHat,
  Megaphone,
  Paperclip,
  PushPin,
  UsersThree,
  Wallet,
  X,
  type Icon,
} from "@phosphor-icons/react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { MetricTone } from "@/components/app/metric-icon";
import { useMutation } from "@/lib/use-api";
import { useSession } from "@/lib/session";
import {
  CATEGORY_LABEL,
  postAnnouncement,
  type AnnouncementCategory,
} from "@/lib/api/announcements";
import { employees } from "@/mocks/data/employees";
import { branches } from "@/mocks/data/company";
import { num } from "@/lib/format";

/** Each category keeps one icon and tint, in the Home list and here. */
export const CATEGORY_LOOK: Record<AnnouncementCategory, { icon: Icon; tone: MetricTone }> = {
  general: { icon: Megaphone, tone: "default" },
  hr: { icon: UsersThree, tone: "brand" },
  safety: { icon: HardHat, tone: "warning" },
  holiday: { icon: CalendarStar, tone: "success" },
  payroll: { icon: Wallet, tone: "default" },
};

export interface Template {
  key: string;
  label: string;
  category: AnnouncementCategory;
  title: string;
  body: string;
}

/** Starting points. The brackets show what to fill in. */
export const TEMPLATES: Template[] = [
  {
    key: "holiday",
    label: "Holiday",
    category: "holiday",
    title: "Offices closed on [date]",
    body: "All offices, factories and warehouses close on [date] for [holiday]. Work resumes on [date].\n\nAnyone scheduled to work that day will hear from their manager.",
  },
  {
    key: "payday",
    label: "Payday change",
    category: "payroll",
    title: "[Month] payday moves to [date]",
    body: "Salaries for [month] are transferred on [date]. Payslips appear in the app the same day.\n\nOvertime and reimbursements approved by [date] are paid this month.",
  },
  {
    key: "safety",
    label: "Safety notice",
    category: "safety",
    title: "Safety: [rule] in [area]",
    body: "From [date], everyone entering [area] must [rule].\n\nLine leaders check this before each shift.",
  },
  {
    key: "policy",
    label: "Policy update",
    category: "hr",
    title: "[Policy] changes from [date]",
    body: "From [date], [what changes].\n\nThe full policy is attached. Ask HR if anything is unclear.",
  },
  {
    key: "event",
    label: "Event",
    category: "general",
    title: "[Event] on [date]",
    body: "Join [event] on [date], [time], at [place].\n\n[What to bring or prepare].",
  },
];

const MAX_FILE_MB = 10;
const TITLE_MAX = 80;

function reachOf(branchIds: string[]) {
  return employees.filter((e) => e.active && (!branchIds.length || branchIds.includes(e.branchId)))
    .length;
}

function fileSize(bytes: number) {
  return bytes < 1024 * 1024
    ? `${Math.max(1, Math.round(bytes / 1024))} KB`
    : `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

interface Attached {
  name: string;
  path: string;
  size: number;
}

/* ── Compose ──────────────────────────────────────────────────────────── */

export function ComposeDialog({
  template,
  onClose,
}: {
  template: Template | "blank" | null;
  onClose: () => void;
}) {
  const s = useSession();
  const [picked, setPicked] = useState<string>("blank");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [category, setCategory] = useState<AnnouncementCategory>("general");
  const [site, setSite] = useState("all");
  const [pinned, setPinned] = useState(false);
  const [file, setFile] = useState<Attached | null>(null);
  const [tried, setTried] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const post = useMutation(postAnnouncement);
  const [openedWith, setOpenedWith] = useState<typeof template>(null);

  const apply = (t: Template | null) => {
    setPicked(t?.key ?? "blank");
    setTitle(t?.title ?? "");
    setBody(t?.body ?? "");
    setCategory(t?.category ?? "general");
    setTried(false);
  };

  // Reset each time the modal opens, starting from the chosen template.
  if (template !== openedWith) {
    setOpenedWith(template);
    if (template) {
      apply(template === "blank" ? null : template);
      setSite("all");
      setPinned(false);
      setFile(null);
    }
  }

  const branchIds = site === "all" ? [] : [site];
  const reach = reachOf(branchIds);
  const unfilled = /\[[^\]]+\]/.test(title + body);

  const attach = (f: File | undefined) => {
    if (!f) return;
    if (f.size > MAX_FILE_MB * 1024 * 1024) {
      toast.error(`${f.name} is over ${MAX_FILE_MB} MB.`);
      return;
    }
    setFile({ name: f.name, path: URL.createObjectURL(f), size: f.size });
  };

  const submit = async () => {
    setTried(true);
    if (!title.trim() || !body.trim() || unfilled) return;
    await post.run({
      title: title.trim(),
      body: body.trim(),
      category,
      branchIds,
      pinned,
      author: s.employee.fullName,
      attachment: file ? { name: file.name, path: file.path } : null,
    });
    toast.success(`Published to ${num(reach)} employees`);
    onClose();
  };

  const paragraphs = body
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);

  return (
    <Dialog open={!!template} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[94vh] grid-rows-[auto_minmax(0,1fr)_auto] gap-0 overflow-hidden p-0 sm:max-w-[1040px]">
        <DialogHeader className="border-b px-7 py-5 text-left">
          <DialogTitle className="text-lg">New announcement</DialogTitle>
          <DialogDescription>
            Shows in the SBP People app and sends a push notification.
          </DialogDescription>
        </DialogHeader>
        <div className="grid min-h-0 grid-cols-1 overflow-y-auto md:grid-cols-[minmax(0,1fr)_304px]">
          <div className="space-y-6 px-7 py-6">
            {/* Template */}
            <div className="flex flex-wrap gap-1" role="radiogroup" aria-label="Start from">
              {[null, ...TEMPLATES].map((t) => {
                const on = picked === (t?.key ?? "blank");
                const I = t ? CATEGORY_LOOK[t.category].icon : FileText;
                return (
                  <button
                    key={t?.key ?? "blank"}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    onClick={() => apply(t)}
                    className={cn(
                      "inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full border px-2.5 text-[13px] font-medium transition-colors",
                      on
                        ? "border-primary bg-magenta-soft text-primary"
                        : "text-muted-foreground hover:border-foreground/30 hover:text-foreground",
                    )}
                  >
                    <I weight={on ? "fill" : "regular"} className="h-3.5 w-3.5" />
                    {t?.label ?? "Blank"}
                  </button>
                );
              })}
            </div>

            {/* Title */}
            <div className="grid gap-1.5">
              <div className="flex items-baseline justify-between">
                <Label htmlFor="ann-title">Title</Label>
                <span className="text-xs text-muted-foreground tabular">
                  {title.length}/{TITLE_MAX}
                </span>
              </div>
              <Input
                id="ann-title"
                value={title}
                maxLength={TITLE_MAX}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. December payday moves to 24 Dec"
                className="h-11 text-[15px]"
                aria-invalid={tried && !title.trim()}
              />
            </div>

            {/* Message with its attachment */}
            <div className="grid gap-1.5">
              <Label htmlFor="ann-body">Message</Label>
              <div
                className={cn(
                  "rounded-lg border bg-background shadow-xs transition-colors focus-within:border-primary/50 focus-within:ring-1 focus-within:ring-primary/30",
                  tried && !body.trim() && "border-destructive",
                )}
              >
                <textarea
                  id="ann-body"
                  rows={6}
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                  placeholder="Write what employees need to know. Leave an empty line between paragraphs."
                  className="block w-full resize-none rounded-t-lg bg-transparent px-3.5 pt-3 pb-2 text-[15px] leading-relaxed outline-none placeholder:text-muted-foreground"
                  aria-invalid={tried && !body.trim()}
                />
                {file ? (
                  <div className="mx-3 mb-2 flex items-center gap-2.5 rounded-md border bg-muted/40 px-3 py-2 text-sm">
                    <Paperclip className="h-4 w-4 shrink-0 text-muted-foreground" />
                    <span className="min-w-0 flex-1 truncate font-medium">{file.name}</span>
                    <span className="shrink-0 text-xs text-muted-foreground">
                      {fileSize(file.size)}
                    </span>
                    <button
                      type="button"
                      onClick={() => setFile(null)}
                      aria-label={`Remove ${file.name}`}
                      className="flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded text-muted-foreground hover:bg-muted hover:text-foreground"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ) : null}
                <div className="flex items-center gap-2 border-t px-2 py-1.5">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-8 text-muted-foreground hover:text-foreground"
                    onClick={() => fileInput.current?.click()}
                  >
                    <Paperclip /> {file ? "Replace file" : "Attach file"}
                  </Button>
                  <span className="text-xs text-muted-foreground">
                    PDF or image, up to {MAX_FILE_MB} MB
                  </span>
                  <input
                    ref={fileInput}
                    type="file"
                    accept=".pdf,image/*"
                    className="hidden"
                    onChange={(e) => {
                      attach(e.target.files?.[0]);
                      e.target.value = "";
                    }}
                  />
                </div>
              </div>
            </div>

            {/* Who and how */}
            <div className="grid gap-5 sm:grid-cols-2">
              <div className="grid content-start gap-1.5">
                <Label>Send to</Label>
                <Select value={site} onValueChange={setSite}>
                  <SelectTrigger className="h-10">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Everyone</SelectItem>
                    {branches.map((b) => (
                      <SelectItem key={b.id} value={b.id}>
                        {b.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <p className="flex items-center gap-1.5 text-[13px] text-muted-foreground">
                  <UsersThree className="h-3.5 w-3.5" />
                  {num(reach)} employees get it
                </p>
              </div>
              <div className="grid content-start gap-1.5">
                <Label>Category</Label>
                <Select
                  value={category}
                  onValueChange={(v) => setCategory(v as AnnouncementCategory)}
                >
                  <SelectTrigger className="h-10">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {(Object.keys(CATEGORY_LABEL) as AnnouncementCategory[]).map((c) => (
                      <SelectItem key={c} value={c}>
                        {CATEGORY_LABEL[c]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <label className="flex cursor-pointer items-center gap-3 rounded-lg border px-4 py-3">
              <PushPin
                weight={pinned ? "fill" : "regular"}
                className={cn(
                  "h-5 w-5 shrink-0",
                  pinned ? "text-primary" : "text-muted-foreground",
                )}
              />
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-medium">Pin to the top</span>
                <span className="block text-[13px] text-muted-foreground">
                  Stays above other announcements in the app until you unpin it.
                </span>
              </span>
              <Switch checked={pinned} onCheckedChange={setPinned} />
            </label>

            {tried && (!title.trim() || !body.trim()) ? (
              <p className="text-sm text-destructive">Add a title and a message.</p>
            ) : tried && unfilled ? (
              <p className="text-sm text-destructive">Replace the parts in [brackets].</p>
            ) : null}
          </div>

          <div className="hidden border-l bg-[#f7f2f5] px-6 py-6 md:block">
            <p className="text-[13px] font-medium text-muted-foreground">
              Preview on the employee's phone
            </p>
            <PhonePreview
              title={title}
              paragraphs={paragraphs}
              category={CATEGORY_LABEL[category]}
              author={s.employee.fullName}
              pinned={pinned}
              file={file?.name}
            />
          </div>
        </div>
        <DialogFooter className="border-t px-7 py-4 sm:items-center sm:justify-between">
          <p className="hidden text-[13px] text-muted-foreground sm:block">
            {num(reach)} employees get a push notification.
          </p>
          <div className="flex gap-2">
            <Button variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button onClick={submit} disabled={post.pending}>
              <Megaphone weight="fill" /> Publish
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function PhonePreview({
  title,
  paragraphs,
  category,
  author,
  pinned,
  file,
}: {
  title: string;
  paragraphs: string[];
  category: string;
  author: string;
  pinned: boolean;
  file?: string;
}) {
  return (
    <div className="mx-auto mt-4 h-[480px] w-[256px] overflow-hidden rounded-[34px] border-[6px] border-[#1f1a1e] bg-[#f6f1f4] shadow-xl">
      <div className="flex h-8 items-center justify-center">
        <span className="h-1.5 w-16 rounded-full bg-[#1f1a1e]/80" />
      </div>
      <div className="mx-3 rounded-2xl bg-white/90 p-3 shadow-sm">
        <p className="text-[10px] font-medium text-[#6b5b66]">SBP People, now</p>
        <p className="mt-0.5 truncate text-[12px] font-semibold">{title || "Title"}</p>
        <p className="line-clamp-2 text-[11px] text-[#6b5b66]">{paragraphs[0] ?? "Your message"}</p>
      </div>
      <div className="mt-3 h-full overflow-hidden rounded-t-[22px] bg-white px-4 pt-4">
        <p className="flex items-center gap-1.5 text-[11px] font-semibold text-[#c4007a]">
          {pinned ? <PushPin weight="fill" className="h-3 w-3" /> : null}
          {category}
        </p>
        <p className="mt-1 text-[16px] leading-[21px] font-bold break-words">{title || "Title"}</p>
        <p className="mt-1 text-[11px] text-[#6b5b66]">{author}, today</p>
        <div className="mt-3 space-y-2 text-[12px] leading-[18px] break-words">
          {(paragraphs.length ? paragraphs : ["Your message"]).map((p, i) => (
            <p key={i}>{p}</p>
          ))}
        </div>
        {file ? (
          <div className="mt-3 flex items-center gap-1.5 rounded-lg border border-[#eadfe6] px-2.5 py-2 text-[11px] font-medium text-[#c4007a]">
            <Paperclip className="h-3 w-3 shrink-0" />
            <span className="truncate">{file}</span>
          </div>
        ) : null}
      </div>
    </div>
  );
}

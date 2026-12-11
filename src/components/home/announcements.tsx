/**
 * Writing an announcement: a modal with templates, who gets it, and a
 * preview of the employee's phone. Opened from Home's Announcement tab.
 */
import { useState } from "react";
import { Pin, Users } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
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

interface Template {
  key: string;
  label: string;
  category: AnnouncementCategory;
  title: string;
  body: string;
}

/** Starting points. The brackets show what to fill in. */
const TEMPLATES: Template[] = [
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

function reachOf(branchIds: string[]) {
  return employees.filter((e) => e.active && (!branchIds.length || branchIds.includes(e.branchId)))
    .length;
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
  const [tried, setTried] = useState(false);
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
    }
  }

  const branchIds = site === "all" ? [] : [site];
  const reach = reachOf(branchIds);
  const unfilled = /\[[^\]]+\]/.test(title + body);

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
      <DialogContent className="max-h-[94vh] gap-0 overflow-hidden p-0 sm:max-w-[960px]">
        <DialogHeader className="border-b px-7 py-5">
          <DialogTitle className="text-lg">New announcement</DialogTitle>
          <DialogDescription className="sr-only">
            Write an announcement for the SBP People app.
          </DialogDescription>
        </DialogHeader>
        <div className="grid min-h-0 grid-cols-1 overflow-y-auto md:grid-cols-[1fr_340px]">
          <div className="space-y-5 px-7 py-6">
            <div>
              <Label className="mb-2 block">Start from</Label>
              <div className="flex flex-wrap gap-1.5">
                {[null, ...TEMPLATES].map((t) => (
                  <button
                    key={t?.key ?? "blank"}
                    type="button"
                    onClick={() => apply(t)}
                    className={cn(
                      "cursor-pointer rounded-full border px-3 py-1 text-[13px] font-medium transition-colors",
                      picked === (t?.key ?? "blank")
                        ? "border-primary bg-[#fbeef6] text-primary"
                        : "hover:border-foreground/30",
                    )}
                  >
                    {t?.label ?? "Blank"}
                  </button>
                ))}
              </div>
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="ann-title">Title</Label>
              <Input
                id="ann-title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                aria-invalid={tried && !title.trim()}
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="ann-body">Message</Label>
              <Textarea
                id="ann-body"
                rows={6}
                value={body}
                onChange={(e) => setBody(e.target.value)}
                aria-invalid={tried && !body.trim()}
              />
            </div>
            <div className="grid gap-5 sm:grid-cols-2">
              <div className="grid gap-1.5">
                <Label>Send to</Label>
                <Select value={site} onValueChange={setSite}>
                  <SelectTrigger>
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
                <p className="flex items-center gap-1.5 text-[14px] text-muted-foreground">
                  <Users className="h-3.5 w-3.5" />
                  <span className="font-medium text-foreground">{num(reach)} employees</span> get it
                </p>
              </div>
              <div className="grid content-start gap-1.5">
                <Label>Category</Label>
                <Select
                  value={category}
                  onValueChange={(v) => setCategory(v as AnnouncementCategory)}
                >
                  <SelectTrigger>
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
            <label className="flex w-fit cursor-pointer items-center gap-3 text-sm">
              <Switch checked={pinned} onCheckedChange={setPinned} />
              Pin to the top of the app
            </label>
            {tried && (!title.trim() || !body.trim()) ? (
              <p className="text-sm text-destructive">Add a title and a message.</p>
            ) : tried && unfilled ? (
              <p className="text-sm text-destructive">Replace the parts in [brackets].</p>
            ) : null}
          </div>

          <div className="hidden border-l bg-[#f7f2f5] px-7 py-6 md:block">
            <p className="text-[13px] font-medium text-muted-foreground">On the employee's phone</p>
            <PhonePreview
              title={title}
              paragraphs={paragraphs}
              category={CATEGORY_LABEL[category]}
              author={s.employee.fullName}
              pinned={pinned}
            />
          </div>
        </div>
        <DialogFooter className="border-t px-7 py-4">
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={post.pending}>
            Publish to {num(reach)} employees
          </Button>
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
}: {
  title: string;
  paragraphs: string[];
  category: string;
  author: string;
  pinned: boolean;
}) {
  return (
    <div className="mx-auto mt-4 h-[460px] w-[260px] overflow-hidden rounded-[34px] border-[6px] border-[#1f1a1e] bg-[#f6f1f4] shadow-xl">
      <div className="flex h-8 items-center justify-center">
        <span className="h-1.5 w-16 rounded-full bg-[#1f1a1e]/80" />
      </div>
      <div className="mx-3 rounded-2xl bg-white/90 p-3 shadow-sm">
        <p className="text-[10px] font-medium tracking-wide text-[#6b5b66]">SBP PEOPLE, now</p>
        <p className="mt-0.5 truncate text-[12px] font-semibold">{title || "Title"}</p>
        <p className="line-clamp-2 text-[11px] text-[#6b5b66]">{paragraphs[0] ?? "Your message"}</p>
      </div>
      <div className="mt-3 h-full rounded-t-[22px] bg-white px-4 pt-4">
        <p className="flex items-center gap-1.5 text-[11px] font-semibold text-[#c4007a]">
          {pinned ? <Pin className="h-3 w-3" /> : null}
          {category}
        </p>
        <p className="mt-1 text-[16px] leading-[21px] font-bold break-words">{title || "Title"}</p>
        <p className="mt-1 text-[11px] text-[#6b5b66]">{author}, today</p>
        <div className="mt-3 space-y-2 text-[12px] leading-[18px] break-words">
          {(paragraphs.length ? paragraphs : ["Your message"]).map((p, i) => (
            <p key={i}>{p}</p>
          ))}
        </div>
      </div>
    </div>
  );
}

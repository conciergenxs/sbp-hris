/**
 * Home's announcements card: write one (the main job, so it sits on top with
 * the templates one click away), then everything already published, newest
 * first and pinned ones on top. Contracts ending live on the employee list
 * (the Home card links there); checklist tasks live on Onboarding/Offboarding.
 */
import { useMemo, useState } from "react";
import { MagnifyingGlass, Paperclip, PencilSimpleLine, PushPin } from "@phosphor-icons/react";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";
import { CATEGORY_LOOK, ComposeDialog, type Template } from "@/components/home/announcements";
import { CardEmpty, CardScroll, HomeCard, LI, LIST } from "@/components/home/card";
import { MetricIconTile } from "@/components/app/metric-icon";
import { PersonAvatar } from "@/components/app/person";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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
import { ConfirmDialog } from "@/components/payroll/decision-dialog";
import { useApi, useMutation } from "@/lib/use-api";
import { useSession } from "@/lib/session";
import {
  CATEGORY_LABEL,
  deleteAnnouncement,
  listCompanyAnnouncements,
  type Announcement,
  type AnnouncementCategory,
} from "@/lib/api/announcements";
import { branchById } from "@/mocks/data/company";
import { fmtDate, fmtDayMonth, fmtRelative, num } from "@/lib/format";
import { cn } from "@/lib/utils";

/** About three rows show; the rest scroll under a fade. */
const LIST_HEIGHT = "max-h-[14.25rem]";

const audienceOf = (a: Announcement) =>
  a.branchIds.length ? a.branchIds.map((id) => branchById(id)?.name ?? id).join(", ") : "Everyone";

const when = (iso: string) =>
  Date.now() - new Date(iso).getTime() < 7 * 86_400_000 ? fmtRelative(iso) : fmtDayMonth(iso);

export function AnnouncementsPanel() {
  const s = useSession();
  const [category, setCategory] = useState<"all" | AnnouncementCategory>("all");
  const [query, setQuery] = useState("");
  const [composing, setComposing] = useState<Template | "blank" | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);

  const all = useApi(
    () => listCompanyAnnouncements(category === "all" ? undefined : category),
    [category],
  ).data;
  const anns = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q && all
      ? all.filter((a) => (a.title.en + " " + a.summary.en).toLowerCase().includes(q))
      : all;
  }, [all, query]);
  const open = anns?.find((a) => a.id === openId) ?? null;

  return (
    <HomeCard
      id="home-announcements"
      title="Announcements"
      info="What employees see in the SBP People app, with a push notification. Pinned ones stay on top."
    >
      {/* Compose: the main job of this card. Templates are in the dialog. */}
      <div className="px-6">
        <div className="flex items-center gap-3">
          <PersonAvatar
            id={s.employee.id}
            name={s.employee.fullName}
            hue={s.employee.avatarHue}
            size={36}
          />
          <button
            type="button"
            onClick={() => setComposing("blank")}
            className="flex h-12 min-w-0 flex-1 cursor-pointer items-center gap-2 rounded-xl border bg-muted/40 px-4 text-left text-[15px] text-muted-foreground transition-colors hover:border-primary/40 hover:text-foreground"
          >
            <span className="min-w-0 flex-1 truncate">
              What do you want to announce, {s.employee.firstName}?
            </span>
            <PencilSimpleLine weight="bold" className="h-4 w-4 shrink-0 text-primary" />
          </button>
        </div>
      </div>

      {/* Published */}
      <div className="flex flex-wrap items-center gap-2 px-6 pt-6 pb-1">
        <h3 className="mr-auto text-[15px] font-semibold">
          Published
          {all ? (
            <span className="ml-1.5 font-normal text-muted-foreground tabular">
              {num(all.length)}
            </span>
          ) : null}
        </h3>
        <Select value={category} onValueChange={(v) => setCategory(v as typeof category)}>
          <SelectTrigger className="h-8 w-36 shrink-0 text-[13px]" aria-label="Filter by category">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All categories</SelectItem>
            {(Object.keys(CATEGORY_LABEL) as AnnouncementCategory[]).map((c) => (
              <SelectItem key={c} value={c}>
                {CATEGORY_LABEL[c]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <div className="relative w-52">
          <MagnifyingGlass className="pointer-events-none absolute top-1/2 left-2.5 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search"
            aria-label="Search announcements"
            className="h-8 pl-8 text-[13px]"
          />
        </div>
      </div>

      {anns && anns.length ? (
        <CardScroll className={cn(LIST_HEIGHT, "mb-5")}>
          <ul className={LIST}>
            {anns.map((a) => {
              const look = CATEGORY_LOOK[a.category];
              return (
                <li key={a.id} className={LI}>
                  <button
                    type="button"
                    onClick={() => setOpenId(a.id)}
                    className="-mx-3 flex w-[calc(100%+1.5rem)] cursor-pointer items-center gap-3.5 rounded-lg px-3 py-3 text-left transition-colors hover:bg-muted/60"
                  >
                    <MetricIconTile label={a.category} icon={look.icon} tone={look.tone} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="truncate text-[15px] font-medium">{a.title.en}</span>
                        {a.pinned ? (
                          <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-amber/15 px-2 py-0.5 text-[11.5px] font-medium text-[#8a5a00]">
                            <PushPin weight="fill" className="h-3 w-3" /> Pinned
                          </span>
                        ) : null}
                      </div>
                      <p className="mt-0.5 truncate text-[13px] text-muted-foreground">
                        {a.summary.en}
                      </p>
                    </div>
                    <div className="hidden w-40 shrink-0 text-right text-[13px] text-muted-foreground sm:block">
                      <div className="tabular">{when(a.publishedAt)}</div>
                      <div className="mt-0.5 flex items-center justify-end gap-1.5">
                        {a.attachment ? (
                          <Paperclip className="h-3.5 w-3.5 shrink-0" aria-label="Has attachment" />
                        ) : null}
                        <span className="truncate">
                          {CATEGORY_LABEL[a.category]}, {audienceOf(a)}
                        </span>
                      </div>
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        </CardScroll>
      ) : anns ? (
        <CardEmpty>
          {query || category !== "all"
            ? "No announcements match."
            : "Nothing published yet. Your first one shows up here."}
        </CardEmpty>
      ) : null}

      <ComposeDialog template={composing} onClose={() => setComposing(null)} />
      <AnnouncementDialog announcement={open} onClose={() => setOpenId(null)} />
    </HomeCard>
  );
}

function AnnouncementDialog({
  announcement: a,
  onClose,
}: {
  announcement: Announcement | null;
  onClose: () => void;
}) {
  const [confirm, setConfirm] = useState(false);
  const del = useMutation(deleteAnnouncement);
  return (
    <>
      <Dialog open={!!a} onOpenChange={(o) => !o && onClose()}>
        <DialogContent className="sm:max-w-xl">
          {a ? (
            <>
              <DialogHeader>
                <DialogTitle>{a.title.en}</DialogTitle>
                <DialogDescription>
                  {a.author}, {fmtDate(a.publishedAt)}. {CATEGORY_LABEL[a.category]}, for{" "}
                  {audienceOf(a)}.
                </DialogDescription>
              </DialogHeader>
              <div className="max-h-[50vh] space-y-3 overflow-y-auto text-sm leading-relaxed">
                {a.body.en.map((p, i) => (
                  <p key={i}>{p}</p>
                ))}
                {a.attachment ? (
                  <a
                    href={a.attachment.path}
                    target="_blank"
                    rel="noreferrer"
                    className={cn(
                      "inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-primary transition-colors hover:border-primary/40",
                    )}
                  >
                    <Paperclip className="h-4 w-4" /> {a.attachment.name}
                  </a>
                ) : null}
              </div>
              <DialogFooter className="sm:justify-between">
                <Button
                  variant="ghost"
                  className="text-destructive"
                  onClick={() => setConfirm(true)}
                >
                  <Trash2 /> Delete
                </Button>
                <Button variant="outline" onClick={onClose}>
                  Close
                </Button>
              </DialogFooter>
            </>
          ) : null}
        </DialogContent>
      </Dialog>
      <ConfirmDialog
        open={confirm}
        onOpenChange={setConfirm}
        title="Delete this announcement?"
        description={a ? `"${a.title.en}" is removed for everyone.` : ""}
        confirmLabel="Delete announcement"
        destructive
        onConfirm={async () => {
          if (!a) return false;
          await del.run(a.id);
          toast.success("Announcement deleted");
          onClose();
          return true;
        }}
      />
    </>
  );
}

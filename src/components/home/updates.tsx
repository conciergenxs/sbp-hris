/**
 * Home's tabbed panel (Talenta's Announcement / Contract & Probation / Task
 * tabs): company announcements with a composer, contracts and probations
 * ending soon, and the onboarding and offboarding tasks assigned to me.
 */
import { useMemo, useState, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowRight, Megaphone, Paperclip, Pin, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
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
import { ConfirmDialog } from "@/components/payroll/decision-dialog";
import { EmployeeCell, PersonAvatar } from "@/components/app/person";
import { StatusBadge } from "@/components/app/status-badge";
import { useApi, useMutation } from "@/lib/use-api";
import { useScope, useSession } from "@/lib/session";
import {
  CATEGORY_LABEL,
  deleteAnnouncement,
  listCompanyAnnouncements,
  postAnnouncement,
  type Announcement,
  type AnnouncementCategory,
} from "@/lib/api/announcements";
import {
  myTasks,
  setOffboardingTaskStatus,
  setOnboardingTaskStatus,
  type ContractEvent,
  type MyTask,
} from "@/lib/api/employees";
import { employeeById } from "@/mocks/data/employees";
import { branches, branchById } from "@/mocks/data/company";
import { day } from "@/mocks/dates";
import { fmtDate, fmtDayMonth, fmtRelative, num } from "@/lib/format";

type Tab = "announcements" | "contracts" | "tasks";

const ROWS = 5;
const ROW = "flex h-12 items-center gap-3 px-6 text-sm";

export function UpdatesPanel({ contracts }: { contracts: ContractEvent[] | undefined }) {
  const s = useSession();
  const [tab, setTab] = useState<Tab>("announcements");
  const [category, setCategory] = useState<"all" | AnnouncementCategory>("all");
  const [composing, setComposing] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);

  const anns = useApi(
    () => listCompanyAnnouncements(category === "all" ? undefined : category),
    [category],
  ).data;
  const tasks = useApi(() => myTasks(s.employee.id), [s.employee.id]).data;
  const open = anns?.find((a) => a.id === openId) ?? null;

  const openContracts = (contracts ?? []).filter((c) => !c.actionTaken);
  const openTasks = tasks ?? [];

  const tabs: { value: Tab; label: string; count?: number }[] = [
    { value: "announcements", label: "Announcements" },
    { value: "contracts", label: "Contract & probation", count: openContracts.length || undefined },
    { value: "tasks", label: "Tasks", count: openTasks.length || undefined },
  ];

  return (
    <section className="flex h-full flex-col rounded-xl border bg-card shadow-[0_1px_2px_rgba(58,18,54,0.04)]">
      <header className="flex items-center justify-between gap-3 border-b px-6">
        <div role="tablist" className="-mb-px flex gap-5 whitespace-nowrap">
          {tabs.map((t) => (
            <button
              key={t.value}
              role="tab"
              type="button"
              aria-selected={tab === t.value}
              onClick={() => setTab(t.value)}
              className={cn(
                "flex h-[3.5rem] cursor-pointer items-center gap-1.5 border-b-2 text-[1.0625rem] font-semibold transition-colors",
                tab === t.value
                  ? "border-primary text-foreground"
                  : "border-transparent text-muted-foreground hover:text-foreground",
              )}
            >
              {t.label}
              {t.count ? (
                <span className="rounded-full bg-muted px-1.5 text-xs font-medium text-muted-foreground tabular">
                  {num(t.count)}
                </span>
              ) : null}
            </button>
          ))}
        </div>
        {tab === "announcements" ? null : tab === "contracts" ? (
          <HeaderLink to="/employees" search={{ view: "ending" }}>
            View all
          </HeaderLink>
        ) : openTasks[0]?.kind === "Offboarding" ? (
          <HeaderLink to="/employees/offboarding">Offboarding</HeaderLink>
        ) : (
          <HeaderLink to="/employees/onboarding">Onboarding</HeaderLink>
        )}
      </header>

      {tab === "announcements" ? (
        <div className="flex flex-1 flex-col">
          <div className="flex h-16 shrink-0 items-center gap-3 border-b px-6">
            <PersonAvatar name={s.employee.fullName} hue={s.employee.avatarHue} size={32} />
            <button
              type="button"
              onClick={() => setComposing(true)}
              className="flex h-10 min-w-0 flex-1 cursor-pointer items-center rounded-lg border bg-background px-3.5 text-left text-sm text-muted-foreground transition-colors hover:border-foreground/20"
            >
              What do you want to announce?
            </button>
            <Select value={category} onValueChange={(v) => setCategory(v as typeof category)}>
              <SelectTrigger className="h-10 w-40 shrink-0" aria-label="Filter by category">
                <SelectValue />
              </SelectTrigger>
              <SelectContent align="end">
                <SelectItem value="all">All categories</SelectItem>
                {(Object.keys(CATEGORY_LABEL) as AnnouncementCategory[]).map((c) => (
                  <SelectItem key={c} value={c}>
                    {CATEGORY_LABEL[c]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          {anns && anns.length ? (
            <>
              <ul className="divide-y">
                {(showAll ? anns : anns.slice(0, ROWS)).map((a) => (
                  <li key={a.id}>
                    <button
                      type="button"
                      onClick={() => setOpenId(a.id)}
                      className={cn(ROW, "w-full cursor-pointer text-left hover:bg-muted/50")}
                    >
                      {a.pinned ? (
                        <Pin
                          className="h-4 w-4 shrink-0 text-muted-foreground"
                          aria-label="Pinned"
                        />
                      ) : (
                        <Megaphone className="h-4 w-4 shrink-0 text-muted-foreground" />
                      )}
                      <span className="min-w-0 flex-1 truncate">{a.title.en}</span>
                      <span className="hidden w-20 shrink-0 truncate text-[14px] text-muted-foreground md:block">
                        {CATEGORY_LABEL[a.category]}
                      </span>
                      <span className="hidden w-36 shrink-0 truncate text-[14px] text-muted-foreground 2xl:block">
                        {a.author}
                      </span>
                      <span className="w-24 shrink-0 whitespace-nowrap text-right text-[14px] text-muted-foreground tabular">
                        {Date.now() - new Date(a.publishedAt).getTime() < 7 * 86_400_000
                          ? fmtRelative(a.publishedAt)
                          : fmtDayMonth(a.publishedAt)}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
              {anns.length > ROWS ? (
                <Foot onClick={() => setShowAll((v) => !v)}>
                  {showAll ? "Show less" : `Show ${num(anns.length - ROWS)} more`}
                </Foot>
              ) : null}
            </>
          ) : anns ? (
            <Empty>No announcements in this category.</Empty>
          ) : null}
        </div>
      ) : tab === "contracts" ? (
        <ContractList rows={contracts} />
      ) : (
        <TaskList rows={tasks} />
      )}

      <ComposeDialog open={composing} onOpenChange={setComposing} />
      <AnnouncementDialog announcement={open} onClose={() => setOpenId(null)} />
    </section>
  );
}

function ContractList({ rows }: { rows: ContractEvent[] | undefined }) {
  const scope = useScope();
  const visible = (rows ?? []).filter((c) => {
    const e = employeeById(c.employeeId);
    return e && scope.visibleEmployee(e);
  });
  if (!rows) return null;
  if (!visible.length) return <Empty>No contracts or probations ending in the next 30 days.</Empty>;
  return (
    <div className="flex flex-1 flex-col">
      <ul className="divide-y">
        {visible.slice(0, ROWS + 1).map((c) => (
          <li key={c.employeeId + c.kind} className={ROW}>
            <EmployeeCell employeeId={c.employeeId} size={28} className="min-w-0 flex-1" />
            <span className="w-24 shrink-0 text-[14px] text-muted-foreground">{c.kind}</span>
            <span className="w-24 shrink-0 text-right text-[14px] text-muted-foreground tabular">
              {fmtDate(c.endDate)}
            </span>
            <span className="w-24 shrink-0 text-right text-[14px] tabular">
              {c.actionTaken ? (
                <span className="text-muted-foreground">{c.actionTaken}</span>
              ) : c.daysLeft <= 1 ? (
                <StatusBadge tone="warning">{c.daysLeft <= 0 ? "Today" : "Tomorrow"}</StatusBadge>
              ) : (
                <span>{c.daysLeft} days</span>
              )}
            </span>
          </li>
        ))}
      </ul>
      {visible.length > ROWS + 1 ? (
        <FootLink to="/employees" search={{ view: "ending" }}>
          {num(visible.length - ROWS - 1)} more in the next 30 days
        </FootLink>
      ) : null}
    </div>
  );
}

function TaskList({ rows }: { rows: MyTask[] | undefined }) {
  const onb = useMutation(setOnboardingTaskStatus);
  const off = useMutation(setOffboardingTaskStatus);
  const [done, setDone] = useState<Set<string>>(new Set());
  const list = useMemo(() => (rows ?? []).filter((t) => !done.has(t.id)), [rows, done]);
  if (!rows) return null;
  if (!list.length) return <Empty>No onboarding or offboarding tasks for you.</Empty>;

  const complete = async (t: MyTask) => {
    try {
      if (t.kind === "Onboarding") await onb.run(t.parentId, t.id, "Done");
      else await off.run(t.parentId, t.id, "Done");
      setDone((d) => new Set(d).add(t.id));
      toast.success(`Done: ${t.title}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't update the task");
    }
  };

  return (
    <div className="flex flex-1 flex-col">
      <ul className="divide-y">
        {list.slice(0, ROWS + 1).map((t) => {
          const e = employeeById(t.employeeId);
          const overdue = t.dueDate < day(0);
          return (
            <li key={t.id} className={ROW}>
              <Checkbox
                aria-label={`Mark "${t.title}" done`}
                onCheckedChange={(v) => v && complete(t)}
              />
              <span className="min-w-0 flex-1 truncate">{t.title}</span>
              <span className="hidden w-40 shrink-0 truncate text-[14px] text-muted-foreground md:block">
                {e?.fullName}
              </span>
              <span className="hidden w-24 shrink-0 text-[14px] text-muted-foreground lg:block">
                {t.kind}
              </span>
              <span className="w-24 shrink-0 text-right text-[14px] tabular">
                {overdue ? (
                  <StatusBadge tone="danger">Overdue</StatusBadge>
                ) : t.dueDate === day(0) ? (
                  <StatusBadge tone="warning">Today</StatusBadge>
                ) : (
                  <span className="text-muted-foreground">{fmtDayMonth(t.dueDate)}</span>
                )}
              </span>
            </li>
          );
        })}
      </ul>
      {list.length > ROWS + 1 ? (
        <FootLink
          to={list[0]?.kind === "Offboarding" ? "/employees/offboarding" : "/employees/onboarding"}
        >
          {num(list.length - ROWS - 1)} more tasks
        </FootLink>
      ) : null}
    </div>
  );
}

function ComposeDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
}) {
  const s = useSession();
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [category, setCategory] = useState<AnnouncementCategory>("general");
  const [audience, setAudience] = useState("all");
  const [pinned, setPinned] = useState(false);
  const [tried, setTried] = useState(false);
  const post = useMutation(postAnnouncement);

  const reset = () => {
    setTitle("");
    setBody("");
    setCategory("general");
    setAudience("all");
    setPinned(false);
    setTried(false);
  };

  const submit = async () => {
    setTried(true);
    if (!title.trim() || !body.trim()) return;
    await post.run({
      title: title.trim(),
      body: body.trim(),
      category,
      branchIds: audience === "all" ? [] : [audience],
      pinned,
      author: s.employee.fullName,
    });
    toast.success("Announcement posted");
    onOpenChange(false);
    reset();
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        onOpenChange(o);
        if (!o) reset();
      }}
    >
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>New announcement</DialogTitle>
          <DialogDescription>Employees see it in the SBP People app.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-4">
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
              rows={5}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              aria-invalid={tried && !body.trim()}
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="grid gap-1.5">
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
            <div className="grid gap-1.5">
              <Label>Send to</Label>
              <Select value={audience} onValueChange={setAudience}>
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
            </div>
          </div>
          <label className="flex cursor-pointer items-center gap-3 text-sm">
            <Switch checked={pinned} onCheckedChange={setPinned} />
            Pin to the top
          </label>
          {tried && (!title.trim() || !body.trim()) ? (
            <p className="text-sm text-destructive">Add a title and a message.</p>
          ) : null}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={post.pending}>
            Post announcement
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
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
  const audience = a?.branchIds.length
    ? a.branchIds.map((id) => branchById(id)?.name ?? id).join(", ")
    : "Everyone";
  return (
    <>
      <Dialog open={!!a} onOpenChange={(o) => !o && onClose()}>
        <DialogContent className="sm:max-w-xl">
          {a ? (
            <>
              <DialogHeader>
                <DialogTitle>{a.title.en}</DialogTitle>
                <DialogDescription>
                  {a.author}, {fmtDate(a.publishedAt)}. {CATEGORY_LABEL[a.category]}, for {audience}
                  .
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
                    className="inline-flex items-center gap-1.5 text-primary hover:underline"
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

function HeaderLink({
  to,
  search,
  children,
}: {
  to: string;
  search?: Record<string, string>;
  children: ReactNode;
}) {
  return (
    <Link to={to} search={search} className="text-[14px] font-medium text-primary hover:underline">
      {children}
    </Link>
  );
}

function Empty({ children }: { children: ReactNode }) {
  return (
    <p className="flex flex-1 items-center justify-center px-6 py-10 text-center text-sm text-muted-foreground">
      {children}
    </p>
  );
}

const FOOT =
  "mt-auto flex h-10 w-full shrink-0 cursor-pointer items-center gap-1 border-t px-6 text-[14px] text-muted-foreground transition-colors hover:text-foreground";

function Foot({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" onClick={onClick} className={FOOT}>
      {children}
    </button>
  );
}

function FootLink({
  to,
  search,
  children,
}: {
  to: string;
  search?: Record<string, string>;
  children: ReactNode;
}) {
  return (
    <Link to={to} search={search} className={FOOT}>
      {children} <ArrowRight className="h-3.5 w-3.5" />
    </Link>
  );
}

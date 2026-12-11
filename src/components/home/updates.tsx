/**
 * Home's tabbed panel (Talenta's Announcement / Contract & Probation / Task
 * tabs): company announcements with a composer, contracts and probations
 * ending soon, and the onboarding and offboarding tasks assigned to me.
 */
import { useEffect, useMemo, useState } from "react";
import { ComposeDialog } from "@/components/home/announcements";
import {
  CardEmpty,
  CardFoot,
  CardTabs,
  HomeCard,
  LI,
  LIST,
  ROW,
  ROW_LINK,
} from "@/components/home/card";
import { Megaphone, Paperclip, Pin, Search, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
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
import { EmployeeCell, PersonAvatar } from "@/components/app/person";
import { useApi, useMutation } from "@/lib/use-api";
import { useScope, useSession } from "@/lib/session";
import {
  CATEGORY_LABEL,
  deleteAnnouncement,
  listCompanyAnnouncements,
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
import { branchById } from "@/mocks/data/company";
import { day } from "@/mocks/dates";
import { fmtDate, fmtDayMonth, fmtRelative, num } from "@/lib/format";

export type UpdatesTab = "announcements" | "contracts" | "tasks";
type Tab = UpdatesTab;

const ROWS = 5;

const INFO: Record<Tab, string> = {
  announcements: "What employees see in the SBP People app. Pinned ones stay on top.",
  contracts: "Contracts and probations ending in the next 30 days that still need a decision.",
  tasks: "Onboarding and offboarding checklist tasks assigned to you.",
};

export function UpdatesPanel({
  contracts,
  request,
}: {
  contracts: ContractEvent[] | undefined;
  /** Switch to a tab from outside (a Home card); `at` changes on every request. */
  request?: { tab: Tab; at: number };
}) {
  const s = useSession();
  const [tab, setTab] = useState<Tab>("announcements");
  useEffect(() => {
    if (request) setTab(request.tab);
  }, [request]);
  const [category, setCategory] = useState<"all" | AnnouncementCategory>("all");
  const [composing, setComposing] = useState<"blank" | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);

  const [query, setQuery] = useState("");
  const all = useApi(
    () => listCompanyAnnouncements(category === "all" ? undefined : category),
    [category],
  ).data;
  const anns = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q && all ? all.filter((a) => a.title.en.toLowerCase().includes(q)) : all;
  }, [all, query]);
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
    <HomeCard
      id="home-updates"
      tabs={<CardTabs value={tab} onChange={setTab} options={tabs} />}
      info={INFO[tab]}
    >
      {tab === "announcements" ? (
        <div className="flex flex-1 flex-col">
          <div className="flex shrink-0 gap-2 px-6 pt-1">
            <Select value={category} onValueChange={(v) => setCategory(v as typeof category)}>
              <SelectTrigger className="h-9 w-40 shrink-0" aria-label="Filter by category">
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
            <div className="relative min-w-0 flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search announcements"
                className="h-9 pl-9"
              />
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-3 px-6 pt-3 pb-2">
            <PersonAvatar
              id={s.employee.id}
              name={s.employee.fullName}
              hue={s.employee.avatarHue}
              size={32}
            />
            <button
              type="button"
              onClick={() => setComposing("blank")}
              className="flex h-10 min-w-0 flex-1 cursor-pointer items-center rounded-lg border bg-background px-3.5 text-left text-sm text-muted-foreground transition-colors hover:border-primary/40"
            >
              What do you want to announce?
            </button>
          </div>
          {anns && anns.length ? (
            <>
              <ul className={LIST}>
                {(showAll ? anns : anns.slice(0, ROWS + 1)).map((a) => (
                  <li key={a.id} className={LI}>
                    <button
                      type="button"
                      onClick={() => setOpenId(a.id)}
                      className={cn(ROW_LINK, "w-[calc(100%+1.5rem)] cursor-pointer text-left")}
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
              {anns.length > ROWS + 1 ? (
                <CardFoot onClick={() => setShowAll((v) => !v)}>
                  {showAll ? "Show less" : `Show ${num(anns.length - ROWS - 1)} more`}
                </CardFoot>
              ) : (
                <div className="pb-3" />
              )}
            </>
          ) : anns ? (
            <CardEmpty>No announcements match.</CardEmpty>
          ) : null}
        </div>
      ) : tab === "contracts" ? (
        <ContractList rows={contracts} />
      ) : (
        <TaskList rows={tasks} />
      )}

      <ComposeDialog template={composing} onClose={() => setComposing(null)} />
      <AnnouncementDialog announcement={open} onClose={() => setOpenId(null)} />
    </HomeCard>
  );
}

function ContractList({ rows }: { rows: ContractEvent[] | undefined }) {
  const scope = useScope();
  const visible = (rows ?? []).filter((c) => {
    const e = employeeById(c.employeeId);
    return e && scope.visibleEmployee(e);
  });
  if (!rows) return null;
  if (!visible.length)
    return <CardEmpty>No contracts or probations ending in the next 30 days.</CardEmpty>;
  return (
    <div className="flex flex-1 flex-col">
      <ul className={LIST}>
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
                <span className="font-medium text-warning">
                  {c.daysLeft <= 0 ? "Today" : "Tomorrow"}
                </span>
              ) : (
                <span>{c.daysLeft} days</span>
              )}
            </span>
          </li>
        ))}
      </ul>
      {visible.length > ROWS + 1 ? (
        <CardFoot to="/employees" search={{ view: "ending" }}>
          View all {num(visible.length)}
        </CardFoot>
      ) : (
        <div className="pb-3" />
      )}
    </div>
  );
}

function TaskList({ rows }: { rows: MyTask[] | undefined }) {
  const onb = useMutation(setOnboardingTaskStatus);
  const off = useMutation(setOffboardingTaskStatus);
  const [done, setDone] = useState<Set<string>>(new Set());
  const list = useMemo(() => (rows ?? []).filter((t) => !done.has(t.id)), [rows, done]);
  if (!rows) return null;
  if (!list.length) return <CardEmpty>No onboarding or offboarding tasks for you.</CardEmpty>;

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
      <ul className={LIST}>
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
                  <span className="font-medium text-danger">Overdue</span>
                ) : t.dueDate === day(0) ? (
                  <span className="font-medium text-warning">Today</span>
                ) : (
                  <span className="text-muted-foreground">{fmtDayMonth(t.dueDate)}</span>
                )}
              </span>
            </li>
          );
        })}
      </ul>
      {list.length > ROWS + 1 ? (
        <CardFoot
          to={list[0]?.kind === "Offboarding" ? "/employees/offboarding" : "/employees/onboarding"}
        >
          View all {num(list.length)} tasks
        </CardFoot>
      ) : (
        <div className="pb-3" />
      )}
    </div>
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

import { useMemo, useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import {
  Archive,
  Check,
  Loader2,
  Plus,
  Sparkles,
  Trash2,
  UserPlus,
  Users,
  Zap,
} from "lucide-react";
import { DetailList, EmptyState, Metric, PageHeader, Panel } from "@/components/app/page";
import { DataTable, type Column, type Filter } from "@/components/app/data-table";
import { PersonAvatar } from "@/components/app/person";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useApi, useMutation } from "@/lib/use-api";
import { useSession } from "@/lib/session";
import { cn } from "@/lib/utils";
import { fmtDate, idr, num } from "@/lib/format";
import {
  addTalentToJob,
  findMatches,
  listJobs,
  listTalentPool,
  removeFromTalentPool,
  FAMILIES,
  STAGE_LABEL,
  type JobRow,
  type TalentProfile,
} from "@/lib/api/recruitment";
import {
  AiLabel,
  AiThinking,
  ErrorText,
  ScoreBadge,
  companyCode,
  stageLower,
  scopeKey,
  siteLabel,
  useRecruitScope,
  useRecruitmentLive,
} from "@/components/recruitment/shared";

export const Route = createFileRoute("/_app/recruitment/talent-pool")({
  component: Page,
});

function Page() {
  useRecruitmentLive();
  const scope = useRecruitScope();
  const session = useSession();
  const canManage = session.role.key !== "manager";
  const { data: pool, loading } = useApi(() => listTalentPool(scope), [scopeKey(scope)]);
  const { data: jobs } = useApi(() => listJobs(scope), [scopeKey(scope)]);
  const [tags, setTags] = useState<string[]>([]);
  const [openId, setOpenId] = useState<string | null>(null);
  const [adding, setAdding] = useState<TalentProfile | null>(null);
  const [matchOpen, setMatchOpen] = useState(false);

  const openJobs = (jobs ?? []).filter((j) => j.status === "open");
  const all = pool ?? [];
  const tagCounts = useMemo(() => {
    const m = new Map<string, number>();
    for (const t of all) for (const g of t.tags) m.set(g, (m.get(g) ?? 0) + 1);
    return [...m.entries()].sort((a, b) => b[1] - a[1]);
  }, [all]);
  const rows = useMemo(() => all.filter((t) => tags.every((g) => t.tags.includes(g))), [all, tags]);
  const monthAgo = new Date(Date.now() - 30 * 86_400_000).toISOString().slice(0, 10);
  const current = all.find((t) => t.id === openId) ?? null;

  const columns: Column<TalentProfile>[] = [
    {
      key: "name",
      header: "Name",
      sort: (r) => r.name,
      csv: (r) => r.name,
      cell: (r) => (
        <div className="flex min-w-[12rem] max-w-[17rem] items-center gap-2.5">
          <PersonAvatar name={r.name} hue={r.hue} size={30} />
          <div className="min-w-0 leading-tight">
            <p className="truncate font-medium">{r.name}</p>
            <p className="truncate text-xs text-muted-foreground">
              {r.lastRole}
              {r.lastCompany !== "-" ? `, ${r.lastCompany}` : ""}
            </p>
          </div>
        </div>
      ),
    },
    {
      key: "family",
      header: "Role family",
      sort: (r) => FAMILIES[r.family].label,
      csv: (r) => FAMILIES[r.family].label,
      cell: (r) => <span className="text-sm">{FAMILIES[r.family].label}</span>,
    },
    {
      key: "exp",
      header: "Experience",
      align: "right",
      hideOnMobile: true,
      sort: (r) => r.yearsExperience,
      cell: (r) => (
        <span className="text-sm tabular">
          {r.yearsExperience
            ? `${r.yearsExperience} yr${r.yearsExperience === 1 ? "" : "s"}`
            : "Fresh grad"}
        </span>
      ),
    },
    {
      key: "tags",
      header: "Tags",
      hideOnMobile: true,
      csv: (r) => r.tags.join("; "),
      cell: (r) => (
        <div className="flex max-w-[13rem] flex-wrap gap-1">
          {r.tags.map((g) => (
            <span key={g} className="whitespace-nowrap rounded-full bg-muted px-2 py-0.5 text-xs">
              {g}
            </span>
          ))}
        </div>
      ),
    },
    {
      key: "prev",
      header: "Previously applied",
      hideOnMobile: true,
      sort: (r) => r.previousJobTitle,
      cell: (r) => (
        <div className="min-w-[10rem] leading-tight">
          <p className="text-sm">{r.previousJobTitle}</p>
          <p className="text-xs text-muted-foreground">Reached {stageLower(r.previousStage)}</p>
        </div>
      ),
    },
    {
      key: "pooled",
      header: "Added",
      align: "right",
      sort: (r) => r.pooledAt,
      cell: (r) => (
        <span className="whitespace-nowrap text-sm text-muted-foreground">
          {fmtDate(r.pooledAt)}
        </span>
      ),
    },
    {
      key: "act",
      header: "",
      className: "w-10",
      cell: (r) =>
        canManage ? (
          <Button
            size="sm"
            variant="outline"
            className="h-8 whitespace-nowrap px-2.5"
            aria-label={`Add ${r.name} to a job`}
            onClick={(e) => {
              e.stopPropagation();
              setAdding(r);
            }}
          >
            <Plus /> Add
          </Button>
        ) : null,
    },
  ];

  const filters: Filter<TalentProfile>[] = [
    {
      key: "family",
      label: "Role families",
      options: Object.values(FAMILIES).map((f) => ({ value: f.family, label: f.label })),
      match: (r, v) => r.family === v,
    },
    {
      key: "exp",
      label: "Experience levels",
      options: [
        { value: "0", label: "Fresh graduates" },
        { value: "1", label: "1 to 3 years" },
        { value: "4", label: "4 years or more" },
      ],
      match: (r, v) =>
        v === "0"
          ? r.yearsExperience === 0
          : v === "1"
            ? r.yearsExperience >= 1 && r.yearsExperience <= 3
            : r.yearsExperience >= 4,
    },
  ];

  return (
    <div>
      <PageHeader
        breadcrumb={[{ label: "Recruitment", to: "/recruitment" }, { label: "Talent pool" }]}
        title="Talent pool"
        description="Strong past applicants kept for future openings. Ask the AI to rank them against any open job, then add the best ones to its pipeline in one click."
        actions={
          canManage ? (
            <Button onClick={() => setMatchOpen(true)} disabled={!openJobs.length}>
              <Sparkles /> Find matches for a job
            </Button>
          ) : null
        }
      />
      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Metric label="In talent pool" value={num(all.length)} icon={Archive} />
        <Metric
          label="Added in the last 30 days"
          value={num(all.filter((t) => t.pooledAt >= monthAgo).length)}
          icon={UserPlus}
        />
        <Metric
          label="Available immediately"
          value={num(all.filter((t) => t.tags.includes("Available immediately")).length)}
          icon={Zap}
          tone="brand"
        />
        <Metric
          label="Moved into a job"
          value={num(all.filter((t) => t.addedToJobIds.length).length)}
          icon={Users}
          tone="success"
          foot="Saves a JobStreet ad credit each time"
        />
      </div>
      {tagCounts.length ? (
        <div className="mb-3 flex flex-wrap items-center gap-1.5">
          <span className="mr-1 text-xs text-muted-foreground">Tags</span>
          {tagCounts.map(([g, n]) => {
            const on = tags.includes(g);
            return (
              <button
                key={g}
                type="button"
                onClick={() => setTags((x) => (on ? x.filter((y) => y !== g) : [...x, g]))}
                className={cn(
                  "inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs transition-colors",
                  on
                    ? "border-primary bg-primary text-primary-foreground"
                    : "bg-card hover:border-primary/40",
                )}
              >
                {on ? <Check className="h-3 w-3" /> : null}
                {g} <span className={on ? "opacity-80" : "text-muted-foreground"}>{n}</span>
              </button>
            );
          })}
          {tags.length ? (
            <Button variant="ghost" size="sm" className="h-7 text-xs" onClick={() => setTags([])}>
              Clear
            </Button>
          ) : null}
        </div>
      ) : null}
      <div className="rounded-xl border bg-card">
        <DataTable
          rows={pool ? rows : undefined}
          loading={loading && !pool}
          columns={columns}
          rowKey={(r) => r.id}
          searchPlaceholder="Search name, skill, role or area"
          searchText={(r) =>
            `${r.name} ${r.email} ${r.skills.join(" ")} ${r.lastRole} ${r.lastCompany} ${r.area} ${r.previousJobTitle}`
          }
          filters={filters}
          onRowClick={(r) => setOpenId(r.id)}
          exportName="talent-pool"
          initialSort={{ key: "pooled", dir: "desc" }}
          emptyTitle={all.length ? "No one matches these filters" : "The talent pool is empty"}
          emptyDescription={
            all.length
              ? "Remove a tag or change the search."
              : "Add strong runner-up candidates from a job's pipeline to keep them for later."
          }
        />
      </div>

      <TalentSheet
        talent={current}
        jobs={jobs ?? []}
        onClose={() => setOpenId(null)}
        onAdd={(t) => setAdding(t)}
        canManage={canManage}
      />
      <AddToJobDialog talent={adding} jobs={openJobs} onOpenChange={(v) => !v && setAdding(null)} />
      <FindMatchesDialog open={matchOpen} onOpenChange={setMatchOpen} jobs={openJobs} pool={all} />
    </div>
  );
}

function TalentSheet({
  talent: t,
  jobs,
  onClose,
  onAdd,
  canManage,
}: {
  talent: TalentProfile | null;
  jobs: JobRow[];
  onClose: () => void;
  onAdd: (t: TalentProfile) => void;
  canManage: boolean;
}) {
  const [confirm, setConfirm] = useState(false);
  const remove = useMutation(removeFromTalentPool);
  return (
    <Sheet open={!!t} onOpenChange={(v) => !v && onClose()}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-xl">
        {t ? (
          <>
            <SheetHeader className="border-b pb-4">
              <div className="flex items-center gap-3">
                <PersonAvatar name={t.name} hue={t.hue} size={48} />
                <div className="min-w-0">
                  <SheetTitle className="text-lg">{t.name}</SheetTitle>
                  <SheetDescription>
                    {t.lastRole}
                    {t.lastCompany !== "-" ? ` at ${t.lastCompany}` : ""}
                  </SheetDescription>
                </div>
              </div>
              {canManage ? (
                <div className="mt-3 flex gap-2">
                  <Button size="sm" onClick={() => onAdd(t)}>
                    <Plus /> Add to job
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    className="text-danger hover:text-danger"
                    onClick={() => setConfirm(true)}
                  >
                    <Trash2 /> Remove from pool
                  </Button>
                </div>
              ) : null}
            </SheetHeader>
            <div className="space-y-5 p-4">
              <div className="flex flex-wrap gap-1.5">
                {t.tags.map((g) => (
                  <span key={g} className="rounded-full bg-secondary px-2.5 py-1 text-xs text-plum">
                    {g}
                  </span>
                ))}
              </div>
              <DetailList
                items={[
                  { label: "Email", value: t.email },
                  { label: "Phone", value: t.phone },
                  { label: "Domicile", value: `${t.area}, ${t.city}` },
                  {
                    label: "Experience",
                    value: t.yearsExperience ? `${t.yearsExperience} years` : "Fresh graduate",
                  },
                  {
                    label: "Education",
                    value: `${t.education.level} ${t.education.major}, ${t.education.institution} (${t.education.year})`,
                  },
                  { label: "Expected salary", value: `${idr(t.expectedSalary)} per month` },
                ]}
              />
              <div>
                <p className="mb-1.5 text-xs text-muted-foreground">Skills</p>
                <div className="flex flex-wrap gap-1.5">
                  {t.skills.map((s) => (
                    <span key={s} className="rounded-md border bg-card px-2 py-0.5 text-xs">
                      {s}
                    </span>
                  ))}
                </div>
              </div>
              <Panel title="Why they're in the pool">
                <p className="text-sm">{t.reason}</p>
                <p className="mt-2 text-xs text-muted-foreground">
                  Applied for {t.previousJobTitle} ({companyCode(t.entityId)}), reached{" "}
                  {stageLower(t.previousStage)}. Added {fmtDate(t.pooledAt)}.
                </p>
              </Panel>
              {t.addedToJobIds.length ? (
                <Panel title="Added to">
                  <ul className="space-y-1 text-sm">
                    {t.addedToJobIds.map((id) => {
                      const j = jobs.find((x) => x.id === id);
                      return (
                        <li key={id}>
                          {j
                            ? `${j.title}, ${companyCode(j.entityId)} ${siteLabel(j.branchId)}`
                            : id}
                        </li>
                      );
                    })}
                  </ul>
                </Panel>
              ) : null}
            </div>
            <AlertDialog open={confirm} onOpenChange={setConfirm}>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Remove {t.name} from the talent pool?</AlertDialogTitle>
                  <AlertDialogDescription>
                    Their past applications stay on record. They won't show up in AI matches any
                    more.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Cancel</AlertDialogCancel>
                  <AlertDialogAction
                    className="bg-danger text-white hover:bg-danger/90"
                    onClick={async () => {
                      await remove.run(t.id);
                      toast.success(`${t.name} removed from the talent pool`);
                      onClose();
                    }}
                  >
                    Remove
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </>
        ) : null}
      </SheetContent>
    </Sheet>
  );
}

function AddToJobDialog({
  talent,
  jobs,
  onOpenChange,
}: {
  talent: TalentProfile | null;
  jobs: JobRow[];
  onOpenChange: (v: boolean) => void;
}) {
  const session = useSession();
  const navigate = useNavigate();
  const add = useMutation(addTalentToJob);
  const [jobId, setJobId] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const suggested = talent ? jobs.filter((j) => j.family === talent.family) : [];
  const rest = talent ? jobs.filter((j) => j.family !== talent.family) : [];
  const pick = jobId || suggested[0]?.id || "";

  const submit = async () => {
    if (!talent || !pick) return;
    setErr(null);
    try {
      const c = await add.run(talent.id, pick, session.employee.id);
      const j = jobs.find((x) => x.id === pick)!;
      toast.success(`${talent.name} added to ${j.title}`, {
        description: "AI screening started.",
        action: {
          label: "Open",
          onClick: () =>
            navigate({
              to: "/recruitment/jobs/$jobId",
              params: { jobId: j.id },
              search: { candidate: c.id },
            }),
        },
      });
      setJobId("");
      onOpenChange(false);
    } catch (e) {
      setErr((e as Error).message);
    }
  };

  return (
    <Dialog
      open={!!talent}
      onOpenChange={(v) => {
        if (!v) {
          setJobId("");
          setErr(null);
        }
        onOpenChange(v);
      }}
    >
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Add {talent?.name} to a job</DialogTitle>
          <DialogDescription>
            They join the pipeline at Applied and the AI scores them against the job's requirements.
            No ad credit is used.
          </DialogDescription>
        </DialogHeader>
        {jobs.length ? (
          <Select value={pick} onValueChange={setJobId}>
            <SelectTrigger>
              <SelectValue placeholder="Choose an open job" />
            </SelectTrigger>
            <SelectContent>
              {suggested.map((j) => (
                <SelectItem key={j.id} value={j.id}>
                  {j.title}, {companyCode(j.entityId)} {siteLabel(j.branchId)} (suggested)
                </SelectItem>
              ))}
              {rest.map((j) => (
                <SelectItem key={j.id} value={j.id}>
                  {j.title}, {companyCode(j.entityId)} {siteLabel(j.branchId)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        ) : (
          <p className="text-sm text-muted-foreground">There are no open jobs right now.</p>
        )}
        <ErrorText>{err}</ErrorText>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={!pick || add.pending}>
            {add.pending ? <Loader2 className="animate-spin" /> : <Plus />} Add to pipeline
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

type Match = Awaited<ReturnType<typeof findMatches>>[number];

function FindMatchesDialog({
  open,
  onOpenChange,
  jobs,
  pool,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  jobs: JobRow[];
  pool: TalentProfile[];
}) {
  const session = useSession();
  const [jobId, setJobId] = useState("");
  const [matches, setMatches] = useState<Match[] | null>(null);
  const [running, setRunning] = useState(false);
  const [added, setAdded] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState<string | null>(null);
  const add = useMutation(addTalentToJob);
  const job = jobs.find((j) => j.id === jobId);

  const run = async (id: string) => {
    setJobId(id);
    setMatches(null);
    setAdded(new Set());
    setRunning(true);
    try {
      setMatches(await findMatches(id));
    } finally {
      setRunning(false);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        if (!v) {
          setJobId("");
          setMatches(null);
        }
        onOpenChange(v);
      }}
    >
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            Find matches in the talent pool <AiLabel />
          </DialogTitle>
          <DialogDescription>
            The AI scores all {pool.length} people in the pool against the job's requirements,
            salary range and commute.
          </DialogDescription>
        </DialogHeader>
        <Select value={jobId} onValueChange={run}>
          <SelectTrigger>
            <SelectValue placeholder="Choose an open job" />
          </SelectTrigger>
          <SelectContent>
            {jobs.map((j) => (
              <SelectItem key={j.id} value={j.id}>
                {j.title}, {companyCode(j.entityId)} {siteLabel(j.branchId)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {running ? (
          <AiThinking
            steps={[
              "Reading the job requirements",
              `Scoring ${pool.length} profiles`,
              "Checking salary and commute",
              "Ranking the best matches",
            ]}
            className="py-6"
          />
        ) : matches && job ? (
          matches.length ? (
            <ul className="divide-y rounded-lg border">
              {matches.map((m) => {
                const t = pool.find((x) => x.id === m.talentId);
                if (!t) return null;
                const done = added.has(t.id) || t.addedToJobIds.includes(job.id);
                return (
                  <li key={m.talentId} className="flex flex-wrap items-start gap-3 p-3">
                    <PersonAvatar name={t.name} hue={t.hue} size={34} />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-medium">{t.name}</span>
                        <ScoreBadge score={m.score} />
                      </div>
                      <p className="text-xs text-muted-foreground">
                        {t.lastRole}
                        {t.lastCompany !== "-" ? `, ${t.lastCompany}` : ""}. {t.area}.
                      </p>
                      <p className="mt-1 text-sm">{m.summary}</p>
                      {m.strengths[0] || m.gaps[0] ? (
                        <p className="mt-1 text-xs">
                          {m.strengths[0] ? (
                            <span className="text-success">+ {m.strengths[0]}</span>
                          ) : null}
                          {m.strengths[0] && m.gaps[0] ? (
                            <span className="text-muted-foreground"> · </span>
                          ) : null}
                          {m.gaps[0] ? <span className="text-warning">− {m.gaps[0]}</span> : null}
                        </p>
                      ) : null}
                    </div>
                    <Button
                      size="sm"
                      variant={done ? "ghost" : "outline"}
                      disabled={done || busy === t.id}
                      onClick={async () => {
                        setBusy(t.id);
                        try {
                          await add.run(t.id, job.id, session.employee.id);
                          setAdded((s) => new Set(s).add(t.id));
                          toast.success(`${t.name} added to ${job.title}`);
                        } catch (e) {
                          toast.error((e as Error).message);
                        } finally {
                          setBusy(null);
                        }
                      }}
                    >
                      {busy === t.id ? (
                        <Loader2 className="animate-spin" />
                      ) : done ? (
                        <Check />
                      ) : (
                        <Plus />
                      )}{" "}
                      {done ? "Added" : "Add to job"}
                    </Button>
                  </li>
                );
              })}
            </ul>
          ) : (
            <EmptyState
              title="No matches"
              description="Nobody in the pool fits this job yet."
              className="py-6"
            />
          )
        ) : (
          <p className="py-4 text-center text-sm text-muted-foreground">
            Choose a job to rank the talent pool against it.
          </p>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Done
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

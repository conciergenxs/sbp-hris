import { useEffect, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import { Check, Loader2, Plus, Trash2 } from "lucide-react";
import { DetailList, EmptyState, LoadingBlock, Panel } from "@/components/app/page";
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
import { fmtDate, idr } from "@/lib/format";
import {
  addTalentToJob,
  findMatches,
  getTalent,
  listTalentPool,
  removeFromTalentPool,
  type JobRow,
  type TalentProfile,
} from "@/lib/api/recruitment";
import {
  AiLabel,
  AiThinking,
  ErrorText,
  ScoreBadge,
  companyCode,
  scopeKey,
  siteLabel,
  stageLower,
  useRecruitScope,
} from "./shared";

/** A talent pool profile, opened from the candidate database. */
export function TalentSheet({
  talentId,
  jobs,
  onClose,
}: {
  talentId: string | null;
  jobs: JobRow[];
  onClose: () => void;
}) {
  const session = useSession();
  const canManage = session.role.key !== "manager";
  const [adding, setAdding] = useState<TalentProfile | null>(null);
  return (
    <>
      <Sheet open={!!talentId} onOpenChange={(v) => !v && onClose()}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-xl">
          {talentId ? (
            <TalentBody
              id={talentId}
              jobs={jobs}
              canManage={canManage}
              onAdd={setAdding}
              onClose={onClose}
            />
          ) : null}
        </SheetContent>
      </Sheet>
      <AddToJobDialog
        talent={adding}
        jobs={jobs.filter((j) => j.status === "open")}
        onOpenChange={(v) => !v && setAdding(null)}
      />
    </>
  );
}

function TalentBody({
  id,
  jobs,
  canManage,
  onAdd,
  onClose,
}: {
  id: string;
  jobs: JobRow[];
  canManage: boolean;
  onAdd: (t: TalentProfile) => void;
  onClose: () => void;
}) {
  const { data: t, error } = useApi(() => getTalent(id), [id]);
  const [confirm, setConfirm] = useState(false);
  const remove = useMutation(removeFromTalentPool);
  if (error)
    return (
      <>
        <SheetTitle className="sr-only">Talent profile</SheetTitle>
        <EmptyState title="Profile not found" description="It was removed from the talent pool." />
      </>
    );
  if (!t)
    return (
      <>
        <SheetTitle className="sr-only">Talent profile</SheetTitle>
        <LoadingBlock label="Loading profile" />
      </>
    );
  return (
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
            { label: "Domicile", value: t.area === t.city ? t.city : `${t.area}, ${t.city}` },
            {
              label: "Experience",
              value: t.yearsExperience
                ? `${t.yearsExperience} years`
                : t.origin === "import"
                  ? "Not stated"
                  : "Fresh graduate",
            },
            ...(t.origin === "import"
              ? []
              : [
                  {
                    label: "Education",
                    value: `${t.education.level} ${t.education.major}, ${t.education.institution} (${t.education.year})`,
                  },
                ]),
            {
              label: "Expected salary",
              value: t.expectedSalary ? `${idr(t.expectedSalary)} per month` : "Not stated",
            },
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
        <Panel title={t.origin === "import" ? "How they were added" : "Why they're in the pool"}>
          <p className="text-sm">{t.reason}</p>
          <p className="mt-2 text-xs text-muted-foreground">
            {t.origin === "import"
              ? `Imported for ${t.previousJobTitle}. Added ${fmtDate(t.pooledAt)}.`
              : `Applied for ${t.previousJobTitle} (${companyCode(t.entityId)}), reached ${stageLower(t.previousStage)}. Added ${fmtDate(t.pooledAt)}.`}
          </p>
        </Panel>
        {t.addedToJobIds.length ? (
          <Panel title="Added to">
            <ul className="space-y-1 text-sm">
              {t.addedToJobIds.map((jid) => {
                const j = jobs.find((x) => x.id === jid);
                return (
                  <li key={jid}>
                    {j ? `${j.title}, ${companyCode(j.entityId)} ${siteLabel(j.branchId)}` : jid}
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
              Their past applications stay on record. They won't show up in AI matches any more.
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
  );
}

export function AddToJobDialog({
  talent,
  jobs,
  onOpenChange,
}: {
  talent: Pick<TalentProfile, "id" | "name" | "family"> | null;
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
            They join the pipeline at Sourced and the AI scores them against the job's requirements.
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

/** The AI ranks the talent pool against one open job. */
export function FindMatchesDialog({
  open,
  onOpenChange,
  jobs,
  initialJobId,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  jobs: JobRow[];
  initialJobId?: string;
}) {
  const session = useSession();
  const scope = useRecruitScope();
  const { data: poolData } = useApi(() => listTalentPool(scope), [scopeKey(scope)]);
  const pool = poolData ?? [];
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
  useEffect(() => {
    if (open && initialJobId) void run(initialJobId);
  }, [open, initialJobId]);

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

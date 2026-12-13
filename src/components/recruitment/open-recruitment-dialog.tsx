import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Check, Database, Loader2, Rocket } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { useMutation } from "@/lib/use-api";
import { useSession } from "@/lib/session";
import {
  listRoleOptions,
  openRecruitment,
  PLATFORMS,
  SOURCE_LABEL,
  type Platform,
  type RecruitmentRow,
} from "@/lib/api/recruitment";
import { EcommurzMark, JobStreetMark, LinkedInMark, ThreadsMark } from "./shared";
import { titleNode } from "@/lib/title-case";

/** An approved headcount request (Manpower planning) the dialog opens pre-filled for. */
export interface RecruitmentPrefill {
  mppRequestId: string;
  mppNumber: string;
  headcount: number;
  positionId: string;
  branchId: string;
}

/** One screen: pick the role (and its site) and where to search, then launch.
 *  With `prefill`, mount it with `key={prefill.mppRequestId}` so it starts on that request. */
export function OpenRecruitmentDialog({
  open,
  onOpenChange,
  onLaunched,
  prefill,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  onLaunched: (r: RecruitmentRow) => void;
  prefill?: RecruitmentPrefill;
}) {
  const s = useSession();
  const options = useMemo(() => listRoleOptions(s.entityIdsInView), [s.entityIdsInView]);
  const start = useMemo(() => {
    const r = prefill && options.find((o) => o.positionId === prefill.positionId);
    if (!prefill || !r) return { positionId: "", branchId: "" };
    const site = r.sites.some((x) => x.branchId === prefill.branchId) ? prefill.branchId : "";
    return { positionId: r.positionId, branchId: site };
  }, [prefill, options]);
  const [positionId, setPositionId] = useState(start.positionId);
  const [branchId, setBranchId] = useState(start.branchId);
  const [platforms, setPlatforms] = useState<Platform[]>(PLATFORMS);
  const launch = useMutation(openRecruitment);
  const role = options.find((o) => o.positionId === positionId);
  // The run stays linked to the request only while the role and site still match it.
  const linked =
    prefill && positionId === prefill.positionId && branchId === prefill.branchId ? prefill : null;

  const reset = () => {
    setPositionId(start.positionId);
    setBranchId(start.branchId);
    setPlatforms(PLATFORMS);
  };

  const toggle = (p: Platform) =>
    setPlatforms((prev) => (prev.includes(p) ? prev.filter((x) => x !== p) : [...prev, p]));

  const pickRole = (id: string) => {
    setPositionId(id);
    const r = options.find((o) => o.positionId === id);
    setBranchId(r?.sites.length === 1 ? r.sites[0]!.branchId : "");
  };

  const submit = async () => {
    try {
      const res = await launch.run({
        positionId,
        branchId,
        openedById: s.employee.id,
        platforms,
        ...(linked ? { mppRequestId: linked.mppRequestId } : {}),
      });
      const r = res.recruitment;
      toast.success(`Recruitment opened for ${r.role}`, {
        description: launchNote(
          platforms,
          res.databaseAdded,
          res.databaseAnalyzing,
          res.ecommurzAdded,
        ),
      });
      reset();
      onLaunched(r);
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        onOpenChange(v);
        if (!v) reset();
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Open recruitment</DialogTitle>
          <DialogDescription>
            {linked
              ? `For headcount request ${linked.mppNumber}, ${linked.headcount} position${linked.headcount === 1 ? "" : "s"}.`
              : "Select the role and where to search."}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-1.5">
            <label className="text-sm font-medium" htmlFor="open-rec-role">
              Role
            </label>
            <Select value={positionId} onValueChange={pickRole}>
              <SelectTrigger id="open-rec-role" aria-label="Role">
                <SelectValue placeholder="Select a role" />
              </SelectTrigger>
              <SelectContent className="max-h-72">
                {options.map((o) => (
                  <SelectItem key={o.positionId} value={o.positionId}>
                    {o.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {role ? (
            <div className="space-y-1.5">
              <label className="text-sm font-medium" htmlFor="open-rec-site">
                Company and Site
              </label>
              <Select value={branchId} onValueChange={setBranchId}>
                <SelectTrigger id="open-rec-site" aria-label="Company and site">
                  <SelectValue placeholder="Select where the role is based" />
                </SelectTrigger>
                <SelectContent>
                  {role.sites.map((site) => (
                    <SelectItem key={site.branchId} value={site.branchId}>
                      {titleNode(site.label)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          ) : null}

          <div className="space-y-1.5">
            <div className="text-sm font-medium">Platforms to search</div>
            <div className="flex flex-wrap gap-2">
              {PLATFORMS.map((p) => {
                const on = platforms.includes(p);
                return (
                  <button
                    key={p}
                    type="button"
                    aria-pressed={on}
                    onClick={() => toggle(p)}
                    className={
                      on
                        ? "inline-flex items-center gap-1.5 rounded-full border border-primary/40 bg-magenta-soft px-3 py-1.5 text-sm font-medium text-primary"
                        : "inline-flex items-center gap-1.5 rounded-full border bg-card px-3 py-1.5 text-sm text-muted-foreground hover:text-foreground"
                    }
                  >
                    {on ? <Check className="h-3.5 w-3.5" /> : null}
                    {p === "jobstreet" ? (
                      <JobStreetMark />
                    ) : p === "linkedin" ? (
                      <LinkedInMark />
                    ) : p === "threads" ? (
                      <ThreadsMark />
                    ) : p === "ecommurz" ? (
                      <EcommurzMark />
                    ) : (
                      <Database className="h-4 w-4 text-plum" />
                    )}
                    {SOURCE_LABEL[p]}
                  </button>
                );
              })}
            </div>
            <p className="text-xs text-muted-foreground">
              JobStreet, LinkedIn and Threads need a job post you approve before applicants arrive.
              Ecommurz and SBP Database matches arrive right away.
            </p>
            {!platforms.length ? (
              <p className="text-xs text-danger">Pick at least one platform to search.</p>
            ) : null}
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="ghost" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button
              disabled={!positionId || !branchId || !platforms.length || launch.pending}
              onClick={submit}
            >
              {launch.pending ? <Loader2 className="animate-spin" /> : <Rocket />}
              Launch search
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function plural(n: number, word: string) {
  return `${n} ${word}${n === 1 ? "" : "s"}`;
}

/** What happens next, for the launch toast. */
function launchNote(
  platforms: Platform[],
  added: number,
  analyzing: number,
  ecommurz: number,
): string {
  const posts = [
    platforms.includes("jobstreet") ? "JobStreet post" : null,
    platforms.includes("linkedin") ? "LinkedIn post" : null,
    platforms.includes("threads") ? "Threads post" : null,
  ].filter(Boolean) as string[];
  const first = posts.length
    ? `The ${posts.length > 1 ? `${posts.slice(0, -1).join(", ")} and ${posts[posts.length - 1]}` : posts[0]} ${posts.length > 1 ? "are" : "is"} being prepared for your approval.`
    : null;
  const ec = platforms.includes("ecommurz")
    ? `Found ${plural(ecommurz, "profile")} on Ecommurz.`
    : null;
  const db = platforms.includes("database")
    ? added
      ? `Added ${plural(added, "candidate")} from SBP Database.${analyzing ? ` Analyzing ${plural(analyzing, "CV")} in the background…` : ""}`
      : "No SBP Database matches for this role yet."
    : null;
  return [first, ec, db].filter(Boolean).join(" ");
}

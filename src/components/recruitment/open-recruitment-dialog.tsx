import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Briefcase, Check, Loader2, Rocket } from "lucide-react";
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
import { listRoleOptions, openRecruitment, type RecruitmentRow } from "@/lib/api/recruitment";
import { JobStreetMark } from "./shared";

/** One screen: pick the role (and its site) and where to search, then launch. */
export function OpenRecruitmentDialog({
  open,
  onOpenChange,
  onLaunched,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  onLaunched: (r: RecruitmentRow) => void;
}) {
  const s = useSession();
  const options = useMemo(() => listRoleOptions(s.entityIdsInView), [s.entityIdsInView]);
  const [positionId, setPositionId] = useState("");
  const [branchId, setBranchId] = useState("");
  const [jobstreet, setJobstreet] = useState(true);
  const launch = useMutation(openRecruitment);
  const role = options.find((o) => o.positionId === positionId);

  const reset = () => {
    setPositionId("");
    setBranchId("");
    setJobstreet(true);
  };

  const pickRole = (id: string) => {
    setPositionId(id);
    const r = options.find((o) => o.positionId === id);
    setBranchId(r?.sites.length === 1 ? r.sites[0]!.branchId : "");
  };

  const submit = async () => {
    try {
      const r = await launch.run({ positionId, branchId, openedById: s.employee.id });
      toast.success(`Recruitment opened for ${r.role}`, {
        description: "AI is drafting the JobStreet ad and will source candidates once it's live.",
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
          <DialogTitle className="flex items-center gap-2">
            <Briefcase className="h-4 w-4" /> Open recruitment
          </DialogTitle>
          <DialogDescription>Select the role and where to search.</DialogDescription>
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
                Company and site
              </label>
              <Select value={branchId} onValueChange={setBranchId}>
                <SelectTrigger id="open-rec-site" aria-label="Company and site">
                  <SelectValue placeholder="Select where the role is based" />
                </SelectTrigger>
                <SelectContent>
                  {role.sites.map((site) => (
                    <SelectItem key={site.branchId} value={site.branchId}>
                      {site.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          ) : null}

          <div className="space-y-1.5">
            <div className="text-sm font-medium">Platforms to search</div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                aria-pressed={jobstreet}
                onClick={() => setJobstreet((v) => !v)}
                className={
                  jobstreet
                    ? "inline-flex items-center gap-1.5 rounded-full border border-primary/40 bg-magenta-soft px-3 py-1.5 text-sm font-medium text-primary"
                    : "inline-flex items-center gap-1.5 rounded-full border bg-card px-3 py-1.5 text-sm text-muted-foreground hover:text-foreground"
                }
              >
                {jobstreet ? <Check className="h-3.5 w-3.5" /> : null}
                <JobStreetMark /> JobStreet
              </button>
            </div>
            <p className="text-xs text-muted-foreground">
              AI drafts the JobStreet ad for your approval. Applicants arrive once SEEK puts it
              live.
            </p>
          </div>

          <Button
            className="w-full"
            disabled={!positionId || !branchId || !jobstreet || launch.pending}
            onClick={submit}
          >
            {launch.pending ? <Loader2 className="animate-spin" /> : <Rocket />}
            Launch search
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

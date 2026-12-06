import { useEffect, useState } from "react";
import { Building2, Plus, X } from "lucide-react";
import { toast } from "sonner";
import { useApi, useMutation } from "@/lib/use-api";
import { cn } from "@/lib/utils";
import { employeeById } from "@/mocks/data/employees";
import { entityById, positionById } from "@/mocks/data/company";
import {
  getReviewers,
  REVIEWER_LABEL,
  updateReviewers,
  type AssignmentStatus,
  type ReviewerType,
} from "@/lib/api/performance";
import { LoadingBlock } from "@/components/app/page";
import { PersonAvatar } from "@/components/app/person";
import { StatusBadge } from "@/components/app/status-badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { EmployeePicker, REVIEWER_COLOR } from "@/components/performance/common";

interface Draft {
  type: ReviewerType;
  reviewerId: string;
  status: AssignmentStatus | "New";
}

/** Edit who reviews one employee. Reviewers can come from any SBP company. */
export function ReviewersDialog({
  cycleId,
  employeeId,
  types,
  onOpenChange,
}: {
  cycleId: string;
  employeeId: string | null;
  types: ReviewerType[];
  onOpenChange: (o: boolean) => void;
}) {
  return (
    <Dialog open={!!employeeId} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-2xl">
        {employeeId ? (
          <Body
            cycleId={cycleId}
            employeeId={employeeId}
            types={types}
            onDone={() => onOpenChange(false)}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function Body({
  cycleId,
  employeeId,
  types,
  onDone,
}: {
  cycleId: string;
  employeeId: string;
  types: ReviewerType[];
  onDone: () => void;
}) {
  const q = useApi(() => getReviewers(cycleId, employeeId), [cycleId, employeeId]);
  const [draft, setDraft] = useState<Draft[] | null>(null);
  const [adding, setAdding] = useState<ReviewerType | null>(null);
  const m = useMutation(updateReviewers);
  const e = employeeById(employeeId)!;

  useEffect(() => {
    if (q.data && !draft)
      setDraft(q.data.map((r) => ({ type: r.type, reviewerId: r.reviewerId, status: r.status })));
  }, [q.data, draft]);

  if (!draft) return <LoadingBlock />;
  const editable: ReviewerType[] = types.filter((t) => t !== "self");
  const add = (type: ReviewerType, id: string | null) => {
    if (!id) return;
    if (draft.some((d) => d.reviewerId === id)) {
      toast.error(`${employeeById(id)?.fullName} is already a reviewer.`);
      return;
    }
    if (id === employeeId) {
      toast.error("Employees review themselves through the self review.");
      return;
    }
    setDraft((d) => [
      ...(type === "manager"
        ? d!.filter((x) => x.type !== "manager" || x.status === "Submitted")
        : d!),
      { type, reviewerId: id, status: "New" },
    ]);
    setAdding(null);
  };
  const save = () =>
    m
      .run(
        cycleId,
        employeeId,
        draft.map((d) => ({ type: d.type, reviewerId: d.reviewerId })),
      )
      .then((r) => {
        toast.success(
          r.added || r.removed
            ? `Reviewers updated: ${r.added} added, ${r.removed} removed`
            : "No changes to save",
        );
        onDone();
      })
      .catch((err) => toast.error(err instanceof Error ? err.message : "Couldn't save reviewers."));

  return (
    <>
      <DialogHeader>
        <DialogTitle>Reviewers for {e.fullName}</DialogTitle>
        <DialogDescription>
          Add or remove reviewers. You can pick anyone in SBP Group, including colleagues from
          another company who work closely with {e.firstName}. New reviewers are notified when you
          save.
        </DialogDescription>
      </DialogHeader>
      <div className="space-y-4">
        {types.map((t) => {
          const rows = draft.filter((d) => d.type === t);
          return (
            <div key={t}>
              <div className="mb-1.5 flex items-center justify-between">
                <h4 className="flex items-center gap-2 text-sm font-semibold">
                  <span
                    className="h-2.5 w-2.5 rounded-full"
                    style={{ background: REVIEWER_COLOR[t] }}
                  />
                  {REVIEWER_LABEL[t]}
                  <span className="text-xs font-normal text-muted-foreground">({rows.length})</span>
                </h4>
                {editable.includes(t) ? (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => setAdding(adding === t ? null : t)}
                  >
                    <Plus /> {t === "manager" && rows.length ? "Replace" : "Add"}
                  </Button>
                ) : null}
              </div>
              {adding === t ? (
                <div className="mb-2">
                  <EmployeePicker
                    value={null}
                    onChange={(id) => add(t, id)}
                    placeholder={`Search for a ${REVIEWER_LABEL[t].toLowerCase().replace(/s$/, "")}`}
                  />
                </div>
              ) : null}
              <div className="divide-y rounded-lg border">
                {rows.length ? (
                  rows.map((d) => {
                    const p = employeeById(d.reviewerId);
                    const cross = p && p.entityId !== e.entityId;
                    return (
                      <div key={d.reviewerId} className="flex items-center gap-3 px-3 py-2">
                        {p ? <PersonAvatar name={p.fullName} hue={p.avatarHue} size={28} /> : null}
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5 text-sm font-medium">
                            {p?.fullName}
                            {cross ? (
                              <span className="inline-flex items-center gap-1 rounded bg-info-soft px-1.5 py-0.5 text-[10px] font-medium text-info">
                                <Building2 className="h-3 w-3" /> {entityById(p!.entityId)?.code},
                                other company
                              </span>
                            ) : null}
                          </div>
                          <div className="truncate text-xs text-muted-foreground">
                            {positionById(p?.positionId ?? "")?.name}
                          </div>
                        </div>
                        <StatusBadge tone={d.status === "New" ? "brand" : undefined}>
                          {d.status}
                        </StatusBadge>
                        {t !== "self" ? (
                          <Button
                            size="icon"
                            variant="ghost"
                            className={cn("h-8 w-8", d.status === "Submitted" && "invisible")}
                            onClick={() =>
                              setDraft((x) =>
                                x!.filter(
                                  (y) => !(y.type === d.type && y.reviewerId === d.reviewerId),
                                ),
                              )
                            }
                            aria-label={`Remove ${p?.fullName}`}
                          >
                            <X />
                          </Button>
                        ) : (
                          <span className="w-8" />
                        )}
                      </div>
                    );
                  })
                ) : (
                  <p className="px-3 py-2.5 text-sm text-muted-foreground">
                    {t === "report" ? "No direct reports assigned." : "No reviewers assigned."}
                  </p>
                )}
              </div>
            </div>
          );
        })}
        <p className="text-xs text-muted-foreground">
          Submitted reviews can't be removed. A reviewer can only appear once per employee.
        </p>
      </div>
      <DialogFooter>
        <Button variant="outline" onClick={onDone}>
          Cancel
        </Button>
        <Button onClick={save} disabled={m.pending}>
          {m.pending ? "Saving" : "Save reviewers"}
        </Button>
      </DialogFooter>
    </>
  );
}

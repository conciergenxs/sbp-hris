import { useEffect, useState } from "react";
import { Plus, X } from "lucide-react";
import { toast } from "sonner";
import { useMutation } from "@/lib/use-api";
import { useSession } from "@/lib/session";
import { addDays, day, parseYmd, ymd } from "@/mocks/dates";
import { employeeById } from "@/mocks/data/employees";
import { createIdp, type Idp } from "@/lib/api/performance";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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
import { EmployeePicker } from "@/components/performance/common";

type Category = Idp["actions"][number]["category"];
const CATEGORIES: Category[] = ["Training", "Coaching", "On-the-job", "Mentoring", "Self-learning"];

const PIP_ACTIONS = [
  { category: "Coaching" as Category, title: "Weekly one-to-one with the manager on KPI progress" },
  { category: "Training" as Category, title: "Refresher training on SOPs and quality standards" },
  { category: "On-the-job" as Category, title: "Hit monthly KPI targets for 2 consecutive months" },
];

export function IdpDialog({
  open,
  onOpenChange,
  employeeId,
  kind = "Development plan",
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  employeeId?: string | null;
  kind?: Idp["kind"];
}) {
  const session = useSession();
  const [emp, setEmp] = useState<string | null>(null);
  const [k, setK] = useState<Idp["kind"]>(kind);
  const [title, setTitle] = useState("");
  const [objective, setObjective] = useState("");
  const [focus, setFocus] = useState<Idp["focus"]>("Current role");
  const [start, setStart] = useState(day(0));
  const [end, setEnd] = useState(day(90));
  const [actions, setActions] = useState<{ category: Category; title: string; due: string }[]>([]);
  const [touched, setTouched] = useState(false);
  const m = useMutation(createIdp);

  useEffect(() => {
    if (!open) return;
    setEmp(employeeId ?? null);
    setK(kind);
    setTouched(false);
    setStart(day(0));
    if (kind === "Performance improvement plan") {
      setTitle("Performance improvement plan (90 days)");
      setObjective(
        "Bring KPI results back to target and meet expectations on core competencies by the next review.",
      );
      setFocus("Current role");
      setEnd(day(90));
      setActions(PIP_ACTIONS.map((a, i) => ({ ...a, due: day(30 * (i + 1)) })));
    } else {
      setTitle("");
      setObjective("");
      setFocus("Next role");
      setEnd(day(180));
      setActions([{ category: "Training", title: "", due: day(60) }]);
    }
  }, [open, employeeId, kind]);

  const e = emp ? employeeById(emp) : undefined;
  const err = !emp
    ? "Choose an employee."
    : !title.trim()
      ? "Enter a plan name."
      : !objective.trim()
        ? "Describe the objective."
        : end <= start
          ? "The end date must be after the start date."
          : !actions.some((a) => a.title.trim())
            ? "Add at least one action."
            : null;

  const submit = () => {
    setTouched(true);
    if (err) return;
    m.run(
      {
        employeeId: emp!,
        kind: k,
        title,
        objective,
        focus,
        startDate: start,
        endDate: end,
        actions,
      },
      session.employee.id,
    )
      .then(() => {
        toast.success(
          k === "Performance improvement plan"
            ? "Performance improvement plan created"
            : "Development plan created",
        );
        onOpenChange(false);
      })
      .catch((x) => toast.error(x instanceof Error ? x.message : "Couldn't create the plan."));
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>
            {k === "Performance improvement plan"
              ? "New performance improvement plan"
              : "New development plan"}
          </DialogTitle>
          <DialogDescription>
            {e
              ? `For ${e.fullName}. The plan is shared with ${employeeById(e.managerId)?.fullName ?? "their manager"}, who tracks the actions.`
              : "Pick the employee and set the actions to complete."}
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="grid gap-1.5">
              <Label>Employee</Label>
              <EmployeePicker
                value={emp}
                onChange={setEmp}
                filter={(x) => session.entityIdsInView.includes(x.entityId)}
              />
            </div>
            <div className="grid gap-1.5">
              <Label>Plan type</Label>
              <Select value={k} onValueChange={(v) => setK(v as Idp["kind"])}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="Development plan">Development plan</SelectItem>
                  <SelectItem value="Performance improvement plan">
                    Performance improvement plan
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-[1fr_11rem]">
            <div className="grid gap-1.5">
              <Label htmlFor="idp-title">Plan name</Label>
              <Input
                id="idp-title"
                value={title}
                onChange={(x) => setTitle(x.target.value)}
                placeholder="e.g. QC Supervisor to QC Manager readiness"
              />
            </div>
            <div className="grid gap-1.5">
              <Label>Focus</Label>
              <Select value={focus} onValueChange={(v) => setFocus(v as Idp["focus"])}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="Current role">Current role</SelectItem>
                  <SelectItem value="Next role">Next role</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="idp-obj">Objective</Label>
            <Textarea
              id="idp-obj"
              rows={2}
              value={objective}
              onChange={(x) => setObjective(x.target.value)}
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="grid gap-1.5">
              <Label htmlFor="idp-start">Start</Label>
              <Input
                id="idp-start"
                type="date"
                value={start}
                onChange={(x) => setStart(x.target.value)}
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="idp-end">End</Label>
              <Input
                id="idp-end"
                type="date"
                value={end}
                onChange={(x) => setEnd(x.target.value)}
              />
            </div>
          </div>
          <div>
            <div className="mb-2 flex items-center justify-between">
              <Label>Actions</Label>
              <Button
                size="sm"
                variant="ghost"
                onClick={() =>
                  setActions((a) => [
                    ...a,
                    { category: "Training", title: "", due: ymd(addDays(parseYmd(end), -14)) },
                  ])
                }
              >
                <Plus /> Add action
              </Button>
            </div>
            <div className="space-y-2">
              {actions.map((a, i) => (
                <div
                  key={i}
                  className="grid gap-2 rounded-lg border p-2 sm:grid-cols-[9rem_1fr_9rem_auto]"
                >
                  <Select
                    value={a.category}
                    onValueChange={(v) =>
                      setActions((x) =>
                        x.map((y, j) => (j === i ? { ...y, category: v as Category } : y)),
                      )
                    }
                  >
                    <SelectTrigger className="h-9">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {CATEGORIES.map((c) => (
                        <SelectItem key={c} value={c}>
                          {c}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Input
                    value={a.title}
                    placeholder="What will they do?"
                    onChange={(x) =>
                      setActions((s) =>
                        s.map((y, j) => (j === i ? { ...y, title: x.target.value } : y)),
                      )
                    }
                    aria-label="Action"
                  />
                  <Input
                    type="date"
                    value={a.due}
                    onChange={(x) =>
                      setActions((s) =>
                        s.map((y, j) => (j === i ? { ...y, due: x.target.value } : y)),
                      )
                    }
                    aria-label="Due date"
                  />
                  <Button
                    size="icon"
                    variant="ghost"
                    className="h-9 w-9"
                    onClick={() => setActions((s) => s.filter((_, j) => j !== i))}
                    aria-label="Remove action"
                  >
                    <X />
                  </Button>
                </div>
              ))}
            </div>
          </div>
          {touched && err ? <p className="text-sm text-danger">{err}</p> : null}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={m.pending}>
            {m.pending ? "Creating" : "Create plan"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Check, Loader2, Plus, X } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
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
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Field, MoneyInput } from "@/components/payroll/common";
import { useMutation } from "@/lib/use-api";
import { cn } from "@/lib/utils";
import {
  AD_TYPES,
  JOBSTREET_CLASSIFICATIONS,
  WORK_ARRANGEMENTS,
  WORK_TYPES,
  updateAd,
  type AdInput,
  type RecruitmentRow,
} from "@/lib/api/recruitment";
import { titleNode } from "@/lib/title-case";

const SUMMARY_MAX = 150;

function fromAd(rec: RecruitmentRow): AdInput {
  const a = rec.ad;
  return {
    title: a.title,
    location: a.location,
    classification: a.classification,
    subClassification: a.subClassification,
    workType: a.workType,
    workArrangement: a.workArrangement,
    payMin: a.payMin,
    payMax: a.payMax,
    showPay: a.showPay,
    payDescription: a.payDescription,
    adType: a.adType,
    summary: a.summary,
    description: a.description,
    sellingPoints: [0, 1, 2].map((i) => a.sellingPoints[i] ?? ""),
    questions: a.questions.map((q) => ({ ...q, options: [...q.options] })),
  };
}

/** The JobStreet posting form, in JobStreet's own fields. */
export function EditAdDialog({
  rec,
  open,
  onOpenChange,
}: {
  rec: RecruitmentRow;
  open: boolean;
  onOpenChange: (v: boolean) => void;
}) {
  const [f, setF] = useState<AdInput>(() => fromAd(rec));
  const [tried, setTried] = useState(false);
  const save = useMutation(updateAd);
  useEffect(() => {
    if (open) {
      setF(fromAd(rec));
      setTried(false);
    }
    // Only reset when the dialog opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  const set = <K extends keyof AdInput>(k: K, v: AdInput[K]) => setF((x) => ({ ...x, [k]: v }));
  const subs = JOBSTREET_CLASSIFICATIONS[f.classification] ?? [];

  const errors = {
    title: !f.title.trim() ? "Enter the job title." : null,
    location: !f.location.trim() ? "Enter the location." : null,
    pay:
      !(f.payMin > 0) || !(f.payMax > 0)
        ? "Enter the pay range."
        : f.payMax < f.payMin
          ? "The maximum is below the minimum."
          : null,
    summary: !f.summary.trim()
      ? "Enter the summary."
      : f.summary.length > SUMMARY_MAX
        ? `Keep it to ${SUMMARY_MAX} characters.`
        : null,
    description: !f.description.trim() ? "Enter the job description." : null,
  };
  const invalid = Object.values(errors).some(Boolean);
  const show = (e: string | null) => (tried ? e : null);

  const submit = async () => {
    setTried(true);
    if (invalid) return;
    try {
      await save.run(rec.id, f);
      toast.success("JobStreet post updated");
      onOpenChange(false);
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Edit JobStreet post</DialogTitle>
          <DialogDescription>
            {rec.role}, {rec.branchName}
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-5">
          <div className="grid gap-5 sm:grid-cols-2">
            <Field label="Job title" htmlFor="ad-title" error={show(errors.title)}>
              <Input id="ad-title" value={f.title} onChange={(e) => set("title", e.target.value)} />
            </Field>
            <Field label="Location" htmlFor="ad-loc" error={show(errors.location)}>
              <Input
                id="ad-loc"
                value={f.location}
                onChange={(e) => set("location", e.target.value)}
              />
            </Field>
            <Field label="Classification">
              <Select
                value={f.classification}
                onValueChange={(v) => {
                  set("classification", v);
                  set("subClassification", JOBSTREET_CLASSIFICATIONS[v]?.[0] ?? "");
                }}
              >
                <SelectTrigger aria-label="Classification">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {Object.keys(JOBSTREET_CLASSIFICATIONS).map((c) => (
                    <SelectItem key={c} value={c}>
                      {c}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Field label="Sub-classification">
              <Select
                value={f.subClassification}
                onValueChange={(v) => set("subClassification", v)}
              >
                <SelectTrigger aria-label="Sub-classification">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {subs.map((c) => (
                    <SelectItem key={c} value={c}>
                      {c}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Field label="Work type">
              <Select
                value={f.workType}
                onValueChange={(v) => set("workType", v as AdInput["workType"])}
              >
                <SelectTrigger aria-label="Work type">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {WORK_TYPES.map((w) => (
                    <SelectItem key={w} value={w}>
                      {w}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Field label="Work arrangement">
              <Select
                value={f.workArrangement}
                onValueChange={(v) => set("workArrangement", v as AdInput["workArrangement"])}
              >
                <SelectTrigger aria-label="Work arrangement">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {WORK_ARRANGEMENTS.map((w) => (
                    <SelectItem key={w} value={w}>
                      {w}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          </div>

          <div className="space-y-3 rounded-lg border p-4">
            <div className="grid gap-5 sm:grid-cols-2">
              <Field label="Pay from, monthly" htmlFor="ad-pay-min" error={show(errors.pay)}>
                <MoneyInput
                  id="ad-pay-min"
                  value={f.payMin || ""}
                  onChange={(v) => set("payMin", Number(v) || 0)}
                  invalid={!!show(errors.pay)}
                />
              </Field>
              <Field label="Pay to, monthly" htmlFor="ad-pay-max">
                <MoneyInput
                  id="ad-pay-max"
                  value={f.payMax || ""}
                  onChange={(v) => set("payMax", Number(v) || 0)}
                  invalid={!!show(errors.pay)}
                />
              </Field>
            </div>
            <Field label="Pay description" htmlFor="ad-pay-desc">
              <Input
                id="ad-pay-desc"
                value={f.payDescription}
                onChange={(e) => set("payDescription", e.target.value)}
                placeholder="For example plus shift allowance"
              />
            </Field>
            <label className="flex items-center justify-between gap-3 text-sm">
              Show the pay range on the post
              <Switch checked={f.showPay} onCheckedChange={(v) => set("showPay", v)} />
            </label>
          </div>

          <Field label="Post type">
            <div className="grid gap-2 sm:grid-cols-3">
              {AD_TYPES.map((t) => {
                const on = f.adType === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    aria-pressed={on}
                    onClick={() => set("adType", t.id)}
                    className={cn(
                      "rounded-lg border px-3 py-2.5 text-left text-sm transition-colors",
                      on
                        ? "border-primary/50 bg-magenta-soft/50 ring-1 ring-primary/30"
                        : "hover:bg-muted/50",
                    )}
                  >
                    <span className="flex items-center justify-between font-medium">
                      {titleNode(t.label)}
                      {on ? <Check className="h-4 w-4 text-primary" /> : null}
                    </span>
                    <span className="block text-[13px] text-muted-foreground">{t.detail}</span>
                  </button>
                );
              })}
            </div>
          </Field>

          <Field
            label="Job summary"
            htmlFor="ad-summary"
            error={show(errors.summary)}
            hint={`${f.summary.length}/${SUMMARY_MAX}. Shown in search results.`}
          >
            <Textarea
              id="ad-summary"
              rows={2}
              value={f.summary}
              onChange={(e) => set("summary", e.target.value)}
            />
          </Field>

          <Field
            label="Key selling points"
            hint={
              f.adType === "lite"
                ? "Shown on Basic and Advanced posts."
                : "Shown in search results."
            }
          >
            <div className="grid gap-2">
              {f.sellingPoints.map((p, i) => (
                <Input
                  key={i}
                  aria-label={`Selling point ${i + 1}`}
                  value={p}
                  onChange={(e) =>
                    set(
                      "sellingPoints",
                      f.sellingPoints.map((x, j) => (j === i ? e.target.value : x)),
                    )
                  }
                />
              ))}
            </div>
          </Field>

          <Field label="Job description" htmlFor="ad-desc" error={show(errors.description)}>
            <Textarea
              id="ad-desc"
              rows={10}
              value={f.description}
              onChange={(e) => set("description", e.target.value)}
            />
          </Field>

          <Field label="Screening questions">
            <div className="space-y-2">
              {f.questions.map((q, i) => (
                <div key={i} className="flex items-start gap-2">
                  <div className="min-w-0 flex-1 space-y-1">
                    <Input
                      aria-label={`Question ${i + 1}`}
                      value={q.question}
                      onChange={(e) =>
                        set(
                          "questions",
                          f.questions.map((x, j) =>
                            j === i ? { ...x, question: e.target.value } : x,
                          ),
                        )
                      }
                    />
                    <p className="text-[13px] text-muted-foreground">
                      Answers: {q.options.join(", ")}
                      {q.preferred ? `. Preferred: ${q.preferred}` : ""}
                    </p>
                  </div>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={`Remove question ${i + 1}`}
                    onClick={() =>
                      set(
                        "questions",
                        f.questions.filter((_, j) => j !== i),
                      )
                    }
                  >
                    <X />
                  </Button>
                </div>
              ))}
              <Button
                variant="outline"
                size="sm"
                onClick={() =>
                  set("questions", [
                    ...f.questions,
                    { question: "", options: ["Yes", "No"], preferred: "Yes" },
                  ])
                }
              >
                <Plus /> Add a yes or no question
              </Button>
            </div>
          </Field>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button disabled={save.pending} onClick={submit}>
            {save.pending ? <Loader2 className="animate-spin" /> : null} Save changes
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

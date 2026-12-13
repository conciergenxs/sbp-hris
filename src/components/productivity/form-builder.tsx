/**
 * Creating a form: pick a template (or blank), then build it. Each question
 * is a card edited in place; settings sit in a column beside the questions.
 */
import { useMemo, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import {
  ArrowDown,
  ArrowUp,
  Calendar,
  ChevronDown,
  Circle,
  Copy,
  Plus,
  Square,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { PageHeader, Panel } from "@/components/app/page";
import { DateField } from "@/components/time/shared";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { TYPE_ICON, TYPE_LABEL } from "@/components/productivity/forms";
import { useMutation } from "@/lib/use-api";
import { useSession } from "@/lib/session";
import {
  createForm,
  FORM_TEMPLATES,
  updateForm,
  type Form,
  type FormQuestion,
} from "@/lib/api/productivity";
import type { QuestionType } from "@/mocks/productivity";
import { branches } from "@/mocks/data/company";
import { employees } from "@/mocks/data/employees";
import { day } from "@/mocks/dates";
import { num } from "@/lib/format";
import { titleNode } from "@/lib/title-case";

export type FormTemplate = (typeof FORM_TEMPLATES)[number];

const TYPES = Object.keys(TYPE_LABEL) as QuestionType[];
const CHOICE = (t: QuestionType) => t === "option" || t === "checkboxes";

let seq = 1000;
const uid = () => `q${seq++}`;
const blankQuestion = (type: QuestionType = "text"): FormQuestion => ({
  id: uid(),
  text: "",
  type,
  options: CHOICE(type) ? ["", ""] : undefined,
  required: true,
});

// ── Template gallery ─────────────────────────────────────────────────────

export function TemplateGallery({ onPick }: { onPick: (key: string) => void }) {
  return (
    <>
      <PageHeader
        title="New form"
        description="Start from a template or a blank form. Everything can be changed after."
        breadcrumb={[{ label: "Forms & surveys", to: "/forms" }, { label: "New form" }]}
      />
      <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
        <GalleryCard
          title="Blank form"
          description="Write your own questions."
          onClick={() => onPick("blank")}
          blank
        />
        {FORM_TEMPLATES.map((t) => (
          <GalleryCard
            key={t.key}
            title={t.name}
            description={t.description}
            questions={t.questions}
            onClick={() => onPick(t.key)}
          />
        ))}
      </div>
    </>
  );
}

function GalleryCard({
  title,
  description,
  questions,
  onClick,
  blank,
}: {
  title: string;
  description: string;
  questions?: FormQuestion[];
  onClick: () => void;
  blank?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="group flex cursor-pointer flex-col rounded-2xl border border-border/70 bg-card p-6 text-left shadow-[0_1px_3px_rgba(58,18,54,0.05)] transition-[border-color,box-shadow] hover:border-primary/40 hover:shadow-[0_8px_24px_-14px_rgba(58,18,54,0.35)]"
    >
      <span className="text-base font-semibold">{titleNode(title)}</span>
      <span className="mt-1 text-sm text-muted-foreground">{description}</span>
      <span className="mt-5 flex-1 rounded-xl bg-muted/50 p-4">
        {blank ? (
          <span className="flex h-full min-h-28 flex-col items-center justify-center gap-2 text-sm text-muted-foreground">
            <Plus className="h-5 w-5" />
            Start from scratch
          </span>
        ) : (
          <span className="block space-y-2.5">
            {questions!.slice(0, 3).map((q, i) => {
              const Icon = TYPE_ICON[q.type];
              return (
                <span key={q.id} className="flex items-start gap-2 text-[13px]">
                  <Icon className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                  <span className="line-clamp-1">
                    {i + 1}. {q.text}
                  </span>
                </span>
              );
            })}
            {questions!.length > 3 ? (
              <span className="block pl-5.5 text-[13px] text-muted-foreground">
                {questions!.length - 3} more
              </span>
            ) : null}
          </span>
        )}
      </span>
    </button>
  );
}

// ── Builder ──────────────────────────────────────────────────────────────

export function FormBuilder({
  template,
  draft,
  onBack,
}: {
  /** Start from a template key ("blank" for none)… */
  template?: string;
  /** …or edit an existing draft. */
  draft?: Form;
  onBack?: () => void;
}) {
  const s = useSession();
  const navigate = useNavigate();
  const start = useMemo(() => {
    if (draft)
      return { name: draft.name, description: draft.description, questions: draft.questions };
    const t = FORM_TEMPLATES.find((x) => x.key === template);
    return t
      ? {
          name: `${t.name} ${new Date().getFullYear()}`,
          description: t.description,
          questions: t.questions.map((q) => ({
            ...q,
            id: uid(),
            options: q.options && [...q.options],
          })),
        }
      : { name: "", description: "", questions: [blankQuestion()] };
  }, [template, draft]);

  const [name, setName] = useState(start.name);
  const [description, setDescription] = useState(start.description);
  const [questions, setQuestions] = useState<FormQuestion[]>(start.questions);
  const [site, setSite] = useState(draft?.branchIds[0] ?? "all");
  const [deadline, setDeadline] = useState(draft?.deadline ?? day(14));
  const [approval, setApproval] = useState(draft?.needsApproval ?? false);
  const [active, setActive] = useState(0);
  const create = useMutation(createForm);
  const update = useMutation(updateForm);
  const pending = create.pending || update.pending;

  const reach = employees.filter((e) => e.active && (site === "all" || e.branchId === site)).length;

  const patch = (i: number, p: Partial<FormQuestion>) =>
    setQuestions((qs) => qs.map((q, j) => (j === i ? { ...q, ...p } : q)));
  const move = (i: number, d: -1 | 1) => {
    setQuestions((qs) => {
      const next = [...qs];
      const [it] = next.splice(i, 1);
      next.splice(i + d, 0, it!);
      return next;
    });
    setActive(i + d);
  };
  const add = (type: QuestionType) => {
    setQuestions((qs) => [...qs, blankQuestion(type)]);
    setActive(questions.length);
    requestAnimationFrame(() =>
      document
        .getElementById(`question-${questions.length}`)
        ?.scrollIntoView({ block: "center", behavior: "smooth" }),
    );
  };

  const save = async (publish: boolean) => {
    const input = {
      name,
      description,
      branchIds: site === "all" ? [] : [site],
      deadline: deadline || null,
      needsApproval: approval,
      questions,
      publish,
      createdById: s.employee.id,
    };
    try {
      const f = draft ? await update.run(draft.id, input) : await create.run(input);
      toast.success(publish ? `${f.name} is open for answers` : "Draft saved");
      navigate({ to: "/forms/$formId", params: { formId: f.id } });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't save the form");
    }
  };

  return (
    <>
      <PageHeader
        title={draft ? "Edit draft" : "New form"}
        breadcrumb={[
          { label: "Forms & surveys", to: "/forms" },
          { label: draft ? draft.name : "New form" },
        ]}
        actions={
          <>
            {onBack ? (
              <Button variant="ghost" onClick={onBack}>
                Change template
              </Button>
            ) : null}
            <Button variant="outline" onClick={() => save(false)} disabled={pending}>
              Save as draft
            </Button>
            <Button onClick={() => save(true)} disabled={pending}>
              Publish form
            </Button>
          </>
        }
      />

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0 space-y-4">
          <section className="rounded-2xl border border-border/70 bg-card px-7 py-6 shadow-[0_1px_3px_rgba(58,18,54,0.05)]">
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Untitled form"
              aria-label="Form name"
              className="w-full border-0 bg-transparent p-0 text-[1.5rem] font-semibold tracking-[-0.01em] outline-none placeholder:text-muted-foreground/60"
            />
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Tell people what this form is for"
              aria-label="Description"
              rows={2}
              className="mt-2 w-full resize-none border-0 bg-transparent p-0 text-sm text-muted-foreground outline-none placeholder:text-muted-foreground/60"
            />
          </section>

          {questions.map((q, i) => (
            <QuestionCard
              key={q.id}
              n={i + 1}
              q={q}
              active={active === i}
              first={i === 0}
              last={i === questions.length - 1}
              only={questions.length === 1}
              onFocus={() => setActive(i)}
              onChange={(p) => patch(i, p)}
              onMove={(d) => move(i, d)}
              onCopy={() => {
                setQuestions((qs) => [
                  ...qs.slice(0, i + 1),
                  { ...q, id: uid(), options: q.options && [...q.options] },
                  ...qs.slice(i + 1),
                ]);
                setActive(i + 1);
              }}
              onRemove={() => {
                setQuestions((qs) => qs.filter((_, j) => j !== i));
                setActive(Math.max(0, i - 1));
              }}
            />
          ))}

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" className="w-full justify-center">
                <Plus /> Add question <ChevronDown className="h-4 w-4 opacity-60" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="center" className="w-56">
              {TYPES.map((t) => {
                const Icon = TYPE_ICON[t];
                return (
                  <DropdownMenuItem key={t} onClick={() => add(t)}>
                    <Icon /> {TYPE_LABEL[t]}
                  </DropdownMenuItem>
                );
              })}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>

        <aside className="space-y-4 lg:sticky lg:top-24">
          <Panel title="Settings">
            <div className="grid gap-5">
              <div className="grid gap-1.5">
                <Label>Send to</Label>
                <Select value={site} onValueChange={setSite}>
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
                <p className="text-[13px] text-muted-foreground">{num(reach)} employees</p>
              </div>
              <div className="grid gap-1.5">
                <Label>Deadline</Label>
                <DateField value={deadline} onChange={setDeadline} min={day(0)} />
              </div>
              <label className="flex cursor-pointer items-center justify-between gap-4 text-sm font-medium">
                Answers Need Approval
                <Switch checked={approval} onCheckedChange={setApproval} />
              </label>
            </div>
          </Panel>
          <Panel title="Questions" flush>
            <ol className="px-3 py-2">
              {questions.map((q, i) => (
                <li key={q.id}>
                  <button
                    type="button"
                    onClick={() => {
                      setActive(i);
                      document
                        .getElementById(`question-${i}`)
                        ?.scrollIntoView({ block: "center", behavior: "smooth" });
                    }}
                    className={cn(
                      "flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm transition-colors",
                      active === i
                        ? "bg-muted text-foreground"
                        : "text-muted-foreground hover:bg-muted/60",
                    )}
                  >
                    <span className="w-4 shrink-0 tabular">{i + 1}</span>
                    <span className="truncate">{q.text || "Untitled question"}</span>
                  </button>
                </li>
              ))}
            </ol>
          </Panel>
        </aside>
      </div>
    </>
  );
}

function QuestionCard({
  n,
  q,
  active,
  first,
  last,
  only,
  onFocus,
  onChange,
  onMove,
  onCopy,
  onRemove,
}: {
  n: number;
  q: FormQuestion;
  active: boolean;
  first: boolean;
  last: boolean;
  only: boolean;
  onFocus: () => void;
  onChange: (p: Partial<FormQuestion>) => void;
  onMove: (d: -1 | 1) => void;
  onCopy: () => void;
  onRemove: () => void;
}) {
  const options = q.options ?? [];
  return (
    <section
      id={`question-${n - 1}`}
      onFocusCapture={onFocus}
      onClick={onFocus}
      className={cn(
        "scroll-mt-28 rounded-2xl border bg-card shadow-[0_1px_3px_rgba(58,18,54,0.05)] transition-colors",
        active ? "border-primary/45 ring-1 ring-primary/15" : "border-border/70",
      )}
    >
      <div className="px-6 pt-5">
        <div className="flex flex-wrap items-center gap-3">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-muted text-[13px] font-semibold tabular">
            {n}
          </span>
          <Input
            value={q.text}
            onChange={(e) => onChange({ text: e.target.value })}
            placeholder="Question"
            aria-label={`Question ${n}`}
            className="h-10 min-w-0 flex-1 font-medium"
          />
          <Select
            value={q.type}
            onValueChange={(v) => {
              const t = v as QuestionType;
              onChange({
                type: t,
                options: CHOICE(t) ? (options.length ? options : ["", ""]) : undefined,
              });
            }}
          >
            <SelectTrigger className="h-10 w-48" aria-label="Answer type">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {TYPES.map((t) => {
                const Icon = TYPE_ICON[t];
                return (
                  <SelectItem key={t} value={t}>
                    <span className="flex items-center gap-2">
                      <Icon className="h-4 w-4 text-muted-foreground" />
                      {TYPE_LABEL[t]}
                    </span>
                  </SelectItem>
                );
              })}
            </SelectContent>
          </Select>
        </div>

        <div className="pt-4 pb-5 pl-10">
          {CHOICE(q.type) ? (
            <ul className="space-y-1">
              {options.map((o, i) => (
                <li key={i} className="group flex items-center gap-3">
                  {q.type === "option" ? (
                    <Circle className="h-4 w-4 shrink-0 text-muted-foreground/70" />
                  ) : (
                    <Square className="h-4 w-4 shrink-0 text-muted-foreground/70" />
                  )}
                  <input
                    value={o}
                    placeholder={`Option ${i + 1}`}
                    aria-label={`Option ${i + 1}`}
                    onChange={(e) =>
                      onChange({ options: options.map((x, j) => (j === i ? e.target.value : x)) })
                    }
                    className="h-9 min-w-0 flex-1 border-0 border-b border-transparent bg-transparent text-sm outline-none transition-colors placeholder:text-muted-foreground/60 hover:border-border focus:border-primary"
                  />
                  {options.length > 2 ? (
                    <button
                      type="button"
                      aria-label={`Remove option ${i + 1}`}
                      onClick={() => onChange({ options: options.filter((_, j) => j !== i) })}
                      className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100 hover:bg-muted focus:opacity-100"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  ) : null}
                </li>
              ))}
              <li>
                <button
                  type="button"
                  onClick={() => onChange({ options: [...options, ""] })}
                  className="mt-1 flex cursor-pointer items-center gap-3 text-sm font-medium text-primary hover:underline"
                >
                  <Plus className="h-4 w-4" /> Add Option
                </button>
              </li>
            </ul>
          ) : q.type === "scale" ? (
            <div className="max-w-md">
              <div className="flex justify-between">
                {[1, 2, 3, 4, 5].map((v) => (
                  <span
                    key={v}
                    className="flex h-9 w-9 items-center justify-center rounded-full border text-sm text-muted-foreground tabular"
                  >
                    {v}
                  </span>
                ))}
              </div>
              <div className="mt-1.5 flex justify-between text-[13px] text-muted-foreground">
                <span>Not at all</span>
                <span>Very much</span>
              </div>
            </div>
          ) : (
            <div
              className={cn(
                "flex items-center gap-2 border-b border-dashed pb-2 text-sm text-muted-foreground/80",
                q.type === "long" ? "w-full" : "w-1/2 min-w-48",
              )}
            >
              {q.type === "date" ? <Calendar className="h-4 w-4" /> : null}
              {q.type === "text"
                ? "Short answer"
                : q.type === "long"
                  ? "Longer answer"
                  : q.type === "number"
                    ? "Number"
                    : "Date"}
            </div>
          )}
        </div>
      </div>

      <div className="flex items-center gap-1 border-t px-4 py-2.5">
        <label className="mr-auto flex cursor-pointer items-center gap-2 pl-2 text-[14px]">
          <Switch checked={q.required} onCheckedChange={(v) => onChange({ required: v })} />
          Required
        </label>
        <IconBtn label="Move up" disabled={first} onClick={() => onMove(-1)}>
          <ArrowUp className="h-4 w-4" />
        </IconBtn>
        <IconBtn label="Move down" disabled={last} onClick={() => onMove(1)}>
          <ArrowDown className="h-4 w-4" />
        </IconBtn>
        <IconBtn label="Duplicate" onClick={onCopy}>
          <Copy className="h-4 w-4" />
        </IconBtn>
        <IconBtn label="Delete question" disabled={only} onClick={onRemove}>
          <Trash2 className="h-4 w-4" />
        </IconBtn>
      </div>
    </section>
  );
}

function IconBtn({
  label,
  disabled,
  onClick,
  children,
}: {
  label: string;
  disabled?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      className={cn(
        "flex h-8 w-8 cursor-pointer items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground",
        disabled && "pointer-events-none opacity-35",
      )}
    >
      {children}
    </button>
  );
}

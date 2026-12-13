import { useMemo, useState } from "react";
import { SheetActions } from "@/components/app/sheet-actions";
import {
  ArrowDown,
  ArrowUp,
  ChevronRight,
  Loader2,
  MoreHorizontal,
  Plus,
  Trash2,
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useApi, useMutation } from "@/lib/use-api";
import {
  APPROVER_KINDS,
  REQUEST_TYPES,
  autoText,
  conditionText,
  deleteApprovalRule,
  listApprovalRules,
  resolveChain,
  saveApprovalRule,
  setApprovalRuleActive,
  stepLabel,
  type ApprovalRule,
  type ApprovalRuleInput,
  type ApproverKind,
  type AutoKind,
  type ConditionKind,
  type RequestType,
} from "@/lib/api/settings-workflow";
import { fmtDate, idr, num } from "@/lib/format";
import { entities, entityById, positionById } from "@/mocks/data/company";
import { employeeById, employees } from "@/mocks/data/employees";
import { LoadingBlock, Panel } from "@/components/app/page";
import { StatusBadge } from "@/components/app/status-badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { SettingsHeader } from "@/components/settings/nav";
import { ConfirmDialog, EmployeePicker, Field, attempt } from "@/components/settings/shared";
import { cn } from "@/lib/utils";
import { titleCase, titleNode } from "@/lib/title-case";

const GROUPS: { label: string; types: RequestType[] }[] = [
  { label: "Time", types: ["Time off", "Overtime", "Attendance correction", "Change shift"] },
  { label: "Finance", types: ["Reimbursement", "Cash advance", "Loan"] },
  {
    label: "Employee",
    types: ["Employee data change", "Transfer", "Resignation", "Manpower planning"],
  },
  { label: "Payroll", types: ["Payroll"] },
];

const UNIT: Record<RequestType, "amount" | "hours" | "days" | null> = {
  "Time off": "days",
  Overtime: "hours",
  "Attendance correction": null,
  "Change shift": null,
  Reimbursement: "amount",
  "Cash advance": "amount",
  Loan: "amount",
  "Employee data change": null,
  Transfer: null,
  Resignation: null,
  Payroll: null,
  "Manpower planning": null,
};

/** A sample requester per type, for the chain preview. */
function sampleRequester(type: RequestType) {
  const pos =
    type === "Overtime" || type === "Change shift" || type === "Attendance correction"
      ? "pos-operator"
      : type === "Reimbursement" || type === "Cash advance"
        ? "pos-sales-exec"
        : type === "Payroll"
          ? "pos-payroll-spv"
          : "pos-qc";
  return (
    employees.find(
      (e) =>
        e.active && e.positionId === pos && (pos !== "pos-operator" || e.branchId === "br-cikupa"),
    ) ?? employees[10]!
  );
}

export function ApprovalRulesPage() {
  const { data, loading } = useApi(listApprovalRules, []);
  const [type, setType] = useState<RequestType>("Overtime");
  const [editing, setEditing] = useState<ApprovalRule | "new" | null>(null);
  const [deleting, setDeleting] = useState<ApprovalRule | null>(null);
  const toggle = useMutation(setApprovalRuleActive);
  const del = useMutation(deleteApprovalRule);
  const rules = (data ?? []).filter((r) => r.requestType === type);
  const counts = useMemo(() => {
    const m = new Map<string, number>();
    for (const r of data ?? []) m.set(r.requestType, (m.get(r.requestType) ?? 0) + 1);
    return m;
  }, [data]);

  return (
    <div>
      <SettingsHeader
        title="Approval rules"
        description="Who approves each request type, in what order. The most specific matching rule wins."
        actions={
          <Button onClick={() => setEditing("new")}>
            <Plus /> Add rule
          </Button>
        }
      />
      {loading && !data ? (
        <LoadingBlock />
      ) : (
        <div className="grid gap-6 lg:grid-cols-[12rem_minmax(0,1fr)]">
          <nav aria-label="Request types">
            <div className="flex gap-1 overflow-x-auto pb-1 lg:block lg:space-y-4 lg:pb-0">
              {GROUPS.map((g) => (
                <div key={g.label} className="flex shrink-0 gap-1 lg:block">
                  <p className="hidden px-2.5 pb-1 text-xs font-medium text-muted-foreground lg:block">
                    {g.label}
                  </p>
                  {g.types.map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setType(t)}
                      className={cn(
                        "flex h-8 w-full shrink-0 cursor-pointer items-center justify-between gap-3 whitespace-nowrap rounded-lg px-2.5 text-left text-sm transition-colors",
                        type === t
                          ? "bg-card font-medium text-foreground shadow-sm ring-1 ring-border"
                          : "text-muted-foreground hover:bg-card/70 hover:text-foreground",
                      )}
                    >
                      {titleCase(t)}
                      <span className="text-xs text-muted-foreground tabular">
                        {counts.get(t) ?? 0}
                      </span>
                    </button>
                  ))}
                </div>
              ))}
            </div>
          </nav>
          <div className="grid content-start gap-5">
            {rules.map((r) => (
              <RuleCard
                key={r.id}
                rule={r}
                onEdit={() => setEditing(r)}
                onDelete={() => setDeleting(r)}
                onToggle={(v) =>
                  void attempt(() => toggle.run(r.id, v), v ? "Rule activated" : "Rule paused")
                }
              />
            ))}
            <button
              type="button"
              onClick={() => setEditing("new")}
              className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed py-4 text-sm font-medium text-muted-foreground hover:border-primary/40 hover:text-primary"
            >
              <Plus className="h-4 w-4" /> Add Another {titleCase(type)} Rule
            </button>
          </div>
        </div>
      )}
      <RuleSheet target={editing} defaultType={type} onClose={() => setEditing(null)} />
      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(null)}
        title={`Delete "${deleting?.name}"?`}
        description="New requests that matched this rule will follow the remaining rules for this request type."
        confirmLabel="Delete rule"
        onConfirm={() => attempt(() => del.run(deleting!.id), "Approval rule deleted")}
      />
    </div>
  );
}

function ChainPreview({ steps, type }: { steps: ApprovalRule["steps"]; type: RequestType }) {
  const requester = sampleRequester(type);
  const chain = resolveChain(steps, requester.id);
  return (
    <ol
      className="flex flex-wrap items-center gap-1.5"
      aria-label={`Approval chain for a request from ${requester.fullName}`}
    >
      {chain.map((c, i) => {
        const p = employeeById(c.approverId);
        return (
          <li key={c.step.id} className="flex items-center gap-1.5">
            {i > 0 ? <ChevronRight className="h-4 w-4 text-muted-foreground" /> : null}
            <span
              className={cn(
                "flex h-8 items-center gap-2 rounded-lg border bg-card pl-1.5 pr-3 text-[14px]",
                c.skipped && "opacity-50",
              )}
              title={p ? `${p.fullName}, for a request from ${requester.fullName}` : undefined}
            >
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-muted text-[12px] font-semibold text-muted-foreground">
                {i + 1}
              </span>
              <span className="font-medium">{stepLabel(c.step)}</span>
              <span className="text-muted-foreground">
                {c.skipped ? "skipped" : (p?.fullName ?? "Not resolved")}
              </span>
            </span>
          </li>
        );
      })}
    </ol>
  );
}

function RuleCard({
  rule: r,
  onEdit,
  onDelete,
  onToggle,
}: {
  rule: ApprovalRule;
  onEdit: () => void;
  onDelete: () => void;
  onToggle: (v: boolean) => void;
}) {
  const auto = autoText(r);
  return (
    <Panel bodyClassName="p-0" className={cn(!r.active && "opacity-75")}>
      <div className="flex flex-wrap items-start justify-between gap-3 px-6 pt-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-[16px] font-semibold">{titleCase(r.name)}</h3>
            {!r.active ? <StatusBadge tone="neutral">Paused</StatusBadge> : null}
          </div>
          <p
            className="mt-0.5 text-[14px] text-muted-foreground"
            title={`Updated ${fmtDate(r.updatedAt)} by ${employeeById(r.updatedById)?.fullName}`}
          >
            {conditionText(r)},{" "}
            {r.entityIds === "all"
              ? "all companies"
              : r.entityIds.map((id) => entities.find((e) => e.id === id)?.code).join(", ")}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Switch checked={r.active} onCheckedChange={onToggle} aria-label={`${r.name} active`} />
          <Button variant="outline" size="sm" onClick={onEdit}>
            Edit
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8"
                aria-label={`More actions for ${r.name}`}
              >
                <MoreHorizontal />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem className="text-danger focus:text-danger" onSelect={onDelete}>
                <Trash2 /> Delete rule
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
      <div className="space-y-3 px-6 pb-4 pt-3">
        <ChainPreview steps={r.steps} type={r.requestType} />
        <p className="text-[14px] text-muted-foreground">
          {[
            auto,
            `Escalates after ${r.escalateAfterDays} day${r.escalateAfterDays > 1 ? "s" : ""}`,
            r.skipDuplicateApprover ? "Same approver twice approves once" : null,
            r.allowDelegation ? "Delegation allowed" : "No delegation",
          ]
            .filter(Boolean)
            .join(". ")}
          .
        </p>
      </div>
    </Panel>
  );
}

let localStep = 0;
const blankStep = (kind: ApproverKind = "direct-manager") => ({
  id: `new-${++localStep}`,
  kind,
  personId: null as string | null,
});

function RuleSheet({
  target,
  defaultType,
  onClose,
}: {
  target: ApprovalRule | "new" | null;
  defaultType: RequestType;
  onClose: () => void;
}) {
  const [form, setForm] = useState<ApprovalRuleInput | null>(null);
  const [seen, setSeen] = useState<string | null>(null);
  const [touched, setTouched] = useState(false);
  const key = target === null ? null : target === "new" ? `new-${defaultType}` : target.id;
  if (key !== seen) {
    setSeen(key);
    setTouched(false);
    if (target === "new") {
      setForm({
        requestType: defaultType,
        name: "",
        entityIds: "all",
        condition: { kind: "always", value: 0 },
        steps: [blankStep("direct-manager"), blankStep("hr")],
        autoApprove: { enabled: false, kind: "no-response", value: 3 },
        escalateAfterDays: 2,
        skipDuplicateApprover: true,
        allowDelegation: true,
        active: true,
      });
    } else if (target) {
      const { updatedAt: _u, updatedById: _b, ...rest } = target;
      setForm(structuredClone(rest));
    }
  }
  const save = useMutation(saveApprovalRule);
  if (!form) return null;
  const set = <K extends keyof ApprovalRuleInput>(k: K, v: ApprovalRuleInput[K]) =>
    setForm((f) => (f ? { ...f, [k]: v } : f));
  const unit = UNIT[form.requestType];
  const condKinds: { v: ConditionKind; l: string }[] = [
    { v: "always", l: "Every request" },
    ...(unit === "amount" ? [{ v: "amount-above" as const, l: "Amount above" }] : []),
    ...(unit === "hours" ? [{ v: "hours-above" as const, l: "Duration above (hours)" }] : []),
    ...(unit === "days" ? [{ v: "days-above" as const, l: "Duration above (days)" }] : []),
  ];
  const autoKinds: { v: AutoKind; l: string }[] = [
    ...(unit === "amount" ? [{ v: "amount-up-to" as const, l: "Amount up to" }] : []),
    ...(unit === "hours" ? [{ v: "hours-up-to" as const, l: "Duration up to (hours)" }] : []),
    ...(unit === "days" ? [{ v: "days-up-to" as const, l: "Duration up to (days)" }] : []),
    { v: "no-response", l: "No response after (days)" },
  ];
  const errs = {
    name: form.name.trim().length < 3 ? "Enter a rule name." : null,
    steps: !form.steps.length
      ? "Add at least one approval layer."
      : form.steps.some((s) => s.kind === "specific" && !s.personId)
        ? "Choose a person for each specific-person layer."
        : null,
    ent: form.entityIds !== "all" && !form.entityIds.length ? "Choose at least one company." : null,
  };
  const moveStep = (i: number, d: -1 | 1) => {
    const steps = [...form.steps];
    const [s] = steps.splice(i, 1);
    steps.splice(i + d, 0, s!);
    set("steps", steps);
  };

  return (
    <Sheet open={target !== null} onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="flex w-full flex-col gap-0 p-0 sm:max-w-xl">
        <SheetHeader className="border-b px-6 py-4">
          <SheetTitle>{target === "new" ? "Add approval rule" : "Edit approval rule"}</SheetTitle>
          <SheetDescription>
            Layers are approved in order. A request is rejected as soon as any layer rejects it.
          </SheetDescription>
        </SheetHeader>
        <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5">
          <div className="grid gap-5 sm:grid-cols-2">
            <Field label="Request type">
              <Select
                value={form.requestType}
                disabled={target !== "new"}
                onValueChange={(v) =>
                  setForm((f) =>
                    f
                      ? {
                          ...f,
                          requestType: v as RequestType,
                          condition: { kind: "always", value: 0 },
                          autoApprove: { ...f.autoApprove, kind: "no-response" },
                        }
                      : f,
                  )
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="max-h-72">
                  {REQUEST_TYPES.map((t) => (
                    <SelectItem key={t} value={t}>
                      {t}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Field label="Rule name" htmlFor="rule-name" error={touched ? errs.name : null}>
              <Input
                id="rule-name"
                value={form.name}
                onChange={(e) => set("name", e.target.value)}
                placeholder={`${form.requestType}, factory sites`}
              />
            </Field>
          </div>

          <div className="grid gap-5 sm:grid-cols-2">
            <Field label="Applies when">
              <Select
                value={form.condition.kind}
                onValueChange={(v) =>
                  set("condition", {
                    kind: v as ConditionKind,
                    value: form.condition.value || (unit === "amount" ? 2_000_000 : 3),
                  })
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {condKinds.map((c) => (
                    <SelectItem key={c.v} value={c.v}>
                      {c.l}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            {form.condition.kind !== "always" ? (
              <Field
                label="Threshold"
                htmlFor="rule-th"
                hint={unit === "amount" ? idr(form.condition.value) : undefined}
              >
                <Input
                  id="rule-th"
                  type="number"
                  min={0}
                  value={form.condition.value}
                  onChange={(e) =>
                    set("condition", { ...form.condition, value: Number(e.target.value) })
                  }
                />
              </Field>
            ) : null}
          </div>

          <Field label="Companies" error={touched ? errs.ent : null}>
            <div className="grid gap-1.5 rounded-lg border p-3 sm:grid-cols-2">
              <label className="flex cursor-pointer items-center gap-2 text-sm sm:col-span-2">
                <Checkbox
                  checked={form.entityIds === "all"}
                  onCheckedChange={(v) => set("entityIds", v ? "all" : [])}
                />{" "}
                All Companies
              </label>
              {form.entityIds !== "all"
                ? entities.map((e) => (
                    <label key={e.id} className="flex cursor-pointer items-center gap-2 text-sm">
                      <Checkbox
                        checked={(form.entityIds as string[]).includes(e.id)}
                        onCheckedChange={(v) =>
                          set(
                            "entityIds",
                            v
                              ? [...(form.entityIds as string[]), e.id]
                              : (form.entityIds as string[]).filter((x) => x !== e.id),
                          )
                        }
                      />
                      {e.legalName}
                    </label>
                  ))
                : null}
            </div>
          </Field>

          <div>
            <div className="mb-2 flex items-center justify-between">
              <h3 className="text-sm font-semibold">Approval Layers</h3>
              <Button
                variant="outline"
                size="sm"
                disabled={form.steps.length >= 5}
                onClick={() => set("steps", [...form.steps, blankStep("hr")])}
              >
                <Plus /> Add layer
              </Button>
            </div>
            <ol className="grid gap-2">
              {form.steps.map((s, i) => (
                <li
                  key={s.id}
                  className="flex flex-wrap items-center gap-2 rounded-lg border bg-muted/20 p-2.5"
                >
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-secondary text-xs font-semibold text-plum">
                    {i + 1}
                  </span>
                  <Select
                    value={s.kind}
                    onValueChange={(v) =>
                      set(
                        "steps",
                        form.steps.map((x) =>
                          x.id === s.id
                            ? {
                                ...x,
                                kind: v as ApproverKind,
                                personId: v === "specific" ? x.personId : null,
                              }
                            : x,
                        ),
                      )
                    }
                  >
                    <SelectTrigger className="h-9 w-48 bg-background">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {APPROVER_KINDS.map((k) => (
                        <SelectItem key={k.key} value={k.key}>
                          {titleNode(k.label)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {s.kind === "specific" ? (
                    <div className="min-w-[12rem] flex-1">
                      <EmployeePicker
                        value={s.personId}
                        onChange={(id) =>
                          set(
                            "steps",
                            form.steps.map((x) => (x.id === s.id ? { ...x, personId: id } : x)),
                          )
                        }
                        placeholder="Choose approver"
                        invalid={touched && !s.personId}
                      />
                    </div>
                  ) : (
                    <span className="min-w-0 flex-1 text-xs text-muted-foreground">
                      {APPROVER_KINDS.find((k) => k.key === s.kind)?.description}
                    </span>
                  )}
                  <div className="ml-auto flex">
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8"
                      aria-label="Move up"
                      disabled={i === 0}
                      onClick={() => moveStep(i, -1)}
                    >
                      <ArrowUp />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8"
                      aria-label="Move down"
                      disabled={i === form.steps.length - 1}
                      onClick={() => moveStep(i, 1)}
                    >
                      <ArrowDown />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8"
                      aria-label="Remove layer"
                      onClick={() =>
                        set(
                          "steps",
                          form.steps.filter((x) => x.id !== s.id),
                        )
                      }
                    >
                      <Trash2 />
                    </Button>
                  </div>
                </li>
              ))}
            </ol>
            {touched && errs.steps ? (
              <p className="mt-1.5 text-xs text-danger">{errs.steps}</p>
            ) : null}
            {form.steps.length ? (
              <div className="mt-3 rounded-lg border border-dashed p-3">
                <p className="mb-2 text-xs text-muted-foreground">
                  Preview for {sampleRequester(form.requestType).fullName},{" "}
                  {positionById(sampleRequester(form.requestType).positionId)?.name} at{" "}
                  {entityById(sampleRequester(form.requestType).entityId)?.legalName}
                </p>
                <ChainPreview steps={form.steps} type={form.requestType} />
              </div>
            ) : null}
          </div>

          <div className="rounded-lg border p-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="text-sm font-medium">Auto-approve</div>
                <div className="text-xs text-muted-foreground">
                  Skip the layers when the request meets this condition. It is still logged.
                </div>
              </div>
              <Switch
                checked={form.autoApprove.enabled}
                onCheckedChange={(v) =>
                  set("autoApprove", {
                    ...form.autoApprove,
                    enabled: v,
                    kind: autoKinds.some((k) => k.v === form.autoApprove.kind)
                      ? form.autoApprove.kind
                      : autoKinds[0]!.v,
                  })
                }
                aria-label="Auto-approve"
              />
            </div>
            {form.autoApprove.enabled ? (
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <Select
                  value={form.autoApprove.kind}
                  onValueChange={(v) =>
                    set("autoApprove", { ...form.autoApprove, kind: v as AutoKind })
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {autoKinds.map((k) => (
                      <SelectItem key={k.v} value={k.v}>
                        {k.l}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Input
                  type="number"
                  min={0}
                  step={form.autoApprove.kind === "days-up-to" ? 0.5 : 1}
                  value={form.autoApprove.value}
                  onChange={(e) =>
                    set("autoApprove", { ...form.autoApprove, value: Number(e.target.value) })
                  }
                  aria-label="Auto-approve limit"
                />
              </div>
            ) : null}
          </div>

          <div className="grid gap-3">
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="text-sm font-medium">Escalate after</div>
                <div className="text-xs text-muted-foreground">
                  Reminds the approver, then notifies the next layer and HR.
                </div>
              </div>
              <Select
                value={String(form.escalateAfterDays)}
                onValueChange={(v) => set("escalateAfterDays", Number(v))}
              >
                <SelectTrigger className="h-9 w-32">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {[1, 2, 3, 5, 7].map((d) => (
                    <SelectItem key={d} value={String(d)}>
                      {num(d)} day{d > 1 ? "s" : ""}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <label className="flex cursor-pointer items-center gap-2 text-sm">
              <Checkbox
                checked={form.skipDuplicateApprover}
                onCheckedChange={(v) => set("skipDuplicateApprover", v === true)}
              />
              When the same person appears twice, they approve once
            </label>
            <label className="flex cursor-pointer items-center gap-2 text-sm">
              <Checkbox
                checked={form.allowDelegation}
                onCheckedChange={(v) => set("allowDelegation", v === true)}
              />
              Approvers on leave can delegate to a colleague
            </label>
          </div>
        </div>
        <SheetActions>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            disabled={save.pending}
            onClick={async () => {
              setTouched(true);
              if (errs.name || errs.steps || errs.ent) return;
              if (
                await attempt(
                  () => save.run(form),
                  target === "new" ? "Approval rule added" : "Approval rule saved",
                )
              )
                onClose();
            }}
          >
            {save.pending ? <Loader2 className="animate-spin" /> : null}{" "}
            {target === "new" ? "Add rule" : "Save rule"}
          </Button>
        </SheetActions>
      </SheetContent>
    </Sheet>
  );
}

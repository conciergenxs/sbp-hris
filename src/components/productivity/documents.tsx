/**
 * Document templates (Talenta's Productivity › Document templates): letter
 * templates with shortcodes and automatic numbering. A template opens on its
 * own page with the letter on an A4 sheet; the editor writes on that sheet;
 * generating makes one numbered PDF per employee, filed in their documents.
 */
import { useMemo, useRef, useState, type ReactNode } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { Check, FileText, Search } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { DataTable, type Column } from "@/components/app/data-table";
import { PageHeader, Panel, Segmented } from "@/components/app/page";
import { EmployeeCell, PersonAvatar } from "@/components/app/person";
import { EmployeePicker, useVisibleEmployees } from "@/components/time/shared";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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
import { useApi, useMutation } from "@/lib/use-api";
import { useSession } from "@/lib/session";
import {
  formatDocNumber,
  generateDocuments,
  getDocTemplate,
  listDocTemplates,
  recentGenerated,
  renderTemplate,
  saveDocTemplate,
  SHORTCODES,
  shortcodeValues,
  type DocTemplate,
  type TemplateCategory,
} from "@/lib/api/productivity";
import { employeeById, type Employee } from "@/mocks/data/employees";
import { entityById, positionById } from "@/mocks/data/company";
import { fmtDate, fmtRelative, num } from "@/lib/format";
import { titleNode } from "@/lib/title-case";

const CATEGORIES: TemplateCategory[] = ["Employee", "Overtime request", "Employee transfer"];
const FILE_CATEGORIES: DocTemplate["fileCategory"][] = ["Certificate", "Decree (SK)", "Other"];
const RESET_LABEL: Record<DocTemplate["reset"], string> = {
  never: "Never",
  month: "Every month",
  year: "Every year",
};

// ── The letter on paper ──────────────────────────────────────────────────

/**
 * A4 sheet with the company letterhead. The first line of the body is the
 * title (centred, underlined); a "No." line right after it is the number.
 */
export function Letter({
  text,
  entityId,
  className,
  children,
}: {
  text?: string;
  entityId: string;
  className?: string;
  /** Replaces the body, for the editor. */
  children?: ReactNode;
}) {
  const ent = entityById(entityId);
  const lines = (text ?? "").split("\n");
  const title = lines[0] ?? "";
  const hasNo = /^No\.?\s/i.test(lines[1] ?? "");
  const rest = lines
    .slice(hasNo ? 2 : 1)
    .join("\n")
    .replace(/^\n+/, "");
  return (
    <div
      className={cn(
        "mx-auto aspect-[1/1.414] w-full max-w-[640px] rounded-sm bg-white px-[8%] py-[7%] text-[#231a21] shadow-[0_1px_2px_rgba(42,13,39,0.08),0_12px_32px_-12px_rgba(42,13,39,0.28)]",
        className,
      )}
    >
      <div className="flex items-center gap-4 border-b-2 border-[#652761] pb-3">
        <img src="/brand/sbp-logo.png" alt="" className="h-8 shrink-0" />
        <div className="min-w-0 text-right text-[10px] leading-snug text-[#6b5b66] ml-auto">
          <p className="text-[11px] font-semibold text-[#231a21]">{ent?.legalName}</p>
          <p className="truncate">{ent?.address}</p>
        </div>
      </div>
      {children ?? (
        <div className="pt-6 text-[12.5px] leading-[1.7]">
          <p className="text-center text-[13px] font-bold tracking-wide underline underline-offset-4">
            {title}
          </p>
          {hasNo ? <p className="mt-1 text-center">{lines[1]}</p> : null}
          <div className="mt-6 whitespace-pre-wrap">{rest}</div>
        </div>
      )}
    </div>
  );
}

// ── Index ────────────────────────────────────────────────────────────────

export function DocumentTemplatesView() {
  const navigate = useNavigate();
  const { data, loading } = useApi(listDocTemplates, []);
  const [generating, setGenerating] = useState<DocTemplate | null>(null);
  const open = (t: DocTemplate) =>
    navigate({ to: "/document-templates/$templateId", params: { templateId: t.id } });

  const columns: Column<DocTemplate>[] = [
    {
      key: "name",
      header: "Template",
      cell: (t) => (
        <span className="flex min-w-0 items-center gap-3">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#f6e6f0] text-primary">
            <FileText className="h-4 w-4" />
          </span>
          <span className="truncate font-medium">{t.name}</span>
        </span>
      ),
      sort: (t) => t.name,
      csv: (t) => t.name,
      maxWidth: 320,
    },
    {
      key: "category",
      header: "Category",
      cell: (t) => <span className="text-muted-foreground">{t.category}</span>,
      sort: (t) => t.category,
      hideOnMobile: true,
    },
    {
      key: "number",
      header: "Next number",
      cell: (t) => <span className="tabular">{formatDocNumber(t.numberFormat, t.nextNumber)}</span>,
      hideOnMobile: true,
    },
    {
      key: "generated",
      header: "Letters made",
      cell: (t) => <span className="tabular">{num(t.generated)}</span>,
      sort: (t) => t.generated,
      align: "right",
    },
    {
      key: "updated",
      header: "Last edited",
      cell: (t) => <span className="text-muted-foreground">{fmtDate(t.updatedAt)}</span>,
      sort: (t) => t.updatedAt,
      align: "right",
      hideOnMobile: true,
    },
    {
      key: "actions",
      header: "",
      align: "right",
      cell: (t) => (
        <Button
          size="sm"
          variant="outline"
          className="h-7"
          onClick={(e) => {
            e.stopPropagation();
            setGenerating(t);
          }}
        >
          Generate
        </Button>
      ),
    },
  ];

  return (
    <>
      <Panel flush>
        <DataTable
          rows={data}
          loading={loading}
          columns={columns}
          rowKey={(t) => t.id}
          searchText={(t) => `${t.name} ${t.description}`}
          searchPlaceholder="Search templates"
          filters={[
            {
              key: "category",
              label: "Categories",
              options: CATEGORIES.map((c) => ({ value: c, label: c })),
              match: (t, v) => t.category === v,
            },
          ]}
          initialSort={{ key: "generated", dir: "desc" }}
          onRowClick={open}
        />
      </Panel>
      <GenerateDialog template={generating} onClose={() => setGenerating(null)} />
    </>
  );
}

// ── Template page ────────────────────────────────────────────────────────

function useSampleEmployee(): Employee {
  const s = useSession();
  const visible = useVisibleEmployees();
  return visible.find((e) => e.levelId === "lv-7") ?? s.employee;
}

export function TemplateDetail({ templateId }: { templateId: string }) {
  const navigate = useNavigate();
  const t = useApi(() => getDocTemplate(templateId), [templateId]).data;
  const recent = useApi(() => recentGenerated(templateId), [templateId]).data;
  const visible = useVisibleEmployees();
  const fallback = useSampleEmployee();
  const [sampleId, setSampleId] = useState("");
  const [generating, setGenerating] = useState(false);
  const sample = employeeById(sampleId) ?? fallback;
  if (!t) return null;

  return (
    <>
      <PageHeader
        title={t.name}
        description={t.description}
        breadcrumb={[{ label: "Document templates", to: "/document-templates" }, { label: t.name }]}
        actions={
          <>
            <Button
              variant="outline"
              onClick={() =>
                navigate({
                  to: "/document-templates/$templateId/edit",
                  params: { templateId: t.id },
                })
              }
            >
              Edit template
            </Button>
            <Button onClick={() => setGenerating(true)}>Generate letters</Button>
          </>
        }
      />

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0 rounded-2xl bg-[#efe8ec] px-6 py-6 sm:px-10">
          <div className="mx-auto mb-4 flex max-w-[640px] flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-muted-foreground">Preview with</p>
            <div className="w-80">
              <EmployeePicker value={sample.id} onChange={setSampleId} options={visible} />
            </div>
          </div>
          <Letter
            entityId={sample.entityId}
            text={renderTemplate(
              t.body,
              shortcodeValues(sample, formatDocNumber(t.numberFormat, t.nextNumber)),
            )}
          />
        </div>

        <aside className="space-y-5 lg:sticky lg:top-24">
          <Panel title="Details" flush>
            <dl className="divide-y px-6 text-sm">
              <Fact label="Category" value={t.category} />
              <Fact
                label="Next number"
                value={formatDocNumber(t.numberFormat, t.nextNumber)}
                stack
              />
              <Fact label="Number resets" value={RESET_LABEL[t.reset]} />
              <Fact label="Filed in employee files as" value={t.fileCategory} />
              <Fact label="Letters made" value={num(t.generated)} />
              <Fact label="Last edited" value={fmtDate(t.updatedAt)} />
            </dl>
          </Panel>
          <Panel title="Recent letters" flush>
            {recent?.length ? (
              <ul className="divide-y px-3 py-1">
                {recent.map((g) => {
                  const e = employeeById(g.employeeId);
                  return (
                    <li key={g.id}>
                      <a
                        href={g.path}
                        target="_blank"
                        rel="noreferrer"
                        title="Open PDF"
                        className="flex items-center gap-3 rounded-lg px-3 py-3 text-sm transition-colors hover:bg-muted/60"
                      >
                        {e ? (
                          <PersonAvatar id={e.id} name={e.fullName} hue={e.avatarHue} size={28} />
                        ) : null}
                        <span className="min-w-0 flex-1">
                          <span className="flex items-baseline justify-between gap-3">
                            <span className="truncate font-medium">{e?.fullName}</span>
                            <span className="shrink-0 text-[13px] text-muted-foreground">
                              {fmtRelative(g.at)}
                            </span>
                          </span>
                          <span className="block truncate text-[13px] text-muted-foreground tabular">
                            {g.number}
                          </span>
                        </span>
                      </a>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="px-6 py-6 text-sm text-muted-foreground">No letters made yet.</p>
            )}
          </Panel>
        </aside>
      </div>
      <GenerateDialog template={generating ? t : null} onClose={() => setGenerating(false)} />
    </>
  );
}

function Fact({ label, value, stack }: { label: string; value: ReactNode; stack?: boolean }) {
  if (stack)
    return (
      <div className="py-3">
        <dt className="text-muted-foreground">{titleNode(label)}</dt>
        <dd className="mt-0.5 font-medium tabular">{value}</dd>
      </div>
    );
  return (
    <div className="flex items-center justify-between gap-4 py-3">
      <dt className="shrink-0 whitespace-nowrap text-muted-foreground">{titleNode(label)}</dt>
      <dd className="min-w-0 truncate text-right font-medium whitespace-nowrap tabular">{value}</dd>
    </div>
  );
}

// ── Generate ─────────────────────────────────────────────────────────────

function GenerateDialog({
  template: t,
  onClose,
}: {
  template: DocTemplate | null;
  onClose: () => void;
}) {
  const s = useSession();
  const visible = useVisibleEmployees();
  const [q, setQ] = useState("");
  const [ids, setIds] = useState<string[]>([]);
  const [done, setDone] = useState<{ employeeId: string; number: string; path: string }[] | null>(
    null,
  );
  const gen = useMutation(generateDocuments);

  const list = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return visible
      .filter(
        (e) =>
          !needle ||
          e.fullName.toLowerCase().includes(needle) ||
          e.employeeId.toLowerCase().includes(needle),
      )
      .slice(0, 80);
  }, [visible, q]);

  const close = () => {
    setIds([]);
    setQ("");
    setDone(null);
    onClose();
  };
  const toggle = (id: string) =>
    setIds((x) => (x.includes(id) ? x.filter((y) => y !== id) : [...x, id]));
  const first = employeeById(ids[0]);

  return (
    <Dialog open={!!t} onOpenChange={(o) => !o && close()}>
      <DialogContent className="max-h-[92vh] gap-0 overflow-hidden p-0 sm:max-w-5xl">
        <DialogHeader className="border-b px-6 py-4">
          <DialogTitle>{done ? "Letters ready" : `Generate ${t?.name.toLowerCase()}`}</DialogTitle>
          <DialogDescription>
            {done
              ? "Each letter is saved to the employee's files."
              : "Each employee gets their own numbered letter."}
          </DialogDescription>
        </DialogHeader>

        {done ? (
          <ul className="max-h-[60vh] divide-y overflow-y-auto px-6">
            {done.map((g) => (
              <li key={g.path} className="flex items-center gap-3 py-3 text-sm">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#e2f4ec] text-[#12805c]">
                  <Check className="h-4 w-4" />
                </span>
                <EmployeeCell
                  employeeId={g.employeeId}
                  size={28}
                  className="min-w-0 flex-1"
                  link={false}
                />
                <span className="text-[14px] text-muted-foreground tabular">{g.number}</span>
                <a
                  href={g.path}
                  target="_blank"
                  rel="noreferrer"
                  className="text-[14px] font-medium text-primary hover:underline"
                >
                  Open PDF
                </a>
              </li>
            ))}
          </ul>
        ) : (
          <div className="grid max-h-[70vh] md:grid-cols-[minmax(0,360px)_1fr]">
            <div className="flex min-h-0 flex-col border-r">
              <div className="border-b p-4">
                <div className="relative">
                  <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    value={q}
                    onChange={(e) => setQ(e.target.value)}
                    placeholder="Search employees"
                    className="pl-9"
                  />
                </div>
                <p className="mt-2 text-[13px] text-muted-foreground">
                  {ids.length ? `${num(ids.length)} selected` : "Pick one or more employees"}
                </p>
              </div>
              <ul className="min-h-0 flex-1 overflow-y-auto p-2">
                {list.map((e) => {
                  const on = ids.includes(e.id);
                  return (
                    <li key={e.id}>
                      <button
                        type="button"
                        onClick={() => toggle(e.id)}
                        className={cn(
                          "flex w-full cursor-pointer items-center gap-3 rounded-lg px-3 py-2 text-left text-sm transition-colors",
                          on ? "bg-[#fbeef6]" : "hover:bg-muted/60",
                        )}
                      >
                        <span
                          className={cn(
                            "flex h-4 w-4 shrink-0 items-center justify-center rounded border",
                            on
                              ? "border-primary bg-primary text-primary-foreground"
                              : "border-border",
                          )}
                        >
                          {on ? <Check className="h-3 w-3" /> : null}
                        </span>
                        <PersonAvatar id={e.id} name={e.fullName} hue={e.avatarHue} size={26} />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-medium">{e.fullName}</span>
                          <span className="block truncate text-[13px] text-muted-foreground">
                            {positionById(e.positionId)?.name}
                          </span>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
            <div className="min-h-0 overflow-y-auto bg-[#efe8ec] px-6 py-6">
              {t && first ? (
                <>
                  <p className="mb-3 text-center text-[13px] text-muted-foreground">
                    {ids.length > 1 ? `First of ${num(ids.length)} letters` : "Preview"}
                  </p>
                  <Letter
                    entityId={first.entityId}
                    className="max-w-[460px]"
                    text={renderTemplate(
                      t.body,
                      shortcodeValues(first, formatDocNumber(t.numberFormat, t.nextNumber)),
                    )}
                  />
                </>
              ) : (
                <div className="flex h-full min-h-72 items-center justify-center text-sm text-muted-foreground">
                  The letter shows here once you pick someone.
                </div>
              )}
            </div>
          </div>
        )}

        <DialogFooter className="border-t px-6 py-3">
          {done ? (
            <Button onClick={close}>Done</Button>
          ) : (
            <>
              <Button variant="outline" onClick={close}>
                Cancel
              </Button>
              <Button
                disabled={!ids.length || gen.pending}
                onClick={async () => {
                  if (!t) return;
                  const out = await gen.run(t.id, ids, s.employee.id);
                  setDone(out);
                  toast.success(
                    out.length === 1
                      ? `Letter saved to ${employeeById(out[0]!.employeeId)?.firstName}'s files`
                      : `${num(out.length)} letters saved to employee files`,
                  );
                }}
              >
                {ids.length > 1 ? `Generate ${num(ids.length)} letters` : "Generate letter"}
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ── Editor ───────────────────────────────────────────────────────────────

const NEW_BODY = `LETTER TITLE
No. [document_number]

The undersigned, [hr_manager], Human Capital Manager of [company_name], states that [employee_name] ([employee_id]) works as [job_position] at [branch].

Jakarta, [today_date]
[hr_manager]`;

export function TemplateEditor({ template }: { template?: DocTemplate }) {
  const navigate = useNavigate();
  const sample = useSampleEmployee();
  const [name, setName] = useState(template?.name ?? "");
  const [description, setDescription] = useState(template?.description ?? "");
  const [category, setCategory] = useState<TemplateCategory>(template?.category ?? "Employee");
  const [fileCategory, setFileCategory] = useState<DocTemplate["fileCategory"]>(
    template?.fileCategory ?? "Certificate",
  );
  const [numberFormat, setNumberFormat] = useState(
    template?.numberFormat ?? "[increment]/HC-SBP/[month_roman]/[year]",
  );
  const [reset, setReset] = useState<DocTemplate["reset"]>(template?.reset ?? "year");
  const [body, setBody] = useState(template?.body ?? NEW_BODY);
  const [mode, setMode] = useState<"write" | "preview">("write");
  const area = useRef<HTMLTextAreaElement>(null);
  const save = useMutation(saveDocTemplate);
  const nextNumber = template?.nextNumber ?? 1;
  const back = template
    ? { to: "/document-templates/$templateId", params: { templateId: template.id } }
    : { to: "/document-templates" };

  const groups = SHORTCODES.filter(
    (g) => !["Overtime request", "Employee transfer"].includes(g.group) || g.group === category,
  );

  const insert = (code: string) => {
    const tag = `[${code}]`;
    setMode("write");
    const el = area.current;
    if (!el) return setBody((b) => b + tag);
    const { selectionStart: a, selectionEnd: b } = el;
    setBody(body.slice(0, a) + tag + body.slice(b));
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(a + tag.length, a + tag.length);
    });
  };

  const submit = async () => {
    try {
      const t = await save.run({
        id: template?.id,
        name,
        description,
        category,
        numberFormat,
        reset,
        body,
        fileCategory,
      });
      toast.success(template ? "Template saved" : "Template created");
      navigate({
        to: "/document-templates/$templateId",
        params: { templateId: t.id },
      });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't save the template");
    }
  };

  return (
    <>
      <PageHeader
        title={template ? `Edit ${template.name.toLowerCase()}` : "New template"}
        breadcrumb={[
          { label: "Document templates", to: "/document-templates" },
          ...(template
            ? [
                {
                  label: template.name,
                  to: `/document-templates/${template.id}`,
                },
              ]
            : []),
          { label: template ? "Edit" : "New template" },
        ]}
        actions={
          <>
            <Button variant="outline" asChild>
              <Link {...back}>Cancel</Link>
            </Button>
            <Button onClick={submit} disabled={save.pending}>
              Save template
            </Button>
          </>
        }
      />

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0 rounded-2xl bg-[#efe8ec] px-6 py-6 sm:px-10">
          <div className="mx-auto mb-4 flex max-w-[640px] items-center justify-between gap-3">
            <Segmented
              variant="pill"
              value={mode}
              onChange={setMode}
              options={[
                { value: "write", label: "Write" },
                { value: "preview", label: "Preview" },
              ]}
            />
            <p className="text-[13px] text-muted-foreground">
              {mode === "write"
                ? "Use shortcodes for anything that changes per letter"
                : `With ${sample.fullName}'s data`}
            </p>
          </div>
          {mode === "write" ? (
            <Letter entityId={sample.entityId} className="aspect-auto min-h-[880px]">
              <textarea
                ref={area}
                value={body}
                onChange={(e) => setBody(e.target.value)}
                aria-label="Letter"
                spellCheck={false}
                className="mt-6 block min-h-[720px] w-full resize-none border-0 bg-transparent p-0 text-[12.5px] leading-[1.7] text-[#231a21] outline-none"
              />
            </Letter>
          ) : (
            <Letter
              entityId={sample.entityId}
              text={renderTemplate(
                body,
                shortcodeValues(sample, formatDocNumber(numberFormat, nextNumber)),
              )}
            />
          )}
        </div>

        <aside className="space-y-5 lg:sticky lg:top-24">
          <Panel title="Template">
            <div className="grid gap-4">
              <div className="grid gap-1.5">
                <Label htmlFor="tpl-name">Name</Label>
                <Input id="tpl-name" value={name} onChange={(e) => setName(e.target.value)} />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="tpl-desc">Description</Label>
                <Input
                  id="tpl-desc"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                />
              </div>
              <div className="grid gap-1.5">
                <Label>Category</Label>
                <Select value={category} onValueChange={(v) => setCategory(v as TemplateCategory)}>
                  <SelectTrigger>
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
              </div>
              <div className="grid gap-1.5">
                <Label>File in employee documents as</Label>
                <Select
                  value={fileCategory}
                  onValueChange={(v) => setFileCategory(v as DocTemplate["fileCategory"])}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {FILE_CATEGORIES.map((c) => (
                      <SelectItem key={c} value={c}>
                        {c}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
          </Panel>

          <Panel title="Document number">
            <div className="grid gap-4">
              <div className="grid gap-1.5">
                <Label htmlFor="tpl-number">Format</Label>
                <Input
                  id="tpl-number"
                  value={numberFormat}
                  onChange={(e) => setNumberFormat(e.target.value)}
                  className="font-mono text-[13px]"
                />
                <p className="text-[13px] text-muted-foreground">
                  Next:{" "}
                  <span className="text-foreground tabular">
                    {formatDocNumber(numberFormat, nextNumber)}
                  </span>
                </p>
              </div>
              <div className="grid gap-1.5">
                <Label>Numbering resets</Label>
                <Select value={reset} onValueChange={(v) => setReset(v as DocTemplate["reset"])}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {(Object.keys(RESET_LABEL) as DocTemplate["reset"][]).map((r) => (
                      <SelectItem key={r} value={r}>
                        {RESET_LABEL[r]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
          </Panel>

          <Panel title="Shortcodes" description="Click to insert at the cursor." flush>
            <div className="max-h-80 overflow-y-auto px-3 py-2">
              {groups.map((g) => (
                <div key={g.group} className="py-1.5">
                  <p className="px-3 pb-1 text-[12px] font-semibold text-muted-foreground">
                    {g.group}
                  </p>
                  {g.codes.map((c) => (
                    <button
                      key={c.code}
                      type="button"
                      onClick={() => insert(c.code)}
                      className="flex w-full cursor-pointer items-center justify-between gap-3 rounded-md px-3 py-1.5 text-left text-sm transition-colors hover:bg-muted"
                    >
                      <span>{titleNode(c.label)}</span>
                      <span className="font-mono text-[11px] text-muted-foreground">
                        [{c.code}]
                      </span>
                    </button>
                  ))}
                </div>
              ))}
            </div>
          </Panel>
        </aside>
      </div>
    </>
  );
}

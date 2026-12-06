import { useEffect, useRef, useState } from "react";
import {
  ExternalLink,
  FilePlus2,
  FileText,
  Loader2,
  MoreHorizontal,
  Trash2,
  Upload,
  Wand2,
} from "lucide-react";
import { toast } from "sonner";
import { Panel } from "@/components/app/page";
import { DataTable, type Column } from "@/components/app/data-table";
import { StatusBadge } from "@/components/app/status-badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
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
import { Field, SelectField, errorMessage } from "@/components/employees/fields";
import type { ProfileTabContext } from "@/components/employees/profile-shared";
import {
  generateEmployeeLetter,
  listEmployeeDocuments,
  removeEmployeeDocument,
  uploadEmployeeDocument,
  type EmployeeDocument,
} from "@/lib/api/employees";
import { useApi, useMutation } from "@/lib/use-api";
import { personName } from "@/mocks/employees/labels";
import { fmtDate } from "@/lib/format";

const CATEGORIES: EmployeeDocument["category"][] = [
  "Contract",
  "Decree (SK)",
  "Identity",
  "Tax",
  "Education",
  "Reprimand",
  "Certificate",
  "Other",
];

export function DocumentsTab({ profile, canEdit, session }: ProfileTabContext) {
  const id = profile.employee.id;
  const { data, loading } = useApi(() => listEmployeeDocuments(id), [id]);
  const [upload, setUpload] = useState(false);
  const [removing, setRemoving] = useState<EmployeeDocument | null>(null);
  const remove = useMutation(removeEmployeeDocument);
  const gen = useMutation(generateEmployeeLetter);

  const columns: Column<EmployeeDocument>[] = [
    {
      key: "name",
      header: "Document",
      cell: (d) => (
        <a
          href={d.path}
          className="group flex min-w-0 items-center gap-2.5"
          onClick={(e) => e.stopPropagation()}
        >
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-danger-soft text-danger">
            <FileText className="h-4 w-4" />
          </span>
          <span className="min-w-0 leading-tight">
            <span className="block truncate font-medium group-hover:text-primary">{d.name}</span>
            <span className="block truncate text-xs text-muted-foreground">{d.fileName}</span>
          </span>
        </a>
      ),
      sort: (d) => d.name,
      className: "min-w-[240px]",
    },
    {
      key: "category",
      header: "Category",
      cell: (d) => (
        <StatusBadge tone="plum" dot={false}>
          {d.category}
        </StatusBadge>
      ),
      sort: (d) => d.category,
    },
    {
      key: "source",
      header: "Source",
      cell: (d) => (
        <span className="text-sm text-muted-foreground">
          {d.generated ? "Generated" : "Uploaded"}
        </span>
      ),
      sort: (d) => (d.generated ? 0 : 1),
      hideOnMobile: true,
    },
    {
      key: "date",
      header: "Added",
      cell: (d) => <span className="whitespace-nowrap">{fmtDate(d.uploadedAt)}</span>,
      sort: (d) => d.uploadedAt,
    },
    {
      key: "by",
      header: "Added by",
      cell: (d) => <span className="text-sm">{personName(d.uploadedById)}</span>,
      hideOnMobile: true,
    },
    {
      key: "size",
      header: "Size",
      cell: (d) => <span className="text-sm text-muted-foreground tabular">{d.size}</span>,
      align: "right",
      hideOnMobile: true,
    },
    {
      key: "actions",
      header: "",
      className: "w-10",
      cell: (d) => (
        <div className="flex justify-end" onClick={(e) => e.stopPropagation()}>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button size="icon" variant="ghost" className="h-8 w-8" aria-label="Document actions">
                <MoreHorizontal />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem asChild>
                <a href={d.path}>
                  <ExternalLink /> Open PDF
                </a>
              </DropdownMenuItem>
              {canEdit && !d.generated ? (
                <DropdownMenuItem className="text-danger" onClick={() => setRemoving(d)}>
                  <Trash2 /> Delete
                </DropdownMenuItem>
              ) : null}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      ),
    },
  ];

  const generate = async (t: "employment-certificate" | "employee-contract") => {
    try {
      await gen.run(id, t, session.employee.id);
      toast.success(
        t === "employment-certificate"
          ? "Employment certificate generated"
          : "Employment agreement generated",
      );
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  return (
    <>
      <Panel
        title="Documents"
        description="Contracts, decrees, warning letters and identity documents"
        flush
        actions={
          canEdit ? (
            <>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button size="sm" variant="outline" disabled={gen.pending}>
                    {gen.pending ? <Loader2 className="animate-spin" /> : <Wand2 />} Generate
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem
                    onClick={() => generate("employment-certificate")}
                    disabled={!profile.employee.active}
                  >
                    <FilePlus2 /> Employment certificate (SKK)
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => generate("employee-contract")}>
                    <FilePlus2 /> Employment agreement
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
              <Button size="sm" onClick={() => setUpload(true)}>
                <Upload /> Upload
              </Button>
            </>
          ) : null
        }
      >
        <DataTable
          rows={data}
          loading={loading}
          columns={columns}
          rowKey={(d) => d.id}
          searchText={(d) => `${d.name} ${d.fileName} ${d.category}`}
          searchPlaceholder="Search documents"
          filters={[
            {
              key: "cat",
              label: "Categories",
              options: CATEGORIES.map((c) => ({ value: c, label: c })),
              match: (d, v) => d.category === v,
            },
          ]}
          onRowClick={(d) => {
            const a = document.createElement("a");
            a.href = d.path;
            document.body.appendChild(a);
            a.click();
            a.remove();
          }}
          pageSize={15}
          emptyTitle="No documents yet"
          emptyDescription="Upload the employee's KTP, NPWP and signed contract."
        />
      </Panel>
      <UploadDialog
        open={upload}
        onOpenChange={setUpload}
        employeeId={id}
        byId={session.employee.id}
      />
      <AlertDialog open={!!removing} onOpenChange={(v) => !v && setRemoving(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete {removing?.name}?</AlertDialogTitle>
            <AlertDialogDescription>
              The file is removed from this employee's documents. This can't be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={async () => {
                if (!removing) return;
                try {
                  await remove.run(removing.id);
                  toast.success("Document deleted");
                } catch (e) {
                  toast.error(errorMessage(e));
                }
              }}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

function UploadDialog({
  open,
  onOpenChange,
  employeeId,
  byId,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  employeeId: string;
  byId: string;
}) {
  const [name, setName] = useState("");
  const [category, setCategory] = useState<EmployeeDocument["category"]>("Identity");
  const [file, setFile] = useState<File | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const input = useRef<HTMLInputElement>(null);
  const { run, pending } = useMutation(uploadEmployeeDocument);
  useEffect(() => {
    if (open) {
      setName("");
      setCategory("Identity");
      setFile(null);
      setErrors({});
    }
  }, [open]);
  const submit = async () => {
    const errs: Record<string, string> = {};
    if (!name.trim()) errs.name = "Name the document.";
    if (!file) errs.file = "Choose a file.";
    else if (file.size > 10 * 1024 * 1024) errs.file = "Files can be up to 10 MB.";
    setErrors(errs);
    if (Object.keys(errs).length || !file) return;
    try {
      await run(employeeId, {
        name,
        category,
        fileName: file.name,
        bytes: file.size,
        uploadedById: byId,
      });
      toast.success("Document uploaded");
      onOpenChange(false);
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Upload document</DialogTitle>
          <DialogDescription>PDF, JPG or PNG up to 10 MB.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-4">
          <Field label="File" required error={errors.file}>
            <button
              type="button"
              onClick={() => input.current?.click()}
              className="flex cursor-pointer flex-col items-center justify-center gap-1.5 rounded-lg border border-dashed px-4 py-6 text-sm text-muted-foreground transition-colors hover:border-primary/50 hover:bg-magenta-soft/30"
            >
              <Upload className="h-5 w-5" />
              {file ? (
                <span className="font-medium text-foreground">{file.name}</span>
              ) : (
                <span>Click to choose a file</span>
              )}
            </button>
            <input
              ref={input}
              type="file"
              accept=".pdf,.jpg,.jpeg,.png"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0] ?? null;
                setFile(f);
                if (f && !name) setName(f.name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " "));
              }}
            />
          </Field>
          <Field label="Document name" required error={errors.name}>
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="For example: KTP copy"
            />
          </Field>
          <Field label="Category" required>
            <SelectField
              value={category}
              onChange={(v) => setCategory(v as EmployeeDocument["category"])}
              options={CATEGORIES.map((c) => ({ value: c, label: c }))}
            />
          </Field>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={pending}>
            {pending ? <Loader2 className="animate-spin" /> : null}
            Upload
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

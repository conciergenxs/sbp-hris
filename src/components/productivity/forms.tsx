/**
 * Forms & surveys (Talenta's Productivity › Forms & surveys): the list of
 * forms, and the helpers the builder and detail pages share.
 */
import { useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import {
  AlignLeft,
  Calendar,
  CircleDot,
  Hash,
  SlidersHorizontal,
  SquareCheck,
  Type,
  type LucideIcon,
} from "lucide-react";
import { DataTable, type Column } from "@/components/app/data-table";
import { Panel, Segmented } from "@/components/app/page";
import { StatusBadge } from "@/components/app/status-badge";
import { Button } from "@/components/ui/button";
import { useApi } from "@/lib/use-api";
import { listForms, type Form, type FormRow } from "@/lib/api/productivity";
import type { QuestionType } from "@/mocks/productivity";
import { branchById } from "@/mocks/data/company";
import { fmtDayMonth, num } from "@/lib/format";

export const TYPE_LABEL: Record<QuestionType, string> = {
  text: "Short answer",
  long: "Paragraph",
  option: "Multiple choice",
  checkboxes: "Checkboxes",
  scale: "Rating 1 to 5",
  number: "Number",
  date: "Date",
};

export const TYPE_ICON: Record<QuestionType, LucideIcon> = {
  text: Type,
  long: AlignLeft,
  option: CircleDot,
  checkboxes: SquareCheck,
  scale: SlidersHorizontal,
  number: Hash,
  date: Calendar,
};

export function audienceOf(f: Pick<Form, "employeeIds" | "branchIds" | "audienceLabel">) {
  if (f.employeeIds) return f.audienceLabel ?? "Leavers";
  if (!f.branchIds.length) return "Everyone";
  return f.branchIds.map((id) => branchById(id)?.name ?? id).join(", ");
}

export function FormStatusBadge({ status }: { status: Form["status"] }) {
  if (status === "Open")
    return (
      <StatusBadge tone="success" dot>
        Open
      </StatusBadge>
    );
  return <StatusBadge tone="neutral">{status}</StatusBadge>;
}

type Filter = "all" | Form["status"];

export function FormsView() {
  const navigate = useNavigate();
  const { data, loading } = useApi(listForms, []);
  const [filter, setFilter] = useState<Filter>("all");
  const count = (st: Form["status"]) => (data ?? []).filter((f) => f.status === st).length;
  const rows = data?.filter((f) => filter === "all" || f.status === filter);
  const open = (f: FormRow) => navigate({ to: "/forms/$formId", params: { formId: f.id } });

  const columns: Column<FormRow>[] = [
    {
      key: "name",
      header: "Form",
      cell: (f) => <span className="font-medium">{f.name}</span>,
      sort: (f) => f.name,
      maxWidth: 360,
    },
    {
      key: "to",
      header: "Sent to",
      cell: (f) => <span className="text-muted-foreground">{audienceOf(f)}</span>,
      sort: (f) => audienceOf(f),
      maxWidth: 220,
      hideOnMobile: true,
    },
    {
      key: "responses",
      header: "Responses",
      cell: (f) =>
        f.status === "Draft" ? (
          <span className="text-muted-foreground">-</span>
        ) : f.employeeIds ? (
          <span className="tabular">{num(f.responses)}</span>
        ) : (
          <span className="flex items-center gap-3">
            <span className="h-1.5 w-20 overflow-hidden rounded-full bg-muted">
              <span
                className="block h-full rounded-full bg-plum/70"
                style={{
                  width: `${Math.min(100, (f.responses / Math.max(1, f.respondents)) * 100)}%`,
                }}
              />
            </span>
            <span className="tabular">
              {num(f.responses)}
              <span className="text-muted-foreground"> of {num(f.respondents)}</span>
            </span>
          </span>
        ),
      sort: (f) => f.responses / Math.max(1, f.respondents),
      csv: (f) => `${f.responses}/${f.respondents}`,
    },
    {
      key: "deadline",
      header: "Deadline",
      cell: (f) => (
        <span className="text-muted-foreground tabular">
          {f.deadline ? fmtDayMonth(f.deadline) : "-"}
        </span>
      ),
      sort: (f) => f.deadline ?? "9999",
    },
    {
      key: "status",
      header: "Status",
      cell: (f) => <FormStatusBadge status={f.status} />,
      sort: (f) => ["Open", "Draft", "Closed"].indexOf(f.status),
      csv: (f) => f.status,
    },
    {
      key: "actions",
      header: "",
      align: "right",
      cell: (f) => (
        <Button
          size="sm"
          variant="outline"
          className="h-7"
          onClick={(e) => {
            e.stopPropagation();
            open(f);
          }}
        >
          {f.status === "Draft" ? "Open draft" : "View results"}
        </Button>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <Segmented
        variant="pill"
        value={filter}
        onChange={setFilter}
        options={[
          { value: "all", label: "All" },
          { value: "Open", label: "Open", count: count("Open") || undefined },
          { value: "Draft", label: "Drafts", count: count("Draft") || undefined },
          { value: "Closed", label: "Closed" },
        ]}
      />
      <Panel flush>
        <DataTable
          rows={rows}
          loading={loading}
          columns={columns}
          rowKey={(f) => f.id}
          searchText={(f) => f.name}
          searchPlaceholder="Search forms"
          initialSort={{ key: "status", dir: "asc" }}
          onRowClick={open}
          emptyTitle="No forms here"
        />
      </Panel>
    </div>
  );
}

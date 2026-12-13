/**
 * Talenta's Employee directory pages (employee list with its org chart view,
 * transfers, multi company transfers, mass resignation, prorate and PTKP
 * adjustments). Each is its own item in the Employees menu, except mass
 * resignation, which opens from the employee list (select people, Resign);
 * this header gives them the page title.
 */
import type { ReactNode } from "react";
import { Link, useRouterState } from "@tanstack/react-router";
import { Network, Table2 } from "lucide-react";
import { PageHeader, TAB_LIST, tabItem } from "@/components/app/page";

const PAGES = [
  { label: "Employee list", to: "/employees", also: ["/employees/org-chart"] },
  { label: "Employee transfer", to: "/employees/transfers" },
  { label: "Mass resignation", to: "/employees/mass-resign" },
  { label: "Import/export prorate", to: "/employees/prorate" },
  { label: "PTKP status adjustment", to: "/employees/ptkp-adjustment" },
] as const;

export function DirectoryHeader({
  actions,
  description,
}: {
  actions?: ReactNode;
  description?: ReactNode;
}) {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const page =
    PAGES.find(
      (p) => pathname === p.to || ("also" in p && p.also.some((a) => pathname.startsWith(a))),
    ) ?? PAGES[0];
  return <PageHeader title={page.label} description={description} actions={actions} />;
}

/** Talenta's "Directory | Org chart" switch on the employee list. */
export function DirectoryViewToggle({ value }: { value: "list" | "chart" }) {
  const item = tabItem;
  return (
    <div className={TAB_LIST}>
      <Link to="/employees" className={item(value === "list")} aria-current={value === "list"}>
        <Table2 className="h-4 w-4" /> Directory
      </Link>
      <Link
        to="/employees/org-chart"
        className={item(value === "chart")}
        aria-current={value === "chart"}
      >
        <Network className="h-4 w-4" /> Org Chart
      </Link>
    </div>
  );
}

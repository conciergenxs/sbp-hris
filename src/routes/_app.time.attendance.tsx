import { useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { FilePlus2, Lock, Upload } from "lucide-react";
import { PageHeader, Segmented } from "@/components/app/page";
import { Button } from "@/components/ui/button";
import { DailyAttendance } from "@/components/time/attendance/daily";
import { MonthlyRecapView } from "@/components/time/attendance/recap";
import { CorrectionsView } from "@/components/time/attendance/corrections";
import { ImportDialog, LockDialog } from "@/components/time/attendance/import-lock";
import { useApi } from "@/lib/use-api";
import { useScope } from "@/lib/session";
import { listCorrections } from "@/lib/api/time";

type Tab = "daily" | "recap" | "corrections";

export const Route = createFileRoute("/_app/time/attendance")({
  validateSearch: (s: Record<string, unknown>): { tab?: Tab; id?: string } => ({
    tab: s.tab === "recap" || s.tab === "corrections" || s.tab === "daily" ? s.tab : undefined,
    id: typeof s.id === "string" ? s.id : undefined,
  }),
  component: Page,
});

function Page() {
  const search = Route.useSearch();
  const scope = useScope();
  const [tab, setTab] = useState<Tab>(search.tab ?? "daily");
  const [importOpen, setImportOpen] = useState(false);
  const [lockOpen, setLockOpen] = useState(false);
  const [newCorrection, setNewCorrection] = useState(false);
  const { data: corrections } = useApi(listCorrections, []);
  const pending = scope.byEmployee(corrections ?? []).filter((c) => c.status === "pending").length;
  useEffect(() => {
    if (search.tab) setTab(search.tab);
  }, [search.tab]);

  return (
    <div>
      <PageHeader
        title="Attendance"
        description="Daily punches from the mobile app, face terminals and machine imports, checked against each employee's shift."
        actions={
          <>
            <Button variant="outline" onClick={() => setLockOpen(true)}>
              <Lock /> Lock period
            </Button>
            <Button variant="outline" onClick={() => setImportOpen(true)}>
              <Upload /> Import from attendance machine
            </Button>
            <Button
              onClick={() => {
                setTab("corrections");
                setNewCorrection(true);
              }}
            >
              <FilePlus2 /> Request correction
            </Button>
          </>
        }
      />
      <Segmented
        className="mb-4"
        value={tab}
        onChange={setTab}
        options={[
          { value: "daily", label: "Daily attendance" },
          { value: "recap", label: "Monthly recap" },
          { value: "corrections", label: "Correction requests", count: pending || undefined },
        ]}
      />
      {tab === "daily" ? <DailyAttendance /> : null}
      {tab === "recap" ? <MonthlyRecapView /> : null}
      {tab === "corrections" ? (
        <CorrectionsView
          focusId={search.id}
          newOpen={newCorrection}
          onNewOpenChange={setNewCorrection}
        />
      ) : null}
      <ImportDialog open={importOpen} onOpenChange={setImportOpen} />
      <LockDialog open={lockOpen} onOpenChange={setLockOpen} />
    </div>
  );
}

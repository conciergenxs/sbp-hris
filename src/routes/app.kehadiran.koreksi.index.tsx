import { createFileRoute } from "@tanstack/react-router";
import { CorrectionList } from "@/components/mobile/attendance/correction-list";

/** T10 My attendance corrections. */
export const Route = createFileRoute("/app/kehadiran/koreksi/")({
  component: () => <CorrectionList />,
});

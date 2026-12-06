import { createFileRoute } from "@tanstack/react-router";
import { LiveAttendancePage } from "@/components/time/live";

export const Route = createFileRoute("/_app/time/live-attendance")({
  component: LiveAttendancePage,
});

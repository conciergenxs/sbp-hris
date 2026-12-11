import { createFileRoute, redirect } from "@tanstack/react-router";

/** Live attendance moved into Attendance (Attendance activity / Outside location). */
export const Route = createFileRoute("/_app/time/live-attendance")({
  validateSearch: (s: Record<string, unknown>): { tab?: "review" | "feed" } => ({
    tab: s.tab === "review" || s.tab === "feed" ? s.tab : undefined,
  }),
  beforeLoad: ({ search }) => {
    throw redirect({
      to: "/time/attendance",
      search: { tab: search.tab === "review" ? "outside" : "activity" },
      replace: true,
    });
  },
});

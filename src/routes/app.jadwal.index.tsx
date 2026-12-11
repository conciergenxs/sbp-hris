import { createFileRoute, redirect } from "@tanstack/react-router";

/**
 * Jadwal saya was folded into Kalender; old links (notifications, bookmarks)
 * land there. Tukar shift and its requests stay under /app/jadwal/.
 */
export const Route = createFileRoute("/app/jadwal/")({
  beforeLoad: () => {
    throw redirect({ to: "/app/kalender", replace: true });
  },
});

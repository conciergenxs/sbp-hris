import { createFileRoute, redirect } from "@tanstack/react-router";

/**
 * Koreksi absen has no list of its own: a correction is requested from a day
 * in the attendance log and shows under that day. Old links land on the log.
 */
export const Route = createFileRoute("/app/kehadiran/koreksi/")({
  beforeLoad: () => {
    throw redirect({ to: "/app/kehadiran/riwayat" });
  },
});

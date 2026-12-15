/**
 * Loads every module with shared actions before any screen, so a tab can
 * replay what other tabs did (see src/lib/sync.ts), then starts the sync.
 */
import "@/lib/api/inbox";
import "@/lib/api/app-inbox";
import "@/lib/api/app-attendance";
import "@/lib/api/app-account";
import "@/lib/api/app-tasks";
import "@/lib/api/app-requests";
import { startSync } from "@/lib/sync";

startSync();

import { ApiError } from "@/lib/api-error";

/**
 * The mock "network". Every API module in src/lib/*-api.ts resolves through
 * here instead of fetch: the handler runs against the in-memory mock store
 * (src/mocks/data), and the result is deep-copied and handed back after a
 * short, human-feeling delay — so loading states, optimistic UI and error
 * toasts behave as they did against the real backend.
 *
 * State lives in memory for the lifetime of the tab: actions you take
 * (approve, send back, mark paid…) stick while you click around. The
 * actions that cross between the employee app and the dashboard are also
 * shared with other tabs and survive a reload (src/lib/sync.ts).
 */

let MIN_DELAY_MS = 140;
let MAX_DELAY_MS = 420;

function latency(extra = 0): number {
  return MIN_DELAY_MS + Math.random() * (MAX_DELAY_MS - MIN_DELAY_MS) + extra;
}

/**
 * Changes the simulated network delay (the employee app uses a short one so
 * screens open with their data). Returns a function that puts it back.
 */
export function setMockLatency(min: number, max: number): () => void {
  const before = [MIN_DELAY_MS, MAX_DELAY_MS] as const;
  MIN_DELAY_MS = min;
  MAX_DELAY_MS = max;
  return () => {
    [MIN_DELAY_MS, MAX_DELAY_MS] = before;
  };
}

function clone<T>(value: T): T {
  if (value === undefined || value === null) return value;
  return structuredClone(value);
}

/** Resolves `handler()` like a network call: async, delayed, and a copy —
 *  never a live reference into the store. A thrown ApiError rejects just as
 *  a failed request would. `extraDelayMs` stretches slow operations (AI
 *  generation, sheet builds) so their spinners are visible. */
export function mockRequest<T>(handler: () => T, extraDelayMs = 0): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    setTimeout(() => {
      try {
        resolve(clone(handler()));
      } catch (error) {
        reject(error instanceof ApiError ? error : new ApiError(String(error)));
      }
    }, latency(extraDelayMs));
  });
}

/** Throws the same ApiError the real API's error envelope would produce. */
export function fail(message: string, status = 400): never {
  throw new ApiError(message, status);
}

export function notFound(what: string): never {
  return fail(`${what} not found.`, 404);
}

/**
 * The action being run or replayed by the cross-tab sync (src/lib/sync.ts).
 * While it is set, ids come from the action, so every tab that runs it
 * creates the same records under the same ids.
 */
let op: { id: string; n: number } | null = null;
export function setSyncOp(next: { id: string; n: number } | null) {
  op = next;
}
export function syncOpActive(): boolean {
  return op !== null;
}

let seq = 1000;
/** A fresh id for something created during the session. */
export function newId(prefix: string): string {
  if (op) {
    op.n += 1;
    return `${prefix}-${op.id}${op.n.toString(36)}`;
  }
  seq += 1;
  return `${prefix}-${Date.now().toString(36)}${seq.toString(36)}`;
}

/** Finds an item or fails with a 404 like the API would. */
export function must<T>(item: T | undefined | null, what: string): T {
  if (item === undefined || item === null) notFound(what);
  return item;
}

/** Rough size label for an uploaded file, e.g. "284 KB". */
export function sizeLabel(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

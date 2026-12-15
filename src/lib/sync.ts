/**
 * Shares the demo's state between tabs, so a request sent from the employee
 * app in one tab shows up in the dashboard Inbox in another, and the decision
 * comes back to the app.
 *
 * The mock store lives in each tab's memory, so instead of sharing the store
 * this shares the actions. A shared action (wrapped with `synced`) runs here,
 * then goes into a log in localStorage and out on a BroadcastChannel; other
 * tabs run the same action against their own store. Every tab starts from the
 * same seed, runs the same actions in the same order and, while an action
 * runs, makes its ids from the action (see `newId`), so the stores agree.
 * A tab that opens later, or reloads, replays the log first.
 *
 * The log belongs to the day the demo is anchored to and is cleared when
 * someone signs in to the dashboard, which starts a fresh demo everywhere.
 */
import { setMockLatency, setSyncOp, syncOpActive } from "@/mocks/runtime";
import { day } from "@/mocks/dates";
import { invalidate } from "@/lib/use-api";

interface Op {
  id: string;
  name: string;
  args: unknown[];
}

interface Log {
  day: string;
  ops: Op[];
}

const KEY = "sbp-demo-actions";
const CHANNEL = "sbp-demo-sync";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const actions = new Map<string, (...args: any[]) => Promise<unknown>>();
const seen = new Set<string>();
let queue: Promise<unknown> = Promise.resolve();
let channel: BroadcastChannel | null = null;
let started = false;

const browser = () => typeof window !== "undefined";

function readLog(): Log {
  if (!browser()) return { day: day(0), ops: [] };
  try {
    const raw = window.localStorage.getItem(KEY);
    const log = raw ? (JSON.parse(raw) as Log) : null;
    if (log && log.day === day(0) && Array.isArray(log.ops)) return log;
  } catch {
    // A broken log starts the demo again.
  }
  return { day: day(0), ops: [] };
}

function append(op: Op) {
  try {
    const log = readLog();
    log.ops.push(op);
    window.localStorage.setItem(KEY, JSON.stringify(log));
  } catch {
    // Full or blocked storage: open tabs still get it over the channel.
  }
  channel?.postMessage({ type: "op", op });
}

// ── Arguments on the wire: plain JSON, with Blobs (a selfie) as data URLs ──

const toDataUrl = (b: Blob) =>
  new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(r.error);
    r.readAsDataURL(b);
  });

async function encode(v: unknown): Promise<unknown> {
  if (typeof Blob !== "undefined" && v instanceof Blob) return { __blob: await toDataUrl(v) };
  if (Array.isArray(v)) return Promise.all(v.map(encode));
  if (v && typeof v === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, x] of Object.entries(v)) if (x !== undefined) out[k] = await encode(x);
    return out;
  }
  return v;
}

function decode(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(decode);
  if (v && typeof v === "object") {
    const blob = (v as { __blob?: unknown }).__blob;
    if (typeof blob === "string") {
      const [head, body = ""] = blob.split(",");
      const type = /data:([^;]+)/.exec(head ?? "")?.[1] ?? "application/octet-stream";
      const bin = atob(body);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      return new Blob([bytes], { type });
    }
    return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, decode(x)]));
  }
  return v;
}

/**
 * Runs one action with ids taken from it; actions never overlap. The tab that
 * started it runs it with its own arguments; the others decode the wire copy.
 */
function run<R>(op: Op, local: boolean, own?: unknown[]): Promise<R> {
  const fn = actions.get(op.name);
  if (!fn) return Promise.reject(new Error(`Unknown shared action ${op.name}`));
  const next = queue.then(async () => {
    seen.add(op.id);
    setSyncOp({ id: op.id, n: 0 });
    try {
      const result = (await fn(...(own ?? (decode(op.args) as unknown[])))) as R;
      if (local) append(op);
      return result;
    } finally {
      setSyncOp(null);
    }
  });
  queue = next.catch(() => undefined);
  return next;
}

const opId = () => `${Date.now().toString(36).slice(-5)}${Math.random().toString(36).slice(2, 6)}`;

/**
 * Makes an API action shared across tabs. Call it with a name that is unique
 * across the app; arguments must be plain data or Blobs (they go through JSON).
 */
export function synced<A extends unknown[], R>(
  name: string,
  fn: (...args: A) => Promise<R>,
): (...args: A) => Promise<R> {
  actions.set(name, fn);
  return (...args: A) => {
    // Called from inside another shared action: it is part of that one.
    if (syncOpActive()) return fn(...args);
    // JSON turns a trailing `undefined` (an optional argument left out) into null.
    const given: unknown[] = [...args];
    while (given.length && given[given.length - 1] === undefined) given.pop();
    return encode(given).then((wire) =>
      run<R>({ id: opId(), name, args: wire as unknown[] }, true, args),
    );
  };
}

/** Replays what other tabs did, then follows them live. Once per tab. */
export function startSync() {
  if (started || !browser()) return;
  started = true;
  const pending = readLog().ops;
  if (pending.length) {
    const restore = setMockLatency(0, 0);
    for (const op of pending) run(op, false).catch(() => undefined);
    queue.then(() => {
      restore();
      invalidate();
    });
  }
  if ("BroadcastChannel" in window) {
    channel = new BroadcastChannel(CHANNEL);
    channel.onmessage = (e: MessageEvent<{ type: string; op?: Op }>) => {
      if (e.data?.type === "reset") {
        window.location.reload();
        return;
      }
      const op = e.data?.op;
      if (e.data?.type !== "op" || !op || seen.has(op.id)) return;
      run(op, false)
        .catch(() => undefined)
        .then(() => invalidate());
    };
  }
}

/**
 * A fresh demo: clears the shared log and reloads the other open tabs.
 * Returns true when there was something to clear, so this tab, which
 * replayed it, should reload as well.
 */
export function resetSync(): boolean {
  if (!browser()) return false;
  const had = readLog().ops.length > 0;
  try {
    window.localStorage.removeItem(KEY);
  } catch {
    // Nothing to clear.
  }
  channel?.postMessage({ type: "reset" });
  return had;
}

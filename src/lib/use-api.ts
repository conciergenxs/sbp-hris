import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";

/**
 * Data hook for the API modules in src/lib/api. Loads on mount and whenever
 * `deps` change, and reloads automatically after any mutation anywhere in
 * the app (`invalidate()`), so lists, counters and the Inbox badge stay in
 * sync after an approve / save without manual wiring.
 */

const listeners = new Set<() => void>();

/**
 * Opt-in last-result cache (the employee app turns it on per screen): a
 * screen opened again shows what it had at once and refreshes quietly,
 * instead of flashing its skeleton on every visit. `scope` is the screen's
 * path, so the key is the screen, the line of code that calls `useApi`, the
 * fetcher and its deps. The calling line matters in the production build:
 * minified fetchers from different files can read the same (`()=>t(e.id)`),
 * and without it one hook would be handed another's data.
 */
const screenCache = new Map<string, unknown>();
export const ApiCacheContext = createContext<{ scope: string } | null>(null);

/** Where `useApi` was called from: the first frames of the stack, the same on every visit. */
function callSite(): string {
  return (new Error().stack ?? "").split("\n").slice(0, 4).join("|");
}

function cacheKey(scope: string, site: string, fetcher: () => unknown, deps: unknown[]) {
  try {
    return `${scope}|${site}|${fetcher.toString()}|${JSON.stringify(deps)}`;
  } catch {
    return null;
  }
}

/** Call after a mutation so every mounted `useApi` refetches. */
export function invalidate() {
  // Anything cached may be stale now: mounted screens refetch below, the
  // rest load fresh next time they open.
  screenCache.clear();
  listeners.forEach((l) => l());
}

export interface ApiState<T> {
  data: T | undefined;
  loading: boolean;
  error: Error | null;
  reload: () => void;
}

export function useApi<T>(fetcher: () => Promise<T>, deps: unknown[] = []): ApiState<T> {
  const cache = useContext(ApiCacheContext);
  // Taken here, not in a useState initializer, so the stack reaches the caller.
  const siteRef = useRef<string | null>(null);
  if (siteRef.current === null) siteRef.current = cache ? callSite() : "";
  const site = siteRef.current;
  const key = cache ? cacheKey(cache.scope, site, fetcher, deps) : null;
  const keyRef = useRef(key);
  keyRef.current = key;
  const cached = key !== null ? (screenCache.get(key) as T | undefined) : undefined;
  const [data, setData] = useState<T | undefined>(cached);
  const [loading, setLoading] = useState(cached === undefined);
  const [error, setError] = useState<Error | null>(null);
  const fetcherRef = useRef(fetcher);
  fetcherRef.current = fetcher;
  const seq = useRef(0);

  const load = useCallback((silent: boolean) => {
    const id = ++seq.current;
    if (!silent) setLoading(true);
    fetcherRef
      .current()
      .then((d) => {
        if (id !== seq.current) return;
        if (keyRef.current !== null) screenCache.set(keyRef.current, d);
        setData(d);
        setError(null);
      })
      .catch((e: unknown) => {
        if (id !== seq.current) return;
        setError(e instanceof Error ? e : new Error(String(e)));
      })
      .finally(() => {
        if (id === seq.current) setLoading(false);
      });
  }, []);

  useEffect(() => {
    // Seen before: show it now and refresh without a loading state.
    const hit = keyRef.current !== null ? screenCache.get(keyRef.current) : undefined;
    if (hit !== undefined) setData(hit as T);
    load(hit !== undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  useEffect(() => {
    const l = () => load(true);
    listeners.add(l);
    return () => {
      listeners.delete(l);
    };
  }, [load]);

  return { data, loading, error, reload: () => load(false) };
}

/**
 * Wraps a mutation: tracks pending state, invalidates all queries on
 * success. Errors are rethrown so callers can toast them.
 */
export function useMutation<A extends unknown[], R>(fn: (...args: A) => Promise<R>) {
  const [pending, setPending] = useState(false);
  const run = useCallback(
    async (...args: A): Promise<R> => {
      setPending(true);
      try {
        const r = await fn(...args);
        invalidate();
        return r;
      } finally {
        setPending(false);
      }
    },

    [fn],
  );
  return { run, pending };
}

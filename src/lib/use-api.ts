import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Data hook for the API modules in src/lib/api. Loads on mount and whenever
 * `deps` change, and reloads automatically after any mutation anywhere in
 * the app (`invalidate()`), so lists, counters and the Inbox badge stay in
 * sync after an approve / save without manual wiring.
 */

const listeners = new Set<() => void>();

/** Call after a mutation so every mounted `useApi` refetches. */
export function invalidate() {
  listeners.forEach((l) => l());
}

export interface ApiState<T> {
  data: T | undefined;
  loading: boolean;
  error: Error | null;
  reload: () => void;
}

export function useApi<T>(fetcher: () => Promise<T>, deps: unknown[] = []): ApiState<T> {
  const [data, setData] = useState<T | undefined>(undefined);
  const [loading, setLoading] = useState(true);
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
    load(false);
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [fn],
  );
  return { run, pending };
}

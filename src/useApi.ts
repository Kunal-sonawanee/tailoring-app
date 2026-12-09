// Loads JSON from the API. Remembers the last answer per path, so going Back shows data at once
// (then refreshes in the background) — matters on a slow network.
import { useCallback, useEffect, useState } from "react";
import { api } from "./api";

const cache = new Map<string, unknown>();

export function useApi<T>(path: string | null) {
  const [data, setData] = useState<T | undefined>(() => (path ? (cache.get(path) as T | undefined) : undefined));
  const [error, setError] = useState<unknown>(null);
  const [loading, setLoading] = useState(false);

  const reload = useCallback(async () => {
    if (!path) return;
    setLoading(true);
    try {
      const d = await api<T>("GET", path);
      cache.set(path, d);
      setData(d);
      setError(null);
    } catch (e) {
      setError(e);
    } finally {
      setLoading(false);
    }
  }, [path]);

  useEffect(() => {
    setData(path ? (cache.get(path) as T | undefined) : undefined);
    void reload();
  }, [path, reload]);

  /** Show new data right away (e.g. the server's answer to a save). */
  const put = useCallback(
    (d: T) => {
      if (path) cache.set(path, d);
      setData(d);
    },
    [path],
  );

  return { data, error, loading, reload, put };
}

/** Forget cached answers (after a save that changes lists elsewhere). */
export function clearApiCache() {
  cache.clear();
}

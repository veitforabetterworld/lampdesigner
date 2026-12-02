import { useCallback, useEffect, useRef, useState } from "react";
import { lampsApi, type ListOptions, type LampSummary } from "../../api";
import { errorText } from "../../errors";

const PAGE = 24;

/** Seitenweise geladene Lampen (Galerie, eigene Lampen); `more` hängt die nächste Seite an. */
export function useLampList(options: Omit<ListOptions, "limit" | "offset">, load = lampsApi.list) {
  const [lamps, setLamps] = useState<LampSummary[] | null>(null);
  const [total, setTotal] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const key = JSON.stringify(options);
  const current = useRef(key);

  const fetchPage = useCallback(
    async (offset: number) => {
      setBusy(true);
      try {
        const page = await load({ ...(JSON.parse(key) as ListOptions), limit: PAGE, offset });
        if (current.current !== key) return;
        setTotal(page.total);
        setLamps((previous) => (offset === 0 || !previous ? page.lamps : [...previous, ...page.lamps]));
        setError(null);
      } catch (e) {
        if (current.current === key) setError(errorText(e));
      } finally {
        setBusy(false);
      }
    },
    [key, load],
  );

  useEffect(() => {
    current.current = key;
    setLamps(null);
    const timer = setTimeout(() => void fetchPage(0), 150);
    return () => clearTimeout(timer);
  }, [key, fetchPage]);

  return {
    lamps,
    total,
    error,
    busy,
    hasMore: lamps !== null && lamps.length < total,
    more: () => void fetchPage(lamps?.length ?? 0),
    reload: () => void fetchPage(0),
  };
}

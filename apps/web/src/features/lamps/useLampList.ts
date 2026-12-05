import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigationType } from "react-router-dom";
import { lampsApi, type LampList, type ListOptions, type LampSummary } from "../../api";
import { errorText } from "../../errors";

export const LAMP_PAGE = 24;

type Loader = (options: ListOptions) => Promise<LampList>;
type CacheEntry = { lamps: LampSummary[]; total: number; scrollTop: number; at: number };

/** Geladene Seiten je Liste, damit „Zurück“ zur Galerie nicht wieder bei Seite 1 und ganz oben beginnt. */
const cache = new Map<Loader, Map<string, CacheEntry>>();
const CACHE_MAX_AGE = 15 * 60 * 1000;
const CACHE_MAX_ENTRIES = 8;

/** Gemerkte Seiten verwerfen (z. B. beim Abmelden, damit fremde Listen nicht wieder auftauchen). */
export function clearLampListCache() {
  cache.clear();
}

function cacheFor(load: Loader): Map<string, CacheEntry> {
  let entries = cache.get(load);
  if (!entries) cache.set(load, (entries = new Map()));
  return entries;
}

function remember(entries: Map<string, CacheEntry>, key: string, entry: CacheEntry) {
  entries.delete(key);
  entries.set(key, entry);
  while (entries.size > CACHE_MAX_ENTRIES) entries.delete(entries.keys().next().value as string);
}

/**
 * Seitenweise geladene Lampen (Galerie, eigene Lampen, Admin); `more` hängt die nächste Seite an. Beim
 * Zurücknavigieren (POP) kommen die schon geladenen Seiten samt Scroll-Position aus dem Cache.
 */
export function useLampList(options: Omit<ListOptions, "limit" | "offset">, load: Loader = lampsApi.list) {
  const key = JSON.stringify(options);
  const navigation = useNavigationType();
  const [restored] = useState(() => {
    const entry = navigation === "POP" ? cacheFor(load).get(key) : undefined;
    return entry && Date.now() - entry.at < CACHE_MAX_AGE ? entry : undefined;
  });
  const [lamps, setLamps] = useState<LampSummary[] | null>(restored?.lamps ?? null);
  const [total, setTotal] = useState(restored?.total ?? 0);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const current = useRef(key);
  const restoredKey = useRef(restored ? key : null);
  const pending = useRef<string | null>(null);
  const scrollTop = useRef(restored?.scrollTop ?? 0);

  const fetchPage = useCallback(
    async (offset: number) => {
      // Kein zweiter Request für dieselbe Seite, solange der erste läuft.
      const request = `${key}@${offset}`;
      if (pending.current === request) return;
      pending.current = request;
      setBusy(true);
      try {
        const page = await load({ ...(JSON.parse(key) as ListOptions), limit: LAMP_PAGE, offset });
        if (current.current !== key) return;
        setTotal(page.total);
        setLamps((previous) => (offset === 0 || !previous ? page.lamps : [...previous, ...page.lamps]));
        setError(null);
      } catch (e) {
        if (current.current === key) setError(errorText(e));
      } finally {
        if (pending.current === request) {
          pending.current = null;
          setBusy(false);
        }
      }
    },
    [key, load],
  );

  useEffect(() => {
    current.current = key;
    if (restoredKey.current === key) return;
    restoredKey.current = null;
    scrollTop.current = 0;
    setLamps(null);
    setError(null);
    const timer = setTimeout(() => void fetchPage(0), 150);
    return () => clearTimeout(timer);
  }, [key, fetchPage]);

  useEffect(() => {
    if (lamps) remember(cacheFor(load), key, { lamps, total, scrollTop: scrollTop.current, at: Date.now() });
  }, [lamps, total, key, load]);

  const rememberScrollTop = useCallback(
    (top: number) => {
      scrollTop.current = top;
      const entry = cacheFor(load).get(key);
      if (entry) entry.scrollTop = top;
    },
    [key, load],
  );

  return {
    lamps,
    total,
    error,
    busy,
    hasMore: lamps !== null && lamps.length < total,
    /** Mehr als eine Seite: Dann lohnt der Hinweis am Listenende. */
    paged: total > LAMP_PAGE,
    more: () => void fetchPage(lamps?.length ?? 0),
    reload: () => void fetchPage(0),
    restoredScrollTop: restored?.scrollTop ?? null,
    rememberScrollTop,
  };
}

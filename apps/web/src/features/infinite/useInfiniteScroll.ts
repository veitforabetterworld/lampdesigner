import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { intersectionObserverCtor, observeSentinel, scrollParent, shouldLoadMore } from "./infiniteScroll";

export type InfiniteScrollOptions = {
  hasMore: boolean;
  busy: boolean;
  failed: boolean;
  onMore: () => void;
  /** Gemerkte Scroll-Position, die nach dem Zurücknavigieren wiederhergestellt wird. */
  restoreScrollTop?: number | null;
  /** Meldet die Scroll-Position des Scroll-Containers, um sie für das Zurücknavigieren zu merken. */
  onScrollTop?: (top: number) => void;
};

/**
 * Lädt nach, sobald der Sentinel (Callback-Ref `sentinelRef`) in den Vorlauf vor dem Listenende scrollt. Ohne
 * IntersectionObserver ist `supported` falsch, dann bietet die Liste einen Button an.
 */
export function useInfiniteScroll({ hasMore, busy, failed, onMore, restoreScrollTop = null, onScrollTop }: InfiniteScrollOptions) {
  const [sentinel, sentinelRef] = useState<HTMLElement | null>(null);
  const [visible, setVisible] = useState(false);
  const [supported] = useState(() => intersectionObserverCtor() !== null);
  const onMoreRef = useRef(onMore);
  const onScrollTopRef = useRef(onScrollTop);
  useEffect(() => {
    onMoreRef.current = onMore;
    onScrollTopRef.current = onScrollTop;
  });

  useEffect(() => {
    if (!sentinel) return;
    const stop = observeSentinel(sentinel, setVisible, { root: scrollParent(sentinel) });
    return () => stop?.();
  }, [sentinel]);

  // Läuft auch nach jeder geladenen Seite erneut: Ist der Sentinel dann noch im Vorlauf, folgt die nächste Seite.
  useEffect(() => {
    if (shouldLoadMore({ visible, hasMore, busy, failed })) onMoreRef.current();
  }, [visible, hasMore, busy, failed]);

  // Scroll-Position wiederherstellen (einmal, sobald die gecachten Seiten im DOM sind) und laufend merken.
  const restore = useRef(restoreScrollTop);
  useLayoutEffect(() => {
    if (!sentinel) return;
    const container = scrollParent(sentinel) ?? document.scrollingElement;
    if (!container) return;
    if (restore.current !== null) {
      container.scrollTop = restore.current;
      restore.current = null;
    }
    const target: Element | Window = container === document.scrollingElement ? window : container;
    const remember = () => onScrollTopRef.current?.(container.scrollTop);
    target.addEventListener("scroll", remember, { passive: true });
    return () => target.removeEventListener("scroll", remember);
  }, [sentinel]);

  return { sentinelRef, supported };
}

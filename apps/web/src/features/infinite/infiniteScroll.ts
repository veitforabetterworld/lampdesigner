/**
 * Endlos-Scroll ohne React: Sentinel am Listenende beobachten und melden, wann nachgeladen werden soll.
 * Getrennt vom Hook, damit die Logik ohne DOM-Umgebung testbar ist (infiniteScroll.test.ts).
 */

/** Großzügiger Vorlauf, damit die nächste Seite lädt, bevor das Listenende sichtbar wird. */
export const INFINITE_ROOT_MARGIN = "600px 0px";

export type InfiniteState = { visible: boolean; hasMore: boolean; busy: boolean; failed: boolean };

/** Nachladen nur, wenn der Sentinel im Vorlauf liegt, es noch Seiten gibt, nichts läuft und kein Fehler ansteht. */
export function shouldLoadMore({ visible, hasMore, busy, failed }: InfiniteState): boolean {
  return visible && hasMore && !busy && !failed;
}

type ObserverCtor = typeof IntersectionObserver;

/** IntersectionObserver der Umgebung, sonst `null` (dann zeigt die Liste einen Button). */
export function intersectionObserverCtor(scope: { IntersectionObserver?: ObserverCtor } = globalThis): ObserverCtor | null {
  return typeof scope.IntersectionObserver === "function" ? scope.IntersectionObserver : null;
}

/**
 * Nächster scrollbarer Vorfahre. Die App scrollt in `<main>` statt im Fenster; mit dem Viewport als Root würde der
 * Vorlauf (rootMargin) am Rand von `<main>` abgeschnitten. `null` heißt Viewport.
 */
export function scrollParent(element: Element | null): Element | null {
  for (let node = element?.parentElement ?? null; node; node = node.parentElement) {
    const { overflowY } = getComputedStyle(node);
    if (overflowY === "auto" || overflowY === "scroll" || overflowY === "overlay") return node;
  }
  return null;
}

/** Beobachtet `sentinel` und meldet jede Sichtbarkeitsänderung; gibt das Aufräumen zurück (oder `null` ohne Observer). */
export function observeSentinel(
  sentinel: Element,
  onChange: (visible: boolean) => void,
  { root = null, rootMargin = INFINITE_ROOT_MARGIN, Observer = intersectionObserverCtor() }: { root?: Element | null; rootMargin?: string; Observer?: ObserverCtor | null } = {},
): (() => void) | null {
  if (!Observer) return null;
  const observer = new Observer(
    (entries) => {
      const entry = entries[entries.length - 1];
      if (entry) onChange(entry.isIntersecting);
    },
    { root, rootMargin },
  );
  observer.observe(sentinel);
  return () => observer.disconnect();
}

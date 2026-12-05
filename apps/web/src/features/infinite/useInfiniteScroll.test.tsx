import { act, cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { observeSentinel, shouldLoadMore } from "./infiniteScroll";
import { useInfiniteScroll, type InfiniteScrollOptions } from "./useInfiniteScroll";

/** IntersectionObserver-Attrappe: merkt sich Instanzen, `intersect` meldet Sichtbarkeit wie der Browser. */
class FakeObserver {
  static instances: FakeObserver[] = [];
  readonly targets: Element[] = [];
  disconnected = false;
  constructor(
    readonly callback: IntersectionObserverCallback,
    readonly options: IntersectionObserverInit = {},
  ) {
    FakeObserver.instances.push(this);
  }
  observe(target: Element) {
    this.targets.push(target);
  }
  disconnect() {
    this.disconnected = true;
  }
  intersect(isIntersecting: boolean) {
    const entries = this.targets.map((target) => ({ target, isIntersecting }) as IntersectionObserverEntry);
    this.callback(entries, this as unknown as IntersectionObserver);
  }
}

function Probe(props: InfiniteScrollOptions & { onSupported?: (supported: boolean) => void }) {
  const { sentinelRef, supported } = useInfiniteScroll(props);
  props.onSupported?.(supported);
  return <div ref={sentinelRef} data-testid="sentinel" />;
}

const original = globalThis.IntersectionObserver;

beforeEach(() => {
  FakeObserver.instances = [];
  globalThis.IntersectionObserver = FakeObserver as unknown as typeof IntersectionObserver;
});

afterEach(() => {
  cleanup();
  globalThis.IntersectionObserver = original;
});

const last = () => FakeObserver.instances[FakeObserver.instances.length - 1]!;

describe("shouldLoadMore", () => {
  it("lädt nur sichtbar, mit weiteren Seiten, ohne laufenden Request und ohne Fehler", () => {
    expect(shouldLoadMore({ visible: true, hasMore: true, busy: false, failed: false })).toBe(true);
    expect(shouldLoadMore({ visible: false, hasMore: true, busy: false, failed: false })).toBe(false);
    expect(shouldLoadMore({ visible: true, hasMore: false, busy: false, failed: false })).toBe(false);
    expect(shouldLoadMore({ visible: true, hasMore: true, busy: true, failed: false })).toBe(false);
    expect(shouldLoadMore({ visible: true, hasMore: true, busy: false, failed: true })).toBe(false);
  });
});

describe("observeSentinel", () => {
  it("gibt ohne IntersectionObserver null zurück", () => {
    expect(observeSentinel(document.createElement("div"), () => {}, { Observer: null })).toBeNull();
  });

  it("beobachtet mit großzügigem Vorlauf und trennt beim Aufräumen", () => {
    const seen: boolean[] = [];
    const stop = observeSentinel(document.createElement("div"), (visible) => seen.push(visible));
    expect(last().options.rootMargin).toBe("600px 0px");
    last().intersect(true);
    last().intersect(false);
    expect(seen).toEqual([true, false]);
    stop?.();
    expect(last().disconnected).toBe(true);
  });
});

describe("useInfiniteScroll", () => {
  it("lädt nach, sobald der Sentinel in den Vorlauf kommt, und nicht doppelt während des Ladens", () => {
    const onMore = vi.fn();
    const view = render(<Probe hasMore busy={false} failed={false} onMore={onMore} />);
    expect(onMore).not.toHaveBeenCalled();
    act(() => last().intersect(true));
    expect(onMore).toHaveBeenCalledTimes(1);

    // Request läuft: weitere Meldungen lösen nichts aus.
    view.rerender(<Probe hasMore busy failed={false} onMore={onMore} />);
    act(() => last().intersect(true));
    expect(onMore).toHaveBeenCalledTimes(1);

    // Seite da, Sentinel noch im Vorlauf: die nächste Seite folgt ohne neues Scrollen.
    view.rerender(<Probe hasMore busy={false} failed={false} onMore={onMore} />);
    expect(onMore).toHaveBeenCalledTimes(2);
  });

  it("hört am Listenende und bei einem Fehler auf", () => {
    const onMore = vi.fn();
    const view = render(<Probe hasMore={false} busy={false} failed={false} onMore={onMore} />);
    act(() => last().intersect(true));
    expect(onMore).not.toHaveBeenCalled();
    view.rerender(<Probe hasMore busy={false} failed onMore={onMore} />);
    expect(onMore).not.toHaveBeenCalled();
    // Nach „Erneut versuchen“ ist der Fehler weg, dann geht es weiter.
    view.rerender(<Probe hasMore busy={false} failed={false} onMore={onMore} />);
    expect(onMore).toHaveBeenCalledTimes(1);
  });

  it("meldet ohne IntersectionObserver supported=false (dann Button)", () => {
    // @ts-expect-error: Browser ohne IntersectionObserver nachstellen.
    delete globalThis.IntersectionObserver;
    const seen: boolean[] = [];
    render(<Probe hasMore busy={false} failed={false} onMore={() => {}} onSupported={(s) => seen.push(s)} />);
    expect(seen.at(-1)).toBe(false);
    expect(FakeObserver.instances).toHaveLength(0);
  });

  it("stellt die gemerkte Scroll-Position im Scroll-Container wieder her und merkt neue", () => {
    const container = document.createElement("main");
    container.style.overflowY = "auto";
    document.body.append(container);
    const tops: number[] = [];
    render(<Probe hasMore busy={false} failed={false} onMore={() => {}} restoreScrollTop={480} onScrollTop={(top) => tops.push(top)} />, {
      container,
    });
    expect(container.scrollTop).toBe(480);
    expect(last().options.root).toBe(container);
    container.scrollTop = 900;
    container.dispatchEvent(new Event("scroll"));
    expect(tops).toEqual([900]);
    container.remove();
  });
});

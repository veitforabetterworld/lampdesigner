import { VeitAlert, VeitButton, VeitSpinner } from "@veit/react-controls";
import { useI18n } from "../../i18n";
import { useInfiniteScroll, type InfiniteScrollOptions } from "./useInfiniteScroll";

/**
 * Ende einer endlos scrollenden Liste: unsichtbarer Sentinel, Ladeanzeige beim Nachladen, Fehler mit „Erneut
 * versuchen“ und ein dezenter Hinweis am Ende. Ohne IntersectionObserver erscheint stattdessen „Mehr laden“.
 */
export function LoadMoreSentinel({
  error,
  endLabel,
  ...options
}: Omit<InfiniteScrollOptions, "failed"> & {
  error: string | null;
  /** Hinweis, wenn alles geladen ist; weglassen, wenn die Liste nur eine Seite hatte. */
  endLabel?: string;
}) {
  const { t } = useI18n();
  const { sentinelRef, supported } = useInfiniteScroll({ ...options, failed: error !== null });
  const { hasMore, busy, onMore } = options;

  return (
    <div className="flex flex-col items-center gap-3">
      <div ref={sentinelRef} className="h-px w-full" aria-hidden />
      {busy && <VeitSpinner label={t("loadingMore")} />}
      {error && !busy && (
        <VeitAlert
          className="w-full"
          action={
            <VeitButton variant="secondary" size="sm" onClick={onMore}>
              {t("retry")}
            </VeitButton>
          }
        >
          {error}
        </VeitAlert>
      )}
      {!supported && hasMore && !busy && !error && (
        <VeitButton variant="secondary" onClick={onMore}>
          {t("loadMore")}
        </VeitButton>
      )}
      {!hasMore && endLabel && <p className="m-0 text-sm text-muted-foreground">{endLabel}</p>}
    </div>
  );
}

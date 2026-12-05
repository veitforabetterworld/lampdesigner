import type { ReactNode } from "react";
import { VeitAlert, VeitButton, VeitEmptyState, VeitSpinner } from "@veit/react-controls";
import { LampCard, lampGridClass } from "../../components/LampCard";
import { useI18n } from "../../i18n";
import { LoadMoreSentinel } from "../infinite/LoadMoreSentinel";
import type { useLampList } from "./useLampList";

export type LampListState = ReturnType<typeof useLampList>;

/** Raster mit Laden, Fehler, Leerzustand und Endlos-Scroll (lädt beim Scrollen die nächste Seite nach). */
export function LampGrid({ list, empty, showOwnerBadges }: { list: LampListState; empty: ReactNode; showOwnerBadges?: boolean }) {
  const { t } = useI18n();
  const { lamps, error } = list;
  if (error && !lamps)
    return (
      <VeitAlert
        action={
          <VeitButton variant="secondary" size="sm" onClick={list.reload}>
            {t("retry")}
          </VeitButton>
        }
      >
        {error}
      </VeitAlert>
    );
  if (!lamps)
    return (
      <div className="grid place-items-center py-24">
        <VeitSpinner size="lg" label={t("loading")} />
      </div>
    );
  if (lamps.length === 0) return <>{empty}</>;
  return (
    <div className="flex flex-col gap-8">
      <div className={lampGridClass} aria-busy={list.busy}>
        {lamps.map((lamp) => (
          <LampCard key={lamp.id} lamp={lamp} showOwnerBadges={showOwnerBadges} />
        ))}
      </div>
      <LoadMoreSentinel
        hasMore={list.hasMore}
        busy={list.busy}
        error={error}
        onMore={list.more}
        endLabel={list.paged ? t("allLampsLoaded") : undefined}
        restoreScrollTop={list.restoredScrollTop}
        onScrollTop={list.rememberScrollTop}
      />
    </div>
  );
}

export function EmptyLamps({ title, description, action }: { title: string; description?: string; action?: ReactNode }) {
  return <VeitEmptyState title={title} description={description} action={action} className="py-16" />;
}

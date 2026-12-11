import type { ReactNode } from "react";
import { VeitAlert, VeitButton, VeitEmptyState, VeitGrid, VeitLoadMore, VeitSpinner, VeitTabBar } from "@veit/react-controls";
import { LampCard, LampPlaceholder } from "../../components/LampCard";
import { useI18n } from "../../i18n";
import type { LampSort } from "./lampFilters";
import type { useLampList } from "./useLampList";

export type LampListState = ReturnType<typeof useLampList>;

/** Bild der Leerzustände: eine Lampe auf der Bühne. */
export function LampEmptyMedia() {
  return (
    <div className="aspect-4/3 w-40 overflow-hidden rounded-xl bg-stage">
      <LampPlaceholder color="var(--primary)" />
    </div>
  );
}

/** Leerzustand einer Lampenliste (keine Lampen, keine Treffer, Lampe nicht gefunden). */
export function LampEmpty({ title, description, actions }: { title: string; description?: string; actions?: ReactNode }) {
  return <VeitEmptyState media={<LampEmptyMedia />} title={title} description={description} actions={actions} />;
}

/** Sortierung als Segment in der Filterleiste (wird zur Auswahl, wenn sie nicht passt). */
export function LampSortChoice({ value, onChange }: { value: LampSort; onChange: (sort: LampSort) => void }) {
  const { t, locale } = useI18n();
  return (
    <VeitTabBar<LampSort>
      variant="segmented"
      semantics="choice"
      value={value}
      onChange={onChange}
      ariaLabel={t("sortLabel")}
      locale={locale}
      items={[
        { id: "new", label: t("sortNew") },
        { id: "top", label: t("sortTop") },
        { id: "old", label: t("sortOld") },
      ]}
    />
  );
}

/** Trefferzahl für die Filterleiste („248 Lampen“); leer, solange nichts geladen ist. */
export function useLampCount(list: LampListState): string | undefined {
  const { t, tf, formatNumber } = useI18n();
  if (list.lamps === null) return undefined;
  return list.total === 1 ? t("galleryCountOne") : tf("galleryCount", { count: formatNumber(list.total, 0) });
}

/**
 * Raster mit Laden, Fehler, Leerzustand und Endlos-Scroll. `first` steht vor den Lampen (z. B. die Karte „Neue
 * Lampe“) und bleibt auch ohne Treffer stehen; dann folgt `empty` unter dem Raster.
 */
export function LampGrid({ list, empty, own, first }: { list: LampListState; empty: ReactNode; own?: boolean; first?: ReactNode }) {
  const { t, locale } = useI18n();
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
  if (lamps.length === 0 && !first) return <>{empty}</>;
  return (
    <div className="flex flex-col gap-8">
      <VeitGrid item="media" as="ul" ariaLabel={t("adminLamps")} busy={list.busy}>
        {first}
        {lamps.map((lamp) => (
          <LampCard key={lamp.id} lamp={lamp} own={own} />
        ))}
      </VeitGrid>
      {lamps.length === 0 ? (
        empty
      ) : (
        <VeitLoadMore
          hasMore={list.hasMore}
          busy={list.busy}
          error={error}
          onMore={list.more}
          endLabel={list.paged ? t("allLampsLoaded") : undefined}
          restoreScrollTop={list.restoredScrollTop}
          onScrollTop={list.rememberScrollTop}
          locale={locale}
        />
      )}
    </div>
  );
}

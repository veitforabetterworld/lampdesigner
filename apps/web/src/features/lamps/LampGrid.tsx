import type { ReactNode } from "react";
import { VeitAlert, VeitButton, VeitEmptyState, VeitSpinner } from "@veit/react-controls";
import type { LampSummary } from "../../api";
import { LampCard, lampGridClass } from "../../components/LampCard";
import { useI18n } from "../../i18n/I18nProvider";

/** Raster mit Laden, Fehler, Leerzustand und „Mehr laden“. */
export function LampGrid({
  lamps,
  error,
  busy,
  hasMore,
  onMore,
  empty,
  showOwnerBadges,
}: {
  lamps: LampSummary[] | null;
  error: string | null;
  busy: boolean;
  hasMore: boolean;
  onMore: () => void;
  empty: ReactNode;
  showOwnerBadges?: boolean;
}) {
  const { t } = useI18n();
  if (error && !lamps) return <VeitAlert>{error}</VeitAlert>;
  if (!lamps)
    return (
      <div className="grid place-items-center py-24">
        <VeitSpinner size="lg" label={t("loading")} />
      </div>
    );
  if (lamps.length === 0) return <>{empty}</>;
  return (
    <div className="flex flex-col gap-8">
      <div className={lampGridClass}>
        {lamps.map((lamp) => (
          <LampCard key={lamp.id} lamp={lamp} showOwnerBadges={showOwnerBadges} />
        ))}
      </div>
      {error && <VeitAlert>{error}</VeitAlert>}
      {hasMore && (
        <div className="flex justify-center">
          <VeitButton variant="secondary" disabled={busy} onClick={onMore}>
            {busy ? t("loading") : t("loadMore")}
          </VeitButton>
        </div>
      )}
    </div>
  );
}

export function EmptyLamps({ title, description, action }: { title: string; description?: string; action?: ReactNode }) {
  return <VeitEmptyState title={title} description={description} action={action} className="py-16" />;
}

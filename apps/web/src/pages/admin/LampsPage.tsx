import { useState } from "react";
import { Link } from "react-router-dom";
import { ExternalLink, Eye, EyeOff } from "lucide-react";
import {
  VeitAlert,
  VeitFilterBar,
  VeitIconButton,
  VeitList,
  VeitListItem,
  VeitLoadMore,
  VeitPage,
  VeitSpinner,
  VeitTabBar,
  useVeitToast,
} from "@veit/react-controls";
import { adminApi, type LampSummary } from "../../api";
import { LampPlaceholder, LampStatusBadges } from "../../components/LampCard";
import { errorText } from "../../errors";
import { LampEmpty, useLampCount } from "../../features/lamps/LampGrid";
import { adminFilterOptions, type AdminFilter } from "../../features/lamps/lampFilters";
import { useLampList } from "../../features/lamps/useLampList";
import { useI18n } from "../../i18n";

/** Kleines Vorschaubild vor der Zeile (Bühne, sonst der Platzhalter in der Farbe der Lampe). */
function Thumb({ lamp }: { lamp: LampSummary }) {
  const { tf } = useI18n();
  return (
    <span className="block aspect-4/3 w-16 overflow-hidden rounded-lg bg-stage">
      {lamp.preview_url ? (
        <img src={lamp.preview_url} alt={tf("previewOf", { name: lamp.name })} loading="lazy" decoding="async" className="size-full object-cover" />
      ) : (
        <LampPlaceholder color={lamp.color} />
      )}
    </span>
  );
}

/** Alle Lampen (auch private), mit Suche und Filter; Lampen aus der Galerie ausblenden und wieder einblenden. */
export function LampsPage() {
  const { t, formatDate, locale } = useI18n();
  const toast = useVeitToast();
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<AdminFilter>("all");
  const list = useLampList({ q, ...adminFilterOptions(filter) }, adminApi.lamps);
  const count = useLampCount(list);
  const [busy, setBusy] = useState<string | null>(null);

  const toggle = async (id: string, hidden: boolean) => {
    setBusy(id);
    try {
      await adminApi.setHidden(id, hidden);
      toast.show("success", hidden ? t("adminHiddenDone") : t("adminShown"));
      list.reload();
    } catch (e) {
      toast.show("error", errorText(e));
    } finally {
      setBusy(null);
    }
  };

  return (
    <VeitPage>
      <div className="flex flex-col gap-4">
        <VeitFilterBar
          sticky
          locale={locale}
          search={{ value: q, onChange: setQ, placeholder: t("searchPlaceholder") }}
          chips={
            <VeitTabBar<AdminFilter>
              variant="segmented"
              semantics="choice"
              value={filter}
              onChange={setFilter}
              ariaLabel={t("filterLabel")}
              locale={locale}
              items={[
                { id: "all", label: t("filterAll") },
                { id: "private", label: t("visibilityPrivate") },
                { id: "hidden", label: t("lampHidden") },
              ]}
            />
          }
          count={count}
        />
        {list.error && list.lamps === null && <VeitAlert>{list.error}</VeitAlert>}
        {list.lamps === null && !list.error && <VeitSpinner label={t("loading")} />}
        {list.lamps?.length === 0 && <LampEmpty title={t("searchEmpty")} />}
        {list.lamps && list.lamps.length > 0 && (
          <>
            <VeitList>
              {list.lamps.map((lamp) => (
                <VeitListItem
                  key={lamp.id}
                  leading={<Thumb lamp={lamp} />}
                  title={lamp.name}
                  meta={[lamp.author.name, formatDate(lamp.created_at)]}
                  badge={<LampStatusBadges lamp={lamp} />}
                  trailing={
                    <div className="flex items-center gap-1">
                      <VeitIconButton asChild variant="ghost" size="sm" label={t("open")} icon={<ExternalLink className="size-4" />}>
                        <Link to={`/lampe/${lamp.id}`} />
                      </VeitIconButton>
                      <VeitIconButton
                        variant="ghost"
                        size="sm"
                        disabled={busy === lamp.id}
                        label={lamp.hidden ? t("adminShow") : t("adminHide")}
                        icon={lamp.hidden ? <Eye className="size-4" /> : <EyeOff className="size-4" />}
                        onClick={() => void toggle(lamp.id, !lamp.hidden)}
                      />
                    </div>
                  }
                />
              ))}
            </VeitList>
            <VeitLoadMore
              hasMore={list.hasMore}
              busy={list.busy}
              error={list.error}
              onMore={list.more}
              restoreScrollTop={list.restoredScrollTop}
              onScrollTop={list.rememberScrollTop}
              locale={locale}
            />
          </>
        )}
      </div>
    </VeitPage>
  );
}

import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { ExternalLink, Eye, EyeOff, Search } from "lucide-react";
import {
  VeitAlert,

  VeitEmptyState,
  VeitIconButton,
  VeitInput,
  VeitList,
  VeitListItem,
  VeitPage,
  VeitSpinner,
  VeitStatusBadge,
  useVeitToast,
} from "@veit/react-controls";
import { adminApi } from "../../api";
import { errorText } from "../../errors";
import { LoadMoreSentinel } from "../../features/infinite/LoadMoreSentinel";
import { useLampList } from "../../features/lamps/useLampList";
import { useI18n } from "../../i18n";

/** Alle Lampen (auch private), mit Suche; Lampen aus der Galerie ausblenden und wieder einblenden. */
export function LampsPage() {
  const { t, tf, formatDate } = useI18n();
  const toast = useVeitToast();
  const navigate = useNavigate();
  const [q, setQ] = useState("");
  const list = useLampList({ q }, adminApi.lamps);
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
    <VeitPage width="narrow" className="pt-4">
      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="m-0 text-lg font-semibold">{tf("adminLampsTitle", { count: list.total })}</h2>
          <label className="relative block sm:w-64">
            <span className="sr-only">{t("search")}</span>
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <VeitInput className="h-10 pl-9" type="search" value={q} placeholder={t("searchPlaceholder")} onChange={(e) => setQ(e.target.value)} />
          </label>
        </div>
        {list.error && list.lamps === null && <VeitAlert>{list.error}</VeitAlert>}
        {list.lamps === null && !list.error && <VeitSpinner label={t("loading")} />}
        {list.lamps?.length === 0 && <VeitEmptyState embedded title={t("searchEmpty")} />}
        {list.lamps && list.lamps.length > 0 && (
          <div aria-busy={list.busy}>
          <VeitList>
            {list.lamps.map((lamp) => (
              <VeitListItem
                key={lamp.id}
                title={lamp.name}
                meta={`${lamp.author.name} · ${formatDate(lamp.created_at)}`}
                badge={
                  <>
                    {lamp.visibility === "private" && <VeitStatusBadge variant="neutral">{t("visibilityPrivate")}</VeitStatusBadge>}
                    {lamp.hidden && <VeitStatusBadge variant="warning">{t("lampHidden")}</VeitStatusBadge>}
                  </>
                }
                trailing={
                  <div className="flex items-center gap-1">
                  <VeitIconButton variant="ghost" size="sm" label={t("open")} icon={<ExternalLink className="size-4" />} onClick={() => navigate(`/lampe/${lamp.id}`)} />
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
          </div>
        )}
        {list.lamps && list.lamps.length > 0 && (
          <LoadMoreSentinel
            hasMore={list.hasMore}
            busy={list.busy}
            error={list.error}
            onMore={list.more}
            restoreScrollTop={list.restoredScrollTop}
            onScrollTop={list.rememberScrollTop}
          />
        )}
      </div>
    </VeitPage>
  );
}

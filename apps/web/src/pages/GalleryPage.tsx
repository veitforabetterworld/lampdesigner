import { useState } from "react";
import { Link } from "react-router-dom";
import { Plus } from "lucide-react";
import { VeitButton, VeitFilterBar, VeitPage } from "@veit/react-controls";
import { authClient, useAccount } from "../api";
import { LampEmpty, LampGrid, LampSortChoice, useLampCount } from "../features/lamps/LampGrid";
import type { LampSort } from "../features/lamps/lampFilters";
import { useLampList } from "../features/lamps/useLampList";
import { useI18n } from "../i18n";
import { Layout } from "./Layout";

/** Startseite: alle öffentlichen Lampen, groß, mit Suche, Sortierung und Trefferzahl. */
export function GalleryPage() {
  const { t, locale } = useI18n();
  const { user } = useAccount();
  const [sort, setSort] = useState<LampSort>("new");
  const [q, setQ] = useState("");
  const list = useLampList({ scope: "gallery", sort, q });
  const count = useLampCount(list);

  return (
    <Layout>
      <VeitPage
        width="wide"
        title={t("galleryTitle")}
        headerSize="display"
        description={t("galleryIntro")}
        locale={locale}
        actions={
          // Einstieg für alle: gestalten geht ohne Konto, angemeldet wird erst beim Speichern (EditorPage)
          <VeitButton asChild size="lg">
            <Link to="/neu" className="no-underline">
              <Plus className="size-4" aria-hidden />
              {t("designOwn")}
            </Link>
          </VeitButton>
        }
      >
        <div className="flex flex-col gap-4">
          <VeitFilterBar
            sticky
            locale={locale}
            search={{ value: q, onChange: setQ, placeholder: t("searchPlaceholder") }}
            chips={<LampSortChoice value={sort} onChange={setSort} />}
            count={count}
          />
          <LampGrid
            list={list}
            empty={
              <LampEmpty
                title={q ? t("searchEmpty") : t("galleryEmpty")}
                actions={
                  q ? undefined : (
                    <VeitButton asChild>
                      {user ? (
                        <Link to="/neu" className="no-underline">
                          {t("galleryStart")}
                        </Link>
                      ) : (
                        <a href={authClient.registerUrl("/neu")} className="no-underline">
                          {t("galleryStart")}
                        </a>
                      )}
                    </VeitButton>
                  )
                }
              />
            }
          />
        </div>
      </VeitPage>
    </Layout>
  );
}

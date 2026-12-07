import { useState } from "react";
import { Link } from "react-router-dom";
import { Plus, Search } from "lucide-react";
import { VeitButton, VeitInput, VeitTabBar } from "@veit/react-controls";
import { authClient, useAccount } from "../api";
import { EmptyLamps, LampGrid } from "../features/lamps/LampGrid";
import { useLampList } from "../features/lamps/useLampList";
import { useI18n } from "../i18n";
import { Layout } from "./Layout";

type Sort = "new" | "top" | "old";

/** Startseite: alle öffentlichen Lampen, groß, mit Suche und Sortierung. */
export function GalleryPage() {
  const { t } = useI18n();
  const { user } = useAccount();
  const [sort, setSort] = useState<Sort>("new");
  const [q, setQ] = useState("");
  const list = useLampList({ scope: "gallery", sort, q });

  return (
    <Layout>
      <div className="mx-auto flex w-full max-w-screen-2xl flex-col gap-6 px-3 py-6 sm:px-6 sm:py-10">
        <header className="flex flex-col gap-5 md:flex-row md:items-end md:justify-between">
          <div className="max-w-2xl">
            <h1 className="m-0 font-display text-3xl font-bold tracking-tight sm:text-5xl">{t("galleryTitle")}</h1>
            <p className="mb-0 mt-3 text-base text-muted-foreground sm:text-lg">{t("galleryIntro")}</p>
            {/* Einstieg für alle: gestalten geht ohne Konto, angemeldet wird erst beim Speichern (EditorPage) */}
            <VeitButton asChild size="lg" className="mt-5 rounded-full">
              <Link to="/neu" className="no-underline">
                <Plus className="size-4" aria-hidden />
                {t("designOwn")}
              </Link>
            </VeitButton>
          </div>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <label className="relative block sm:w-64">
              <span className="sr-only">{t("search")}</span>
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
              <VeitInput className="h-10 pl-9" type="search" value={q} placeholder={t("searchPlaceholder")} onChange={(e) => setQ(e.target.value)} />
            </label>
            <VeitTabBar<Sort>
              value={sort}
              onChange={setSort}
              ariaLabel={t("sortLabel")}
              className="border-b-0 pb-0"
              items={[
                { id: "new", label: t("sortNew") },
                { id: "top", label: t("sortTop") },
                { id: "old", label: t("sortOld") },
              ]}
            />
          </div>
        </header>
        <LampGrid
          list={list}
          empty={
            <EmptyLamps
              title={q ? t("searchEmpty") : t("galleryEmpty")}
              action={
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
              }
            />
          }
        />
      </div>
    </Layout>
  );
}

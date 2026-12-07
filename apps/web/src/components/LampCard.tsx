import { Link } from "react-router-dom";
import { EyeOff, GitFork, Lock } from "lucide-react";
import { VeitStatusBadge } from "@veit/react-controls";
import type { LampSummary } from "../api";
import { useI18n } from "../i18n";
import { StarDisplay } from "./Stars";

/** Platzhalter ohne Vorschaubild: ein stilisierter Schirm in der Farbe der Lampe. */
function Placeholder({ color }: { color: string }) {
  return (
    <svg viewBox="0 0 120 90" className="size-full" aria-hidden>
      <ellipse cx="60" cy="78" rx="26" ry="4" fill={color} opacity="0.25" />
      <path d="M44 18 C38 34 36 50 39 64 C41 72 49 76 60 76 C71 76 79 72 81 64 C84 50 82 34 76 18 Z" fill={color} opacity="0.85" />
      {/* theme-color-ignore: Glühbirne der Lampe, leuchtet in beiden Modi gleich */}
      <circle cx="60" cy="58" r="8" fill="#fff6e3" opacity="0.7" />
    </svg>
  );
}

/** Eine Lampe in der Galerie: großes Vorschaubild auf der dunklen Bühne, darunter Name, Autor und Sterne. */
export function LampCard({ lamp, showOwnerBadges = false }: { lamp: LampSummary; showOwnerBadges?: boolean }) {
  const { t, tf } = useI18n();
  return (
    <Link
      to={`/lampe/${lamp.id}`}
      className="group flex flex-col overflow-hidden rounded-2xl border border-border bg-card text-inherit no-underline shadow-sm transition hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-lg focus-visible:outline-2 focus-visible:outline-ring"
    >
      <div className="relative aspect-4/3 overflow-hidden bg-(--stage)">
        {lamp.preview_url ? (
          <img
            src={lamp.preview_url}
            alt={tf("previewOf", { name: lamp.name })}
            loading="lazy"
            decoding="async"
            className="size-full object-cover transition duration-500 group-hover:scale-105"
          />
        ) : (
          <Placeholder color={lamp.color} />
        )}
        {showOwnerBadges && (
          <div className="absolute left-2 top-2 flex flex-wrap gap-1">
            {lamp.visibility === "private" && (
              <VeitStatusBadge variant="neutral" icon={<Lock className="size-3" />}>
                {t("visibilityPrivate")}
              </VeitStatusBadge>
            )}
            {lamp.hidden && (
              <VeitStatusBadge variant="warning" icon={<EyeOff className="size-3" />}>
                {t("lampHidden")}
              </VeitStatusBadge>
            )}
          </div>
        )}
      </div>
      <div className="flex flex-col gap-1 px-3.5 pb-3.5 pt-3">
        <div className="flex items-start justify-between gap-2">
          <strong className="line-clamp-1 text-sm font-semibold">{lamp.name}</strong>
          {lamp.remix_of && <GitFork className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" aria-label={t("remixBadge")} />}
        </div>
        <div className="flex items-center justify-between gap-2">
          <span className="line-clamp-1 text-xs text-muted-foreground">{tf("byAuthor", { name: lamp.author.name })}</span>
          <StarDisplay average={lamp.rating.average} count={lamp.rating.count} />
        </div>
      </div>
    </Link>
  );
}

/** Raster der Lampen: auf dem Handy zwei Spalten, breit bis fünf. */
export const lampGridClass = "grid grid-cols-2 gap-3 sm:gap-5 md:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5";

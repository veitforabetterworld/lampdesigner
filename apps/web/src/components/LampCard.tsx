import { Link } from "react-router-dom";
import { EyeOff, GitFork, Lock } from "lucide-react";
import { VeitPanelCard, VeitRating, VeitStatusBadge } from "@veit/react-controls";
import type { LampSummary } from "../api";
import { useI18n } from "../i18n";

/** Platzhalter ohne Vorschaubild: ein stilisierter Schirm in der Farbe der Lampe. */
export function LampPlaceholder({ color }: { color: string }) {
  return (
    <svg viewBox="0 0 120 90" className="size-full" aria-hidden>
      <ellipse cx="60" cy="78" rx="26" ry="4" fill={color} opacity="0.25" />
      <path d="M44 18 C38 34 36 50 39 64 C41 72 49 76 60 76 C71 76 79 72 81 64 C84 50 82 34 76 18 Z" fill={color} opacity="0.85" />
      {/* theme-color-ignore: Glühbirne der Lampe, leuchtet in beiden Modi gleich */}
      <circle cx="60" cy="58" r="8" fill="#fff6e3" opacity="0.7" />
    </svg>
  );
}

/** Privat und Ausgeblendet als Abzeichen (über dem Bild bzw. in der Lampenansicht). */
export function LampStatusBadges({ lamp }: { lamp: Pick<LampSummary, "visibility" | "hidden"> }) {
  const { t } = useI18n();
  if (lamp.visibility !== "private" && !lamp.hidden) return null;
  return (
    <>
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
    </>
  );
}

/**
 * Eine Lampe im Raster: Vorschaubild auf der Bühne, Name, darunter Autor (bzw. bei eigenen Lampen die Sichtbarkeit)
 * und Sterne.
 */
export function LampCard({ lamp, own = false }: { lamp: LampSummary; own?: boolean }) {
  const { t, tf, locale } = useI18n();
  const who = own ? (lamp.visibility === "public" ? t("visibilityPublic") : t("onlyYou")) : tf("byAuthor", { name: lamp.author.name });
  return (
    <VeitPanelCard
      link={<Link to={`/lampe/${lamp.id}`} />}
      title={lamp.name}
      locale={locale}
      badges={lamp.remix_of ? <GitFork className="size-3.5 text-muted-foreground" aria-label={t("remixBadge")} /> : undefined}
      media={{
        src: lamp.preview_url ?? undefined,
        alt: tf("previewOf", { name: lamp.name }),
        aspect: "4/3",
        surface: "stage",
        fallback: <LampPlaceholder color={lamp.color} />,
      }}
      mediaBadges={own ? <LampStatusBadges lamp={lamp} /> : undefined}
      meta={
        <>
          <span className="line-clamp-1">{who}</span>
          <VeitRating value={lamp.rating.average} count={lamp.rating.count} size="sm" locale={locale} />
        </>
      }
    />
  );
}

import { Star } from "lucide-react";
import { VeitIconButton } from "@veit/react-controls";
import { useI18n } from "../i18n/I18nProvider";

const STARS = [1, 2, 3, 4, 5] as const;

/** Durchschnitt als Sterne (halbe Sterne gerundet) mit Zahl und Anzahl. */
export function StarDisplay({ average, count, size = "sm" }: { average: number | null; count: number; size?: "sm" | "md" }) {
  const { tf, formatNumber, t } = useI18n();
  const icon = size === "sm" ? "size-3.5" : "size-4.5";
  if (!count || average === null) return <span className="text-xs text-muted-foreground">{t("ratingNone")}</span>;
  const label = tf("ratingSummary", { average: formatNumber(average), count });
  return (
    <span className="inline-flex items-center gap-1.5" title={label} aria-label={label}>
      <span className="inline-flex items-center gap-0.5 text-primary" aria-hidden>
        {STARS.map((n) => (
          <Star key={n} className={`${icon} ${average >= n - 0.25 ? "fill-current" : average >= n - 0.75 ? "fill-current opacity-50" : "opacity-35"}`} />
        ))}
      </span>
      <span className="text-xs tabular-nums text-muted-foreground" aria-hidden>
        {formatNumber(average)} · {count}
      </span>
    </span>
  );
}

/** Eigene Bewertung: fünf Knöpfe; derselbe Stern noch einmal nimmt die Bewertung zurück. */
export function StarInput({ value, disabled, onChange }: { value: number | null; disabled?: boolean; onChange: (stars: number | null) => void }) {
  const { tf } = useI18n();
  return (
    <div className="flex items-center gap-0.5" role="group">
      {STARS.map((n) => (
        <VeitIconButton
          key={n}
          variant="ghost"
          size="sm"
          disabled={disabled}
          aria-pressed={value !== null && value >= n}
          label={tf("rateStars", { stars: n })}
          icon={<Star className={`size-6 text-primary ${value !== null && value >= n ? "fill-current" : ""}`} />}
          onClick={() => onChange(value === n ? null : n)}
        />
      ))}
    </div>
  );
}

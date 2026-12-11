import { useId, type ReactNode } from "react";
import { CircleAlert, CircleCheck, Info } from "lucide-react";
import {
  applyHoles,
  applyPattern,
  applyShape,
  otherModulations,
  readSimple,
  type Holes,
  type LampParams,
  type Pattern,
  type Shape,
  type SimpleSettings,
} from "@lampdesigner/lamp";
import { VeitColorInput, VeitField, VeitGrid, VeitInput, VeitNumberField, VeitSettingsToggleRow, WizardChoiceTile } from "@veit/react-controls";
import { useI18n, type MessageKey } from "../../i18n";
import type { EditorState } from "./EditorPanel";

/**
 * Einfacher Editor in vier Schritten (Form, Muster, Licht, Fertig): Bildkacheln und wenige Regler mit Alltagswörtern.
 * Schreibt über packages/lamp/src/simple.ts in die vollen Parameter; was die Profi-Einstellungen sonst noch setzen,
 * bleibt erhalten.
 */

export const STEPS = ["form", "pattern", "light", "done"] as const;
export type Step = (typeof STEPS)[number];
export const STEP_LABEL: Record<Step, MessageKey> = { form: "stepForm", pattern: "stepPattern", light: "stepLight", done: "stepDone" };

// theme-color-ignore: Materialfarben der Lampe (werden gespeichert), unabhängig vom Theme
const COLORS = ["#e0733f", "#f2c46d", "#eeeae4", "#3f8fb0", "#5e9b4c", "#8e6fc4", "#e5675f", "#3a3a3a"] as const;

/** Größte übliche Druckfläche (mm). */
const PRINT_BED = 220;

type Tile<T extends string> = { value: T; label: MessageKey; icon: string; filled?: boolean };

const SHAPE_TILES: Tile<Shape>[] = [
  { value: "cylinder", label: "shapeCylinder", icon: "M8 4 H26 V36 H8 Z", filled: true },
  { value: "vase", label: "shapeVase", icon: "M11 4 H23 C30 14 30 26 24 36 H10 C4 26 4 14 11 4 Z", filled: true },
  { value: "cone", label: "shapeCone", icon: "M12 4 H22 L30 36 H4 Z", filled: true },
  { value: "drop", label: "shapeDrop", icon: "M17 3 C26 14 30 26 26 36 H8 C4 26 8 14 17 3 Z", filled: true },
];
const PATTERN_TILES: Tile<Pattern>[] = [
  { value: "none", label: "patternNone", icon: "M9 6 V34 M25 6 V34" },
  { value: "waves", label: "patternWaves", icon: "M9 6 C14 12 4 18 9 24 C14 30 4 34 9 36 M25 6 C30 12 20 18 25 24 C30 30 20 34 25 36" },
  { value: "ribs", label: "patternRibs", icon: "M8 6 V34 M14 6 V34 M20 6 V34 M26 6 V34" },
  { value: "spiral", label: "patternSpiral", icon: "M6 30 L18 6 M12 34 L28 6 M20 34 L28 18" },
];
const HOLE_TILES: Tile<Holes>[] = [
  { value: "none", label: "holesNone", icon: "M8 4 H26 V36 H8 Z" },
  { value: "dots", label: "holesDots", icon: "M10 12 h4 M20 12 h4 M10 22 h4 M20 22 h4 M10 32 h4 M20 32 h4" },
  { value: "honeycomb", label: "holesHoneycomb", icon: "M8 10 h4 M20 10 h4 M14 20 h4 M26 20 h2 M8 30 h4 M20 30 h4" },
  { value: "slots", label: "holesSlots", icon: "M10 6 V34 M17 6 V34 M24 6 V34" },
];

/** Bildkacheln: eine Auswahl aus wenigen Möglichkeiten; `custom` = keine Kachel passt (von Hand gebaut). */
function ChoiceTiles<T extends string>({ tiles, value, onChange, customText }: { tiles: Tile<T>[]; value: T | "custom"; onChange: (value: T) => void; customText: string }) {
  const { t } = useI18n();
  return (
    <div className="flex flex-col gap-2">
      <VeitGrid item="choice-icon">
        {tiles.map((tile) => (
          <WizardChoiceTile
            key={tile.value}
            layout="stack-center"
            pressed={tile.value === value}
            onClick={() => onChange(tile.value)}
            icon={
              <svg width="34" height="40" viewBox="0 0 34 40" aria-hidden>
                <path
                  d={tile.icon}
                  fill={tile.filled ? "currentColor" : "none"}
                  stroke="currentColor"
                  strokeWidth={tile.filled ? 0 : 2.6}
                  strokeLinecap="round"
                />
              </svg>
            }
          >
            {t(tile.label)}
          </WizardChoiceTile>
        ))}
      </VeitGrid>
      {value === "custom" && <p className="m-0 text-sm text-muted-foreground">{customText}</p>}
    </div>
  );
}

/** Überschrift eines Schritts. */
function StepTitle({ children }: { children: ReactNode }) {
  return <h2 className="m-0 text-base font-semibold">{children}</h2>;
}

/** Felder rundherum und von unten nach oben so, dass Löcher etwa so hoch wie breit sind. */
function roundHoles(params: LampParams, cntX: number): LampParams {
  const [first, ...others] = params.circles;
  const circumference = Math.PI * 2 * Math.max(1, params.radius);
  const cntY = Math.max(3, Math.min(256, Math.round((cntX * params.height) / circumference)));
  return { ...params, circles: [{ ...first, holes: { ...first.holes, cntX, cntY } }, ...others] };
}

export function StepEditor({ step, state, onChange }: { step: Step; state: EditorState; onChange: (state: EditorState) => void }) {
  const { t, tf, formatNumber, locale } = useI18n();
  const nameId = useId();
  const p = state.params;
  const s = readSimple(p);
  const setParams = (params: LampParams) => onChange({ ...state, params });
  const patternWith = (patch: Partial<SimpleSettings>) => {
    const next = { ...s, ...patch };
    const pattern = next.pattern === "custom" ? "waves" : next.pattern;
    setParams(applyPattern(p, pattern, next.count, next.depth, next.twist));
  };
  const holesWith = (holes: Holes, size: number) => setParams(roundHoles(applyHoles(p, holes, size), p.circles[0].holes.cntX));
  const others = otherModulations(p);
  const cm = (mm: number) => formatNumber(mm / 10, mm % 10 === 0 ? 0 : 1);
  const depthText = s.depth === 0 ? t("depthNone") : s.depth < 4 ? t("depthLight") : s.depth < 8 ? t("depthClear") : t("depthStrong");
  const sizeText = s.holeSize < 4 ? t("holeSmall") : s.holeSize < 8 ? t("holeMedium") : t("holeLarge");
  const largest = Math.max(p.height, 2 * p.radius * 1.5);

  return (
    <div className="flex flex-col gap-5">
      {step === "form" && (
        <>
          <StepTitle>{t("formTitle")}</StepTitle>
          <ChoiceTiles tiles={SHAPE_TILES} value={s.shape} customText={t("shapeCustom")} onChange={(shape) => setParams(applyShape(p, shape))} />
          <VeitNumberField
            variant="simple"
            locale={locale}
            label={t("simpleHeight")}
            step={1}
            valueText={(v) => tf("simpleCm", { value: cm(v * 10) })}
            value={p.height / 10}
            min={8}
            max={30}
            onChange={(v) => setParams({ ...p, height: v * 10 })}
          />
          <VeitNumberField
            variant="simple"
            locale={locale}
            label={t("simpleWidth")}
            step={1}
            valueText={(v) => tf("simpleCm", { value: cm(v * 10) })}
            value={(p.radius * 2) / 10}
            min={4}
            max={20}
            onChange={(v) => setParams({ ...p, radius: v * 5 })}
          />
        </>
      )}

      {step === "pattern" && (
        <>
          <StepTitle>{t("patternTitle")}</StepTitle>
          <ChoiceTiles tiles={PATTERN_TILES} value={s.pattern} customText={t("patternCustom")} onChange={(pattern) => patternWith({ pattern, depth: s.depth || 4 })} />
          {s.pattern !== "none" && (
            <>
              <VeitNumberField
                variant="simple"
                locale={locale}
                label={t("patternCount")}
                valueText={(v) => formatNumber(v, 0)}
                value={s.count}
                min={2}
                max={24}
                step={1}
                onChange={(count) => patternWith({ count })}
              />
              <VeitNumberField
                variant="simple"
                locale={locale}
                label={t("patternDepth")}
                valueText={() => depthText}
                value={s.depth}
                min={0}
                max={10}
                step={1}
                onChange={(depth) => patternWith({ depth })}
              />
              {s.pattern === "spiral" && (
                <VeitNumberField
                  variant="simple"
                  locale={locale}
                  label={t("patternTwist")}
                  valueText={(v) => tf("twistValue", { value: formatNumber(v, 2) })}
                  value={s.twist}
                  min={0}
                  max={1}
                  step={0.05}
                  onChange={(twist) => patternWith({ twist })}
                />
              )}
            </>
          )}
        </>
      )}

      {step === "light" && (
        <>
          <StepTitle>{t("lightTitle")}</StepTitle>
          <ChoiceTiles tiles={HOLE_TILES} value={s.holes} customText={t("holesCustom")} onChange={(holes) => holesWith(holes, s.holes === "none" ? 5 : s.holeSize)} />
          {s.holes !== "none" && (
            <>
              <VeitNumberField
                variant="simple"
                locale={locale}
                label={t("holeSize")}
                step={1}
                valueText={() => sizeText}
                value={s.holeSize}
                min={1}
                max={10}
                onChange={(size) => holesWith(s.holes === "custom" ? "dots" : s.holes, size)}
              />
              <VeitNumberField
                variant="simple"
                locale={locale}
                label={t("holeCount")}
                valueText={(v) => formatNumber(v, 0)}
                value={p.circles[0].holes.cntX}
                min={12}
                max={72}
                step={2}
                onChange={(cntX) => setParams(roundHoles(p, cntX))}
              />
              <p className="m-0 flex items-start gap-2 text-sm text-muted-foreground">
                <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
                {t("rimHint")}
              </p>
            </>
          )}
        </>
      )}

      {step === "done" && (
        <>
          <StepTitle>{t("doneTitle")}</StepTitle>
          <VeitField label={t("fieldName")} htmlFor={nameId}>
            <VeitInput id={nameId} maxLength={80} value={state.name} placeholder={t("namePlaceholder")} onChange={(e) => onChange({ ...state, name: e.target.value })} />
          </VeitField>
          <VeitColorInput label={t("basicColor")} customLabel={t("basicColorCustom")} swatches={COLORS} value={p.color} onChange={(color) => setParams({ ...p, color })} />
          <VeitSettingsToggleRow
            variant="embed"
            label={t("showInGallery")}
            description={t("showInGalleryHint")}
            checked={state.visibility === "public"}
            onCheckedChange={(on) => onChange({ ...state, visibility: on ? "public" : "private" })}
          />
          <p className="m-0 flex items-start gap-2 text-sm text-muted-foreground">
            {largest <= PRINT_BED ? (
              <CircleCheck className="mt-0.5 size-4 shrink-0 text-success" aria-hidden />
            ) : (
              <CircleAlert className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden />
            )}
            {tf("printSize", { height: cm(p.height), width: cm(p.radius * 2) })} · {largest <= PRINT_BED ? t("printFits") : t("printTooBig")}
          </p>
        </>
      )}

      {others > 0 && step !== "done" && <p className="m-0 text-xs text-muted-foreground">{tf("customKept", { count: others })}</p>}
    </div>
  );
}

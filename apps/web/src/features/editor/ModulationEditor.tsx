import { Plus, Trash2 } from "lucide-react";
import { MODULATION_TYPES, WAVES, defaultSubModulation, type ModulationType, type SubModulation, type Wave } from "@lampdesigner/lamp";
import { useId } from "react";
import { VeitButton, VeitDisclosure, VeitField, VeitIconButton, VeitNumberField, VeitSelect, VeitSettingsToggleRow } from "@veit/react-controls";
import type { MessageKey } from "../../i18n/de";
import { useI18n } from "../../i18n";

/** Wert der Auswahl „alle Kreise“ (Radix-Select kennt keinen leeren Wert). */
const ALL = "__all__";

export const TYPE_LABEL: Record<ModulationType, MessageKey> = {
  radius: "modTypeRadius",
  radiusX: "modTypeRadiusX",
  radiusY: "modTypeRadiusY",
  offsetX: "modTypeOffsetX",
  offsetY: "modTypeOffsetY",
  rot: "modTypeRot",
};

const WAVE_LABEL: Record<Wave, MessageKey> = { sin: "waveSin", cos: "waveCos", lin: "waveLin" };

type SubKey = "modF" | "modX" | "modY";
const SUBS: Array<{ key: SubKey; label: MessageKey; hint: MessageKey }> = [
  { key: "modF", label: "modF", hint: "modFHint" },
  { key: "modX", label: "modX", hint: "modXHint" },
  { key: "modY", label: "modY", hint: "modYHint" },
];

/** Kurzfassung einer Welle im Kopf ihrer Gruppe: Stärke, Wellen rundherum × von unten nach oben. */
export function useWaveSummary() {
  const { tf, formatNumber } = useI18n();
  return (mod: SubModulation) => tf("waveSummary", { force: formatNumber(mod.force, 2), x: formatNumber(mod.cntX, 1), y: formatNumber(mod.cntY, 2) });
}

/** Die Felder einer Modulation (ohne Typ) samt ihrer Unter-Modulationen, rekursiv. */
export function ModulationFields({
  mod,
  onChange,
  circleNames,
  depth,
  type,
  onType,
}: {
  mod: SubModulation;
  onChange: (mod: SubModulation) => void;
  circleNames: string[];
  depth: number;
  type?: ModulationType;
  onType?: (type: ModulationType) => void;
}) {
  const { t, locale } = useI18n();
  const waveSummary = useWaveSummary();
  const typeId = useId();
  const waveId = useId();
  const circleId = useId();
  const set = <K extends keyof SubModulation>(key: K, value: SubModulation[K]) => onChange({ ...mod, [key]: value });
  const circleOptions = [
    { value: ALL, label: t("modCircleAll") },
    ...circleNames.filter((name, i, all) => name && all.indexOf(name) === i).map((name) => ({ value: name, label: name })),
  ];

  return (
    <>
      {type && onType && (
        <VeitField label={t("modType")} htmlFor={typeId}>
          <VeitSelect
            id={typeId}
            value={type}
            options={MODULATION_TYPES.map((value) => ({ value, label: t(TYPE_LABEL[value]) }))}
            onValueChange={(value) => onType(value as ModulationType)}
          />
        </VeitField>
      )}
      <VeitNumberField locale={locale} label={t("modForce")} hint={t("modForceHint")} value={mod.force} min={-2} max={2} step={0.01} hardMin={-100000} hardMax={100000} onChange={(v) => set("force", v)} />
      <VeitNumberField locale={locale} label={t("modCntX")} hint={t("modCntXHint")} value={mod.cntX} min={0} max={20} step={0.5} hardMin={-1000} hardMax={1000} onChange={(v) => set("cntX", v)} />
      <VeitNumberField locale={locale} label={t("modCntY")} hint={t("modCntYHint")} value={mod.cntY} min={0} max={10} step={0.02} hardMin={-1000} hardMax={1000} onChange={(v) => set("cntY", v)} />
      <VeitNumberField locale={locale} label={t("modStart")} hint={t("modStartHint")} value={mod.start} min={-0.5} max={0.5} step={0.01} hardMin={-1000} hardMax={1000} onChange={(v) => set("start", v)} />
      <VeitField label={t("modWave")} htmlFor={waveId}>
        <VeitSelect
          id={waveId}
          value={mod.wave}
          options={WAVES.map((value) => ({ value, label: t(WAVE_LABEL[value]) }))}
          onValueChange={(value) => set("wave", value as Wave)}
        />
      </VeitField>
      <VeitSettingsToggleRow variant="embed" label={t("modAbs")} description={t("modAbsHint")} checked={mod.abs} onCheckedChange={(v) => set("abs", v)} />
      {circleOptions.length > 2 && (
        <>
          <VeitField label={t("modCircle")} htmlFor={circleId}>
            <VeitSelect
              id={circleId}
              value={mod.circle && mod.circle !== "0" ? mod.circle : ALL}
              options={circleOptions}
              onValueChange={(value) => set("circle", value === ALL ? "" : value)}
            />
          </VeitField>
          {mod.circle && mod.circle !== "0" && (
            <VeitSettingsToggleRow variant="embed" label={t("modCBar")} checked={mod.cBar} onCheckedChange={(v) => set("cBar", v)} />
          )}
        </>
      )}
      {depth < 3 &&
        SUBS.map(({ key, label, hint }) => {
          const sub = mod[key];
          if (!sub) {
            return (
              <VeitField key={key} label={t(label)} hint={t(hint)}>
                <VeitButton variant="secondary" size="sm" onClick={() => set(key, defaultSubModulation())}>
                  <Plus className="size-3.5" aria-hidden />
                  {t(label)}
                </VeitButton>
              </VeitField>
            );
          }
          return (
            <VeitDisclosure
              key={key}
              nested
              defaultOpen
              title={t(label)}
              subtitle={waveSummary(sub)}
              trailing={<VeitIconButton variant="ghost" size="sm" label={t("remove")} icon={<Trash2 className="size-4" />} onClick={() => set(key, null)} />}
            >
              <ModulationFields mod={sub} onChange={(next) => set(key, next)} circleNames={circleNames} depth={depth + 1} />
            </VeitDisclosure>
          );
        })}
    </>
  );
}

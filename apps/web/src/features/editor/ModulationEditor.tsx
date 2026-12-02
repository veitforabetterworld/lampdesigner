import { Plus, Trash2 } from "lucide-react";
import { MODULATION_TYPES, WAVES, defaultSubModulation, type ModulationType, type SubModulation, type Wave } from "@lampdesigner/lamp";
import { VeitButton, VeitIconButton } from "@veit/react-controls";
import type { MessageKey } from "../../i18n/de";
import { useI18n } from "../../i18n/I18nProvider";
import { Group, NumberField, SelectField, ToggleField } from "./fields";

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
  const { t, formatNumber } = useI18n();
  const set = <K extends keyof SubModulation>(key: K, value: SubModulation[K]) => onChange({ ...mod, [key]: value });
  const circleOptions = [
    { value: ALL, label: t("modCircleAll") },
    ...circleNames.filter((name, i, all) => name && all.indexOf(name) === i).map((name) => ({ value: name, label: name })),
  ];

  return (
    <>
      {type && onType && (
        <SelectField
          label={t("modType")}
          value={type}
          options={MODULATION_TYPES.map((value) => ({ value, label: t(TYPE_LABEL[value]) }))}
          onChange={(value) => onType(value as ModulationType)}
        />
      )}
      <NumberField label={t("modForce")} hint={t("modForceHint")} value={mod.force} min={-2} max={2} step={0.01} hardMin={-100000} hardMax={100000} onChange={(v) => set("force", v)} />
      <NumberField label={t("modCntX")} hint={t("modCntXHint")} value={mod.cntX} min={0} max={20} step={0.5} hardMin={-1000} hardMax={1000} onChange={(v) => set("cntX", v)} />
      <NumberField label={t("modCntY")} hint={t("modCntYHint")} value={mod.cntY} min={0} max={10} step={0.02} hardMin={-1000} hardMax={1000} onChange={(v) => set("cntY", v)} />
      <NumberField label={t("modStart")} hint={t("modStartHint")} value={mod.start} min={-0.5} max={0.5} step={0.01} hardMin={-1000} hardMax={1000} onChange={(v) => set("start", v)} />
      <SelectField
        label={t("modWave")}
        value={mod.wave}
        options={WAVES.map((value) => ({ value, label: t(WAVE_LABEL[value]) }))}
        onChange={(value) => set("wave", value as Wave)}
      />
      <ToggleField label={t("modAbs")} hint={t("modAbsHint")} checked={mod.abs} onChange={(v) => set("abs", v)} />
      {circleOptions.length > 2 && (
        <>
          <SelectField
            label={t("modCircle")}
            value={mod.circle && mod.circle !== "0" ? mod.circle : ALL}
            options={circleOptions}
            onChange={(value) => set("circle", value === ALL ? "" : value)}
          />
          {mod.circle && mod.circle !== "0" && <ToggleField label={t("modCBar")} checked={mod.cBar} onChange={(v) => set("cBar", v)} />}
        </>
      )}
      {depth < 3 &&
        SUBS.map(({ key, label, hint }) => {
          const sub = mod[key];
          if (!sub) {
            return (
              <div key={key} className="flex items-center justify-between gap-3">
                <span className="text-xs text-muted-foreground">{t(hint)}</span>
                <VeitButton variant="secondary" size="sm" onClick={() => set(key, defaultSubModulation())}>
                  <Plus className="size-3.5" aria-hidden />
                  {t(label)}
                </VeitButton>
              </div>
            );
          }
          return (
            <Group
              key={key}
              nested
              defaultOpen
              title={t(label)}
              subtitle={`${formatNumber(sub.force, 2)} · ${formatNumber(sub.cntX, 1)} × ${formatNumber(sub.cntY, 2)}`}
              actions={<VeitIconButton variant="ghost" size="sm" label={t("remove")} icon={<Trash2 className="size-4" />} onClick={() => set(key, null)} />}
            >
              <ModulationFields mod={sub} onChange={(next) => set(key, next)} circleNames={circleNames} depth={depth + 1} />
            </Group>
          );
        })}
    </>
  );
}

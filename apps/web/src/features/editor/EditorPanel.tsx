import { useId } from "react";
import { Copy, Plus, Trash2 } from "lucide-react";
import { defaultCircle, defaultModulation, type LampParams } from "@lampdesigner/lamp";
import { VeitButton, VeitColorInput, VeitIconButton, VeitInput } from "@veit/react-controls";
import type { Visibility } from "../../api";
import { useI18n } from "../../i18n";
import { CircleFields } from "./CircleFields";
import { Group, NumberField, SelectField } from "./fields";
import { ModulationFields, TYPE_LABEL } from "./ModulationEditor";

// theme-color-ignore: Materialfarben der Lampe (werden gespeichert), unabhängig vom Theme
const COLORS = ["#f2c46d", "#eeeeee", "#f28c5c", "#e5675f", "#8fc1d6", "#25c0fc", "#9ccf8a", "#b48ee0", "#3a3a3a"] as const;

export type EditorState = { name: string; visibility: Visibility; params: LampParams };

/** Alle Einstellungen einer Lampe: Name, Sichtbarkeit, Grundform, Kreise, Modulationen. */
export function EditorPanel({ state, onChange }: { state: EditorState; onChange: (state: EditorState) => void }) {
  const { t, tf, formatNumber } = useI18n();
  const nameId = useId();
  const p = state.params;
  const setParams = (patch: Partial<LampParams>) => onChange({ ...state, params: { ...p, ...patch } });
  const circleNames = p.circles.map((c) => c.circle.name);
  const nextCircleName = () => {
    for (let n = p.circles.length + 1; ; n++) if (!circleNames.includes(String(n))) return String(n);
  };

  return (
    <div className="flex flex-col gap-3">
      <Group title={t("editorBasics")} defaultOpen>
        <div className="flex flex-col gap-1.5">
          <label htmlFor={nameId} className="text-sm font-medium">
            {t("fieldName")}
          </label>
          <VeitInput id={nameId} maxLength={80} value={state.name} placeholder={t("namePlaceholder")} onChange={(e) => onChange({ ...state, name: e.target.value })} />
        </div>
        <SelectField
          label={t("fieldVisibility")}
          value={state.visibility}
          options={[
            { value: "public", label: t("visibilityPublic") },
            { value: "private", label: t("visibilityPrivate") },
          ]}
          onChange={(value) => onChange({ ...state, visibility: value as Visibility })}
        />
        <NumberField label={t("basicHeight")} hint={t("basicHeightHint")} value={p.height} min={10} max={350} step={1} hardMin={1} hardMax={2000} unit="mm" onChange={(height) => setParams({ height })} />
        <NumberField label={t("basicRadius")} hint={t("basicRadiusHint")} value={p.radius} min={1} max={150} step={0.5} hardMin={0} hardMax={2000} unit="mm" onChange={(radius) => setParams({ radius })} />
        <NumberField label={t("basicBorder")} hint={t("basicBorderHint")} value={p.border} min={0} max={5} step={0.05} hardMax={50} unit="mm" onChange={(border) => setParams({ border })} />
        <NumberField label={t("basicRot")} value={p.rot} min={0} max={1} step={0.01} hardMin={-10} hardMax={10} onChange={(rot) => setParams({ rot })} />
        <VeitColorInput label={t("basicColor")} customLabel={t("basicColorCustom")} swatches={COLORS} value={p.color} onChange={(color) => setParams({ color })} />
      </Group>

      <section className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2 px-1">
          <h3 className="m-0 text-sm font-semibold">{t("editorCircles")}</h3>
          <VeitButton
            variant="secondary"
            size="sm"
            disabled={p.circles.length >= 32}
            onClick={() => setParams({ circles: [...p.circles, defaultCircle(nextCircleName())] })}
          >
            <Plus className="size-3.5" aria-hidden />
            {t("addCircle")}
          </VeitButton>
        </div>
        {p.circles.map((circle, index) => (
          <Group
            key={index}
            defaultOpen={p.circles.length === 1}
            title={tf("circleTitle", { name: circle.circle.name || String(index + 1) })}
            subtitle={tf("circleSubtitle", { cnt: circle.circle.cnt, x: circle.holes.cntX, y: circle.holes.cntY })}
            actions={
              <>
                <VeitIconButton
                  variant="ghost"
                  size="sm"
                  label={t("duplicate")}
                  icon={<Copy className="size-4" />}
                  disabled={p.circles.length >= 32}
                  onClick={() => {
                    const copy = { ...structuredClone(circle), circle: { ...circle.circle, name: nextCircleName() } };
                    setParams({ circles: [...p.circles.slice(0, index + 1), copy, ...p.circles.slice(index + 1)] });
                  }}
                />
                <VeitIconButton
                  variant="ghost"
                  size="sm"
                  label={t("remove")}
                  icon={<Trash2 className="size-4" />}
                  disabled={p.circles.length <= 1}
                  onClick={() => setParams({ circles: p.circles.filter((_, i) => i !== index) })}
                />
              </>
            }
          >
            <CircleFields circle={circle} onChange={(next) => setParams({ circles: p.circles.map((c, i) => (i === index ? next : c)) })} />
          </Group>
        ))}
      </section>

      <section className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2 px-1">
          <h3 className="m-0 text-sm font-semibold">{t("editorModulations")}</h3>
          <VeitButton
            variant="secondary"
            size="sm"
            disabled={p.modulations.length >= 64}
            onClick={() => setParams({ modulations: [...p.modulations, defaultModulation("radius")] })}
          >
            <Plus className="size-3.5" aria-hidden />
            {t("addModulation")}
          </VeitButton>
        </div>
        {p.modulations.length === 0 && <p className="m-0 px-1 text-xs text-muted-foreground">{t("modulationsEmpty")}</p>}
        {p.modulations.map((mod, index) => (
          <Group
            key={index}
            title={t(TYPE_LABEL[mod.type])}
            subtitle={`${formatNumber(mod.force, 2)} · ${formatNumber(mod.cntX, 1)} × ${formatNumber(mod.cntY, 2)}`}
            actions={
              <VeitIconButton
                variant="ghost"
                size="sm"
                label={t("remove")}
                icon={<Trash2 className="size-4" />}
                onClick={() => setParams({ modulations: p.modulations.filter((_, i) => i !== index) })}
              />
            }
          >
            <ModulationFields
              mod={mod}
              type={mod.type}
              depth={0}
              circleNames={circleNames}
              onType={(type) => setParams({ modulations: p.modulations.map((m, i) => (i === index ? { ...m, type } : m)) })}
              onChange={(next) => setParams({ modulations: p.modulations.map((m, i) => (i === index ? { ...next, type: m.type } : m)) })}
            />
          </Group>
        ))}
      </section>
    </div>
  );
}

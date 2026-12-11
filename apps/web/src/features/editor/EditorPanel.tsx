import { Copy, Plus, Trash2 } from "lucide-react";
import { defaultCircle, defaultModulation, type LampParams } from "@lampdesigner/lamp";
import { VeitButton, VeitDisclosure, VeitDisclosureGroup, VeitIconButton, VeitNumberField } from "@veit/react-controls";
import type { Visibility } from "../../api";
import { useI18n } from "../../i18n";
import { CircleFields } from "./CircleFields";
import { ModulationFields, TYPE_LABEL, useWaveSummary } from "./ModulationEditor";

export type EditorState = { name: string; visibility: Visibility; params: LampParams };

/** Überschrift eines Abschnitts der Profi-Einstellungen mit „+ …“ daneben. */
function SectionHead({ title, add, disabled, onAdd }: { title: string; add: string; disabled: boolean; onAdd: () => void }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <h3 className="m-0 text-sm font-semibold">{title}</h3>
      <VeitButton variant="secondary" size="sm" disabled={disabled} onClick={onAdd}>
        <Plus className="size-3.5" aria-hidden />
        {add}
      </VeitButton>
    </div>
  );
}

/**
 * Profi-Modus: jeder Wert der Lampe einzeln (Maße, Kreise aus Schirmen, alle Wellen) in aufklappbaren Gruppen. Name,
 * Sichtbarkeit und Farbe stehen im Schritt „Fertig“, der für beide Modi der Abschluss ist (StepEditor).
 */
export function EditorPanel({ state, onChange }: { state: EditorState; onChange: (state: EditorState) => void }) {
  const { t, tf, formatNumber, locale } = useI18n();
  const waveSummary = useWaveSummary();
  const p = state.params;
  const setParams = (patch: Partial<LampParams>) => onChange({ ...state, params: { ...p, ...patch } });
  const circleNames = p.circles.map((c) => c.circle.name);
  const nextCircleName = () => {
    for (let n = p.circles.length + 1; ; n++) if (!circleNames.includes(String(n))) return String(n);
  };

  return (
    <div className="flex flex-col gap-5">
      <p className="m-0 text-sm text-muted-foreground">{t("expertIntro")}</p>
      <VeitDisclosureGroup defaultOpen="basics">
        <VeitDisclosure
          id="basics"
          title={t("editorBasics")}
          subtitle={tf("basicsSummary", { height: tf("mm", { value: formatNumber(p.height) }), border: tf("mm", { value: formatNumber(p.border, 2) }) })}
        >
          <VeitNumberField locale={locale} label={t("basicHeight")} hint={t("basicHeightHint")} value={p.height} min={10} max={350} step={1} hardMin={1} hardMax={2000} unit="mm" onChange={(height) => setParams({ height })} />
          <VeitNumberField locale={locale} label={t("basicRadius")} hint={t("basicRadiusHint")} value={p.radius} min={1} max={150} step={0.5} hardMin={0} hardMax={2000} unit="mm" onChange={(radius) => setParams({ radius })} />
          <VeitNumberField locale={locale} label={t("basicBorder")} hint={t("basicBorderHint")} value={p.border} min={0} max={5} step={0.05} hardMax={50} unit="mm" onChange={(border) => setParams({ border })} />
          <VeitNumberField locale={locale} label={t("basicRot")} value={p.rot} min={0} max={1} step={0.01} hardMin={-10} hardMax={10} onChange={(rot) => setParams({ rot })} />
        </VeitDisclosure>
      </VeitDisclosureGroup>

      <section className="flex flex-col gap-2">
        <SectionHead
          title={t("editorCircles")}
          add={t("addCircle")}
          disabled={p.circles.length >= 32}
          onAdd={() => setParams({ circles: [...p.circles, defaultCircle(nextCircleName())] })}
        />
        {p.circles.map((circle, index) => (
          <VeitDisclosure
            key={index}
            defaultOpen={p.circles.length === 1}
            title={tf("circleTitle", { name: circle.circle.name || String(index + 1) })}
            subtitle={tf("circleSubtitle", { cnt: circle.circle.cnt, x: circle.holes.cntX, y: circle.holes.cntY })}
            trailing={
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
          </VeitDisclosure>
        ))}
      </section>

      <section className="flex flex-col gap-2">
        <SectionHead
          title={t("editorModulations")}
          add={t("addModulation")}
          disabled={p.modulations.length >= 64}
          onAdd={() => setParams({ modulations: [...p.modulations, defaultModulation("radius")] })}
        />
        {p.modulations.length === 0 && <p className="m-0 text-sm text-muted-foreground">{t("modulationsEmpty")}</p>}
        {p.modulations.map((mod, index) => (
          <VeitDisclosure
            key={index}
            title={t(TYPE_LABEL[mod.type])}
            subtitle={waveSummary(mod)}
            trailing={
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
          </VeitDisclosure>
        ))}
      </section>
    </div>
  );
}

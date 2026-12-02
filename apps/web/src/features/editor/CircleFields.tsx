import type { Circle } from "@lampdesigner/lamp";
import { VeitInput } from "@veit/react-controls";
import { useId } from "react";
import { useI18n } from "../../i18n/I18nProvider";
import { NumberField } from "./fields";

/** Ein Kreis aus Lampen: Kreis, Abweichungen der Lampen, Löcher (Felder wie im alten Formular). */
export function CircleFields({ circle, onChange }: { circle: Circle; onChange: (circle: Circle) => void }) {
  const { t } = useI18n();
  const nameId = useId();
  const c = circle.circle;
  const v = circle.vase;
  const h = circle.holes;
  const setCircle = (patch: Partial<Circle["circle"]>) => onChange({ ...circle, circle: { ...c, ...patch } });
  const setVase = (patch: Partial<Circle["vase"]>) => onChange({ ...circle, vase: { ...v, ...patch } });
  const setHoles = (patch: Partial<Circle["holes"]>) => onChange({ ...circle, holes: { ...h, ...patch } });

  return (
    <>
      <div className="flex items-center justify-between gap-3">
        <label htmlFor={nameId} className="text-sm font-medium">
          {t("circleName")}
        </label>
        <div className="w-44"><VeitInput id={nameId} className="h-8 px-2 text-sm" maxLength={80} value={c.name} onChange={(e) => setCircle({ name: e.target.value })} /></div>
      </div>
      <NumberField label={t("circleCnt")} hint={t("circleCntHint")} value={c.cnt} min={1} max={50} step={1} hardMax={100} integer onChange={(cnt) => setCircle({ cnt })} />
      <NumberField label={t("circleRad")} value={c.rad} min={0} max={200} step={1} hardMin={-1000} hardMax={1000} unit="mm" onChange={(rad) => setCircle({ rad })} />
      <NumberField label={t("circleRot")} value={c.rot} min={0} max={1} step={0.01} hardMin={-10} hardMax={10} onChange={(rot) => setCircle({ rot })} />

      <h4 className="m-0 mt-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{t("circleLamp")}</h4>
      <NumberField label={t("vaseHeight")} hint={t("vaseDeviationHint")} value={v.height} min={-1} max={1} step={0.01} hardMax={10} onChange={(height) => setVase({ height })} />
      <NumberField label={t("vaseRadius")} value={v.radius} min={-1} max={1} step={0.01} hardMax={10} onChange={(radius) => setVase({ radius })} />
      <NumberField label={t("vaseRadiusX")} value={v.radiusX} min={-1} max={1} step={0.01} hardMin={-10} hardMax={10} onChange={(radiusX) => setVase({ radiusX })} />
      <NumberField label={t("vaseRadiusY")} value={v.radiusY} min={-1} max={1} step={0.01} hardMin={-10} hardMax={10} onChange={(radiusY) => setVase({ radiusY })} />
      <NumberField label={t("vaseBorder")} value={v.border} min={-1} max={1} step={0.05} hardMax={10} onChange={(border) => setVase({ border })} />
      <NumberField label={t("vaseRot")} value={v.rot} min={0} max={1} step={0.01} hardMin={-10} hardMax={10} onChange={(rot) => setVase({ rot })} />
      <NumberField label={t("vaseDome")} hint={t("vaseDomeHint")} value={v.dome} min={0} max={100} step={1} hardMax={1000} unit="mm" onChange={(dome) => setVase({ dome })} />
      {v.dome > 0 && (
        <NumberField label={t("vaseDomeSteps")} value={v.domeSteps} min={1} max={20} step={1} hardMax={64} integer onChange={(domeSteps) => setVase({ domeSteps })} />
      )}

      <h4 className="m-0 mt-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{t("circleHoles")}</h4>
      <NumberField label={t("holesCntX")} hint={t("holesCntHint")} value={h.cntX} min={1} max={96} step={1} hardMax={256} integer onChange={(cntX) => setHoles({ cntX })} />
      <NumberField label={t("holesCntY")} value={h.cntY} min={1} max={96} step={1} hardMax={256} integer onChange={(cntY) => setHoles({ cntY })} />
      <NumberField label={t("holesRadX")} hint={t("holesRadHint")} value={h.radX} min={0} max={1} step={0.01} onChange={(radX) => setHoles({ radX })} />
      <NumberField label={t("holesRadY")} value={h.radY} min={0} max={1} step={0.01} onChange={(radY) => setHoles({ radY })} />
      <NumberField label={t("holesBRadX")} hint={t("holesBRadHint")} value={h.bRadX} min={0} max={1} step={0.01} onChange={(bRadX) => setHoles({ bRadX })} />
      <NumberField label={t("holesBRadY")} value={h.bRadY} min={0} max={1} step={0.01} onChange={(bRadY) => setHoles({ bRadY })} />
      <NumberField label={t("holesVariety")} hint={t("holesVarietyHint")} value={h.variety} min={0} max={1} step={0.05} hardMin={-1} onChange={(variety) => setHoles({ variety })} />
      <NumberField label={t("holesSteps")} hint={t("holesStepsHint")} value={h.steps} min={1} max={8} step={1} hardMax={16} integer onChange={(steps) => setHoles({ steps })} />
    </>
  );
}

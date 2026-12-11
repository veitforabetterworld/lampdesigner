import type { Circle } from "@lampdesigner/lamp";
import { VeitDisclosure, VeitField, VeitInput, VeitNumberField } from "@veit/react-controls";
import { useId } from "react";
import { useI18n } from "../../i18n";

/** Ein Kreis aus Lampen: Kreis, Abweichungen der Lampen, Löcher (Felder wie im alten Formular). */
export function CircleFields({ circle, onChange }: { circle: Circle; onChange: (circle: Circle) => void }) {
  const { t, locale } = useI18n();
  const nameId = useId();
  const c = circle.circle;
  const v = circle.vase;
  const h = circle.holes;
  const setCircle = (patch: Partial<Circle["circle"]>) => onChange({ ...circle, circle: { ...c, ...patch } });
  const setVase = (patch: Partial<Circle["vase"]>) => onChange({ ...circle, vase: { ...v, ...patch } });
  const setHoles = (patch: Partial<Circle["holes"]>) => onChange({ ...circle, holes: { ...h, ...patch } });

  return (
    <>
      <VeitField label={t("circleName")} htmlFor={nameId}>
        <VeitInput id={nameId} maxLength={80} value={c.name} onChange={(e) => setCircle({ name: e.target.value })} />
      </VeitField>
      <VeitNumberField locale={locale} label={t("circleCnt")} hint={t("circleCntHint")} value={c.cnt} min={1} max={50} step={1} hardMax={100} integer onChange={(cnt) => setCircle({ cnt })} />
      <VeitNumberField locale={locale} label={t("circleRad")} value={c.rad} min={0} max={200} step={1} hardMin={-1000} hardMax={1000} unit="mm" onChange={(rad) => setCircle({ rad })} />
      <VeitNumberField locale={locale} label={t("circleRot")} value={c.rot} min={0} max={1} step={0.01} hardMin={-10} hardMax={10} onChange={(rot) => setCircle({ rot })} />

      <VeitDisclosure nested title={t("circleLamp")}>
        <VeitNumberField locale={locale} label={t("vaseHeight")} hint={t("vaseDeviationHint")} value={v.height} min={-1} max={1} step={0.01} hardMax={10} onChange={(height) => setVase({ height })} />
        <VeitNumberField locale={locale} label={t("vaseRadius")} value={v.radius} min={-1} max={1} step={0.01} hardMax={10} onChange={(radius) => setVase({ radius })} />
        <VeitNumberField locale={locale} label={t("vaseRadiusX")} value={v.radiusX} min={-1} max={1} step={0.01} hardMin={-10} hardMax={10} onChange={(radiusX) => setVase({ radiusX })} />
        <VeitNumberField locale={locale} label={t("vaseRadiusY")} value={v.radiusY} min={-1} max={1} step={0.01} hardMin={-10} hardMax={10} onChange={(radiusY) => setVase({ radiusY })} />
        <VeitNumberField locale={locale} label={t("vaseBorder")} value={v.border} min={-1} max={1} step={0.05} hardMax={10} onChange={(border) => setVase({ border })} />
        <VeitNumberField locale={locale} label={t("vaseRot")} value={v.rot} min={0} max={1} step={0.01} hardMin={-10} hardMax={10} onChange={(rot) => setVase({ rot })} />
        <VeitNumberField locale={locale} label={t("vaseDome")} hint={t("vaseDomeHint")} value={v.dome} min={0} max={100} step={1} hardMax={1000} unit="mm" onChange={(dome) => setVase({ dome })} />
        {v.dome > 0 && (
          <VeitNumberField locale={locale} label={t("vaseDomeSteps")} value={v.domeSteps} min={1} max={20} step={1} hardMax={64} integer onChange={(domeSteps) => setVase({ domeSteps })} />
        )}
      </VeitDisclosure>

      <VeitDisclosure nested title={t("circleHoles")}>
        <VeitNumberField locale={locale} label={t("holesCntX")} hint={t("holesCntHint")} value={h.cntX} min={1} max={96} step={1} hardMax={256} integer onChange={(cntX) => setHoles({ cntX })} />
        <VeitNumberField locale={locale} label={t("holesCntY")} value={h.cntY} min={1} max={96} step={1} hardMax={256} integer onChange={(cntY) => setHoles({ cntY })} />
        <VeitNumberField locale={locale} label={t("holesRadX")} hint={t("holesRadHint")} value={h.radX} min={0} max={1} step={0.01} onChange={(radX) => setHoles({ radX })} />
        <VeitNumberField locale={locale} label={t("holesRadY")} value={h.radY} min={0} max={1} step={0.01} onChange={(radY) => setHoles({ radY })} />
        <VeitNumberField locale={locale} label={t("holesBRadX")} hint={t("holesBRadHint")} value={h.bRadX} min={0} max={1} step={0.01} onChange={(bRadX) => setHoles({ bRadX })} />
        <VeitNumberField locale={locale} label={t("holesBRadY")} value={h.bRadY} min={0} max={1} step={0.01} onChange={(bRadY) => setHoles({ bRadY })} />
        <VeitNumberField locale={locale} label={t("holesVariety")} hint={t("holesVarietyHint")} value={h.variety} min={0} max={1} step={0.05} hardMin={-1} onChange={(variety) => setHoles({ variety })} />
        <VeitNumberField locale={locale} label={t("holesSteps")} hint={t("holesStepsHint")} value={h.steps} min={1} max={8} step={1} hardMax={16} integer onChange={(steps) => setHoles({ steps })} />
      </VeitDisclosure>
    </>
  );
}

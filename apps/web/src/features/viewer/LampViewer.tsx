import { useEffect, useImperativeHandle, useRef, useState, type Ref } from "react";
import type { LampParams } from "@lampdesigner/lamp";
import { useVeitTheme } from "@veit/react-theme";
import { useI18n } from "../../i18n";
import { LampScene } from "./scene";

export type LampViewerHandle = {
  /** Vorschaubild in Einheitsansicht (WebP oder PNG mit durchsichtigem Grund, 4:3). */
  capturePreview(): Promise<Blob>;
};

export type LampViewerProps = {
  params: LampParams;
  autoRotate?: boolean;
  wireframe?: boolean;
  className?: string;
  /** Wird nach jedem Neubau mit der Zahl der Dreiecke gerufen (0 = zu komplex für die Vorschau). */
  onBuilt?: (info: { triangles: number; tooComplex: boolean }) => void;
  ref?: Ref<LampViewerHandle>;
};

/** Verzögerung, bis nach einer Änderung im Editor neu gebaut wird (Regler ziehen). */
const REBUILD_DELAY_MS = 90;

/**
 * 3D-Ansicht einer Lampe (three.js in React gekapselt): Drehen, Zoomen, Verschieben mit Maus und Fingern. Baut die
 * Lampe neu, wenn sich die Parameter ändern; die Kamera bleibt dabei stehen.
 */
export function LampViewer({ params, autoRotate = false, wireframe = false, className = "relative", onBuilt, ref }: LampViewerProps) {
  const { t } = useI18n();
  const { resolved } = useVeitTheme();
  const host = useRef<HTMLDivElement>(null);
  const scene = useRef<LampScene | null>(null);
  const [failed, setFailed] = useState(false);
  const built = useRef(onBuilt);
  built.current = onBuilt;

  useEffect(() => {
    const element = host.current;
    if (!element) return;
    let instance: LampScene;
    try {
      instance = new LampScene(element, { autoRotate });
    } catch {
      setFailed(true);
      return;
    }
    scene.current = instance;
    const observer = new ResizeObserver(() => instance.resize());
    observer.observe(element);
    return () => {
      observer.disconnect();
      instance.dispose();
      scene.current = null;
    };
    // Die Szene entsteht einmal; autoRotate setzt der nächste Effekt.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => scene.current?.setAutoRotate(autoRotate), [autoRotate]);
  useEffect(() => scene.current?.setWireframe(wireframe), [wireframe]);
  // Bodenfarbe hängt am Theme: nach dem Wechsel hell/dunkel neu aus brand.css lesen.
  useEffect(() => scene.current?.refreshTheme(), [resolved]);

  const first = useRef(true);
  useEffect(() => {
    const instance = scene.current;
    if (!instance) return;
    const build = () => built.current?.(instance.setLamp(params, false));
    if (first.current) {
      first.current = false;
      build();
      return;
    }
    const timer = setTimeout(build, REBUILD_DELAY_MS);
    return () => clearTimeout(timer);
  }, [params]);

  useImperativeHandle(ref, () => ({
    capturePreview: () => {
      if (!scene.current) return Promise.reject(new Error("no scene"));
      return scene.current.capturePreview();
    },
  }));

  return (
    <div className={`overflow-hidden bg-(--stage) ${className}`.trim()} role="img" aria-label={t("viewerLabel")}>
      <div ref={host} className="absolute inset-0" />
      {failed && (
        <p className="absolute inset-0 m-0 grid place-items-center p-6 text-center text-sm text-muted-foreground">{t("viewerNoWebgl")}</p>
      )}
    </div>
  );
}

import { lazy, Suspense } from "react";
import { VeitSpinner } from "@veit/react-controls";
import { useI18n } from "../../i18n/I18nProvider";
import type { LampViewerProps } from "./LampViewer";

// three.js steckt nur im Chunk der 3D-Ansicht; er lädt erst, wenn eine Seite den Viewer wirklich zeigt.
const LampViewer = lazy(() => import("./LampViewer").then((module) => ({ default: module.LampViewer })));

/** Die 3D-Ansicht, nachgeladen; bis three.js da ist, dreht sich an ihrer Stelle der Spinner. */
export function LazyLampViewer(props: LampViewerProps) {
  const { t } = useI18n();
  const className = props.className ?? "relative";
  return (
    <Suspense
      fallback={
        <div className={`grid place-items-center bg-(--stage) ${className}`}>
          <VeitSpinner size="lg" label={t("loading")} />
        </div>
      }
    >
      <LampViewer {...props} />
    </Suspense>
  );
}

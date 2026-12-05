import { lampParamsSchema } from "@lampdesigner/lamp";
import { LampScene, PREVIEW_HEIGHT, PREVIEW_WIDTH } from "./scene";

/**
 * Einstieg von tools/render-previews.html (Massen-Neuexport, scripts/render-previews.mjs): eine Szene für alle Lampen,
 * jede wird mit LampScene.capturePreview() aufgenommen, genau wie beim Speichern im Editor. Das Skript ruft
 * window.renderLampPreview(params) und bekommt das Bild als Base64 zurück.
 */

type RenderResult = { mime: string; base64: string; triangles: number };

declare global {
  interface Window {
    renderLampPreview?: (params: unknown) => Promise<RenderResult>;
  }
}

const host = document.getElementById("host");
if (host) {
  const scene = new LampScene(host);
  window.renderLampPreview = async (raw: unknown) => {
    const params = lampParamsSchema.parse(raw);
    const built = scene.setLamp(params, true);
    if (built.tooComplex) throw new Error("too complex for the viewer");
    const blob = await scene.capturePreview();
    const bytes = new Uint8Array(await blob.arrayBuffer());
    let binary = "";
    for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return { mime: blob.type, base64: btoa(binary), triangles: built.triangles };
  };
  document.title = `ready ${PREVIEW_WIDTH}x${PREVIEW_HEIGHT}`;
}

import type { LinkPreviewImage, LinkPreviewManifest, LinkPreviewText } from "@veit/link-preview";
import { de, type MessageKey } from "./de";
import { en } from "./en";

/**
 * Linkvorschau beim Teilen (WhatsApp, Facebook, Signal …): Seiten mit Titel, Beschreibung und Bild aus den Katalogen.
 * vite.config.ts legt daraus link-preview.json in den Build (@veit/link-preview/vite); die API setzt die Tags je URL
 * ein und füllt {name} und {author} öffentlicher Lampen samt ihrem Vorschaubild (apps/api/src/linkPreview.ts). Das
 * Bild der übrigen Seiten (1200×630, public/og/start.jpg) erzeugt pnpm --filter @lampdesigner/web og.
 */

export const LINK_PREVIEW_ORIGIN = "https://lampdesigner.veitgoetz.de";

const text = (key: MessageKey): LinkPreviewText => ({ de: de[key], en: en[key] });

export function buildLinkPreviewManifest(origin: string): LinkPreviewManifest {
  const image: LinkPreviewImage = { url: "/og/start.jpg", width: 1200, height: 630, type: "image/jpeg", alt: text("lpHomeImage") };
  const site = text("lpSiteDescription");
  const lamp = { title: text("lpLampTitle"), description: text("lpLampDescription"), image, resolvedImageAlt: text("lpLampImage"), type: "article", resolve: "lamp" };
  return {
    version: 1,
    origin,
    siteName: text("appName"),
    locales: { de: "de_DE", en: "en_US" },
    fallback: "/",
    pages: [
      { path: "/", title: text("lpHomeTitle"), description: site, image },
      { path: "/neu", title: text("newLamp"), description: text("lpNewDescription"), image },
      { path: "/lampe/:id", ...lamp },
      { path: "/lampe/:id/bearbeiten", ...lamp },
    ],
  };
}

import { resolve } from "node:path";
import type { FastifyInstance } from "fastify";
import { createLinkPreviewServer, registerLinkPreviewRoute } from "@veit/link-preview/server";
import { env } from "./env.js";
import { getLamp } from "./lamps.js";
import { ROOT } from "./paths.js";

/**
 * Linkvorschau beim Teilen (@veit/link-preview): nginx reicht Seitenaufrufe von Crawlern (WhatsApp, Facebook, Signal …)
 * an GET {prefix}/link-preview, die URL im Header X-Link-Preview-Path. Antwort ist index.html der gebauten Web-App mit
 * Titel, Beschreibung und Bild der URL; Seiten und Texte aus apps/web/dist/link-preview.json (Build,
 * apps/web/src/i18n/linkPreview.ts). Lampen füllen {name} und {author} und zeigen ihr Vorschaubild, nur öffentliche;
 * private, ausgeblendete und unbekannte zeigen die Vorschau der Galerie.
 */
export function registerLinkPreview(app: FastifyInstance, prefix: string): void {
  const server = createLinkPreviewServer({
    webRoot: resolve(ROOT, "apps/web/dist"),
    origin: env.publicUrl,
    resolvers: {
      lamp: async ({ id }) => {
        try {
          const lamp = await getLamp(id, null);
          return { values: { name: lamp.name, author: lamp.author.name }, ...(lamp.preview_url ? { image: { url: lamp.preview_url, type: "image/png" } } : {}) };
        } catch {
          return null;
        }
      },
    },
  });
  registerLinkPreviewRoute(app, `${prefix}/link-preview`, server);
}

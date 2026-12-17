/**
 * Vorschaubild für die Linkvorschau (1200×630, public/og/start.jpg): Galerie, Editor und Lampen ohne eigenes
 * Vorschaubild. Aufbau und Rendern aus @veit/link-preview/cards (Chromium von Playwright oder installiertes
 * Chrome/Edge); Texte aus den Katalogen, Farben wie src/brand.css (dunkel). Welche Seite welches Bild zeigt, steht in
 * src/i18n/linkPreview.ts.
 *
 *   pnpm --filter @lampdesigner/web og
 */
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { renderLinkPreviewCards } from "@veit/link-preview/cards";
import { chromium } from "playwright-core";
import { createServer } from "vite";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const pub = (file) => resolve(root, "public", file);

const server = await createServer({ root, configFile: false, server: { middlewareMode: true }, logLevel: "error" });
const { de } = await server.ssrLoadModule("/src/i18n/de.ts");
await server.close();

// Das Zeichen der App groß, mit warmem Licht (ohne den Hintergrund des App-Icons).
const mark = readFileSync(pub("app-mark.svg"), "utf8").replace("<svg ", '<svg width="440" height="440" ');
const art = `<div style="position:relative;width:560px;height:630px;display:flex;align-items:center;justify-content:center">
  <div style="position:absolute;width:520px;height:520px;border-radius:50%;background:radial-gradient(circle,#f2b45c55 0,#f2b45c14 45%,transparent 70%)"></div>
  <div style="position:relative;filter:drop-shadow(0 20px 40px rgba(0,0,0,.5))">${mark}</div>
</div>`;

const written = await renderLinkPreviewCards({
  chromium,
  theme: {
    brand: de.appName,
    logo: pub("app-icon.svg"),
    background: "#16120f",
    foreground: "#f4ede3",
    muted: "#c9bcab",
    accent: "#f2b45c",
  },
  cards: [{ file: "start.jpg", title: de.galleryTitle, subtitle: de.lpSiteDescription, art }],
  outDir: pub("og"),
});
for (const { file, kb } of written) console.log(`${file.slice(root.length + 1)} ${kb} kB`);

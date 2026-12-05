#!/usr/bin/env node
/**
 * Vorschaubilder aller Lampen neu rendern, mit genau der Szene des Editors (src/features/viewer/scene.ts,
 * LampScene.capturePreview): Vite liefert tools/render-previews.html aus, ein Chromium ohne Fenster (Edge oder Chrome
 * des Rechners über playwright-core) rendert jede Lampe. Ablauf auf Produktion: scripts/previews-neu-export.sh.
 *
 *   node apps/web/scripts/render-previews.mjs --input lamps.json --out <ordner>
 *   node apps/web/scripts/render-previews.mjs --api https://lampdesigner.veitgoetz.de --out <ordner>   (nur Galerie)
 *
 * --input   Export von `previews export` (alle Lampen, auch private)
 * --api     stattdessen die öffentliche Galerie einer laufenden Instanz lesen (nur lesend, zum Ausprobieren)
 * --only    Komma-Liste von Lampen-IDs
 * --browser Pfad zu chrome/msedge/chromium (sonst CHROME_PATH oder die üblichen Installationsorte)
 *
 * Ergebnis: <out>/<id>.webp (oder .png), <out>/manifest.json (Eingabe für `previews import`), <out>/render.log.
 * Idempotent: Lampen, deren Parameter und Stand (updated_at) sich seit dem letzten Lauf nicht geändert haben, werden
 * nicht neu gerendert (--force rendert alle).
 */
import { createHash } from "node:crypto";
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { chromium } from "playwright-core";
import { createServer } from "vite";

/** Bei Änderungen an Kamera, Licht oder Format erhöhen: dann rendert ein erneuter Lauf alle Lampen neu. */
const RENDER_VERSION = 1;

const webRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");

const { values } = parseArgs({
  options: {
    input: { type: "string" },
    api: { type: "string" },
    out: { type: "string" },
    only: { type: "string" },
    browser: { type: "string" },
    force: { type: "boolean" },
  },
});

if (!values.out || (!values.input && !values.api)) {
  console.error("render-previews --input <lamps.json> | --api <url>  --out <ordner> [--only id,id] [--browser pfad] [--force]");
  process.exit(2);
}

const outDir = resolve(values.out);
mkdirSync(outDir, { recursive: true });
const logFile = join(outDir, "render.log");
const log = (line) => {
  console.log(line);
  appendFileSync(logFile, `${new Date().toISOString()} ${line}\n`);
};

function findBrowser() {
  const candidates = [
    values.browser,
    process.env.CHROME_PATH,
    "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
    "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
    "/usr/bin/google-chrome",
  ];
  const found = candidates.find((path) => path && existsSync(path));
  if (!found) throw new Error("Kein Chrome/Edge/Chromium gefunden: --browser <pfad> oder CHROME_PATH setzen");
  return found;
}

async function loadLamps() {
  if (values.input) {
    const data = JSON.parse(readFileSync(resolve(values.input), "utf8"));
    return data.lamps;
  }
  const base = values.api.replace(/\/$/, "");
  const lamps = [];
  for (let offset = 0; ; offset += 60) {
    const response = await fetch(`${base}/api/v1/lamps?scope=gallery&sort=old&limit=60&offset=${offset}`);
    if (!response.ok) throw new Error(`Galerie: HTTP ${response.status}`);
    const page = await response.json();
    for (const summary of page.lamps) {
      const detail = await (await fetch(`${base}/api/v1/lamps/${summary.id}`)).json();
      lamps.push({ id: detail.id, name: detail.name, params: detail.params, updated_at: detail.updated_at });
    }
    if (offset + 60 >= page.total) break;
  }
  return lamps;
}

const fingerprint = (lamp) =>
  createHash("sha256").update(JSON.stringify({ v: RENDER_VERSION, params: lamp.params, updated_at: lamp.updated_at })).digest("hex");

const manifestFile = join(outDir, "manifest.json");
const previous = existsSync(manifestFile) ? JSON.parse(readFileSync(manifestFile, "utf8")) : { previews: [] };
const known = new Map(previous.previews.map((entry) => [entry.id, entry]));

let lamps = await loadLamps();
if (values.only) {
  const only = new Set(values.only.split(",").map((id) => id.trim()));
  lamps = lamps.filter((lamp) => only.has(lamp.id));
}
log(`${lamps.length} Lampen, Ausgabe ${outDir}`);

const server = await createServer({
  root: webRoot,
  configFile: join(webRoot, "vite.config.ts"),
  logLevel: "warn",
  server: { port: 5294, strictPort: false, host: "127.0.0.1" },
});
await server.listen();
const address = server.resolvedUrls?.local[0] ?? "http://127.0.0.1:5294/";
const browser = await chromium.launch({ executablePath: findBrowser(), headless: true, args: ["--enable-unsafe-swiftshader"] });
let failures = 0;
const previews = [];
try {
  const page = await browser.newPage({ viewport: { width: 800, height: 600 } });
  page.on("pageerror", (error) => log(`Seitenfehler: ${error.message}`));
  await page.goto(new URL("tools/render-previews.html", address).href);
  await page.waitForFunction(() => typeof window.renderLampPreview === "function", null, { timeout: 120_000 });
  for (const lamp of lamps) {
    const print = fingerprint(lamp);
    const before = known.get(lamp.id);
    if (!values.force && before && before.fingerprint === print && existsSync(join(outDir, before.file))) {
      previews.push(before);
      log(`unverändert ${lamp.id} ${lamp.name}`);
      continue;
    }
    try {
      const started = Date.now();
      const result = await page.evaluate((params) => window.renderLampPreview(params), lamp.params);
      const ext = result.mime === "image/webp" ? "webp" : "png";
      const bytes = Buffer.from(result.base64, "base64");
      const file = `${lamp.id}.${ext}`;
      writeFileSync(join(outDir, file), bytes);
      const sha256 = createHash("sha256").update(bytes).digest("hex");
      previews.push({ id: lamp.id, name: lamp.name, file, updated_at: lamp.updated_at, sha256, fingerprint: print });
      log(`gerendert ${lamp.id} ${lamp.name}: ${file}, ${Math.round(bytes.length / 1024)} KB, ${result.triangles} Dreiecke, ${Date.now() - started} ms`);
    } catch (error) {
      failures += 1;
      log(`FEHLER ${lamp.id} ${lamp.name}: ${error instanceof Error ? error.message.split("\n")[0] : error}`);
    }
  }
} finally {
  await browser.close();
  await server.close();
}
writeFileSync(
  manifestFile,
  `${JSON.stringify({ rendered_at: new Date().toISOString(), render_version: RENDER_VERSION, previews }, null, 2)}\n`,
);
log(`fertig: ${previews.length} Bilder, ${failures} Fehler, manifest.json geschrieben`);
process.exit(failures ? 1 : 0);

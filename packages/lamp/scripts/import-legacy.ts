/**
 * Übernahme der Lampen des alten PHP-Lampdesigners (Stand 27.01.2020) in eine Seed-Datei, einmalig von Hand:
 *
 *   pnpm import:legacy "<alter Ordner>/vases"
 *
 * Liest je Lampe vases/<unix-zeit>/vase.php (Parameter), feedback.php (Bewertungen) und preview.jpg, dazu die Namen
 * aus vases/vases.php. Schreibt apps/api/seed/legacy-lamps.json und apps/api/seed/previews/<unix-zeit>.jpg. Die
 * Code-Migration `legacy-lamps` (apps/api/src/db/migrations.ts) legt daraus die öffentlichen Lampen des Admins an.
 *
 * Das Repo ist öffentlich: übernommen werden nur Geometrie, Zeitpunkt, Name der Lampe sowie Sterne und Zeitpunkt
 * jeder Bewertung, keine Namen von Bewertern, keine Kommentartexte, nichts aus shop.txt.
 */
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { convertLegacyVase, parseLegacyFeedback, parseLegacyNames, type LegacyRating } from "../src/legacy.js";
import { phpGet, phpNumber, phpUnserialize } from "../src/php-unserialize.js";
import type { LampParams } from "../src/params.js";

export type LegacyLamp = {
  /** Ordnername im alten Stand = Erstellzeitpunkt (Unix-Sekunden). */
  legacyId: string;
  name: string;
  createdAt: string;
  params: LampParams;
  ratings: Array<{ stars: number; at: string }>;
  /** Dateiname unter seed/previews, falls es ein Vorschaubild gab. */
  preview: string | null;
};

const here = dirname(fileURLToPath(import.meta.url));
const source = resolve(process.argv[2] ?? "");
if (!process.argv[2] || !existsSync(join(source, "vases.php"))) {
  console.error("Aufruf: pnpm import:legacy <Ordner vases des alten Lampdesigners>");
  process.exit(1);
}
const seed = resolve(here, "../../../apps/api/seed");
const previews = join(seed, "previews");
rmSync(previews, { recursive: true, force: true });
mkdirSync(previews, { recursive: true });

const names = parseLegacyNames(readFileSync(join(source, "vases.php")));
const lamps: LegacyLamp[] = [];
const skipped: string[] = [];
const iso = (seconds: number) => new Date(seconds * 1000).toISOString();

for (const dir of readdirSync(source).filter((d) => /^\d+$/.test(d)).sort()) {
  const folder = join(source, dir);
  const time = Number(dir);
  const raw = phpUnserialize(readFileSync(join(folder, "vase.php")));
  // Ohne Höhe oder Radius (gespeichert ohne Formularwerte) gibt es keine Form; solche Einträge fallen weg.
  if (!(phpNumber(phpGet(raw, "height")) > 0) || phpGet(raw, "radius") === null) {
    skipped.push(dir);
    continue;
  }
  const params = convertLegacyVase(raw);
  const feedbackFile = join(folder, "feedback.php");
  const ratings: LegacyRating[] = existsSync(feedbackFile) ? parseLegacyFeedback(readFileSync(feedbackFile), time) : [];
  let preview: string | null = null;
  if (existsSync(join(folder, "preview.jpg"))) {
    preview = `${dir}.jpg`;
    copyFileSync(join(folder, "preview.jpg"), join(previews, preview));
  }
  const date = new Date(time * 1000).toISOString().slice(0, 10);
  lamps.push({
    legacyId: dir,
    name: names.get(dir) ?? `Lampe vom ${date}`,
    createdAt: iso(time),
    params,
    ratings: ratings.map((r) => ({ stars: r.stars, at: iso(r.at) })),
    preview,
  });
}

writeFileSync(join(seed, "legacy-lamps.json"), `${JSON.stringify(lamps, null, 1)}\n`);
const rated = lamps.filter((l) => l.ratings.length > 0).length;
if (skipped.length) console.log(`Ohne Form übersprungen: ${skipped.join(", ")}`);
console.log(`${lamps.length} Lampen übernommen (${rated} mit Bewertungen, ${lamps.filter((l) => l.preview).length} Vorschaubilder).`);

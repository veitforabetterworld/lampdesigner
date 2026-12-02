import { defaultCircle, lampParamsSchema, MODULATION_TYPES, WAVES, type Circle, type LampParams, type Modulation, type ModulationType, type SubModulation, type Wave } from "./params.js";
import { isPhpContainer, phpGet, phpNumber, phpString, phpTruthy, phpUnserialize, type PhpValue } from "./php-unserialize.js";

/**
 * Übernahme des Altbestands: das serialisierte PHP-Objekt `vase` (vases/<zeit>/vase.php) wird zu LampParams, so wie
 * vase_lib.php es beim Rendern gelesen hätte (fehlende Werte = Standardwerte der Klasse, Strings als Zahlen,
 * `modMain` der ersten Library-Version als Radius-Modulationen, `holes` ohne Kreise als ein Kreis mit einer Lampe).
 */

const DEFAULT_COLOR = "#eeeeee";

function numberOr(container: PhpValue | undefined, key: string, fallback: number): number {
  const value = phpGet(container, key);
  return value === undefined ? fallback : phpNumber(value);
}

function convertCircle(raw: PhpValue | undefined, index: number): Circle {
  const d = defaultCircle(String(index + 1));
  const circle = phpGet(raw, "circle");
  const vase = phpGet(raw, "vase");
  const holes = phpGet(raw, "holes");
  const name = phpGet(circle, "name");
  return {
    circle: {
      name: name === undefined ? `cir_${index + 1}` : phpString(name),
      cnt: Math.max(1, Math.round(numberOr(circle, "cnt", d.circle.cnt))),
      rad: numberOr(circle, "rad", d.circle.rad),
      rot: numberOr(circle, "rot", d.circle.rot),
    },
    vase: {
      height: numberOr(vase, "height", d.vase.height),
      radius: numberOr(vase, "radius", d.vase.radius),
      radiusX: numberOr(vase, "radiusX", d.vase.radiusX),
      radiusY: numberOr(vase, "radiusY", d.vase.radiusY),
      border: numberOr(vase, "border", d.vase.border),
      dome: numberOr(vase, "dome", d.vase.dome),
      domeSteps: Math.max(1, Math.round(numberOr(vase, "domeSteps", d.vase.domeSteps))),
      rot: numberOr(vase, "rot", d.vase.rot),
    },
    holes: {
      cntX: Math.max(1, Math.round(numberOr(holes, "cntX", d.holes.cntX))),
      cntY: Math.max(1, Math.round(numberOr(holes, "cntY", d.holes.cntY))),
      steps: Math.max(1, Math.round(numberOr(holes, "steps", d.holes.steps))),
      radX: numberOr(holes, "radX", d.holes.radX),
      radY: numberOr(holes, "radY", d.holes.radY),
      bRadX: numberOr(holes, "bRadX", d.holes.bRadX),
      bRadY: numberOr(holes, "bRadY", d.holes.bRadY),
      variety: numberOr(holes, "variety", d.holes.variety),
    },
  };
}

function convertModulation(modulors: PhpValue | undefined, name: string, seen: Set<string>): SubModulation | null {
  const raw = phpGet(modulors, name);
  if (!isPhpContainer(raw) || seen.has(name)) return null;
  const path = new Set(seen).add(name);
  const sub = (key: string) => {
    const ref = phpGet(raw, key);
    return phpTruthy(ref) ? convertModulation(modulors, phpString(ref), path) : null;
  };
  const wave = phpString(phpGet(raw, "wave"));
  const circle = phpGet(raw, "circle");
  return {
    force: phpNumber(phpGet(raw, "force")),
    cntX: phpNumber(phpGet(raw, "cntX")),
    cntY: phpNumber(phpGet(raw, "cntY")),
    start: phpNumber(phpGet(raw, "start")),
    abs: phpTruthy(phpGet(raw, "abs")),
    wave: (WAVES as readonly string[]).includes(wave) ? (wave as Wave) : "sin",
    circle: phpTruthy(circle) ? phpString(circle) : "",
    cBar: phpTruthy(phpGet(raw, "cBar")),
    modF: sub("modF"),
    modX: sub("modX"),
    modY: sub("modY"),
  };
}

function namesOf(list: PhpValue | undefined): string[] {
  if (!isPhpContainer(list)) return [];
  return list.entries.map(([, v]) => phpString(v));
}

/** Das PHP-Objekt `vase` als LampParams. Wirft, wenn das Ergebnis nicht ins Schema passt. */
export function convertLegacyVase(vase: PhpValue): LampParams {
  if (!isPhpContainer(vase)) throw new Error("vase.php enthält kein Objekt");
  const rawCircles = phpGet(vase, "circles");
  const circles: Circle[] =
    isPhpContainer(rawCircles) && rawCircles.entries.length > 0
      ? rawCircles.entries.map(([, c], i) => convertCircle(c, i))
      : [convertCircle({ kind: "array", entries: [["holes", phpGet(vase, "holes") ?? null]] }, 0)];

  const modulors = phpGet(vase, "modulors");
  const modsMain = phpGet(vase, "modsMain");
  const modMain = namesOf(phpGet(vase, "modMain"));
  const modulations: Modulation[] = [];
  for (const type of MODULATION_TYPES) {
    // renderSurface(): die Radius-Modulationen der ersten Library-Version ersetzen modsMain["radius"].
    const names = type === "radius" && modMain.length > 0 ? modMain : namesOf(phpGet(modsMain, type));
    for (const name of names) {
      const mod = convertModulation(modulors, name, new Set());
      if (mod) modulations.push({ type: type as ModulationType, ...mod });
    }
  }

  const color = phpString(phpGet(phpGet(vase, "render"), "vaseColor"));
  const params: LampParams = {
    version: 1,
    height: numberOr(vase, "height", 100),
    radius: numberOr(vase, "radius", 20),
    border: numberOr(vase, "border", 0.6),
    rot: numberOr(vase, "rot", 0),
    color: /^#[0-9a-fA-F]{6}$/.test(color) ? color.toLowerCase() : DEFAULT_COLOR,
    circles,
    modulations,
  };
  return lampParamsSchema.parse(params);
}

/** vase.php als Bytes → LampParams. */
export function parseLegacyVase(bytes: Uint8Array | string): LampParams {
  return convertLegacyVase(phpUnserialize(bytes));
}

export type LegacyRating = { stars: number; at: number };

/**
 * Bewertungen aus feedback.php: nur Sterne und Zeitpunkt (Unix-Sekunden) je Bewertung, keine Namen und Texte.
 * Fehlen die Einzelwerte, aber Durchschnitt und Anzahl sind da, wird daraus eine passende Liste.
 */
export function parseLegacyFeedback(bytes: Uint8Array | string, fallbackTime: number): LegacyRating[] {
  const feedback = phpUnserialize(bytes);
  const comments = phpGet(feedback, "comment");
  const ratings: LegacyRating[] = [];
  if (isPhpContainer(comments)) {
    for (const [, c] of comments.entries) {
      const stars = Math.round(phpNumber(phpGet(c, "rating")));
      if (stars < 1 || stars > 5) continue;
      ratings.push({ stars, at: Math.round(phpNumber(phpGet(c, "time"))) || fallbackTime });
    }
  }
  const count = Math.round(phpNumber(phpGet(feedback, "count")));
  const average = phpNumber(phpGet(feedback, "rating"));
  if (ratings.length === 0 && count > 0 && average >= 1) {
    const stars = Math.min(5, Math.max(1, Math.round(average)));
    for (let i = 0; i < count; i++) ratings.push({ stars, at: fallbackTime });
  }
  return ratings;
}

/** Name aus vases.php (Liste aller Lampen: Zeitstempel → { name, … }). */
export function parseLegacyNames(bytes: Uint8Array | string): Map<string, string> {
  const list = phpUnserialize(bytes);
  const names = new Map<string, string>();
  if (!isPhpContainer(list)) return names;
  for (const [key, entry] of list.entries) {
    const name = phpString(phpGet(entry, "name")).trim();
    if (name) names.set(key, name);
  }
  return names;
}

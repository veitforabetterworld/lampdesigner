import { defaultModulation, type LampParams, type Modulation } from "./params.js";

/**
 * Einfacher Editor: wenige verständliche Einstellungen, die auf die vollen Lampenparameter abbilden. Grundform und Muster
 * sind Radius-Modulationen mit `role` („shape“ bzw. „pattern“); sie werden hier ersetzt, alle anderen Modulationen und
 * Werte bleiben unangetastet (Profi-Einstellungen). Die Löcher gelten für den ersten Lampenkreis.
 *
 * Wirkung einer Radius-Modulation (geometry.ts): Radius × (1 + Stärke · sin(2π · (Start + rundum · x + Höhe · y))),
 * x rundum 0–1, y von unten (0) nach oben (1).
 */

export const SHAPES = ["cylinder", "vase", "cone", "drop"] as const;
export type Shape = (typeof SHAPES)[number];

export const PATTERNS = ["none", "waves", "ribs", "spiral"] as const;
export type Pattern = (typeof PATTERNS)[number];

export const HOLES = ["none", "dots", "honeycomb", "slots"] as const;
export type Holes = (typeof HOLES)[number];

/** Einstellungen des einfachen Editors. `custom` = von Hand (Profi-Einstellungen) gebaut, passt zu keiner Vorlage. */
export type SimpleSettings = {
  shape: Shape | "custom";
  pattern: Pattern | "custom";
  /** Wellen rundherum (2–24). */
  count: number;
  /** Ausprägung 0–10. */
  depth: number;
  /** Verdrehung der Spirale über die Höhe, in Umdrehungen 0–1. */
  twist: number;
  holes: Holes | "custom";
  /** Lochgröße 1–10. */
  holeSize: number;
};

/** Grundformen als Bauch-Welle über die Höhe (ohne Welle rundum). */
const SHAPE_MODS: Record<Exclude<Shape, "cylinder">, Pick<Modulation, "force" | "cntY" | "start">> = {
  vase: { force: 0.3, cntY: 0.5, start: 0 },
  cone: { force: 0.5, cntY: 0.25, start: 0.25 },
  drop: { force: 0.45, cntY: 0.5, start: 0.1 },
};

/** Stärke der Muster-Welle je Stufe der Ausprägung (Anteil des Radius). */
const DEPTH_FORCE = 0.012;

const near = (a: number, b: number) => Math.abs(a - b) < 1e-6;
const byRole = (params: LampParams, role: Modulation["role"]) => params.modulations.filter((m) => m.role === role);

/** Liest die einfachen Einstellungen aus beliebigen Parametern. */
export function readSimple(params: LampParams): SimpleSettings {
  const shapeMods = byRole(params, "shape");
  let shape: SimpleSettings["shape"] = "cylinder";
  if (shapeMods.length > 1) shape = "custom";
  else if (shapeMods.length === 1) {
    const m = shapeMods[0];
    const hit = (Object.keys(SHAPE_MODS) as (keyof typeof SHAPE_MODS)[]).find((k) => {
      const ref = SHAPE_MODS[k];
      return near(m.force, ref.force) && near(m.cntY, ref.cntY) && near(m.start, ref.start) && m.cntX === 0;
    });
    shape = hit ?? "custom";
  }

  const patternMods = byRole(params, "pattern");
  let pattern: SimpleSettings["pattern"] = "none";
  let count = 8;
  let depth = 4;
  let twist = 0.25;
  if (patternMods.length > 1) pattern = "custom";
  else if (patternMods.length === 1) {
    const m = patternMods[0];
    count = m.abs ? Math.round(m.cntX * 2) : Math.round(m.cntX);
    depth = Math.round(Math.abs(m.force) / DEPTH_FORCE);
    if (m.abs) pattern = "ribs";
    else if (m.cntY !== 0) {
      pattern = "spiral";
      twist = count ? Math.abs(m.cntY) / count : 0;
    } else pattern = "waves";
  }

  const h = params.circles[0].holes;
  let holes: SimpleSettings["holes"] = "custom";
  if (h.radX === 0 || h.radY === 0) holes = "none";
  else if (h.radY > h.radX * 1.6) holes = "slots";
  else if (near(Math.abs(h.variety), 0.5)) holes = "honeycomb";
  else if (near(h.variety, 0)) holes = "dots";
  // Schlitze sind halb so breit wie die Lochgröße (applyHoles)
  const holeSize = Math.max(1, Math.min(10, Math.round(h.radX * (holes === "slots" ? 24 : 12))));

  return { shape, pattern, count, depth, twist, holes, holeSize };
}

/** Grundform setzen (ersetzt die Modulation mit role „shape“). */
export function applyShape(params: LampParams, shape: Shape): LampParams {
  const rest = params.modulations.filter((m) => m.role !== "shape");
  if (shape === "cylinder") return { ...params, modulations: rest };
  const mod: Modulation = { ...defaultModulation("radius"), role: "shape", cntX: 0, ...SHAPE_MODS[shape] };
  return { ...params, modulations: [mod, ...rest] };
}

/** Muster setzen (ersetzt die Modulation mit role „pattern“). */
export function applyPattern(params: LampParams, pattern: Pattern, count: number, depth: number, twist: number): LampParams {
  const rest = params.modulations.filter((m) => m.role !== "pattern");
  if (pattern === "none" || depth <= 0) return { ...params, modulations: rest };
  const force = depth * DEPTH_FORCE;
  // Rippen: |sin| verdoppelt die Zahl der Wellen, deshalb die Hälfte (halbe Werte erlaubt die Geometrie mit abs)
  const mod: Modulation = {
    ...defaultModulation("radius"),
    role: "pattern",
    force,
    cntX: pattern === "ribs" ? count / 2 : count,
    cntY: pattern === "spiral" ? count * twist : 0,
    abs: pattern === "ribs",
    start: 0,
  };
  return { ...params, modulations: [...rest, mod] };
}

/**
 * Löcher des ersten Kreises setzen. Oberste und unterste Reihe bekommen halb so große Löcher, damit der Rand stabil ist;
 * ganz geschlossene Randfelder neben Feldern mit Loch ließen offene Kanten im Netz (die Geometrie unterteilt nur
 * Felder mit Loch).
 */
export function applyHoles(params: LampParams, holes: Holes, size: number): LampParams {
  const [first, ...others] = params.circles;
  const r = Math.max(1, Math.min(10, size)) / 12;
  const h = { ...first.holes };
  if (holes === "none") Object.assign(h, { radX: 0, radY: 0, variety: 0 });
  else if (holes === "dots") Object.assign(h, { radX: r, radY: r, variety: 0, steps: Math.max(h.steps, 2) });
  else if (holes === "honeycomb") Object.assign(h, { radX: r, radY: r, variety: 0.5, steps: Math.max(h.steps, 2) });
  else Object.assign(h, { radX: r * 0.5, radY: Math.min(0.95, r * 2.4), variety: 0, steps: 1 });
  Object.assign(h, { bRadX: h.radX / 2, bRadY: h.radY / 2 });
  return { ...params, circles: [{ ...first, holes: h }, ...others] };
}

/** Modulationen, die der einfache Editor nicht verwaltet (aus den Profi-Einstellungen oder alten Lampen). */
export function otherModulations(params: LampParams): number {
  return params.modulations.filter((m) => !m.role).length;
}

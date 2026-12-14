import { z } from "zod";

// Ohne JIT: zod 4 prüft sonst per Function(""), ob es Code erzeugen darf. Unter der CSP der Web-App (kein
// 'unsafe-eval') schlägt das zwar abgefangen fehl, Chrome meldet die Verletzung aber jedes Mal in der Konsole.
z.config({ jitless: true });

/**
 * Parameter einer Lampe, wie sie in der Datenbank (lamps.params, jsonb) und im Editor stehen.
 *
 * Fachlich dasselbe Modell wie die Klasse `vase` des alten Lampdesigners (vase_lib.php, 2016–2020):
 *  - Grundwerte height, radius, border (mm), rot (Umdrehungen),
 *  - Kreise aus Lampen (`circles`), je Kreis Anzahl, Kreisradius, Abweichungen der Lampe und Löcher,
 *  - Oberflächenmodulationen (`modulations`) je Typ, mit Unter-Modulationen für Stärke, X und Y.
 *
 * Im alten Stand lagen die Modulationen flach mit Namen und Verweisen (`modulors`, `modsMain`); hier sind sie ein Baum.
 * Das ändert nichts an der Form, weil jede Unter-Modulation genau einen Eltern-Eintrag hat (so hat das Formular sie
 * angelegt). Die Grenzen entsprechen den Reglern des alten Formulars (formular-loader.php), etwas großzügiger, damit
 * die Altbestände hineinpassen.
 */

export const MODULATION_TYPES = ["radius", "radiusX", "radiusY", "offsetX", "offsetY", "rot"] as const;
export type ModulationType = (typeof MODULATION_TYPES)[number];

export const WAVES = ["sin", "cos", "lin"] as const;
export type Wave = (typeof WAVES)[number];

const num = (min: number, max: number) => z.number().finite().min(min).max(max);
const int = (min: number, max: number) => z.number().int().min(min).max(max);

/** Eine Modulation ohne Typ (Unter-Modulationen erben ihn vom Haupteintrag). */
export type SubModulation = {
  /** Stärke, relativ zum Radius bzw. zur übergeordneten Modulation. */
  force: number;
  /** Wiederholungen rund um die Lampe (wird wie im alten Stand gerundet, mit `abs` auf halbe Werte). */
  cntX: number;
  /** Wiederholungen von unten nach oben. */
  cntY: number;
  /** Startposition (Phase in Wellenlängen). */
  start: number;
  /** Täler werden zu Hügeln. */
  abs: boolean;
  wave: Wave;
  /** Name des Lampenkreises, für den die Modulation gilt; leer = alle. */
  circle: string;
  /** true: alle Kreise außer `circle`. */
  cBar: boolean;
  modF: SubModulation | null;
  modX: SubModulation | null;
  modY: SubModulation | null;
};

/**
 * Aufgabe einer Haupt-Modulation im einfachen Editor (simple.ts): „shape“ = Grundform (Bauch, Kegel, Tropfen),
 * „pattern“ = Muster rundum (Wellen, Rippen, Spirale). Ohne Angabe gehört sie nur den Profi-Einstellungen; alte Lampen
 * haben keine.
 */
export const MODULATION_ROLES = ["shape", "pattern"] as const;
export type ModulationRole = (typeof MODULATION_ROLES)[number];

export type Modulation = SubModulation & { type: ModulationType; role?: ModulationRole };

const subModulationSchema: z.ZodType<SubModulation> = z.lazy(() =>
  z.object({
    force: num(-100000, 100000),
    cntX: num(-1000, 1000),
    cntY: num(-1000, 1000),
    start: num(-1000, 1000),
    abs: z.boolean(),
    wave: z.enum(WAVES),
    circle: z.string().max(80),
    cBar: z.boolean(),
    modF: subModulationSchema.nullable(),
    modX: subModulationSchema.nullable(),
    modY: subModulationSchema.nullable(),
  }),
);

export const modulationSchema: z.ZodType<Modulation> = z.lazy(() =>
  z.object({
    type: z.enum(MODULATION_TYPES),
    role: z.enum(MODULATION_ROLES).optional(),
    force: num(-100000, 100000),
    cntX: num(-1000, 1000),
    cntY: num(-1000, 1000),
    start: num(-1000, 1000),
    abs: z.boolean(),
    wave: z.enum(WAVES),
    circle: z.string().max(80),
    cBar: z.boolean(),
    modF: subModulationSchema.nullable(),
    modX: subModulationSchema.nullable(),
    modY: subModulationSchema.nullable(),
  }),
);

export const circleSchema = z.object({
  /** Kreis aus Lampen: Name (Ziel von Modulationen), Anzahl, Radius des Kreises (mm), Drehung (0–1). */
  circle: z.object({
    name: z.string().max(80),
    cnt: int(1, 100),
    rad: num(-1000, 1000),
    rot: num(-10, 10),
  }),
  /** Abweichungen der Lampen dieses Kreises (relativ), Kuppel in mm. */
  vase: z.object({
    height: num(-1, 10),
    radius: num(-1, 10),
    radiusX: num(-10, 10),
    radiusY: num(-10, 10),
    border: num(-1, 10),
    dome: num(0, 1000),
    domeSteps: int(1, 64),
    rot: num(-10, 10),
  }),
  /** Raster der Oberfläche und runde Löcher darin. */
  holes: z.object({
    cntX: int(1, 256),
    cntY: int(1, 256),
    steps: int(1, 16),
    radX: num(0, 1),
    radY: num(0, 1),
    bRadX: num(0, 1),
    bRadY: num(0, 1),
    variety: num(-1, 1),
  }),
});
export type Circle = z.infer<typeof circleSchema>;

export const lampParamsSchema = z.object({
  version: z.literal(1),
  /** Höhe in mm. */
  height: num(1, 2000),
  /** Durchschnittlicher Radius in mm. */
  radius: num(0, 2000),
  /** Wandstärke in mm; 0 = nur Außenhülle (für das STL gilt dann MIN_STL_BORDER). */
  border: num(0, 50),
  /** Drehung der ganzen Lampe (Umdrehungen). */
  rot: num(-10, 10),
  /** Farbe in der 3D-Ansicht. */
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  circles: z.array(circleSchema).min(1).max(32),
  modulations: z.array(modulationSchema).max(64),
});
export type LampParams = z.infer<typeof lampParamsSchema>;

/** Standardwerte eines neuen Kreises (wie addCircle in vase_lib.php). */
export function defaultCircle(name = "1"): Circle {
  return {
    circle: { name, cnt: 1, rad: 0, rot: 0 },
    vase: { height: 0, radius: 0, radiusX: 0, radiusY: 0, border: 0, dome: 0, domeSteps: 4, rot: 0 },
    holes: { cntX: 40, cntY: 15, steps: 1, radX: 0, radY: 0, bRadX: 0, bRadY: 0, variety: 0 },
  };
}

/** Standardwerte einer neuen Modulation (wie addModulation, Stärke aber sichtbar statt 0). */
export function defaultSubModulation(): SubModulation {
  return {
    force: 0.1,
    cntX: 0,
    cntY: 1,
    start: 0,
    abs: false,
    wave: "sin",
    circle: "",
    cBar: false,
    modF: null,
    modX: null,
    modY: null,
  };
}

export function defaultModulation(type: ModulationType = "radius"): Modulation {
  return { type, ...defaultSubModulation() };
}

/** Eine einfache Startlampe für den Editor: eine Vase mit Bauch und Wellen. */
export function defaultLampParams(): LampParams {
  return {
    version: 1,
    height: 120,
    radius: 40,
    border: 0.9,
    rot: 0,
    color: "#f2c46d",
    circles: [{ ...defaultCircle("1"), holes: { ...defaultCircle().holes, cntX: 48, cntY: 24 } }],
    // Grundform Vase und 8 Wellen rundum, so wie der einfache Editor sie anlegt (simple.ts)
    modulations: [
      { ...defaultModulation("radius"), role: "shape", force: 0.3, cntX: 0, cntY: 0.5, start: 0 },
      { ...defaultModulation("radius"), role: "pattern", force: 0.06, cntX: 8, cntY: 0, start: 0 },
    ],
  };
}

/** Zahl der Lampen über alle Kreise (für Grenzen und Anzeigen). */
export function lampCount(params: LampParams): number {
  return params.circles.reduce((sum, c) => sum + c.circle.cnt, 0);
}

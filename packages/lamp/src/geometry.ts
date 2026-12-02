import type { Circle, LampParams, ModulationType, SubModulation } from "./params.js";

/**
 * Geometrie der Lampe: Port von `vase_lib.php` (Klasse `vase`, Veit Götz 2016) nach TypeScript.
 *
 * Die PHP-Fassung hat die STL-Dateien erzeugt, die JS-Fassung (vase-lib.js) nur die Vorschau ohne Innenhülle. Wo
 * beide voneinander abweichen, gilt PHP:
 *  - `linear()` (Wellenform „lin“): PHP rechnet `(2*$x)%2` mit Ganzzahlen, also eine Dreieckswelle; die JS-Fassung
 *    verglich Gleitkommazahlen und bekam fast immer eine Sägezahnwelle.
 *  - `round()` rundet wie PHP (halbe Werte von der Null weg).
 *  - Lose Vergleiche der Kreisnamen (`==`) wie PHP: zwei Zahlen-Strings werden als Zahlen verglichen.
 *
 * Die Reihenfolge der Dreiecke und ihre Eckpunkte sind dieselben wie in renderSurface() mit splitX = splitY = 1; das
 * prüft geometry.test.ts gegen Werte aus der PHP-Fassung. Einziger Unterschied (abschaltbar mit `seamWalls`): Ohne
 * Splitten hat PHP an der Naht (x = 0 bzw. x = 1) eine Doppelwand aus zwei deckungsgleichen, entgegengesetzten
 * Flächen gezogen (für die Steckverbinder der geteilten STLs). Sie liegt im Inneren der Wand und fällt hier weg, damit
 * die Hülle geschlossen und mannigfaltig ist.
 */

export type Vec3 = [number, number, number];

/** Nimmt Dreiecke entgegen (Eckpunkte in Reihenfolge, Normale nach der Rechte-Hand-Regel nach außen). */
export interface TriangleSink {
  triangle(a: Vec3, b: Vec3, c: Vec3): void;
}

export type BuildOptions = {
  /**
   * Wandstärke für Lampen mit border 0 (dort hat PHP keine Innenhülle gerendert, die Fläche wäre im STL offen).
   * undefined = wie PHP, nur die Außenhülle.
   */
  minBorder?: number;
  /** Innenhülle und Ränder; false = nur die Außenhülle (wie die alte Vorschau). Standard true. */
  inner?: boolean;
  /** Doppelwand an der Naht wie PHP (nur für den Vergleich mit der PHP-Fassung). Standard false. */
  seamWalls?: boolean;
};

/** Wandstärke im STL, wenn die Lampe border 0 hat (Standardwert der alten Klasse). */
export const MIN_STL_BORDER = 0.6;

const TAU = 2 * Math.PI;

/** round() von PHP: halbe Werte von der Null weg. */
export function phpRound(value: number): number {
  return value < 0 ? -Math.round(-value) : Math.round(value);
}

function isNumericString(value: string): boolean {
  return /^\s*[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?\s*$/.test(value);
}

/** `$a == $b` für zwei Strings in PHP 7: beide numerisch → als Zahlen, sonst als Strings. */
export function phpLooseEqualStrings(a: string, b: string): boolean {
  if (isNumericString(a) && isNumericString(b)) return Number(a) === Number(b);
  return a === b;
}

/** Lineare Welle von vase_lib.php (`linear`), mit Ganzzahl-Modulo wie PHP. */
export function linearWave(input: number): number {
  const x = input < 0 ? Math.abs(input) + 0.25 : input + 0.75;
  const ret = 2 * (2 * x - Math.floor(2 * x)) - 1;
  // PHP: (2*$x)%2 wandelt in eine Ganzzahl (abschneiden), dann Modulo.
  return Math.trunc(2 * x) % 2 === 1 ? ret : -ret;
}

/** Wert einer Modulation an der Stelle (x, y) der Lampe des Kreises `circleName` (modulator()). */
export function modulatorValue(mod: SubModulation | null, x: number, y: number, circleName: string): number {
  if (!mod) return 0;
  const forCircle = mod.circle === "" || mod.circle === "0" || phpLooseEqualStrings(mod.circle, circleName) !== mod.cBar;
  if (!forCircle) return 0;
  const modF = mod.modF ? modulatorValue(mod.modF, x, y, circleName) : 0;
  const modX = mod.modX ? modulatorValue(mod.modX, x, y, circleName) : 0;
  const modY = mod.modY ? modulatorValue(mod.modY, x, y, circleName) : 0;
  // addModulation(): cntX wird gerundet, mit abs auf halbe Werte (sonst passt die Welle nicht um die Lampe).
  const cntX = mod.abs ? phpRound(2 * mod.cntX) / 2 : phpRound(mod.cntX);
  const val = mod.start + x * cntX * (1 + modX) + y * mod.cntY * (1 + modY);
  let ret: number;
  switch (mod.wave) {
    case "cos":
      ret = Math.cos(TAU * val);
      break;
    case "lin":
      ret = linearWave(val);
      break;
    default:
      ret = Math.sin(TAU * val);
  }
  return ret * mod.force * (1 + modF) * (ret < 0 && mod.abs ? -1 : 1);
}

/** Zustand einer einzelnen Lampe beim Rendern (`$this->local`). */
type Local = {
  height: number;
  radius: number;
  radiusX: number;
  radiusY: number;
  border: number;
  circle: string;
  rot: number;
  offsetX: number;
  offsetY: number;
  steps: number;
  width: number;
  cellHeight: number;
  startX: number;
  startY: number;
};

type Closing = { B: boolean; T: boolean; L: boolean; R: boolean };

/** Die Lampe als Dreiecke; Koordinaten in mm, z nach oben, Boden auf z = 0. */
export class LampGeometry {
  private readonly mods: Record<ModulationType, SubModulation[]>;
  private local!: Local;

  constructor(
    private readonly params: LampParams,
    private readonly options: BuildOptions = {},
  ) {
    this.mods = { radius: [], radiusX: [], radiusY: [], offsetX: [], offsetY: [], rot: [] };
    for (const mod of params.modulations) this.mods[mod.type].push(mod);
  }

  /** Summe der Haupt-Modulationen eines Typs (Modulation()). */
  modulation(type: ModulationType, x: number, y: number): number {
    let sum = 0;
    for (const mod of this.mods[type]) sum += modulatorValue(mod, x, y, this.local.circle);
    return sum;
  }

  /** Punkt der Hülle an Position h (0–1 rundum), v (0 unten, 1 oben); inner = Innenhülle (getXYZ()). */
  point(h: number, v: number, inner: boolean): Vec3 {
    const l = this.local;
    const modRad = l.radius * (1 + this.modulation("radius", h, v));
    const modRot = l.rot + this.modulation("rot", h, v);
    const rot = TAU * (h + modRot);
    const offsetX =
      this.modulation("offsetX", h, v) + modRad * l.radiusX * Math.sin(TAU * h) * (1 + this.modulation("radiusX", h, v));
    const offsetY =
      this.modulation("offsetY", h, v) + modRad * l.radiusY * Math.cos(TAU * h) * (1 + this.modulation("radiusY", h, v));
    const offRange = Math.sqrt(offsetX * offsetX + offsetY * offsetY);
    const offAlpha = Math.atan2(offsetX, offsetY) + TAU * modRot;
    const shrink = inner ? l.border : 0;
    const radius = modRad - shrink > 0 ? modRad - shrink : 0;
    return [
      radius * Math.cos(rot) + l.offsetX + offRange * Math.cos(offAlpha),
      radius * Math.sin(rot) + l.offsetY + offRange * Math.sin(offAlpha),
      l.height * v,
    ];
  }

  /** Viereck aus zwei Dreiecken (addSquare der stl_lib.php): p1–p2 oben, p3–p4 unten; flip = Innenhülle. */
  private square(sink: TriangleSink, p1: Vec3, p2: Vec3, p3: Vec3, p4: Vec3, flip = false): void {
    if (!flip) {
      sink.triangle(p1, p2, p3);
      sink.triangle(p2, p4, p3);
    } else {
      sink.triangle(p1, p3, p2);
      sink.triangle(p3, p4, p2);
    }
  }

  /** Ein Feld des Rasters, mit oder ohne Loch, Außen- und (bei Wandstärke) Innenhülle samt Rändern (makeWeb()). */
  private web(sink: TriangleSink, radW: number, radH: number, close: Closing): void {
    const l = this.local;
    const hasBorder = l.border > 0 && this.options.inner !== false;
    const out = this.webShell(sink, radW, radH, false);
    if (!hasBorder) return;
    const inn = this.webShell(sink, radW, radH, true);
    const steps = l.steps;
    if (radW <= 0 || radH <= 0) {
      const o = out.corners!;
      const i = inn.corners!;
      if (close.B) this.square(sink, o.BL, i.BL, o.BR, i.BR);
      if (close.T) this.square(sink, o.TL, o.TR, i.TL, i.TR);
      if (close.L) this.square(sink, o.BL, o.TL, i.BL, i.TL);
      if (close.R) this.square(sink, o.BR, i.BR, o.TR, i.TR);
      return;
    }
    const o = out.ring!;
    const i = inn.ring!;
    for (let n = 0; n < steps; n++) {
      // Reihenfolge der Seiten wie im Array $close (B, T, L, R).
      if (close.B) this.square(sink, o.B[n], i.B[n], o.B[n + 1], i.B[n + 1]);
      if (close.T) this.square(sink, o.T[n], o.T[n + 1], i.T[n], i.T[n + 1]);
      if (close.L) this.square(sink, o.L[n], o.L[n + 1], i.L[n], i.L[n + 1]);
      if (close.R) this.square(sink, o.R[n], i.R[n], o.R[n + 1], i.R[n + 1]);
      this.square(sink, o.CB[n], o.CB[n + 1], i.CB[n], i.CB[n + 1]);
      this.square(sink, o.CT[n], o.CT[n + 1], i.CT[n], i.CT[n + 1]);
      this.square(sink, o.CL[n], o.CL[n + 1], i.CL[n], i.CL[n + 1]);
      this.square(sink, o.CR[n], o.CR[n + 1], i.CR[n], i.CR[n + 1]);
    }
  }

  /** Eine Hülle eines Feldes; gibt die Randpunkte zurück, die web() für die Ränder braucht. */
  private webShell(
    sink: TriangleSink,
    radW: number,
    radH: number,
    inner: boolean,
  ): {
    corners?: { BL: Vec3; BR: Vec3; TR: Vec3; TL: Vec3 };
    ring?: Record<"B" | "T" | "L" | "R" | "CB" | "CT" | "CL" | "CR", Vec3[]>;
  } {
    const l = this.local;
    const { startX, startY, width, cellHeight: height, steps } = l;
    if (radW <= 0 || radH <= 0) {
      const BL = this.point(startX, startY, inner);
      const BR = this.point(startX + width, startY, inner);
      const TR = this.point(startX + width, startY + height, inner);
      const TL = this.point(startX, startY + height, inner);
      this.square(sink, BL, BR, TL, TR, inner);
      return { corners: { BL, BR, TR, TL } };
    }
    const centerX = startX + width / 2;
    const centerY = startY + height / 2;
    const radX = width * radW * 0.5;
    const radY = height * radH * 0.5;
    const ring = { B: [], T: [], L: [], R: [], CB: [], CT: [], CL: [], CR: [] } as Record<
      "B" | "T" | "L" | "R" | "CB" | "CT" | "CL" | "CR",
      Vec3[]
    >;
    for (let n = 0; n <= steps; n++) {
      const prz = n / steps;
      ring.B.push(this.point(startX + width * prz, startY, inner));
      ring.T.push(this.point(startX + width * prz, startY + height, inner));
      ring.L.push(this.point(startX, startY + height * prz, inner));
      ring.R.push(this.point(startX + width, startY + height * prz, inner));
      ring.CB.push(this.point(centerX + radX * Math.cos(Math.PI * (0.5 * prz - 0.75)), centerY + radY * Math.sin(Math.PI * (0.5 * prz - 0.75)), inner));
      ring.CT.push(this.point(centerX + radX * Math.cos(Math.PI * (0.5 * prz + 0.25)), centerY + radY * Math.sin(Math.PI * (0.5 * prz + 0.25)), inner));
      ring.CL.push(this.point(centerX + radX * Math.cos(Math.PI * (0.5 * prz + 0.75)), centerY + radY * Math.sin(Math.PI * (0.5 * prz + 0.75)), inner));
      ring.CR.push(this.point(centerX + radX * Math.cos(Math.PI * (0.5 * prz - 0.25)), centerY + radY * Math.sin(Math.PI * (0.5 * prz - 0.25)), inner));
    }
    for (let n = 0; n < steps; n++) {
      this.square(sink, ring.B[n], ring.B[n + 1], ring.CB[n], ring.CB[n + 1], inner);
      this.square(sink, ring.T[n], ring.CT[steps - n], ring.T[n + 1], ring.CT[steps - n - 1], inner);
      this.square(sink, ring.L[n], ring.CL[steps - n], ring.L[n + 1], ring.CL[steps - n - 1], inner);
      this.square(sink, ring.R[n], ring.R[n + 1], ring.CR[n], ring.CR[n + 1], inner);
    }
    return { ring };
  }

  /** Kuppel über einem Feld der obersten Reihe (makeDome()). */
  private dome(sink: TriangleSink, domeHeight: number, cntY: number, inner: boolean): void {
    const l = this.local;
    const { startX, width, steps } = l;
    const vaseHeight = l.height;
    const radius = l.radius;
    const height = inner ? domeHeight - l.border : domeHeight;
    // pts[u][v]: u rundum, v von der Spitze (0) zum Rand (cntY).
    const pts: Vec3[][] = [];
    for (let u = 0; u <= steps; u++) {
      const przX = startX + width * (u / steps);
      const column: Vec3[] = [];
      for (let v = 0; v <= cntY; v++) {
        const przY = v / cntY;
        const przZ = Math.cos(Math.PI * 0.5 * przY);
        l.radius = radius * Math.sin(Math.PI * 0.5 * przY);
        column.push(this.point(przX, 1 + (przZ * height) / vaseHeight, inner));
      }
      pts.push(column);
    }
    for (let u = 0; u < steps; u++) {
      for (let v = 0; v < cntY; v++) {
        this.square(sink, pts[u][v], pts[u][v + 1], pts[u + 1][v], pts[u + 1][v + 1], inner);
      }
    }
    l.radius = radius;
    if (!inner && l.border > 0 && this.options.inner !== false) this.dome(sink, domeHeight, cntY, true);
  }

  /** Alle Lampen aller Kreise (renderSurface() mit splitX = splitY = 1). */
  build(sink: TriangleSink): void {
    const p = this.params;
    for (const circle of p.circles) this.buildCircle(sink, circle);
  }

  private buildCircle(sink: TriangleSink, { circle, vase, holes }: Circle): void {
    const p = this.params;
    let border = p.border * (1 + vase.border);
    if (!(border > 0) && this.options.minBorder !== undefined) border = this.options.minBorder;
    const base = {
      height: p.height * (1 + vase.height),
      radius: p.radius * (1 + vase.radius),
      radiusX: vase.radiusX,
      radiusY: vase.radiusY,
      border,
      circle: circle.name,
      steps: holes.steps,
      width: 1 / holes.cntX,
      cellHeight: 1 / holes.cntY,
    };
    const seam = this.options.seamWalls === true;
    for (let n = 0; n < circle.cnt; n++) {
      const circlePos = (n + circle.rot) / circle.cnt;
      this.local = {
        ...base,
        rot: p.rot + vase.rot - circlePos,
        offsetX: circle.rad * Math.sin(TAU * circlePos),
        offsetY: circle.rad * Math.cos(TAU * circlePos),
        startX: 0,
        startY: 0,
      };
      for (let y = 0; y < holes.cntY; y++) {
        this.local.startY = y / holes.cntY;
        for (let x = 0; x < holes.cntX; x++) {
          // Wie PHP: die Randreihe der Breite prüft gegen cntX (nicht cntY).
          const holeWidth = y === 0 || y + 1 === holes.cntX ? holes.bRadX : holes.radX;
          const holeHeight = y === 0 || y + 1 === holes.cntY ? holes.bRadY : holes.radY;
          const variety = holeWidth === 0 || holeHeight === 0 ? 0 : holes.variety;
          this.local.startX = phpRound((x + y * variety) * holes.steps) / holes.cntX / holes.steps;
          const top = y + 1 === holes.cntY;
          this.web(sink, holeWidth, holeHeight, {
            B: y === 0,
            T: top && vase.dome <= 0,
            L: seam && x === 0,
            R: seam && x + 1 === holes.cntX,
          });
          if (top && vase.dome > 0) this.dome(sink, vase.dome, vase.domeSteps, false);
        }
      }
    }
  }
}

/** Sammelt Dreiecke in einem wachsenden Float32Array (9 Zahlen je Dreieck). */
export class TriangleBuffer implements TriangleSink {
  private data = new Float32Array(9 * 4096);
  count = 0;

  constructor(private readonly limit = Number.POSITIVE_INFINITY) {}

  triangle(a: Vec3, b: Vec3, c: Vec3): void {
    if (this.count >= this.limit) throw new LampTooComplexError(this.limit);
    const offset = this.count * 9;
    if (offset + 9 > this.data.length) {
      const next = new Float32Array(this.data.length * 2);
      next.set(this.data);
      this.data = next;
    }
    const d = this.data;
    d[offset] = a[0];
    d[offset + 1] = a[1];
    d[offset + 2] = a[2];
    d[offset + 3] = b[0];
    d[offset + 4] = b[1];
    d[offset + 5] = b[2];
    d[offset + 6] = c[0];
    d[offset + 7] = c[1];
    d[offset + 8] = c[2];
    this.count++;
  }

  /** Die Eckpunkte aller Dreiecke (Länge 9 × count). */
  positions(): Float32Array {
    return this.data.subarray(0, this.count * 9);
  }
}

export class LampTooComplexError extends Error {
  constructor(readonly limit: number) {
    super(`lamp has more than ${limit} triangles`);
  }
}

/** Höchstzahl an Dreiecken für Vorschau und STL (STL: 50 Byte je Dreieck, also gut 100 MB). */
export const MAX_TRIANGLES = 2_000_000;

/** Die Lampe als Dreiecks-Suppe. Wirft LampTooComplexError über `limit`. */
export function buildLampTriangles(params: LampParams, options: BuildOptions = {}, limit = MAX_TRIANGLES): TriangleBuffer {
  const buffer = new TriangleBuffer(limit);
  new LampGeometry(params, options).build(buffer);
  return buffer;
}

/** Grobe Schätzung der Dreiecke vor dem Rendern (Editor-Warnung, Grenze der API). */
export function estimateTriangles(params: LampParams, options: BuildOptions = {}): number {
  let total = 0;
  for (const { circle, vase, holes } of params.circles) {
    const border = params.border * (1 + vase.border);
    const shells = options.inner !== false && (border > 0 || options.minBorder !== undefined) ? 2 : 1;
    const holed = holes.radX > 0 && holes.radY > 0;
    const perCell = holed ? 8 * holes.steps * shells + (shells === 2 ? 8 * holes.steps : 0) : 2 * shells;
    const cells = holes.cntX * holes.cntY;
    const dome = vase.dome > 0 ? holes.cntX * holes.steps * vase.domeSteps * 2 * shells : 0;
    total += circle.cnt * (cells * perCell + dome + holes.cntX * 4 * holes.steps);
  }
  return total;
}

/** Achsenparallele Hülle der Punkte (für Kamera und Anzeige der Maße). */
export function bounds(positions: Float32Array): { min: Vec3; max: Vec3 } {
  const min: Vec3 = [Infinity, Infinity, Infinity];
  const max: Vec3 = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < positions.length; i += 3) {
    for (let k = 0; k < 3; k++) {
      const v = positions[i + k];
      if (v < min[k]) min[k] = v;
      if (v > max[k]) max[k] = v;
    }
  }
  if (positions.length === 0) return { min: [0, 0, 0], max: [0, 0, 0] };
  return { min, max };
}

/**
 * Binäres STL (Port von stl_lib.php, nur das Binärformat). Die Normale wird aus der Reihenfolge der Eckpunkte
 * berechnet (Rechte-Hand-Regel, nach außen). stl_lib.php hatte sie mit vertauschtem Vorzeichen geschrieben; Slicer
 * richten sich ohnehin nach der Reihenfolge der Eckpunkte.
 */

export const STL_HEADER_BYTES = 80;
export const STL_TRIANGLE_BYTES = 50;

/** Größe der Datei in Byte für `count` Dreiecke. */
export function stlSize(count: number): number {
  return STL_HEADER_BYTES + 4 + count * STL_TRIANGLE_BYTES;
}

function normalOf(p: Float32Array, o: number): [number, number, number] {
  const ux = p[o + 3] - p[o];
  const uy = p[o + 4] - p[o + 1];
  const uz = p[o + 5] - p[o + 2];
  const vx = p[o + 6] - p[o];
  const vy = p[o + 7] - p[o + 1];
  const vz = p[o + 8] - p[o + 2];
  const nx = uy * vz - uz * vy;
  const ny = uz * vx - ux * vz;
  const nz = ux * vy - uy * vx;
  const len = Math.hypot(nx, ny, nz);
  return len > 0 ? [nx / len, ny / len, nz / len] : [0, 0, 0];
}

/** Schreibt die Dreiecke (9 Zahlen je Dreieck) als binäres STL. `name` landet im Kopf (ASCII, gekürzt). */
export function writeBinaryStl(positions: Float32Array, name = "lampdesigner"): Uint8Array {
  const count = Math.floor(positions.length / 9);
  const bytes = new Uint8Array(stlSize(count));
  const view = new DataView(bytes.buffer);
  const header = `lampdesigner ${name}`.replace(/[^\x20-\x7e]/g, "_").slice(0, STL_HEADER_BYTES);
  for (let i = 0; i < header.length; i++) bytes[i] = header.charCodeAt(i);
  view.setUint32(STL_HEADER_BYTES, count, true);
  let at = STL_HEADER_BYTES + 4;
  for (let t = 0; t < count; t++) {
    const o = t * 9;
    const [nx, ny, nz] = normalOf(positions, o);
    view.setFloat32(at, nx, true);
    view.setFloat32(at + 4, ny, true);
    view.setFloat32(at + 8, nz, true);
    at += 12;
    for (let k = 0; k < 9; k++) {
      view.setFloat32(at, positions[o + k], true);
      at += 4;
    }
    view.setUint16(at, 0, true);
    at += 2;
  }
  return bytes;
}

/** Liest ein binäres STL zurück (Tests): Dreiecke als 9 Zahlen je Dreieck. */
export function readBinaryStl(bytes: Uint8Array): Float32Array {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const count = view.getUint32(STL_HEADER_BYTES, true);
  if (bytes.byteLength !== stlSize(count)) throw new Error("STL size does not match the triangle count");
  const out = new Float32Array(count * 9);
  let at = STL_HEADER_BYTES + 4;
  for (let t = 0; t < count; t++) {
    at += 12;
    for (let k = 0; k < 9; k++) {
      out[t * 9 + k] = view.getFloat32(at, true);
      at += 4;
    }
    at += 2;
  }
  return out;
}

/**
 * Prüft, ob die Dreiecke eine geschlossene, gleich orientierte Hülle bilden: Eckpunkte werden auf `precision` mm
 * zusammengefasst, jede gerichtete Kante muss genau einmal in Gegenrichtung vorkommen. Entartete Dreiecke (zwei
 * gleiche Eckpunkte, etwa an der Kuppelspitze) zählen nicht. Dazu das Volumen (positiv = Normalen nach außen).
 */
export function checkClosedMesh(
  positions: Float32Array,
  precision = 1e-3,
): { closed: boolean; openEdges: number; volume: number } {
  const ids = new Map<string, number>();
  const id = (o: number) => {
    const key = `${Math.round(positions[o] / precision)},${Math.round(positions[o + 1] / precision)},${Math.round(positions[o + 2] / precision)}`;
    let v = ids.get(key);
    if (v === undefined) {
      v = ids.size;
      ids.set(key, v);
    }
    return v;
  };
  const edges = new Map<string, number>();
  let volume = 0;
  for (let o = 0; o < positions.length; o += 9) {
    const a = id(o);
    const b = id(o + 3);
    const c = id(o + 6);
    volume +=
      (positions[o] * (positions[o + 4] * positions[o + 8] - positions[o + 5] * positions[o + 7]) -
        positions[o + 1] * (positions[o + 3] * positions[o + 8] - positions[o + 5] * positions[o + 6]) +
        positions[o + 2] * (positions[o + 3] * positions[o + 7] - positions[o + 4] * positions[o + 6])) /
      6;
    if (a === b || b === c || a === c) continue;
    for (const [from, to] of [
      [a, b],
      [b, c],
      [c, a],
    ]) {
      const key = `${from}>${to}`;
      edges.set(key, (edges.get(key) ?? 0) + 1);
    }
  }
  let openEdges = 0;
  for (const [key, n] of edges) {
    const [from, to] = key.split(">");
    const back = edges.get(`${to}>${from}`) ?? 0;
    if (n !== 1 || back !== 1) openEdges++;
  }
  return { closed: openEdges === 0, openEdges, volume };
}

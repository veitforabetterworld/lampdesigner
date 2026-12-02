import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import {
  buildLampTriangles,
  estimateTriangles,
  LampGeometry,
  LampTooComplexError,
  linearWave,
  MIN_STL_BORDER,
  modulatorValue,
  phpLooseEqualStrings,
  phpRound,
  type Vec3,
} from "./geometry.js";
import { defaultCircle, defaultLampParams, defaultModulation, lampParamsSchema, type LampParams } from "./params.js";
import { checkClosedMesh, readBinaryStl, writeBinaryStl } from "./stl.js";

const here = dirname(fileURLToPath(import.meta.url));

function cylinder(patch: Partial<LampParams> = {}): LampParams {
  return {
    version: 1,
    height: 100,
    radius: 20,
    border: 1,
    rot: 0,
    color: "#eeeeee",
    circles: [{ ...defaultCircle("1"), holes: { ...defaultCircle().holes, cntX: 24, cntY: 6 } }],
    modulations: [],
    ...patch,
  };
}

/** Ein Punkt der Hülle einer einzelnen Lampe (Kreis 0, Lampe 0). */
function pointOf(params: LampParams, h: number, v: number, inner = false): Vec3 {
  const geometry = new LampGeometry(params);
  let point: Vec3 = [0, 0, 0];
  // build() setzt den Zustand der Lampe; danach liefert point() Punkte dieser Lampe.
  geometry.build({ triangle: () => undefined });
  point = geometry.point(h, v, inner);
  return point;
}

const close = (a: number, b: number, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, `${a} != ${b}`);

describe("PHP helpers", () => {
  it("rounds like PHP", () => {
    assert.equal(phpRound(2.5), 3);
    assert.equal(phpRound(-2.5), -3);
    assert.equal(phpRound(-2.4), -2);
  });

  it("compares circle names like PHP ==", () => {
    assert.ok(phpLooseEqualStrings("1", "1.0"));
    assert.ok(phpLooseEqualStrings("Knospe", "Knospe"));
    assert.ok(!phpLooseEqualStrings("1", "Knospe"));
  });

  it("makes the linear wave a triangle in phase with sine", () => {
    close(linearWave(0), 0);
    close(linearWave(0.25), 1);
    close(linearWave(0.5), 0);
    close(linearWave(0.75), -1);
    close(linearWave(0.125), 0.5);
    close(linearWave(1.25), 1);
  });
});

describe("modulator", () => {
  const mod = { ...defaultModulation("radius"), force: 0.5, cntX: 3, cntY: 0, start: 0 };

  it("is a sine around the lamp", () => {
    close(modulatorValue(mod, 1 / 12, 0, "1"), 0.5);
    close(modulatorValue(mod, 0.25, 0.7, "1"), 0.5 * Math.sin(2 * Math.PI * 0.75));
  });

  it("rounds cntX like addModulation (half values only with abs)", () => {
    close(modulatorValue({ ...mod, cntX: 2.6 }, 0.1, 0, "1"), 0.5 * Math.sin(2 * Math.PI * 0.3));
    close(modulatorValue({ ...mod, cntX: 2.6, abs: true }, 0.1, 0, "1"), 0.5 * Math.abs(Math.sin(2 * Math.PI * 0.25)));
  });

  it("applies only to its circle, or to all others with cBar", () => {
    assert.equal(modulatorValue({ ...mod, circle: "a" }, 1 / 12, 0, "b"), 0);
    close(modulatorValue({ ...mod, circle: "a" }, 1 / 12, 0, "a"), 0.5);
    close(modulatorValue({ ...mod, circle: "a", cBar: true }, 1 / 12, 0, "b"), 0.5);
    assert.equal(modulatorValue({ ...mod, circle: "a", cBar: true }, 1 / 12, 0, "a"), 0);
    // "0" bedeutete im Formular „alle“.
    close(modulatorValue({ ...mod, circle: "0" }, 1 / 12, 0, "b"), 0.5);
  });

  it("scales by the force sub-modulation", () => {
    const modF = { ...defaultModulation(), force: 1, cntX: 0, cntY: 0, start: 0.25 }; // sin(π/2) = 1
    close(modulatorValue({ ...mod, modF }, 1 / 12, 0, "1"), 1);
  });
});

describe("lamp geometry (getXYZ)", () => {
  it("puts a plain lamp on a circle with the radius", () => {
    const p = cylinder();
    const [x, y, z] = pointOf(p, 0.25, 0.5);
    close(x, 0, 1e-9);
    close(y, 20);
    close(z, 50);
    const inner = pointOf(p, 0, 1, true);
    close(inner[0], 19);
    close(inner[2], 100);
  });

  it("modulates the radius", () => {
    const p = cylinder({ modulations: [{ ...defaultModulation("radius"), force: 0.25, cntX: 0, cntY: 1, start: 0 }] });
    const [x, y] = pointOf(p, 0, 0.25);
    close(Math.hypot(x, y), 20 * 1.25);
  });

  it("places the lamps of a circle around the center", () => {
    const p = cylinder({ circles: [{ ...defaultCircle("1"), circle: { name: "1", cnt: 4, rad: 50, rot: 0 } }] });
    const geometry = new LampGeometry(p);
    const centers: Vec3[] = [];
    geometry.build({ triangle: () => undefined });
    // Nach build() ist die letzte Lampe (n = 3, Position 3/4) gesetzt: Mitte bei (50·sin(270°), 50·cos(270°)).
    const a = geometry.point(0, 0, false);
    const b = geometry.point(0.5, 0, false);
    centers.push([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 0]);
    close(centers[0][0], -50, 1e-9);
    close(centers[0][1], 0, 1e-9);
  });
});

describe("closed hull", () => {
  it("closes a plain lamp with wall, bottom and top rim", () => {
    const buffer = buildLampTriangles(cylinder());
    // 24·6 Felder je 2 Dreiecke außen und innen, Boden- und Oberkante je 24·2.
    assert.equal(buffer.count, 24 * 6 * 4 + 24 * 2 * 2);
    const check = checkClosedMesh(buffer.positions());
    assert.equal(check.openEdges, 0);
    assert.ok(check.volume > 0, "normals point outwards");
    const ring = Math.PI * (20 * 20 - 19 * 19) * 100;
    assert.ok(Math.abs(check.volume - ring) / ring < 0.03, `volume ${check.volume} vs ${ring}`);
  });

  it("closes lamps with round holes, offset rows and a dome", () => {
    const holes = { cntX: 12, cntY: 5, steps: 3, radX: 0.6, radY: 0.7, bRadX: 0.6, bRadY: 0.7, variety: 0.5 };
    const p = cylinder({
      circles: [{ ...defaultCircle("1"), holes }],
      modulations: [{ ...defaultModulation("radius"), force: 0.2, cntX: 0, cntY: 0.5, start: 0 }],
    });
    const check = checkClosedMesh(buildLampTriangles(p).positions());
    assert.equal(check.openEdges, 0);
    assert.ok(check.volume > 0);

    const dome = cylinder({ circles: [{ ...defaultCircle("1"), vase: { ...defaultCircle().vase, dome: 15, domeSteps: 5 } }] });
    const domeCheck = checkClosedMesh(buildLampTriangles(dome).positions());
    assert.equal(domeCheck.openEdges, 0);
    assert.ok(domeCheck.volume > 0);
  });

  it("gives lamps without wall a minimum wall for the STL", () => {
    const thin = cylinder({ border: 0 });
    assert.equal(buildLampTriangles(thin).count, 24 * 6 * 2, "like PHP: only the outer shell");
    const solid = buildLampTriangles(thin, { minBorder: MIN_STL_BORDER });
    assert.equal(checkClosedMesh(solid.positions()).openEdges, 0);
  });

  it("keeps the seam walls of PHP only on request", () => {
    const withSeam = buildLampTriangles(cylinder(), { seamWalls: true }).count;
    assert.equal(withSeam, buildLampTriangles(cylinder()).count + 2 * 6 * 2);
  });

  it("stops at the triangle limit", () => {
    assert.throws(() => buildLampTriangles(cylinder(), {}, 100), LampTooComplexError);
    const estimate = estimateTriangles(cylinder());
    const real = buildLampTriangles(cylinder()).count;
    assert.ok(estimate >= real * 0.8 && estimate <= real * 1.5, `${estimate} vs ${real}`);
  });
});

describe("STL", () => {
  it("writes binary STL that reads back", () => {
    const buffer = buildLampTriangles(defaultLampParams());
    const bytes = writeBinaryStl(buffer.positions(), "Test");
    assert.equal(bytes.byteLength, 84 + 50 * buffer.count);
    assert.deepEqual(readBinaryStl(bytes), buffer.positions());
    assert.equal(new TextDecoder().decode(bytes.subarray(0, 17)), "lampdesigner Test");
  });

  it("builds the default lamp as a valid closed solid", () => {
    assert.ok(lampParamsSchema.safeParse(defaultLampParams()).success);
    assert.equal(checkClosedMesh(buildLampTriangles(defaultLampParams()).positions()).openEdges, 0);
  });
});

describe("legacy lamps (apps/api/seed)", () => {
  const file = join(here, "../../../apps/api/seed/legacy-lamps.json");
  it("renders every imported lamp", { skip: existsSync(file) ? false : "no seed" }, () => {
    const lamps = JSON.parse(readFileSync(file, "utf8")) as Array<{ legacyId: string; params: LampParams }>;
    assert.ok(lamps.length >= 50);
    for (const lamp of lamps) {
      const params = lampParamsSchema.parse(lamp.params);
      const buffer = buildLampTriangles(params, { minBorder: MIN_STL_BORDER });
      assert.ok(buffer.count > 0, lamp.legacyId);
      const positions = buffer.positions();
      for (let i = 0; i < positions.length; i++) assert.ok(Number.isFinite(positions[i]), lamp.legacyId);
    }
  });
});

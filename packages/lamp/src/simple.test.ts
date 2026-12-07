import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildLampTriangles } from "./geometry.js";
import { checkClosedMesh } from "./stl.js";
import { defaultLampParams, defaultModulation, lampParamsSchema } from "./params.js";
import { applyHoles, applyPattern, applyShape, HOLES, otherModulations, PATTERNS, readSimple, SHAPES } from "./simple.js";

describe("einfacher Editor", () => {
  it("Rundweg: jede Form, jedes Muster und jedes Lochbild lässt sich wieder auslesen", () => {
    for (const shape of SHAPES)
      for (const pattern of PATTERNS)
        for (const holes of HOLES) {
          let p = applyShape(defaultLampParams(), shape);
          p = applyPattern(p, pattern, 10, 5, 0.25);
          p = applyHoles(p, holes, 6);
          assert.ok(lampParamsSchema.safeParse(p).success, `${shape}/${pattern}/${holes} gültig`);
          const s = readSimple(p);
          assert.equal(s.shape, shape);
          assert.equal(s.pattern, pattern);
          assert.equal(s.holes, holes);
          if (pattern !== "none") {
            assert.equal(s.count, 10);
            assert.equal(s.depth, 5);
          }
          if (pattern === "spiral") assert.ok(Math.abs(s.twist - 0.25) < 1e-9);
          if (holes !== "none") assert.equal(s.holeSize, 6);
        }
  });

  it("fremde Modulationen bleiben, nur die eigenen werden ersetzt", () => {
    const own = { ...defaultLampParams(), modulations: [{ ...defaultModulation("rot"), force: 0.2 }] };
    let p = applyShape(own, "vase");
    p = applyPattern(p, "waves", 8, 4, 0);
    p = applyShape(p, "cone");
    p = applyPattern(p, "ribs", 6, 3, 0);
    assert.equal(p.modulations.length, 3);
    assert.equal(otherModulations(p), 1);
    assert.equal(p.modulations.find((m) => !m.role)?.type, "rot");
  });

  it("alte Lampen ohne role: Grundform Zylinder, Muster keins, Profi-Wellen werden gezählt", () => {
    const legacy = { ...defaultLampParams(), modulations: defaultLampParams().modulations.map(({ role: _role, ...m }) => m) };
    const s = readSimple(legacy);
    assert.equal(s.shape, "cylinder");
    assert.equal(s.pattern, "none");
    assert.equal(otherModulations(legacy), 2);
  });

  it("die Startlampe ist eine Vase mit 8 Wellen, ganz im einfachen Editor", () => {
    const s = readSimple(defaultLampParams());
    assert.deepEqual([s.shape, s.pattern, s.count, s.depth], ["vase", "waves", 8, 5]);
    assert.equal(otherModulations(defaultLampParams()), 0);
  });

  it("die Geometrie bleibt geschlossen druckbar", () => {
    let p = applyShape(defaultLampParams(), "drop");
    p = applyPattern(p, "spiral", 12, 6, 0.5);
    p = applyHoles(p, "honeycomb", 7);
    for (const holes of ["dots", "honeycomb", "slots", "none"] as const) {
      const check = checkClosedMesh(buildLampTriangles(applyHoles(p, holes, 7), { minBorder: 0.6 }).positions());
      assert.equal(check.openEdges, 0, holes);
      assert.ok(check.volume > 0, holes);
    }
  });
});

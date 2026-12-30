"use strict";

// Run all tests with: node --test tests/*.test.js
const assert = require("node:assert/strict");
const { test } = require("node:test");
const load = require("./load.js");

const GlyphMesh = load("GlyphMesh", ["glyph-mesh.js"]);
const GlyphField = load("GlyphField", ["glyph-field.js"]);
const Style = load("Style", ["style.js"]);
const Matrix = load("Matrix", ["matrix.js"]);
const Lighting = load("Lighting", ["lighting.js"]);

/** A ring, so that the shape has a hole like the letter O. */
function ringField() {
  const size = 40;
  const cellSize = 0.05;
  const values = Float32Array.from({ length: size * size }, (_, i) => {
    const x = ((i % size) - 19.5) * cellSize;
    const y = (Math.floor(i / size) - 19.5) * cellSize;
    return 0.2 - Math.abs(Math.hypot(x, y) - 0.6);
  });
  return { columns: size, rows: size, values, cellSize, left: -19.5 * cellSize, top: 19.5 * cellSize };
}

function buildSolid(segments) {
  return GlyphMesh.buildSolid(ringField(), segments);
}

function buildInflated(segments) {
  return GlyphMesh.buildInflated(GlyphField.inflate(ringField()), segments);
}

for (const build of [buildSolid, buildInflated]) {
  for (const segments of [2, 6]) {
    test(`${build.name} with ${segments} edge segments gives a closed mesh`, () => {
      const vertices = build(segments);
      const key = (i) => [0, 1, 2].map((k) => Math.round(vertices[i * 6 + k] * 1e5)).join();
      const edges = new Map();
      for (let i = 0; i < vertices.length / 6; i += 3) {
        const corners = [key(i), key(i + 1), key(i + 2)];
        if (new Set(corners).size < 3) continue;
        corners.forEach((corner, k) => {
          const edge = [corner, corners[(k + 1) % 3]].sort().join("|");
          edges.set(edge, (edges.get(edge) ?? 0) + 1);
        });
      }
      assert.ok(edges.size > 1000);
      assert.equal([...edges.values()].filter((count) => count % 2 !== 0).length, 0);
    });
  }

  test(`${build.name} gives unit normals`, () => {
    const vertices = build(6);
    for (let i = 0; i < vertices.length; i += 6) {
      assert.ok(Math.abs(Math.hypot(...vertices.slice(i + 3, i + 6)) - 1) < 1e-4);
    }
  });
}

test("an inflated stroke is about as deep as it is wide", () => {
  const vertices = buildInflated(6);
  let depth = 0;
  for (let i = 2; i < vertices.length; i += 6) depth = Math.max(depth, vertices[i]);
  assert.ok(depth > 0.18 && depth < 0.26, `depth ${depth}`);
});

test("a style change ends with only the chosen style", () => {
  assert.deepEqual({ ...Style.fade(Style.only("metal"), "water", 100) }, { metal: 0, fire: 0, water: 1, bubble: 0 });
});

test("the light looks along its direction", () => {
  const [x, y, z] = [-0.48, 0.6, 0.64];
  const m = Matrix.directionalLight([x, y, z], 2);
  const lit = [0, 1, 2].map((row) => m[row] * x + m[4 + row] * y + m[8 + row] * z);
  [0, 0, -0.5].forEach((expected, i) => assert.ok(Math.abs(lit[i] - expected) < 1e-6));
});

test("a lighting change ends at the chosen preset", () => {
  const light = Lighting.fade(Lighting.PRESETS.studio, "neon", 100);
  Lighting.PRESETS.neon.keyColor.forEach((value, i) => assert.ok(Math.abs(light.keyColor[i] - value) < 1e-6));
});

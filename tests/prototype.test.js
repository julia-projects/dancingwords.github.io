"use strict";

// Run with: node --test tests/prototype.test.js
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const { test } = require("node:test");
const vm = require("node:vm");

function load(file, name) {
  const source = readFileSync(join(__dirname, "..", "js", file), "utf8");
  return vm.runInNewContext(`${source}\n${name}`);
}

const Word = load("word.js", "Word");
const GlyphMesh = load("glyph-mesh.js", "GlyphMesh");
const Matrix = load("matrix.js", "Matrix");

const CAMERA_DISTANCE = 10;
const rayTo = (x, y, z) => ({
  distance: CAMERA_DISTANCE,
  slope: [x / (CAMERA_DISTANCE - z), y / (CAMERA_DISTANCE - z)],
});

function settledWord(text) {
  const word = Word.create(() => 0.4);
  word.setText(text);
  word.advance(8);
  return word;
}

const rayToLetter = (letter) => rayTo(...letter.position);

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

test("letters settle in reading order", () => {
  const xs = settledWord("CAT").letters().map((letter) => letter.position[0]);
  assert.ok(xs[0] < xs[1] && xs[1] < xs[2]);
});

test("dragging the first letter to the end reorders the word", () => {
  const word = settledWord("CAT");
  const [first] = word.letters();
  assert.equal(word.grab(rayToLetter(first)), true);
  word.dragTo(rayTo(3, 0, 1));
  word.advance(1);
  word.release();
  assert.equal(word.text(), "ATC");
});

test("a grabbed letter that is not moved keeps its place", () => {
  const word = settledWord("CAT");
  word.grab(rayToLetter(word.letters()[1]));
  word.advance(1);
  assert.equal(word.text(), "CAT");
});

test("empty space cannot be grabbed", () => {
  assert.equal(settledWord("CAT").grab(rayTo(0, 3, 0)), false);
  assert.equal(settledWord("").grab(rayTo(0, 0, 0)), false);
});

test("changing the text keeps shared letters and removes spare ones", () => {
  const word = settledWord("CAT");
  const [c, a] = word.letters();
  word.setText("AC");
  assert.deepEqual([...word.letters().slice(0, 2)], [a, c]);
  word.advance(4);
  assert.equal(word.letters().length, 2);
});

test("removing the dragged letter ends the drag", () => {
  const word = settledWord("CAT");
  word.grab(rayToLetter(word.letters()[0]));
  word.setText("AT");
  word.advance(1);
  assert.equal(word.text(), "AT");
});

test("the letter mesh is closed", () => {
  const vertices = GlyphMesh.build(ringField());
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

test("the letter mesh has unit normals", () => {
  const vertices = GlyphMesh.build(ringField());
  for (let i = 0; i < vertices.length; i += 6) {
    assert.ok(Math.abs(Math.hypot(...vertices.slice(i + 3, i + 6)) - 1) < 1e-4);
  }
});

test("the light looks along its direction", () => {
  const [x, y, z] = [-0.48, 0.6, 0.64];
  const m = Matrix.directionalLight([x, y, z], 2);
  const lit = [0, 1, 2].map((row) => m[row] * x + m[4 + row] * y + m[8 + row] * z);
  [0, 0, -0.5].forEach((expected, i) => assert.ok(Math.abs(lit[i] - expected) < 1e-6));
});

"use strict";

const assert = require("node:assert/strict");
const { test } = require("node:test");
const load = require("./load.js");

const { Board, Stage, FreeLayout } = load("({ Board, Stage, FreeLayout })", [
  "letter.js", "board.js", "layout.js", "free-layout.js", "stage.js",
]);

const DISTANCE = 10;
const LIST = { left: -0.5, right: -0.3, top: 0.2, bottom: -0.2 };
const VIEW = {
  distance: DISTANCE,
  words: LIST,
  workspace: { left: -0.25, right: 0.25, top: 0.2, bottom: -0.2 },
  saved: { left: 0.3, right: 0.5, top: 0.2, bottom: -0.2 },
};

/** A stage with the letters of `text` settled in the workspace. */
function createScene(text) {
  const board = Board.create();
  board.takeWord(board.addWord(text));
  const stage = Stage.create(board, () => 0.4, { calm: true });
  stage.setView(VIEW);
  stage.setTurning(true);
  settle(stage);
  return { board, stage };
}

const settle = (stage) => {
  for (let i = 0; i < 100; i++) stage.advance(0.05);
};

const slopeOf = ({ position: [x, y, z] }) => [x / (DISTANCE - z), y / (DISTANCE - z)];

function dropAt(stage, letter, slope) {
  stage.grab(letter, slopeOf(letter));
  stage.dragTo(slope);
  settle(stage);
  stage.drop();
  settle(stage);
}

function assertNear(actual, expected, tolerance = 0.02) {
  const isNear = [...actual].every((value, i) => Math.abs(value - expected[i]) < tolerance);
  assert.ok(isNear, `${actual} is not near ${expected}`);
}

const shapeOf = (board) => board.workspace().map(({ home }) => [...home.position, home.angle]);

test("a letter dropped away from the row stays there, and so do the others", () => {
  const { board, stage } = createScene("CAT");
  const [first, ...others] = board.workspace();
  const before = others.map(slopeOf);
  dropAt(stage, first, [0.1, 0.12]);
  assert.equal(stage.layout(), "free");
  assertNear(slopeOf(first), [0.1, 0.12]);
  others.forEach((letter, i) => assertNear(slopeOf(letter), before[i]));
});

test("a letter dropped a little beside the row goes back into it", () => {
  const { board, stage } = createScene("CAT");
  const [first] = board.workspace();
  const [x, y] = slopeOf(first);
  dropAt(stage, first, [x, y + 0.03]);
  assert.equal(board.text(), "CAT");
  assert.equal(stage.layout(), "row");
});

test("a letter dropped outside the workspace stays at its edge", () => {
  const { board, stage } = createScene("CAT");
  dropAt(stage, board.workspace()[0], [0.9, 0.9]);
  const { home } = board.workspace().find(({ character }) => character === "C");
  assert.ok(home.position[0] < 2.5 && home.position[1] < 2);
});

test("a circle starts at the top, runs clockwise and has the tops outwards", () => {
  const { board, stage } = createScene("TEACUPS");
  stage.arrange("circle");
  settle(stage);
  const { workspace } = board;
  const radius = Math.hypot(...slopeOf(workspace()[0]));
  assertNear(slopeOf(workspace()[0]), [0, radius]);
  assert.ok(slopeOf(workspace()[1])[0] > 0.05);
  for (const letter of workspace()) {
    const { rotation: [, , angle] } = letter;
    assertNear(slopeOf(letter), [-Math.sin(angle) * radius, Math.cos(angle) * radius]);
  }
  stage.arrange("row");
  settle(stage);
  assertNear(workspace().map(({ rotation }) => rotation[2]), Array(7).fill(0), 0.05);
  assert.equal(board.text(), "TEACUPS");
});

test("without turning, all letters are upright, also in a circle", () => {
  const { board, stage } = createScene("TEACUPS");
  stage.turn(board.workspace()[0], Math.PI);
  stage.arrange("circle");
  settle(stage);
  const before = board.workspace()[3].position[1];
  stage.setTurning(false);
  settle(stage);
  assertNear(board.workspace().map(({ rotation }) => rotation[2]), Array(7).fill(0), 0.05);
  assert.ok(before < -0.5 && board.workspace()[3].position[1] < -0.5);
  const homes = board.workspace().map(({ home }) => home);
  homes.forEach(({ position: [x, y], scale }, i) => {
    for (const { position } of homes.slice(i + 1)) {
      const isApart = Math.abs(x - position[0]) > 0.8 * scale || Math.abs(y - position[1]) > scale;
      assert.ok(isApart, "letters overlap");
    }
  });
});

test("a letter dropped elsewhere on the circle changes the order", () => {
  const { board, stage } = createScene("TEACUPS");
  stage.arrange("circle");
  settle(stage);
  const [first, , , fourth] = board.workspace();
  dropAt(stage, first, slopeOf(fourth));
  assert.equal(stage.layout(), "circle");
  assert.equal(board.text().length, 7);
  assert.notEqual(board.text()[0], "T");
});

test("a turned letter is found where it is drawn", () => {
  const { board, stage } = createScene("CAT");
  const [, middle] = board.workspace();
  stage.turn(middle, Math.PI);
  settle(stage);
  assertNear([Math.cos(middle.rotation[2])], [-1]);
  assert.equal(stage.letterAt(slopeOf(middle)), middle);
});

test("suggestions keep the places and turns of a free layout", () => {
  const { board, stage } = createScene("CAT");
  dropAt(stage, board.workspace()[0], [-0.1, 0.12]);
  stage.turn(board.workspace()[1], Math.PI / 2);
  stage.advance(0);
  const before = shapeOf(board);
  board.spell("TCA");
  stage.advance(0);
  assert.equal(board.text(), "TCA");
  shapeOf(board).forEach((place, i) => assertNear(place, before[i], 1e-9));
});

test("a letter dropped on another one floats in front of it", () => {
  const { board, stage } = createScene("CAT");
  const [first, second] = board.workspace();
  dropAt(stage, first, [0, 0.15]);
  dropAt(stage, first, slopeOf(second));
  assert.ok(first.home.position[2] > second.home.position[2] + 0.2);
  assert.equal(stage.letterAt(slopeOf(second)), first);
});

test("a word taken into a free layout keeps clear of the letters there", () => {
  const { board, stage } = createScene("CAT");
  dropAt(stage, board.workspace()[0], [0, 0.15]);
  board.takeWord(board.addWord("DOG"));
  settle(stage);
  assert.equal(board.workspace().length, 6);
  const [added] = board.workspace().slice(3);
  const nearest = Math.min(...board.workspace().slice(0, 3).map(({ spot }) => Math.abs(spot.y - added.spot.y)));
  assert.ok(nearest > added.home.scale / 2);
});

test("a free layout keeps its shape when the area changes, and ends with the last letter", () => {
  const { board, stage } = createScene("CAT");
  dropAt(stage, board.workspace()[0], [0.1, 0.12]);
  const before = shapeOf(board);
  stage.setView({ ...VIEW, workspace: { left: -0.125, right: 0.125, top: 0.2, bottom: -0.2 } });
  stage.advance(0);
  shapeOf(board).forEach(([x, y], i) => assertNear([x, y], [before[i][0] / 2, before[i][1] / 2], 1e-9));
  board.clearWorkspace();
  stage.advance(0);
  assert.equal(stage.layout(), "row");
});

test("letters are read as rings, waves or lines", () => {
  const read = (letters) => FreeLayout.inReadingOrder(
    letters.map(([character, x, y, angle = 0]) => ({ character, angle, spot: { x, y } })), { scale: 1 },
  ).map(({ character }) => character).join("");
  const ring = [..."TEACUP"].map((character, i) => [character, 3 * Math.sin((i * Math.PI) / 3), 3 * Math.cos((i * Math.PI) / 3)]);
  assert.equal(read([...ring].reverse()), "TEACUP");
  assert.equal(read([["T", 2, 1], ["C", 0, 0], ["A", 1, -1]]), "CAT");
  assert.equal(read([["G", 2, -2], ["A", 1, 0.1], ["O", 1, -2], ["C", 0, 0], ["T", 2, 0], ["D", 0, -2.1]]), "CATDOG");
  assert.equal(read([["T", 0, -2], ["C", 0, 2], ["A", 0, 0]]), "CAT");
  assert.equal(read([["C", 0, 3], ["A", 1, 3], ["T", 2, 3], ["D", 0, 0.4], ["O", 1, 0.4], ["G", 2, 0.4]]), "CATDOG");
  const triangle = [..."CAT"].map((character, i) => {
    const turn = (i * 2 * Math.PI) / 3;
    return [character, Math.sin(turn), Math.cos(turn), -turn];
  });
  assert.equal(read(triangle), "CAT");
  assert.equal(read([["C", 0, 0]]), "C");
});

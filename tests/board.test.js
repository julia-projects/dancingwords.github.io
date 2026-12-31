"use strict";

const assert = require("node:assert/strict");
const { test } = require("node:test");
const load = require("./load.js");

const { Board, Stage, Storage } = load("({ Board, Stage, Storage })", [
  "language.js", "word.js", "style.js", "lighting.js", "glyph-library.js", "letter.js", "board.js", "layout.js", "free-layout.js", "stage.js", "storage.js",
]);

const DISTANCE = 10;
const VIEW = {
  distance: DISTANCE,
  words: { left: -0.5, right: -0.3, top: 0.2, bottom: -0.2 },
  workspace: { left: -0.25, right: 0.25, top: 0.2, bottom: -0.1 },
  saved: { left: 0.3, right: 0.5, top: 0.2, bottom: -0.2 },
};

function createScene(...texts) {
  const board = Board.create();
  const words = texts.map(board.addWord);
  const stage = Stage.create(board, () => 0.4);
  stage.setView(VIEW);
  return { board, stage, words };
}

const settle = (stage) => {
  for (let i = 0; i < 100; i++) stage.advance(0.05);
};

const slopeOf = ({ position: [x, y, z] }) => [x / (DISTANCE - z), y / (DISTANCE - z)];

test("each letter of a word can be used once", () => {
  const { board, words: [cat] } = createScene("CAT");
  assert.ok(board.takeLetter(cat.letters[0]));
  assert.equal(board.takeLetter(cat.letters[0]), null);
  board.takeWord(cat);
  assert.equal(board.text(), "CAT");
});

test("letters of several words combine and go back to their own word", () => {
  const { board, words: [cat, dog] } = createScene("CAT", "DOG");
  board.takeWord(cat);
  board.takeWord(dog);
  assert.equal(board.text(), "CATDOG");
  board.returnWord(cat);
  assert.equal(board.text(), "DOG");
  assert.ok(!cat.letters.some(board.isUsed));
});

test("the workspace has a limit", () => {
  const { board, words } = createScene("ABCDEFGHIJKL", "ABCDEFGHIJKL", "CAT");
  assert.deepEqual(words.map(board.takeWord), [true, true, false]);
  assert.equal(board.workspace().length, Board.MAX_WORKSPACE);
});

test("spelling keeps the same letters", () => {
  const { board, words: [word] } = createScene("LETTER");
  board.takeWord(word);
  const before = new Set(board.workspace());
  board.spell("TLEERT");
  assert.equal(board.text(), "TLEERT");
  assert.deepEqual(new Set(board.workspace()), before);
});

test("removing a word takes its letters out of the workspace", () => {
  const { board, stage, words: [cat, dog] } = createScene("CAT", "DOG");
  board.takeWord(cat);
  board.takeWord(dog);
  settle(stage);
  board.removeWord(cat);
  assert.equal(board.text(), "DOG");
  settle(stage);
  assert.equal(board.leaving().length, 0);
});

test("saved anagrams can be found and removed", () => {
  const { board, words: [cat] } = createScene("CAT");
  board.takeWord(cat);
  board.save("CAT", { fromWorkspace: true });
  assert.ok(board.isSaved("CAT"));
  board.removeSaved(board.saved[0]);
  assert.ok(!board.isSaved("CAT"));
});

test("workspace letters are larger on screen than list letters", () => {
  const { board, stage, words: [cat] } = createScene("CAT", "DOG");
  board.takeWord(cat);
  settle(stage);
  const size = (letter) => letter.scale / (DISTANCE - letter.position[2]);
  assert.ok(size(board.workspace()[0]) > 2 * size(cat.letters[0]));
});

test("dragging the first letter to the end reorders the workspace", () => {
  const { board, stage, words: [cat] } = createScene("CAT");
  board.takeWord(cat);
  settle(stage);
  const [first] = board.workspace();
  assert.equal(stage.letterAt(slopeOf(first)), first);
  stage.grab(first, slopeOf(first));
  settle(stage);
  assert.equal(board.text(), "CAT");
  stage.dragTo([0.25, 0]);
  settle(stage);
  stage.drop();
  assert.equal(board.text(), "ATC");
});

test("removing the dragged letter ends the drag", () => {
  const { board, stage, words: [cat] } = createScene("CAT");
  board.takeWord(cat);
  settle(stage);
  const [first] = board.workspace();
  stage.grab(first, slopeOf(first));
  board.returnLetter(first);
  stage.advance(0.05);
  assert.equal(stage.dragged(), null);
  assert.equal(board.text(), "AT");
});

test("the pointer finds free list letters but not used ones", () => {
  const { board, stage, words: [cat] } = createScene("CAT");
  settle(stage);
  const [source] = cat.letters;
  assert.equal(stage.letterAt(slopeOf(source)), source);
  board.takeLetter(source);
  settle(stage);
  assert.equal(stage.letterAt(slopeOf(source)), null);
  assert.equal(stage.letterAt([0, 0.28]), null);
});

test("only the visible page of saved anagrams is shown", () => {
  const { board, stage } = createScene();
  for (let i = 0; i < 12; i++) board.save("CAT");
  stage.setPages({ rows: 10, words: 0, saved: 2 });
  settle(stage);
  const isShown = [...board.saved].map(({ letters }) => letters[0].scale > 0.02);
  assert.deepEqual(isShown, [false, false, ...Array(10).fill(true)]);
});

test("stored data is checked", () => {
  const bad = Storage.clean({ words: ["CAT", 5, "<b>", "ABCDEFGHIJKLM"], saved: "x", style: "ice", lighting: "toString", font: "serif", language: "sk", turning: "yes" });
  assert.deepEqual({ ...bad, words: [...bad.words], saved: [...bad.saved] }, { words: ["CAT"], saved: [], style: "metal", lighting: "studio", font: "serif", language: "sk", turning: false });
  assert.equal(Storage.clean(null).words, null);
});

test("many letters are split into lines and can be dragged between them", () => {
  const { board, stage, words } = createScene("ABCDEFGHIJKL", "MNOPQRSTUVWX");
  words.forEach(board.takeWord);
  settle(stage);
  const [first] = board.workspace();
  const last = board.workspace()[23];
  assert.ok(first.home.position[1] > last.home.position[1]);
  stage.grab(first, slopeOf(first));
  stage.dragTo(slopeOf(last));
  settle(stage);
  assert.equal(board.text(), "BCDEFGHIJKLMNOPQRSTUVWXA");
});

test("a finger finds the nearest letter within its reach", () => {
  const { board, stage, words: [cat] } = createScene("CAT");
  board.takeWord(cat);
  settle(stage);
  const [first] = board.workspace();
  const [x, y] = slopeOf(first);
  const above = [x, y + first.scale / DISTANCE];
  assert.equal(stage.letterAt(above), null);
  assert.equal(stage.letterAt(above, 0.05), first);
});

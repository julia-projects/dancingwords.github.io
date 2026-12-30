"use strict";

const assert = require("node:assert/strict");
const { test } = require("node:test");
const load = require("./load.js");

const Arrangements = load("Arrangements", ["arrangements.js"]);
const Word = load("Word", ["word.js"]);
const Language = load("Language", ["language.js"]);
const Quality = load("Quality", ["quality.js"]);
const CsvFile = load("CsvFile", ["csv-file.js"]);

function allOf(word) {
  const arrangements = Arrangements.create(word);
  const found = [];
  for (let text = arrangements.next(); text !== null; text = arrangements.next()) found.push(text);
  return { arrangements, found };
}

for (const [word, total] of [["CAT", 5], ["LETTER", 179], ["LISTEN", 719], ["DANCING", 2519], ["AB", 1], ["A", 0], ["AAAA", 0]]) {
  test(`${word} has ${total} other arrangements, each shown once`, () => {
    const { arrangements, found } = allOf(word);
    assert.equal(arrangements.total, BigInt(total));
    assert.equal(found.length, total);
    assert.equal(new Set(found).size, total);
    assert.equal(arrangements.shown(), total);
    assert.ok(!found.includes(word));
    const sorted = (text) => [...text].sort().join("");
    assert.ok(found.every((text) => sorted(text) === sorted(word)));
  });
}

test("a full workspace works without listing its arrangements", () => {
  const letters = "ABCDEFGHIJKLMNOPQRSTUVWX";
  const arrangements = Arrangements.create(letters);
  assert.equal(arrangements.total, 620448401733239439359999n);
  const found = Array.from({ length: 1000 }, arrangements.next);
  assert.equal(new Set(found).size, 1000);
  assert.ok(found.every((text) => [...text].sort().join("") === letters));
  // Random order: every letter should come first now and then.
  assert.equal(new Set(found.map((text) => text[0])).size, 24);
});

test("input is split into capitalised words", () => {
  assert.deepEqual([...Word.parse("  Don't, stop;now 42 ", "en")], ["DONT", "STOP", "NOW"]);
  assert.deepEqual([...Word.parse("  123 ", "en")], []);
});

test("the CSV file has a header and one anagram per row", () => {
  assert.equal(CsvFile.format("Anagram", ["TCA", "ŠŽ"]), "\ufeffAnagram\r\nTCA\r\nŠŽ\r\n");
});

for (const [language, input, expected] of [
  ["sk", "kôň ľúbiť", ["KÔŇ", "ĽÚBIŤ"]],
  ["de", "Straße Äpfel", ["STRAẞE", "ÄPFEL"]],
  ["tr", "ışık içmek ağaç", ["IŞIK", "İÇMEK", "AĞAÇ"]],
  ["ru", "ёлка объезд", ["ЁЛКА", "ОБЪЕЗД"]],
  ["uk", "ґанок їжа є", ["ҐАНОК", "ЇЖА", "Є"]],
]) {
  test(`words in "${language}" keep their letters`, () => {
    assert.deepEqual([...Word.parse(input, language)], expected);
    // Some keyboards send a letter and its accent separately.
    assert.deepEqual([...Word.parse(input.normalize("NFD"), language)], expected);
    assert.ok(expected.every(Word.isValid));
  });
}

test("every language has every text", () => {
  const kinds = (texts) => Object.entries(texts).map(([key, text]) => `${key}:${typeof text}:${text.length > 0}`);
  for (const [id, texts] of Object.entries(Language.TEXTS)) {
    assert.deepEqual(kinds(texts), kinds(Language.TEXTS.en), id);
  }
  assert.deepEqual(Object.keys(Language.TEXTS), Object.keys(Language.NAMES));
  assert.equal(Language.translate("de", "progress", 3, 5039), "3 von 5.039");
  assert.equal(Language.translate("en", "progress", 1, 479001599n), "1 of 479,001,599");
  assert.equal(Language.translate("de", "progress", 1, 620448401733239439359999n), "1 von ≈ 6,2 × 10²³");
});

test("sharpness drops only while drawing is slow", () => {
  const quality = Quality.create();
  const run = (seconds, frames) => Array.from({ length: frames }, () => quality.update(seconds)).at(-1);
  assert.equal(run(1 / 60, 300), 2);
  assert.equal(run(5, 300), 2);
  assert.equal(run(0.05, 60), 1.75);
  assert.equal(run(0.05, 6000), 1);
});

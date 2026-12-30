"use strict";

/**
 * Goes through every different arrangement of a word's letters in random order,
 * without repeats and without storing the list: each step scrambles the
 * step number and turns the result into an arrangement.
 */
const Arrangements = (() => {
  const ROUNDS = 4;

  /** Exact for up to 18 letters. The entered word itself is left out. */
  function create(word, random = Math.random) {
    const count = countOf(tally(word));
    const scramble = createScramble(count, random);
    const total = count - 1;
    let step = 0;
    let shown = 0;

    /** Returns the next arrangement, or null after the last one. */
    function next() {
      while (step < count) {
        const arrangement = arrangementAt(scramble(step++), tally(word));
        if (arrangement !== word) {
          shown++;
          return arrangement;
        }
      }
      return null;
    }

    return { total, next, shown: () => shown };
  }

  /** Maps each different letter to how often it occurs. */
  function tally(word) {
    const counts = new Map();
    for (const letter of word) counts.set(letter, (counts.get(letter) ?? 0) + 1);
    return counts;
  }

  /** n! / (a! · b! · …), where a, b, … are the counts of repeated letters. */
  function countOf(counts) {
    let result = 1;
    let placed = 0;
    for (const count of counts.values()) {
      for (let i = 1; i <= count; i++) result = (result * ++placed) / i;
    }
    return result;
  }

  function arrangementAt(index, counts) {
    let left = [...counts.values()].reduce((sum, count) => sum + count, 0);
    let options = countOf(counts);
    let text = "";
    while (left > 0) {
      for (const [letter, count] of counts) {
        const startingHere = (options * count) / left;
        if (index < startingHere) {
          text += letter;
          counts.set(letter, count - 1);
          options = startingHere;
          break;
        }
        index -= startingHere;
      }
      left--;
    }
    return text;
  }

  /** A random one-to-one mapping of 0 … size−1 onto itself (a Feistel network). */
  function createScramble(size, random) {
    const halfBits = Math.max(1, Math.ceil(Math.log2(size) / 2));
    const half = 2 ** halfBits;
    const keys = Array.from({ length: ROUNDS }, () => Math.floor(random() * 2 ** 32));

    const scrambleOnce = (value) => {
      let high = Math.floor(value / half);
      let low = value % half;
      for (const key of keys) [high, low] = [low, (high ^ hash(low, key)) & (half - 1)];
      return high * half + low;
    };

    return (value) => {
      // The network covers a slightly larger range; results outside it are scrambled again.
      let result = scrambleOnce(value);
      while (result >= size) result = scrambleOnce(result);
      return result;
    };
  }

  function hash(value, key) {
    let mixed = Math.imul(value ^ key, 0x9e3779b1);
    mixed = Math.imul(mixed ^ (mixed >>> 15), 0x85ebca6b);
    return mixed ^ (mixed >>> 13);
  }

  return { create };
})();

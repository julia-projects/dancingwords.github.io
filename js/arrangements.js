"use strict";

/**
 * Goes through every different arrangement of some letters in random order,
 * without repeats and without storing the list: each step scrambles the
 * step number and turns the result into an arrangement. The numbers are BigInt,
 * because 24 letters have more arrangements than ordinary numbers can count.
 */
const Arrangements = (() => {
  const ROUNDS = 4;

  /** The given text itself is left out. */
  function create(text, random = Math.random) {
    const count = countOf(tally(text));
    const scramble = createScramble(count, random);
    const total = count - 1n;
    let step = 0n;
    let shown = 0;

    /** Returns the next arrangement, or null after the last one. */
    function next() {
      while (step < count) {
        const arrangement = arrangementAt(scramble(step++), tally(text));
        if (arrangement !== text) {
          shown++;
          return arrangement;
        }
      }
      return null;
    }

    return { total, next, shown: () => shown };
  }

  /** Maps each different letter to how often it occurs. */
  function tally(text) {
    const counts = new Map();
    for (const letter of text) counts.set(letter, (counts.get(letter) ?? 0) + 1);
    return counts;
  }

  /** n! / (a! · b! · …), where a, b, … are the counts of repeated letters. */
  function countOf(counts) {
    let result = 1n;
    let placed = 0n;
    for (const count of counts.values()) {
      for (let i = 1n; i <= count; i++) result = (result * ++placed) / i;
    }
    return result;
  }

  function arrangementAt(index, counts) {
    let left = [...counts.values()].reduce((sum, count) => sum + count, 0);
    let options = countOf(counts);
    let text = "";
    while (left > 0) {
      for (const [letter, count] of counts) {
        const startingHere = (options * BigInt(count)) / BigInt(left);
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
    const halfBits = BigInt(Math.max(1, Math.ceil((size - 1n).toString(2).length / 2)));
    const lowHalf = (1n << halfBits) - 1n;
    const keys = Array.from({ length: ROUNDS }, () => BigInt(Math.floor(random() * 2 ** 53)));

    const scrambleOnce = (value) => {
      let high = value >> halfBits;
      let low = value & lowHalf;
      for (const key of keys) [high, low] = [low, high ^ (hash(low ^ key) & lowHalf)];
      return (high << halfBits) | low;
    };

    return (value) => {
      // The network covers a slightly larger range; results outside it are scrambled again.
      let result = scrambleOnce(value);
      while (result >= size) result = scrambleOnce(result);
      return result;
    };
  }

  /** Mixes the bits of a 64-bit number (the last steps of SplitMix64). */
  function hash(value) {
    let mixed = BigInt.asUintN(64, (value ^ (value >> 30n)) * 0xbf58476d1ce4e5b9n);
    mixed = BigInt.asUintN(64, (mixed ^ (mixed >> 27n)) * 0x94d049bb133111ebn);
    return mixed ^ (mixed >> 31n);
  }

  return { create };
})();

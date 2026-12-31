"use strict";

/**
 * What is where: the entered words, the workspace and the saved anagrams.
 * A word keeps its letters while copies of them are in the workspace, so
 * each letter can be used only once.
 */
const Board = (() => {
  const MAX_WORDS = 10;
  const MAX_WORKSPACE = 24;
  const MAX_SAVED = 200;

  function create() {
    const words = [];
    const saved = [];
    let workspace = [];
    // Removed letters that still have to shrink away.
    let leaving = [];

    function addWord(text) {
      const word = { text };
      word.letters = [...text].map((character) => ({ ...Letter.create(character), word }));
      words.push(word);
      return word;
    }

    function removeWord(word) {
      const isOwn = (letter) => letter.source.word === word;
      leaving.push(...word.letters, ...workspace.filter(isOwn));
      workspace = workspace.filter((letter) => !isOwn(letter));
      words.splice(words.indexOf(word), 1);
    }

    const isUsed = (source) => workspace.some((letter) => letter.source === source);

    /** Copies a word's letter into the workspace; returns null when it is used or there is no room. */
    function takeLetter(source) {
      if (isUsed(source) || workspace.length >= MAX_WORKSPACE) return null;
      // The stage uses `angle`, the user's own turn, and `spot`, the place in a free layout.
      const letter = { ...Letter.create(source.character), source, angle: 0, spot: null };
      Letter.continueFrom(letter, source);
      workspace.push(letter);
      return letter;
    }

    /** Takes the unused letters of a word; returns whether all of them fitted. */
    function takeWord(word) {
      const free = word.letters.filter((source) => !isUsed(source));
      return free.map(takeLetter).every((letter) => letter !== null);
    }

    function returnLetter(letter) {
      Letter.continueFrom(letter.source, letter);
      workspace = workspace.filter((other) => other !== letter);
    }

    function returnWord(word) {
      workspace.filter((letter) => letter.source.word === word).forEach(returnLetter);
    }

    function clearWorkspace() {
      workspace.forEach(returnLetter);
    }

    function moveLetter(letter, index) {
      workspace = workspace.filter((other) => other !== letter);
      workspace.splice(index, 0, letter);
    }

    /** Sets the order in which the workspace letters are read. */
    function reorder(letters) {
      workspace = letters;
    }

    /**
     * Reorders the workspace to read `text`, which must use exactly its letters.
     * The places stay as the user made them, and the letters move between them.
     */
    function spell(text) {
      const spare = [...workspace];
      const places = workspace.map(({ spot, angle }) => ({ spot, angle }));
      workspace = [...text].map((character) =>
        spare.splice(spare.findIndex((letter) => letter.character === character), 1)[0]);
      workspace.forEach((letter, i) => Object.assign(letter, places[i]));
    }

    /** Saves an anagram; its letters fly out of the workspace when `fromWorkspace` is set. */
    function save(text, { fromWorkspace = false } = {}) {
      const letters = [...text].map(Letter.create);
      if (fromWorkspace) letters.forEach((letter, i) => Letter.continueFrom(letter, workspace[i]));
      saved.push({ text, letters });
    }

    function removeSaved(anagram) {
      leaving.push(...anagram.letters);
      saved.splice(saved.indexOf(anagram), 1);
    }

    function forget(isGone) {
      leaving = leaving.filter((letter) => !isGone(letter));
    }

    return {
      words,
      saved,
      workspace: () => workspace,
      leaving: () => leaving,
      text: () => workspace.map((letter) => letter.character).join(""),
      isUsed,
      isSaved: (text) => saved.some((anagram) => anagram.text === text),
      addWord,
      removeWord,
      takeLetter,
      takeWord,
      returnLetter,
      returnWord,
      clearWorkspace,
      moveLetter,
      reorder,
      spell,
      save,
      removeSaved,
      forget,
    };
  }

  return { MAX_WORDS, MAX_WORKSPACE, MAX_SAVED, create };
})();

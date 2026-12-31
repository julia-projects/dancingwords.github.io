"use strict";

/** Carries out what the user asks for and keeps the page in step with the board. */
const Game = (() => {
  const FIRST_VISIT_WORDS = ["DANCING", "WORDS"];

  function create({ board, stage, glyphs, settings }) {
    // The lists are shown page by page: the index of the first visible row.
    const first = { words: 0, saved: 0 };
    let rows = View.readRows();
    let pace = 0;
    // While suggestions run: the arrangements and the seconds since the last one.
    let automatic = null;

    const panel = Panel.create({
      addWords, toggleWord, removeWord, removeSaved, answer, toggleAutomatic, arrange, change,
      turnPage: (list, pages) => scroll(list, pages * rows),
      downloadSaved: (header) => CsvFile.download(header, board.saved.map((anagram) => anagram.text)),
      setPace: (seconds) => { pace = seconds; },
    }, settings);

    function restore({ words, saved }) {
      stage.setTurning(settings.turning);
      (words ?? FIRST_VISIT_WORDS).forEach(board.addWord);
      saved.forEach((text) => board.save(text));
      if (board.words.length > 0) board.takeWord(board.words[0]);
      refresh();
      showHint();
    }

    /** Applies a choice from the settings. */
    function change(setting, value) {
      settings[setting] = value;
      if (setting === "style") glyphs.setForm(Style.CHOICES[value].form);
      if (setting === "font") glyphs.setFont(value);
      if (setting === "language") {
        panel.setLanguage(value);
        refresh();
      }
      if (setting === "turning") {
        stage.setTurning(value);
        if (!automatic) showHint();
      }
      store();
    }

    function store() {
      const isStored = Storage.save({
        words: board.words.map((word) => word.text),
        saved: board.saved.map((anagram) => anagram.text),
        ...settings,
      });
      if (!isStored) panel.showStatus("notStored");
    }

    function refresh() {
      for (const list of ["words", "saved"]) {
        first[list] = Math.max(0, Math.min(first[list], board[list].length - rows));
      }
      stage.setPages({ rows, words: first.words, saved: first.saved });
      panel.showWords(board.words, first.words, rows);
      panel.showSaved(board.saved, first.saved, rows);
      refreshControls();
    }

    function refreshControls() {
      panel.showControls({
        hasLetters: board.workspace().length > 0,
        isAutomatic: automatic !== null,
      });
    }

    function showHint() {
      if (board.workspace().length === 0) panel.showStatus("hintEmpty");
      else if (stage.layout() === "row") panel.showStatus(settings.turning ? "hintTurn" : "hintDrag");
      else panel.showStatus("readsAs", board.text());
    }

    /** Returns whether the input was accepted. */
    function addWords(input) {
      const texts = Word.parse(input, settings.language);
      const problem = problemWith(texts);
      if (problem) {
        panel.showStatus(...problem);
        return false;
      }
      const added = texts.map(board.addWord);
      if (!automatic) {
        if (board.workspace().length === 0) board.takeWord(added[0]);
        showHint();
      }
      first.words = board.words.length;
      refresh();
      store();
      return true;
    }

    /** Returns the message to show, or null when the words can be added. */
    function problemWith(texts) {
      if (texts.length === 0) return ["noLetters"];
      const tooLong = texts.find((text) => text.length > Word.MAX_LENGTH);
      if (tooLong) return ["wordTooLong", Word.MAX_LENGTH];
      if (board.words.length + texts.length > Board.MAX_WORDS) {
        return ["wordsFull", Board.MAX_WORDS];
      }
      return null;
    }

    function removeWord(word) {
      stopAutomatic();
      board.removeWord(word);
      refresh();
      showHint();
      store();
    }

    /** Brings a word's letters to the workspace, or sends them back when all are there. */
    function toggleWord(word) {
      stopAutomatic();
      let fitted = true;
      if (word.letters.every(board.isUsed)) board.returnWord(word);
      else fitted = board.takeWord(word);
      refreshControls();
      if (fitted) showHint();
      else showWorkspaceFull();
    }

    function showWorkspaceFull() {
      panel.showStatus("workspaceFull", Board.MAX_WORKSPACE);
    }

    /** Copies one letter of a word to the workspace so that it can be dragged. */
    function takeLetter(source) {
      stopAutomatic();
      const letter = board.takeLetter(source);
      if (!letter) showWorkspaceFull();
      refreshControls();
      return letter;
    }

    /** Tells how to turn the letter that is being dragged. */
    function startDrag({ isTouch }) {
      if (settings.turning) panel.showStatus(isTouch ? "turnWithFinger" : "turnWithMouse");
    }

    function finishDrag(letter, isBackOnList) {
      // The word may have been removed with the keyboard during the drag.
      if (isBackOnList && board.workspace().includes(letter)) board.returnLetter(letter);
      stage.drop();
      refreshControls();
      showHint();
    }

    /** Places the letters in a "row" or "circle"; suggestions go on in the new shape. */
    function arrange(shape) {
      stage.arrange(shape);
      if (!automatic) showHint();
    }

    function turn(letter, angle) {
      stopAutomatic();
      stage.turn(letter, angle);
    }

    /** Reads the letters again, because turned letters can make a ring. */
    function finishTurn() {
      stage.readAgain();
      showHint();
    }

    function answer(isYes) {
      if (isYes && !saveWorkspace()) return;
      if (automatic) suggestNext();
      else if (!isYes) {
        board.clearWorkspace();
        refreshControls();
        showHint();
      }
    }

    /** Returns false when the list has no room. */
    function saveWorkspace() {
      const text = board.text();
      if (board.isSaved(text)) {
        panel.showStatus("alreadySaved", text);
        return true;
      }
      if (board.saved.length >= Board.MAX_SAVED) {
        panel.showStatus("savedFull", Board.MAX_SAVED);
        return false;
      }
      board.save(text, { fromWorkspace: true });
      first.saved = board.saved.length;
      refresh();
      panel.showStatus("savedOne", text);
      store();
      return true;
    }

    function removeSaved(anagram) {
      board.removeSaved(anagram);
      refresh();
      store();
    }

    function scroll(list, distance) {
      first[list] += distance;
      refresh();
    }

    /** Fits the lists to the window after its size has changed. */
    function resize() {
      rows = View.readRows();
      refresh();
    }

    /** Starts or stops suggesting arrangements of all letters in the workspace. */
    function toggleAutomatic() {
      if (automatic) {
        stopAutomatic();
        showHint();
        return;
      }
      const arrangements = Arrangements.create(board.text());
      if (arrangements.total === 0n) {
        panel.showStatus("noOther", board.text());
        return;
      }
      automatic = { arrangements, waited: 0 };
      refreshControls();
      suggestNext();
    }

    function stopAutomatic() {
      automatic = null;
      refreshControls();
    }

    function suggestNext() {
      const { arrangements } = automatic;
      const text = arrangements.next();
      if (text === null) {
        stopAutomatic();
        panel.showStatus("wasLast");
        return;
      }
      board.spell(text);
      automatic.waited = 0;
      panel.showStatus("progress", arrangements.shown(), arrangements.total);
    }

    /** Moves on to the next suggestion when its time has come. */
    function advance(seconds) {
      if (!automatic || pace === 0) return;
      automatic.waited += seconds;
      if (automatic.waited >= pace) suggestNext();
    }

    return { restore, advance, toggleWord, takeLetter, startDrag, finishDrag, turn, finishTurn, stopAutomatic, scroll, resize };
  }

  return { create };
})();

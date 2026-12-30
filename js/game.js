"use strict";

/** Carries out what the user asks for and keeps the page in step with the board. */
const Game = (() => {
  const FIRST_VISIT_WORDS = ["DANCING", "WORDS"];

  function create({ board, stage, glyphs, settings }) {
    let activeWord = null;
    // The lists are shown page by page: the index of the first visible row.
    const first = { words: 0, saved: 0 };
    let rows = View.readRows();
    let pace = 0;
    // While suggestions run: the arrangements and the seconds since the last one.
    let automatic = null;

    const panel = Panel.create({
      addWords, toggleWord, removeWord, removeSaved, answer, toggleAutomatic, change,
      turnPage: (list, pages) => scroll(list, pages * rows),
      downloadSaved: (header) => CsvFile.download(header, board.saved.map((anagram) => anagram.text)),
      setPace: (seconds) => { pace = seconds; },
    }, settings);

    function restore({ words, saved }) {
      (words ?? FIRST_VISIT_WORDS).forEach(board.addWord);
      saved.forEach((text) => board.save(text));
      activate(board.words[0] ?? null);
      if (activeWord) board.takeWord(activeWord);
      refresh();
      showHint();
    }

    /** Applies a choice from the settings. */
    function change(setting, id) {
      settings[setting] = id;
      if (setting === "style") glyphs.setForm(Style.CHOICES[id].form);
      if (setting === "font") glyphs.setFont(id);
      if (setting === "language") {
        panel.setLanguage(id);
        refresh();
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
        activeText: activeWord?.text,
        isAutomatic: automatic !== null,
      });
    }

    function showHint() {
      panel.showStatus(board.workspace().length > 0
        ? "hintDrag"
        : "hintEmpty");
    }

    function activate(word) {
      activeWord = word;
      stage.setActiveWord(word);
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
        activate(added[0]);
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
      if (word === activeWord) activate(board.words[0] ?? null);
      refresh();
      showHint();
      store();
    }

    /** Brings a word's letters to the workspace, or sends them back when all are there. */
    function toggleWord(word) {
      stopAutomatic();
      activate(word);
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
      if (letter) activate(source.word);
      else showWorkspaceFull();
      refreshControls();
      return letter;
    }

    function finishDrag(letter, isBackOnList) {
      // The word may have been removed with the keyboard during the drag.
      if (isBackOnList && board.workspace().includes(letter)) board.returnLetter(letter);
      refreshControls();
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

    function toggleAutomatic() {
      if (automatic) {
        stopAutomatic();
        showHint();
        return;
      }
      const arrangements = Arrangements.create(activeWord.text);
      if (arrangements.total === 0) {
        panel.showStatus("noOther", activeWord.text);
        return;
      }
      board.clearWorkspace();
      board.takeWord(activeWord);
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

    return { restore, advance, toggleWord, takeLetter, finishDrag, stopAutomatic, scroll, resize };
  }

  return { create };
})();

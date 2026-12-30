"use strict";

/** The page around the letters: lists, buttons, messages, settings and their language. */
const Panel = (() => {
  const element = (id) => document.getElementById(id);

  /**
   * `actions` are called when the user asks for something: addWords(text),
   * toggleWord(word), removeWord(word), removeSaved(anagram), answer(isYes),
   * toggleAutomatic(), setPace(seconds), turnPage(list, pages),
   * downloadSaved(header) and change(setting, id).
   */
  function create(actions, settings) {
    let language = settings.language;
    let status = ["hintEmpty"];
    const translate = (key, ...values) => Language.translate(language, key, ...values);

    connectForm(actions);
    element("yes").addEventListener("click", () => actions.answer(true));
    element("no").addEventListener("click", () => actions.answer(false));
    element("automatic").addEventListener("click", actions.toggleAutomatic);
    element("download").addEventListener("click", () => actions.downloadSaved(translate("anagram")));
    element("pace").addEventListener("change", ({ target }) => actions.setPace(Number(target.value)));
    actions.setPace(Number(element("pace").value));
    for (const list of ["words", "saved"]) {
      element(`${list}-up`).addEventListener("click", () => actions.turnPage(list, -1));
      element(`${list}-down`).addEventListener("click", () => actions.turnPage(list, 1));
    }
    fillSettings();
    closeSettingsOutside();
    setLanguage(language);

    function fillSettings() {
      const choices = {
        style: Style.CHOICES,
        lighting: Lighting.PRESETS,
        font: GlyphLibrary.FONTS,
        language: Language.NAMES,
      };
      for (const [setting, options] of Object.entries(choices)) {
        const select = element(setting);
        select.replaceChildren(...Object.keys(options).map((id) => createOption(setting, id)));
        select.value = settings[setting];
        select.addEventListener("change", () => actions.change(setting, select.value));
      }
    }

    /** Translates the fixed texts; the lists and controls follow when they are shown again. */
    function setLanguage(id) {
      language = id;
      document.documentElement.lang = id;
      for (const item of document.querySelectorAll("[data-text]")) {
        const { text, value } = item.dataset;
        item.textContent = translate(text, Number(value));
      }
      for (const item of document.querySelectorAll("[data-label]")) {
        item.setAttribute("aria-label", translate(item.dataset.label));
      }
      element("download").title = translate("downloadCsv");
      element("word-input").placeholder = translate("typeWord");
      showStatus(...status);
    }

    function showWords(words, first, rows) {
      showRows("words", words, first, rows, (word) => [
        createButton("remove", "×", translate("remove", word.text), () => actions.removeWord(word)),
        createButton("use", word.text, translate("use", word.text), () => actions.toggleWord(word)),
      ]);
    }

    function showSaved(saved, first, rows) {
      showRows("saved", saved, first, rows, (anagram) => [
        createButton("remove", "×", translate("remove", anagram.text), () => actions.removeSaved(anagram)),
        // The letters are drawn in 3D, so screen readers need them as text.
        createSpan("spoken", anagram.text),
      ]);
      element("download").disabled = saved.length === 0;
      element("saved-hint").hidden = saved.length > 0;
    }

    /** Shows one page of a list; `createCells(item)` returns the contents of a row. */
    function showRows(list, items, first, rows, createCells) {
      const last = Math.min(items.length, first + rows);
      element(`${list}-rows`).replaceChildren(...items.slice(first, last).map((item) => {
        const row = document.createElement("li");
        row.append(...createCells(item));
        return row;
      }));
      element(`${list}-pages`).hidden = items.length <= rows;
      element(`${list}-range`).textContent = translate("range", first + 1, last, items.length);
      element(`${list}-up`).disabled = first === 0;
      element(`${list}-down`).disabled = last === items.length;
    }

    function showControls({ hasLetters, activeText, isAutomatic }) {
      element("yes").disabled = !hasLetters;
      element("no").disabled = !hasLetters;
      element("no").textContent = translate(isAutomatic ? "noNext" : "noClear");
      element("automatic").disabled = !activeText;
      showAutomatic(activeText, isAutomatic);
    }

    /** The style sheet shows the short text on phones and the full one elsewhere. */
    function showAutomatic(activeText, isAutomatic) {
      const [full, short] = automaticTexts(activeText, isAutomatic);
      element("automatic").replaceChildren(createSpan("full", full), createSpan("short", short));
      element("automatic").setAttribute("aria-label", full);
    }

    function automaticTexts(activeText, isAutomatic) {
      if (isAutomatic) return [translate("stop"), translate("stop")];
      if (!activeText) return [translate("suggest"), translate("suggest")];
      return [translate("suggestOf", activeText), translate("suggestShort", activeText)];
    }

    /** Shows a text from Language; it stays correct when the language changes. */
    function showStatus(...message) {
      status = message;
      element("status").textContent = translate(...message);
    }

    return { setLanguage, showWords, showSaved, showControls, showStatus };
  }

  function connectForm(actions) {
    element("word-form").addEventListener("submit", (event) => {
      event.preventDefault();
      if (actions.addWords(element("word-input").value)) element("word-input").value = "";
    });
  }

  function createOption(setting, id) {
    const option = document.createElement("option");
    option.value = id;
    // Each language is listed under its own name.
    if (setting === "language") option.textContent = Language.NAMES[id];
    else option.dataset.text = id;
    return option;
  }

  function closeSettingsOutside() {
    document.addEventListener("pointerdown", ({ target }) => {
      if (!element("settings").contains(target)) element("settings").open = false;
    });
  }

  function createButton(className, text, label, onClick) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = className;
    button.textContent = text;
    button.setAttribute("aria-label", label);
    button.addEventListener("click", onClick);
    return button;
  }

  function createSpan(className, text) {
    const span = document.createElement("span");
    span.className = className;
    span.textContent = text;
    return span;
  }

  function showFailure(text) {
    element("failure").textContent = text;
    element("failure").hidden = false;
  }

  return { create, showFailure };
})();

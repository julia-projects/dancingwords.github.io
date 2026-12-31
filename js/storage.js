"use strict";

/** Keeps the words, saved anagrams and settings in this browser between visits. */
const Storage = (() => {
  const KEY = "dancing-words";

  function load() {
    try {
      return clean(JSON.parse(localStorage.getItem(KEY)));
    } catch (error) {
      console.warn("Saved data could not be read", error);
      return clean(null);
    }
  }

  /** Accepts only well-formed data, because the user or another page can change what is stored. */
  function clean(data) {
    return {
      words: cleanTexts(data?.words, Word.MAX_LENGTH, Board.MAX_WORDS),
      saved: cleanTexts(data?.saved, Board.MAX_WORKSPACE, Board.MAX_SAVED) ?? [],
      style: Object.hasOwn(Style.CHOICES, data?.style) ? data.style : "metal",
      lighting: Object.hasOwn(Lighting.PRESETS, data?.lighting) ? data.lighting : "studio",
      font: Object.hasOwn(GlyphLibrary.FONTS, data?.font) ? data.font : "block",
      language: Object.hasOwn(Language.NAMES, data?.language) ? data.language : "en",
      turning: data?.turning === true,
    };
  }

  /** Returns null when there is no list at all, as on a first visit. */
  function cleanTexts(texts, maxLength, maxCount) {
    if (!Array.isArray(texts)) return null;
    const isValid = (text) => typeof text === "string" && Word.isValid(text) && text.length <= maxLength;
    return texts.filter(isValid).slice(0, maxCount);
  }

  /** Returns whether the data was stored. */
  function save(data) {
    try {
      localStorage.setItem(KEY, JSON.stringify(data));
      return true;
    } catch (error) {
      console.warn("Data could not be saved", error);
      return false;
    }
  }

  return { load, clean, save };
})();

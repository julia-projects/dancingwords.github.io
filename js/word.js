"use strict";

/** Rules for the text a user may enter. */
const Word = (() => {
  const MAX_LENGTH = 12;

  // The capital letters of English, Slovak, German, Turkish, Russian and Ukrainian.
  const LETTERS = "A-ZÁÄČĎÉÍĹĽŇÓÔŔŠŤÚÝŽÖÜẞÇĞİŞА-ЯЁҐЄІЇ";
  const OTHER_CHARACTERS = new RegExp(`[^${LETTERS}]`, "g");
  const ONLY_LETTERS = new RegExp(`^[${LETTERS}]+$`);

  /** Splits the input into capitalised words; other characters are dropped. */
  function parse(input, language) {
    return capitalise(input.normalize("NFC"), language)
      .split(/[\s,;]+/)
      .map((part) => part.replace(OTHER_CHARACTERS, ""))
      .filter((word) => word.length > 0);
  }

  /** The language matters for i, which becomes İ in Turkish and I elsewhere. */
  function capitalise(text, language) {
    // Without this, ß would turn into two letters.
    return text.replaceAll("ß", "ẞ").toLocaleUpperCase(language);
  }

  function isValid(text) {
    return ONLY_LETTERS.test(text);
  }

  return { MAX_LENGTH, parse, isValid };
})();

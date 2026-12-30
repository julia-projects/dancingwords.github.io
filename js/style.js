"use strict";

/** What the letters are made of. */
const Style = (() => {
  const FADE_SPEED = 3;

  // `form` is the letter shape from GlyphLibrary that suits the material.
  const CHOICES = {
    metal: { form: "solid" },
    fire: { form: "solid" },
    water: { form: "inflated" },
    bubble: { form: "inflated" },
  };

  /** The share of each material, from 0 to 1, when only `styleId` is used. */
  function only(styleId) {
    return Object.fromEntries(Object.keys(CHOICES).map((id) => [id, id === styleId ? 1 : 0]));
  }

  /** Returns the shares moved towards the chosen style, so that a change fades in. */
  function fade(shares, styleId, seconds) {
    const amount = 1 - Math.exp(-FADE_SPEED * seconds);
    const target = only(styleId);
    return Object.fromEntries(Object.entries(shares).map(([id, share]) =>
      [id, share + (target[id] - share) * amount]));
  }

  return { CHOICES, only, fade };
})();

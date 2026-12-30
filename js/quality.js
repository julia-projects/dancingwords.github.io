"use strict";

/** Lowers the picture's sharpness step by step when the device can't draw fast enough. */
const Quality = (() => {
  // Sharper than this is invisible but costs a lot on high-density screens.
  const BEST = 2;
  const LOWEST = 1;
  const STEP = 0.25;
  const SLOW_FRAME = 1 / 40;
  const FRAMES = 60;
  // Longer pauses come from hidden tabs, not from slow drawing.
  const PAUSE = 0.25;

  function create() {
    let pixelRatio = BEST;
    let frames = 0;
    let total = 0;

    /** Takes the duration of the last frame; returns the most pixels to draw per CSS pixel. */
    function update(seconds) {
      if (seconds > PAUSE) return pixelRatio;
      frames++;
      total += seconds;
      if (frames === FRAMES) {
        if (total / frames > SLOW_FRAME) pixelRatio = Math.max(LOWEST, pixelRatio - STEP);
        frames = 0;
        total = 0;
      }
      return pixelRatio;
    }

    return { update };
  }

  return { create };
})();

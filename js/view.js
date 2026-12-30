"use strict";

/** The camera, and the match between places on the page and places in space. */
const View = (() => {
  const TAN_HALF_FOV = Math.tan((32 * Math.PI) / 360);
  const CAMERA_DISTANCE = 10;
  // Room for the remove button beside each row, in pixels.
  const ROW_BUTTON = 36;

  const canvas = document.getElementById("stage");

  /** The direction from the camera through a point on the screen. */
  function slopeAt({ clientX, clientY }) {
    const { clientWidth, clientHeight } = canvas;
    return [
      ((2 * clientX - clientWidth) / clientHeight) * TAN_HALF_FOV,
      (1 - (2 * clientY) / clientHeight) * TAN_HALF_FOV,
    ];
  }

  /** A length on the screen, in pixels, as a slope. */
  function slopeOf(pixels) {
    return ((2 * pixels) / canvas.clientHeight) * TAN_HALF_FOV;
  }

  /** The style sheet decides the layout; the letters follow it. */
  function readAreas() {
    return {
      distance: CAMERA_DISTANCE,
      workspace: areaOf("workspace"),
      words: areaOf("words-rows", { left: ROW_BUTTON }),
      saved: areaOf("saved-rows", { right: ROW_BUTTON }),
    };
  }

  /** The number of rows on a page of the lists, which the style sheet sets. */
  function readRows() {
    return Number(getComputedStyle(document.documentElement).getPropertyValue("--rows"));
  }

  function areaOf(id, inset = {}) {
    const box = document.getElementById(id).getBoundingClientRect();
    const [left, top] = slopeAt({ clientX: box.left + (inset.left ?? 0), clientY: box.top });
    const [right, bottom] = slopeAt({ clientX: box.right - (inset.right ?? 0), clientY: box.bottom });
    return { left, right, top, bottom };
  }

  /** The camera settings for the renderer. */
  function createCamera() {
    const aspect = canvas.clientWidth / Math.max(1, canvas.clientHeight);
    const listDistance = CAMERA_DISTANCE - Stage.LIST_DEPTH;
    return {
      tanHalfFov: TAN_HALF_FOV,
      aspect,
      distance: CAMERA_DISTANCE,
      // Shadows are needed as far as the corners of the lists.
      radius: Math.hypot(listDistance * TAN_HALF_FOV * Math.hypot(aspect, 1), Stage.LIST_DEPTH),
    };
  }

  return { slopeAt, slopeOf, readAreas, readRows, createCamera };
})();

"use strict";

/**
 * Keeps the 3D shapes of the letters in use. Shapes are built one at a time,
 * so the motion never stops; after a change of font or form each letter keeps
 * its old shape until the new one is ready.
 */
const GlyphLibrary = (() => {
  // Every font covers all letters of Word: system fonts first, then the embedded ones of css/fonts.css.
  const FONTS = {
    block: '"Segoe UI Black", "Words Rubik", sans-serif',
    poster: 'Impact, "Words Oswald", sans-serif',
    serif: 'Georgia, "Noto Serif", "Words Bitter", serif',
    handwritten: '"Segoe Print", "Words Shantell", cursive',
    rounded: '"Words Nunito", sans-serif',
    slab: '"Words Bitter", serif',
    wide: '"Words Unbounded", sans-serif',
    script: '"Words Pacifico", cursive',
    pixel: '"Words Handjet", monospace',
  };
  const FINE_SEGMENTS = 6;
  const COARSE_SEGMENTS = 2;
  const COARSE_STEP = 3;

  /** `form` is "solid" or "inflated". */
  function create(renderer, fontId, formId) {
    const shapes = new Map();
    const wanted = new Set();
    const widths = new Map();
    let font = fontId;
    let form = formId;
    let isFontLoaded = false;

    loadFont();

    /** Returns { fine, coarse } meshes, or undefined while they are being built. */
    function get(character) {
      const shape = shapes.get(character);
      if (shape?.font !== font || shape.form !== form) wanted.add(character);
      return shape;
    }

    function halfWidth(character) {
      if (!widths.has(character)) widths.set(character, GlyphField.halfWidth(character, FONTS[font]));
      return widths.get(character);
    }

    /** Builds one missing shape; call it once per frame. */
    function buildNext() {
      const [character] = wanted;
      if (!character || !isFontLoaded) return;
      wanted.delete(character);
      const outline = GlyphField.create(character, FONTS[font]);
      const isInflated = form === "inflated";
      const field = isInflated ? GlyphField.inflate(outline) : outline;
      const build = isInflated ? GlyphMesh.buildInflated : GlyphMesh.buildSolid;
      const old = shapes.get(character);
      shapes.set(character, {
        font,
        form,
        fine: renderer.uploadMesh(build(field, FINE_SEGMENTS)),
        coarse: renderer.uploadMesh(build(GlyphField.thin(field, COARSE_STEP), COARSE_SEGMENTS)),
      });
      if (old) [old.fine, old.coarse].forEach(renderer.deleteMesh);
    }

    function setFont(id) {
      font = id;
      loadFont();
    }

    /** Embedded fonts are decoded on first use; until then the old shapes stay. */
    async function loadFont() {
      const loading = font;
      isFontLoaded = false;
      widths.clear();
      try {
        await document.fonts.load(`900 100px ${FONTS[loading]}`);
      } catch (error) {
        console.warn("The font could not be loaded; the next one in its list is used", error);
      }
      if (loading !== font) return;
      widths.clear();
      isFontLoaded = true;
    }

    function setForm(id) {
      form = id;
    }

    return { get, halfWidth, buildNext, setFont, setForm };
  }

  return { FONTS, create };
})();

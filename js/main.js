"use strict";

/** Starts the application and draws it frame by frame. */
(() => {
  // Smaller letters are drawn with the simpler shape.
  const FINE_SCALE = 0.45;
  // After a pause, such as a hidden tab, motion continues instead of jumping.
  const MAX_FRAME_SECONDS = 0.05;

  const canvas = document.getElementById("stage");

  function start(stored) {
    const renderer = Renderer.create(canvas);
    const glyphs = GlyphLibrary.create(renderer, stored.font, Style.CHOICES[stored.style].form);
    const board = Board.create();
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const stage = Stage.create(board, glyphs.halfWidth, { calm });
    const { style, lighting, font, language, turning } = stored;
    const settings = { style, lighting, font, language, turning };
    const game = Game.create({ board, stage, glyphs, settings });

    game.restore(stored);
    // The pointer may move before the first frame is drawn.
    stage.setView(View.readAreas());
    const turnHandle = TurnHandle.create(stage, board, game);
    Pointer.connect({ stage, board, game, turnHandle });
    DragTurn.connect(stage, game);
    runFrames({ stage, glyphs, renderer, settings, game, turnHandle });
  }

  function runFrames({ stage, glyphs, renderer, settings, game, turnHandle }) {
    const quality = Quality.create();
    let previous = performance.now();
    let shares = Style.only(settings.style);
    let light = Lighting.PRESETS[settings.lighting];

    function frame(now) {
      const elapsed = (now - previous) / 1000;
      const seconds = Math.min(elapsed, MAX_FRAME_SECONDS);
      previous = now;
      renderer.setMaxPixelRatio(quality.update(elapsed));
      game.advance(seconds);
      stage.setView(View.readAreas());
      stage.advance(seconds);
      turnHandle.update();
      light = Lighting.fade(light, settings.lighting, seconds);
      shares = Style.fade(shares, settings.style, seconds);
      renderer.render(createItems(stage.letters(), glyphs), View.createCamera(), light, shares, now / 1000);
      glyphs.buildNext();
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  }

  function createItems(letters, glyphs) {
    return letters.flatMap((letter) => {
      const shape = letter.home.scale > 0 || letter.scale > 0.01 ? glyphs.get(letter.character) : null;
      if (!shape) return [];
      return [{
        mesh: letter.scale > FINE_SCALE ? shape.fine : shape.coarse,
        shadowMesh: shape.coarse,
        model: Matrix.transform(letter.position, letter.rotation, letter.scale),
        brightness: letter.brightness,
      }];
    });
  }

  const stored = Storage.load();
  const showFailure = (key) => Panel.showFailure(Language.translate(document.documentElement.lang, key));

  canvas.addEventListener("webglcontextlost", () => {
    showFailure("contextLost");
  });

  try {
    start(stored);
  } catch (error) {
    console.error(error);
    showFailure("cannotStart");
  }
})();

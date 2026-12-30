"use strict";

/** Dragging and clicking the 3D letters, and scrolling the lists. */
const Pointer = (() => {
  // A press that moves less than this many pixels is a click.
  const CLICK_DISTANCE = { mouse: 6, touch: 12 };
  // A finger needs a larger target, and hides the letter unless it is dragged a little higher.
  const TOUCH_REACH = 10;
  const TOUCH_LIFT = 40;

  const canvas = document.getElementById("stage");

  function connect(stage, board, game) {
    // The current press: its pointer, start and the word letter it began on, if any.
    let press = null;

    canvas.addEventListener("pointerdown", (event) => {
      const letter = stage.letterAt(View.slopeAt(event), isTouch(event) ? View.slopeOf(TOUCH_REACH) : 0);
      if (press || event.button !== 0 || !letter) return;
      press = { pointer: event.pointerId, x: event.clientX, y: event.clientY, slope: View.slopeAt(event), source: null };
      canvas.setPointerCapture(event.pointerId);
      canvas.style.cursor = "grabbing";
      if (letter.word) {
        press.source = letter;
      } else {
        game.stopAutomatic();
        stage.grab(letter, press.slope);
      }
    });

    canvas.addEventListener("pointermove", (event) => {
      if (!press) {
        canvas.style.cursor = stage.letterAt(View.slopeAt(event)) ? "grab" : "default";
        return;
      }
      if (event.pointerId !== press.pointer) return;
      const moved = Math.hypot(event.clientX - press.x, event.clientY - press.y);
      if (press.source && moved > CLICK_DISTANCE[isTouch(event) ? "touch" : "mouse"]) {
        const letter = game.takeLetter(press.source);
        // The letter is held where it was pressed, however far the pointer has moved since.
        if (letter) stage.grab(letter, press.slope);
        press.source = null;
      }
      stage.dragTo(View.slopeAt({
        clientX: event.clientX,
        clientY: event.clientY - (isTouch(event) ? TOUCH_LIFT : 0),
      }));
    });

    canvas.addEventListener("pointerup", (event) => {
      if (event.pointerId === press?.pointer && press.source && board.words.includes(press.source.word)) {
        game.toggleWord(press.source.word);
      }
    });

    // Fires after both a normal release and a cancelled touch.
    canvas.addEventListener("lostpointercapture", (event) => {
      const letter = stage.dragged();
      stage.release();
      press = null;
      canvas.style.cursor = "default";
      if (letter) game.finishDrag(letter, isInside(event, document.getElementById("words")));
    });

    window.addEventListener("wheel", (event) => {
      for (const list of ["words", "saved"]) {
        if (isInside(event, document.getElementById(list))) game.scroll(list, Math.sign(event.deltaY));
      }
    }, { passive: true });

    window.addEventListener("resize", game.resize);
  }

  function isTouch({ pointerType }) {
    return pointerType === "touch";
  }

  function isInside({ clientX, clientY }, element) {
    const { left, right, top, bottom } = element.getBoundingClientRect();
    return clientX >= left && clientX <= right && clientY >= top && clientY <= bottom;
  }

  return { connect };
})();

"use strict";

/** Dragging and clicking the 3D letters, and scrolling the lists. */
const Pointer = (() => {
  // A press that moves less than this many pixels is a click.
  const CLICK_DISTANCE = { mouse: 6, touch: 12 };
  // A finger needs a larger target, and hides the letter unless it is dragged a little higher.
  const TOUCH_REACH = 10;
  const TOUCH_LIFT = 40;

  const canvas = document.getElementById("stage");

  function connect({ stage, board, game, turnHandle }) {
    // The current press: its pointer, start and, until it becomes a drag, its letter.
    let press = null;

    canvas.addEventListener("pointerdown", (event) => {
      const letter = stage.letterAt(View.slopeAt(event), isTouch(event) ? View.slopeOf(TOUCH_REACH) : 0);
      if (press || event.button !== 0 || !letter) return;
      press = { pointer: event.pointerId, x: event.clientX, y: event.clientY, slope: View.slopeAt(event), letter };
      canvas.setPointerCapture(event.pointerId);
      canvas.style.cursor = "grabbing";
      // The letter would otherwise move away under the pointer.
      if (!letter.word) game.stopAutomatic();
    });

    canvas.addEventListener("pointermove", (event) => {
      if (!press) {
        canvas.style.cursor = stage.letterAt(View.slopeAt(event)) ? "grab" : "default";
        return;
      }
      if (event.pointerId !== press.pointer) return;
      const moved = Math.hypot(event.clientX - press.x, event.clientY - press.y);
      if (press.letter && moved > CLICK_DISTANCE[isTouch(event) ? "touch" : "mouse"]) {
        const letter = press.letter.word ? game.takeLetter(press.letter) : press.letter;
        // The letter is held where it was pressed, however far the pointer has moved since.
        if (letter) {
          stage.grab(letter, press.slope);
          game.startDrag({ isTouch: isTouch(event) });
        }
        press.letter = null;
      }
      stage.dragTo(View.slopeAt({
        clientX: event.clientX,
        clientY: event.clientY - (isTouch(event) ? TOUCH_LIFT : 0),
      }));
    });

    canvas.addEventListener("pointerup", (event) => {
      if (event.pointerId !== press?.pointer || !press.letter) return;
      const { word } = press.letter;
      if (!word) turnHandle.choose(press.letter);
      else if (board.words.includes(word)) game.toggleWord(word);
    });

    // Fires after both a normal release and a cancelled touch.
    canvas.addEventListener("lostpointercapture", (event) => {
      // A second finger may leave while the first goes on dragging.
      if (event.pointerId !== press?.pointer) return;
      const letter = stage.dragged();
      press = null;
      canvas.style.cursor = "default";
      if (letter) game.finishDrag(letter, isInside(event, document.getElementById("words")));
    });

    window.addEventListener("wheel", (event) => {
      // During a drag the wheel turns the letter instead.
      if (stage.dragged()) return;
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

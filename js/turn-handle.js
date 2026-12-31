"use strict";

/** The round button above a chosen workspace letter that turns it: by dragging, or a quarter turn by clicking. */
const TurnHandle = (() => {
  // A press that moves less than this many pixels is a click.
  const CLICK_DISTANCE = 6;
  // From the top of the letter to the middle of the button, in pixels.
  const DISTANCE = 30;
  // Near these angles the letter snaps to them.
  const SNAP_STEP = Math.PI / 4;
  const SNAP_REACH = Math.PI / 36;

  const button = document.getElementById("turn");

  function create(stage, board, game) {
    let chosen = null;
    // While the button is dragged: where that began and the angle of the letter then.
    let turning = null;
    let wasTurned = false;

    // Pressing anything else puts the button away.
    document.addEventListener("pointerdown", ({ target }) => {
      if (target !== button) choose(null);
    });

    button.addEventListener("pointerdown", (event) => {
      if (event.button !== 0 || turning) return;
      button.setPointerCapture(event.pointerId);
      turning = {
        pointer: event.pointerId, x: event.clientX, y: event.clientY,
        offset: chosen.home.angle - directionOf(event),
      };
      wasTurned = false;
    });

    button.addEventListener("pointermove", (event) => {
      // The letter may have been removed with the keyboard.
      if (event.pointerId !== turning?.pointer || !chosen) return;
      wasTurned ||= Math.hypot(event.clientX - turning.x, event.clientY - turning.y) > CLICK_DISTANCE;
      if (wasTurned) game.turn(chosen, snap(directionOf(event) + turning.offset));
    });

    button.addEventListener("lostpointercapture", () => {
      turning = null;
      if (wasTurned) game.finishTurn();
    });

    button.addEventListener("click", () => {
      if (!wasTurned) {
        game.turn(chosen, chosen.home.angle - Math.PI / 2);
        game.finishTurn();
      }
      wasTurned = false;
    });

    /** Shows the button above a letter when turning is on, or hides it for null. */
    function choose(letter) {
      chosen = letter;
      update();
    }

    /** The direction from the letter to the pointer, counter-clockwise like the letter's angle. */
    function directionOf({ clientX, clientY }) {
      const [x, y] = View.screenPoint(chosen.position);
      return Math.atan2(y - clientY, clientX - x);
    }

    /** Keeps the button above the letter as it moves. */
    function update() {
      if (!stage.canTurn() || !board.workspace().includes(chosen)) chosen = null;
      button.hidden = !chosen;
      if (!chosen) return;
      const { position: [x, y, z], scale, home } = chosen;
      const [upX, upY] = [-Math.sin(home.angle), Math.cos(home.angle)];
      const [topX, topY] = View.screenPoint([x + (upX * scale) / 2, y + (upY * scale) / 2, z]);
      const margin = button.offsetWidth / 2;
      const left = limit(topX + upX * DISTANCE, margin, window.innerWidth - margin);
      const top = limit(topY - upY * DISTANCE, margin, window.innerHeight - margin);
      button.style.translate = `${left - margin}px ${top - margin}px`;
    }

    return { choose, update };
  }

  /** Moves an angle that is nearly a multiple of 45 degrees onto it. */
  function snap(angle) {
    const nearest = Math.round(angle / SNAP_STEP) * SNAP_STEP;
    return Math.abs(angle - nearest) < SNAP_REACH ? nearest : angle;
  }

  function limit(value, lowest, highest) {
    return Math.max(lowest, Math.min(highest, value));
  }

  return { create, snap };
})();

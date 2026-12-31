"use strict";

/**
 * Turns a letter while it is dragged, when turning is on. The mouse wheel, the
 * left and right arrows or twisting a second finger rotate it; the up and down
 * arrows or a tap with a second finger flip it upside down.
 */
const DragTurn = (() => {
  const STEP = Math.PI / 12;
  // One notch of a mouse wheel is more than this many pixels; a touchpad sends many small moves.
  const WHEEL_STEP = 50;
  const PIXELS_PER_LINE = 33;
  // A second finger that turns less than this and leaves within this time only taps.
  const TAP_ANGLE = 0.14;
  const TAP_MILLISECONDS = 350;

  const canvas = document.getElementById("stage");

  function connect(stage, game) {
    let scrolled = 0;
    // The places of the fingers on the canvas; the first one drags.
    const fingers = new Map();
    // While there are two fingers: when that began, their last direction, how far
    // it has turned and, once it is more than a tap, the angle of the letter then.
    let twist = null;

    const dragged = () => (stage.canTurn() ? stage.dragged() : null);

    function turnBy(angle) {
      const letter = dragged();
      if (letter) game.turn(letter, letter.home.angle + angle);
    }

    window.addEventListener("wheel", ({ deltaY, deltaMode }) => {
      if (!dragged()) return;
      scrolled += deltaMode === WheelEvent.DOM_DELTA_LINE ? deltaY * PIXELS_PER_LINE : deltaY;
      if (Math.abs(scrolled) < WHEEL_STEP) return;
      turnBy(-Math.sign(scrolled) * STEP);
      scrolled = 0;
    }, { passive: true });

    window.addEventListener("keydown", (event) => {
      const angle = { ArrowLeft: STEP, ArrowRight: -STEP, ArrowUp: Math.PI, ArrowDown: Math.PI }[event.key];
      if (!angle || !dragged()) return;
      event.preventDefault();
      // A held key goes on rotating, but flips only once.
      if (angle !== Math.PI || !event.repeat) turnBy(angle);
    });

    canvas.addEventListener("pointerdown", (event) => {
      if (event.pointerType !== "touch") return;
      fingers.set(event.pointerId, [event.clientX, event.clientY]);
      twist = fingers.size === 2 ? { began: event.timeStamp, last: directionOf(fingers), turned: 0, from: null } : null;
    });

    canvas.addEventListener("pointermove", (event) => {
      if (!fingers.has(event.pointerId)) return;
      fingers.set(event.pointerId, [event.clientX, event.clientY]);
      const letter = dragged();
      if (!twist || !letter) return;
      const direction = directionOf(fingers);
      twist.turned += shortWay(direction - twist.last);
      twist.last = direction;
      if (twist.from === null && Math.abs(twist.turned) > TAP_ANGLE) {
        twist.turned = 0;
        twist.from = letter.home.angle;
      }
      if (twist.from !== null) game.turn(letter, TurnHandle.snap(twist.from + twist.turned));
    });

    canvas.addEventListener("pointerup", (event) => {
      const isSecond = [...fingers.keys()][1] === event.pointerId;
      if (isSecond && twist?.from === null && event.timeStamp - twist.began < TAP_MILLISECONDS) turnBy(Math.PI);
    });

    // Fires after both a normal release and a cancelled touch.
    canvas.addEventListener("lostpointercapture", ({ pointerId }) => {
      if (fingers.delete(pointerId)) twist = null;
    });
  }

  /** The direction from the first finger to the second, counter-clockwise like the angle of a letter. */
  function directionOf(fingers) {
    const [[x, y], [otherX, otherY]] = fingers.values();
    return Math.atan2(y - otherY, otherX - x);
  }

  function shortWay(angle) {
    return angle - Math.round(angle / (2 * Math.PI)) * 2 * Math.PI;
  }

  return { connect };
})();

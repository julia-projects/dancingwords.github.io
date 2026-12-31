"use strict";

/** The weightless motion of one letter. Lengths are in units of a full-size capital. */
const Letter = (() => {
  const STEP = 1 / 240;
  const HOME_SPRING = { stiffness: 16, damping: 6 };
  const DRAG_SPRING = { stiffness: 260, damping: 30 };
  const TURN_SPRING = { stiffness: 22, damping: 6 };
  const SCALE_SPRING = { stiffness: 30, damping: 10 };
  const BRIGHTNESS_SPEED = 4;
  const TILT_PER_SPEED = 0.09;
  const MAX_TILT = 0.7;
  const PASSING_DEPTH = 0.16;
  const MAX_PASSING_DEPTH = 0.8;

  /** A new letter starts far away and flies to its home. */
  function create(character) {
    const angle = Math.random() * 2 * Math.PI;
    return {
      character,
      phase: Math.random() * 100,
      position: [Math.cos(angle) * 7, Math.sin(angle) * 5, -8],
      velocity: [0, 0, 0],
      rotation: [0, 1, 2].map(() => (Math.random() - 0.5) * 6),
      spin: [0, 0, 0],
      scale: 0,
      growth: 0,
      brightness: 0,
      // Where the letter wants to be; the stage updates it.
      home: { position: [0, 0, 0], scale: 0, angle: 0, brightness: 0 },
    };
  }

  /** Lets `letter` continue from where `origin` is now. */
  function continueFrom(letter, origin) {
    letter.phase = origin.phase;
    letter.position = [...origin.position];
    letter.velocity = [...origin.velocity];
    letter.rotation = [...origin.rotation];
    letter.spin = [...origin.spin];
    letter.scale = origin.scale;
    letter.growth = origin.growth;
    letter.brightness = origin.brightness;
  }

  /**
   * Moves the letter forward. `drift` scales the idle floating, and
   * `dragTarget(letter)`, when given, replaces the letter's home.
   */
  function advance(letter, seconds, { time, drift, dragTarget }) {
    // Small fixed steps keep the springs stable at any frame rate.
    const steps = Math.max(1, Math.round(seconds / STEP));
    const spring = dragTarget ? DRAG_SPRING : HOME_SPRING;
    const tilt = tiltOf(letter, time, drift);
    const floating = floatingHome(letter, time, drift);
    for (let i = 0; i < steps; i++) {
      const target = dragTarget ? dragTarget(letter) : floating;
      for (let axis = 0; axis < 3; axis++) {
        [letter.position[axis], letter.velocity[axis]] =
          pull(letter.position[axis], letter.velocity[axis], target[axis], spring);
        [letter.rotation[axis], letter.spin[axis]] =
          pull(letter.rotation[axis], letter.spin[axis], tilt[axis], TURN_SPRING);
      }
      [letter.scale, letter.growth] = pull(letter.scale, letter.growth, letter.home.scale, SCALE_SPRING);
    }
    letter.brightness += (letter.home.brightness - letter.brightness) * (1 - Math.exp(-BRIGHTNESS_SPEED * seconds));
  }

  function floatingHome({ home, phase, velocity }, time, drift) {
    const reach = drift * home.scale;
    // Letters that cross each other pass in front or behind, not through.
    const passing = home.scale * limit(velocity[0] * PASSING_DEPTH, MAX_PASSING_DEPTH);
    return [
      home.position[0] + reach * 0.05 * Math.sin(0.53 * time + phase),
      home.position[1] + reach * 0.11 * Math.sin(0.71 * time + phase * 1.7),
      home.position[2] + reach * 0.16 * Math.sin(0.43 * time + phase * 2.3) + passing,
    ];
  }

  /** Idle letters turn slowly; moving letters lean into their direction. */
  function tiltOf({ phase, velocity, rotation, home }, time, drift) {
    const lean = (speed) => limit(speed * TILT_PER_SPEED, MAX_TILT);
    // The first two turns happen before the third, so a turned letter needs them in its own directions.
    const [cos, sin] = [Math.cos(home.angle), Math.sin(home.angle)];
    const [leanX, leanY] = [-lean(velocity[1]), lean(velocity[0])];
    return [
      cos * leanX + sin * leanY + 0.20 * drift * Math.sin(0.47 * time + phase * 1.3),
      cos * leanY - sin * leanX + 0.34 * drift * Math.sin(0.39 * time + phase * 2.1),
      nearestTurn(home.angle, rotation[2]) - 0.4 * lean(velocity[0]) + 0.07 * drift * Math.sin(0.59 * time + phase * 0.7),
    ];
  }

  /** The same direction as `angle`, given so that the way from `current` is the shortest. */
  function nearestTurn(angle, current) {
    return angle + Math.round((current - angle) / (2 * Math.PI)) * 2 * Math.PI;
  }

  function limit(value, maximum) {
    return Math.max(-maximum, Math.min(maximum, value));
  }

  function pull(value, speed, target, { stiffness, damping }) {
    const newSpeed = speed + ((target - value) * stiffness - speed * damping) * STEP;
    return [value + newSpeed * STEP, newSpeed];
  }

  return { create, continueFrom, advance };
})();

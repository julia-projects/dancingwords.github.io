"use strict";

/**
 * Places the board's letters in space, moves them and finds the letter under
 * the pointer. The workspace is near the viewer and the lists are further back.
 */
const Stage = (() => {
  const LIST_DEPTH = -4;
  const LIFT = 1;
  // A letter dropped further than this from its place in a row or circle, in letter
  // heights and at least in lengths, stays where it was dropped.
  const AWAY = 0.75;
  const MIN_AWAY = 0.3;
  const LIST_LETTER_HEIGHT = 0.5;
  const GONE_SCALE = 0.02;
  const BRIGHTNESS = { workspace: 1, list: 0.65, used: 0.07 };

  /**
   * `halfWidthOf(character)` gives half the width of a letter; `calm` turns the
   * idle floating down.
   */
  function create(board, halfWidthOf, { calm = false } = {}) {
    const drift = calm ? 0.15 : 1;
    let areas = null;
    // "row", "circle" or "free"; `frame` belongs to the free layout.
    let layout = "row";
    let frame = null;
    // Whether letters may be turned; otherwise all stay upright.
    let canTurn = false;
    let pages = { rows: 10, words: 0, saved: 0 };
    let drag = null;
    let time = 0;

    /**
     * Sets where things go. Each area is { left, right, top, bottom } as
     * slopes from the camera, so it covers the same part of the screen at any depth.
     */
    function setView({ distance, workspace, words, saved }) {
      areas = {
        distance,
        workspace: atDepth(workspace, distance, 0),
        words: atDepth(words, distance, LIST_DEPTH),
        saved: atDepth(saved, distance, LIST_DEPTH),
      };
    }

    function advance(seconds) {
      time += seconds;
      placeDragged();
      assignHomes();
      for (const letter of letters()) {
        const dragTarget = drag?.letter === letter ? dragPosition : null;
        Letter.advance(letter, seconds, { time, drift, dragTarget });
      }
      board.forget((letter) => letter.scale < GONE_SCALE);
    }

    function letters() {
      return [
        ...board.words.flatMap((word) => word.letters),
        ...board.saved.flatMap((anagram) => anagram.letters),
        ...board.workspace(),
        ...board.leaving(),
      ];
    }

    function assignHomes() {
      assignWorkspaceHomes();
      board.words.forEach((word, i) => {
        assignRowHomes(word.letters, areas.words, i - pages.words, { brightness: BRIGHTNESS.list, fromLeft: true });
        for (const letter of word.letters) {
          if (board.isUsed(letter)) letter.home.brightness = BRIGHTNESS.used;
        }
      });
      board.saved.forEach((anagram, i) => {
        assignRowHomes(anagram.letters, areas.saved, i - pages.saved, { brightness: BRIGHTNESS.list, fromLeft: false });
      });
      board.leaving().forEach(hide);
    }

    function hide(letter) {
      letter.home = { ...letter.home, scale: 0 };
    }

    function assignWorkspaceHomes() {
      const letters = board.workspace();
      if (letters.length === 0) layout = "row";
      const { scale, places } = layOut(letters);
      letters.forEach((letter, i) => {
        const { x, y, z, angle } = places[i];
        // A raised letter still seems to be at the same place.
        const nearer = (areas.distance - z) / areas.distance;
        letter.home = {
          position: [x * nearer, y * nearer, z],
          scale,
          angle: angle + letter.angle,
          brightness: BRIGHTNESS.workspace,
        };
      });
    }

    function layOut(letters) {
      return layout === "free"
        ? FreeLayout.layOut(letters, frame, areas.workspace, itemOf)
        : Layout[layout](letters.map(itemOf), areas.workspace, { isUpright: !canTurn });
    }

    function itemOf({ character, angle }) {
      return { halfWidth: halfWidthOf(character), angle };
    }

    /** Puts the workspace letters in a "row" or "circle" and takes back the user's own turns. */
    function arrange(shape) {
      layout = shape;
      for (const letter of board.workspace()) Object.assign(letter, { angle: 0, spot: null });
    }

    function assignRowHomes(row, area, index, { brightness, fromLeft }) {
      const items = row.map(({ character }) => ({ halfWidth: halfWidthOf(character), angle: 0 }));
      const rowHeight = (area.top - area.bottom) / pages.rows;
      const width = Layout.widthOf(items);
      const scale = Math.min(LIST_LETTER_HEIGHT * rowHeight, (area.right - area.left) / width);
      const centerX = fromLeft ? area.left + (width * scale) / 2 : area.right - (width * scale) / 2;
      const y = area.top - (index + 0.5) * rowHeight;
      Layout.centersOf(items).forEach((x, i) => {
        row[i].home = { position: [centerX + x * scale, y, LIST_DEPTH], scale, angle: 0, brightness };
      });
      if (index < 0 || index >= pages.rows) row.forEach(hide);
    }

    /**
     * Finds the letter under the pointer, or the nearest one within `reach`,
     * which is a slope; used letters of a word don't count.
     */
    function letterAt(slope, reach = 0) {
      const free = board.words.flatMap((word) => word.letters).filter((letter) => !board.isUsed(letter));
      const hits = [...board.workspace(), ...free]
        .map((letter) => ({ letter, miss: missOf(letter, slope) }))
        .filter(({ letter, miss }) => letter.home.scale > 0 && miss <= reach);
      hits.sort((a, b) => a.miss - b.miss || b.letter.position[2] - a.letter.position[2]);
      return hits[0]?.letter ?? null;
    }

    /** How far the pointer is beside a letter, as a slope; 0 on the letter. */
    function missOf({ character, position, scale, home }, slope) {
      const [x, y] = pointAt(slope, areas.distance, position[2]);
      const [cos, sin] = [Math.cos(home.angle), Math.sin(home.angle)];
      const [fromX, fromY] = [x - position[0], y - position[1]];
      const besideX = Math.abs(cos * fromX + sin * fromY) - (halfWidthOf(character) + Layout.GAP / 2) * scale;
      const besideY = Math.abs(cos * fromY - sin * fromX) - (0.5 + Layout.GAP / 2) * scale;
      return Math.max(0, besideX, besideY) / (areas.distance - position[2]);
    }

    /** Starts dragging a workspace letter by the point under the pointer. */
    function grab(letter, slope) {
      const [x, y] = pointAt(slope, areas.distance, letter.position[2]);
      const offset = [x - letter.position[0], y - letter.position[1]].map((value) => value / letter.scale);
      drag = { letter, slope, offset, index: board.workspace().indexOf(letter), isAway: false };
    }

    function dragTo(slope) {
      if (drag) drag.slope = slope;
    }

    function release() {
      drag = null;
    }

    /** Ends the drag; far from every place in a row or circle, the letter stays where it is. */
    function drop() {
      placeDragged();
      if (!drag) return;
      assignHomes();
      if (layout !== "free" && drag.isAway) {
        frame = FreeLayout.start(board.workspace(), areas.workspace);
        layout = "free";
        placeDragged();
      }
      release();
      readAgain();
    }

    /** Turns a workspace letter to an angle, counter-clockwise from upright. */
    function turn(letter, angle) {
      letter.angle += angle - letter.home.angle;
      letter.home.angle = angle;
    }

    /** Allows turning letters, or puts all of them upright. */
    function setTurning(isOn) {
      canTurn = isOn;
      if (!isOn) board.workspace().forEach((letter) => { letter.angle = 0; });
    }

    /** In a free layout, the places of the letters decide the text. */
    function readAgain() {
      if (layout === "free") board.reorder(FreeLayout.inReadingOrder(board.workspace(), frame));
    }

    function dragPosition({ position, scale }) {
      // The pointer is followed at the letter's own depth, so the grabbed spot stays under it.
      const [x, y] = pointAt(drag.slope, areas.distance, position[2]);
      return [x - drag.offset[0] * scale, y - drag.offset[1] * scale, LIFT];
    }

    /** Where the dragged letter is wanted, seen on the workspace behind it. */
    function dragPoint() {
      const { letter, offset, slope } = drag;
      const { distance } = areas;
      const scale = (letter.scale * distance) / (distance - letter.position[2]);
      return pointAt(slope, distance, 0).map((value, axis) => value - offset[axis] * scale);
    }

    /** Gives the dragged letter the place it hovers over; in a row or circle the others make room. */
    function placeDragged() {
      if (!drag) return;
      const { letter } = drag;
      const letters = board.workspace();
      if (!letters.includes(letter)) {
        release();
        return;
      }
      const [dragX, dragY] = dragPoint();
      if (layout === "free") {
        FreeLayout.put(letter, [dragX, dragY], frame, areas.workspace);
        return;
      }
      const others = letters.filter((other) => other !== letter);
      const [x, y] = FreeLayout.keepInside([dragX, dragY], letter.home.scale, areas.workspace);
      const distances = letters.map((_, i) => {
        const place = layOut([...others.slice(0, i), letter, ...others.slice(i)]).places[i];
        // Along a row there is room to be less exact.
        return Math.hypot((x - place.x) / (layout === "row" ? 2 : 1), y - place.y);
      });
      const nearest = Math.min(...distances);
      drag.isAway = nearest > Math.max(MIN_AWAY, AWAY * letter.home.scale);
      // While the letter is away, the others wait where they were.
      const index = drag.isAway ? drag.index : distances.indexOf(nearest);
      if (letters[index] !== letter) board.moveLetter(letter, index);
    }

    return {
      setView,
      advance,
      letters,
      letterAt,
      grab,
      dragTo,
      drop,
      turn,
      setTurning,
      canTurn: () => canTurn,
      readAgain,
      arrange,
      layout: () => layout,
      dragged: () => drag?.letter ?? null,
      /** Sets the number of visible rows and the first visible row of each list. */
      setPages: (value) => { pages = value; },
    };
  }

  function atDepth({ left, right, top, bottom }, distance, z) {
    const reach = distance - z;
    return { left: left * reach, right: right * reach, top: top * reach, bottom: bottom * reach };
  }

  /** The point at depth `z` on the line from the camera with this slope. */
  function pointAt(slope, distance, z) {
    return [slope[0] * (distance - z), slope[1] * (distance - z)];
  }

  return { LIST_DEPTH, create };
})();

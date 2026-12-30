"use strict";

/**
 * Places the board's letters in space, moves them and finds the letter under
 * the pointer. The workspace is near the viewer and the lists are further back.
 */
const Stage = (() => {
  const GAP = 0.3;
  const LIST_DEPTH = -4;
  const LIFT = 1;
  const MAX_WORKSPACE_SCALE = 1.15;
  const MAX_WORKSPACE_HEIGHT = 0.6;
  const LINE_HEIGHT = 1.6;
  const MAX_LINES = 3;
  // One line reads best, so letters are split into more lines only when they would be smaller than this.
  const COMFORTABLE_SCALE = 0.28;
  const LIST_LETTER_HEIGHT = 0.5;
  const GONE_SCALE = 0.02;
  const BRIGHTNESS = { workspace: 1, active: 0.8, list: 0.5, used: 0.07 };

  /**
   * `halfWidthOf(character)` gives half the width of a letter; `calm` turns the
   * idle floating down.
   */
  function create(board, halfWidthOf, { calm = false } = {}) {
    const drift = calm ? 0.15 : 1;
    let areas = null;
    let activeWord = null;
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
      if (drag) placeDragged();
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
        const brightness = word === activeWord ? BRIGHTNESS.active : BRIGHTNESS.list;
        assignRowHomes(word.letters, areas.words, i - pages.words, { brightness, fromLeft: true });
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
      const row = board.workspace();
      const { scale, places } = layOutWorkspace(row);
      row.forEach((letter, i) => {
        letter.home = { position: [...places[i], 0], scale, brightness: BRIGHTNESS.workspace };
      });
    }

    /** Returns the scale of the letters and their centres, on as few lines as keep them large enough. */
    function layOutWorkspace(row) {
      const { left, right, top, bottom } = areas.workspace;
      let best = { scale: 0 };
      for (let count = 1; count <= MAX_LINES && best.scale < COMFORTABLE_SCALE; count++) {
        const lines = splitIntoLines(row, count);
        const scale = Math.min(
          MAX_WORKSPACE_SCALE,
          (MAX_WORKSPACE_HEIGHT * (top - bottom)) / (1 + (count - 1) * LINE_HEIGHT),
          (right - left) / Math.max(1, ...lines.map(rowWidth)),
        );
        if (scale > best.scale) best = { scale, lines };
      }
      const { scale, lines } = best;
      const places = lines.flatMap((line, i) => {
        const y = (top + bottom) / 2 + ((lines.length - 1) / 2 - i) * LINE_HEIGHT * scale;
        return placeInRow(line).map((x) => [(left + right) / 2 + x * scale, y]);
      });
      return { scale, places };
    }

    function assignRowHomes(row, area, index, { brightness, fromLeft }) {
      const rowHeight = (area.top - area.bottom) / pages.rows;
      const width = rowWidth(row);
      const scale = Math.min(LIST_LETTER_HEIGHT * rowHeight, (area.right - area.left) / width);
      const centerX = fromLeft ? area.left + (width * scale) / 2 : area.right - (width * scale) / 2;
      const y = area.top - (index + 0.5) * rowHeight;
      placeInRow(row).forEach((x, i) => {
        row[i].home = { position: [centerX + x * scale, y, LIST_DEPTH], scale, brightness };
      });
      if (index < 0 || index >= pages.rows) row.forEach(hide);
    }

    function rowWidth(row) {
      return row.reduce((sum, { character }) => sum + 2 * halfWidthOf(character) + GAP, 0);
    }

    /** Centres of the letters when the row is centred on 0, at scale 1. */
    function placeInRow(row) {
      let edge = -rowWidth(row) / 2;
      return row.map(({ character }) => {
        const halfWidth = halfWidthOf(character);
        const center = edge + halfWidth + GAP / 2;
        edge += 2 * halfWidth + GAP;
        return center;
      });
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
    function missOf({ character, position, scale }, slope) {
      const [x, y] = pointAt(slope, areas.distance, position[2]);
      const besideX = Math.abs(x - position[0]) - (halfWidthOf(character) + GAP / 2) * scale;
      const besideY = Math.abs(y - position[1]) - (0.5 + GAP / 2) * scale;
      return Math.max(0, besideX, besideY) / (areas.distance - position[2]);
    }

    /** Starts dragging a workspace letter by the point under the pointer. */
    function grab(letter, slope) {
      const [x, y] = pointAt(slope, areas.distance, letter.position[2]);
      const offset = [x - letter.position[0], y - letter.position[1]].map((value) => value / letter.scale);
      drag = { letter, slope, offset };
    }

    function dragTo(slope) {
      if (drag) drag.slope = slope;
    }

    function release() {
      drag = null;
    }

    function dragPosition({ position, scale }) {
      // The pointer is followed at the letter's own depth, so the grabbed spot stays under it.
      const [x, y] = pointAt(drag.slope, areas.distance, position[2]);
      return [x - drag.offset[0] * scale, y - drag.offset[1] * scale, LIFT];
    }

    /** Gives the dragged letter the place it hovers over; the others make room. */
    function placeDragged() {
      const { letter } = drag;
      const row = board.workspace();
      if (!row.includes(letter)) {
        release();
        return;
      }
      const others = row.filter((other) => other !== letter);
      // The dragged letter is nearer to the viewer; compare where it seems to be on the row.
      const toRowDepth = areas.distance / (areas.distance - letter.position[2]);
      const distances = row.map((_, i) => {
        const candidate = [...others.slice(0, i), letter, ...others.slice(i)];
        const [x, y] = layOutWorkspace(candidate).places[i];
        return Math.hypot(x - letter.position[0] * toRowDepth, y - letter.position[1] * toRowDepth);
      });
      const index = distances.indexOf(Math.min(...distances));
      if (row[index] !== letter) board.moveLetter(letter, index);
    }

    return {
      setView,
      advance,
      letters,
      letterAt,
      grab,
      dragTo,
      release,
      dragged: () => drag?.letter ?? null,
      setActiveWord: (word) => { activeWord = word; },
      /** Sets the number of visible rows and the first visible row of each list. */
      setPages: (value) => { pages = value; },
    };
  }

  function splitIntoLines(row, count) {
    const length = Math.ceil(row.length / count);
    return Array.from({ length: count }, (_, i) => row.slice(i * length, (i + 1) * length));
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

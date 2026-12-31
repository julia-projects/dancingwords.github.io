"use strict";

/**
 * Letters that stay wherever they are dropped. Each has a `spot`: its distance
 * from the centre of the area and when it was put there. The `frame` holds the
 * size of the area when the layout began, so the picture keeps its shape when
 * the window changes.
 */
const FreeLayout = (() => {
  // The share of the area that the squares around the letters may cover.
  const MAX_COVER = 0.22;
  // Letters closer than this overlap, so the later one floats in front.
  const OVERLAP = 0.8;
  const STACK_STEP = 0.45;
  const MAX_STACK = 0.9;
  // The limits for reading, in letter heights.
  const SAME_LINE = 0.6;
  const SAME_COLUMN = 0.45;
  // How uneven a ring may be, and its largest opening compared with the average one. Two short
  // lines look much like a ring, so only letters turned outwards may be placed less exactly.
  const EXACT_RING = { fewest: 5, unevenness: 0.1, opening: 1.7 };
  const OUTWARD_RING = { fewest: 3, unevenness: 0.2, opening: 2.2 };
  const MAX_OUTWARD_ERROR = Math.PI / 6;

  /** Keeps the letters where their homes are now and returns the frame. */
  function start(letters, area) {
    const frame = {
      scale: letters[0].home.scale,
      width: area.right - area.left,
      height: area.top - area.bottom,
      puts: 0,
    };
    for (const letter of letters) {
      letter.angle = letter.home.angle;
      put(letter, letter.home.position, frame, area);
    }
    return frame;
  }

  /** Puts a letter at a point of the area, in front of the letters already there. */
  function put(letter, point, frame, area) {
    const zoom = zoomOf(frame, area);
    const [centerX, centerY] = Layout.centerOf(area);
    const [x, y] = keepInside(point, frame.scale * zoom, area);
    letter.spot = { x: (x - centerX) / zoom, y: (y - centerY) / zoom, order: frame.puts++ };
  }

  /** The nearest point where a letter of this scale is inside the area. */
  function keepInside([x, y], scale, { left, right, top, bottom }) {
    const margin = scale / 2;
    return [
      Math.max(left + margin, Math.min(right - margin, x)),
      Math.max(bottom + margin, Math.min(top - margin, y)),
    ];
  }

  /** Returns the scale and places like the ready-made layouts; `itemOf(letter)` gives a letter's size. */
  function layOut(letters, frame, area, itemOf) {
    const { width, height } = frame;
    frame.scale = Math.min(frame.scale, Math.sqrt((MAX_COVER * width * height) / letters.length));
    addNew(letters, frame, itemOf);
    const zoom = zoomOf(frame, area);
    const [centerX, centerY] = Layout.centerOf(area);
    const heights = stack(letters, frame.scale);
    const places = letters.map((letter) => ({
      x: centerX + letter.spot.x * zoom,
      y: centerY + letter.spot.y * zoom,
      z: heights.get(letter) * zoom,
      angle: 0,
    }));
    return { scale: frame.scale * zoom, places };
  }

  function zoomOf({ width, height }, { left, right, top, bottom }) {
    return Math.min((right - left) / width, (top - bottom) / height);
  }

  /** Gives letters without a spot, such as those of a clicked word, the emptiest lines. */
  function addNew(letters, frame, itemOf) {
    const { scale, width, height } = frame;
    const added = letters.filter((letter) => !letter.spot);
    if (added.length === 0) return;
    const placed = letters.filter((letter) => letter.spot);
    const bandCount = Math.max(1, Math.floor(height / (Layout.LINE_HEIGHT * scale)));
    const lineCount = Math.min(bandCount, Math.ceil((Layout.widthOf(added.map(itemOf)) * scale) / width));
    const lines = Layout.splitIntoLines(added, lineCount).map((line) => {
      const items = line.map(itemOf);
      const step = Math.min(scale, width / Layout.widthOf(items));
      return { line, centers: Layout.centersOf(items).map((x) => x * step) };
    });
    const roomAt = (y) => Math.min(...placed.flatMap(({ spot }) =>
      lines[0].centers.map((x) => Math.hypot(x - spot.x, y - spot.y))));
    const bands = Array.from({ length: bandCount }, (_, i) => height * (0.5 - (i + 0.5) / bandCount))
      .sort((a, b) => roomAt(b) - roomAt(a))
      .slice(0, lineCount)
      .sort((a, b) => b - a);
    lines.forEach(({ line, centers }, i) => {
      line.forEach((letter, k) => {
        letter.spot = { x: centers[k], y: bands[i], order: frame.puts++ };
      });
    });
  }

  /** Raises letters above those they were dropped on. */
  function stack(letters, scale) {
    const heights = new Map();
    for (const letter of [...letters].sort((a, b) => a.spot.order - b.spot.order)) {
      const below = [...heights.keys()].filter(({ spot }) =>
        Math.hypot(spot.x - letter.spot.x, spot.y - letter.spot.y) < OVERLAP * scale);
      const height = Math.max(0, ...below.map((other) => heights.get(other) + STACK_STEP * scale));
      heights.set(letter, Math.min(MAX_STACK, height));
    }
    return heights;
  }

  /**
   * Returns the letters in the order they are read: a ring clockwise from the
   * top, a row or wave from left to right, and anything else line by line.
   */
  function inReadingOrder(letters, { scale }) {
    const ring = readRing(letters);
    if (ring) return ring;
    const byX = [...letters].sort((a, b) => a.spot.x - b.spot.x);
    const isWave = byX.every(({ spot }, i) => i === 0 || spot.x - byX[i - 1].spot.x > SAME_COLUMN * scale);
    return isWave ? byX : readLines(letters, scale);
  }

  /** Returns null when the letters don't form a ring. */
  function readRing(letters) {
    const mean = (values) => values.reduce((sum, value) => sum + value, 0) / values.length;
    const centerX = mean(letters.map(({ spot }) => spot.x));
    const centerY = mean(letters.map(({ spot }) => spot.y));
    const points = letters.map((letter) => {
      const [x, y] = [letter.spot.x - centerX, letter.spot.y - centerY];
      return { letter, distance: Math.hypot(x, y), turn: Math.atan2(x, y) };
    });
    const isOutward = points.every(({ letter, turn }) => Math.cos(letter.angle + turn) > Math.cos(MAX_OUTWARD_ERROR));
    const limits = isOutward ? OUTWARD_RING : EXACT_RING;
    if (letters.length < limits.fewest) return null;

    const radius = mean(points.map(({ distance }) => distance));
    const unevenness = Math.sqrt(mean(points.map(({ distance }) => (distance - radius) ** 2)));
    points.sort((a, b) => a.turn - b.turn);
    const openings = points.map(({ turn }, i) =>
      (i > 0 ? turn - points[i - 1].turn : turn - points.at(-1).turn + 2 * Math.PI));
    const isRing = unevenness < limits.unevenness * radius && Math.max(...openings) < limits.opening * mean(openings);
    if (!isRing) return null;
    const turns = points.map(({ turn }) => Math.abs(turn));
    const first = turns.indexOf(Math.min(...turns));
    return [...points.slice(first), ...points.slice(0, first)].map(({ letter }) => letter);
  }

  function readLines(letters, scale) {
    const lines = [];
    for (const letter of [...letters].sort((a, b) => b.spot.y - a.spot.y)) {
      const line = lines.at(-1);
      if (line && line[0].spot.y - letter.spot.y < SAME_LINE * scale) line.push(letter);
      else lines.push([letter]);
    }
    return lines.flatMap((line) => line.sort((a, b) => a.spot.x - b.spot.x));
  }

  return { start, put, keepInside, layOut, inReadingOrder };
})();

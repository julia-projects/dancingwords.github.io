"use strict";

/**
 * The ready-made layouts of the workspace. Each takes `items` with the halfWidth
 * and own angle of the letters, and an area { left, right, top, bottom }. It
 * returns the scale of the letters and their places { x, y, z, angle }.
 */
const Layout = (() => {
  const GAP = 0.3;
  const MAX_SCALE = 1.15;
  const MAX_ROW_HEIGHT = 0.6;
  const LINE_HEIGHT = 1.6;
  const MAX_LINES = 3;
  // One line reads best, so letters are split into more lines only when they would be smaller than this.
  const COMFORTABLE_SCALE = 0.28;
  // The feet of the letters are nearer to the centre, so a circle needs more room than a line.
  const CIRCLE_SPREAD = 1.1;
  const MIN_CIRCLE_RADIUS = 1;
  const CIRCLE_MARGIN = 0.65;

  /** Places the letters on as few lines as keep them large enough. */
  function row(items, area) {
    const { left, right, top, bottom } = area;
    let best = { scale: 0 };
    for (let count = 1; count <= MAX_LINES && best.scale < COMFORTABLE_SCALE; count++) {
      const lines = splitIntoLines(items, count);
      const scale = Math.min(
        MAX_SCALE,
        (MAX_ROW_HEIGHT * (top - bottom)) / (1 + (count - 1) * LINE_HEIGHT),
        (right - left) / Math.max(1, ...lines.map(widthOf)),
      );
      if (scale > best.scale) best = { scale, lines };
    }
    const { scale, lines } = best;
    const [centerX, centerY] = centerOf(area);
    const places = lines.flatMap((line, i) => {
      const y = centerY + ((lines.length - 1) / 2 - i) * LINE_HEIGHT * scale;
      return centersOf(line).map((x) => ({ x: centerX + x * scale, y, z: 0, angle: 0 }));
    });
    return { scale, places };
  }

  /** Places the letters clockwise from the top, upright or with their tops outwards. */
  function circle(letters, area, { isUpright }) {
    // Upright letters stand above each other at the sides, so narrow ones need their height as well.
    const items = isUpright
      ? letters.map(({ halfWidth }) => ({ halfWidth: Math.max(0.5, halfWidth), angle: 0 }))
      : letters;
    const width = widthOf(items);
    const radius = items.length > 1 ? Math.max(MIN_CIRCLE_RADIUS, (CIRCLE_SPREAD * width) / (2 * Math.PI)) : 0;
    const size = Math.min(area.right - area.left, area.top - area.bottom);
    const scale = Math.min(MAX_SCALE, size / 2 / (radius + CIRCLE_MARGIN));
    const [centerX, centerY] = centerOf(area);
    const centers = centersOf(items);
    const places = centers.map((x) => {
      const turn = ((x - centers[0]) / width) * 2 * Math.PI;
      return {
        x: centerX + Math.sin(turn) * radius * scale,
        y: centerY + Math.cos(turn) * radius * scale,
        z: 0,
        angle: isUpright ? 0 : -turn,
      };
    });
    return { scale, places };
  }

  /** The width of a line of letters at scale 1. */
  function widthOf(items) {
    return items.reduce((sum, item) => sum + 2 * reachOf(item) + GAP, 0);
  }

  /** The centres of the letters when their line is centred on 0, at scale 1. */
  function centersOf(items) {
    let edge = -widthOf(items) / 2;
    return items.map((item) => {
      const reach = reachOf(item) + GAP / 2;
      edge += 2 * reach;
      return edge - reach;
    });
  }

  /** How far a turned letter reaches to each side. */
  function reachOf({ halfWidth, angle }) {
    return Math.abs(Math.cos(angle)) * halfWidth + Math.abs(Math.sin(angle)) * 0.5;
  }

  function splitIntoLines(items, count) {
    const length = Math.ceil(items.length / count);
    return Array.from({ length: count }, (_, i) => items.slice(i * length, (i + 1) * length));
  }

  function centerOf({ left, right, top, bottom }) {
    return [(left + right) / 2, (top + bottom) / 2];
  }

  return { GAP, LINE_HEIGHT, row, circle, widthOf, centersOf, splitIntoLines, centerOf };
})();

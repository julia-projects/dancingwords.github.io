"use strict";

/**
 * Turns a letter drawn on a canvas into a distance field: a grid that stores,
 * for every point, how far it lies inside (+) or outside (−) the outline.
 * Lengths are in units of the font's capital height.
 */
const GlyphField = (() => {
  const FONT_SIZE = 420;
  const PADDING = 24;
  const PIXELS_PER_CELL = 4;
  // Removes pixel noise from the outline and softens hard corners.
  const BLUR_SIGMA = 3.5;
  const FAR = 1e12;
  const INFLATION_ROUNDS = 80;
  const OVER_RELAXATION = 1.85;

  let measuring = null;

  function create(character, fontFamily) {
    const raster = drawCharacter(character, fontFamily);
    return sampleGrid(signedDistances(raster), raster);
  }

  /** Half the width of a letter, without building its shape. */
  function halfWidth(character, fontFamily) {
    measuring ??= document.createElement("canvas").getContext("2d");
    const { left, right, capitalHeight } = measure(measuring, character, fontFamily);
    return (left + right) / 2 / capitalHeight;
  }

  function measure(context, character, fontFamily) {
    context.font = `900 ${FONT_SIZE}px ${fontFamily}`;
    const capitalHeight = context.measureText("H").actualBoundingBoxAscent;
    const box = context.measureText(character);
    return {
      left: Math.ceil(box.actualBoundingBoxLeft),
      right: Math.ceil(box.actualBoundingBoxRight),
      ascent: Math.ceil(box.actualBoundingBoxAscent),
      descent: Math.ceil(box.actualBoundingBoxDescent),
      capitalHeight,
    };
  }

  /** A coarser copy with every `step`-th point, for letters seen from afar. */
  function thin(field, step) {
    const columns = Math.floor((field.columns - 1) / step) + 1;
    const rows = Math.floor((field.rows - 1) / step) + 1;
    const pick = (source) => Float32Array.from({ length: columns * rows }, (_, i) =>
      source[Math.floor(i / columns) * step * field.columns + (i % columns) * step]);
    return {
      ...field,
      columns,
      rows,
      values: pick(field.values),
      fullness: field.fullness && pick(field.fullness),
      cellSize: field.cellSize * step,
    };
  }

  /**
   * Adds `fullness`: distance × fullness is the squared height of a smooth,
   * inflated surface, like a balloon in the shape of the letter.
   */
  function inflate(field) {
    return { ...field, fullness: divideByDistance(solveInflation(field), field) };
  }

  /** Solves Laplace(height) = −2 inside the letter by over-relaxation; a straight stroke becomes a round tube. */
  function solveInflation({ columns, values, cellSize }) {
    const heights = new Float32Array(values.length);
    const load = 2 * cellSize * cellSize;
    for (let round = 0; round < INFLATION_ROUNDS; round++) {
      for (let i = columns; i < values.length - columns; i++) {
        if (values[i] <= 0) continue;
        const settled = (heights[i - 1] + heights[i + 1] + heights[i - columns] + heights[i + columns] + load) / 4;
        heights[i] += OVER_RELAXATION * (settled - heights[i]);
      }
    }
    return heights;
  }

  /** The quotient is continued a few points beyond the outline, so that slopes at the edge are smooth. */
  function divideByDistance(heights, { columns, values, cellSize }) {
    const fullness = heights.map((height, i) => (values[i] > cellSize ? height / values[i] : 0));
    for (let round = 0; round < 5; round++) {
      const known = fullness.slice();
      for (let i = columns + 1; i < values.length - columns - 1; i++) {
        if (known[i] > 0) continue;
        const near = [i - 1, i + 1, i - columns, i + columns].map((k) => known[k]).filter((value) => value > 0);
        if (near.length > 0) fullness[i] = near.reduce((sum, value) => sum + value) / near.length;
      }
    }
    return fullness;
  }

  function drawCharacter(character, fontFamily) {
    const context = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
    const { left, right, ascent, descent, capitalHeight } = measure(context, character, fontFamily);
    const width = left + right + 2 * PADDING;
    const height = ascent + descent + 2 * PADDING;
    const baseline = ascent + PADDING;
    const { font } = context;

    // Resizing a canvas resets its font.
    context.canvas.width = width;
    context.canvas.height = height;
    context.font = font;
    context.fillText(character, left + PADDING, baseline);
    const { data } = context.getImageData(0, 0, width, height);
    const coverage = Float32Array.from({ length: width * height }, (_, i) => data[i * 4 + 3] / 255);
    return { coverage, width, height, capitalHeight, baseline };
  }

  function signedDistances({ coverage, width, height }) {
    // Partly covered edge pixels place the outline with sub-pixel precision.
    const toInside = coverage.map((c) => (c === 0 ? FAR : Math.max(0, 0.5 - c) ** 2));
    const toOutside = coverage.map((c) => (c === 1 ? FAR : Math.max(0, c - 0.5) ** 2));
    squaredDistanceTransform(toInside, width, height);
    squaredDistanceTransform(toOutside, width, height);
    return toOutside.map((squared, i) => Math.sqrt(squared) - Math.sqrt(toInside[i]));
  }

  /** Exact Euclidean distance transform (Felzenszwalb and Huttenlocher), in place. */
  function squaredDistanceTransform(grid, width, height) {
    for (let x = 0; x < width; x++) transformLine(grid, x, width, height);
    for (let y = 0; y < height; y++) transformLine(grid, y * width, 1, width);
  }

  function transformLine(grid, offset, stride, length) {
    const values = Float64Array.from({ length }, (_, i) => grid[offset + i * stride]);
    const parabolas = new Int32Array(length);
    const boundaries = new Float64Array(length + 1);
    boundaries[0] = -Infinity;
    boundaries[1] = Infinity;
    let last = 0;
    for (let q = 1; q < length; q++) {
      let crossing = intersection(values, parabolas[last], q);
      while (crossing <= boundaries[last]) {
        last--;
        crossing = intersection(values, parabolas[last], q);
      }
      last++;
      parabolas[last] = q;
      boundaries[last] = crossing;
      boundaries[last + 1] = Infinity;
    }
    for (let q = 0, k = 0; q < length; q++) {
      while (boundaries[k + 1] < q) k++;
      grid[offset + q * stride] = (q - parabolas[k]) ** 2 + values[parabolas[k]];
    }
  }

  function intersection(values, p, q) {
    return (values[q] + q * q - values[p] - p * p) / (2 * (q - p));
  }

  /** Blurs and keeps every fourth pixel, with y pointing up and the letter's middle at the origin. */
  function sampleGrid(distances, { width, height, capitalHeight, baseline }) {
    const columns = Math.floor((width - 1) / PIXELS_PER_CELL) + 1;
    const rows = Math.floor((height - 1) / PIXELS_PER_CELL) + 1;
    // Only the kept pixels are blurred, first along x and then along y.
    const narrowed = blurAlong(distances, { lines: height, lineStride: width, length: width, stride: 1, samples: columns });
    const sampled = blurAlong(narrowed, { lines: columns, lineStride: 1, length: height, stride: columns, samples: rows });
    const values = new Float32Array(columns * rows);
    for (let row = 0; row < rows; row++) {
      for (let column = 0; column < columns; column++) {
        values[row * columns + column] = sampled[column * rows + row] / capitalHeight;
      }
    }
    return {
      columns,
      rows,
      values,
      cellSize: PIXELS_PER_CELL / capitalHeight,
      left: -width / 2 / capitalHeight,
      top: baseline / capitalHeight - 0.5,
    };
  }

  const KERNEL = (() => {
    const radius = Math.ceil(BLUR_SIGMA * 3);
    const weights = Array.from({ length: 2 * radius + 1 }, (_, i) =>
      Math.exp(-((i - radius) ** 2) / (2 * BLUR_SIGMA ** 2)));
    const total = weights.reduce((sum, weight) => sum + weight);
    return weights.map((weight) => weight / total);
  })();

  /** Returns `samples` blurred values for each line, line after line. */
  function blurAlong(source, { lines, lineStride, length, stride, samples }) {
    const radius = (KERNEL.length - 1) / 2;
    const result = new Float32Array(lines * samples);
    for (let line = 0; line < lines; line++) {
      for (let sample = 0; sample < samples; sample++) {
        let sum = 0;
        for (let k = -radius; k <= radius; k++) {
          const clamped = Math.min(length - 1, Math.max(0, sample * PIXELS_PER_CELL + k));
          sum += KERNEL[k + radius] * source[line * lineStride + clamped * stride];
        }
        result[line * samples + sample] = sum;
      }
    }
    return result;
  }

  return { create, halfWidth, inflate, thin };
})();

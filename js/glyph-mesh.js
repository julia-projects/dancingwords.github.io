"use strict";

/**
 * Builds 3D letters from a distance field. Each grid triangle is cut along
 * lines of equal distance to the outline; the distance then gives the height
 * and the normal, so any font shape works, holes included.
 * Meshes are triangles: x, y, z, normal x, normal y, normal z for each vertex.
 */
const GlyphMesh = (() => {
  const HALF_DEPTH = 0.2;
  const EDGE_RADIUS = 0.085;
  const INFLATED_DEPTH = 1.1;

  /** A solid letter with flat faces. `edgeSegments` is the number of facets across its rounded edge. */
  function buildSolid(field, edgeSegments) {
    const vertices = [];
    forEachTriangle(field, solidPoint, (triangle) => {
      addFaces(vertices, triangle, edgeLevels(edgeSegments), solidSurface);
      addWall(vertices, triangle);
    });
    return new Float32Array(vertices);
  }

  /** A soft letter, round like a drop, from a field with `fullness`. */
  function buildInflated(field, edgeSegments) {
    const vertices = [];
    forEachTriangle(field, inflatedPoint, (triangle) => {
      addFaces(vertices, triangle, edgeLevels(edgeSegments), inflatedSurface);
    });
    return new Float32Array(vertices);
  }

  /** Distances from the outline at which the curved edge gets a new facet. */
  function edgeLevels(segments) {
    return Array.from({ length: segments + 1 }, (_, i) =>
      EDGE_RADIUS * (1 - Math.cos((i / segments) * (Math.PI / 2))));
  }

  function forEachTriangle(field, createPoint, use) {
    for (let row = 0; row < field.rows - 1; row++) {
      for (let column = 0; column < field.columns - 1; column++) {
        const corners = [[0, 0], [0, 1], [1, 1], [1, 0]].map(([down, right]) =>
          createPoint(field, column + right, row + down));
        if (corners.every((corner) => corner.distance <= 0)) continue;
        use([corners[0], corners[1], corners[2]]);
        use([corners[0], corners[2], corners[3]]);
      }
    }
  }

  function solidPoint(field, column, row) {
    return gridPoint(field, column, row, (index) => field.values[index]);
  }

  function inflatedPoint(field, column, row) {
    const squaredHeight = (index) => field.values[index] * field.fullness[index];
    const point = gridPoint(field, column, row, squaredHeight);
    return { ...point, fullness: field.fullness[row * field.columns + column] };
  }

  /** `heightAt(index)` is the quantity whose slope gives the normal. */
  function gridPoint(field, column, row, heightAt) {
    const at = (c, r) => heightAt(clamp(r, field.rows - 1) * field.columns + clamp(c, field.columns - 1));
    return {
      x: field.left + column * field.cellSize,
      y: field.top - row * field.cellSize,
      distance: field.values[row * field.columns + column],
      slopeX: (at(column + 1, row) - at(column - 1, row)) / (2 * field.cellSize),
      slopeY: (at(column, row - 1) - at(column, row + 1)) / (2 * field.cellSize),
    };
  }

  function clamp(value, maximum) {
    return Math.min(maximum, Math.max(0, value));
  }

  /** `surface(point)` returns the height and the normal of the front face. */
  function addFaces(vertices, triangle, levels, surface) {
    levels.forEach((level, i) => {
      const next = levels[i + 1] ?? Infinity;
      const band = clip(clip(triangle, level, 1), next, -1);
      for (let k = 2; k < band.length; k++) {
        for (const side of [1, -1]) {
          for (const point of [band[0], band[k - 1], band[k]]) {
            const { z, normal } = surface(point);
            vertices.push(point.x, point.y, side * z, normal[0], normal[1], side * normal[2]);
          }
        }
      }
    });
  }

  /** Keeps the part of a convex polygon where the distance is above (direction 1) or below (−1) `level`. */
  function clip(polygon, level, direction) {
    const kept = [];
    polygon.forEach((point, i) => {
      const next = polygon[(i + 1) % polygon.length];
      const height = (point.distance - level) * direction;
      const nextHeight = (next.distance - level) * direction;
      if (height >= 0) kept.push(point);
      if (height * nextHeight < 0) kept.push(pointAtLevel(point, next, level));
    });
    return kept;
  }

  function pointAtLevel(a, b, level) {
    const t = (level - a.distance) / (b.distance - a.distance);
    const mixed = {};
    for (const key in a) mixed[key] = a[key] + (b[key] - a[key]) * t;
    mixed.distance = level;
    return mixed;
  }

  function solidSurface(point) {
    const outward = Math.max(0, 1 - point.distance / EDGE_RADIUS);
    const forward = Math.sqrt(1 - outward * outward);
    return { z: HALF_DEPTH - EDGE_RADIUS + EDGE_RADIUS * forward, normal: solidNormal(point, outward, forward) };
  }

  function solidNormal({ slopeX, slopeY }, outward, forward) {
    const scale = outward / (Math.hypot(slopeX, slopeY) || 1);
    return [-slopeX * scale, -slopeY * scale, forward];
  }

  function inflatedSurface({ distance, fullness, slopeX, slopeY }) {
    const z = INFLATED_DEPTH * Math.sqrt(distance * fullness);
    const tilt = (INFLATED_DEPTH * INFLATED_DEPTH) / 2;
    const normal = [-slopeX * tilt, -slopeY * tilt, z];
    const length = Math.hypot(...normal) || 1;
    return { z, normal: normal.map((value) => value / length) };
  }

  /** Joins the front and back halves where the outline crosses the triangle. */
  function addWall(vertices, triangle) {
    const [a, b] = clip(triangle, 0, 1).filter((point) => point.distance === 0);
    if (!b) return;
    const z = HALF_DEPTH - EDGE_RADIUS;
    for (const [point, height] of [[a, z], [b, z], [b, -z], [a, z], [b, -z], [a, -z]]) {
      vertices.push(point.x, point.y, height, ...solidNormal(point, 1, 0));
    }
  }

  return { buildSolid, buildInflated };
})();

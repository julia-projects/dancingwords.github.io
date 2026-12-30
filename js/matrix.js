"use strict";

/** 4×4 matrices in WebGL's column-major order. */
const Matrix = (() => {
  function multiply(a, b) {
    const product = new Float32Array(16);
    for (let column = 0; column < 4; column++) {
      for (let row = 0; row < 4; row++) {
        for (let k = 0; k < 4; k++) {
          product[column * 4 + row] += a[k * 4 + row] * b[column * 4 + k];
        }
      }
    }
    return product;
  }

  /** Perspective camera on the z axis at `distance`, looking at the origin. */
  function camera(tanHalfFov, aspect, distance) {
    const near = 0.5;
    const far = distance + 30;
    const focal = 1 / tanHalfFov;
    const depthScale = (far + near) / (near - far);
    const depthOffset = (2 * far * near) / (near - far);
    return new Float32Array([
      focal / aspect, 0, 0, 0,
      0, focal, 0, 0,
      0, 0, depthScale, -1,
      0, 0, depthOffset - depthScale * distance, distance,
    ]);
  }

  /** Orthographic view of the sphere of `radius` around the origin, seen from the unit vector `direction`. */
  function directionalLight(direction, radius) {
    const [x, y, z] = direction;
    const flat = Math.hypot(x, z);
    const right = [z / flat, 0, -x / flat];
    const up = [y * right[2], z * right[0] - x * right[2], -y * right[0]];
    const s = 1 / radius;
    return new Float32Array([
      right[0] * s, up[0] * s, -x * s, 0,
      right[1] * s, up[1] * s, -y * s, 0,
      right[2] * s, up[2] * s, -z * s, 0,
      0, 0, 0, 1,
    ]);
  }

  /** Scale, then rotate around x, y and z, then move. */
  function transform(position, rotation, scale) {
    const [sx, sy, sz] = rotation.map(Math.sin);
    const [cx, cy, cz] = rotation.map(Math.cos);
    return new Float32Array([
      scale * cz * cy, scale * sz * cy, scale * -sy, 0,
      scale * (cz * sy * sx - sz * cx), scale * (sz * sy * sx + cz * cx), scale * cy * sx, 0,
      scale * (cz * sy * cx + sz * sx), scale * (sz * sy * cx - cz * sx), scale * cy * cx, 0,
      position[0], position[1], position[2], 1,
    ]);
  }

  return { multiply, camera, directionalLight, transform };
})();

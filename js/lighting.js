"use strict";

/** The light set-ups a user can choose from. Colours are linear RGB and may exceed 1. */
const Lighting = (() => {
  const FADE_SPEED = 3;

  const PRESETS = {
    studio: {
      albedo: [0.80, 0.70, 0.58],
      keyDirection: [-0.46, 0.57, 0.69],
      keyColor: [3.1, 2.5, 1.85],
      rimDirection: [0.92, -0.38, -0.13],
      rimColor: [0.12, 0.75, 0.95],
      fillColor: [1.1, 0.55, 0.35],
      ambientLow: [0.030, 0.045, 0.075],
      ambientHigh: [0.13, 0.12, 0.12],
      glowLeft: [0.020, 0.012, 0.008],
      glowRight: [0.003, 0.016, 0.021],
      flameOuter: [1.0, 0.25, 0.03],
      flameInner: [1.0, 0.74, 0.28],
    },
    sunset: {
      albedo: [0.82, 0.62, 0.50],
      keyDirection: [-0.80, 0.18, 0.57],
      keyColor: [4.2, 1.75, 0.65],
      rimDirection: [0.90, 0.38, -0.21],
      rimColor: [0.75, 0.16, 0.55],
      fillColor: [0.9, 0.20, 0.30],
      ambientLow: [0.055, 0.025, 0.055],
      ambientHigh: [0.13, 0.075, 0.13],
      glowLeft: [0.050, 0.016, 0.005],
      glowRight: [0.016, 0.004, 0.020],
      flameOuter: [1.0, 0.10, 0.20],
      flameInner: [1.0, 0.50, 0.42],
    },
    moonlight: {
      albedo: [0.68, 0.74, 0.82],
      keyDirection: [0.30, 0.80, 0.52],
      keyColor: [1.55, 2.1, 3.0],
      rimDirection: [-0.90, -0.10, -0.42],
      rimColor: [0.40, 0.50, 0.80],
      fillColor: [0.15, 0.25, 0.50],
      ambientLow: [0.012, 0.020, 0.042],
      ambientHigh: [0.050, 0.070, 0.12],
      glowLeft: [0.003, 0.006, 0.014],
      glowRight: [0.010, 0.017, 0.032],
      flameOuter: [0.08, 0.30, 1.0],
      flameInner: [0.55, 0.85, 1.0],
    },
    neon: {
      albedo: [0.62, 0.62, 0.68],
      keyDirection: [-0.75, 0.30, 0.59],
      keyColor: [3.4, 0.45, 2.0],
      rimDirection: [0.95, 0.10, 0.30],
      rimColor: [0.05, 1.5, 1.7],
      fillColor: [0.25, 0.30, 1.6],
      ambientLow: [0.020, 0.030, 0.090],
      ambientHigh: [0.070, 0.050, 0.13],
      glowLeft: [0.026, 0.002, 0.018],
      glowRight: [0.001, 0.018, 0.026],
      flameOuter: [1.0, 0.06, 0.70],
      flameInner: [0.45, 0.80, 1.0],
    },
    spring: {
      albedo: [0.66, 0.80, 0.48],
      keyDirection: [-0.40, 0.70, 0.59],
      keyColor: [2.6, 2.9, 1.35],
      rimDirection: [0.92, -0.30, -0.10],
      rimColor: [0.12, 0.85, 0.30],
      fillColor: [0.50, 0.90, 0.25],
      ambientLow: [0.015, 0.045, 0.025],
      ambientHigh: [0.09, 0.14, 0.08],
      glowLeft: [0.013, 0.024, 0.005],
      glowRight: [0.002, 0.020, 0.010],
      flameOuter: [0.08, 0.75, 0.12],
      flameInner: [0.75, 1.0, 0.35],
    },
  };

  /** Returns `light` moved towards the preset, so that a change fades in. */
  function fade(light, presetId, seconds) {
    const amount = 1 - Math.exp(-FADE_SPEED * seconds);
    const mixed = Object.fromEntries(Object.entries(PRESETS[presetId]).map(([key, goal]) =>
      [key, goal.map((value, i) => light[key][i] + (value - light[key][i]) * amount)]));
    return { ...mixed, keyDirection: normalize(mixed.keyDirection), rimDirection: normalize(mixed.rimDirection) };
  }

  function normalize(vector) {
    const length = Math.hypot(...vector);
    return vector.map((value) => value / length);
  }

  return { PRESETS, fade };
})();

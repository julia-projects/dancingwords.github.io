"use strict";

/** GLSL programs that run on the graphics card. */
const Shaders = (() => {
  const TONE = `
    vec3 toScreen(vec3 color, vec2 pixel) {
      color = color * (2.51 * color + 0.03) / (color * (2.43 * color + 0.59) + 0.14);
      color = pow(clamp(color, 0.0, 1.0), vec3(1.0 / 2.2));
      // A trace of noise hides colour banding in the dark gradients.
      float noise = fract(52.9829189 * fract(dot(pixel, vec2(0.06711056, 0.00583715))));
      return color + (noise - 0.5) / 255.0;
    }`;

  const NOISE = `
    float hash(vec3 cell) {
      uvec3 q = uvec3(ivec3(cell)) * uvec3(1597334673u, 3812015801u, 2798796415u);
      return float((q.x ^ q.y ^ q.z) * 1597334673u) / 4294967295.0;
    }

    /* Smooth random values between 0 and 1. */
    float noise(vec3 point) {
      vec3 cell = floor(point);
      vec3 t = fract(point);
      t = t * t * (3.0 - 2.0 * t);
      vec4 near = vec4(hash(cell), hash(cell + vec3(1, 0, 0)), hash(cell + vec3(0, 1, 0)), hash(cell + vec3(1, 1, 0)));
      cell.z += 1.0;
      vec4 far = vec4(hash(cell), hash(cell + vec3(1, 0, 0)), hash(cell + vec3(0, 1, 0)), hash(cell + vec3(1, 1, 0)));
      vec4 layer = mix(near, far, t.z);
      vec2 line = mix(layer.xz, layer.yw, t.x);
      return mix(line.x, line.y, t.y);
    }`;

  const FULL_SCREEN = `#version 300 es
    out vec2 vPosition;
    void main() {
      // One triangle that covers the whole screen.
      vPosition = vec2(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0);
      gl_Position = vec4(vPosition, 1.0, 1.0);
    }`;

  const letter = {
    vertex: `#version 300 es
    layout(location = 0) in vec3 aPosition;
    layout(location = 1) in vec3 aNormal;
    uniform mat4 uCamera, uModel, uShadow;
    uniform vec4 uShares;
    uniform float uTime;
    out vec3 vLocal, vWorld, vNormal, vShadow;
    void main() {
      // Liquid and bubbles quiver.
      vec3 phase = aPosition.yzx * vec3(5.0, 7.0, 6.0) + aPosition.zxy * 3.0 + uTime * vec3(1.7, 1.3, 2.1);
      float quiver = dot(sin(phase), vec3(1.0)) * (0.010 * uShares.z + 0.007 * uShares.w);
      vec4 world = uModel * vec4(aPosition + aNormal * quiver, 1.0);
      vLocal = aPosition;
      vWorld = world.xyz;
      vNormal = mat3(uModel) * aNormal;
      vec4 shadow = uShadow * world;
      vShadow = shadow.xyz * 0.5 + 0.5;
      gl_Position = uCamera * world;
    }`,

    fragment: `#version 300 es
    precision highp float;
    precision highp int;
    precision highp sampler2DShadow;
    in vec3 vLocal, vWorld, vNormal, vShadow;
    uniform float uCameraDistance;
    uniform float uBrightness, uTime, uLayer;
    // The shares of metal, fire, water and soap bubble.
    uniform vec4 uShares;
    uniform vec3 uAlbedo, uKeyDirection, uKeyColor, uRimDirection, uRimColor, uFillColor, uAmbientLow, uAmbientHigh, uFlameOuter, uFlameInner;
    uniform sampler2DShadow uShadowMap;
    out vec4 outColor;

    const float ROUGHNESS = 0.42;
    // 0 is glazed ceramic, 1 is bare metal.
    const float METALNESS = 0.35;
    const float FLAKES_PER_UNIT = 70.0;
    ${TONE}

    ${NOISE}

    /* Molten light from inside, brightest where the surface faces the viewer. */
    vec3 ember(float facing) {
      vec3 point = vLocal * 3.5 - vec3(0.0, uTime * 0.35, uTime * 0.15);
      float flow = 0.65 * noise(point) + 0.35 * noise(point * 2.7);
      float heat = clamp(0.32 + 0.48 * facing * facing + 0.9 * (flow - 0.45), 0.0, 1.0);
      return 1.05 * uFlameOuter * heat + 0.60 * uFlameInner * pow(heat, 4.0);
    }

    float keyVisibility(vec3 normal) {
      float slope = 1.0 - max(dot(normal, uKeyDirection), 0.0);
      float depth = vShadow.z - mix(0.0008, 0.004, slope);
      float angle = 6.2831 * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
      vec2 texel = 1.0 / vec2(textureSize(uShadowMap, 0));
      float lit = 0.0;
      for (int i = 0; i < 16; i++) {
        float turn = angle + float(i) * 2.39996;
        float reach = 9.0 * sqrt((float(i) + 0.5) / 16.0);
        lit += texture(uShadowMap, vec3(vShadow.xy + reach * texel * vec2(cos(turn), sin(turn)), depth));
      }
      return lit / 16.0;
    }

    float highlight(vec3 normal, vec3 view, vec3 light) {
      vec3 middle = normalize(view + light);
      float a = ROUGHNESS * ROUGHNESS;
      float d = pow(max(dot(normal, middle), 0.0), 2.0) * (a * a - 1.0) + 1.0;
      return a * a / (4.0 * d * d) * max(dot(normal, light), 0.0);
    }

    /* One soft lamp panel, as seen from the letter along "ray". */
    float panel(vec3 ray, vec3 center, vec2 size, float softness) {
      vec3 forward = normalize(center);
      vec3 right = normalize(cross(vec3(0.0, 1.0, 0.0), forward));
      vec3 up = cross(forward, right);
      float facing = dot(ray, forward);
      if (facing <= 0.0) return 0.0;
      vec2 edge = abs(vec2(dot(ray, right), dot(ray, up)) / facing) - size;
      vec2 inside = 1.0 - smoothstep(-softness, softness, edge);
      return inside.x * inside.y;
    }

    /* A narrow beam that wanders over the letters and makes them glimmer. */
    float sweep(vec3 ray) {
      float offset = dot(ray, vec3(0.80, 0.45, 0.0)) - 1.3 * sin(uTime * 0.45);
      return exp(-25.0 * offset * offset);
    }

    /* Tiny flakes in the metal, each tilted its own way. */
    vec3 flakeTilt() {
      vec3 cell = floor(vLocal * FLAKES_PER_UNIT);
      vec3 seed = fract(sin(vec3(
        dot(cell, vec3(127.1, 311.7, 74.7)),
        dot(cell, vec3(269.5, 183.3, 246.1)),
        dot(cell, vec3(113.5, 271.9, 124.6)))) * 43758.5453);
      // Flakes smaller than a pixel would only flicker.
      float pixelsPerFlake = 1.0 / (FLAKES_PER_UNIT * max(length(fwidth(vLocal)), 1e-5));
      return (seed - 0.5) * smoothstep(0.7, 1.6, pixelsPerFlake);
    }

    /* The photo studio that the polished surface reflects. */
    vec3 studio(vec3 ray, float softness) {
      vec3 light = mix(0.3 * uAmbientLow, 0.5 * uAmbientHigh, ray.y * 0.5 + 0.5);
      light += 1.1 * uKeyColor * panel(ray, uKeyDirection + vec3(0.0, 0.2, 0.0), vec2(0.55, 0.30), 0.40 * softness);
      light += 2.1 * uRimColor * panel(ray, uRimDirection + vec3(0.0, 0.2, 0.2), vec2(0.22, 1.10), 0.30 * softness);
      light += uFillColor * panel(ray, vec3(-0.5, -1.0, 0.25), vec2(0.90, 0.14), 0.25 * softness);
      light += 0.55 * uKeyColor * sweep(ray);
      return light;
    }

    vec3 metal(vec3 normal, vec3 view) {
      float key = max(dot(normal, uKeyDirection), 0.0) * keyVisibility(normal);
      float rim = max(dot(normal, uRimDirection), 0.0);

      vec3 ambient = mix(uAmbientLow, uAmbientHigh, normal.y * 0.5 + 0.5);
      vec3 color = (1.0 - 0.55 * METALNESS) * uAlbedo * (ambient + 0.32 * (uKeyColor * key + uRimColor * rim));

      float visibleHighlight = key > 0.0 ? key / max(dot(normal, uKeyDirection), 0.001) : 0.0;
      vec3 mirror = mix(vec3(0.05), uAlbedo, 0.55 * METALNESS);
      color += mirror * uKeyColor * highlight(normal, view, uKeyDirection) * visibleHighlight;
      color += mirror * uRimColor * highlight(normal, view, uRimDirection);

      vec3 fresnel = mirror + (1.0 - mirror) * pow(1.0 - max(dot(normal, view), 0.0), 5.0);
      color += fresnel * studio(reflect(-view, normalize(normal + 0.06 * flakeTilt())), 1.0);
      return color;
    }

    /* The surface normal, disturbed by small moving waves. */
    vec3 ripple(vec3 normal, float strength) {
      vec3 point = vLocal * 5.0 + vec3(0.0, uTime * 0.5, uTime * 0.4);
      float here = noise(point);
      vec3 slope = vec3(noise(point + vec3(0.2, 0, 0)), noise(point + vec3(0, 0.2, 0)), noise(point + vec3(0, 0, 0.2))) - here;
      return normalize(normal - strength * slope);
    }

    float glancing(vec3 normal, vec3 view) {
      return pow(1.0 - clamp(dot(normal, view), 0.0, 1.0), 3.0);
    }

    /* Clear liquid; the result's alpha is how much it hides what is behind. */
    vec4 water(vec3 normal, vec3 view) {
      vec3 surface = ripple(normal, 1.6);
      float edge = glancing(surface, view);
      vec3 tint = mix(vec3(0.04, 0.24, 0.40), uRimColor, 0.40);
      // A drop gathers light on the side away from the lamp.
      float gathered = pow(max(dot(surface, normalize(vec3(-uKeyDirection.xy, 0.55))), 0.0), 3.0);
      float caustic = pow(1.0 - abs(2.0 * noise(vLocal * 7.0 + vec3(0.0, uTime * 0.6, uTime * 0.5)) - 1.0), 6.0);
      vec3 color = tint * (0.08 + 0.42 * gathered + 0.22 * caustic + 0.25 * edge);
      color += 0.10 * uKeyColor * gathered * gathered;
      color += (0.05 + 0.75 * edge) * studio(reflect(-view, surface), 0.35);
      color += uKeyColor * 0.9 * pow(max(dot(reflect(-view, surface), uKeyDirection), 0.0), 160.0);
      return vec4(color, 0.36 + 0.45 * edge);
    }

    /* A thin soap film: its colours come from light waves reflected by its two surfaces. */
    vec4 bubble(vec3 normal, vec3 view) {
      vec3 surface = ripple(normal, 0.25);
      float facing = clamp(dot(surface, view), 0.0, 1.0);
      float edge = glancing(surface, view);
      vec3 swirl = vLocal * 2.2 + vec3(0.0, uTime * 0.12, uTime * 0.10);
      swirl.x += 1.5 * noise(swirl * 1.3);
      // The film is thicker at the bottom, because the soap sinks.
      float nanometres = 330.0 - 170.0 * vLocal.y + 420.0 * noise(swirl);
      float path = 2.0 * 1.33 * nanometres * sqrt(1.0 - (1.0 - facing * facing) / 1.77);
      vec3 film = 0.5 - 0.5 * cos(6.2831 * path / vec3(630.0, 532.0, 465.0));
      // Real films look pastel, because each colour covers a range of wavelengths.
      film = mix(vec3(dot(film, vec3(0.333))), film, 0.55);
      vec3 lamps = 0.30 * uKeyColor + 0.55 * uRimColor + 0.8 * uAmbientHigh;
      vec3 color = film * lamps * (0.07 + 0.85 * edge);
      color += (0.06 + 0.60 * edge) * mix(vec3(1.0), film, 0.5) * studio(reflect(-view, surface), 0.2);
      color += uKeyColor * 0.8 * pow(max(dot(reflect(-view, surface), uKeyDirection), 0.0), 260.0);
      return vec4(color, 0.06 + 0.40 * edge);
    }

    void main() {
      vec3 normal = normalize(vNormal);
      vec3 view = normalize(vec3(0.0, 0.0, uCameraDistance) - vWorld);
      // Transparent letters are drawn in two layers: the far side (-1) and the near side (1).
      float side = dot(normal, view);
      if (side * uLayer < 0.0) discard;
      if (uLayer < 0.0) normal = -normal;

      vec4 color = vec4(0.0);
      if (uShares.x + uShares.y > 0.001) {
        vec3 solid = metal(normal, view);
        color += uShares.x * vec4(solid, 1.0);
        color += uShares.y * vec4(0.08 * solid + ember(max(dot(normal, view), 0.0)), 1.0);
      }
      if (uShares.z > 0.001) color += uShares.z * water(normal, view);
      if (uShares.w > 0.001) color += uShares.w * bubble(normal, view);
      float farSide = uLayer < 0.0 ? 0.45 : 1.0;
      float solidity = uShares.x + uShares.y;
      float opacity = color.a * mix(min(1.0, 1.6 * uBrightness), 1.0, solidity);
      outColor = vec4(toScreen(color.rgb * uBrightness * farSide, gl_FragCoord.xy), opacity);
    }`,
  };

  const shadow = {
    vertex: `#version 300 es
    layout(location = 0) in vec3 aPosition;
    uniform mat4 uShadow, uModel;
    void main() { gl_Position = uShadow * uModel * vec4(aPosition, 1.0); }`,

    fragment: `#version 300 es
    precision mediump float;
    void main() {}`,
  };

  const background = {
    vertex: FULL_SCREEN,

    fragment: `#version 300 es
    precision highp float;
    in vec2 vPosition;
    uniform float uAspect, uTime;
    uniform vec3 uGlowLeft, uGlowRight;
    out vec4 outColor;
    ${TONE}

    float glow(vec2 point, vec2 center, float size) {
      vec2 offset = (point - center) / size;
      return exp(-dot(offset, offset));
    }

    void main() {
      vec2 point = vPosition * vec2(uAspect, 1.0);
      vec2 sway = 0.12 * vec2(sin(uTime * 0.07), cos(uTime * 0.09));
      vec3 color = vec3(0.0035, 0.0040, 0.0065);
      color += uGlowLeft * glow(point, vec2(-0.8 * uAspect, 0.8) + sway, 1.1);
      color += uGlowRight * glow(point, vec2(0.8 * uAspect, -0.5) - sway, 1.2);
      outColor = vec4(toScreen(color, gl_FragCoord.xy), 1.0);
    }`,
  };

  const dust = {
    vertex: `#version 300 es
    uniform mat4 uCamera;
    uniform float uTime, uPixelHeight, uRound;
    out float vBrightness, vRing;

    float random(float seed) { return fract(sin(seed * 78.233) * 43758.5453); }

    void main() {
      float id = float(gl_VertexID) + 1.0;
      vec3 seed = vec3(random(id), random(id + 300.0), random(id + 600.0));
      vec3 position = (seed - 0.5) * vec3(24.0, 14.0, 12.0) - vec3(0.0, 0.0, 2.0);
      position += 0.5 * sin(uTime * (0.05 + 0.08 * seed.yzx) + 6.2831 * seed.zxy);
      gl_Position = uCamera * vec4(position, 1.0);
      gl_PointSize = max(2.5, uPixelHeight * 0.035 * (0.4 + seed.x) / gl_Position.w);
      // With water and bubbles, some of the dust turns into small floating bubbles.
      vRing = gl_VertexID % 4 == 0 ? uRound : 0.0;
      gl_PointSize *= 1.0 + 5.0 * vRing;
      vBrightness = 0.20 + 0.45 * seed.y * (0.6 + 0.4 * sin(uTime * 0.6 + 40.0 * seed.z));
    }`,

    fragment: `#version 300 es
    precision mediump float;
    in float vBrightness, vRing;
    uniform vec3 uFlameInner;
    out vec4 outColor;
    void main() {
      vec2 offset = 2.0 * gl_PointCoord - 1.0;
      float radius = length(offset);
      vec3 speck = vec3(1.0, 0.86, 0.70) * max(0.0, 1.0 - radius);
      float rim = smoothstep(0.55, 0.88, radius) * (1.0 - smoothstep(0.88, 1.0, radius));
      float glint = 1.0 - smoothstep(0.0, 0.22, length(offset - vec2(-0.4, -0.4)));
      vec3 ring = mix(vec3(1.0), uFlameInner, 0.5) * (0.5 * rim + 0.9 * glint);
      outColor = vec4(vBrightness * mix(speck, ring, vRing), 1.0);
    }`,
  };

  const flameSource = {
    vertex: `#version 300 es
    layout(location = 0) in vec3 aPosition;
    uniform mat4 uCamera, uModel;
    void main() { gl_Position = uCamera * uModel * vec4(aPosition, 1.0); }`,

    fragment: `#version 300 es
    precision mediump float;
    uniform float uHeat, uSize;
    out vec4 outColor;
    // The size is stored four times larger, because a letter fills at most a quarter of the screen.
    void main() { outColor = vec4(uHeat, uSize * 4.0, 0.0, 1.0); }`,
  };

  const flameMotion = {
    vertex: FULL_SCREEN,

    fragment: `#version 300 es
    precision highp float;
    precision highp int;
    in vec2 vPosition;
    uniform sampler2D uHeatMap, uLetters;
    uniform float uAspect, uTime;
    out vec4 outColor;
    ${NOISE}

    void main() {
      vec2 uv = vPosition * 0.5 + 0.5;
      vec2 point = vec2(uv.x * uAspect, uv.y);
      float sway = noise(vec3(point * 9.0 - vec2(0.0, uTime * 0.9), uTime * 0.7)) - 0.5;
      float flicker = noise(vec3(point * 26.0 - vec2(0.0, uTime * 5.0), uTime * 1.5));
      vec2 rise = vec2(0.010 * sway + 0.004 * (flicker - 0.5), 0.0055);
      vec2 below = texture(uHeatMap, uv - rise * vec2(1.0 / uAspect, 1.0)).rg;
      // Small letters get short flames, because their heat cools faster.
      float cooling = 0.0115 / max(below.g * 0.25, 0.02) * (0.25 + 1.5 * flicker);
      vec2 risen = vec2(max(below.r - cooling, 0.0), below.g);
      vec2 letter = texture(uLetters, uv).rg;
      outColor = vec4(max(risen, letter), 0.0, 1.0);
    }`,
  };

  const flamePicture = {
    vertex: FULL_SCREEN,

    fragment: `#version 300 es
    precision highp float;
    in vec2 vPosition;
    uniform sampler2D uHeatMap;
    uniform vec3 uFlameOuter, uFlameInner;
    out vec4 outColor;
    const float OPACITY = 0.5;

    void main() {
      vec2 uv = vPosition * 0.5 + 0.5;
      float heat = texture(uHeatMap, uv).r;
      float halo = 0.5 * textureLod(uHeatMap, uv, 4.0).r + 0.5 * textureLod(uHeatMap, uv, 5.5).r;
      vec3 flame = mix(uFlameOuter, uFlameInner, smoothstep(0.35, 1.1, heat)) * smoothstep(0.02, 0.8, heat);
      outColor = vec4(OPACITY * flame + 0.28 * uFlameOuter * halo, 1.0);
    }`,
  };

  return { letter, shadow, background, dust, flameSource, flameMotion, flamePicture };
})();

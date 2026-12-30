"use strict";

/** Draws the letters, their shadows, the flames and the background with WebGL 2. */
const Renderer = (() => {
  const SHADOW_MAP_SIZE = 2048;
  const DUST_COUNT = 160;
  // A smaller share of transparent material is invisible.
  const MIN_SHARE = 0.01;
  const FLOATS_PER_VERTEX = 6;

  /** Throws when the browser has no WebGL 2. */
  function create(canvas) {
    const gl = canvas.getContext("webgl2", { antialias: true, alpha: false });
    if (!gl) throw new Error("WebGL 2 is not available");
    const programs = {
      letter: Graphics.createProgram(gl, Shaders.letter),
      shadow: Graphics.createProgram(gl, Shaders.shadow),
      background: Graphics.createProgram(gl, Shaders.background),
      dust: Graphics.createProgram(gl, Shaders.dust),
    };
    const shadowMap = createShadowMap(gl);
    const flames = Flames.create(gl);
    const emptyArray = gl.createVertexArray();
    let previousTime = null;
    let maxPixelRatio = 1;

    function setMaxPixelRatio(ratio) {
      maxPixelRatio = ratio;
    }

    /** Copies triangles from GlyphMesh to the graphics card. */
    function uploadMesh(vertices) {
      const vertexArray = gl.createVertexArray();
      gl.bindVertexArray(vertexArray);
      const buffer = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW);
      for (const attribute of [0, 1]) {
        gl.enableVertexAttribArray(attribute);
        gl.vertexAttribPointer(attribute, 3, gl.FLOAT, false, FLOATS_PER_VERTEX * 4, attribute * 12);
      }
      return { vertexArray, buffer, vertexCount: vertices.length / FLOATS_PER_VERTEX };
    }

    function deleteMesh(mesh) {
      gl.deleteVertexArray(mesh.vertexArray);
      gl.deleteBuffer(mesh.buffer);
    }

    /**
     * `items` are { mesh, shadowMesh, model, brightness }; `view` is
     * { tanHalfFov, aspect, distance, radius }; `light` comes from Lighting
     * and `shares` from Style.
     */
    function render(items, view, light, shares, time) {
      resizeToDisplay();
      const camera = Matrix.camera(view.tanHalfFov, view.aspect, view.distance);
      const shadow = Matrix.directionalLight(light.keyDirection, view.radius);
      renderShadowMap(items, shadow);
      flames.advance(items, view, camera, shares.fire, time - (previousTime ?? time));
      previousTime = time;
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      renderBackground(view.aspect, light, time);
      // The fire burns behind the letters, so that they stay sharp and readable.
      flames.draw(light);
      renderLetters(items, camera, shadow, light, shares, view.distance, time);
      renderDust(camera, light, shares, time);
    }

    function resizeToDisplay() {
      const ratio = Math.min(window.devicePixelRatio, maxPixelRatio);
      const width = Math.max(1, Math.round(canvas.clientWidth * ratio));
      const height = Math.max(1, Math.round(canvas.clientHeight * ratio));
      if (canvas.width === width && canvas.height === height) return;
      canvas.width = width;
      canvas.height = height;
    }

    function renderShadowMap(items, shadow) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, shadowMap.framebuffer);
      gl.viewport(0, 0, SHADOW_MAP_SIZE, SHADOW_MAP_SIZE);
      gl.enable(gl.DEPTH_TEST);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      const { handle, uniforms } = programs.shadow;
      gl.useProgram(handle);
      gl.uniformMatrix4fv(uniforms.uShadow, false, shadow);
      for (const { shadowMesh, model } of items) Graphics.drawMesh(gl, shadowMesh, model, uniforms);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }

    function renderBackground(aspect, light, time) {
      const { handle, uniforms } = programs.background;
      gl.disable(gl.DEPTH_TEST);
      gl.useProgram(handle);
      gl.uniform1f(uniforms.uAspect, aspect);
      gl.uniform3fv(uniforms.uGlowLeft, light.glowLeft);
      gl.uniform3fv(uniforms.uGlowRight, light.glowRight);
      gl.uniform1f(uniforms.uTime, time);
      gl.bindVertexArray(emptyArray);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    function renderLetters(items, camera, shadow, light, shares, distance, time) {
      const { handle, uniforms } = programs.letter;
      gl.enable(gl.DEPTH_TEST);
      gl.useProgram(handle);
      gl.bindTexture(gl.TEXTURE_2D, shadowMap.texture);
      gl.uniformMatrix4fv(uniforms.uCamera, false, camera);
      gl.uniformMatrix4fv(uniforms.uShadow, false, shadow);
      gl.uniform3fv(uniforms.uAlbedo, light.albedo);
      gl.uniform3fv(uniforms.uKeyDirection, light.keyDirection);
      gl.uniform3fv(uniforms.uKeyColor, light.keyColor);
      gl.uniform3fv(uniforms.uRimDirection, light.rimDirection);
      gl.uniform3fv(uniforms.uRimColor, light.rimColor);
      gl.uniform3fv(uniforms.uFillColor, light.fillColor);
      gl.uniform3fv(uniforms.uAmbientLow, light.ambientLow);
      gl.uniform3fv(uniforms.uAmbientHigh, light.ambientHigh);
      gl.uniform3fv(uniforms.uFlameOuter, light.flameOuter);
      gl.uniform3fv(uniforms.uFlameInner, light.flameInner);
      gl.uniform1f(uniforms.uCameraDistance, distance);
      gl.uniform4f(uniforms.uShares, shares.metal, shares.fire, shares.water, shares.bubble);
      gl.uniform1f(uniforms.uTime, time);
      if (shares.water + shares.bubble > MIN_SHARE) drawTransparent(items, uniforms);
      else drawOpaque(items, uniforms);
      gl.bindTexture(gl.TEXTURE_2D, null);
    }

    function drawOpaque(items, uniforms) {
      gl.uniform1f(uniforms.uLayer, 0);
      for (const { mesh, model, brightness } of items) {
        gl.uniform1f(uniforms.uBrightness, brightness);
        Graphics.drawMesh(gl, mesh, model, uniforms);
      }
    }

    /** Draws from back to front, and for each letter its far side before its near side. */
    function drawTransparent(items, uniforms) {
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      const depth = ({ model }) => model[14];
      for (const { mesh, model, brightness } of [...items].sort((a, b) => depth(a) - depth(b))) {
        gl.uniform1f(uniforms.uBrightness, brightness);
        gl.depthMask(false);
        gl.uniform1f(uniforms.uLayer, -1);
        Graphics.drawMesh(gl, mesh, model, uniforms);
        gl.depthMask(true);
        gl.uniform1f(uniforms.uLayer, 1);
        Graphics.drawMesh(gl, mesh, model, uniforms);
      }
      gl.disable(gl.BLEND);
    }

    function renderDust(camera, light, shares, time) {
      const { handle, uniforms } = programs.dust;
      gl.enable(gl.DEPTH_TEST);
      gl.useProgram(handle);
      gl.uniformMatrix4fv(uniforms.uCamera, false, camera);
      gl.uniform1f(uniforms.uTime, time);
      gl.uniform1f(uniforms.uRound, shares.water + shares.bubble);
      gl.uniform3fv(uniforms.uFlameInner, light.flameInner);
      gl.uniform1f(uniforms.uPixelHeight, canvas.height);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE);
      gl.depthMask(false);
      gl.bindVertexArray(emptyArray);
      gl.drawArrays(gl.POINTS, 0, DUST_COUNT);
      gl.depthMask(true);
      gl.disable(gl.BLEND);
    }

    return { uploadMesh, deleteMesh, setMaxPixelRatio, render };
  }

  function createShadowMap(gl) {
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, SHADOW_MAP_SIZE, SHADOW_MAP_SIZE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const framebuffer = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, texture, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return { framebuffer, texture };
  }

  return { create };
})();

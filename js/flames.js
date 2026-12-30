"use strict";

/**
 * Flames around the letters. A small picture of the heat on screen is kept
 * from step to step: the letters heat it, and the heat rises, sways and cools.
 * Moving letters therefore leave a trail of fire.
 */
const Flames = (() => {
  const HEIGHT = 420;
  const STEP = 1 / 60;
  const MAX_STEPS = 3;
  // Weaker than this, the flames are invisible and are not calculated.
  const MIN_STRENGTH = 0.01;

  function create(gl) {
    const programs = {
      source: Graphics.createProgram(gl, Shaders.flameSource),
      motion: Graphics.createProgram(gl, Shaders.flameMotion),
      picture: Graphics.createProgram(gl, Shaders.flamePicture),
    };
    const emptyArray = gl.createVertexArray();
    let width = 0;
    let letters = null;
    let heat = null;
    let nextHeat = null;
    let time = 0;
    let waiting = 0;

    /** Moves the flames forward; `items` and `view` are those of Renderer.render. */
    function advance(items, view, camera, strength, seconds) {
      if (strength < MIN_STRENGTH) {
        deleteTargets();
        return;
      }
      fitTargets(view.aspect);
      gl.viewport(0, 0, width, HEIGHT);
      gl.disable(gl.DEPTH_TEST);
      drawLetters(items, view, camera, strength);
      waiting = Math.min(waiting + seconds, MAX_STEPS * STEP);
      for (; waiting >= STEP; waiting -= STEP) moveHeat(view.aspect);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.bindTexture(gl.TEXTURE_2D, heat.texture);
      gl.generateMipmap(gl.TEXTURE_2D);
    }

    function fitTargets(aspect) {
      const fitting = Math.max(1, Math.round(HEIGHT * aspect));
      if (heat && width === fitting) return;
      deleteTargets();
      width = fitting;
      [letters, heat, nextHeat] = [0, 1, 2].map(() => createTarget(gl, width, HEIGHT));
    }

    function deleteTargets() {
      if (!heat) return;
      for (const { texture, framebuffer } of [letters, heat, nextHeat]) {
        gl.deleteTexture(texture);
        gl.deleteFramebuffer(framebuffer);
      }
      letters = heat = nextHeat = null;
    }

    /** Draws the outlines that feed the fire, with the size of each letter. */
    function drawLetters(items, view, camera, strength) {
      const { handle, uniforms } = programs.source;
      gl.bindFramebuffer(gl.FRAMEBUFFER, letters.framebuffer);
      gl.clearColor(0, 0, 0, 1);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.useProgram(handle);
      gl.uniformMatrix4fv(uniforms.uCamera, false, camera);
      gl.enable(gl.BLEND);
      gl.blendEquation(gl.MAX);
      for (const { shadowMesh, model, brightness } of items) {
        gl.uniform1f(uniforms.uHeat, strength * Math.min(1, brightness * 1.6));
        gl.uniform1f(uniforms.uSize, heightOnScreen(model, view));
        Graphics.drawMesh(gl, shadowMesh, model, uniforms);
      }
      gl.blendEquation(gl.FUNC_ADD);
      gl.disable(gl.BLEND);
    }

    function moveHeat(aspect) {
      const { handle, uniforms } = programs.motion;
      time += STEP;
      gl.bindFramebuffer(gl.FRAMEBUFFER, nextHeat.framebuffer);
      gl.useProgram(handle);
      gl.uniform1f(uniforms.uAspect, aspect);
      gl.uniform1f(uniforms.uTime, time);
      gl.uniform1i(uniforms.uHeatMap, 0);
      gl.uniform1i(uniforms.uLetters, 1);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, letters.texture);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, heat.texture);
      gl.bindVertexArray(emptyArray);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      [heat, nextHeat] = [nextHeat, heat];
    }

    /** Adds the flames and their glow to the picture on the screen. */
    function draw(light) {
      if (!heat) return;
      const { handle, uniforms } = programs.picture;
      gl.disable(gl.DEPTH_TEST);
      gl.useProgram(handle);
      gl.uniform3fv(uniforms.uFlameOuter, light.flameOuter);
      gl.uniform3fv(uniforms.uFlameInner, light.flameInner);
      gl.bindTexture(gl.TEXTURE_2D, heat.texture);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_COLOR);
      gl.bindVertexArray(emptyArray);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.disable(gl.BLEND);
      gl.bindTexture(gl.TEXTURE_2D, null);
    }

    return { advance, draw };
  }

  /** The height of a capital letter as a part of the screen height. */
  function heightOnScreen(model, { tanHalfFov, distance }) {
    const scale = Math.hypot(model[0], model[1], model[2]);
    return scale / (2 * tanHalfFov * (distance - model[14]));
  }

  function createTarget(gl, width, height) {
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texStorage2D(gl.TEXTURE_2D, Math.floor(Math.log2(Math.max(width, height))) + 1, gl.RGBA8, width, height);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const framebuffer = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
    gl.clearColor(0, 0, 0, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    return { texture, framebuffer };
  }

  return { create };
})();

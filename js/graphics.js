"use strict";

/** WebGL steps that several drawing modules need. */
const Graphics = (() => {
  /** Returns the program and the places of its uniforms; throws when the shaders are invalid. */
  function createProgram(gl, { vertex, fragment }) {
    const handle = gl.createProgram();
    gl.attachShader(handle, compileShader(gl, gl.VERTEX_SHADER, vertex));
    gl.attachShader(handle, compileShader(gl, gl.FRAGMENT_SHADER, fragment));
    gl.linkProgram(handle);
    if (!gl.getProgramParameter(handle, gl.LINK_STATUS)) {
      throw new Error(`Shader link failed: ${gl.getProgramInfoLog(handle)}`);
    }
    const uniforms = {};
    const count = gl.getProgramParameter(handle, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < count; i++) {
      const { name } = gl.getActiveUniform(handle, i);
      uniforms[name] = gl.getUniformLocation(handle, name);
    }
    return { handle, uniforms };
  }

  function compileShader(gl, type, source) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      throw new Error(`Shader compile failed: ${gl.getShaderInfoLog(shader)}`);
    }
    return shader;
  }

  /** Draws a mesh from Renderer.uploadMesh with the program in use. */
  function drawMesh(gl, mesh, model, uniforms) {
    gl.uniformMatrix4fv(uniforms.uModel, false, model);
    gl.bindVertexArray(mesh.vertexArray);
    gl.drawArrays(gl.TRIANGLES, 0, mesh.vertexCount);
  }

  return { createProgram, drawMesh };
})();

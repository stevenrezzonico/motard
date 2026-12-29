// Sparks where the rear fender drags on the ground.
import { BLOCKS, UNIT, program } from './gl.js';
import { TAIL } from './physics.js';
import { heightAt } from './world.js';
import { Vector3 } from './math.js';

const { min, max, hypot } = Math;
const COUNT = 420, DOT = 32; // DOT: pixels across the glow's texture

const VS = `#version 300 es
precision highp float;${BLOCKS}
layout(location=0) in vec4 aSpark; // position, heat 1 to 0
uniform float uScale;
out vec3 vColor;
void main() {
  float heat = aSpark.w;
  vColor = heat * vec3(1.6, .9 * heat, .3 * heat * heat);
  gl_Position = uViewProj * vec4(aSpark.xyz, 1.);
  gl_PointSize = uScale / gl_Position.w; // w is the distance in front of the eye
}`;
// Not tone-mapped; sRGB on the way out.
const FS = `#version 300 es
precision mediump float;
uniform sampler2D uDot;
in vec3 vColor; out vec4 color;
void main() { color = vec4(max(vec3(0.), 1.055 * pow(vColor * texture(uDot, gl_PointCoord).r, vec3(1. / 2.4)) - .055), 1.); }`;

/** A round glow: white in the middle with a wide faint rim. A texture, because its mipmaps keep far sparks soft. */
function bindDot(gl) {
  const dot = Uint8Array.from({ length: DOT * DOT }, (_, i) => {
    const r = hypot(i % DOT + 0.5 - DOT / 2, (i / DOT | 0) + 0.5 - DOT / 2) / (DOT / 2);
    return 255 * (r < 0.4 ? min(1, 1.4 - r / 0.375) : max(0, (1 - r) / 1.8)) + 0.5;
  });
  gl.activeTexture(gl.TEXTURE0 + UNIT.uDot);
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, DOT, DOT, 0, gl.RED, gl.UNSIGNED_BYTE, dot);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
}

export function createSparks(gl) {
  const some = (k) => (Math.random() - 0.5) * 2 * k, data = new Float32Array(COUNT * 4), tip = new Vector3();
  const sparks = Array.from({ length: COUNT }, () => ({ p: new Vector3(), v: new Vector3(), life: 0, floor: 0 }));
  let next = 0, owed = 0, live = 0; // the live ones fill the front of `data`

  const { program: dots, at } = program(gl, VS, FS), vao = gl.createVertexArray(), buffer = gl.createBuffer();
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, data.byteLength, gl.DYNAMIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0);
  bindDot(gl);

  return {
    update(bike, dt) {
      const { pos, vel, U, F } = bike;
      owed = bike.scrape ? owed + min(1, hypot(vel.x, vel.z) / 8) * 1100 * dt : 0;
      if (owed >= 1) {
        tip.copy(pos).addScaledVector(U, TAIL.y).addScaledVector(F, TAIL.z);
        const floor = heightAt(tip.x, tip.z) + 0.01;
        for (; owed >= 1; owed--, next = (next + 1) % COUNT) {
          const s = sparks[next], carry = 0.15 + Math.random() * 0.6; // they leave slower than the bike, so they trail behind it
          s.p.set(tip.x + some(0.03), floor, tip.z + some(0.03)).addScaledVector(vel, -Math.random() * dt);
          s.v.set(vel.x * carry + some(1.6), 0.4 + Math.random() ** 2 * 3, vel.z * carry + some(1.6));
          s.life = 0.04 + Math.random() ** 3 * 0.65; s.floor = floor;
        }
      }
      live = 0;
      for (const s of sparks) {
        if ((s.life -= dt) <= 0) continue;
        s.v.y -= 9.8 * dt;
        s.p.addScaledVector(s.v, dt);
        if (s.p.y < s.floor) { s.p.y = s.floor; s.v.y *= -0.4; }
        const o = live++ * 4;
        data[o] = s.p.x; data[o + 1] = s.p.y; data[o + 2] = s.p.z; data[o + 3] = min(1, s.life * 5);
      }
    },
    /** Draws over the finished picture; needs the Frame block and the depth test as the main pass leaves them. */
    draw() {
      if (!live) return;
      gl.useProgram(dots);
      gl.bindVertexArray(vao);
      gl.uniform1f(at.uScale, 0.025 * gl.drawingBufferHeight); // half the height times 5 cm
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, data, 0, live * 4);
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.depthMask(false);
      gl.drawArrays(gl.POINTS, 0, live);
      gl.disable(gl.BLEND); gl.depthMask(true);
    },
  };
}

// The flock in 3D, drawn with WebGL. Drag or use the arrow keys to turn it.
import { Flock } from '../src/flockwork.js';
import { $, stage } from './stage.js';

const SIZE = [900, 460, 700];
const VERTEX = `
attribute vec3 place; attribute vec3 way; attribute vec2 corner;
uniform vec2 turn; uniform float aspect; uniform float time;
varying float near;
void main() {
  vec3 f = normalize(way);
  vec3 side = normalize(cross(f, vec3(0.0, 1.0, 0.001)));
  float flap = abs(corner.x) * sin(time * 0.012 + place.x * 0.05 + place.z * 0.03) * 7.0;
  vec3 p = place + side * corner.x * 11.0 + f * corner.y * 11.0 + cross(side, f) * flap;
  p -= vec3(${SIZE.map((s) => (s / 2).toFixed(1)).join(',')});
  p.y = -p.y;
  p.xz = mat2(cos(turn.x), sin(turn.x), -sin(turn.x), cos(turn.x)) * p.xz;
  p.yz = mat2(cos(turn.y), sin(turn.y), -sin(turn.y), cos(turn.y)) * p.yz;
  float depth = p.z + 1050.0;
  near = clamp((1500.0 - depth) / 900.0, 0.0, 1.0);
  gl_Position = vec4(p.x * 3.0 / aspect, p.y * 3.0, depth * 0.5, depth);
}`;
const FRAGMENT = `
precision mediump float; varying float near;
void main() { gl_FragColor = vec4(mix(vec3(0.33, 0.26, 0.52), vec3(1.0, 0.81, 0.6), near), 1.0); }`;
const WINGS = [[0, 1.3], [-1, -0.8], [0, -0.2], [0, 1.3], [0, -0.2], [1, -0.8]];

export function space() {
  const canvas = $('space-canvas');
  const gl = canvas.getContext('webgl', { antialias: true });
  if (!gl) {
    canvas.replaceWith('This part needs WebGL, which is turned off in this browser.');
    return;
  }
  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  gl.useProgram(program);
  gl.enable(gl.DEPTH_TEST);

  const flock = new Flock({ count: 1700, width: SIZE[0], height: SIZE[1], depth: SIZE[2], radius: 70, speed: 3.4, separation: 3.2, cohesion: 0.35 });
  for (let i = 0; i < 80; i += 1) flock.step();
  const values = new Float32Array(flock.count * WINGS.length * 8);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  [['place', 3, 0], ['way', 3, 12], ['corner', 2, 24]].forEach(([name, size, offset]) => {
    const at = gl.getAttribLocation(program, name);
    gl.enableVertexAttribArray(at);
    gl.vertexAttribPointer(at, size, gl.FLOAT, false, 32, offset);
  });

  const turn = [0.5, -0.32];
  let held = null;
  const scene = stage(canvas, (width, height, time) => {
    if (scene?.playing) {
      const phase = time / 3600;
      flock.lead(SIZE.map((size, a) => size * (0.5 + 0.3 * Math.sin(phase * (1 + a * 0.37) + a * 2))), 0.7);
      flock.step();
      if (!held) turn[0] += 0.0022;
    }
    let k = 0;
    for (let i = 0; i < flock.count; i += 1) {
      for (const corner of WINGS) {
        for (const list of [flock.position, flock.velocity]) for (const axis of list) values[k++] = axis[i];
        values[k++] = corner[0];
        values[k++] = corner[1];
      }
    }
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(0.09, 0.078, 0.196, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.uniform2fv(gl.getUniformLocation(program, 'turn'), turn);
    gl.uniform1f(gl.getUniformLocation(program, 'aspect'), width / height);
    gl.uniform1f(gl.getUniformLocation(program, 'time'), time);
    gl.bufferData(gl.ARRAY_BUFFER, values, gl.DYNAMIC_DRAW);
    gl.drawArrays(gl.TRIANGLES, 0, flock.count * WINGS.length);
  });

  const rotate = (dx, dy) => {
    turn[0] += dx * 0.006;
    turn[1] = Math.max(-1.3, Math.min(1.3, turn[1] - dy * 0.006));
    scene.redraw();
  };
  canvas.onpointerdown = (event) => {
    held = [event.clientX, event.clientY];
    canvas.setPointerCapture(event.pointerId);
  };
  canvas.onpointermove = (event) => {
    if (!held) return;
    rotate(event.clientX - held[0], event.clientY - held[1]);
    held = [event.clientX, event.clientY];
  };
  canvas.onpointerup = canvas.onpointercancel = () => {
    held = null;
  };
  canvas.onkeydown = (event) => {
    const way = { ArrowLeft: [-20, 0], ArrowRight: [20, 0], ArrowUp: [0, -20], ArrowDown: [0, 20] }[event.key];
    if (!way) return;
    event.preventDefault();
    rotate(...way);
  };
}

// Drawing helpers shared by all parts of the page.

export const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * Calls draw(width, height, time) for every frame while the canvas is on screen.
 * With reduced motion, it draws one frame and waits for play().
 */
export function stage(canvas, draw) {
  const state = { playing: !calm, visible: false, width: 0, height: 0 };
  let frame = 0;
  const tick = (time) => {
    frame = 0;
    if (state.width) draw(state.width, state.height, time);
    if (state.playing && state.visible) request();
  };
  const request = () => {
    frame ||= requestAnimationFrame(tick);
  };
  new ResizeObserver(([{ contentRect }]) => {
    const scale = Math.min(devicePixelRatio, 2);
    state.width = contentRect.width;
    state.height = contentRect.height;
    canvas.width = Math.round(state.width * scale);
    canvas.height = Math.round(state.height * scale);
    canvas.getContext('2d')?.setTransform(scale, 0, 0, scale, 0, 0);
    request();
  }).observe(canvas);
  new IntersectionObserver(([{ isIntersecting }]) => {
    state.visible = isIntersecting;
    if (isIntersecting) request();
  }).observe(canvas);
  return {
    redraw: request,
    get playing() {
      return state.playing;
    },
    play(on = true) {
      state.playing = on;
      request();
    },
  };
}

/** Draws birds as small wings that point where they fly. */
export function drawBirds(context, flock, { color = '#17122c', size = 4.6, only = null } = {}) {
  const [x, y] = flock.position;
  const [vx, vy] = flock.velocity;
  context.beginPath();
  for (let i = 0; i < flock.count; i += 1) {
    if (only && !only(i)) continue;
    const speed = Math.hypot(vx[i], vy[i]) || 1;
    const dx = (vx[i] / speed) * size;
    const dy = (vy[i] / speed) * size;
    context.moveTo(x[i] + dx * 1.3, y[i] + dy * 1.3);
    context.lineTo(x[i] - dx - dy * 0.95, y[i] - dy + dx * 0.95);
    context.lineTo(x[i] - dx * 0.35, y[i] - dy * 0.35);
    context.lineTo(x[i] - dx + dy * 0.95, y[i] - dy - dx * 0.95);
    context.closePath();
  }
  context.fillStyle = color;
  context.fill();
}

/** The pointer's place on a canvas, or null while it is elsewhere. */
export function pointer(canvas) {
  const state = { at: null };
  canvas.addEventListener('pointermove', (event) => {
    state.at = [event.offsetX, event.offsetY];
  });
  canvas.addEventListener('pointerleave', () => {
    state.at = null;
  });
  return state;
}

export const $ = (id) => document.getElementById(id);

export function element(name, properties = {}, ...children) {
  const node = Object.assign(document.createElement(name), properties);
  node.append(...children);
  return node;
}

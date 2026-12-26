// The opening: a large flock at dusk. The pointer is a hawk.
import { Flock } from '../src/flockwork.js';
import { $, drawBirds, pointer, stage } from './stage.js';

export function sky() {
  const canvas = $('sky');
  const context = canvas.getContext('2d');
  const hawk = pointer(canvas);
  let flock = null;
  let average = 0;
  let shown = 0;

  const scene = stage(canvas, (width, height, time) => {
    flock ??= new Flock({ count: width > 700 ? 1600 : 700, width, height: height * 0.8, radius: 30, separation: 1.7, cohesion: 0.9 });
    flock.set({ width, height: height * 0.8 });
    // The flock follows a slow figure, so it keeps folding into new shapes.
    const phase = time / 5200;
    flock.lead([width * (0.55 + 0.3 * Math.sin(phase)), height * (0.34 + 0.2 * Math.sin(phase * 2.3))], 1.5);
    const place = hawk.at ?? [width * (0.55 + 0.34 * Math.sin(phase * 1.7 + 2)), height * (0.35 + 0.26 * Math.cos(phase * 1.3))];
    flock.scare(place, hawk.at ? 120 : 80);

    const start = performance.now();
    flock.step();
    average = average * 0.95 + (performance.now() - start) * 0.05;

    context.clearRect(0, 0, width, height);
    drawBirds(context, flock, { size: 3.6 });
    if (hawk.at) {
      context.beginPath();
      context.arc(...hawk.at, 7, 0, Math.PI * 2);
      context.fillStyle = '#ffe3bd';
      context.fill();
    }
    if (time - shown > 400) {
      shown = time;
      $('sky-count').textContent = flock.count.toLocaleString('en');
      $('sky-time').textContent = average.toFixed(1);
    }
  });

  const button = $('sky-pause');
  const label = () => {
    button.textContent = scene.playing ? 'Pause' : 'Play';
  };
  button.onclick = () => {
    scene.play(!scene.playing);
    label();
  };
  label();
}

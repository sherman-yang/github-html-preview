// Measures both ways to find neighbors on the visitor's own computer.
import { Flock } from '../src/flockwork.js';
import { $ } from './stage.js';

const COUNTS = [250, 500, 1000, 2000, 3000, 4000];
const LANES = [['all', 'Check every pair', '#8a7fa8'], ['grid', 'Flockwork grid', '#c8472b']];
const BOX = { left: 58, right: 650, top: 24, bottom: 290 };
const pause = () => new Promise((resolve) => setTimeout(resolve, 30));

export function race() {
  const times = { all: [], grid: [] };
  draw(times);
  $('race-start').onclick = async ({ target }) => {
    target.disabled = true;
    for (const lane of Object.values(times)) lane.length = 0;
    for (const count of COUNTS) {
      $('race-result').textContent = `Racing with ${count.toLocaleString('en')} birds…`;
      for (const [search] of LANES) {
        times[search].push(measure(search, count));
        draw(times);
        await pause();
      }
    }
    const [slow, fast] = [times.all.at(-1), times.grid.at(-1)];
    $('race-result').textContent = `With 4,000 birds, the grid is ${(slow / fast).toFixed(1)} times as fast on this computer.`;
    target.textContent = 'Race again';
    target.disabled = false;
  };
}

/** Median time of one step in milliseconds. */
function measure(search, count) {
  const side = Math.sqrt(count) * 26; // the same crowd at every size
  const flock = new Flock({ count, search, width: side, height: side, radius: 30, cohesion: 0.2 });
  const steps = count > 1500 ? 5 : 11;
  flock.step();
  return Array.from({ length: steps }, () => {
    const start = performance.now();
    flock.step();
    return performance.now() - start;
  }).sort((a, b) => a - b)[Math.floor(steps / 2)];
}

function draw(times) {
  const highest = Math.max(20, ...times.all, ...times.grid);
  const step = [5, 10, 20, 50, 100, 200, 500].find((size) => highest / size <= 5) ?? 1000;
  const top = Math.ceil(highest / step) * step;
  const x = (count) => BOX.left + ((BOX.right - BOX.left) * count) / COUNTS.at(-1);
  const y = (time) => BOX.bottom - ((BOX.bottom - BOX.top) * time) / top;
  const parts = [];
  for (let time = 0; time <= top; time += step) {
    parts.push(`<path d="M${BOX.left} ${y(time)}H${BOX.right}" stroke="#e2d3c1"/><text x="${BOX.left - 10}" y="${y(time) + 5}" text-anchor="end" fill="#5f5877">${time} ms</text>`);
  }
  for (const count of COUNTS.slice(2)) parts.push(`<text x="${x(count)}" y="${BOX.bottom + 26}" text-anchor="middle" fill="#5f5877">${count.toLocaleString('en')} birds</text>`);
  for (const [search, name, color] of LANES) {
    const points = times[search].map((time, i) => [x(COUNTS[i]), y(time)]);
    if (!points.length) continue;
    parts.push(`<path d="M${points.map((point) => point.join(' ')).join('L')}" fill="none" stroke="${color}" stroke-width="4" stroke-linejoin="round" stroke-linecap="round"/>`);
    for (const [px, py] of points) parts.push(`<circle cx="${px}" cy="${py}" r="5" fill="${color}"/>`);
    const [px, py] = points.at(-1);
    parts.push(`<text x="${px + 14}" y="${py + 5}" fill="${color}" font-weight="600">${name}, ${times[search].at(-1).toFixed(1)} ms</text>`);
  }
  $('race-chart').innerHTML = parts.join('');
}

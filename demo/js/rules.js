// One bird under the magnifying glass: its neighbors and the three rules.
import { Flock } from '../src/flockwork.js';
import { $, drawBirds, element, stage } from './stage.js';

const STEPS = [
  ['Look around', '#ffd9a0', (seen) => `This bird sees ${seen} ${seen === 1 ? 'neighbor' : 'neighbors'} inside the circle. It knows nothing about the rest of the flock.`],
  ['Keep a distance', '#ff7a59', () => 'Neighbors that are too close push it away. The closer they are, the harder they push.'],
  ['Fly the same way', '#7fe0d0', () => 'It turns toward the average direction of its neighbors.'],
  ['Stay together', '#c3a6ff', () => 'It drifts toward the middle of the neighbors it can see.'],
  ['Add it up', '#ffffff', () => 'The sum of the three rules is the next move. Every bird does this at the same time, and a flock appears.'],
];
const RULES = ['separation', 'alignment', 'cohesion'];

export function rules() {
  const canvas = $('rules-canvas');
  const context = canvas.getContext('2d');
  let flock = null;
  let bird = -1;
  let step = 0;
  let flying = false;

  const arrow = ([x, y], [dx, dy], color, width = 4) => {
    const length = Math.hypot(dx, dy);
    if (length < 1) return;
    const scale = Math.min(Math.max(length, 26), 120) / length;
    const [tx, ty] = [x + dx * scale, y + dy * scale];
    const angle = Math.atan2(dy, dx);
    context.strokeStyle = color;
    context.lineWidth = width;
    context.lineCap = 'round';
    context.beginPath();
    context.moveTo(x, y);
    context.lineTo(tx, ty);
    for (const side of [2.6, -2.6]) {
      context.moveTo(tx, ty);
      context.lineTo(tx + Math.cos(angle + side) * 11, ty + Math.sin(angle + side) * 11);
    }
    context.stroke();
  };

  const scene = stage(canvas, (width, height) => {
    if (!flock) {
      flock = new Flock({ count: 90, width, height, radius: 92, speed: 1.6, separation: 3.4, cohesion: 0.3, seed: 21 });
      flock.lead([width / 2, height / 2], 0.4);
      for (let i = 0; i < 160; i += 1) flock.step();
      bird = middleBird(width, height);
    }
    flock.set({ width, height });
    if (flying) flock.step();
    draw(width, height);
  });

  /** A bird near the middle that has some neighbors. */
  const middleBird = (width, height) => {
    const [x, y] = flock.position;
    const distance = (i) => Math.hypot(x[i] - width / 2, y[i] - height / 2);
    const birds = [...x.keys()].sort((a, b) => distance(a) - distance(b));
    return birds.find((i) => flock.neighbors(i).length >= 5) ?? birds[0];
  };

  const draw = (width, height) => {
    const at = [flock.position[0][bird], flock.position[1][bird]];
    const neighbors = new Set(flock.neighbors(bird));
    context.clearRect(0, 0, width, height);
    context.beginPath();
    context.arc(...at, flock.options.radius, 0, Math.PI * 2);
    context.fillStyle = 'rgba(255, 217, 160, .22)';
    context.fill();
    context.strokeStyle = 'rgba(255, 236, 205, .85)';
    context.lineWidth = 1.5;
    context.stroke();
    context.beginPath();
    for (const j of neighbors) {
      context.moveTo(...at);
      context.lineTo(flock.position[0][j], flock.position[1][j]);
    }
    context.strokeStyle = 'rgba(255, 236, 205, .35)';
    context.stroke();
    drawBirds(context, flock, { size: 8, color: 'rgba(23, 18, 44, .5)', only: (i) => i !== bird && !neighbors.has(i) });
    drawBirds(context, flock, { size: 9, color: '#17122c', only: (i) => neighbors.has(i) });
    drawBirds(context, flock, { size: 13, color: '#ffe3bd', only: (i) => i === bird });
    const asked = flock.rules(bird);
    const vector = (rule) => asked[rule].map((value) => value * flock.options[rule] * 420);
    RULES.forEach((rule, k) => {
      if (step === k + 1 || step === 4) arrow(at, vector(rule), STEPS[k + 1][1], step === 4 ? 3 : 5);
    });
    if (step === 4) arrow(at, RULES.map(vector).reduce((sum, v) => sum.map((value, a) => value + v[a])), STEPS[4][1], 6);
    $('step-text').textContent = STEPS[step][2](neighbors.size);
  };

  const show = (next) => {
    step = next;
    [...$('steps').children].forEach((item, i) => {
      if (i === step) item.firstChild.setAttribute('aria-current', 'step');
      else item.firstChild.removeAttribute('aria-current');
    });
    $('step-next').textContent = step === STEPS.length - 1 ? 'Start again' : 'Next rule';
    scene.redraw();
  };
  STEPS.forEach(([name, color], i) => {
    const button = element('button', { type: 'button', textContent: name, onclick: () => show(i) });
    button.style.setProperty('--dot', color);
    $('steps').append(element('li', {}, button));
  });
  $('step-next').onclick = () => show((step + 1) % STEPS.length);
  $('step-play').onclick = ({ target }) => {
    flying = !flying;
    target.textContent = flying ? 'Hold still' : 'Let them fly';
    scene.play();
  };
  canvas.onclick = (event) => {
    const [x, y] = flock.position;
    const distance = (i) => Math.hypot(x[i] - event.offsetX, y[i] - event.offsetY);
    bird = [...x.keys()].reduce((best, i) => (distance(i) < distance(best) ? i : best), 0);
    scene.redraw();
  };
  show(0);
}

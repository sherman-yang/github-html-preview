// Sliders that change a flying flock, and the code that would do the same.
import { Flock } from '../src/flockwork.js';
import { $, drawBirds, element, pointer, stage } from './stage.js';

const SLIDERS = [
  ['count', 'Birds', 50, 2000, 50],
  ['separation', 'Keep a distance', 0, 4, 0.1],
  ['alignment', 'Fly the same way', 0, 3, 0.1],
  ['cohesion', 'Stay together', 0, 3, 0.1],
  ['speed', 'Speed', 0.6, 6, 0.1],
  ['radius', 'How far they see', 14, 70, 1],
];
const PRESETS = {
  Starlings: { count: 900, separation: 1.5, alignment: 1, cohesion: 1, speed: 2.4, radius: 34 },
  Fish: { count: 600, separation: 2.2, alignment: 2.4, cohesion: 1.6, speed: 1.4, radius: 46 },
  Bees: { count: 500, separation: 2.6, alignment: 0, cohesion: 2.6, speed: 4.2, radius: 60 },
  Loners: { count: 300, separation: 4, alignment: 0.2, cohesion: 0, speed: 2, radius: 40 },
};

export function playground() {
  const canvas = $('lab-canvas');
  const context = canvas.getContext('2d');
  const hawk = pointer(canvas);
  const values = { ...PRESETS.Starlings };
  const inputs = {};
  let flock = null;

  const scene = stage(canvas, (width, height) => {
    flock ??= new Flock({ ...values, width, height });
    flock.set({ ...values, width, height });
    if (hawk.at) flock.scare(hawk.at, 80);
    flock.step();
    context.clearRect(0, 0, width, height);
    drawBirds(context, flock);
  });

  const showCode = (changed) => {
    const line = (name) => {
      const text = `  ${name}: ${values[name]},`;
      return changed === name ? element('mark', { textContent: text }) : text;
    };
    const lines = SLIDERS.flatMap(([name]) => [line(name), '\n']);
    $('lab-code').replaceChildren(
      element('b', { textContent: 'import' }), " { Flock } from './src/flockwork.js';\n\n",
      element('b', { textContent: 'const' }), ' flock = ', element('b', { textContent: 'new' }), ' Flock({\n', ...lines, '});\nflock.step(); // once per frame',
    );
  };
  const update = (changed) => {
    for (const [name] of SLIDERS) {
      inputs[name].value = values[name];
      inputs[name].output.textContent = values[name];
    }
    for (const button of $('presets').children) {
      const preset = PRESETS[button.textContent];
      button.setAttribute('aria-pressed', String(SLIDERS.every(([name]) => preset[name] === values[name])));
    }
    showCode(changed);
    scene.redraw();
  };

  for (const [name, label, min, max, step] of SLIDERS) {
    const output = element('output');
    const input = element('input', { type: 'range', min, max, step, id: `set-${name}`, output });
    input.oninput = () => {
      values[name] = Number(input.value);
      update(name);
    };
    inputs[name] = input;
    $('sliders').append(element('div', { className: 'slider' }, element('label', { htmlFor: input.id, textContent: label }), output, input));
  }
  for (const [name, preset] of Object.entries(PRESETS)) {
    const button = element('button', { type: 'button', textContent: name });
    button.onclick = () => {
      Object.assign(values, preset);
      update();
    };
    $('presets').append(button);
  }
  $('copy').onclick = ({ target }) => {
    getSelection().selectAllChildren($('lab-code'));
    target.textContent = document.execCommand('copy') ? 'Copied' : 'Selected';
    setTimeout(() => {
      target.textContent = 'Copy';
    }, 1500);
  };
  update();
}

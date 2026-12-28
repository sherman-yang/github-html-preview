import { covered, load, make } from './tools.js';

const $ = (id) => document.getElementById(id);
const [{ tests, runs }, { files }] = await Promise.all([load('results'), load('coverage')]);
const RESULTS = ['passed', 'failed', 'skipped'];
const COLUMNS = [['name', 'Test'], ['suite', 'Suite'], ['result', 'Result'], ['ms', 'Time']];
const count = (result) => tests.filter((test) => test.result === result).length;
const open = new Set();
let filter = 'all';
let sort = { by: 'ms', down: true };

for (const [value, label, name] of [...RESULTS.map((result) => [count(result), result, result]), [`${covered(files)}%`, 'lines covered']]) {
  const card = make('div');
  card.append(make('b', value, name), make('span', label));
  $('cards').append(card);
}

const latest = () => { $('run').value = `Latest: ${runs.at(-1)} s`; };
runs.forEach((seconds, index) => {
  const bar = make('i');
  bar.style.height = `${(seconds / Math.max(...runs)) * 100}%`;
  bar.onmouseenter = () => { $('run').value = `Run ${index + 1}: ${seconds} s`; };
  bar.onmouseleave = latest;
  $('chart').append(bar);
});
latest();

for (const name of ['all', ...RESULTS]) {
  const button = make('button', name[0].toUpperCase() + name.slice(1));
  button.dataset.filter = name;
  button.onclick = () => { filter = name; show(); };
  $('filters').append(button);
}
$('search').oninput = show;

function details({ message, expected, received, at }) {
  const row = make('tr', '', 'failure');
  const cell = make('td');
  cell.colSpan = COLUMNS.length;
  const values = make('pre');
  values.append(make('span', `+ expected  ${expected}\n`, 'passed'), make('span', `- received  ${received}`, 'failed'));
  cell.append(make('p', message), values, make('small', at));
  row.append(cell);
  return row;
}

function rowsOf(test) {
  const row = make('tr');
  const name = make('td');
  if (test.failure) {
    const button = make('button', `${open.has(test) ? '▾' : '▸'} ${test.name}`);
    button.setAttribute('aria-expanded', String(open.has(test)));
    button.onclick = () => { if (!open.delete(test)) open.add(test); show(); };
    name.append(button);
  } else name.textContent = test.name;
  row.append(name, make('td', test.suite), make('td', test.result, test.result), make('td', test.result === 'skipped' ? '–' : `${test.ms} ms`));
  return open.has(test) ? [row, details(test.failure)] : [row];
}

function show() {
  const words = $('search').value.trim().toLowerCase();
  const { by, down } = sort;
  const shown = tests
    .filter((test) => (filter === 'all' || test.result === filter) && `${test.name} ${test.suite}`.toLowerCase().includes(words))
    .sort((a, b) => (a[by] < b[by] ? -1 : Number(a[by] > b[by])) * (down ? -1 : 1));
  $('rows').replaceChildren(...shown.flatMap(rowsOf));
  $('none').hidden = shown.length > 0;
  $('head').replaceChildren(...COLUMNS.map(([key, title]) => {
    const cell = make('th');
    const button = make('button', key === by ? `${title} ${down ? '▼' : '▲'}` : title);
    button.onclick = () => { sort = { by: key, down: key === by ? !down : key === 'ms' }; show(); };
    cell.append(button);
    return cell;
  }));
  for (const button of $('filters').children) button.setAttribute('aria-pressed', String(button.dataset.filter === filter));
}
show();

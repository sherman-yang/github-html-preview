import { covered, isCode, load, make } from './tools.js';

const { files } = await load('coverage');
const list = document.getElementById('files');

function show(file) {
  document.getElementById('path').textContent = file.path;
  document.getElementById('lines').replaceChildren(...file.lines.map((line, index) => (
    make('li', line, file.missed.includes(index + 1) ? 'missed' : isCode(line) ? '' : 'plain')
  )));
  for (const button of list.children) button.setAttribute('aria-pressed', String(button.dataset.path === file.path));
}

for (const file of files) {
  const percent = `${covered([file])}%`;
  const button = make('button');
  const bar = make('span', '', 'bar');
  const fill = make('i');
  fill.style.width = percent;
  bar.append(fill);
  button.dataset.path = file.path;
  button.append(make('span', file.path), bar, make('span', percent));
  button.onclick = () => show(file);
  list.append(button);
}
show(files.find((file) => file.path === 'src/checkout.js'));

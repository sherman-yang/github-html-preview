// The API reference: searched and filtered while you type.
import { $, element } from './stage.js';

const KINDS = { all: 'Everything', option: 'Options', method: 'Methods', data: 'Data' };
const entries = await (await fetch('data/api.json')).json();
let kind = 'all';

/** The text with every match marked. */
function marked(text, words) {
  if (!words.length) return [text];
  const pattern = new RegExp(`(${words.map((word) => word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})`, 'gi');
  return text.split(pattern).map((part, i) => (i % 2 ? element('mark', { textContent: part }) : part));
}

function show() {
  const words = $('query').value.trim().split(/\s+/).filter(Boolean);
  const found = entries.filter((entry) => {
    const text = `${entry.name} ${entry.text} ${entry.example}`.toLowerCase();
    return (kind === 'all' || entry.kind === kind) && words.every((word) => text.includes(word.toLowerCase()));
  });
  $('count').textContent = found.length ? `${found.length} of ${entries.length}` : 'Nothing found. Try a shorter word.';
  $('entries').replaceChildren(...found.map((entry) => element('section', { className: 'entry' },
    element('h2', {}, ...marked(entry.name, words)),
    element('span', { className: 'type', textContent: 'default' in entry ? `${entry.type}, default ${entry.default}` : entry.type }),
    element('p', {}, ...marked(entry.text, words)),
    element('pre', {}, element('code', {}, ...marked(entry.example, words))))));
  for (const button of $('kinds').children) button.setAttribute('aria-pressed', String(button.value === kind));
}

for (const [value, label] of Object.entries(KINDS)) {
  const button = element('button', { type: 'button', value, textContent: label });
  button.onclick = () => {
    kind = value;
    show();
  };
  $('kinds').append(button);
}
$('query').oninput = show;
show();

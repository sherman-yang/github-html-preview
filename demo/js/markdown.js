// Shows the project's README.md the way GitHub does, for comparison.
import { $, element } from './stage.js';

const MISSING = [
  ['The live flock that flees from your pointer', '.hero'],
  ['Sliders that change the flock and the code', '#playground'],
  ['A bird you can click to see its three rules', '#rules'],
  ['A race measured on your own computer', '#speed'],
  ['The 3D view you can turn', '#space'],
  ['The API search', 'api.html'],
];

export function markdown() {
  const show = async (asMarkdown) => {
    if (asMarkdown && !$('readme').hasChildNodes()) $('readme').innerHTML = render(await (await fetch('README.md')).text());
    $('page').hidden = asMarkdown;
    $('markdown').hidden = !asMarkdown;
    $('as-page').setAttribute('aria-pressed', String(!asMarkdown));
    $('as-markdown').setAttribute('aria-pressed', String(asMarkdown));
    scrollTo({ top: 0, behavior: 'instant' });
  };
  $('as-page').onclick = $('back').onclick = () => show(false);
  $('as-markdown').onclick = () => show(true);
  for (const [text, target] of MISSING) {
    const button = element('button', { type: 'button', textContent: text });
    button.onclick = async () => {
      if (target.endsWith('.html')) return location.assign('api.html');
      await show(false);
      document.querySelector(target).scrollIntoView();
    };
    $('missing').append(element('li', {}, button));
  }
}

/** Only the parts of Markdown that README.md uses. */
function render(source) {
  const inline = (text) => text
    .replace(/&/g, '&amp;').replace(/</g, '&lt;')
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2">$1</a>');
  const cells = (row, tag) => `<tr>${row.split('|').slice(1, -1).map((cell) => `<${tag}>${inline(cell.trim())}</${tag}>`).join('')}</tr>`;
  return source.trim().split(/\n\n(?![^`]*\n```(?:\n|$))/).map((block) => {
    const heading = /^(#+) (.*)/.exec(block);
    if (heading) return `<h${heading[1].length}>${inline(heading[2])}</h${heading[1].length}>`;
    if (block.startsWith('```')) return `<pre><code>${inline(block.split('\n').slice(1, -1).join('\n'))}</code></pre>`;
    if (block.startsWith('> ')) return `<blockquote>${inline(block.slice(2))}</blockquote>`;
    if (block.startsWith('|')) {
      const [head, , ...rows] = block.split('\n');
      return `<table>${cells(head, 'th')}${rows.map((row) => cells(row, 'td')).join('')}</table>`;
    }
    return `<p>${inline(block)}</p>`;
  }).join('');
}

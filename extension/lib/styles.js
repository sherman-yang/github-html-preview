// Embeds the files a style sheet refers to.

import { typeOf } from './address.js';
import { toDataUrl } from './sources.js';

const URL_VALUE = /url\(\s*(?:"([^"]*)"|'([^']*)'|([^)\s'"]*))\s*\)/gi;
const IMPORT = /@import\s+(?:url\(\s*(?:"([^"]*)"|'([^']*)'|([^)\s'"]*))\s*\)|"([^"]*)"|'([^']*)')/gi;
const FONT_FACE = /@font-face\s*\{[^}]*\}/gi;
// Comments, and the texts and addresses in which the same characters are not a comment.
const COMMENT_OR_TEXT = /\/\*[\s\S]*?\*\/|"[^"\\\n]*(?:\\[\s\S][^"\\\n]*)*"|'[^'\\\n]*(?:\\[\s\S][^'\\\n]*)*'|url\([^)"']*\)/gi;
const FONT_FORMATS = ['woff2', 'woff', 'truetype', 'opentype'];

/**
 * Returns the style sheet with every allowed file embedded.
 *   load(ref, base, use)  downloads a file; `use` is 'style', 'font' or 'image'.
 *                         Returns { bytes, type, base } or null if it is unavailable.
 *   characters            the characters on the page; fonts for others are skipped
 */
export async function embedStyles(css, base, load, characters, chain = []) {
  const clean = css.replace(COMMENT_OR_TEXT, (match) => (match.startsWith('/*') ? '' : match));
  const withImports = await replaceAsync(clean, IMPORT, async (match, ...refs) => {
    const file = await load(firstText(refs), base, 'style');
    // A style sheet that imports itself, directly or not, is included only once.
    if (!file || chain.includes(file.base)) return '@import url("data:text/css,")';
    const text = new TextDecoder().decode(file.bytes);
    const nested = await embedStyles(text, file.base, load, characters, [...chain, file.base]);
    return `@import url("${toDataUrl(nested, 'text/css')}")`;
  });
  const withFonts = await replaceAsync(withImports, FONT_FACE, (rule) => embedFont(rule, base, load, characters));
  return replaceAsync(withFonts, URL_VALUE, async (match, ...refs) => {
    const ref = firstText(refs);
    if (!ref || /^(data:|blob:|#)/i.test(ref)) return match;
    const file = await load(ref, base, 'image');
    return file ? `url("${toDataUrl(file.bytes, file.type)}")` : match;
  });
}

/** Embeds one file per font: the best format that is available. */
async function embedFont(rule, base, load, characters) {
  if (!coversAny(rule, characters)) return '';
  const sources = [...rule.matchAll(new RegExp(`${URL_VALUE.source}(?:\\s*format\\(\\s*["']?([\\w-]+))?`, 'gi'))]
    .map((match) => {
      const ref = firstText(match.slice(1, 4));
      return { ref, rank: fontRank(ref, match[4]) };
    })
    .filter((source) => source.ref && source.rank >= 0)
    .sort((a, b) => a.rank - b.rank);
  if (!sources.length || sources.some(({ ref }) => /^data:/i.test(ref))) return rule;
  for (const { ref } of sources) {
    const file = await load(ref, base, 'font');
    if (file) {
      const local = [...rule.matchAll(/local\([^)]*\)/gi)].map((match) => `${match[0]}, `).join('');
      const others = rule.replace(/(?<=[{;]\s*)src\s*:[^;}]*;?/gi, '').replace(/\}\s*$/, '');
      return `${others};src:${local}url("${toDataUrl(file.bytes, file.type)}")}`;
    }
  }
  return rule;
}

function fontRank(ref, format) {
  const known = { ttf: 'truetype', otf: 'opentype' };
  const extension = typeOf(ref).startsWith('font/') ? typeOf(ref).slice(5) : '';
  const name = (format ?? known[extension] ?? extension).toLowerCase().replace(/-variations$/, '');
  return FONT_FORMATS.indexOf(name);
}

/** Large fonts are split by `unicode-range`; only the parts the page uses are needed. */
function coversAny(rule, characters) {
  const range = /unicode-range\s*:\s*([^;}]+)/i.exec(rule)?.[1];
  if (!range) return true;
  const spans = [...range.matchAll(/U\+([0-9a-f?]+)(?:-([0-9a-f]+))?/gi)].map(([, from, to]) => [
    parseInt(from.replace(/\?/g, '0'), 16),
    parseInt(to ?? from.replace(/\?/g, 'f'), 16),
  ]);
  for (const code of characters) {
    if (spans.some(([from, to]) => code >= from && code <= to)) return true;
  }
  return false;
}

const firstText = (values) => values.slice(0, 5).find((value) => typeof value === 'string') ?? '';

export async function replaceAsync(text, pattern, replacer) {
  const matches = [...text.matchAll(pattern)];
  const parts = await Promise.all(matches.map((match) => replacer(...match)));
  let result = '';
  let position = 0;
  matches.forEach((match, i) => {
    result += text.slice(position, match.index) + parts[i];
    position = match.index + match[0].length;
  });
  return result + text.slice(position);
}

// Embeds the files a style sheet refers to.

import { typeOf } from './address.js';

const URL_VALUE = /url\(\s*(?:"([^"]*)"|'([^']*)'|([^)\s'"]*))\s*\)/gi;
const IMPORT = /@import\s+(?:url\(\s*(?:"([^"]*)"|'([^']*)'|([^)\s'"]*))\s*\)|"([^"]*)"|'([^']*)')/gi;
const FONT_FACE = /@font-face\s*\{[^}]*\}/gi;
// Comments, and the texts and addresses in which the same characters are not a comment.
const COMMENT_OR_TEXT = /\/\*[\s\S]*?\*\/|"[^"\\\n]*(?:\\[\s\S][^"\\\n]*)*"|'[^'\\\n]*(?:\\[\s\S][^'\\\n]*)*'|url\([^)"']*\)/gi;
const FONT_FORMATS = ['woff2', 'woff', 'truetype', 'opentype'];
const MAX_IMPORT_DEPTH = 10;
const MAX_FONT_PARTS = 12; // enough for European scripts; Chinese or Japanese fonts have about 100

/**
 * Returns the style sheet with every allowed file embedded.
 * `page` connects it to the page being built:
 *   load(ref, base, use)  downloads a file; `use` is 'style', 'font' or 'image'.
 *                         Returns { bytes, type, base } or null if it is unavailable.
 *   embed(content, type)  turns a file into an address, within the size limit
 *   isOutside(ref, base)  whether an address is on another site
 *   characters            the characters on the page; the repository's fonts for others are skipped
 *   sheets                a Map of the imported style sheets that are finished
 *   cuts                  how many imports were left out because of a cycle or the depth
 */
export async function embedStyles(css, base, page, chain = []) {
  const clean = css.replace(COMMENT_OR_TEXT, (match) => (match.startsWith('/*') ? '' : match));
  const withImports = await embedImports(clean, base, page, chain);
  const parts = countFontParts(withImports);
  const withFonts = await replaceAsync(withImports, FONT_FACE, (rule) => embedFont(rule, base, page, parts));
  return replaceAsync(withFonts, URL_VALUE, async (match, ...refs) => {
    const ref = firstText(refs);
    if (!ref || /^(data:|blob:|#)/i.test(ref)) return match;
    const file = await page.load(ref, base, 'image');
    return file ? `url("${page.embed(file.bytes, file.type)}")` : match;
  });
}

/**
 * Embeds imported style sheets, one after another: a sheet that is imported many
 * times is then processed only once. Their downloads still run side by side.
 */
async function embedImports(css, base, page, chain) {
  const files = [...css.matchAll(IMPORT)].map(([, ...refs]) =>
    chain.length < MAX_IMPORT_DEPTH ? page.load(firstText(refs), base, 'style') : null);
  const imports = [];
  for (const download of files) {
    const file = await download;
    // A style sheet that imports itself, directly or not, is included only once.
    if (!file || chain.includes(file.base)) {
      page.cuts += 1;
      imports.push('@import url("data:text/css,")');
      continue;
    }
    let sheet = page.sheets.get(file.base);
    if (sheet === undefined) {
      const { cuts } = page;
      sheet = await embedStyles(new TextDecoder().decode(file.bytes), file.base, page, [...chain, file.base]);
      // A sheet with something left out is right only in this place.
      if (page.cuts === cuts) page.sheets.set(file.base, sheet);
    }
    imports.push(`@import url("${page.embed(sheet, 'text/css')}")`);
  }
  return css.replace(IMPORT, () => imports.shift());
}

/**
 * Embeds one file per font: the best format that is available.
 *
 * What another site is asked for must not depend on the page or the repository,
 * or the request would tell that site something about them. So its fonts are chosen
 * without looking at the characters on the page, and they never stand in for a
 * missing file of the repository.
 */
async function embedFont(rule, base, page, parts) {
  const sources = [...rule.matchAll(new RegExp(`${URL_VALUE.source}(?:\\s*format\\(\\s*["']?([\\w-]+))?`, 'gi'))]
    .map((match) => {
      const ref = firstText(match.slice(1, 4));
      return { ref, rank: fontRank(ref, match[4]) };
    })
    .filter((source) => source.ref && source.rank >= 0)
    .sort((a, b) => a.rank - b.rank);
  const outside = sources.length > 0 && page.isOutside(sources[0].ref, base);
  if (outside ? parts.get(familyOf(rule)).size > MAX_FONT_PARTS && !coversAny(rule, LATIN) : !coversAny(rule, page.characters)) return '';
  if (!sources.length || sources.some(({ ref }) => /^data:/i.test(ref))) return rule;
  const usable = [...rule.matchAll(/local\([^)]*\)/gi)].map(([local]) => local);
  for (const { ref } of sources) {
    if (page.isOutside(ref, base) !== outside) continue;
    const file = await page.load(ref, base, 'font');
    if (file) {
      usable.push(`url("${page.embed(file.bytes, file.type)}")`);
      break;
    }
  }
  if (!usable.length) return '';
  const others = rule.replace(/(?<=[{;]\s*)src\s*:[^;}]*;?/gi, '').replace(/\}\s*$/, '');
  return `${others};src:${usable.join(', ')}}`;
}

function fontRank(ref, format) {
  const known = { ttf: 'truetype', otf: 'opentype' };
  const extension = typeOf(ref).startsWith('font/') ? typeOf(ref).slice(5) : '';
  const name = (format ?? known[extension] ?? extension).toLowerCase().replace(/-variations$/, '');
  return FONT_FORMATS.indexOf(name);
}

const LATIN = [...'Aa'].map((letter) => letter.codePointAt(0));
const rangeOf = (rule) => /unicode-range\s*:\s*([^;}]+)/i.exec(rule)?.[1];
const familyOf = (rule) => (/font-family\s*:\s*([^;}]+)/i.exec(rule)?.[1] ?? '').replace(/["']/g, '').trim().toLowerCase();

/** Large fonts are split by `unicode-range`. Returns the ranges of each font family. */
function countFontParts(css) {
  const parts = new Map();
  for (const [rule] of css.matchAll(FONT_FACE)) {
    const family = familyOf(rule);
    if (!parts.has(family)) parts.set(family, new Set());
    parts.get(family).add(rangeOf(rule));
  }
  return parts;
}

function coversAny(rule, characters) {
  const range = rangeOf(rule);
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

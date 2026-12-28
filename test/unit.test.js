import { readFileSync, readdirSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { resolveAddress, typeOf } from '../extension/lib/address.js';
import { analyzeScript, applyEdits, quote } from '../extension/lib/scripts.js';
import { parseSite, siteAllowed } from '../extension/lib/settings.js';
import { toDataUrl } from '../extension/lib/sources.js';
import { embedStyles } from '../extension/lib/styles.js';

const repo = { owner: 'Own', name: 'Repo', commit: 'c'.repeat(40), ref: 'feat/x' };
const base = 'https://repo.invalid/docs/page.html';
const resolve = (ref) => {
  const { kind, path, url } = resolveAddress(ref, base, repo);
  return [kind, path ?? url];
};

test('addresses', () => {
  assert.deepEqual(resolve('a.js?v=1'), ['repo', 'docs/a.js']);
  assert.deepEqual(resolve('/a.js'), ['repo', 'a.js']);
  assert.deepEqual(resolve('../../../a%20b.js'), ['repo', 'a b.js']);
  assert.deepEqual(resolve('https://github.com/own/repo/blob/feat/x/a.js'), ['repo', 'a.js']);
  assert.deepEqual(resolve(`https://raw.githubusercontent.com/Own/Repo/${repo.commit}/a.js`), ['repo', 'a.js']);
  assert.deepEqual(resolve('https://raw.githubusercontent.com/Own/Repo/refs/heads/feat/x/a.js'), ['repo', 'a.js']);
  assert.equal(resolve('https://github.com/own/repo/blob/main/a.js')[0], 'site');
  assert.equal(resolve('https://github.com/own/other/blob/feat/x/a.js')[0], 'site');
  assert.equal(resolve('//cdn.example/a.js')[0], 'site');
  for (const bad of ['http://x.example/a.js', '..%2f..%2fx', 'a%5C..%5Cb', 'mailto:a@b.c', 'https://user:pw@x.example/', '%ff', 'https://']) {
    assert.equal(resolve(bad)[0], 'other', bad);
  }
  for (const inline of ['', 'data:,x', 'blob:null/1', 'about:blank']) assert.equal(resolve(inline)[0], 'inline');
  assert.equal(typeOf('a/b.JS?x'), 'text/javascript');
});

test('scripts: what they load', () => {
  const read = (code, isModule = false) => {
    const found = analyzeScript(code, isModule);
    return [...found.scripts, ...found.styles, ...found.imports.map((i) => `import ${i.value}`), ...found.computed.map(() => 'computed')];
  };
  assert.deepEqual(read('var s=document.createElement("script");s.src="https://a.example/x"'), ['https://a.example/x']);
  assert.deepEqual(read('const b="lib/";s.src=b+"x.js"'), ['lib/x.js']);
  assert.deepEqual(read('const v=3;s.src=`lib/${"x"}.js`'), ['lib/x.js']);
  assert.deepEqual(read('s.src=("https:"==location.protocol?"https://a.example":"http://a.example")+"/ga.js"'), ['https://a.example/ga.js']);
  assert.deepEqual(read('$.getScript("p.js"); loadScripts(["a.js","b.js"])'), ['a.js', 'b.js', 'p.js'].sort().reverse().reverse(), 'loaders');
  assert.deepEqual(read('new Worker("w.js"); l.href="t.css"').sort(), ['t.css', 'w.js']);
  assert.deepEqual(read('img.src="https://a.example/pixel.gif"; a.href="page.html"; log("x.js")'), []);
  assert.deepEqual(read('let u="a.js";u="b.js";s.src=u'), []);
  assert.deepEqual(read('function f(u){s.src=u} var u="a.js"'), []);
  assert.deepEqual(read('import "./a.js"; export * from "./b.js"; import("./c.js"); import(x)', true).sort(), ['computed', 'import ./a.js', 'import ./b.js', 'import ./c.js']);
  assert.throws(() => read('function ('));
  assert.doesNotThrow(() => read(`x = ${'['.repeat(400)}1${']'.repeat(400)}`));
});

test('scripts: rewriting', () => {
  assert.equal(applyEdits('abcdef', [{ start: 4, end: 5, text: 'X' }, { start: 0, end: 1, text: '' }]), 'bcdXf');
  assert.equal(quote('</script>\u2028'), '"\\u003c/script>\\u2028"');
});

test('settings', () => {
  assert.equal(parseSite(' https://CDN.Example.com/a '), 'cdn.example.com');
  for (const bad of ['', 'localhost', 'http://a.example', 'a b.example', '*.example.com', 'a.example:8080']) assert.equal(parseSite(bad), null, bad);
  const on = { libraries: true, sites: [] };
  assert.equal(siteAllowed('a.example', on), true);
  assert.equal(siteAllowed('b.a.example', { ...on, sites: ['a.example'] }), false);
  assert.equal(siteAllowed('a.example', { libraries: false, sites: ['a.example'] }), false);
});

test('styles: only what is needed is loaded', async () => {
  const asked = [];
  const load = async (ref, from, use) => {
    asked.push(`${use} ${ref}`);
    return ref.includes('gone') ? null : { bytes: new TextEncoder().encode('x'), type: 'font/woff2', base: ref };
  };
  const css = '@font-face{font-family:a;src:local("A"),url(gone.woff2) format("woff2"),url(a.woff) format("woff");unicode-range:U+41-5A}@font-face{src:url(b.woff2);unicode-range:U+4??}/* url(no.png) */p{background:url( "i.png" ),url(#g)}';
  const page = { load, embed: toDataUrl, isOutside: (ref) => ref.startsWith('https:'), characters: new Set([65]), sheets: new Map(), cuts: 0 };
  const result = await embedStyles(css, base, page);
  assert.deepEqual(asked, ['font gone.woff2', 'font a.woff', 'image i.png']);
  assert.match(result, /src:local\("A"\), url\("data:font/);
  assert.match(result, /url\(#g\)/);

  // Fonts of other sites: the same files for every page.
  const parts = (family, count) => Array.from({ length: count }, (_, i) => `@font-face{font-family:${family};src:url(https://a.example/${family}${i}.woff2);unicode-range:U+${(65 + i * 256).toString(16)}}`).join('');
  const outside = async (text, characters) => {
    asked.length = 0;
    await embedStyles(text, base, { ...page, characters: new Set(characters) });
    return asked.length;
  };
  for (const characters of [[], [65], [0x4e00]]) {
    assert.equal(await outside(parts('small', 12), characters), 12);
    assert.equal(await outside(parts('large', 13), characters), 1);
  }
  await outside('@font-face{src:url(gone.woff2),url(https://a.example/b.woff2)}', [65]);
  assert.deepEqual(asked, ['font gone.woff2']);

  // Style sheets in a circle: each is complete wherever it is imported.
  const circle = { 'a.css': '@import "b.css";.a{}', 'b.css': '@import "a.css";.b{}' };
  const sheets = { ...page, sheets: new Map(), load: async (ref) => ({ bytes: new TextEncoder().encode(circle[ref]), type: 'text/css', base: ref }) };
  const inner = (text) => [...text.matchAll(/data:text\/css[^,]*;base64,([^"]+)/g)].map(([, code]) => Buffer.from(code, 'base64').toString());
  const flat = (text) => text + inner(text).map(flat).join('');
  const both = inner(await embedStyles('@import "a.css";@import "b.css";', base, sheets)).map(flat);
  assert.equal(both.length, 2);
  for (const text of both) assert.ok(text.includes('.a{}') && text.includes('.b{}'), text);
});

test('store texts: every language is complete and within the limits', () => {
  const root = new URL('../', import.meta.url);
  const extension = process.env.EXTENSION_DIR ? pathToFileURL(`${process.env.EXTENSION_DIR}/`) : new URL('extension/', root);
  const languages = readdirSync(new URL('_locales/', extension));
  assert.ok(languages.length >= 15);
  const listing = (language) => readFileSync(new URL(`store/listing/${language}.txt`, root), 'utf8');
  const facts = (language) => listing(language).match(/^• /gm).length;
  for (const language of languages) {
    const { extName, extDescription } = JSON.parse(readFileSync(new URL(`_locales/${language}/messages.json`, extension), 'utf8'));
    assert.ok(extName.message.length <= 75, `${language}: name`);
    assert.ok(extDescription.message.length <= 132, `${language}: summary`);
    const description = listing(language);
    assert.match(extName.message, /^Repo HTML – .*GitHub/, language);
    assert.match(description, /GitHub, Inc\./, `${language}: trademark note`);
    assert.equal(facts(language), facts('en'), `${language}: same facts`);
    assert.match(description, /^• .*about:blank/m, `${language}: known problem`);
    assert.match(description, /^• .*https:\/\/github\.com\/sherman-yang\/github-html-preview$/m, `${language}: link to the project`);
    for (const words of [extDescription.message, description]) assert.match(words, /Markdown/, `${language}: what HTML adds`);
  }
});

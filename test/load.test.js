import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { after, before, beforeEach, test } from 'node:test';
import { COMMIT, OLD_COMMIT, start, until } from './harness.js';

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
const LIB = 'window.lib = (window.lib || 0) + 1; window.order = (window.order || []).concat("lib");';
const sri = (text) => `sha384-${createHash('sha384').update(text).digest('base64')}`;
const page = (body, head = '') => `<!doctype html><html><head><title>T</title>${head}</head><body>${body}</body></html>`;

const files = {
  'docs/index.html': page(`<h1 id="top">Report</h1><img id="rel" src="../img/dot.png"><img id="root" src="/img/dot.png">
    <img id="full" src="https://github.com/o/r/blob/feature/x/img/dot.png?raw=true"><img id="set" srcset="../img/dot.png 1x, /img/dot.png 2x">
    <div id="bg" style="background-image:url('../img/dot.png')"></div><script src="app.js"></script>
    <script>window.order = (window.order || []).concat("inline");</script><script defer src="late.js"></script>`,
    '<link rel="stylesheet" href="css/main.css"><link rel="icon" href="x.ico"><link rel="preconnect" href="https://hint.example">'),
  'docs/css/main.css': '@import "more.css"; @font-face{font-family:F;src:url(f.eot);src:url("f.eot?#iefix") format("embedded-opentype"),url(../f.woff2) format("woff2"),url(f.ttf) format("truetype")} h1{color:rgb(1,2,3);background:url(../../img/dot.png)}',
  'docs/css/more.css': '@import url(main.css); h1{margin-left:7px}',
  'docs/f.woff2': Buffer.from('not really a font'),
  'docs/app.js': 'window.order = ["app"]; window.scriptSrc = document.currentScript.src;',
  'docs/late.js': 'window.order.push("defer"); window.title = document.querySelector("h1").textContent;',
  'img/dot.png': PNG,
  'mod.html': page('<script type="module">import { a } from "./m/a.js"; import cfg from "./m/c.json" with { type: "json" }; window.result = [a, cfg.n, import.meta.url];</script>'),
  'm/a.js': 'import { b } from "./b.js"; export const own = 1; export const a = "a" + b(); export const load = (n) => import(`./lazy-${n}.js`);',
  'm/b.js': 'import { own } from "./a.js"; export function b() { return "b" + own; }',
  'm/c.json': '{"n":5}',
  'm/lazy-1.js': 'import { deep } from "./deep.js"; export default "lazy" + deep;',
  'm/deep.js': 'export const deep = "deep";',
  'lazy.html': page('<script type="module">import { load } from "./m/a.js"; window.result = (await load(1)).default; try { await load(9) } catch (e) { window.failed = String(e) }</script>'),
  'classic-import.html': page('<script>import("./m/b.js").then((m) => { window.result = m.b(); }); const n = "deep"; import("./m/" + [n].join() + ".js").then((m) => { window.computed = m.deep; });</script>'),
  'map.html': page('<script type="importmap">{"imports":{"kit":"./m/deep.js","m/":"./m/","cdn":"https://cdn.example/esm.js"}}</script><script type="module">import { deep } from "kit"; import { b } from "m/b.js"; import c from "cdn"; window.result = [deep, b(), c];</script>'),
  'nested.html': page(`<script>
    const BASE = "https://cdn.example/";
    const s = document.createElement("script"); s.src = BASE + "one.js"; s.onload = () => { window.loaded = true; }; document.head.appendChild(s);
    document.write('<script src="written.js"><\\/script>');
    </script><script>window.afterWrite = window.written;</script>`),
  'written.js': 'window.written = "yes";',
  'runtime.html': page('<script>const s = document.createElement("script"); s.src = "m/" + ["dyn", "js"].join("."); s.onload = () => { window.done = window.dyn; }; document.body.append(s); const t = document.createElement("script"); t.setAttribute("src", ["no", "js"].join(".")); t.onerror = () => { window.failed = true; }; document.body.append(t);</script>'),
  'm/dyn.js': 'window.dyn = "ok";',
  'data.html': page(`<div id="out"></div><script>
    (async () => {
      const json = await (await fetch("data/a.json")).json();
      const missing = await fetch("data/none.json");
      const viaRequest = await (await fetch(new Request("data/a.json"))).json();
      const xhr = await new Promise((resolve) => { const x = new XMLHttpRequest(); x.open("GET", "data/b.csv"); x.onload = () => resolve([x.status, x.responseText, x.getResponseHeader("Content-Type")]); x.send(); });
      const img = new Image(); img.src = "img/" + "dot.png"; document.body.append(img); await new Promise((r) => { img.onload = () => img.naturalWidth && r(); });
      const loose = new Image(); loose.src = "img/dot.png"; await loose.decode();
      document.body.insertAdjacentHTML("beforeend", '<img id="markup" src="img/dot.png">'); while (!document.getElementById("markup").naturalWidth) await new Promise((r) => setTimeout(r, 20));
      const gone = await new Promise((r) => { const g = new Image(); g.onerror = () => r("error"); g.src = "img/gone.png"; });
      window.loose = [loose.naturalWidth, loose.src, gone];
      window.result = { json, missing: missing.status, viaRequest, xhr, width: img.naturalWidth };
    })();
  </script>`),
  'data/a.json': '{"v":1}',
  'data/b.csv': 'x,y\n1,2',
  'libs.html': page(`<script src="//cdn.example/lib.js" integrity="${sri(LIB)}" crossorigin="anonymous"></script><script src="https://cdn.example/lib.js?x" integrity="${sri('other')}"></script>
    <link rel="stylesheet" href="https://fonts.example/css"><script src="http://cdn.example/lib.js"></script><img src="https://cdn.example/pixel.png"><script src="https://moved.example/lib.js"></script>`),
  'storage.html': page('<script>localStorage.setItem("a", 1); localStorage.b = 2; sessionStorage.c = 3; window.result = [localStorage.getItem("a"), localStorage.b, localStorage.length, Object.keys(localStorage), localStorage.zz === undefined, document.cookie]; history.pushState({}, "", "/x"); window.ok = eval("1+1") === 2; const p = trustedTypes.createPolicy("lib", { createHTML: (s) => s }); document.body.innerHTML = p.createHTML("<b>hi</b>");</script>'),
  'frames.html': page('<iframe id="f" src="docs/child.html"></iframe><iframe id="g" srcdoc="<p>inline</p><script>parent.postMessage(\'inline\', \'*\')</script>"></iframe><script>addEventListener("message", (e) => { (window.got = window.got || []).push(e.data); }); const f = document.createElement("iframe"); f.src = "docs/child.html"; document.body.append(f); document.body.insertAdjacentHTML("beforeend", "<iframe src=\'docs/child.html\'></iframe>");</script>'),
  'docs/child.html': page('<img src="../img/dot.png"><script>fetch("../data/a.json").then((r) => r.json()).then((j) => parent.postMessage("child " + j.v, "*"));</script>'),
  'sheet.html': page('<h1>x</h1><script>const l = document.createElement("link"); l.rel = "stylesheet"; l.onload = () => { window.loaded = true; }; l.href = "docs/css/" + ["more", "css"].join("."); document.head.appendChild(l);</script>'),
  'worker.html': page('<script>const w = new Worker("w.js"); w.onmessage = (e) => { window.result = e.data; };</script>'),
  'w.js': 'postMessage("from worker");',
  'odd name #1 100%.html': page('<img id="i" src="img/dot.png"><p>odd</p>'),
  'missing.html': page('<img src="nope.png"><script src="nope.js"></script><link rel="stylesheet" href="nope.css">ok'),
  'big.html': page(Array.from({ length: 310 }, (unused, i) => `<img src="n/${i}.png">`).join('')),
  'escape.html': page('<img src="..%2f..%2f..%2f..%2fo%2fsecret%2fraw%2fx.png"><img src="../../../../../../up.png">'),
  'media/lfs.html': page('<img id="i" src="big.png">'),
  'media/big.png': PNG,
  'docs/broken.html': page('<script>function ( {</script><script>window.fine = true;</script>'),
};
const sites = {
  'cdn.example/lib.js': { body: LIB },
  'cdn.example/lib.js?x': { body: LIB },
  'cdn.example/one.js': { body: 'const t = document.createElement("script"); t.src = "https://cdn.example/two.js"; document.head.append(t); window.one = true;' },
  'cdn.example/two.js': { body: 'window.two = true;' },
  'cdn.example/esm.js': { body: 'export { x as default } from "/dep.js";' },
  'cdn.example/dep.js': { body: 'export const x = "dep";' },
  'cdn.example/font-latin.woff2': { body: 'latin', type: 'font/woff2' },
  'cdn.example/font-cjk.woff2': { body: 'cjk', type: 'font/woff2' },
  'fonts.example/css': { type: 'text/css', body: '@font-face{font-family:G;src:url(https://cdn.example/font-latin.woff2) format("woff2");unicode-range:U+0000-00FF}@font-face{font-family:G;src:url(https://cdn.example/font-cjk.woff2) format("woff2");unicode-range:U+4E00-9FFF}b{background:url(https://cdn.example/bg.png)}' },
  'moved.example/lib.js': { status: 302, location: 'https://cdn.example/lib.js', body: '' },
  'closed.example/lib.js': { body: LIB, cors: false },
};
const repos = {
  'o/r': { ref: 'feature/x', files, old: { 'docs/index.html': page('<h1>Old</h1><a href="other.html">x</a>'), 'docs/other.html': page('old other') }, lfs: ['media/big.png'] },
  'o/private': { private: true, signedInPage: true, ref: 'release/1.0', files: { 'a.html': page('<h1>Private</h1><img id="i" src="i.png">'), 'i.png': PNG } },
  'o/noversion': { noVersion: true, files: { 'a.html': page('x') } },
  'o/noraw': { noRaw: true, files: { 'a.html': page('<h1>Fallback</h1>') } },
};

let t;
before(async () => { t = await start({ repos, sites }); });
after(() => t?.stop());
beforeEach(() => t.settings({}));
const value = (frame, name) => until(() => frame.evaluate((n) => window[n], name), name);

test('nothing is fetched before the click', async () => {
  const tab = await t.context.newPage();
  t.requests.length = 0;
  await tab.goto('https://github.com/o/r/blob/feature/x/docs/index.html');
  await tab.waitForSelector('.html-preview-button');
  assert.equal(t.requests.filter((r) => /raw/.test(r.host + r.path)).length, 0);
  await tab.close();
});

test('images, styles, fonts and scripts of the repository', async () => {
  const frame = await t.preview('o/r', 'docs/index.html');
  for (const id of ['rel', 'root', 'full']) {
    assert.equal(await until(() => frame.evaluate((i) => document.getElementById(i).naturalWidth, id), id), 1);
  }
  assert.match(await frame.evaluate(() => document.getElementById('set').currentSrc), /^data:image\/png/);
  const style = await frame.evaluate(() => {
    const css = getComputedStyle(document.querySelector('h1'));
    return [css.color, css.marginLeft, css.backgroundImage.slice(0, 20), getComputedStyle(document.getElementById('bg')).backgroundImage.slice(0, 20)];
  });
  assert.deepEqual(style, ['rgb(1, 2, 3)', '7px', 'url("data:image/png;', 'url("data:image/png;']);
  assert.deepEqual(await frame.evaluate(() => window.order), ['app', 'inline', 'defer']);
  assert.equal(await frame.evaluate(() => window.scriptSrc), 'https://repo.invalid/docs/app.js');
  assert.ok(t.requests.some((r) => r.path.endsWith('/docs/f.woff2')));
  assert.ok(!t.requests.some((r) => /f\.(eot|ttf)/.test(r.path)));
  assert.equal(await t.summary(), '');
  assert.deepEqual(t.outside(), []);
});

test('every file comes from the version on screen', async () => {
  await t.preview('o/r', 'docs/index.html');
  const raw = t.requests.filter((r) => r.path.includes('/raw/'));
  assert.ok(raw.length > 4 && raw.every((r) => r.path.includes(`/raw/${COMMIT}/`)));
  const frame = await t.preview('o/r', 'docs/index.html', { ref: OLD_COMMIT });
  assert.equal(await frame.evaluate(() => document.querySelector('h1').textContent), 'Old');
  await frame.click('a');
  await until(async () => (await t.path()) === 'docs/other.html');
  assert.ok(t.requests.filter((r) => r.path.includes('/raw/')).every((r) => r.path.includes(OLD_COMMIT)));
});

test('modules: cycles, JSON, import.meta.url', async () => {
  const frame = await t.preview('o/r', 'mod.html');
  assert.deepEqual(await value(frame, 'result'), ['ab1', 5, 'https://repo.invalid/mod.html']);
});

test('modules: import() with an address known only at run time', async () => {
  let frame = await t.preview('o/r', 'lazy.html');
  assert.equal(await value(frame, 'result'), 'lazydeep');
  assert.match(await value(frame, 'failed'), /Failed to fetch dynamically imported module/);
  frame = await t.preview('o/r', 'classic-import.html');
  assert.equal(await value(frame, 'result'), 'b1');
  assert.equal(await value(frame, 'computed'), 'deep');
});

test('modules: import maps and modules from other sites', async () => {
  const frame = await t.preview('o/r', 'map.html');
  assert.deepEqual(await value(frame, 'result'), ['deep', 'b1', 'dep']);
});

test('scripts that load scripts', async () => {
  const frame = await t.preview('o/r', 'nested.html');
  for (const name of ['one', 'two', 'loaded']) assert.equal(await value(frame, name), true);
  assert.equal(await value(frame, 'afterWrite'), 'yes');
  assert.deepEqual(t.outside().map((r) => r.path).sort(), ['/one.js', '/two.js']);
});

test('repository scripts whose address is computed', async () => {
  const frame = await t.preview('o/r', 'runtime.html');
  assert.equal(await value(frame, 'done'), 'ok');
  assert.equal(await value(frame, 'failed'), true);
});

test('fetch, XMLHttpRequest and images added by scripts', async () => {
  const frame = await t.preview('o/r', 'data.html');
  const result = await value(frame, 'result');
  assert.deepEqual(result, { json: { v: 1 }, missing: 404, viaRequest: { v: 1 }, xhr: [200, 'x,y\n1,2', 'text/csv'], width: 1 });
  assert.deepEqual(await value(frame, 'loose'), [1, 'https://repo.invalid/img/dot.png', 'error']);
});

test('libraries from other sites', async () => {
  const frame = await t.preview('o/r', 'libs.html');
  assert.equal(await frame.evaluate(() => window.lib), 2); // one with a correct integrity value, one after a redirect
  const outside = t.outside();
  for (const { headers } of outside) {
    assert.equal(headers.cookie, undefined);
    assert.equal(headers.referer, undefined);
  }
  const paths = outside.map((r) => r.host + r.path);
  // All parts of a font, or the site could tell which characters are on the page.
  assert.ok(paths.includes('cdn.example/font-latin.woff2') && paths.includes('cdn.example/font-cjk.woff2'));
  assert.ok(!paths.some((p) => /pixel|bg\.png/.test(p)), paths.join());
  const details = await t.details();
  assert.match(details, /integrity value/);
  assert.match(details, /http:\/\/cdn\.example\/lib\.js/);
  assert.match(details, /pixel\.png/);
});

test('storage, history, eval and library policies', async () => {
  const frame = await t.preview('o/r', 'storage.html');
  assert.deepEqual(await frame.evaluate(() => window.result), ['1', '2', 2, ['a', 'b'], true, '']);
  assert.equal(await frame.evaluate(() => window.ok && document.body.innerHTML), '<b>hi</b>');
});

test('frames', async () => {
  const frame = await t.preview('o/r', 'frames.html');
  await until(() => frame.evaluate(() => (window.got ?? []).length === 4), 'messages of 4 frames');
  assert.deepEqual((await frame.evaluate(() => window.got)).sort(), ['child 1', 'child 1', 'child 1', 'inline']);
});

test('frames: libraries, a page inside itself, scripts off', async () => {
  files['outer.html'] = '<!doctype html><iframe id="f" name="n" class="c" src="sub/inner.html"></iframe><script>window.early = [document.getElementById("f").localName, document.getElementById("f").className]; let link = 1, i = 0; if (i <link /1) window.compared = true; window.markup = "<link rel=x>";</script>';
  files['sub/inner.html'] = '<!doctype html><script src="https://cdn.example/lib.js"></script><p id="inner">inner</p><a id="up" href="../map.html">up</a><iframe src="inner.html"></iframe>';
  let frame = await t.preview('o/r', 'outer.html');
  assert.deepEqual(await frame.evaluate(() => [window.early, window.compared, window.markup]), [['iframe', 'c'], true, '<link rel=x>']);
  const inner = await until(() => frame.childFrames()[0], 'frame');
  await until(() => inner.evaluate(() => document.getElementById('inner')?.textContent === 'inner'), 'content');
  assert.equal(t.requests.some((r) => r.host === 'cdn.example'), true);
  await t.page.waitForTimeout(500);
  let depth = 0;
  for (let f = frame; f; f = f.childFrames()[0]) depth += 1;
  assert.equal(depth <= 5, true);

  await t.settings({ scripts: false });
  frame = await t.preview('o/r', 'outer.html');
  await until(() => frame.childFrames()[0]?.evaluate(() => Boolean(document.getElementById('up'))).catch(() => false), 'frame without scripts');
  assert.equal(await frame.evaluate(() => window.compared), undefined);
  await frame.childFrames()[0].click('#up');
  await until(async () => (await t.path()) === 'map.html', 'link in a frame');
  await t.settings({});
});

test('frames show another file when a script or a link asks for it', async () => {
  files['f/a.html'] = page('<p id="p">A</p><a id="b" href="b.html" target="content">b</a><a id="s" href="long.html#end" target="content">end</a>');
  files['f/b.html'] = page('<script src="https://cdn.example/lib.js"></script><p id="p">B</p>');
  files['f/long.html'] = page('<p id="p">Long</p><div style="height:4000px"></div><p id="end">End</p>');
  files['frames.html'] = page('<script src="https://cdn.example/lib.js"></script><iframe name="menu" src="f/a.html"></iframe><iframe id="f" name="content" src="f/a.html"></iframe><a id="own" href="f/a.html" target="content">a</a><a id="none" href="map.html" target="other">x</a>');
  const frame = await t.preview('o/r', 'frames.html');
  const text = (i) => frame.childFrames()[i]?.evaluate(() => document.getElementById('p')?.textContent).catch(() => '');
  const shows = (value) => until(async () => (await text(1)) === value, `frame with ${value}`);
  await shows('A');
  await frame.evaluate(() => { document.getElementById('f').src = 'f/b.html'; });
  await shows('B');
  assert.equal(await frame.childFrames()[1].evaluate(() => window.lib), 1); // reused, not downloaded again
  await frame.click('#own');
  await shows('A');
  await frame.childFrames()[0].click('#b'); // a link in one frame, aimed at the other
  await shows('B');
  await frame.childFrames()[0].click('#s');
  await shows('Long');
  await until(() => frame.childFrames()[1].evaluate(() => scrollY > 1000), 'section in the frame');
  await frame.evaluate(() => { const f = document.getElementById('f'); f.src = 'f/a.html'; f.src = 'f/b.html'; });
  await shows('B');
  await t.page.waitForTimeout(200);
  assert.equal(await text(1), 'B');
  await frame.evaluate(() => { document.getElementById('f').src = 'about:blank'; });
  await until(() => frame.childFrames()[1].evaluate(() => document.body.childNodes.length === 0).catch(() => false), 'empty frame');
  assert.equal(await text(0), 'A');
  assert.equal(await t.path(), 'frames.html');
  await frame.click('#none');
  await until(async () => (await t.path()) === 'map.html', 'link to an unknown frame');
});

test('srcset set by scripts, tags in data scripts, comments in CSS texts', async () => {
  files['texts.html'] = page(`<style>p::before { content: "/* kept */"; } /* don't */ p { color: rgb(1, 2, 3); /* "x */ background: url(img/dot.png); } b { background: url("data:image/svg+xml,${'x'.repeat(3_000_000)}"); color: rgb(4, 5, 6) }</style><p>x</p><b>b</b>
    <script type="application/json" id="json">{"code":"<iframe src=x></iframe>"}</script><script type="text/template" id="tpl">Use <link rel="x">.</script>
    <script>window.texts = [JSON.parse(document.getElementById('json').textContent).code, document.getElementById('tpl').textContent];
    window.images = (async () => { const prop = new Image(); prop.srcset = 'img/dot.png 1x, img/dot.png 2x'; await prop.decode(); const attribute = document.createElement('img'); attribute.setAttribute('srcset', 'img/dot.png'); document.body.append(attribute); await attribute.decode();
      document.body.insertAdjacentHTML('beforeend', '<picture><source srcset="img/dot.png"><img id="markup" src="img/none.png"></picture>'); const markup = document.getElementById('markup'); while (!markup.naturalWidth) await new Promise((r) => setTimeout(r, 20));
      return [prop.naturalWidth, prop.srcset, attribute.naturalWidth]; })();</script>`);
  for (const scripts of [true, false]) {
    await t.settings({ scripts });
    const frame = await t.preview('o/r', 'texts.html');
    const style = await frame.evaluate(() => [getComputedStyle(document.querySelector('p'), '::before').content, getComputedStyle(document.querySelector('p')).color, getComputedStyle(document.querySelector('p')).backgroundImage.slice(0, 15), getComputedStyle(document.querySelector('b')).color]);
    assert.deepEqual(style, ['"/* kept */"', 'rgb(1, 2, 3)', 'url("data:image', 'rgb(4, 5, 6)']);
    assert.equal(await frame.evaluate(() => document.getElementById('tpl').textContent), 'Use <link rel="x">.');
    if (!scripts) continue;
    assert.deepEqual(await frame.evaluate(() => window.texts), ['<iframe src=x></iframe>', 'Use <link rel="x">.']);
    assert.deepEqual(await frame.evaluate(() => window.images), [1, 'img/dot.png 1x, img/dot.png 2x', 1]);
  }
  await t.settings({});
});

test('scripts can create XML, SVG and HTML documents', async () => {
  files['documents.html'] = page(`<script>
    const xml = document.implementation.createDocument('urn:x', 'x:report', null); xml.documentElement.append(xml.createElement('row'));
    const svg = document.implementation.createDocument('http://www.w3.org/2000/svg', 'svg', document.implementation.createDocumentType('svg', '', ''));
    svg.documentElement.append(svg.createElementNS('http://www.w3.org/2000/svg', 'circle')); document.body.append(document.importNode(svg.documentElement, true));
    const empty = document.implementation.createDocument(null, null); const plain = document.implementation.createDocument(null, '');
    window.made = [new XMLSerializer().serializeToString(xml), svg.doctype.name, document.querySelector('svg circle') instanceof SVGCircleElement, empty.documentElement, plain.documentElement, document.implementation.createHTMLDocument('t').title];
  </script>`);
  const frame = await t.preview('o/r', 'documents.html');
  assert.deepEqual(await frame.evaluate(() => window.made), ['<x:report xmlns:x="urn:x"><row/></x:report>', 'svg', true, null, null, 't']);
});

test('scripts can write markup in pieces', async () => {
  files['pieces.html'] = `<!doctype html><script>
    document.write('<p id="a">5 < 6 &amp; 7</p>'); document.write('<scr', 'ipt>window.n = 1; if (1 <', ' 2) window.n = 2;<\\/scr', 'ipt>');
    document.writeln('<b>x', '</', 'b>'); for (const c of '<em class="q">e</em>') document.write(c);
    document.write('<pre id="l">'); document.writeln('1'); document.writeln('2 <'); document.write('</pre>');</script><p id="z">z</p>`;
  await t.settings({});
  const frame = await t.preview('o/r', 'pieces.html');
  const texts = await frame.evaluate(() => [...document.querySelectorAll('#a, b, em.q, #l, #z')].map((e) => e.textContent));
  assert.deepEqual([texts, await frame.evaluate(() => window.n)], [['5 < 6 & 7', 'x', 'e', '1\n2 <\n', 'z'], 2]);
});

test('style sheets and workers started by scripts', async () => {
  let frame = await t.preview('o/r', 'sheet.html');
  assert.equal(await value(frame, 'loaded'), true);
  assert.equal(await frame.evaluate(() => getComputedStyle(document.querySelector('h1')).marginLeft), '7px');
  frame = await t.preview('o/r', 'worker.html');
  assert.equal(await value(frame, 'result'), 'from worker');
});

test('unusual names, large files and broken scripts', async () => {
  let frame = await t.preview('o/r', 'odd name #1 100%.html');
  assert.equal(await until(() => frame.evaluate(() => document.getElementById('i').naturalWidth)), 1);
  frame = await t.preview('o/r', 'media/lfs.html');
  assert.equal(await until(() => frame.evaluate(() => document.getElementById('i').naturalWidth)), 1);
  frame = await t.preview('o/r', 'docs/broken.html');
  assert.equal(await value(frame, 'fine'), true);
  assert.match(await t.details(), /Could not analyze/);
});

test('missing files are listed, and the page still shows', async () => {
  const frame = await t.preview('o/r', 'missing.html');
  assert.equal(await frame.evaluate(() => document.body.innerText.trim()), 'ok');
  assert.equal(await t.summary(), '3 missing');
});

test('addresses cannot leave the repository', async () => {
  await t.preview('o/r', 'escape.html');
  const paths = t.requests.filter((r) => r.host === 'github.com').map((r) => r.path);
  assert.ok(paths.every((p) => p.startsWith('/o/r/')), paths.join());
});

test('a page with too many files stops with an explanation', async () => {
  assert.equal(await t.preview('o/r', 'big.html'), null);
  assert.match(await t.message(), /more than 300 files/);
});

test('private repositories work with the GitHub session, and only with it', async () => {
  await t.context.clearCookies();
  const tab = await t.context.newPage();
  await tab.goto(`chrome-extension://${t.id}/viewer.html#url=https://github.com/o/private/blob/release/1.0/a.html`);
  await until(() => tab.evaluate(() => /signed in/.test(document.body.innerText)));
  await tab.close();
  await t.signIn();
  const frame = await t.preview('o/private', 'a.html');
  assert.equal(await until(() => frame.evaluate(() => document.getElementById('i').naturalWidth)), 1);
  await t.context.clearCookies();
});

test('an unknown version shows an error and renders nothing', async () => {
  assert.equal(await t.preview('o/noversion', 'a.html'), null);
  assert.match(await t.message(), /which version/);
});

test('without a Raw button, a floating button appears', async () => {
  const frame = await t.preview('o/noraw', 'a.html');
  assert.equal(await frame.evaluate(() => document.querySelector('h1').textContent), 'Fallback');
});

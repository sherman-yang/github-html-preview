// Chrome itself crashes if a page or frame of the preview goes to about:blank.
// Jumps written plainly in a page must therefore do nothing. If one gets through,
// the browser closes and every later test in this file fails as well.
// Jumps that a page hides, for example with eval(), still crash Chrome; see DESIGN.md.

import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { start, until } from './harness.js';

const END = '</scr' + 'ipt>';
const frameMade = `const g = document.createElement('iframe'); document.body.append(g);`;
const link = (attributes) => `document.body.insertAdjacentHTML('beforeend', '<a id="a" href="about:blank" ${attributes}>a</a>'); document.getElementById('a').click();`;

const JUMPS = {
  'location': `location = 'about:blank'`,
  'location.href': `window.location.href = ' About:Blank#x'`,
  'location.replace()': `location.replace('about:blank')`,
  'location.assign() with a name': `const to = 'about:blank'; document.location.assign(to)`,
  'location, another about: address': `location = 'about:version'`,
  'src of a frame, another about: address': `${frameMade} g.src = 'about:x'; g.src = 'about:y'`,
  'location of a frame': `f.contentWindow.location = 'about:blank'`,
  'location.replace() of a frame': `const w = f.contentWindow; w.location.replace('about:blank')`,
  'location.href of frames[0]': `frames[0].location.href = 'about:blank'`,
  'location of window[0]': `window[0].location = 'about:blank'`,
  'location of a frame name': `n.location = 'about:blank'; n.location.href = 'about:blank'; n.location.replace('about:blank')`,
  'location of another name for the window': `const w = window; w.location = 'about:blank'`,
  'src of a frame': `f.src = 'about:blank'`,
  'src of a new frame, twice': `${frameMade} g.src = 'about:blank'; g.src = 'about:blank#x'`,
  'src attribute of a new frame, twice': `${frameMade} g.setAttribute('src', 'about:blank'); g.setAttribute('SRC', 'about:blank#x')`,
  'empty src of a new frame, twice': `${frameMade} g.src = ''; g.src = ''; g.setAttribute('src', ''); g.toggleAttribute('src')`,
  'empty src after a file': `${frameMade} g.src = 'plain.html'; setTimeout(() => { g.src = ''; }, 150)`,
  'src through attribute nodes': `${frameMade} for (const [method, target] of [['setAttributeNode', g], ['setAttributeNodeNS', g], ['setNamedItem', g.attributes], ['setNamedItemNS', g.attributes]]) { for (const hash of ['', '#x']) { const a = document.createAttribute('src'); a.value = 'about:blank' + hash; target[method](a); } }`,
  'value of the src attribute': `${frameMade} g.src = 'plain.html'; for (const name of ['value', 'nodeValue', 'textContent']) g.getAttributeNode('src')[name] = 'about:blank#' + name`,
  'frame in markup': `document.body.insertAdjacentHTML('beforeend', '<iframe id="m" src="about:blank"></iframe>'); setTimeout(() => { document.getElementById('m').src = 'about:blank#x'; }, 50)`,
  'removed srcdoc': `f.removeAttribute('srcDoc')`,
  'removed srcdoc, toggleAttribute()': `f.toggleAttribute('srcdoc')`,
  'removed srcdoc, removeAttributeNS()': `f.removeAttributeNS(null, 'srcdoc')`,
  'removed srcdoc, removeAttributeNode()': `f.removeAttributeNode(f.getAttributeNode('srcdoc'))`,
  'removed srcdoc, removeNamedItem()': `f.attributes.removeNamedItem('srcdoc')`,
  'removed srcdoc, removeNamedItemNS()': `f.attributes.removeNamedItemNS(null, 'srcdoc')`,
  'src of a new frame, setAttributeNS() twice': `${frameMade} g.setAttributeNS(null, 'src', 'about:blank'); g.setAttributeNS('', 'src', 'about:blank#x')`,
  'form.submit()': `const g = document.createElement('form'); g.action = 'about:blank'; g.target = 'n'; document.body.append(g); g.submit()`,
  'form button': `document.body.insertAdjacentHTML('beforeend', '<form target="n" action="x"><button id="b" formaction="about:blank">b</button></form>'); document.getElementById('b').click()`,
  'refresh tag': `const m = document.createElement('meta'); m.httpEquiv = 'refresh'; m.content = '0; url=about:blank'; document.head.append(m)`,
  'refresh tag, attributes': `const m = document.createElement('meta'); m.setAttribute('content', "0;URL='about:blank'"); m.setAttribute('http-equiv', 'refresh'); document.head.append(m)`,
  'link': link(''),
  'link aimed at a frame': link('target="n"'),
  'script loaded while running': `const s = document.createElement('script'); s.src = ['late', 'js'].join('.'); document.head.append(s)`,
};
const page = (code) => `<!doctype html><iframe id="f" name="n" srcdoc="<p>x</p>"></iframe><script>setTimeout(() => { const f = document.getElementById('f'); ${code}; window.finished = true; }, 200);${END}`;
const files = Object.fromEntries(Object.values(JUMPS).map((code, i) => [`${i}.html`, page(code)]));
files['plain.html'] = '<!doctype html><p>plain</p>';
files['late.js'] = `window.late = true; location.replace('about:blank');`;

let t;
before(async () => { t = await start({ repos: { 'o/r': { files } } }); });
after(() => t?.stop());

for (const [index, name] of Object.keys(JUMPS).entries()) {
  test(`about:blank does not crash Chrome: ${name}`, async () => {
    await t.settings({});
    const frame = await t.preview('o/r', `${index}.html`);
    await until(() => frame.evaluate(() => window.finished), 'the rest of the script');
    if (name.startsWith('script loaded')) await until(() => frame.evaluate(() => window.late), 'the loaded script');
    await t.page.waitForTimeout(500);
    assert.equal(await frame.evaluate(() => document.getElementById('f').localName), 'iframe');
    assert.equal(await t.path(), `${index}.html`);
  });
}

test('frames can be emptied and used again', async () => {
  files['a.html'] = '<!doctype html><p>A</p>';
  files['frames.html'] = `<!doctype html><iframe id="f" src="a.html"></iframe><iframe id="g" srcdoc="<p>own</p>" src="about:blank" name="g"></iframe><iframe id="h" srcdoc="<p>first</p>"></iframe>
    <a id="to-g" href="a.html" target="g">a</a><script>window.city = { location: 'x' }; city.location = 'about:blank';${END}`;
  await t.settings({});
  const frame = await t.preview('o/r', 'frames.html');
  const shows = (i, text) => until(async () => (await frame.childFrames()[i]?.evaluate(() => document.body.innerText).catch(() => null)) === text, `"${text}" in frame ${i}`);
  await shows(0, 'A');
  await shows(1, 'own');
  await shows(2, 'first');
  assert.equal(await frame.evaluate(() => window.city.location), 'about:blank'); // not a jump
  await frame.evaluate(() => { document.getElementById('f').src = 'about:blank'; });
  await shows(0, '');
  assert.equal(await frame.evaluate(() => document.getElementById('f').src), 'about:blank');
  await frame.evaluate(() => { document.getElementById('f').src = 'a.html'; });
  await shows(0, 'A');
  await frame.evaluate(() => { document.getElementById('f').src = ''; });
  await shows(0, '');
  await frame.evaluate(() => { document.getElementById('f').src = 'a.html'; const h = document.getElementById('h'); h.src = 'a.html'; h.removeAttribute('srcdoc'); });
  await shows(0, 'A');
  await shows(2, 'A');
  await frame.click('#to-g');
  await shows(1, 'A');
});

test('other objects may have a location too', async () => {
  files['city.html'] = `<!doctype html><p id="p" title="t" class="c">x</p><script>
    const city = { location: '', at: { location: 'North Sea' } }, bare = Object.create(null), p = document.getElementById('p');
    city.location = 'Berlin'; city.at.location = city.at.location.replace(/north/i, 'South'); const parts = ['a', 'b'];
    const joined = city.at.location.replace(...['Sea', 'Pole']); const object = city.location = bare; city.location = 'about:blank';
    p.toggleAttribute('hidden'); p.removeAttribute('TITLE'); p.removeAttributeNS(null, 'class'); p.setAttributeNS(null, 'lang', 'en');
    window.result = [city.at.location, joined, object === bare, city.location, p.toggleAttribute('hidden', true), p.outerHTML];${END}`;
  await t.settings({});
  const frame = await t.preview('o/r', 'city.html');
  assert.deepEqual(await frame.evaluate(() => window.result), ['South Sea', 'South Pole', true, 'about:blank', true, '<p id="p" hidden="" lang="en">x</p>']);
});

test('with scripts off, nothing a click can do goes to about:blank', async () => {
  files['off.html'] = '<!doctype html><iframe name="n" srcdoc="<p>x</p>"></iframe><meta http-equiv="refresh" content="1;url=about:blank"><a id="a" href="about:blank">a</a><a id="b" href="about:blank" target="n">b</a><form action="about:blank" target="n"><button id="c">c</button></form><form><button id="d" formaction="about:blank">d</button></form>';
  await t.settings({ scripts: false });
  const frame = await t.preview('o/r', 'off.html');
  for (const id of ['a', 'b', 'c', 'd']) {
    await frame.click(`#${id}`);
    await t.page.waitForTimeout(350);
  }
  assert.equal(await frame.evaluate(() => document.querySelectorAll('form').length), 2);
});

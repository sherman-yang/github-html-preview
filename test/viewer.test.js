import assert from 'node:assert/strict';
import { after, before, beforeEach, test } from 'node:test';
import { COMMIT, start, until } from './harness.js';

const page = (body) => `<!doctype html><html><head><title>T</title></head><body>${body}</body></html>`;
const files = {
  'index.html': page('<a id="sub" href="docs/a.html">a</a><a id="full" href="https://github.com/o/r/blob/main/docs/a.html#two">f</a><a id="md" href="README.md">m</a><a id="out" href="https://other.example/?q=1">o</a><a id="none" href="nope.html">n</a><a id="dir" href="docs/">d</a><a id="hash" href="#end">h</a><a id="own" href="docs/a.html" onclick="return false">p</a><a id="stop" href="docs/a.html">s</a><script>document.getElementById("stop").addEventListener("click", (e) => e.stopPropagation())</script><div style="height:3000px"></div><p id="end">end</p>'),
  'docs/a.html': page('<h1>A</h1><a id="up" href="../index.html">up</a><div style="height:3000px"></div><h2 id="two">two</h2>'),
  'docs/index.html': '<!doctype html><meta http-equiv="refresh" content="0; url=./a.html"/>',
  'loop.html': '<!doctype html><meta http-equiv="refresh" content="0; url=loop2.html"/>',
  'loop2.html': '<!doctype html><meta http-equiv="refresh" content="0; url=loop.html"/>',
  'README.md': '# hi',
  'jump.html': page('<script>setTimeout(() => { eval("location.href = \\"docs/a.html\\""); }, 100)</script>'),
  'jumps.html': page('<button id="b1" onclick="location.href=\'docs/a.html\'">1</button><button id="b2">2</button><button id="b3">3</button><button id="b4" onclick="window.open(\'docs/a.html\')">4</button><button id="b5" onclick="location.href=\'#end\'">5</button><select id="s" onchange="if (this.value) window.location = this.value"><option value="">-</option><option value="docs/a.html">A</option></select><script>const go = (u) => { window.location.assign(u); }; b2.onclick = () => go("docs/a.html"); b3.onclick = () => { document.location.href = "https://other.example/" + 1; };</script><div style="height:3000px"></div><p id="end">end</p>'),
  'runtime.html': page('<script>const n = "lib"; const s = document.createElement("script"); s.src = "https://cdn.example/" + [n].join() + ".js"; s.onload = () => { window.done = window.lib; }; document.head.append(s);</script>'),
  'lib.html': page('<script src="https://cdn.example/lib.js"></script><script src="https://closed.example/lib.js"></script>'),
};
const sites = {
  'cdn.example/lib.js': { body: 'window.lib = 1;' },
  'closed.example/lib.js': { body: 'window.closed = 1;', cors: false },
  'chromewebstore.google.com/detail/hgmmapgghedapbjolooafgdklkmjdabd/reviews': { body: '<h1>Store</h1>', type: 'text/html' },
};
const REPOSITORY = 'https://github.com/sherman-yang/github-html-preview';
const STORE = 'https://chromewebstore.google.com/detail/hgmmapgghedapbjolooafgdklkmjdabd';
const PROJECT_LINKS = [`${REPOSITORY}/discussions`, `${STORE}/reviews`, REPOSITORY];
let t;
before(async () => { t = await start({ repos: { 'o/r': { files } }, sites }); });
after(() => t?.stop());
beforeEach(() => t.settings({}));
const click = (selector) => t.shown().click(selector);
const at = (path) => until(async () => (await t.path()) === path && t.shown()?.evaluate(() => document.readyState === 'complete').catch(() => false), path);

test('links between pages, back and forward', async () => {
  await t.preview('o/r', 'index.html');
  await click('#sub');
  await at('docs/a.html');
  await click('#up');
  await at('index.html');
  await t.viewer().click('#back');
  await at('docs/a.html');
  await t.viewer().click('#back');
  await at('index.html');
  assert.equal(await t.viewer().evaluate(() => document.getElementById('back').disabled), true);
  await t.viewer().click('#forward');
  await at('docs/a.html');
});

test('links to a section, on this page and on another', async () => {
  await t.preview('o/r', 'index.html');
  await click('#hash');
  await until(() => t.shown().evaluate(() => scrollY > 500), 'scrolled');
  assert.equal(await t.path(), 'index.html');
  await click('#full');
  await at('docs/a.html');
  await until(() => t.shown().evaluate(() => scrollY > 500), 'scrolled on the other page');
});

test('a section in the GitHub address is used', async () => {
  await t.preview('o/r', 'docs/a.html', { hash: '#two' });
  await until(() => t.shown().evaluate(() => scrollY > 500), 'scrolled');
});

test('links handled by the page itself are left alone', async () => {
  await t.preview('o/r', 'index.html');
  await click('#own');
  await t.page.waitForTimeout(300);
  assert.equal(await t.path(), 'index.html');
  await click('#stop');
  await at('docs/a.html');
});

test('folder links and forwarding pages', async () => {
  await t.preview('o/r', 'index.html');
  await click('#dir');
  await at('docs/a.html');
  await t.viewer().click('#back');
  await at('index.html');
  await t.preview('o/r', 'loop.html');
  assert.match(await t.message(), /without end/);
});

test('other files open on GitHub, in the same version', async () => {
  await t.preview('o/r', 'index.html');
  const [tab] = await Promise.all([t.context.waitForEvent('page'), click('#md')]);
  assert.equal(tab.url(), `https://github.com/o/r/blob/${COMMIT}/README.md`);
  await tab.close();
});

test('links to other sites and missing pages keep the page and explain', async () => {
  await t.preview('o/r', 'index.html');
  await click('#out');
  await until(async () => /https:\/\/other\.example\/\?q=1/.test(await t.notice()), 'notice');
  assert.equal(t.outside().length, 0);
  await click('#none');
  await until(async () => /nope\.html: Not found/.test(await t.notice()), 'missing notice');
  assert.equal(await t.path(), 'index.html');
});

test('a jump by script is stopped and explained', async () => {
  await t.preview('o/r', 'jump.html');
  await until(async () => /tried to leave/.test(await t.notice()), 'notice');
  await t.viewer().click('#notice-actions button');
  await until(async () => (await t.notice()) === '', 'reloaded');
});

test('jumps written in scripts open in the preview', async () => {
  for (const act of [() => click('#b1'), () => click('#b2'), () => click('#b4'), () => t.shown().selectOption('#s', 'docs/a.html')]) {
    await t.preview('o/r', 'jumps.html');
    await act();
    await at('docs/a.html');
  }
  await t.preview('o/r', 'jumps.html');
  await click('#b3');
  await until(async () => /other\.example\/1/.test(await t.notice()), 'notice');
  await click('#b5');
  await until(() => t.shown().evaluate(() => scrollY > 500), 'scrolled');
  assert.equal(await t.path(), 'jumps.html');
});

test('a library address made at run time needs the user', async () => {
  await t.preview('o/r', 'runtime.html');
  await until(async () => /1 blocked/.test(await t.summary()), 'blocked');
  assert.equal(t.outside().length, 0);
  await until(async () => /Authorize cdn\.example/.test(await t.details()), 'offer');
  await t.settings({ sites: ['cdn.example'] });
  await t.preview('o/r', 'runtime.html');
  await until(async () => /1 blocked/.test(await t.summary()), 'blocked again');
  await t.details();
  await t.viewer().click('#panel button');
  await until(() => t.shown()?.evaluate(() => window.done === 1).catch(() => false), 'library runs');
});

test('the site list and the library switch', async () => {
  const load = async (values) => {
    await t.settings(values);
    const frame = await t.preview('o/r', 'lib.html');
    return frame.evaluate(() => window.lib ?? 0);
  };
  assert.equal(await load({}), 1);
  assert.equal(await load({ sites: ['cdn.example'] }), 1);
  assert.equal(await load({ sites: ['elsewhere.example'] }), 0);
  assert.equal(t.outside().length, 0);
  assert.equal(await load({ sites: ['example'] }), 0);
  assert.equal(await load({ libraries: false }), 0);
  assert.equal(t.outside().length, 0);
});

test('a site without open downloads offers authorization', async () => {
  await t.preview('o/r', 'lib.html');
  assert.match(await t.summary(), /1 failed/);
  await until(async () => /Authorize closed\.example/.test(await t.details()), 'offer');
  const [tab] = await Promise.all([t.context.waitForEvent('page'), t.viewer().click('#panel button')]);
  await tab.waitForSelector('#request:not([hidden])');
  assert.equal(await tab.textContent('#authorize'), 'Authorize closed.example');
  await tab.close();
});

test('changing a switch reloads the preview', async () => {
  await t.preview('o/r', 'lib.html');
  await t.viewer().click('#scripts');
  await until(() => t.shown()?.evaluate(() => window.lib === undefined && document.readyState === 'complete').catch(() => false), 'without scripts');
});

test('settings page: list, validation and last-site warning', async () => {
  const tab = await t.context.newPage();
  await tab.goto(`chrome-extension://${t.id}/options.html`);
  assert.match(await tab.textContent('#mode'), /All sites are allowed/);
  await tab.fill('#site', 'http://bad site');
  await tab.press('#site', 'Enter');
  assert.match(await tab.textContent('#error'), /Enter a site name/);
  await tab.fill('#site', 'https://CDN.example/x.js');
  await tab.press('#site', 'Enter');
  await tab.waitForSelector('#sites li');
  assert.match(await tab.textContent('#mode'), /Only these sites/);
  assert.match(await tab.textContent('#sites'), /cdn\.example/);
  let question = '';
  tab.once('dialog', (dialog) => { question = dialog.message(); dialog.dismiss(); });
  await tab.click('#sites button');
  assert.match(question, /all sites are allowed/);
  assert.equal(await tab.locator('#sites li').count(), 1);
  tab.once('dialog', (dialog) => dialog.accept());
  await tab.click('#sites button');
  await until(async () => (await tab.locator('#sites li').count()) === 0);
  assert.equal(await tab.textContent('#authorized'), 'None');
  await tab.close();
});

test('toolbar menu', async () => {
  const tab = await t.context.newPage();
  await tab.goto(`chrome-extension://${t.id}/popup.html`);
  await tab.click('#libraries');
  await until(async () => (await t.worker.evaluate(() => chrome.storage.local.get('libraries'))).libraries === false);
  assert.match(await tab.textContent('p'), /Open an HTML file on GitHub and click Preview/);
  assert.deepEqual(await tab.$$eval('a', (all) => all.map((link) => [link.href, link.target])), [
    [`${REPOSITORY}/blob/main/demo/index.html`, '_blank'], [`${STORE}/support`, '_blank'], [`${STORE}/reviews`, '_blank'], [REPOSITORY, '_blank'],
  ]);
  await tab.close();
});

test('the version in the toolbar menu and on the settings page', async () => {
  const { version } = await t.worker.evaluate(() => chrome.runtime.getManifest());
  for (const page of ['popup', 'options']) {
    const tab = await t.context.newPage();
    await tab.goto(`chrome-extension://${t.id}/${page}.html`);
    await tab.getByText(`v${version}`, { exact: true }).waitFor();
    assert.equal(await tab.innerText('h1'), `Repo HTML v${version}`);
    await tab.close();
  }
});

test('links on the settings page, but not while it asks about a site', async () => {
  const tab = await t.context.newPage();
  await tab.goto(`chrome-extension://${t.id}/options.html`);
  const bar = tab.locator('footer');
  assert.deepEqual(await bar.locator('a').evaluateAll((all) => all.map((link) => [link.href, link.target])), [
    [`${STORE}/support`, '_blank'], [`${STORE}/reviews`, '_blank'], [REPOSITORY, '_blank'],
  ]);
  assert.equal(await bar.isVisible(), true);
  await tab.close();
  const asking = await t.context.newPage();
  await asking.goto(`chrome-extension://${t.id}/options.html#authorize=cdn.example`);
  await asking.locator('#request').waitFor();
  assert.equal(await asking.locator('footer').isVisible(), false);
  await asking.close();
});

test('links in the top bar', async () => {
  await t.preview('o/r', 'index.html');
  const viewer = t.page.frameLocator('.html-preview-overlay');
  const links = viewer.locator('header .links a');
  assert.deepEqual(await links.evaluateAll((all) => all.map((link) => link.href)), PROJECT_LINKS);
  for (const [i, href] of PROJECT_LINKS.entries()) {
    const [tab] = await Promise.all([t.context.waitForEvent('page'), links.nth(i).click()]);
    await until(() => tab.url() === href);
    await tab.close();
  }
  // The preview stays open. In a narrow window the file name matters more.
  assert.equal(await t.page.locator('.html-preview-overlay').count(), 1);
  const size = t.page.viewportSize();
  await t.page.setViewportSize({ width: 1000, height: 600 });
  await until(async () => !(await links.first().locator('span').isVisible()) && links.first().isVisible());
  await t.page.setViewportSize({ width: 700, height: 600 });
  await until(async () => !(await links.first().isVisible()));
  await t.page.setViewportSize(size);
});

test('Escape works from inside the page as well', async () => {
  await t.preview('o/r', 'index.html');
  await t.shown().click('#end');
  await t.page.keyboard.press('Escape');
  await until(async () => (await t.page.locator('.html-preview-overlay').count()) === 0);
});

test('the Preview button stands out from the buttons of GitHub', async () => {
  const page = await t.context.newPage();
  await page.goto('https://github.com/o/r/blob/main/index.html');
  const button = page.getByRole('button', { name: 'Preview', exact: true });
  await button.waitFor();
  const look = () => button.evaluate((element) => {
    const { backgroundColor, color } = getComputedStyle(element);
    return { backgroundColor, color, icon: element.querySelector('svg').getBoundingClientRect().width };
  });
  assert.deepEqual(await look(), { backgroundColor: 'rgb(9, 105, 218)', color: 'rgb(255, 255, 255)', icon: 14 });
  // GitHub's dark theme names its own blue.
  await page.evaluate(() => document.documentElement.style.setProperty('--bgColor-accent-emphasis', '#1f6feb'));
  assert.equal((await look()).backgroundColor, 'rgb(31, 111, 235)');
  await page.close();
});

test('Escape closes the preview and returns to the button', async () => {
  await t.preview('o/r', 'index.html');
    await t.page.keyboard.press('Escape');
  await until(async () => (await t.page.locator('.html-preview-overlay').count()) === 0);
  assert.equal(await t.page.evaluate(() => document.activeElement.className), 'html-preview-button');
});

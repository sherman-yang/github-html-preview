// Draws the pictures for the Chrome Web Store from the real extension and the
// made-up project in demo/. Run: npm run store
// Only some of them: npm run store -- 1-preview promo-small
import { mkdirSync, readFileSync, readdirSync } from 'node:fs';
import { chromium } from 'playwright';
import { start } from '../test/harness.js';

const root = new URL('../', import.meta.url).pathname;
const out = `${root}store/images`;
mkdirSync(out, { recursive: true });

const files = Object.fromEntries(
  readdirSync(`${root}demo`, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && !entry.name.startsWith('.'))
    .map((entry) => {
      const path = `${entry.parentPath}/${entry.name}`;
      return [path.slice(`${root}demo/`.length), readFileSync(path, 'utf8')];
    }),
);
// The same page, plus a library and three attempts to reach other sites.
const LIBRARY = 'https://cdn.jsdelivr.net/npm/demo-charts@2/dist/charts.min.js';
files['sealed.html'] = files['index.html']
  .replace('<script type="module"', `<script src="${LIBRARY}"></script>
    <script>
      fetch('https://collector.example/save', { method: 'POST', body: document.title }).catch(() => {});
      new Image().src = 'https://tracker.example/pixel.gif?page=' + document.title;
      navigator.sendBeacon('https://stats.example/visit', document.title);
    </script>
    <script type="module"`);

const SIZE = { width: 1120, height: 630 };
const t = await start({
  repos: { 'example/corner-shop': { files } },
  sites: { [LIBRARY.slice('https://'.length)]: { body: 'window.demoCharts = true;' } },
});
const shots = {};
const shoot = async (name, page) => {
  await page.waitForTimeout(400);
  shots[name] = `data:image/png;base64,${(await page.screenshot()).toString('base64')}`;
};

const open = async (path) => {
  await t.preview('example/corner-shop', path);
  await t.page.setViewportSize(SIZE);
};

await open('index.html');
await shoot('report', t.page);

await t.shown().click('[data-filter="failed"]');
for (const failure of await t.shown().locator('td button').all()) await failure.click();
await shoot('details', t.page);

await open('sealed.html');
await t.details();
await shoot('sealed', t.page);

await open('coverage.html');
await shoot('coverage', t.page);

const file = await t.context.newPage();
await file.setViewportSize(SIZE);
await file.goto('https://github.com/example/corner-shop/blob/main/index.html');
await file.waitForSelector('.html-preview-button');
await file.addStyleTag({ content: `
  body { margin: 0; padding: 28px 36px; font: 14px system-ui, sans-serif; color: #1f2328; }
  body::before { content: 'corner-shop / index.html'; display: block; margin-bottom: 14px; font-size: 18px; font-weight: 600; }
  body > div { border: 1px solid #d1d9e0; border-radius: 8px 8px 0 0; background: #f6f8fa; gap: 8px; }
  pre { margin: 0; padding: 14px 18px; border: 1px solid #d1d9e0; border-top: 0; border-radius: 0 0 8px 8px; font: 12.5px/1.65 ui-monospace, Menlo, monospace; overflow: hidden; }
  a[data-testid] { display: block; padding: 5px 12px; border: 1px solid #d1d9e0; border-radius: 6px; font-size: 12px; color: inherit; text-decoration: none; background: #fff; }
  .html-preview-button { outline: 3px solid #1f6feb; outline-offset: 3px; }
` });
await shoot('button', file);

await file.setViewportSize({ width: 760, height: 560 });
await shoot('source', file);

await t.stop();

const icon = readFileSync(`${root}scripts/icon.svg`, 'utf8');
const browser = await chromium.launch({ channel: 'chromium' });
const page = await browser.newPage();
const wanted = process.argv.slice(2);
const draw = async (name, width, height, html) => {
  if (wanted.length && !wanted.includes(name)) return;
  await page.setViewportSize({ width, height });
  await page.setContent(`<!doctype html><style>
    * { box-sizing: border-box; } body { margin: 0; width: ${width}px; height: ${height}px; overflow: hidden; color: #fff; font-family: system-ui, sans-serif; background: linear-gradient(135deg, #0b1f44, #174ea6); }
    h1, p { margin: 0; } svg { display: block; }
  </style>${html}`);
  await page.waitForTimeout(150);
  await page.screenshot({ path: `${out}/${name}.png` });
};

const SLIDES = [
  ['2-sealed', 'sealed', 'Scripts run without network access', 'Chrome blocks the connections a page tries to make, and you see the list.'],
  ['3-interactive', 'details', 'Do what Markdown can’t', 'Search, filter, sort and open the details of a failed test, right on GitHub.'],
  ['4-coverage', 'coverage', 'Linked pages work too', 'Pages, styles, scripts and JSON data load from the same version of the repository.'],
  ['5-one-click', 'button', 'One click, right next to the file', 'Private repositories work with your GitHub session. No token needed.'],
];
const heading = (title, text) => `<div style="padding:34px 80px 0;height:134px"><h1 style="font-size:36px;line-height:1.2">${title}</h1><p style="margin-top:8px;font-size:19px;opacity:.85">${text}</p></div>`;
const shadow = 'border-radius:10px;box-shadow:0 14px 44px rgba(0,0,0,.5)';
const arrow = (size) => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12h15M13 6l6 6-6 6"/></svg>`;
await draw('1-preview', 1280, 800, `${heading('Turn HTML source on GitHub into the real page', 'Click Preview next to Raw. Private repositories work too, without a token.')}
  <img src="${shots.source}" style="position:absolute;left:60px;top:160px;width:640px;${shadow}">
  <img src="${shots.report}" style="position:absolute;left:470px;top:334px;width:750px;${shadow}">`);
for (const [name, shot, title, text] of SLIDES) {
  await draw(name, 1280, 800, `${heading(title, text)}
    <img src="${shots[shot]}" style="display:block;margin:12px 80px 0;width:1120px;height:630px;${shadow}">`);
}
const brand = (size, title, text, gap) => `<div style="display:flex;align-items:center;gap:${gap}px"><div style="width:${size}px;height:${size}px;flex:none">${icon.replace('<svg', '<svg width="100%" height="100%"')}</div><div><h1 style="font-size:${title}px;line-height:1.1">Repo HTML</h1><p style="margin-top:8px;font-size:${text}px;line-height:1.3;opacity:.9">HTML pages in your repository,<br>previewed and sealed off</p></div></div>`;
await draw('promo-small', 440, 280, `<h1 style="padding:20px 24px 0;font-size:31px;line-height:1.12">HTML on GitHub,<br>as a real page</h1>
  <pre style="position:absolute;left:24px;top:116px;width:172px;height:200px;margin:0;padding:14px;font:600 13px/1.6 ui-monospace,Menlo,monospace;color:#33415c;background:#fff;${shadow}">&lt;!doctype html&gt;
&lt;html&gt;
&lt;body&gt;
  &lt;h1&gt;Test rep
  &lt;table&gt;
  &lt;script&gt;</pre>
  <div style="position:absolute;left:222px;top:116px;width:240px;height:200px;background:url(${shots.report}) -14px -68px/620px auto;${shadow}"></div>
  <div style="position:absolute;left:184px;top:172px;width:50px;height:50px;border-radius:50%;background:#1f6feb;border:3px solid #fff;display:grid;place-items:center">${arrow(28)}</div>`);
await draw('promo-marquee', 1400, 560, `<div style="position:absolute;left:70px;top:190px">${brand(170, 68, 27, 22)}</div>
  <img src="${shots.report}" style="position:absolute;left:770px;top:80px;width:800px;border-radius:10px;box-shadow:0 14px 44px rgba(0,0,0,.45)">`);
// For the settings of the GitHub repository: the picture shown with shared links.
await draw('social-preview', 1280, 640, `<div style="position:absolute;left:64px;top:70px;display:flex;align-items:center;gap:20px"><div style="width:84px;height:84px">${icon.replace('<svg', '<svg width="100%" height="100%"')}</div><b style="font-size:40px">Repo HTML</b></div>
  <h1 style="position:absolute;left:64px;top:206px;width:470px;font-size:56px;line-height:1.12">HTML on GitHub, as a real page</h1>
  <p style="position:absolute;left:64px;top:420px;width:430px;font-size:27px;line-height:1.35;opacity:.9">One click, private repositories too. Scripts run without network access.</p>
  <img src="${shots.report}" style="position:absolute;left:560px;top:86px;width:860px;${shadow}">`);
await browser.close();

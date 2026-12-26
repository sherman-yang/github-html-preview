// Draws the pictures for the Chrome Web Store from the real extension and the
// made-up project in demo/. Run: npm run store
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
  repos: { 'example/flockwork': { files } },
  sites: { [LIBRARY.slice('https://'.length)]: { body: 'window.demoCharts = true;' } },
});
const shots = {};
const shoot = async (name, page) => {
  await page.waitForTimeout(400);
  shots[name] = `data:image/png;base64,${(await page.screenshot()).toString('base64')}`;
};

await t.preview('example/flockwork', 'index.html');
await t.page.setViewportSize(SIZE);
await t.page.waitForTimeout(4500); // until the flock has formed
await shoot('page', t.page);

await t.shown().click('text=Fish');
await t.shown().fill('#set-cohesion', '1.2');
await t.shown().evaluate(() => scrollTo({ top: document.querySelector('.lab').getBoundingClientRect().top + scrollY - 76, behavior: 'instant' }));
await t.page.waitForTimeout(3000);
await shoot('interactive', t.page);

await t.preview('example/flockwork', 'sealed.html');
await t.page.setViewportSize(SIZE);
await t.page.waitForTimeout(3000);
await t.details();
await shoot('sealed', t.page);

const file = await t.context.newPage();
await file.setViewportSize(SIZE);
await file.goto('https://github.com/example/flockwork/blob/main/index.html');
await file.waitForSelector('.html-preview-button');
await file.addStyleTag({ content: `
  body { margin: 0; padding: 28px 36px; font: 14px system-ui, sans-serif; color: #1f2328; }
  body::before { content: 'flockwork / index.html'; display: block; margin-bottom: 14px; font-size: 18px; font-weight: 600; }
  body > div { border: 1px solid #d1d9e0; border-radius: 8px 8px 0 0; background: #f6f8fa; gap: 8px; }
  pre { margin: 0; padding: 14px 18px; border: 1px solid #d1d9e0; border-top: 0; border-radius: 0 0 8px 8px; font: 12.5px/1.65 ui-monospace, Menlo, monospace; overflow: hidden; }
  a[data-testid] { display: block; padding: 5px 12px; border: 1px solid #d1d9e0; border-radius: 6px; font-size: 12px; color: inherit; text-decoration: none; background: #fff; }
  .html-preview-button { outline: 3px solid #1f6feb; outline-offset: 3px; }
` });
await shoot('button', file);

await t.settings({ sites: ['cdn.jsdelivr.net', 'fonts.googleapis.com', 'fonts.gstatic.com'] });
const options = await t.context.newPage();
await options.setViewportSize(SIZE);
await options.goto(`chrome-extension://${t.id}/options.html`);
await shoot('settings', options);
await t.stop();

const icon = readFileSync(`${root}scripts/icon.svg`, 'utf8');
const browser = await chromium.launch({ channel: 'chromium' });
const page = await browser.newPage();
const draw = async (name, width, height, html) => {
  await page.setViewportSize({ width, height });
  await page.setContent(`<!doctype html><style>
    * { box-sizing: border-box; } body { margin: 0; width: ${width}px; height: ${height}px; overflow: hidden; color: #fff; font-family: system-ui, sans-serif; background: linear-gradient(135deg, #0b1f44, #174ea6); }
    h1, p { margin: 0; } svg { display: block; }
  </style>${html}`);
  await page.waitForTimeout(150);
  await page.screenshot({ path: `${out}/${name}.png` });
};

const SLIDES = [
  ['1-preview', 'page', 'See HTML files on GitHub as finished pages', 'Scripts, styles, data and links work, always from the same version of the repository.'],
  ['2-interactive', 'interactive', 'Show your project in ways Markdown can’t', 'Live demos, sliders, charts and 3D views run right in the preview.'],
  ['3-one-click', 'button', 'One click, right next to the file', 'Private repositories work with your GitHub session. No token needed.'],
  ['4-sealed', 'sealed', 'Scripts run without network access', 'Chrome blocks the connections a page tries to make, and you see the list.'],
  ['5-control', 'settings', 'You decide what may load', 'Turn off scripts or outside libraries, or allow only the sites you list.'],
];
for (const [name, shot, title, text] of SLIDES) {
  await draw(name, 1280, 800, `<div style="padding:34px 80px 0;height:134px"><h1 style="font-size:36px;line-height:1.2">${title}</h1><p style="margin-top:8px;font-size:19px;opacity:.85">${text}</p></div>
    <img src="${shots[shot]}" style="display:block;margin:12px 80px 0;width:1120px;height:630px;border-radius:10px;box-shadow:0 14px 44px rgba(0,0,0,.45)">`);
}
const brand = (size, title, text, gap) => `<div style="display:flex;align-items:center;gap:${gap}px"><div style="width:${size}px;height:${size}px;flex:none">${icon.replace('<svg', '<svg width="100%" height="100%"')}</div><div><h1 style="font-size:${title}px;line-height:1.1">Repo HTML</h1><p style="margin-top:8px;font-size:${text}px;line-height:1.3;opacity:.9">HTML pages in your repository,<br>previewed and sealed off</p></div></div>`;
await draw('promo-small', 440, 280, `<div style="padding:84px 24px 0">${brand(104, 38, 18, 14)}</div>`);
await draw('promo-marquee', 1400, 560, `<div style="position:absolute;left:70px;top:190px">${brand(170, 68, 27, 22)}</div>
  <img src="${shots.page}" style="position:absolute;left:770px;top:80px;width:800px;border-radius:10px;box-shadow:0 14px 44px rgba(0,0,0,.45)">`);
await browser.close();

// Checks the extension on the real github.com with public files, and saves
// screenshots. Needs an internet connection. Run: npm run test:live
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright';

const PAGES = process.argv.slice(2).length ? process.argv.slice(2) : [
  'https://github.com/fruitcc/github-html-preview/blob/main/sample/report.html',
  'https://github.com/jquery/jquery-ui/blob/main/demos/accordion/default.html',
  'https://github.com/mdn/learning-area/blob/main/javascript/apis/fetching-data/can-store/index.html',
  'https://github.com/mrdoob/three.js/blob/r160/examples/webgl_geometry_cube.html',
  'https://github.com/twbs/examples/blob/main/color-modes/index.html',
];
const root = new URL('../', import.meta.url).pathname;
const extension = process.env.EXTENSION_DIR ?? `${root}extension`;
const out = `${root}test/.tmp/live`;
mkdirSync(out, { recursive: true });
const context = await chromium.launchPersistentContext('', {
  channel: 'chromium', headless: true, viewport: { width: 1280, height: 800 },
  args: [`--disable-extensions-except=${extension}`, `--load-extension=${extension}`],
});
let failed = 0;
for (const [i, url] of PAGES.entries()) {
  const page = await context.newPage();
  try {
    await page.goto(url, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('.html-preview-button', { timeout: 15_000 });
    await page.waitForTimeout(500);
    if (i === 0) await page.screenshot({ path: `${out}/github.png` });
    await page.click('.html-preview-button');
    const floating = await page.locator('.html-preview-floating').count();
    const viewer = page.frameLocator('.html-preview-overlay');
    await viewer.locator('#stage[aria-busy="false"]').waitFor({ timeout: 60_000 });
    await page.waitForTimeout(3000);
    const message = (await viewer.locator('.message').count()) ? await viewer.locator('.message').innerText() : '';
    if (message || floating) failed += 1;
    if (await viewer.locator('#details:not([hidden])').count()) await viewer.locator('#details').click();
    const details = await viewer.locator('#panel').innerText();
    if (details) await viewer.locator('#details').click();
    await page.screenshot({ path: `${out}/${i}.png` });
    console.log(`${message ? 'FAILED' : 'ok'} ${url}${floating ? ' (floating button)' : ''}\n${message || details}\n`);
  } catch (error) {
    failed += 1;
    await page.screenshot({ path: `${out}/${i}.png` }).catch(() => {});
    console.log(`FAILED ${url}\n${error.message}\n`);
  }
  await page.close();
}
await context.close();
process.exitCode = failed ? 1 : 0;

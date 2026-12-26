// Draws the PNG icons from icon.svg. Run: node scripts/icons.js
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';

const root = new URL('../', import.meta.url).pathname;
const svg = await readFile(`${root}scripts/icon.svg`, 'utf8');
const browser = await chromium.launch({ channel: 'chromium' });
const page = await browser.newPage();
for (const size of [16, 32, 48, 128]) {
  // Small icons have no room for the transparent border.
  const box = size === 128 ? '0 0 128 128' : '14 14 100 100';
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<style>body{margin:0}svg{display:block;width:100vw;height:100vh}</style>${svg.replace('0 0 128 128', box)}`);
  await page.screenshot({ path: `${root}extension/icons/icon${size}.png`, omitBackground: true });
}
await browser.close();

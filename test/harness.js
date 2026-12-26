// Starts Chromium with the extension, and sends every address on the internet
// to a server on this computer that plays GitHub, library sites and an
// attacker, and writes down every request and connection.

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import dgram from 'node:dgram';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import https from 'node:https';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright';

const ROOT = new URL('../', import.meta.url).pathname;
export const COMMIT = '4c81e5f09d3b7a62c5f1e8d40b96a7325fe1c0d8';
export const OLD_COMMIT = 'b'.repeat(39) + '2';
const SESSION = 'user_session=secret';

function certificate(folder) {
  const [key, cert] = [join(folder, 'key.pem'), join(folder, 'cert.pem')];
  execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', key, '-out', cert,
    '-days', '2', '-subj', '/CN=localhost'], { stdio: 'ignore' });
  return { key: readFileSync(key), cert: readFileSync(cert) };
}

const escapeHtml = (text) => text.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

/** repos: { 'owner/name': { private, ref, files, old } }, sites: { 'host/path': { body, type, cors, status } } */
export async function start({ repos, sites = {} }) {
  const requests = [];
  const connections = new Set();

  const github = (request, response, url) => {
    const signedIn = (request.headers.cookie ?? '').includes(SESSION);
    const [, owner, name, view, ...rest] = url.pathname.split('/').map(decodeURIComponent);
    const repo = repos[`${owner}/${name}`];
    if (!repo || (repo.private && !signedIn)) return response.writeHead(404).end('not found');
    const path = rest.join('/');
    if (view === 'raw') {
      const commit = rest[0];
      const file = path.slice(commit.length + 1);
      const files = commit === COMMIT ? repo.files : commit === OLD_COMMIT ? repo.old : null;
      if (files?.[file] === undefined) return response.writeHead(404).end('not found');
      const token = repo.private ? '?token=T0KEN' : '';
      const host = repo.lfs?.includes(file) ? 'media.githubusercontent.com/media' : 'raw.githubusercontent.com';
      return response.writeHead(302, { location: `https://${host}/${owner}/${name}/${path.split('/').map(encodeURIComponent).join('/')}${token}` }).end();
    }
    if (view === 'blob') {
      const ref = [repo.ref ?? 'main', COMMIT, OLD_COMMIT].find((r) => path.startsWith(`${r}/`));
      const file = path.slice((ref ?? '').length + 1);
      const commit = ref === OLD_COMMIT ? OLD_COMMIT : COMMIT;
      const files = commit === OLD_COMMIT ? repo.old : repo.files;
      if (!ref || files[file] === undefined) return response.writeHead(404).end('not found');
      const data = { payload: { route: { path: file, refInfo: { name: ref, currentOid: repo.noVersion ? '' : commit } } } };
      // What signed-in users get: a script instead of JSON, and one more element around the Raw link.
      const details = repo.signedInPage
        ? `<textarea>refInfo:{name:"main",currentOid:"${'0'.repeat(40)}"}</textarea><script>$R[1]={currentUser:null,path:"x",refInfo:$R[653]={name:${JSON.stringify(ref)},listCacheKey:"v0:1.0",canEdit:!1,currentOid:"${commit}"},n:1}</script>`
        : `<script type="application/json">${JSON.stringify(data)}</script>`;
      const raw = repo.noRaw ? '' : '<div class="x-ButtonGroup-ButtonGroup-y"><div><a data-testid="raw-button" href="raw">Raw</a></div></div>';
      return response.writeHead(200, {
        'content-type': 'text/html',
        // The part of GitHub's own policy that matters to an extension.
        'content-security-policy': "default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; frame-src viewscreen.githubusercontent.com",
      }).end(`<!doctype html><html data-color-mode="light"><body><div style="display:flex;justify-content:flex-end;padding:8px">${raw}</div>
        <pre>${escapeHtml(String(files[file]))}</pre>${details}</body></html>`);
    }
    return response.writeHead(200, { 'content-type': 'text/html' }).end('<h1>GitHub</h1>');
  };

  const raw = (request, response, url) => {
    const [, owner, name, commit, ...rest] = decodeURIComponent(url.pathname.replace(/^\/media/, '')).split('/');
    const repo = repos[`${owner}/${name}`];
    if (repo?.private && !url.searchParams.has('token')) return response.writeHead(404).end();
    const body = (commit === OLD_COMMIT ? repo?.old : repo?.files)?.[rest.join('/')];
    if (body === undefined) return response.writeHead(404).end();
    return response.writeHead(200, {
      'content-type': typeof body === 'string' ? 'text/plain; charset=utf-8' : 'application/octet-stream',
      'x-content-type-options': 'nosniff',
      'content-security-policy': "default-src 'none'; sandbox",
    }).end(body);
  };

  const profile = mkdtempSync(join(tmpdir(), 'repo-html-'));
  const server = https.createServer(certificate(profile), (request, response) => {
    const host = request.headers.host;
    const url = new URL(request.url, `https://${host}`);
    requests.push({ host, path: request.url, headers: request.headers, time: Date.now() });
    if (host === 'github.com') return github(request, response, url);
    if (['raw.githubusercontent.com', 'media.githubusercontent.com'].includes(host)) return raw(request, response, url);
    const file = sites[host + request.url];
    if (!file) return response.writeHead(host.endsWith('.evil') ? 200 : 404, { 'access-control-allow-origin': '*' }).end('');
    const headers = { 'content-type': file.type ?? 'text/javascript' };
    if (file.cors !== false) headers['access-control-allow-origin'] = '*';
    if (file.location) headers.location = file.location;
    return response.writeHead(file.status ?? 200, headers).end(file.body);
  });
  server.on('secureConnection', (socket) => socket.servername && connections.add(socket.servername));
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));

  const udp = dgram.createSocket('udp4');
  const packets = [];
  udp.on('message', (message) => packets.push(message.length));
  await new Promise((resolve) => udp.bind(0, '127.0.0.1', resolve));

  const extension = process.env.EXTENSION_DIR ?? `${ROOT}extension`;
  const context = await chromium.launchPersistentContext(profile, {
    channel: 'chromium',
    headless: true,
    viewport: { width: 1280, height: 800 },
    args: [
      `--disable-extensions-except=${extension}`,
      `--load-extension=${extension}`,
      `--host-resolver-rules=MAP * 127.0.0.1:${server.address().port}`,
      '--ignore-certificate-errors',
    ],
  });
  const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker'));
  const id = new URL(worker.url()).host;

  const helper = {
    context, worker, id, sites, requests, connections, packets, udpPort: udp.address().port,
    page: null,
    async signIn() {
      await context.addCookies([{ name: 'user_session', value: 'secret', domain: 'github.com', path: '/', secure: true, httpOnly: true, sameSite: 'Strict' }]);
    },
    async settings(values) {
      await worker.evaluate((v) => chrome.storage.local.set(v), { scripts: true, libraries: true, sites: [], ...values });
    },
    /** Opens a file page and clicks Preview. */
    async preview(repo, path, { ref = repos[repo].ref ?? 'main', hash = '' } = {}) {
      await helper.page?.close();
      helper.page = await context.newPage();
      helper.logs = [];
      helper.page.on('console', (message) => helper.logs.push(message.text()));
      await helper.page.goto(`https://github.com/${repo}/blob/${ref}/${path.split('/').map(encodeURIComponent).join('/')}${hash}`);
      requests.length = 0;
      connections.clear();
      packets.length = 0;
      await helper.page.click('.html-preview-button');
      return helper.settle();
    },
    viewer: () => helper.page.frames().find((frame) => frame.url().includes('/viewer.html')),
    /** The frame that holds the previewed page. */
    shown() {
      const box = helper.page.frames().find((frame) => frame.url().endsWith('/frame.html'));
      return box?.childFrames()[0];
    },
    /** Waits until the page is on screen, or a message replaced it. */
    async settle() {
      for (let i = 0; i < 150; i += 1) {
        const viewer = helper.viewer();
        const state = await viewer?.evaluate(() => {
          const heading = document.querySelector('.message h1')?.textContent;
          return { heading, busy: document.getElementById('stage').getAttribute('aria-busy') };
        }).catch(() => null);
        if (state?.heading && state.busy === 'false') return null;
        const frame = helper.shown();
        if (!state?.heading && frame && (await frame.evaluate(() => document.readyState).catch(() => '')) === 'complete') return frame;
        await helper.page.waitForTimeout(50);
      }
      throw new Error('The preview did not finish');
    },
    message: () => helper.viewer().evaluate(() => document.querySelector('.message')?.innerText ?? ''),
    notice: () => helper.viewer().evaluate(() => (document.getElementById('notice').hidden ? '' : document.getElementById('notice-text').textContent)),
    summary: () => helper.viewer().evaluate(() => document.getElementById('details').textContent),
    async details() {
      return helper.viewer().evaluate(() => {
        const panel = document.getElementById('panel');
        if (panel.hidden) document.getElementById('details').click();
        return panel.innerText;
      });
    },
    path: () => helper.viewer().evaluate(() => document.getElementById('path').textContent),
    outside: () => requests.filter(({ host }) => !/(^|\.)(github|githubusercontent)\.com$/.test(host) && !/google/.test(host)),
    async stop() {
      await context.close();
      server.closeAllConnections();
      server.close();
      udp.close();
      rmSync(profile, { recursive: true, force: true });
    },
  };
  return helper;
}

/** Fails if anything reached a site other than GitHub since the preview was opened. */
export function assertNothingLeft(t) {
  assert.deepEqual(t.outside().map((r) => r.host + r.path), []);
  assert.deepEqual([...t.connections].filter((host) => /\.(evil|example)$/.test(host)), []);
  assert.deepEqual(t.packets, []);
}

/** Waits until `check` returns something truthy, and returns it. */
export async function until(check, what = 'condition') {
  for (let i = 0; i < 100; i += 1) {
    const result = await check();
    if (result) return result;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  throw new Error(`Timed out: ${what}`);
}

// The viewer: a bar on top, the previewed page below. It is the only part that
// talks to the network, and it checks every request coming from the page.

import { REPO_ORIGIN, encodePath, isHtmlPath, repoAddress, resolveAddress } from './lib/address.js';
import { Builder } from './lib/builder.js';
import { findRepository } from './lib/repository.js';
import { isAuthorized, loadSettings, onSettingsChanged, saveSettings, siteAllowed } from './lib/settings.js';
import { Sources } from './lib/sources.js';

const $ = (id) => document.getElementById(id);
const parameters = new URLSearchParams(location.hash.slice(1));
if (parameters.get('theme')) document.documentElement.dataset.theme = parameters.get('theme');

const MAX_REPORTS = 500;
const MAX_REDIRECTS = 5;

let settings;
let repo = null;
let bridge = '';
let entries = []; // pages visited in this preview: { path, hash, hold }
const libraries = new Map(); // files from other sites, downloaded once per preview
let current = -1;
let preview = null; // the page on screen: { builder, sources, frame, reports, extra, path }
let runUnsealed = false; // the user chose to run scripts although preloading is on

// ---- Preloading guard (see background.js) ----

let guard = null;
let guardAnswer = null;

function connectGuard() {
  guard = chrome.runtime.connect({ name: 'viewer' });
  guardAnswer = new Promise((resolve) => guard.onMessage.addListener(({ sealed }) => resolve(sealed)));
  guard.postMessage('seal');
  guard.onDisconnect.addListener(connectGuard);
}
const isSealed = () => Promise.race([guardAnswer, new Promise((resolve) => setTimeout(resolve, 5000, false))]);

// ---- Showing pages ----

/** Shows entry `index`. `extra` lists addresses the user allowed for this page. */
async function show(index, extra = []) {
  stopPreview();
  current = index;
  const entry = entries[index];
  const reports = new Map();
  const sources = new Sources(repo, settings, { libraries, hold: entry.hold, allowed: extra });
  const mine = { sources, reports, extra, path: entry.path, frame: null, builder: null };
  preview = mine;
  updateBar();
  hideNotice();
  setMessage('Loading preview…');

  const sealed = await isSealed();
  if (preview !== mine) return;
  const scripts = settings.scripts && (sealed || runUnsealed);
  mine.scripts = scripts;
  mine.builder = new Builder(sources, (report) => preview === mine && addReport(report), { scripts, bridge, extra });

  let page;
  try {
    page = await mine.builder.build(entry.path);
  } catch (error) {
    if (preview === mine) failure(error, entry.path);
    return;
  }
  if (preview !== mine) return;
  if (page.redirect) return redirectTo(entry, page.redirect);

  $('path').title = page.title ? `${page.title} — ${entry.path}` : entry.path;
  render(mine, page.html, entry.hash);
  if (settings.scripts && !scripts) offerUnsealed();
}

function redirectTo(entry, address) {
  entry.redirects = (entry.redirects ?? 0) + 1;
  if (entry.redirects > MAX_REDIRECTS) {
    failure(new Error('The page forwards to other pages without end.'), entry.path);
    return;
  }
  entry.path = address.path;
  entry.hash = address.hash;
  show(current);
}

function render(mine, html, hash) {
  const frame = document.createElement('iframe');
  frame.src = 'frame.html';
  frame.title = 'Preview';
  mine.frame = frame;
  mine.start = () => {
    frame.contentWindow.postMessage({ html }, '*');
    mine.hash = hash;
  };
  $('stage').replaceChildren(frame);
  $('stage').setAttribute('aria-busy', 'false');
}

function stopPreview() {
  preview?.sources.stop();
  preview = null;
  $('stage').replaceChildren();
}

function setMessage(title, detail = '') {
  const box = document.createElement('div');
  box.className = 'message';
  const heading = document.createElement('h1');
  heading.textContent = title;
  const text = document.createElement('p');
  text.textContent = detail;
  box.append(heading, text);
  $('stage').replaceChildren(box);
  $('stage').setAttribute('aria-busy', String(title.endsWith('…')));
}

function failure(error, path) {
  if (error.reason === 'missing') setMessage('File not found', `${path} is not in this version of the repository.`);
  else setMessage('This page can’t be previewed', error.message);
}

/** With `hold`, libraries that this preview has not downloaded yet wait for the user. */
function open(path, hash = '', hold = false) {
  entries = [...entries.slice(0, current + 1), { path, hash, hold }];
  show(entries.length - 1);
}

/** Opens a link to an HTML file, but keeps the current page if the file is missing. */
async function openLink(mine, address) {
  let path = address.path;
  if (path === '' || path.endsWith('/')) path += 'index.html';
  if (!isHtmlPath(path)) return openOnGitHub(mine, path, address.hash);
  try {
    // A separate Sources object, so this page's file limit does not matter.
    const check = new Sources(repo, settings);
    await check.load({ kind: 'repo', path, id: repoAddress(path) });
  } catch (error) {
    if (preview === mine) showNotice(`${path}: ${error.message}`, []);
    return;
  }
  // Without scripts, only the user can have followed the link.
  if (preview === mine) open(path, address.hash, mine.scripts || entries[current].hold);
}

/**
 * Opens a file on GitHub in a new tab. A script could ask for this without a click,
 * so then the user decides.
 */
function openOnGitHub(mine, path, hash = '') {
  const { owner, name, commit } = repo;
  const url = `https://github.com/${encodePath(`${owner}/${name}`)}/blob/${commit}/${encodePath(path)}${hash}`;
  const openTab = () => window.open(url, '_blank', 'noopener');
  if (navigator.userActivation.isActive || !mine.scripts) return openTab();
  showNotice(`The page wants to open ${path} on GitHub`, [{
    label: 'Open on GitHub',
    run() {
      hideNotice();
      openTab();
    },
  }]);
}

// ---- Requests from the page. Everything in them is untrusted. ----

const ANSWERS = {
  async read({ sources }, { url, base }) {
    const address = resolveAddress(url, base, repo);
    if (address.kind !== 'repo') return { outside: true };
    const { bytes, type } = await sources.load(address);
    return { ok: true, bytes: bytes.slice().buffer, type };
  },
  script: async ({ builder }, { url, base }) => ({ ok: true, address: await builder.scriptUrl(url, base) }),
  style: async ({ builder }, { url, base }) => ({ ok: true, text: await builder.styleText(url, base) }),
  frame: async ({ builder }, { url, base }) => ({ ok: true, ...(await builder.framePage(url, base)) }),
  module: async ({ builder }, { url, base }) => ({ ok: true, ...(await builder.moduleGraph(url, base)) }),
};

const EVENTS = {
  ready: (mine) => mine.start?.(),
  loaded(mine) {
    if (mine.hash) mine.frame.contentWindow.postMessage({ htmlPreviewHash: mine.hash }, '*');
    mine.hash = '';
  },
  open(mine, { url, base, newTab }) {
    const address = resolveAddress(url, base, repo);
    if (address.kind !== 'repo') {
      if (address.kind !== 'inline') showNotice(`Link to another site: ${address.url}`, [copyAction(address.url)]);
    } else if (newTab) {
      openOnGitHub(mine, address.path, address.hash);
    } else {
      openLink(mine, address);
    }
  },
  async blocked(mine, { url, base, use }) {
    const address = resolveAddress(url, base, repo);
    if (address.kind === 'inline') return;
    const script = address.kind === 'site' && /^script/.test(use);
    addReport({
      kind: 'blocked',
      url: address.kind === 'repo' ? address.path : address.url,
      reason: script
        ? 'A running script asked for this library. Its address may contain page data.'
        : 'Blocked: the page tried to connect to another address',
      runtime: script,
      host: address.host,
    });
  },
  escape: () => close(),
  jump: (mine, { url }) => leftPage(url),
  left: () => leftPage(),
};

window.addEventListener('message', async (event) => {
  const mine = preview;
  const request = event.data?.htmlPreview;
  if (!mine?.frame || event.source !== mine.frame.contentWindow || typeof request !== 'object') return;
  const data = {
    url: String(request.url ?? ''),
    base: String(request.base ?? REPO_ORIGIN),
    use: String(request.use ?? ''),
    newTab: request.newTab === true,
  };
  if (Object.hasOwn(EVENTS, request.op)) {
    EVENTS[request.op](mine, data);
  } else if (Object.hasOwn(ANSWERS, request.op) && event.ports[0]) {
    let answer;
    try {
      answer = await ANSWERS[request.op](mine, data);
    } catch (error) {
      answer = { ok: false };
      const address = resolveAddress(data.url, data.base, repo);
      if (preview === mine) {
        addReport({
          kind: error.reason === 'missing' ? 'missing' : 'failed',
          url: address.path ?? address.url ?? data.url,
          reason: error.message,
        });
      }
    }
    event.ports[0].postMessage(answer);
  }
});

let leaving = 0;
function leftPage(url = '') {
  clearTimeout(leaving);
  const mine = preview;
  // Both signals can arrive for one jump; the one with an address wins.
  leaving = setTimeout(() => {
    if (preview !== mine) return;
    const target = /^https?:/.test(url) ? ` to ${url}` : '';
    showNotice(`A script tried to leave this page${target}. Chrome stopped it.`, [
      { label: 'Reload preview', run: () => show(current) },
    ]);
  }, url ? 0 : 150);
}

// ---- Reports ----

const GROUPS = [
  ['held', 'Libraries waiting for you: another page opened this one', 'waiting'],
  ['blocked', 'Blocked', 'blocked'],
  ['missing', 'Missing from the repository', 'missing'],
  ['failed', 'Could not be downloaded', 'failed'],
  ['warning', 'Warnings', 'warnings'],
  ['library', 'Libraries downloaded from other sites', 'libraries'],
];

function addReport(report) {
  const { reports } = preview;
  const key = `${report.kind} ${report.url}`;
  if (reports.has(key) || reports.size >= MAX_REPORTS) return;
  // The policy also reports what the builder has already listed.
  const listed = ['failed', 'held'].some((kind) => reports.has(`${kind} ${report.url}`));
  if (report.kind === 'blocked' && !report.runtime && listed) return;
  reports.set(key, report);
  updateDetails();
}

function updateDetails() {
  const reports = [...(preview?.reports.values() ?? [])];
  const groups = GROUPS.map(([kind, title, short]) => ({ title, short, items: reports.filter((r) => r.kind === kind) }))
    .filter((group) => group.items.length);
  $('load').hidden = !reports.some((report) => report.kind === 'held');
  const button = $('details');
  button.hidden = groups.length === 0;
  button.textContent = groups
    .map(({ short, items }) => `${items.length} ${items.length === 1 ? short.replace(/ies$/, 'y').replace(/s$/, '') : short}`)
    .join(' · ');
  if (!groups.length) return togglePanel(false);
  if ($('panel').hidden) return;
  $('panel').replaceChildren(...groups.flatMap(({ title, items }) => {
    const heading = document.createElement('h2');
    heading.textContent = title;
    const list = document.createElement('ul');
    list.append(...items.map(reportItem));
    return [heading, list];
  }));
}

function reportItem(report) {
  const item = document.createElement('li');
  const url = document.createElement('code');
  url.textContent = readable(report.url);
  item.append(url);
  if (report.reason) {
    const reason = document.createElement('span');
    reason.className = 'reason';
    reason.textContent = report.reason;
    item.append(reason);
  }
  if (report.host) addSiteAction(item, report);
  return item;
}

/** Shows repository addresses as paths. Pages can also report malformed ones. */
function readable(url) {
  if (!url.startsWith(`${REPO_ORIGIN}/`)) return url;
  const path = url.slice(REPO_ORIGIN.length + 1);
  try {
    return decodeURIComponent(path);
  } catch {
    return path;
  }
}

/** Offers what the user can do about a library that was not loaded. */
async function addSiteAction(item, report) {
  const { host, url, runtime, cause } = report;
  const button = document.createElement('button');
  if (!settings.libraries) return;
  if (!siteAllowed(host, settings)) {
    if (cause !== 'blocked' && !runtime) return;
    button.textContent = 'Site list…';
    button.onclick = () => openSettings();
  } else if (runtime && (settings.sites.includes(host) || (await isAuthorized(host)))) {
    button.textContent = 'Allow and reload';
    button.title = 'Downloads exactly this address. Check that it contains nothing private.';
    button.onclick = () => show(current, [...(preview?.extra ?? []), url]);
  } else if ((runtime || cause === 'failed') && !(await isAuthorized(host))) {
    button.textContent = `Authorize ${host}…`;
    button.onclick = () => openSettings(host);
  } else {
    return;
  }
  item.append(button);
}

function openSettings(host = '') {
  guard.postMessage({ settings: host });
}

// ---- Bar ----

function togglePanel(visible) {
  $('panel').hidden = !visible;
  $('details').setAttribute('aria-expanded', String(visible));
  if (visible) updateDetails();
}

function updateBar() {
  const entry = entries[current];
  $('back').disabled = current <= 0;
  $('forward').disabled = current >= entries.length - 1;
  $('path').textContent = entry?.path ?? '';
  $('path').title = entry?.path ?? '';
  $('version').textContent = repo ? `@ ${repo.commit.slice(0, 7)}` : '';
  $('version').title = repo?.commit ?? '';
  $('scripts').checked = settings.scripts;
  $('libraries').checked = settings.libraries;
  updateDetails();
}

function showNotice(text, actions) {
  $('notice-text').textContent = text;
  $('notice-actions').replaceChildren(
    ...[...actions, { label: 'Dismiss', run: hideNotice }].map(({ label, run }) => {
      const button = document.createElement('button');
      button.textContent = label;
      button.onclick = () => run(button);
      return button;
    }),
  );
  $('notice').hidden = false;
}

function hideNotice() {
  $('notice').hidden = true;
}

const copyAction = (url) => ({
  label: 'Copy address',
  run(button) {
    // The clipboard API is not available in frames, so copy a selection instead.
    const field = document.createElement('textarea');
    field.value = url;
    document.body.append(field);
    field.select();
    document.execCommand('copy');
    field.remove();
    button.textContent = 'Copied';
  },
});

function offerUnsealed() {
  showNotice(
    'Scripts are off. Another extension or a policy keeps Chrome’s page preloading on, so a script could reveal small pieces of data through site names.',
    [{ label: 'Run scripts anyway', run: () => { runUnsealed = true; show(current); } }],
  );
}

const close = () => window.parent.postMessage('html-preview-close', 'https://github.com');

$('back').onclick = () => show(current - 1);
$('forward').onclick = () => show(current + 1);
$('reload').onclick = () => (repo ? show(current) : start());
$('load').onclick = () => {
  entries[current].hold = false;
  show(current);
};
$('details').onclick = () => togglePanel($('panel').hidden);
$('settings').onclick = () => openSettings();
$('close').onclick = close;
$('scripts').onchange = (event) => saveSettings({ scripts: event.target.checked });
$('libraries').onchange = (event) => saveSettings({ libraries: event.target.checked });
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') close();
});
onSettingsChanged(async () => {
  settings = await loadSettings();
  if (current >= 0) show(current);
});
chrome.permissions.onAdded.addListener(() => current >= 0 && show(current));

// ---- Start ----

async function start() {
  try {
    setMessage('Loading preview…');
    const found = await findRepository(parameters.get('url') ?? '');
    repo = found.repo;
    open(found.path, parameters.get('hash') ?? '');
  } catch (error) {
    setMessage('This page can’t be previewed', error.message);
  }
}

settings = await loadSettings();
bridge = (await (await fetch('bridge.js')).text()).trim();
connectGuard();
setInterval(() => guard.postMessage('here'), 20_000);
updateBar();
window.focus(); // so that Escape works at once
start();

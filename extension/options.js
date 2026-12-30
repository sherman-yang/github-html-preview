import {
  authorizedSites, loadSettings, onSettingsChanged, parseSite, saveSettings, sitePattern,
} from './lib/settings.js';

const $ = (id) => document.getElementById(id);
$('version').textContent = `v${chrome.runtime.getManifest().version}`;
let settings = await loadSettings();

function listItem(text, label, action) {
  const item = document.createElement('li');
  const name = document.createElement('span');
  name.textContent = text;
  const button = document.createElement('button');
  button.textContent = label;
  button.setAttribute('aria-label', `${label} ${text}`);
  button.onclick = action;
  item.append(name, button);
  return item;
}

function emptyItem(text) {
  const item = document.createElement('li');
  item.className = 'empty';
  item.textContent = text;
  return item;
}

async function draw() {
  $('scripts').checked = settings.scripts;
  $('libraries').checked = settings.libraries;
  if (!settings.libraries) $('mode').textContent = 'Loading libraries is turned off.';
  else if (settings.sites.length) $('mode').textContent = 'Only these sites are allowed:';
  else $('mode').textContent = 'All sites are allowed. Add a site to allow only the sites on this list.';

  $('sites').replaceChildren(...settings.sites.map((site) => listItem(site, 'Remove', () => removeSite(site))));
  const authorized = await authorizedSites();
  $('authorized').replaceChildren(
    ...(authorized.length
      ? authorized.map((site) => listItem(site, 'Revoke', () => chrome.permissions.remove({ origins: [sitePattern(site)] })))
      : [emptyItem('None')]),
  );
}

function removeSite(site) {
  const sites = settings.sites.filter((item) => item !== site);
  if (sites.length === 0 && !confirm('This is the last site on the list. Without it, all sites are allowed. Remove it?')) return;
  saveSettings({ sites });
}

$('add').onsubmit = (event) => {
  event.preventDefault();
  const site = parseSite($('site').value);
  $('error').textContent = site ? '' : 'Enter a site name such as cdn.example.com. Only https sites are supported.';
  if (!site) return;
  $('site').value = '';
  if (!settings.sites.includes(site)) saveSettings({ sites: [...settings.sites, site].sort() });
};
for (const name of ['scripts', 'libraries']) {
  $(name).onchange = (event) => saveSettings({ [name]: event.target.checked });
}

function drawRequest() {
  const host = parseSite(new URLSearchParams(location.hash.slice(1)).get('authorize') ?? '');
  $('request').hidden = !host;
  if (!host) return;
  $('request-host').textContent = host;
  $('authorize').textContent = `Authorize ${host}`;
  $('authorize').onclick = async () => {
    if (await chrome.permissions.request({ origins: [sitePattern(host)] })) {
      history.replaceState(null, '', location.pathname);
      drawRequest();
    }
  };
}

onSettingsChanged(async () => {
  settings = await loadSettings();
  draw();
});
chrome.permissions.onAdded.addListener(draw);
chrome.permissions.onRemoved.addListener(draw);
window.addEventListener('hashchange', drawRequest);
drawRequest();
draw();

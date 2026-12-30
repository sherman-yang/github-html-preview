import { loadSettings, saveSettings } from './lib/settings.js';

document.getElementById('version').textContent = `v${chrome.runtime.getManifest().version}`;
const settings = await loadSettings();
for (const name of ['scripts', 'libraries']) {
  const box = document.getElementById(name);
  box.checked = settings[name];
  box.onchange = () => saveSettings({ [name]: box.checked });
}
const count = settings.sites.length;
document.getElementById('mode').textContent =
  count === 0 ? 'From all sites' : `Only from ${count} ${count === 1 ? 'site' : 'sites'}`;
document.getElementById('settings').onclick = () => chrome.runtime.openOptionsPage();

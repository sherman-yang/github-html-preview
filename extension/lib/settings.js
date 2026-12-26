// Settings live in chrome.storage.local, on this computer only.

const DEFAULTS = {
  scripts: true, // run the JavaScript of previewed pages
  libraries: true, // download libraries from other sites
  sites: [], // empty: every site is allowed; otherwise only these
};

export async function loadSettings() {
  return { ...DEFAULTS, ...(await chrome.storage.local.get(DEFAULTS)) };
}

export function saveSettings(changes) {
  return chrome.storage.local.set(changes);
}

export function onSettingsChanged(listener) {
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'local') listener(changes);
  });
}

/** Whether the settings let the extension download from this site. */
export function siteAllowed(host, settings) {
  return settings.libraries && (settings.sites.length === 0 || settings.sites.includes(host));
}

/** Turns user input ("https://CDN.example.com/x") into a site name, or null. */
export function parseSite(input) {
  const text = input.trim();
  if (!text) return null;
  try {
    const url = new URL(/^[a-z]+:\/\//i.test(text) ? text : `https://${text}`);
    const plain = url.protocol === 'https:' && !url.port && !url.username;
    return plain && /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(url.hostname) ? url.hostname : null;
  } catch {
    return null;
  }
}

/** Sites the user has authorized one by one in Chrome's permission prompt. */
export async function authorizedSites() {
  const required = chrome.runtime.getManifest().host_permissions;
  const { origins = [] } = await chrome.permissions.getAll();
  return origins
    .filter((origin) => !required.includes(origin))
    .map((origin) => origin.replace(/^https:\/\//, '').replace(/\/\*$/, ''))
    .sort();
}

export const sitePattern = (host) => `https://${host}/*`;

export function isAuthorized(host) {
  return chrome.permissions.contains({ origins: [sitePattern(host)] });
}

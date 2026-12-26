// Keeps Chrome's page preloading off while a preview is open.
//
// Before Chrome blocks a request, preloading may already have looked up the
// site's name and connected to it. A script could hide data in such a name.
// Each viewer keeps a port open; when the last one closes, the user's own
// setting comes back.

const preloading = chrome.privacy.network.networkPredictionEnabled;
const viewers = new Set();

async function turnOff() {
  const { levelOfControl } = await preloading.get({});
  if (/^controllable_by_this|^controlled_by_this/.test(levelOfControl)) await preloading.set({ value: false });
  return (await preloading.get({})).value === false;
}

const restore = () => preloading.clear({});

chrome.runtime.onConnect.addListener((port) => {
  if (port.name !== 'viewer' || port.sender?.id !== chrome.runtime.id) return;
  viewers.add(port);
  const answer = () => turnOff().then((sealed) => port.postMessage({ sealed }), () => port.postMessage({ sealed: false }));
  // Viewers also send a message now and then, which keeps this worker running.
  port.onMessage.addListener((message) => {
    if (message === 'seal') answer();
    if (typeof message?.settings === 'string') openSettings(message.settings);
  });
  port.onDisconnect.addListener(() => {
    viewers.delete(port);
    if (viewers.size === 0) restore();
  });
});

/** Opens the settings page, optionally with a question about one site. */
function openSettings(site) {
  const hash = site ? `#authorize=${encodeURIComponent(site)}` : '';
  chrome.tabs.create({ url: chrome.runtime.getURL(`options.html${hash}`) });
}

// A crash or update can leave the setting off with no viewer open.
const restoreIfUnused = () => setTimeout(() => viewers.size === 0 && restore(), 2000);
chrome.runtime.onStartup.addListener(restoreIfUnused);
chrome.runtime.onInstalled.addListener(restoreIfUnused);

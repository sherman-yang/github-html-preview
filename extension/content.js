// Adds the Preview button to HTML file pages on GitHub and opens the viewer.
// It reads only the page address and the position of GitHub's Raw button.

(() => {
  const FALLBACK_DELAY_MS = 3000;
  const VIEWER_ORIGIN = new URL(chrome.runtime.getURL('')).origin;
  let overlay = null;
  let button = null;
  let address = '';
  let arrivedAt = 0;
  let scheduled = false;

  const isHtmlFilePage = () => /^\/[^/]+\/[^/]+\/blob\/.+\.html?$/i.test(location.pathname);

  function createButton() {
    const element = document.createElement('button');
    element.type = 'button';
    element.className = 'html-preview-button';
    element.textContent = 'Preview';
    element.title = 'Preview this HTML file';
    element.addEventListener('click', openViewer);
    return element;
  }

  /** Keeps the button in place: GitHub redraws its toolbar without loading a new page. */
  function update() {
    scheduled = false;
    if (address !== location.pathname) {
      address = location.pathname;
      arrivedAt = Date.now();
      closeViewer();
      setTimeout(schedule, FALLBACK_DELAY_MS);
    }
    if (!isHtmlFilePage()) {
      button?.remove();
      return;
    }
    const raw = [...document.querySelectorAll('a[data-testid="raw-button"], a#raw-url')].find((link) => link.offsetParent);
    button ??= createButton();
    if (raw) {
      const group = raw.closest('[class*="ButtonGroup-ButtonGroup"]') ?? raw.parentElement;
      if (button.nextElementSibling === group) return;
      button.classList.remove('html-preview-floating');
      group.before(button);
    } else if (Date.now() - arrivedAt >= FALLBACK_DELAY_MS && !button.isConnected) {
      button.classList.add('html-preview-floating');
      document.body.append(button);
    }
  }

  function schedule() {
    if (scheduled) return;
    scheduled = true;
    requestAnimationFrame(update);
  }

  function theme() {
    const { colorMode } = document.documentElement.dataset;
    if (colorMode === 'light' || colorMode === 'dark') return colorMode;
    return matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }

  function openViewer() {
    if (overlay) return;
    const parameters = new URLSearchParams({
      url: location.origin + location.pathname,
      theme: theme(),
      hash: /^#L\d/.test(location.hash) ? '' : location.hash,
    });
    overlay = document.createElement('iframe');
    overlay.className = 'html-preview-overlay';
    overlay.title = 'HTML preview';
    overlay.src = `${chrome.runtime.getURL('viewer.html')}#${parameters}`;
    document.documentElement.classList.add('html-preview-open');
    document.body.append(overlay);
  }

  function closeViewer() {
    if (!overlay) return;
    overlay.remove();
    overlay = null;
    document.documentElement.classList.remove('html-preview-open');
    button?.focus();
  }

  window.addEventListener('message', (event) => {
    if (overlay && event.source === overlay.contentWindow && event.origin === VIEWER_ORIGIN && event.data === 'html-preview-close') {
      closeViewer();
    }
  });
  new MutationObserver(schedule).observe(document.documentElement, { childList: true, subtree: true });
  window.addEventListener('popstate', schedule);
  update();
})();

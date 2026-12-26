// Finds out which repository, version and file a GitHub page shows.

/** Reads a file page such as https://github.com/owner/name/blob/main/docs/page.html. */
export async function findRepository(address) {
  const url = new URL(address);
  const [, owner, name, view] = url.pathname.split('/');
  if (url.origin !== 'https://github.com' || view !== 'blob') throw new Error('This is not a GitHub file page.');

  let response;
  try {
    response = await fetch(url.origin + url.pathname, { credentials: 'include', headers: { accept: 'text/html' } });
  } catch {
    throw new Error('GitHub could not be reached. Check your connection and try again.');
  }
  if (response.status === 404) throw new Error('GitHub can’t find this file. For a private repository, check that you are signed in.');
  if (!response.ok) throw new Error(`GitHub returned an error (${response.status}).`);

  const page = new DOMParser().parseFromString(await response.text(), 'text/html');
  const found = fromPageData(page) ?? fromPageScript(page, url) ?? fromPermalink(page);
  if (!found) throw new Error('Could not find out which version of the file this is. GitHub may ask you to sign in, or its page may have changed.');
  return { repo: { owner: decodeURIComponent(owner), name: decodeURIComponent(name), commit: found.commit, ref: found.ref }, path: found.path };
}

const isCommit = (value) => typeof value === 'string' && /^([0-9a-f]{40}|[0-9a-f]{64})$/.test(value);

/** Signed out, GitHub puts the details of the file into the page as JSON. */
function fromPageData(page) {
  for (const script of page.querySelectorAll('script[type="application/json"]')) {
    if (!script.textContent.includes('"currentOid"')) continue;
    let data;
    try {
      data = JSON.parse(script.textContent);
    } catch {
      continue;
    }
    const queue = [data];
    while (queue.length) {
      const value = queue.shift();
      if (!value || typeof value !== 'object') continue;
      if (typeof value.path === 'string' && isCommit(value.refInfo?.currentOid)) {
        return { path: value.path, commit: value.refInfo.currentOid, ref: value.refInfo.name ?? '' };
      }
      queue.push(...Object.values(value));
    }
  }
  return null;
}

/** Signed in, the same details are part of a script: refInfo:$R[1]={name:"main",...,currentOid:"..."}. */
function fromPageScript(page, url) {
  const pattern = /"?refInfo"?:(?:\$R\[\d+\]=)?\{"?name"?:("(?:[^"\\]|\\.)*")[^{}]*?"?currentOid"?:"([0-9a-f]{40,64})"/;
  const address = url.pathname.split('/').slice(4).map(decodeURIComponent).join('/');
  for (const script of page.querySelectorAll('script:not([src])')) {
    const match = pattern.exec(script.textContent);
    if (!match || !isCommit(match[2])) continue;
    const ref = JSON.parse(match[1]);
    if (address.startsWith(`${ref}/`)) return { path: address.slice(ref.length + 1), commit: match[2], ref };
  }
  return null;
}

/** The "copy permalink" shortcut link also names the exact version. */
function fromPermalink(page) {
  const href = page.querySelector('a.js-permalink-shortcut, a[data-hotkey~="y"]')?.getAttribute('href');
  const match = /^(?:https:\/\/github\.com)?\/[^/]+\/[^/]+\/blob\/([0-9a-f]{40,64})\/([^?#]+)/.exec(href ?? '');
  return match ? { commit: match[1], path: decodeURIComponent(match[2]), ref: '' } : null;
}

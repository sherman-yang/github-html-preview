// Decides what an address in a previewed page refers to.
//
// Files of the previewed repository get addresses under REPO_ORIGIN, a name
// that can never exist on the network (RFC 2606 reserves ".invalid").

export const REPO_ORIGIN = 'https://repo.invalid';

/** Address of a repository file, e.g. "docs/a b.html" -> "https://repo.invalid/docs/a%20b.html". */
export function repoAddress(path) {
  return `${REPO_ORIGIN}/${encodePath(path)}`;
}

export function encodePath(path) {
  return path.split('/').map(encodeURIComponent).join('/');
}

/** Decodes a URL path. Returns null if it could step outside the repository. */
function decodePath(pathname) {
  let path;
  try {
    path = decodeURIComponent(pathname.replace(/^\//, ''));
  } catch {
    return null;
  }
  const segments = path.split('/');
  // An encoded "%2F" can hide ".." from the URL parser, so check again here.
  const unsafe = segments.some(
    (s, i) => s === '.' || s === '..' || (s === '' && i !== segments.length - 1),
  );
  return unsafe || path.includes('\0') || path.includes('\\') ? null : path;
}

/** Removes the "<version>/" prefix if it names the version being previewed. */
function stripVersion(rest, repo) {
  const names = [repo.commit];
  if (repo.ref) names.push(repo.ref, `refs/heads/${repo.ref}`, `refs/tags/${repo.ref}`);
  for (const name of names) {
    const prefix = `${encodePath(name)}/`;
    if (rest.startsWith(prefix)) return rest.slice(prefix.length);
  }
  return null;
}

/** Path inside the repository for a full GitHub address of the same version, else null. */
function githubPath(url, repo) {
  const parts = url.pathname.split('/');
  const sameRepo =
    parts[1]?.toLowerCase() === repo.owner.toLowerCase() &&
    parts[2]?.toLowerCase() === repo.name.toLowerCase();
  if (!sameRepo) return null;
  if (url.hostname === 'raw.githubusercontent.com') return stripVersion(parts.slice(3).join('/'), repo);
  if (url.hostname === 'github.com' && ['blob', 'raw'].includes(parts[3])) {
    return stripVersion(parts.slice(4).join('/'), repo);
  }
  return null;
}

/**
 * Classifies an address.
 *   { kind: 'repo', path, id, hash }  a file of the same repository and version
 *   { kind: 'site', url, id, host }   an https address on another site
 *   { kind: 'inline' }                data:, blob:, about: or an empty value
 *   { kind: 'other', url }            anything else (http:, mailto:, invalid, ...)
 */
export function resolveAddress(ref, base, repo) {
  const text = String(ref ?? '').trim();
  if (!text || /^(data|blob|about|javascript):/i.test(text)) return { kind: 'inline' };
  let url;
  try {
    url = new URL(text, base);
  } catch {
    return { kind: 'other', url: text };
  }
  const inRepo = url.origin === REPO_ORIGIN ? url.pathname : githubPath(url, repo);
  if (inRepo !== null) {
    const path = decodePath(inRepo);
    if (path === null) return { kind: 'other', url: text };
    return { kind: 'repo', path, id: repoAddress(path), hash: url.hash };
  }
  if (url.protocol !== 'https:' || url.username || url.password) return { kind: 'other', url: url.href };
  const hash = url.hash;
  url.hash = '';
  return { kind: 'site', url: url.href, id: url.href, host: url.hostname, hash };
}

const TYPES = {
  html: 'text/html', htm: 'text/html', css: 'text/css', js: 'text/javascript', mjs: 'text/javascript',
  json: 'application/json', geojson: 'application/json', map: 'application/json', csv: 'text/csv',
  tsv: 'text/tab-separated-values', txt: 'text/plain', md: 'text/markdown', xml: 'application/xml',
  svg: 'image/svg+xml', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif',
  webp: 'image/webp', avif: 'image/avif', ico: 'image/x-icon', bmp: 'image/bmp', apng: 'image/apng',
  woff2: 'font/woff2', woff: 'font/woff', ttf: 'font/ttf', otf: 'font/otf',
  mp4: 'video/mp4', webm: 'video/webm', ogv: 'video/ogg', mp3: 'audio/mpeg', ogg: 'audio/ogg',
  wav: 'audio/wav', m4a: 'audio/mp4', vtt: 'text/vtt', wasm: 'application/wasm', pdf: 'application/pdf',
};

/** GitHub serves every raw file as text, so the type comes from the file name. */
export function typeOf(address) {
  const name = address.split(/[?#]/)[0];
  const extension = name.slice(name.lastIndexOf('.') + 1).toLowerCase();
  return TYPES[extension] ?? 'application/octet-stream';
}

export function isHtmlPath(path) {
  return /\.html?$/i.test(path);
}

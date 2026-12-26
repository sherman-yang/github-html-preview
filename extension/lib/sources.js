// Downloads files for one preview. This is the only code in the extension that
// touches the network on behalf of a previewed page.

import { encodePath, resolveAddress, typeOf } from './address.js';
import { siteAllowed } from './settings.js';

export const MAX_FILES = 300;
export const MAX_BYTES = 50 * 1024 * 1024;
const TIMEOUT_MS = 60_000;
const PARALLEL = 8;
const RAW_HOSTS = ['raw.githubusercontent.com', 'media.githubusercontent.com'];

export class LimitError extends Error {}

/** A download that did not work. `reason` is one of the keys of REASONS. */
export class SourceError extends Error {
  constructor(reason, detail = '') {
    super(detail ? `${REASONS[reason]} (${detail})` : REASONS[reason]);
    this.reason = reason;
  }
}

const REASONS = {
  missing: 'Not found in this version of the repository',
  signin: 'GitHub asked for a sign-in',
  failed: 'Download failed',
  blocked: 'Site not allowed',
  sealed: 'Requested after the page started running',
  integrity: 'The file does not match its integrity value',
  held: 'Not downloaded yet',
};

export class Sources {
  #cache = new Map();
  #files = 0;
  #bytes = 0;
  #active = 0;
  #queue = [];
  #abort = new AbortController();

  /**
   * libraries  files from other sites that this preview has already downloaded
   * hold       download no others: a script may have chosen this page, and that
   *            choice alone could tell a site something about the page before it
   * allowed    addresses the user has allowed one by one
   */
  constructor(repo, settings, { libraries = new Map(), hold = false, allowed = [] } = {}) {
    this.repo = repo;
    this.settings = settings;
    this.libraries = libraries;
    this.hold = hold;
    this.allowed = allowed;
    // Set once the page starts running. From then on nothing is downloaded from
    // other sites, because a script could hide page data in an address.
    this.sealed = false;
  }

  stop() {
    this.#abort.abort();
  }

  /** Loads a resolved address. Returns { bytes, type, url }. Each file is downloaded once. */
  load(address) {
    if (address.kind !== 'repo' && address.kind !== 'site') {
      return Promise.reject(new SourceError('blocked'));
    }
    if (!this.#cache.has(address.id)) {
      if (address.kind === 'site') {
        if (!siteAllowed(address.host, this.settings)) return Promise.reject(new SourceError('blocked'));
        const known = this.libraries.get(address.id); // needs no request
        if (known) return Promise.resolve(known);
        if (this.sealed) return Promise.reject(new SourceError('sealed'));
        if (this.hold && !this.allowed.includes(address.id)) return Promise.reject(new SourceError('held'));
      }
      this.#cache.set(address.id, this.#limited(() => this.#download(address)));
    }
    return this.#cache.get(address.id);
  }

  async text(address) {
    const { bytes } = await this.load(address);
    return new TextDecoder().decode(bytes);
  }

  async #limited(task) {
    if (this.#files >= MAX_FILES) throw new LimitError(`This page needs more than ${MAX_FILES} files.`);
    this.#files += 1;
    if (this.#active >= PARALLEL) await new Promise((resolve) => this.#queue.push(resolve));
    this.#active += 1;
    try {
      return await task();
    } finally {
      this.#active -= 1;
      this.#queue.shift()?.();
    }
  }

  async #download(address) {
    const response = await (address.kind === 'repo' ? this.#fromGitHub(address) : this.#fromSite(address));
    const bytes = await this.#read(response);
    if (address.kind === 'repo') return { bytes, type: typeOf(address.path), url: address.id };
    const served = response.headers.get('content-type')?.split(';')[0].trim();
    const file = { bytes, type: served || typeOf(address.url), url: response.url };
    this.libraries.set(address.id, file);
    return file;
  }

  async #fetch(url, options) {
    const signal = AbortSignal.any([this.#abort.signal, AbortSignal.timeout(TIMEOUT_MS)]);
    try {
      return await fetch(url, { ...options, signal });
    } catch {
      throw new SourceError('failed');
    }
  }

  async #fromGitHub({ path }) {
    const { owner, name, commit } = this.repo;
    const url = `https://github.com/${encodePath(`${owner}/${name}`)}/raw/${commit}/${encodePath(path)}`;
    const response = await this.#fetch(url, { credentials: 'include' });
    if (response.status === 404) throw new SourceError('missing');
    if (!response.ok) throw new SourceError('failed', `GitHub returned ${response.status}`);
    // A sign-in page also answers 200, but it is not served from a raw host.
    if (!RAW_HOSTS.includes(new URL(response.url).hostname)) throw new SourceError('signin');
    return response;
  }

  async #fromSite({ url }) {
    const response = await this.#fetch(url, { credentials: 'omit', referrerPolicy: 'no-referrer' });
    const final = resolveAddress(response.url, url, this.repo);
    if (final.kind !== 'site' || !siteAllowed(final.host, this.settings)) throw new SourceError('blocked');
    if (!response.ok) throw new SourceError('failed', `the site returned ${response.status}`);
    return response;
  }

  async #read(response) {
    const chunks = [];
    let size = 0;
    try {
      for await (const chunk of response.body ?? []) {
        size += chunk.length;
        this.#bytes += chunk.length;
        if (this.#bytes > MAX_BYTES) {
          throw new LimitError(`This page needs more than ${MAX_BYTES / 1024 / 1024} MB of files.`);
        }
        chunks.push(chunk);
      }
    } catch (error) {
      throw error instanceof LimitError ? error : new SourceError('failed');
    }
    const bytes = new Uint8Array(size);
    let offset = 0;
    for (const chunk of chunks) {
      bytes.set(chunk, offset);
      offset += chunk.length;
    }
    return bytes;
  }
}

/** Checks a file against an HTML `integrity` value. Unknown formats are ignored, as browsers do. */
export async function checkIntegrity(bytes, integrity) {
  const wanted = [...(integrity ?? '').matchAll(/\bsha(256|384|512)-([A-Za-z0-9+/=]+)/g)];
  if (!wanted.length) return;
  const strongest = Math.max(...wanted.map((match) => Number(match[1])));
  const digest = new Uint8Array(await crypto.subtle.digest(`SHA-${strongest}`, bytes));
  const actual = btoa(String.fromCharCode(...digest));
  if (!wanted.some((match) => Number(match[1]) === strongest && match[2] === actual)) {
    throw new SourceError('integrity');
  }
}

export function toDataUrl(content, type) {
  const bytes = typeof content === 'string' ? new TextEncoder().encode(content) : content;
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  }
  const charset = typeof content === 'string' ? ';charset=utf-8' : '';
  return `data:${type}${charset};base64,${btoa(binary)}`;
}

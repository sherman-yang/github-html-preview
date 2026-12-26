// Turns a repository's HTML file into one self-contained page.
//
// The order matters and is the heart of the extension:
//   1. read the page and every script in it, without running anything;
//   2. download the files they refer to;
//   3. embed everything, then seal: after that, nothing is downloaded from
//      other sites, and only then does the page start to run.

import { REPO_ORIGIN, isHtmlPath, repoAddress, resolveAddress } from './address.js';
import { analyzeScript, applyEdits, quote } from './scripts.js';
import { LimitError, checkIntegrity, toDataUrl } from './sources.js';
import { embedStyles, replaceAsync } from './styles.js';

const SCRIPT_TYPES = /^(|module|(text|application)\/(x-)?(java|ecma)script)$/i;
const MAX_FRAME_DEPTH = 3; // the same as in bridge.js
const MAX_EMBEDDED = 150 * 1024 * 1024; // one file can be embedded many times
// <link> and <iframe> tags, also with an XML prefix. See hideTags().
const SPECIAL_TAG = /<(\/?(?:[^\0-\x20/<>:]*:)*)(link|iframe)(?=[\0-\x20/<>]|$)/gi;

export class Builder {
  #modules = new Map(); // module id -> Promise<{ url } | null>
  #resources = new Map(); // id -> embedded script or style that a script may ask for later
  #framePages = new Map(); // id -> { html, base }: pages for frames
  #nonce = crypto.randomUUID();
  #crawled = new Map();
  #characters = new Set();
  #embedded = 0;

  /**
   * sources  a Sources object
   * report   called with { kind, url, reason, host } for every problem
   * options  { scripts, bridge, extra }: run scripts?, source of bridge.js, and
   *          addresses the user allowed after an earlier attempt
   */
  constructor(sources, report, options) {
    this.sources = sources;
    this.repo = sources.repo;
    this.report = report;
    this.options = options;
  }

  /** Builds the page at `path`. Returns { html, title } or { redirect }. */
  async build(path) {
    const address = { kind: 'repo', path, id: repoAddress(path) };
    const page = await this.#page(await this.sources.text(address), address.id, 0);
    this.sources.sealed = true;
    if (page.redirect) return page;
    return { html: page.doctype + this.#prefix(page.base) + page.html, title: page.title };
  }

  // ---- Requests from the running page. The sources are sealed by now. ----
  // Each request may embed as much as a whole page.

  async scriptUrl(ref, base) {
    this.#embedded = 0;
    const address = resolveAddress(ref, base, this.repo);
    const code = await this.sources.text(address);
    const found = this.#analyze(code, address.id, false);
    return this.#embed(found ? applyEdits(code, this.#jumpEdits(found)) : code, 'text/javascript');
  }

  async styleText(ref, base) {
    this.#embedded = 0;
    const address = resolveAddress(ref, base, this.repo);
    return this.#style(await this.sources.text(address), address.id);
  }

  /** The page for a frame. The bridge puts itself in front of it. */
  async framePage(ref, base) {
    this.#embedded = 0;
    const address = resolveAddress(ref, base, this.repo);
    if (!this.#framePages.get(address.id)) {
      const names = this.names;
      this.#framePages.set(address.id, await this.#page(await this.sources.text(address), address.id, 1));
      this.names = names;
    }
    const page = this.#framePages.get(address.id);
    return { html: page.html, base: page.base, resources: Object.fromEntries(this.#resources) };
  }

  /** Loads a module and everything it imports. Returns its id and new import map entries. */
  async moduleGraph(ref, base) {
    this.#embedded = 0;
    const known = new Set(this.#modules.keys());
    const address = resolveAddress(ref, base, this.repo);
    await this.sources.load(address);
    await this.#module(address);
    await this.#settled();
    const imports = {};
    for (const [id, entry] of this.#modules) {
      const module = await entry;
      if (module && !known.has(id)) imports[id] = module.url;
    }
    return { id: address.id, imports };
  }

  /** Turns a file into a data: address. Files that include each other could grow without end. */
  #embed = (content, type) => {
    this.#embedded += 100 + Math.ceil((content.length * 4) / 3);
    if (this.#embedded > MAX_EMBEDDED) {
      throw new LimitError(`This page would be larger than ${MAX_EMBEDDED / 1024 / 1024} MB.`);
    }
    return toDataUrl(content, type);
  };

  // ---- Pages ----

  async #page(text, pageBase, depth) {
    const doc = new DOMParser().parseFromString(text, 'text/html');
    for (const character of text) this.#characters.add(character.codePointAt(0));

    const baseHref = doc.querySelector('base[href]')?.getAttribute('href');
    const base = baseHref ? absolute(baseHref, pageBase) : pageBase;
    const roots = allRoots(doc);
    const all = (selector) => roots.flatMap((root) => [...root.querySelectorAll(selector)]);

    const redirect = this.#redirect(doc, base);
    if (redirect && depth === 0) return { redirect };

    for (const element of all('base, meta[http-equiv="content-security-policy" i], meta[http-equiv="refresh" i]')) {
      element.remove();
    }
    for (const element of all('a[ping], area[ping]')) element.removeAttribute('ping');
    for (const element of all('noscript')) {
      if (this.options.scripts) element.remove();
      else element.replaceWith(...element.childNodes);
    }

    this.#dataScripts(doc);
    const imports = this.options.scripts ? await this.#scripts(all, base) : {};
    await Promise.all([
      this.#links(all, base),
      this.#inlineStyles(all, base),
      this.#media(all, base),
      this.#frames(all, base, depth),
    ]);
    if (Object.keys(imports).length) {
      const map = doc.createElement('script');
      map.type = 'importmap';
      map.textContent = quote({ imports });
      doc.head.prepend(map);
    }
    return {
      doctype: doc.doctype ? '<!DOCTYPE html>\n' : '',
      html: hideTags(doc.documentElement.outerHTML),
      base,
      title: doc.title.trim(),
    };
  }

  /** An index page that only forwards to another page of the repository. */
  #redirect(doc, base) {
    const content = doc.querySelector('meta[http-equiv="refresh" i]')?.getAttribute('content') ?? '';
    const match = /^\s*(\d+)[\d.]*\s*[;,]\s*(?:url\s*=\s*)?["']?([^"']+)/i.exec(content);
    if (!match) return null;
    const address = resolveAddress(match[2], base, this.repo);
    if (address.kind === 'repo' && isHtmlPath(address.path)) {
      return Number(match[1]) <= 5 && address.id !== base ? address : null;
    }
    this.report({ kind: 'blocked', url: match[2], reason: 'The page tried to forward to another address' });
    return null;
  }

  /** What comes before the page: the bridge, so that it runs before anything else. */
  #prefix(base) {
    const { bridge, scripts } = this.options;
    const nonce = scripts ? '' : this.#nonce;
    const config = {
      base,
      resources: Object.fromEntries(this.#resources),
      scripts,
      nonce,
      depth: 0,
      codeLength: bridge.length,
    };
    // With scripts off, only the extension's own link handling may run. Frames inherit this.
    const policy = nonce ? `<meta http-equiv="Content-Security-Policy" content="script-src 'nonce-${nonce}'">` : '';
    return `${policy}<script${nonce ? ` nonce="${nonce}"` : ''}>(${bridge})(${quote(config)});</script>`;
  }

  // ---- Scripts ----

  /** Keeps the text of data scripts, such as JSON, out of reach of hideTags(). The bridge puts it back. */
  #dataScripts(doc) {
    for (const element of doc.querySelectorAll('script:not([src])')) {
      const content = element.textContent;
      if (SCRIPT_TYPES.test(element.type.trim()) || hideTags(content) === content) continue;
      element.setAttribute('data-preview-text', content);
      element.textContent = '';
    }
  }

  /** Embeds all scripts of a page. Returns the import map for its modules. */
  async #scripts(all, base) {
    const names = this.#importMap(all, base);
    const elements = all('script').filter((element) => SCRIPT_TYPES.test(element.type.trim()));
    const jobs = elements.map((element) => {
      if (element.noModule) return element.remove();
      const isModule = element.type.trim().toLowerCase() === 'module';
      if (element.hasAttribute('src')) return this.#scriptFile(element, base, isModule);
      return this.#inlineScript(element, base, isModule);
    });
    // onclick="location.href='b.html'"
    for (const element of all('[onclick*="location"], [onchange*="location"], [ondblclick*="location"], [onsubmit*="location"]')) {
      for (const { name, value } of [...element.attributes]) {
        if (/^on/.test(name) && value.includes('location')) element.setAttribute(name, this.#classicCode(value, base, base));
      }
    }
    for (const ref of this.options.extra) jobs.push(this.#runtimeResource(ref, base, 'script'));
    await Promise.all(jobs);
    await this.#settled();

    const imports = {};
    for (const [id, entry] of this.#modules) {
      const module = await entry;
      if (module) imports[id] = module.url;
    }
    for (const [name, id] of Object.entries(names)) if (imports[id]) imports[name] = imports[id];
    return imports;
  }

  /** Reads the page's own import map and prepares the modules it names. */
  #importMap(all, base) {
    const names = {};
    this.names = names;
    for (const element of all('script[type="importmap" i]')) {
      element.remove();
      let map;
      try {
        map = JSON.parse(element.textContent);
      } catch {
        this.report({ kind: 'warning', url: base, reason: 'The import map is not valid JSON' });
        continue;
      }
      for (const [name, target] of Object.entries(map.imports ?? {})) {
        if (typeof target === 'string') names[name] ??= absolute(target, base);
      }
    }
    return names;
  }

  async #scriptFile(element, base, isModule) {
    const ref = element.getAttribute('src');
    const address = resolveAddress(ref, base, this.repo);
    if (address.kind === 'inline') return;
    const integrity = element.getAttribute('integrity');
    for (const name of ['integrity', 'crossorigin', 'referrerpolicy', 'nonce']) element.removeAttribute(name);
    try {
      const file = await this.sources.load(address);
      await checkIntegrity(file.bytes, integrity);
      element.setAttribute('data-preview-src', address.id);
      if (isModule) {
        const module = await this.#module(address);
        element.setAttribute('src', module?.url ?? 'data:text/javascript,');
        return;
      }
      const code = new TextDecoder().decode(file.bytes);
      element.setAttribute('src', this.#embed(this.#classicCode(code, address.id, base), 'text/javascript'));
      if (address.kind === 'site') this.report({ kind: 'library', url: address.url });
    } catch (error) {
      this.#problem(error, ref, address, 'script');
    }
  }

  #inlineScript(element, base, isModule) {
    const code = element.textContent;
    if (!code.trim()) return;
    element.removeAttribute('nonce');
    const ready = isModule ? this.#moduleCode(code, base, base) : this.#classicCode(code, base, base);
    if (hideTags(ready) === ready) {
      element.textContent = ready;
      return;
    }
    // hideTags() would change this script, so move it out of the page's text.
    if (!isModule) for (const name of ['async', 'defer']) element.removeAttribute(name);
    element.textContent = '';
    element.setAttribute('src', this.#embed(ready, 'text/javascript'));
  }

  /** Rewrites a classic script and queues the files it will ask for while running. */
  #classicCode(code, id, pageBase) {
    const found = this.#analyze(code, id, false);
    if (!found) return code;
    this.#queueRuntime(found, pageBase, id);
    return applyEdits(code, this.#edits(found, id));
  }

  #moduleCode(code, id, pageBase) {
    const found = this.#analyze(code, id, true);
    if (!found) return code;
    this.#queueRuntime(found, pageBase, id);
    const edits = found.metaUrls.map(({ start, end }) => ({ start, end, text: quote(id) }));
    return applyEdits(code, [...edits, ...this.#edits(found, id)]);
  }

  #analyze(code, id, isModule) {
    try {
      return analyzeScript(code, isModule);
    } catch (error) {
      this.report({ kind: 'warning', url: id, reason: `Could not analyze this script: ${error.message}` });
      return null;
    }
  }

  /**
   * Points every import at the full address of its module, and starts loading that
   * module.
   */
  #edits(found, id) {
    const edits = this.#jumpEdits(found);
    for (const { value, start, end } of found.imports) {
      const address = this.#moduleAddress(value, id);
      if (!address) continue;
      this.#track(this.#module(address, value));
      edits.push({ start, end, text: quote(address.id) });
    }
    // import(<computed>) first asks the viewer to load the module and its imports.
    for (const { start, end, outerStart, outerEnd } of found.computed) {
      edits.push({ start: outerStart, end: start, text: '__htmlPreview.module(' });
      edits.push({ start: end, end: outerEnd, text: `, ${quote(id)}).then((id) => import(id))` });
    }
    return edits;
  }

  /**
   * Jumps such as `location.href = 'b.html'` become preview navigation: the bridge
   * opens the page and hands back an address that changes nothing. Jumps to
   * about:blank, also those of frames, are made harmless in the same way.
   */
  #jumpEdits(found) {
    const wrap = (name) => ({ start, end, owner }) => [
      { start, end: start, text: `__htmlPreview.${name}(` },
      { start: end, end, text: owner ? `, () => ${owner})` : ')' },
    ];
    return [...found.jumps.flatMap(wrap('jump')), ...found.frameJumps.flatMap(wrap('frameJump'))];
  }

  #moduleAddress(value, id) {
    const mapped = this.#mappedName(value, id);
    if (!mapped && !/^(\.{0,2}\/|https:)/.test(value)) {
      this.report({ kind: 'warning', url: value, reason: 'This module name is not in the page\'s import map' });
      return null;
    }
    const address = resolveAddress(mapped ?? value, id, this.repo);
    return address.kind === 'repo' || address.kind === 'site' ? address : null;
  }

  #mappedName(value, id) {
    const names = this.names ?? {};
    const prefix = Object.keys(names)
      .filter((name) => name === value || (name.endsWith('/') && value.startsWith(name)))
      .sort((a, b) => b.length - a.length)[0];
    if (!prefix) return null;
    const target = prefix === value ? names[value] : absolute(value.slice(prefix.length), names[prefix]);
    // "three/": "https://..." is common. "./": "https://..." would send away the names of the repository's files.
    return /^[./]/.test(value) && this.#leadsOutside('.', target, id) ? null : target;
  }

  #module(address, ref = address.id) {
    if (!this.#modules.has(address.id)) this.#modules.set(address.id, this.#loadModule(address, ref));
    return this.#modules.get(address.id);
  }

  async #loadModule(address, ref) {
    try {
      const file = await this.sources.load(address);
      const text = new TextDecoder().decode(file.bytes);
      if (address.kind === 'site') this.report({ kind: 'library', url: address.url });
      if (/json/.test(file.type)) return { url: this.#embed(text, 'application/json') };
      if (/css/.test(file.type)) return { url: this.#embed(await this.#style(text, file.url), 'text/css') };
      // The comment keeps two modules with equal text apart, and names them in DevTools.
      const code = `${this.#moduleCode(text, file.url, address.id)}\n//# sourceURL=${address.id}`;
      return { url: this.#embed(code, 'text/javascript') };
    } catch (error) {
      this.#problem(error, ref, address, 'script');
      return null;
    }
  }

  #queueRuntime(found, base, id) {
    for (const [refs, use] of [[found.scripts, 'script'], [found.styles, 'style']]) {
      for (const ref of refs) {
        if (!this.#leadsOutside(ref, base, id)) this.#track(this.#runtimeResource(ref, base, use));
      }
    }
  }

  /**
   * Whether a page would send a name written in a repository file to another site.
   * With <base href="https://other.example/">, "plan.js" in a script would do that.
   */
  #leadsOutside(ref, base, id) {
    if (!id.startsWith(`${REPO_ORIGIN}/`) || /^\s*(https:)?\/\//i.test(ref)) return false;
    return resolveAddress(ref, base, this.repo).kind === 'site';
  }

  /** Prepares a file that a script names, so it is at hand when the script asks for it. */
  async #runtimeResource(ref, base, use) {
    const address = resolveAddress(ref, base, this.repo);
    if ((address.kind !== 'repo' && address.kind !== 'site') || this.#resources.has(address.id)) return;
    this.#resources.set(address.id, null);
    try {
      const text = await this.sources.text(address);
      const content = use === 'script' ? this.#classicCode(text, address.id, base) : await this.#style(text, address.id);
      const url = use === 'script' ? this.#embed(content, 'text/javascript') : content;
      this.#resources.set(address.id, url);
      if (address.kind === 'site') this.report({ kind: 'library', url: address.url });
    } catch (error) {
      this.#resources.delete(address.id);
      // The script may never use this address, so a missing repository file is not a problem yet.
      if (error instanceof LimitError) throw error;
      if (address.kind === 'site') this.#problem(error, ref, address, 'script');
    }
  }

  #track(promise) {
    this.#crawled.set(promise, promise);
    promise.catch(() => {});
  }

  /** Waits until reading scripts turns up nothing new. */
  async #settled() {
    while (this.#crawled.size) {
      const batch = [...this.#crawled.keys()];
      await Promise.all(batch);
      for (const promise of batch) this.#crawled.delete(promise);
    }
  }

  // ---- Styles, images and frames ----

  #style(text, base) {
    const load = async (ref, from, use) => {
      const address = resolveAddress(ref, from, this.repo);
      if (address.kind === 'inline') return null;
      if (address.kind === 'site' && use === 'image') {
        this.report({ kind: 'blocked', url: address.url, reason: 'Images from other sites are not loaded' });
        return null;
      }
      try {
        const file = await this.sources.load(address);
        if (address.kind === 'site') this.report({ kind: 'library', url: address.url });
        return { bytes: file.bytes, type: file.type, base: file.url };
      } catch (error) {
        this.#problem(error, ref, address, use);
        return null;
      }
    };
    return embedStyles(text, base, {
      load,
      embed: this.#embed,
      isOutside: (ref, from) => resolveAddress(ref, from, this.repo).kind === 'site',
      characters: this.#characters,
      sheets: new Map(),
      cuts: 0,
    });
  }

  /** Style sheets become <style> elements. All other links are removed: they are only hints. */
  #links(all, base) {
    return Promise.all(all('link').map(async (link) => {
      const rel = (link.getAttribute('rel') ?? '').toLowerCase().split(/\s+/);
      const href = link.getAttribute('href');
      if (!rel.includes('stylesheet') || rel.includes('alternate') || !href || link.hasAttribute('disabled')) {
        return link.remove();
      }
      const address = resolveAddress(href, base, this.repo);
      try {
        const file = await this.sources.load(address);
        await checkIntegrity(file.bytes, link.getAttribute('integrity'));
        const style = link.ownerDocument.createElement('style');
        for (const name of ['id', 'class', 'media']) {
          if (link.hasAttribute(name)) style.setAttribute(name, link.getAttribute(name));
        }
        style.setAttribute('data-preview-src', address.id);
        style.textContent = safeStyle(await this.#style(new TextDecoder().decode(file.bytes), file.url));
        if (address.kind === 'site') this.report({ kind: 'library', url: address.url });
        link.replaceWith(style);
      } catch (error) {
        link.remove();
        this.#problem(error, href, address, 'style');
      }
    }));
  }

  #inlineStyles(all, base) {
    return Promise.all([
      ...all('style').map(async (style) => {
        style.textContent = safeStyle(await this.#style(style.textContent, base));
      }),
      ...all('[style*="url(" i]').map(async (element) => {
        element.setAttribute('style', await this.#style(element.getAttribute('style'), base));
      }),
    ]);
  }

  #media(all, base) {
    const jobs = [];
    const embed = (element, name, value = element.getAttribute(name)) => {
      jobs.push(this.#mediaFile(value, base).then((url) => url && element.setAttribute(name, url)));
    };
    for (const element of all('img[src], video[src], audio[src], source[src], track[src], input[type="image" i][src]')) {
      embed(element, 'src');
    }
    for (const element of all('video[poster]')) embed(element, 'poster');
    for (const element of all('image')) {
      for (const name of ['href', 'xlink:href']) if (element.hasAttribute(name)) embed(element, name);
    }
    for (const element of all('img[srcset], source[srcset]')) {
      const candidates = /([^\s,]\S*[^\s,])(\s+[\d.]+[wx])?/g;
      jobs.push(
        replaceAsync(element.getAttribute('srcset'), candidates, async (match, ref, size = '') => {
          return `${(await this.#mediaFile(ref, base)) ?? ref}${size}`;
        }).then((value) => element.setAttribute('srcset', value)),
      );
    }
    for (const element of all('object[data], embed[src]')) {
      const ref = element.getAttribute(element.localName === 'object' ? 'data' : 'src');
      jobs.push(this.#embeddedObject(element, ref, base));
    }
    return Promise.all(jobs);
  }

  async #mediaFile(ref, base) {
    const address = resolveAddress(ref, base, this.repo);
    if (address.kind === 'inline') return null;
    if (address.kind !== 'repo') {
      this.report({ kind: 'blocked', url: address.url, reason: 'Images and media from other sites are not loaded' });
      return null;
    }
    try {
      const file = await this.sources.load(address);
      return this.#embed(file.bytes, file.type) + address.hash;
    } catch (error) {
      this.#problem(error, ref, address, 'image');
      return null;
    }
  }

  /** Images in <object> and <embed> are shown as images. Other content is not supported. */
  async #embeddedObject(element, ref, base) {
    const url = await this.#mediaFile(ref, base);
    if (!url?.startsWith('data:image/')) {
      if (url) this.report({ kind: 'warning', url: ref, reason: `<${element.localName}> is supported only for images` });
      return;
    }
    const image = element.ownerDocument.createElement('img');
    for (const { name, value } of [...element.attributes]) {
      if (['id', 'class', 'style', 'width', 'height'].includes(name)) image.setAttribute(name, value);
    }
    image.src = url;
    element.replaceWith(image);
  }

  /**
   * Reads the pages of all frames, so that their files are downloaded before
   * anything runs. The bridge creates the frames themselves. The pages are read
   * one after another, because each has its own import map.
   */
  async #frames(all, base, depth) {
    for (const frame of all('iframe')) await this.#frame(frame, base, depth);
    for (const frame of all('frame[src]')) {
      const ref = frame.getAttribute('src');
      frame.removeAttribute('src');
      this.report({ kind: 'warning', url: ref, reason: 'Pages built with <frameset> are not supported. Open this file on its own' });
    }
  }

  async #frame(frame, base, depth) {
    const inline = frame.getAttribute('srcdoc');
    const ref = frame.getAttribute('src');
    const address = resolveAddress(ref, base, this.repo);
    if (inline === null && address.kind === 'inline') return;
    frame.removeAttribute('src');
    frame.removeAttribute('srcdoc');
    if (inline === null && address.kind !== 'repo') {
      this.report({ kind: 'blocked', url: address.url, reason: 'Frames from other sites are not loaded' });
      return;
    }
    if (depth >= MAX_FRAME_DEPTH) {
      this.report({ kind: 'warning', url: ref ?? base, reason: 'Too many frames inside each other' });
      return;
    }
    const names = this.names;
    try {
      if (inline !== null) {
        frame.setAttribute('srcdoc', (await this.#page(inline, base, depth + 1)).html);
        return;
      }
      if (!this.#framePages.has(address.id)) {
        const text = await this.sources.text(address);
        this.#framePages.set(address.id, null); // a page may contain itself
        this.#framePages.set(address.id, await this.#page(text, address.id, depth + 1));
      }
      frame.setAttribute('src', address.id);
    } catch (error) {
      this.#problem(error, ref, address, 'frame');
    } finally {
      this.names = names;
    }
  }

  #problem(error, ref, address, use) {
    if (error instanceof LimitError) throw error;
    if (!error.reason) throw error;
    const url = address.kind === 'repo' ? address.path : address.url ?? ref;
    const kind = { missing: 'missing', blocked: 'blocked', sealed: 'blocked', held: 'held' }[error.reason] ?? 'failed';
    this.report({ kind, url, reason: error.message, cause: error.reason, host: address.host, use });
  }
}

/** The document and the contents of all <template> elements in it. */
function allRoots(root) {
  const roots = [root];
  for (const template of root.querySelectorAll('template')) roots.push(...allRoots(template.content));
  return roots;
}

function absolute(ref, base) {
  try {
    return new URL(ref, base).href;
  } catch {
    return base;
  }
}

/**
 * Renames <link> and <iframe> in a finished page to <x-link> and <x-iframe>.
 * Text that is harmless here, for example in a comment, can become a tag when
 * Chrome reads the page again. The bridge replaces the frames with protected
 * ones; style sheets are already embedded.
 */
export const hideTags = (html) => html.replace(SPECIAL_TAG, '<$1x-$2');

const safeStyle =(css) => css.replace(/<\/style/gi, '<\\/style');

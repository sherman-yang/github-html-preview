// Runs inside every previewed page, before any of the page's own code.
//
// The page has no network access: Chrome enforces that through the policy in
// manifest.json. This code does the rest:
//   - closes the few browser features that policy does not cover;
//   - answers requests for repository files by asking the viewer;
//   - turns link clicks into navigation inside the preview;
//   - stops jumps to about:blank, which crash Chrome (see DESIGN.md, section 7).
//
// It is one function because the viewer copies its source into the page.
// Page scripts can change built-in objects, so everything that protects the
// user keeps its own references and avoids methods a page could replace.

(config) => {
  'use strict';

  const own = document.currentScript;
  const ownText = own.textContent; // "(<this function>)(<config>);"
  own.remove();

  const { apply, defineProperty } = Reflect;
  const bound = (method) => Function.prototype.call.bind(method);
  const slice = bound(String.prototype.slice);
  const indexOf = bound(String.prototype.indexOf);
  const lastIndexOf = bound(String.prototype.lastIndexOf);
  const lower = bound(String.prototype.toLowerCase);
  const charCode = bound(String.prototype.charCodeAt);
  const text = String;
  const NativeURL = URL;
  const NativeTypeError = TypeError;
  const parentWindow = parent;
  const postUp = bound(parentWindow.postMessage);
  const Channel = MessageChannel;
  const later = setTimeout;
  const toJson = JSON.stringify;
  const realBase = document.baseURI;
  const bridgeCode = slice(ownText, 1, 1 + config.codeLength);
  const MAX_FRAME_DEPTH = 3; // the same as in lib/builder.js

  // ---- Messages to the viewer ----

  /** Sends a request up through the frames; the answer comes back on its own port. */
  const ask = (op, data) =>
    new Promise((resolve) => {
      const { port1, port2 } = new Channel();
      port1.onmessage = (event) => {
        resolve(event.data);
        port1.close();
      };
      postUp(parentWindow, { htmlPreview: { op, base: config.base, ...data } }, '*', [port2]);
    });
  const tell = (op, data) => postUp(parentWindow, { htmlPreview: { op, base: config.base, ...data } }, '*');
  const reportBlocked = (url, use) => tell('blocked', { url: text(url), use });

  // Frames inside this page send their requests through it. A link in one frame
  // can open its page in another.
  addEventListener('message', (event) => {
    const request = event.data?.htmlPreview;
    if (!request || event.source === parentWindow || event.source === window) return;
    event.stopImmediatePropagation();
    const frame = request.op === 'open' ? frameNamed(request.target) : null;
    if (frame) openInFrame(frame, request.url);
    else postUp(parentWindow, event.data, '*', event.ports);
  }, true);

  // ---- Addresses ----

  const REPO = 'https://repo.invalid/';
  const pageDirectory = slice(config.base, 0, lastIndexOf(config.base, '/') + 1);
  const realDirectory = slice(realBase, 0, lastIndexOf(realBase, '/') + 1);

  const absolute = (ref) => {
    let value = text(ref);
    // The browser resolves relative addresses against the extension's own page.
    if (indexOf(value, realDirectory) === 0) value = pageDirectory + slice(value, realDirectory.length);
    try {
      return new NativeURL(value, config.base).href;
    } catch {
      return value;
    }
  };
  const withoutHash = (url) => {
    const at = indexOf(url, '#');
    return at < 0 ? url : slice(url, 0, at);
  };
  const withoutQuery = (url) => {
    const at = indexOf(url, '?');
    return at < 0 ? url : slice(url, 0, at);
  };
  /** The key under which a prepared file is stored. */
  const idOf = (ref) => {
    const url = withoutHash(absolute(ref));
    return indexOf(url, REPO) === 0 ? withoutQuery(url) : url;
  };
  const isInline = (url) => /^(data|blob|about|javascript):/i.test(url);
  const samePage = () => `about:srcdoc${location.hash || '#'}`; // at its current section
  const isWindow = (value) => value !== null && value !== undefined && value.window === value;
  const isBlank = (url) => /^\s*about:(?!srcdoc\b)/i.test(url); // about:blank and the like
  /** Files of the repository, including full GitHub addresses, which the viewer checks. */
  const maybeRepo = (url) =>
    indexOf(url, REPO) === 0 ||
    indexOf(url, 'https://github.com/') === 0 ||
    indexOf(url, 'https://raw.githubusercontent.com/') === 0;
  const prepared = (ref) => {
    const id = idOf(ref);
    return Object.hasOwn(config.resources, id) ? config.resources[id] : null;
  };

  // ---- Closing what the policy does not cover ----

  // The content security policy does not cover WebRTC connections, nor speech:
  // some of Chrome's voices send the text to a remote service.
  for (const name of Object.getOwnPropertyNames(window)) {
    if (indexOf(name, 'RTC') >= 0 || indexOf(lower(name), 'speech') >= 0) delete window[name];
  }
  // These create elements without passing the check below.
  delete window.XSLTProcessor;
  const CHECKED = ['innerHTML', 'outerHTML', 'insertAdjacentHTML', 'setHTMLUnsafe', 'getHTML', 'parseHTMLUnsafe'];
  for (const owner of [Element.prototype, ShadowRoot.prototype, Document.prototype, Document]) {
    for (const name of Object.getOwnPropertyNames(owner)) {
      if (indexOf(name, 'HTML') >= 0 && CHECKED.indexOf(name) < 0) delete owner[name];
    }
  }

  /**
   * Renames <link> and <iframe> tags in markup made by scripts. A real <link>
   * could open a connection (preconnect, prerender), and a real <iframe srcdoc>
   * would start without this code. The renamed tags are handled further down.
   */
  const renameTags = (markup) => {
    let result = '';
    let position = 0;
    for (let at = indexOf(markup, '<'); at >= 0; at = indexOf(markup, '<', at + 1)) {
      let start = at + 1;
      if (charCode(markup, start) === 47) start += 1; // "</"
      let end = start;
      let nameStart = start;
      for (; end < markup.length; end += 1) {
        const code = charCode(markup, end);
        if (code <= 32 || code === 47 || code === 62 || code === 60) break; // space / > <
        if (code === 58) nameStart = end + 1; // prefix in XML: <h:link>
      }
      const name = lower(slice(markup, nameStart, end));
      if (name === 'link' || name === 'iframe') {
        result += slice(markup, position, start) + 'x-' + name;
        position = end;
      }
    }
    return result + slice(markup, position);
  };

  /**
   * The start of every frame page: this code with the frame's own configuration.
   * A page can influence `base` and `resources`, so they go in only as JSON
   * without any "<". The other values are fixed here.
   */
  const framePrefix = ({ base, resources }) => {
    const json =
      `{"base":${toJson(text(base))},"resources":${text(toJson(resources) ?? '{}')},` +
      `"scripts":${config.scripts === true},"nonce":"${config.nonce}",` +
      `"depth":${config.depth + 1},"codeLength":${config.codeLength}}`;
    let safe = '';
    let position = 0;
    for (let at = indexOf(json, '<'); at >= 0; at = indexOf(json, '<', at + 1)) {
      safe += slice(json, position, at) + '\\u003c';
      position = at + 1;
    }
    safe += slice(json, position);
    const nonce = config.nonce ? ` nonce="${config.nonce}"` : '';
    return `<script${nonce}>(${bridgeCode})(${safe});</scr` + 'ipt>';
  };

  // Set only while loadFrame() hands a page to its frame. That page is not trusted
  // either: like all markup, it gets this code in front and its tags renamed.
  let frameConfig = null;
  const guardMarkup = (markup, sink) => {
    const value = text(markup);
    if (sink === 'HTMLIFrameElement srcdoc') return framePrefix(frameConfig ?? config) + renameTags(value);
    // XML entities could spell out a tag that is not visible in the text.
    if (indexOf(sink, 'parseFromString') >= 0 && indexOf(value, '<!ENTITY') >= 0) return '';
    return renameTags(value);
  };
  /** document.write('<script src="...">'): use the copy prepared before the page started. */
  const embedWrittenScripts = (markup) =>
    markup.replace(/(<script\b[^>]*?\ssrc\s*=\s*)(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi, (match, start, a, b, c) => {
      const url = prepared(a ?? b ?? c);
      return url ? `${start}"${url}"` : match;
    });

  // A page can write one tag in pieces: document.write('<li'), then 'nk ...'. The
  // check above would see each piece on its own. So the start of a tag waits here
  // until its whole name is known. A page can change what embedWrittenScripts()
  // returns, so the cut comes after it.
  const unfinished = new WeakMap(); // document -> start of a tag
  const takeUnfinished = bound(WeakMap.prototype.get);
  const keepUnfinished = bound(WeakMap.prototype.set);
  const nativeWrite = Document.prototype.write;
  const write = (target, parts, ending) => {
    let markup = takeUnfinished(unfinished, target) ?? '';
    for (let i = 0; i < parts.length; i += 1) markup += text(parts[i]);
    markup = text(embedWrittenScripts(markup + ending));
    const start = lastIndexOf(markup, '<');
    let end = start + 1;
    if (charCode(markup, end) === 47) end += 1; // "</"
    for (; end < markup.length; end += 1) {
      const code = charCode(markup, end);
      if (code <= 32 || code === 47 || code === 62) break; // space / >
    }
    const cut = start >= 0 && end >= markup.length ? start : markup.length;
    keepUnfinished(unfinished, target, slice(markup, cut));
    apply(nativeWrite, target, [slice(markup, 0, cut)]);
  };
  Document.prototype.write = function (...parts) {
    write(this, parts, '');
  };
  Document.prototype.writeln = function (...parts) {
    write(this, parts, '\n');
  };

  // Chrome sends every text that becomes markup or code through this policy.
  const factory = window.trustedTypes;
  factory.createPolicy('default', {
    createHTML: (value, type, sink) => guardMarkup(value, text(sink)),
    createScript: (value) => value,
    createScriptURL: (value) => (isInline(value) ? value : prepared(value) ?? value),
  });
  // Libraries may create their own policies; their results still pass the one above.
  const passThrough = {
    createPolicy: (name, rules = {}) => {
      const run = (rule) => (value, ...rest) => (rules[rule] ? text(rules[rule](value, ...rest)) : text(value));
      return {
        name,
        createHTML: run('createHTML'),
        createScript: run('createScript'),
        createScriptURL: run('createScriptURL'),
      };
    },
    isHTML: () => false,
    isScript: () => false,
    isScriptURL: () => false,
    getAttributeType: factory.getAttributeType.bind(factory),
    getPropertyType: factory.getPropertyType.bind(factory),
    emptyHTML: '',
    emptyScript: '',
    defaultPolicy: null,
  };
  defineProperty(window, 'trustedTypes', { value: passThrough, configurable: true });

  // ---- Elements made by scripts ----

  const nativeCreate = Document.prototype.createElement;
  const nativeCreateNS = Document.prototype.createElementNS;
  const localName = (name) => lower(slice(name, lastIndexOf(name, ':') + 1));

  Document.prototype.createElement = function createElement(name, options) {
    const tag = text(name);
    if (localName(tag) === 'link') return fakeLink(this);
    return apply(nativeCreate, this, [tag, options]);
  };
  Document.prototype.createElementNS = function createElementNS(namespace, name, options) {
    const tag = text(name);
    if (localName(tag) === 'link') return fakeLink(this);
    return apply(nativeCreateNS, this, [namespace, tag, options]);
  };

  // Creates a document together with its first element.
  const nativeCreateDocument = DOMImplementation.prototype.createDocument;
  DOMImplementation.prototype.createDocument = function createDocument(namespace, name, doctype = null) {
    const tag = name === null ? '' : text(name);
    if (localName(tag) === 'link') {
      throw new DOMException('Documents based on <link> are not available in the preview', 'NotSupportedError');
    }
    return apply(nativeCreateDocument, this, [namespace, tag, doctype]);
  };

  // A custom element that extends <link> would be a real one, made without the check above.
  const nativeDefine = CustomElementRegistry.prototype.define;
  CustomElementRegistry.prototype.define = function define(name, constructor, options) {
    const extended = options?.extends;
    if (extended === undefined) return apply(nativeDefine, this, [name, constructor]);
    const tag = lower(text(extended));
    if (tag === 'link' || tag === 'iframe') {
      throw new DOMException(`Custom elements based on <${tag}> are not available in the preview`, 'NotSupportedError');
    }
    return apply(nativeDefine, this, [name, constructor, { extends: tag }]);
  };

  /** Stands in for <link>. Only style sheets have an effect. */
  const fakeLink = (doc) => {
    const link = apply(nativeCreate, doc, ['x-link']);
    for (const name of ['rel', 'href', 'media', 'type', 'as', 'integrity', 'crossOrigin', 'referrerPolicy']) {
      defineProperty(link, name, {
        get: () => link.getAttribute(name) ?? '',
        set: (value) => link.setAttribute(name, value),
        configurable: true,
      });
    }
    defineProperty(link, 'sheet', { get: () => sheets.get(link)?.sheet ?? null, configurable: true });
    return link;
  };

  const fire = (element, type) => element.dispatchEvent(new Event(type));
  const sheets = new Map();
  const loadSheet = async (link) => {
    const href = link.getAttribute('href');
    if (!href || !/\bstylesheet\b/i.test(link.getAttribute('rel') ?? '')) return;
    const url = absolute(href);
    let css = isInline(url) ? decodeInline(url) : prepared(url);
    if (css === null && maybeRepo(url)) css = (await ask('style', { url }))?.text ?? null;
    if (css === null) {
      if (!maybeRepo(url)) reportBlocked(url, 'style');
      fire(link, 'error');
      return;
    }
    if (!link.isConnected || absolute(link.getAttribute('href')) !== url) return;
    sheets.get(link)?.remove();
    const style = apply(nativeCreate, document, ['style']);
    if (link.hasAttribute('media')) style.media = link.getAttribute('media');
    style.textContent = css;
    link.after(style);
    sheets.set(link, style);
    fire(link, 'load');
  };
  const decodeInline = (url) => {
    const [, encoded, body] = /^data:[^,]*?(;base64)?,([\s\S]*)$/i.exec(url) ?? [];
    if (body === undefined) return null;
    return encoded ? atob(body) : decodeURIComponent(body);
  };

  /** Replaces a renamed <iframe> from markup with a real one that also runs this code. */
  const restoreFrame = (placeholder) => {
    const frame = apply(nativeCreate, document, ['iframe']);
    const ref = placeholder.getAttribute('src');
    const isFile = ref && !isInline(ref);
    for (const { name, value } of [...placeholder.attributes]) {
      frame.setAttribute(isFile && name === 'src' ? 'data-preview-src' : name, value);
    }
    placeholder.replaceWith(frame);
    if (isFile) loadFrame(frame, ref);
  };
  const frameFiles = new WeakMap(); // frame -> address of the repository file it shows
  const emptyFrame = (frame) => {
    frameFiles.set(frame, 'about:blank');
    frame.srcdoc = '';
  };
  /** For links: unlike frame.src, these also replace a page given in srcdoc. */
  const openInFrame = (frame, ref) => {
    if (!frameFiles.has(frame)) frameFiles.set(frame, '');
    loadFrame(frame, ref);
  };
  const loadFrame = async (frame, ref = frame.getAttribute('src')) => {
    if (!ref || (frame.hasAttribute('srcdoc') && !frameFiles.has(frame)) || config.depth >= MAX_FRAME_DEPTH) return;
    if (isBlank(ref)) emptyFrame(frame);
    if (isInline(ref)) return;
    const url = absolute(ref);
    if (!maybeRepo(url)) {
      reportBlocked(url, 'frame');
      return;
    }
    const hash = slice(url, withoutHash(url).length);
    const scroll = () => frame.contentWindow?.postMessage({ htmlPreviewHash: hash }, '*');
    const sameFile = hash && withoutHash(frameFiles.get(frame) ?? '') === withoutHash(url);
    frameFiles.set(frame, url);
    if (sameFile) return scroll();
    const answer = await ask('frame', { url });
    if (!answer?.ok || frameFiles.get(frame) !== url) return; // the script has asked for another file since
    if (hash) frame.addEventListener('load', scroll, { once: true });
    frameConfig = { base: answer.base, resources: answer.resources };
    try {
      frame.srcdoc = answer.html;
    } finally {
      frameConfig = null;
    }
  };

  // ---- Jumps to about:blank ----

  // Chrome itself crashes if a frame of this preview goes to about:blank, or to any
  // other about: address except about:srcdoc, the preview's own. So a frame
  // is emptied through srcdoc instead. Jumps in scripts are changed by the viewer.
  const isFrame = (element) => element instanceof HTMLIFrameElement;
  const nativeFrameSrc = Object.getOwnPropertyDescriptor(HTMLIFrameElement.prototype, 'src');
  defineProperty(HTMLIFrameElement.prototype, 'src', {
    get() {
      return requested.get(this) ?? nativeFrameSrc.get.call(this);
    },
    set(value) {
      const ownsPage = this.hasAttribute('srcdoc') && !frameFiles.has(this); // then `src` has no effect
      const ref = text(value);
      if ((ref === '' || isBlank(ref)) && !ownsPage) {
        requested.set(this, ref && 'about:blank');
        emptyFrame(this);
      } else {
        requested.delete(this);
        nativeFrameSrc.set.call(this, value);
      }
    },
    configurable: true,
    enumerable: true,
  });

  // Every way to remove `srcdoc`. Without it, the frame shows the file in `src`.
  const ownsSrcdoc = (element, name) => isFrame(element) && name === 'srcdoc' && element.hasAttribute('srcdoc');
  const removeSrcdoc = (frame) => {
    emptyFrame(frame);
    loadFrame(frame);
  };
  /** Replaces a method; `find` returns the frame that would lose its srcdoc, if any. */
  const guardRemoval = (owner, method, find, result = () => undefined) => {
    const native = owner[method];
    owner[method] = function (...args) {
      const frame = find(this, args);
      if (!frame) return apply(native, this, args);
      const answer = result(frame);
      removeSrcdoc(frame);
      return answer;
    };
  };
  const srcdocNode = (frame) => frame.getAttributeNode('srcdoc');
  const frameOf = (node) => (node && ownsSrcdoc(node.ownerElement, node.name) ? node.ownerElement : null);
  guardRemoval(Element.prototype, 'removeAttribute', (element, [name]) => ownsSrcdoc(element, lower(text(name))) && element);
  guardRemoval(Element.prototype, 'removeAttributeNS', (element, [namespace, name]) => !namespace && ownsSrcdoc(element, text(name)) && element);
  guardRemoval(Element.prototype, 'removeAttributeNode', (element, [node]) => frameOf(node) === element && element, srcdocNode);
  guardRemoval(Element.prototype, 'toggleAttribute', (element, [name, force]) => !force && ownsSrcdoc(element, lower(text(name))) && element, () => false);
  guardRemoval(NamedNodeMap.prototype, 'removeNamedItem', (map, [name]) => frameOf(map.getNamedItem(name)), srcdocNode);
  guardRemoval(NamedNodeMap.prototype, 'removeNamedItemNS', (map, [namespace, name]) => frameOf(map.getNamedItemNS(namespace, name)), srcdocNode);

  const goesBlank = (form, button) => isBlank(button?.getAttribute('formaction') ?? form.getAttribute('action') ?? '');
  const nativeSubmit = HTMLFormElement.prototype.submit;
  HTMLFormElement.prototype.submit = function submit() {
    if (!goesBlank(this)) apply(nativeSubmit, this, []);
  };
  addEventListener('submit', (event) => {
    if (goesBlank(event.target, event.submitter)) event.preventDefault();
  }, true);

  // <meta http-equiv="refresh" content="0; url=about:blank">
  const BLANK_REFRESH = /^\s*[\d.]+\s*[;,]\s*(?:url\s*=\s*)?["']?\s*about:/i;
  const nativeContent = Object.getOwnPropertyDescriptor(HTMLMetaElement.prototype, 'content');
  defineProperty(HTMLMetaElement.prototype, 'content', {
    get() {
      return nativeContent.get.call(this);
    },
    set(value) {
      nativeContent.set.call(this, BLANK_REFRESH.test(value) ? '' : value);
    },
    configurable: true,
    enumerable: true,
  });

  // ---- Scripts, images and media ----

  // Scripts: a file prepared earlier is used directly; other repository files
  // are fetched first, and only then handed to the element.
  const nativeSetAttribute = Element.prototype.setAttribute;
  const nativeSetAttributeNS = Element.prototype.setAttributeNS;
  const nativeSrc = Object.getOwnPropertyDescriptor(HTMLScriptElement.prototype, 'src');
  const requested = new WeakMap();
  const setScriptSource = (script, value) => {
    const url = absolute(value);
    requested.set(script, url);
    const native = (address) => apply(nativeSetAttribute, script, ['src', address]);
    if (isInline(url)) return native(url);
    const isModule = lower(script.type) === 'module';
    if (!isModule && prepared(url)) return native(prepared(url));
    if (!maybeRepo(url)) {
      reportBlocked(url, 'script');
      return native(url); // The policy blocks it and the element reports the error.
    }
    const answer = isModule ? window.__htmlPreview.module(url, config.base).then(moduleLoader) : loadScript(url);
    return answer.then((address) => {
      if (requested.get(script) !== url) return;
      if (address) native(address);
      else fire(script, 'error');
    });
  };
  const loadScript = async (url) => (await ask('script', { url }))?.address ?? null;
  const moduleLoader = (id) => `data:text/javascript,${encodeURIComponent(`import ${JSON.stringify(id)};`)}`;

  defineProperty(HTMLScriptElement.prototype, 'src', {
    get() {
      return requested.get(this) ?? this.getAttribute('data-preview-src') ?? nativeSrc.get.call(this);
    },
    set(value) {
      setScriptSource(this, value);
    },
    configurable: true,
    enumerable: true,
  });

  // Images and media. A script can use an image without placing it on the page
  // (for example as a texture), so this works on the `src` property itself.
  const pendingMedia = new WeakMap();
  /** Loads the repository files in a srcset ("a.png 1x, b.png 2x"). */
  const CANDIDATE = /([^\s,]\S*[^\s,])(\s+[\d.]+[wx])?/g;
  const requestedSets = new WeakMap();
  const isRepoFile = (ref) => !isInline(ref) && maybeRepo(absolute(ref));
  const setSourceSet = (element, value, native) => {
    const wanted = text(value);
    const candidates = [...wanted.matchAll(CANDIDATE)];
    if (!candidates.some(([, ref]) => isRepoFile(ref))) {
      requestedSets.delete(element);
      native(wanted); // Chrome blocks and reports addresses of other sites.
      return;
    }
    requestedSets.set(element, wanted);
    const loading = Promise.all(candidates.map(async ([, ref, size = '']) => {
      const answer = isRepoFile(ref) ? await ask('read', { url: absolute(ref) }) : null;
      return (answer?.ok ? objectUrl(answer) : ref) + size;
    })).then((parts) => {
      if (requestedSets.get(element) === wanted) native(parts.join(', '));
    });
    pendingMedia.set(element, loading);
  };
  const objectUrl = ({ bytes, type }) => NativeURL.createObjectURL(new Blob([bytes], { type }));

  const setMediaSource = (element, value, native) => {
    const url = absolute(value);
    if (isInline(url) || !maybeRepo(url)) {
      requested.delete(element);
      native(value); // Chrome blocks and reports addresses of other sites.
      return;
    }
    requested.set(element, url);
    const loading = ask('read', { url }).then((answer) => {
      if (requested.get(element) !== url) return;
      if (answer?.ok) native(objectUrl(answer));
      else fire(element, 'error');
    });
    pendingMedia.set(element, loading);
  };
  for (const { prototype } of [HTMLImageElement, HTMLMediaElement, HTMLSourceElement]) {
    const native = Object.getOwnPropertyDescriptor(prototype, 'src');
    defineProperty(prototype, 'src', {
      get() {
        return requested.get(this) ?? native.get.call(this);
      },
      set(value) {
        setMediaSource(this, value, (address) => native.set.call(this, address));
      },
      configurable: true,
      enumerable: true,
    });
  }
  for (const { prototype } of [HTMLImageElement, HTMLSourceElement]) {
    const native = Object.getOwnPropertyDescriptor(prototype, 'srcset');
    defineProperty(prototype, 'srcset', {
      get() {
        return requestedSets.get(this) ?? native.get.call(this);
      },
      set(value) {
        setSourceSet(this, value, (addresses) => native.set.call(this, addresses));
      },
      configurable: true,
      enumerable: true,
    });
  }
  const nativeDecode = HTMLImageElement.prototype.decode;
  HTMLImageElement.prototype.decode = async function decode() {
    await pendingMedia.get(this);
    return apply(nativeDecode, this, []);
  };

  const isMedia = (element) =>
    element instanceof HTMLImageElement || element instanceof HTMLMediaElement || element instanceof HTMLSourceElement;
  /** Attributes whose properties, defined above, stop jumps to about:blank. */
  const canGoBlank = (element, attribute) =>
    (attribute === 'src' && isFrame(element)) || (attribute === 'content' && element instanceof HTMLMetaElement);
  Element.prototype.setAttributeNS = function setAttributeNS(namespace, name, value) {
    if (!namespace && canGoBlank(this, text(name))) this[text(name)] = value;
    else apply(nativeSetAttributeNS, this, [namespace, name, value]);
  };
  for (const method of ['setAttributeNode', 'setAttributeNodeNS']) {
    const native = Element.prototype[method];
    Element.prototype[method] = function (node) {
      if (!node || !canGoBlank(this, node.name)) return apply(native, this, [node]);
      this[node.name] = node.value;
      return null;
    };
  }
  for (const method of ['setNamedItem', 'setNamedItemNS']) {
    const native = NamedNodeMap.prototype[method];
    NamedNodeMap.prototype[method] = function (node) {
      const goesNowhere = node?.name === 'src' && (node.value === '' || isBlank(node.value));
      return goesNowhere ? null : apply(native, this, [node]);
    };
  }
  for (const name of ['value', 'nodeValue', 'textContent']) {
    const native = Object.getOwnPropertyDescriptor(name === 'value' ? Attr.prototype : Node.prototype, name);
    defineProperty(Attr.prototype, name, {
      get() {
        return native.get.call(this);
      },
      set(value) {
        const element = this.ownerElement;
        if (element && canGoBlank(element, this.name)) element[this.name] = value;
        else native.set.call(this, value);
      },
      configurable: true,
      enumerable: true,
    });
  }
  const nativeToggle = Element.prototype.toggleAttribute;
  Element.prototype.toggleAttribute = function toggleAttribute(...args) {
    const addsSource = isFrame(this) && lower(text(args[0])) === 'src' && !this.hasAttribute('src') && args[1] !== false;
    if (!addsSource) return apply(nativeToggle, this, args);
    this.src = '';
    return true;
  };
  Element.prototype.setAttribute = function setAttribute(name, value) {
    const attribute = lower(text(name));
    const isSource = attribute === 'src';
    if (canGoBlank(this, attribute)) {
      this[attribute] = value;
      return;
    }
    if (isSource && this instanceof HTMLScriptElement) setScriptSource(this, value);
    else if (isSource && isMedia(this)) {
      setMediaSource(this, value, (address) => apply(nativeSetAttribute, this, ['src', address]));
    } else if (attribute === 'srcset' && isMedia(this)) {
      setSourceSet(this, value, (addresses) => apply(nativeSetAttribute, this, ['srcset', addresses]));
    } else apply(nativeSetAttribute, this, [name, value]);
  };

  // Images in markup made by scripts.
  const MEDIA = 'img[src], video[src], audio[src], source[src], img[srcset], source[srcset]';
  const loadMedia = (element) => {
    const ref = element.getAttribute('src');
    if (ref && isRepoFile(ref)) element.src = ref;
    const set = element.getAttribute('srcset');
    if (set && [...set.matchAll(CANDIDATE)].some((match) => isRepoFile(match[1]))) element.srcset = set;
  };

  /** The viewer moves the text of data scripts here if it contains tags that it renames. */
  const restoreText = (script) => {
    const content = script.getAttribute('data-preview-text');
    if (content === null) return;
    script.removeAttribute('data-preview-text');
    script.textContent = content;
  };

  const handleElement = (element) => {
    if (element.localName === 'x-link') loadSheet(element);
    else if (element.localName === 'x-iframe') restoreFrame(element);
    else if (element.localName === 'iframe') loadFrame(element);
    else if (element.localName === 'script') restoreText(element);
    else if (element.matches(MEDIA)) loadMedia(element);
  };
  new MutationObserver((changes) => {
    for (const change of changes) {
      if (change.type === 'attributes') {
        if (!isMedia(change.target)) handleElement(change.target);
        continue;
      }
      for (const node of change.addedNodes) {
        if (node.nodeType !== 1) continue;
        handleElement(node);
        for (const child of node.querySelectorAll(`x-link, x-iframe, iframe, script[data-preview-text], ${MEDIA}`)) handleElement(child);
      }
    }
  }).observe(document, { childList: true, subtree: true, attributes: true, attributeFilter: ['src', 'href', 'rel'] });

  // ---- Reading repository files from scripts ----

  const nativeFetch = window.fetch;
  const readFile = async (url, method) => {
    if (!maybeRepo(url) || (method !== 'GET' && method !== 'HEAD')) {
      reportBlocked(url, 'data');
      return null;
    }
    const answer = await ask('read', { url });
    return answer?.outside ? null : answer;
  };

  window.fetch = async function fetch(input, options) {
    const request = input instanceof Request ? input : null;
    const url = absolute(request ? request.url : input);
    if (isInline(url)) return nativeFetch(input, options);
    const method = text(options?.method ?? request?.method ?? 'GET').toUpperCase();
    const file = await readFile(url, method);
    if (!file) throw new NativeTypeError('Failed to fetch');
    const response = new Response(file.ok && method === 'GET' ? file.bytes : null, {
      status: file.ok ? 200 : 404,
      statusText: file.ok ? 'OK' : 'Not Found',
      headers: file.ok ? { 'content-type': file.type, 'content-length': text(file.bytes.byteLength) } : {},
    });
    defineProperty(response, 'url', { value: url });
    return response;
  };

  /** XMLHttpRequest for repository files. Requests that must finish at once are not possible. */
  window.XMLHttpRequest = class XMLHttpRequest extends EventTarget {
    static UNSENT = 0;
    static OPENED = 1;
    static HEADERS_RECEIVED = 2;
    static LOADING = 3;
    static DONE = 4;
    UNSENT = 0;
    OPENED = 1;
    HEADERS_RECEIVED = 2;
    LOADING = 3;
    DONE = 4;
    readyState = 0;
    status = 0;
    statusText = '';
    response = null;
    responseType = '';
    responseURL = '';
    timeout = 0;
    withCredentials = false;
    upload = new EventTarget();
    #method = 'GET';
    #type = '';
    #run = 0;

    open(method, url, async = true) {
      if (!async) {
        reportBlocked(absolute(url), 'data');
        throw new DOMException('Synchronous requests are not available in the preview', 'NetworkError');
      }
      this.#run += 1;
      this.#method = text(method).toUpperCase();
      this.responseURL = absolute(url);
      this.#state(1);
    }

    async send() {
      const run = this.#run;
      this.#emit('loadstart');
      const url = this.responseURL;
      const file = isInline(url)
        ? await nativeFetch(url).then(async (r) => ({ ok: true, bytes: await r.arrayBuffer(), type: r.headers.get('content-type') ?? '' }), () => null)
        : await readFile(url, this.#method);
      if (run !== this.#run) return;
      if (!file) {
        this.#state(4);
        this.#emit('error');
        this.#emit('loadend');
        return;
      }
      this.status = file.ok ? 200 : 404;
      this.statusText = file.ok ? 'OK' : 'Not Found';
      this.#type ||= file.type ?? '';
      this.#state(2);
      this.response = this.#convert(file.bytes ?? new ArrayBuffer(0));
      this.#state(3);
      this.#state(4);
      this.#emit('load');
      this.#emit('loadend');
    }

    abort() {
      this.#run += 1;
      if (this.readyState > 0 && this.readyState < 4) this.#emit('abort');
      this.readyState = 0;
    }

    get responseText() {
      return typeof this.response === 'string' ? this.response : '';
    }

    get responseXML() {
      if (this.responseType === 'document') return this.response;
      return /xml/.test(this.#type) && this.responseText
        ? new DOMParser().parseFromString(this.responseText, 'application/xml')
        : null;
    }

    setRequestHeader() {}

    overrideMimeType(type) {
      this.#type = text(type);
    }

    getResponseHeader(name) {
      return text(name).toLowerCase() === 'content-type' && this.readyState >= 2 ? this.#type : null;
    }

    getAllResponseHeaders() {
      return this.readyState >= 2 ? `content-type: ${this.#type}\r\n` : '';
    }

    #convert(bytes) {
      if (this.responseType === 'arraybuffer') return bytes;
      if (this.responseType === 'blob') return new Blob([bytes], { type: this.#type });
      const content = new TextDecoder().decode(bytes);
      if (this.responseType === 'json') {
        try {
          return JSON.parse(content);
        } catch {
          return null;
        }
      }
      if (this.responseType === 'document') {
        return new DOMParser().parseFromString(content, /xml/.test(this.#type) ? 'application/xml' : 'text/html');
      }
      return content;
    }

    #state(value) {
      this.readyState = value;
      this.#emit('readystatechange');
    }

    #emit(type) {
      const event = new ProgressEvent(type);
      this[`on${type}`]?.(event);
      this.dispatchEvent(event);
    }
  };

  Navigator.prototype.sendBeacon = (url) => {
    reportBlocked(absolute(url), 'data');
    return false;
  };

  /** Used by import(...) calls whose address is only known at run time. */
  const known = new Set();
  defineProperty(window, '__htmlPreview', {
    value: {
      /** Opens an address given to location.href; see #edits in lib/builder.js. */
      jump(ref) {
        const value = text(ref);
        if (isInline(value) && !isBlank(value)) return value;
        if (!isBlank(value)) openAddress(value, false);
        return samePage();
      },
      /**
       * An address given to the location of a frame. The frame keeps its page.
       * `getOwner` is set if the script does not show whether it is a frame at all.
       */
      frameJump: (ref, getOwner) => {
        if (typeof ref === 'string' && !isBlank(ref)) return ref;
        const owner = getOwner?.();
        if (getOwner && !isWindow(owner)) return ref;
        if (!isBlank(text(ref))) return ref;
        return owner === window ? samePage() : 'about:srcdoc';
      },
      async module(ref, base) {
        let url;
        try {
          url = new NativeURL(ref, base).href;
        } catch {
          throw new NativeTypeError(`Failed to resolve module specifier '${ref}'`);
        }
        if (isInline(url)) return url;
        if (!maybeRepo(url)) {
          reportBlocked(url, 'script');
          throw new NativeTypeError(`Failed to fetch dynamically imported module: ${url}`);
        }
        const answer = await ask('module', { url });
        if (!answer?.ok) throw new NativeTypeError(`Failed to fetch dynamically imported module: ${url}`);
        const imports = {};
        for (const [id, address] of Object.entries(answer.imports)) if (!known.has(id)) imports[id] = address;
        for (const id of Object.keys(imports)) known.add(id);
        if (Object.keys(imports).length) {
          const map = apply(nativeCreate, document, ['script']);
          map.type = 'importmap';
          map.textContent = JSON.stringify({ imports });
          document.head.append(map);
          map.remove();
        }
        return answer.id;
      },
    },
  });

  // ---- Features an isolated page does not have ----

  class MemoryStorage {
    #items = new Map();
    get length() {
      return this.#items.size;
    }
    key(index) {
      return [...this.#items.keys()][index] ?? null;
    }
    getItem(name) {
      return this.#items.get(text(name)) ?? null;
    }
    setItem(name, value) {
      this.#items.set(text(name), text(value));
    }
    removeItem(name) {
      this.#items.delete(text(name));
    }
    clear() {
      this.#items.clear();
    }
  }
  /** Supports both storage.getItem('x') and storage.x. */
  const createStorage = () => {
    const storage = new MemoryStorage();
    const isOwn = (name) => typeof name === 'symbol' || name in MemoryStorage.prototype;
    return new Proxy(storage, {
      get: (target, name) => {
        if (!isOwn(name)) return target.getItem(name) ?? undefined;
        const value = Reflect.get(target, name, target);
        return typeof value === 'function' ? value.bind(target) : value;
      },
      set: (target, name, value) => {
        target.setItem(name, value);
        return true;
      },
      has: (target, name) => isOwn(name) || target.getItem(name) !== null,
      deleteProperty: (target, name) => {
        target.removeItem(name);
        return true;
      },
      ownKeys: (target) => Array.from({ length: target.length }, (unused, i) => target.key(i)),
      getOwnPropertyDescriptor: (target, name) =>
        typeof name === 'string' && target.getItem(name) !== null
          ? { value: target.getItem(name), writable: true, enumerable: true, configurable: true }
          : undefined,
    });
  };
  for (const name of ['localStorage', 'sessionStorage']) {
    defineProperty(window, name, { value: createStorage(), configurable: true });
  }
  defineProperty(Document.prototype, 'cookie', { get: () => '', set: () => {}, configurable: true });
  defineProperty(Node.prototype, 'baseURI', { get: () => config.base, configurable: true });
  for (const name of ['pushState', 'replaceState']) {
    const native = History.prototype[name];
    History.prototype[name] = function changeState(state, title) {
      return apply(native, this, [state, title]); // An isolated page cannot change its address.
    };
  }

  // ---- Links ----

  const scrollToHash = (hash) => {
    if (hash.length > 1) location.hash = hash;
    else scrollTo({ top: 0 });
  };
  const openAddress = (ref, newTab, target = null) => {
    const url = absolute(ref);
    const samePage = withoutHash(url) === config.base && indexOf(url, '#') > 0;
    if (samePage) scrollToHash(new NativeURL(url).hash);
    else tell('open', { url, newTab, target });
  };
  const follow = (link, event) => {
    const href = link.getAttribute('href').trim();
    if (/^javascript:/i.test(href)) return;
    event.preventDefault();
    const newTab = event.ctrlKey || event.metaKey || event.shiftKey || event.button === 1;
    const target = link.getAttribute('target');
    const frame = newTab ? null : frameNamed(target);
    if (frame) openInFrame(frame, href);
    else openAddress(href, newTab, target);
  };
  /** The frame that a link names in its target attribute. */
  const frameNamed = (name) =>
    (name ? [...document.querySelectorAll('iframe[name]')].find((frame) => frame.getAttribute('name') === name) : null);
  window.open = (ref) => {
    if (ref) openAddress(ref, false);
    return null;
  };
  const linkOf = (event) => event.composedPath().find((node) => node.matches?.('a[href], area[href]'));
  const onClick = (event) => {
    const link = linkOf(event);
    if (link && event.button < 2 && !event.defaultPrevented) follow(link, event);
  };
  addEventListener('click', onClick);
  addEventListener('auxclick', onClick);
  // If the page stops the event before it reaches the listener above, the browser
  // would follow the link itself. Take the address away until the event is over.
  addEventListener('click', (event) => {
    const link = linkOf(event);
    if (!link) return;
    for (const name of ['stopPropagation', 'stopImmediatePropagation']) {
      const native = Event.prototype[name];
      event[name] = () => {
        apply(native, event, []);
        const href = link.getAttribute('href');
        if (href === null) return;
        link.removeAttribute('href');
        later(() => {
          if (!link.hasAttribute('href')) link.setAttribute('href', href);
          if (!event.defaultPrevented) follow(link, event);
        });
      };
    }
  }, true);

  addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !event.defaultPrevented && !document.fullscreenElement) tell('escape');
  });

  // ---- Reports ----

  document.addEventListener('securitypolicyviolation', (event) => {
    if (/^(https?|wss?):/.test(event.blockedURI)) reportBlocked(event.blockedURI, event.effectiveDirective);
  });
  addEventListener('pagehide', () => tell('left'));
  addEventListener('message', (event) => {
    if (event.source === parentWindow && typeof event.data?.htmlPreviewHash === 'string') {
      scrollToHash(event.data.htmlPreviewHash);
    }
  });
  addEventListener('load', () => tell('loaded'));
}

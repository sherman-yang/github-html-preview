// Reads JavaScript without running it and finds the other files it loads.

import { parse } from '../vendor/acorn.mjs';

const LOOKS_LIKE_SCRIPT = /\.m?js(?:[?#]|$)/i;
const LOOKS_LIKE_STYLE = /\.css(?:[?#]|$)/i;
const LOADER_NAME = /script|require|load|import/i;

/**
 * Analyzes one script.
 *   imports:  [{ value, start, end }]  module addresses that are written out
 *   computed: [{ start, end, ... }]    import(...) arguments only known at run time;
 *                                      outerStart/outerEnd cover the whole import(...)
 *   metaUrls: [{ start, end }]         uses of import.meta.url
 *   jumps:    [{ start, end }]         addresses given to location.href and the like
 *   frameJumps: [{ start, end, owner }]  the same for the location of a frame. `owner`
 *             is the code before `.location` if only running it shows whether it is a frame
 *   scripts:  Set of addresses the script loads as classic scripts or workers
 *   styles:   Set of style sheets the script loads
 * Throws a SyntaxError if the script cannot be parsed.
 */
export function analyzeScript(code, isModule) {
  const tree = parse(code, {
    ecmaVersion: 'latest',
    sourceType: isModule ? 'module' : 'script',
    allowReturnOutsideFunction: true,
    allowAwaitOutsideFunction: isModule,
    allowHashBang: true,
  });
  const nodes = flatten(tree);
  const scope = collectConstants(nodes);
  const found = { imports: [], computed: [], metaUrls: [], jumps: [], frameJumps: [], scripts: new Set(), styles: new Set() };
  for (const node of nodes) VISIT[node.type]?.(node, found, scope);
  for (const jump of found.frameJumps) jump.owner &&= code.slice(jump.owner.start, jump.owner.end);
  return found;
}

/** Lists every node. Uses its own stack, because bundled code can nest very deeply. */
function flatten(root) {
  const nodes = [];
  const stack = [root];
  while (stack.length) {
    const node = stack.pop();
    nodes.push(node);
    for (const key in node) {
      const value = node[key];
      if (Array.isArray(value)) {
        for (const item of value) if (typeof item?.type === 'string') stack.push(item);
      } else if (typeof value?.type === 'string') {
        stack.push(value);
      }
    }
  }
  return nodes;
}

/** Finds names that are set once to a fixed text, and names holding a new <script> or <link>. */
function collectConstants(nodes) {
  const values = new Map();
  const changed = new Set();
  const elements = new Map();
  const declared = new Set();
  const bind = (id, init) => {
    if (id?.type !== 'Identifier') return;
    if (values.has(id.name)) changed.add(id.name);
    if (init) values.set(id.name, init);
    const tag = createdTag(init);
    if (tag) elements.set(id.name, tag);
  };
  for (const node of nodes) {
    if (node.type === 'VariableDeclarator') {
      bind(node.id, node.init);
      if (node.id.type === 'Identifier') declared.add(node.id.name);
    } else if (node.type === 'AssignmentExpression') {
      bind(node.left, node.right);
      if (node.operator !== '=' && node.left.type === 'Identifier') changed.add(node.left.name);
    } else if (node.type === 'UpdateExpression' && node.argument.type === 'Identifier') {
      changed.add(node.argument.name);
    } else if (node.params) {
      for (const param of node.params) {
        if (param.type !== 'Identifier') continue;
        changed.add(param.name);
        declared.add(param.name);
      }
    }
  }
  for (const name of changed) values.delete(name);
  // A reused name (common in minified code) says nothing about the element.
  for (const name of changed) elements.delete(name);
  return { values, elements, declared };
}

function createdTag(node) {
  if (node?.type !== 'CallExpression' || propertyName(node.callee) !== 'createElement') return null;
  const tag = node.arguments[0];
  return tag?.type === 'Literal' ? String(tag.value).toLowerCase() : null;
}

function propertyName(node) {
  if (node?.type !== 'MemberExpression') return null;
  if (!node.computed) return node.property.name ?? null;
  return node.property.type === 'Literal' ? String(node.property.value) : null;
}

/** Works out a text made of fixed pieces. Returns null if it depends on anything else. */
function fixedText(node, scope, depth = 0) {
  if (!node || depth > 20) return null;
  const next = (child) => fixedText(child, scope, depth + 1);
  switch (node.type) {
    case 'Literal':
      return typeof node.value === 'string' ? node.value : null;
    case 'TemplateLiteral': {
      let text = '';
      for (let i = 0; i < node.quasis.length; i += 1) {
        text += node.quasis[i].value.cooked ?? '';
        if (i < node.expressions.length) {
          const part = next(node.expressions[i]);
          if (part === null) return null;
          text += part;
        }
      }
      return text;
    }
    case 'BinaryExpression': {
      if (node.operator !== '+') return null;
      const left = next(node.left);
      const right = left === null ? null : next(node.right);
      return right === null ? null : left + right;
    }
    case 'ConditionalExpression': {
      // The usual form is: page is https ? 'https://...' : 'http://...'
      const options = [next(node.consequent), next(node.alternate)];
      return options.find((option) => option?.startsWith('https:')) ?? null;
    }
    case 'Identifier':
      return scope.values.has(node.name) ? next(scope.values.get(node.name)) : null;
    default:
      return null;
  }
}

/** Whether an expression is the page's location: location, window.location, document.location. */
function isLocation(node, scope) {
  if (node.type === 'Identifier') return node.name === 'location' && !scope.declared.has('location');
  return (
    propertyName(node) === 'location' &&
    node.object.type === 'Identifier' &&
    ['window', 'document', 'self', 'top', 'parent', 'globalThis'].includes(node.object.name)
  );
}

/**
 * Notes the address `value` if `node` is, or may be, the location of a frame:
 * frame.contentWindow.location, window[0].location, or frameName.location.
 */
function addFrameJump(node, value, found, scope) {
  if (propertyName(node) !== 'location' || value.type === 'SpreadElement') return false;
  const known = node.object.type === 'Identifier' ? scope.values.get(node.object.name) : null;
  const isFrame = [node.object, known].some((owner) => propertyName(owner) === 'contentWindow');
  if (!isFrame && !isPlainName(node.object)) return false;
  found.frameJumps.push({ start: value.start, end: value.end, owner: isFrame ? null : node.object });
  return true;
}

/** Names such as a, a.b and a[0], which can be read twice without side effects. */
function isPlainName(node) {
  if (node.type === 'Identifier' || node.type === 'ThisExpression') return true;
  if (node.type !== 'MemberExpression' || !isPlainName(node.object)) return false;
  return !node.computed || node.property.type === 'Literal' || node.property.type === 'Identifier';
}

function elementTag(node, scope) {
  if (node.type === 'Identifier') return scope.elements.get(node.name) ?? null;
  return createdTag(node);
}

function addResource(text, tag, found) {
  if (!text) return;
  if (tag === 'script' || (tag === null && LOOKS_LIKE_SCRIPT.test(text))) found.scripts.add(text);
  else if (LOOKS_LIKE_STYLE.test(text) && (tag === 'link' || tag === null)) found.styles.add(text);
}

function addImport(source, found) {
  if (source?.type === 'Literal' && typeof source.value === 'string') {
    found.imports.push({ value: source.value, start: source.start, end: source.end });
  }
}

const VISIT = {
  ImportDeclaration: (node, found) => addImport(node.source, found),
  ExportNamedDeclaration: (node, found) => addImport(node.source, found),
  ExportAllDeclaration: (node, found) => addImport(node.source, found),
  ImportExpression(node, found, scope) {
    const { start, end } = node.source;
    const value = fixedText(node.source, scope);
    if (value === null) found.computed.push({ start, end, outerStart: node.start, outerEnd: node.end });
    else found.imports.push({ value, start, end });
  },
  MemberExpression(node, found) {
    if (node.object.type === 'MetaProperty' && propertyName(node) === 'url') {
      found.metaUrls.push({ start: node.start, end: node.end });
    }
  },
  // element.src = '...' and element.href = '...'
  AssignmentExpression(node, found, scope) {
    const name = propertyName(node.left);
    const jump = isLocation(node.left, scope) || (name === 'href' && isLocation(node.left.object, scope));
    if (jump) {
      if (node.operator === '=') found.jumps.push({ start: node.right.start, end: node.right.end });
      return;
    }
    if (node.operator === '=') {
      const target = name === 'href' ? node.left.object : node.left;
      if (addFrameJump(target, node.right, found, scope)) return;
    }
    if (name !== 'src' && name !== 'href') return;
    addResource(fixedText(node.right, scope), elementTag(node.left.object, scope), found);
  },
  NewExpression(node, found, scope) {
    if (node.callee.type === 'Identifier' && /^(Shared)?Worker$/.test(node.callee.name)) {
      addResource(fixedText(node.arguments[0], scope), 'script', found);
    }
  },
  CallExpression(node, found, scope) {
    const name = propertyName(node.callee) ?? node.callee.name ?? '';
    const first = node.arguments[0];
    const jumps = first && (name === 'assign' || name === 'replace') && node.callee.object;
    if (jumps && isLocation(node.callee.object, scope)) {
      found.jumps.push({ start: first.start, end: first.end });
    } else if (jumps && addFrameJump(node.callee.object, first, found, scope)) {
      return;
    } else if (name === 'setAttribute') {
      const attribute = fixedText(first, scope);
      if (attribute === 'src' || attribute === 'href') {
        addResource(fixedText(node.arguments[1], scope), elementTag(node.callee.object, scope), found);
      }
    } else if (LOADER_NAME.test(name)) {
      const values = first?.type === 'ArrayExpression' ? first.elements : [first];
      for (const value of values) addResource(fixedText(value, scope), null, found);
    }
  },
  // document.write('<script src="..."></script>') and similar markup
  Literal(node, found) {
    if (typeof node.value !== 'string' || !/<script/i.test(node.value)) return;
    for (const match of node.value.matchAll(/<script\b[^>]*?\ssrc\s*=\s*["']?([^"'\s>]+)/gi)) {
      found.scripts.add(match[1]);
    }
  },
};

/** Replaces parts of a script. `edits` is a list of { start, end, text }. */
export function applyEdits(code, edits) {
  let result = '';
  let position = 0;
  for (const { start, end, text } of [...edits].sort((a, b) => a.start - b.start)) {
    result += code.slice(position, start) + text;
    position = end;
  }
  return result + code.slice(position);
}

/** A JavaScript text literal that is also safe inside an HTML <script>. */
export function quote(value) {
  return JSON.stringify(value).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
}

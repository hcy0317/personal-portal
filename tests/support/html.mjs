// The standalone templates use ordinary HTML tags and quoted attributes.
const attrSource = /([^\s=/>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g;
export function attributes(text) {
  return Object.fromEntries(Array.from(text.matchAll(attrSource), ([, key, a, b, c]) => [key.toLowerCase(), a ?? b ?? c ?? '']));
}

const tagSource = /<\/?([a-z][\w:-]*)\b((?:"[^"]*"|'[^']*'|[^'"<>])*)>/gi;
export function tags(html) {
  return html.replace(/<!--[\s\S]*?-->/g, '').replace(/(<(?:script|style)\b[^>]*>)[\s\S]*?(<\/(?:script|style)>)/gi, '$1$2')
    .matchAll(tagSource);
}

export function scripts(html) {
  return Array.from(html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi),
    ([, attrs, code]) => ({ src: attributes(attrs).src, code }));
}

const selfClosing = new Set('area base br col embed hr img input link meta param source track wbr'.split(' '));
const selectorPart = /(?:\[[^\]]+\]|[^\s\[\],])+/g;
const attributeSelector = /^([^=~*^$|]+?)(?:([*^$]?=)["']?(.*?)["']?)?$/;
function matchesSimple(el, selector) {
  const attrs = Array.from(selector.matchAll(/\[([^\]]+)\]/g), m => m[1]);
  const ident = selector.replace(/\[[^\]]+\]/g, '');
  const tag = /^[a-z][\w:-]*/i.exec(ident)?.[0];
  if (tag && el.tagName !== tag.toUpperCase()) return false;
  const id = /#([\w-]+)/.exec(ident)?.[1];
  if (id && el.id !== id) return false;
  if (Array.from(ident.matchAll(/\.([\w-]+)/g)).some(m => !el.classList.contains(m[1]))) return false;
  return attrs.every(attr => {
    const [, key, op, val] = attributeSelector.exec(attr) ?? [];
    const actual = el.getAttribute(key);
    if (actual === null) return false;
    if (op === '*=') return actual.includes(val);
    if (op === '^=') return actual.startsWith(val);
    if (op === '$=') return actual.endsWith(val);
    return op === '=' ? actual === val : true;
  });
}

function matching(el, selector) {
  return selector.split(',').some(group => {
    const parts = group.match(selectorPart) ?? [];
    if (!parts.length || !matchesSimple(el, parts.pop())) return false;
    for (const ancestor of parts.reverse()) {
      el = el.parentNode;
      while (el && !matchesSimple(el, ancestor)) el = el.parentNode;
      if (!el) return false;
    }
    return true;
  });
}

export function createDocument(html, onAsset, capture) {
  class Element {
    constructor(tag, attrs = {}) {
      this.tagName = tag.toUpperCase();
      this.attrs = new Map(Object.entries(attrs));
      this.children = [];
      this.parentNode = null;
      this.listeners = new Map();
      this.value = attrs.value ?? '';
      this.checked = 'checked' in attrs;
      this.textContent = '';
      this.scrollTop = 0;
      this.style = { setProperty(name, value) { this[name] = value; } };
      const dataKey = key => `data-${String(key).replace(/[A-Z]/g, c => '-' + c.toLowerCase())}`;
      this.dataset = new Proxy({}, {
        get: (_, key) => this.getAttribute(dataKey(key)) ?? undefined,
        set: (_, key, value) => { this.setAttribute(dataKey(key), value); return true; }
      });
      const classes = () => new Set(this.className.split(/\s+/).filter(Boolean));
      const update = (method, names) => {
        const current = classes();
        for (const name of names) current[method](name);
        this.className = [...current].join(' ');
      };
      this.classList = { contains: name => classes().has(name), add: (...names) => update('add', names),
        remove: (...names) => update('delete', names), toggle: (name, force = !classes().has(name)) => {
          update(force ? 'add' : 'delete', [name]); return force;
        } };
    }
    get id() { return this.getAttribute('id') ?? ''; }
    set id(id) { this.setAttribute('id', id); }
    get className() { return this.getAttribute('class') ?? ''; }
    set className(s) { this.setAttribute('class', s); }
    getAttribute(k) { return this.attrs.get(k) ?? null; }
    hasAttribute(k) { return this.attrs.has(k); }
    removeAttribute(k) { this.attrs.delete(k); }
    setAttribute(k, v) {
      const old = this.getAttribute(k);
      this.attrs.set(k, String(v));
      if (k === 'href' && this.tagName === 'LINK' && old !== v) onAsset(v);
    }
    set innerHTML(html) { this.markup = String(html); this.children = []; parse(this, this.markup); }
    get innerHTML() { return this.markup ?? ''; }
    appendChild(el) { return this.insertBefore(el, null); }
    insertBefore(el, ref) {
      el.parentNode = this;
      this.children.splice(ref ? this.children.indexOf(ref) : this.children.length, 0, el);
      return el;
    }
    matches(q) { return matching(this, q); }
    closest(q) { return this.matches(q) ? this : this.parentNode?.closest(q) ?? null; }
    querySelectorAll(q) {
      const list = [];
      const walk = el => { for (const child of el.children) { if (child.matches(q)) list.push(child); walk(child); } };
      walk(this); return list;
    }
    querySelector(q) { return this.querySelectorAll(q)[0] ?? null; }
    addEventListener(type, fn, options) {
      if (!this.listeners.has(type)) this.listeners.set(type, []);
      this.listeners.get(type).push({ fn, once: Boolean(options?.once) });
    }
    removeEventListener(type, fn) { this.listeners.set(type, (this.listeners.get(type) ?? []).filter(x => x.fn !== fn)); }
    dispatch(type, target = this) {
      const event = { type, target, currentTarget: this, preventDefault() {}, stopPropagation() { this.stopped = true; } };
      for (const { fn, once } of [...this.listeners.get(type) ?? []]) {
        if (once) this.removeEventListener(type, fn);
        capture(fn, event);
      }
      if (!event.stopped && (type === 'click' || type === 'change' || type === 'input')) this.parentNode?.dispatch(type, target);
    }
    click() { this.dispatch('click'); }
    focus() { document.activeElement = this; }
  }
  function parse(parent, markup) {
    const stack = [parent];
    for (const [whole, name, attr] of tags(markup)) {
      const tag = name.toLowerCase();
      if (whole.startsWith('</')) {
        const i = stack.findLastIndex(el => el.tagName === tag.toUpperCase());
        if (i > 0) stack.length = i;
      } else {
        const el = new Element(tag, attributes(attr));
        const container = stack.at(-1);
        container.appendChild(el);
        if (tag === 'option' && container.tagName === 'SELECT' && (el.hasAttribute('selected') || container.value === '')) {
          container.value = el.value;
        }
        if (!selfClosing.has(tag) && !whole.endsWith('/>')) stack.push(el);
      }
    }
  }
  const document = new Element('document');
  document.innerHTML = html;
  document.createElement = tag => new Element(tag);
  document.getElementById = id => document.querySelector(`#${id}`);
  document.documentElement = document.querySelector('html');
  document.head = document.querySelector('head');
  document.body = document.querySelector('body');
  document.readyState = 'loading';
  return document;
}

import assert from 'node:assert/strict';
import vm from 'node:vm';
import { createDocument, scripts } from './html.mjs';
import { sseEvents } from './sse.mjs';

// Run real browser scripts with a small DOM adapter; all fetches and SSE streams use the real listener.
export function browserVm(origin, html) {
  const errors = [], requests = [], pending = new Set(), feeds = [], timers = new Set();
  const storage = new Map(), downloadedAssets = new Set();
  const stop = new AbortController();
  function track(promise) {
    pending.add(promise);
    void promise.then(() => pending.delete(promise), () => pending.delete(promise));
    return promise;
  }
  function capture(callback, ...args) {
    try {
      const result = callback(...args);
      if (result?.then) track(Promise.resolve(result).catch(err => errors.push(String(err?.stack ?? err))));
    } catch (err) { errors.push(String(err?.stack ?? err)); }
  }
  async function network(input, opts = {}) {
    const url = new URL(input, origin);
    const request = { path: url.pathname + url.search, status: null };
    requests.push(request);
    if (url.origin !== origin) {
      const message = `Unexpected external browser request: ${url.origin}${url.pathname}`;
      errors.push(message); throw Error(message);
    }
    const signal = AbortSignal.any([stop.signal, opts.signal ?? AbortSignal.timeout(6500)]);
    const response = await fetch(url, { ...opts, signal, redirect: 'manual' });
    request.status = response.status;
    return response;
  }
  function onAsset(href) {
    if (!href.startsWith('/') || downloadedAssets.has(href)) return;
    downloadedAssets.add(href);
    capture(async () => { await (await network(href)).arrayBuffer(); });
  }
  const document = createDocument(html, onAsset, capture);
  class EventSource {
    constructor(path) {
      this.listeners = new Map();
      this.hello = false;
      this.controller = new AbortController();
      feeds.push(this);
      this.done = this.read(path).catch(err => {
        if (!this.controller.signal.aborted && !stop.signal.aborted) errors.push(String(err?.stack ?? err));
      });
    }
    addEventListener(type, listener) {
      if (!this.listeners.has(type)) this.listeners.set(type, []);
      this.listeners.get(type).push(listener);
    }
    emit(type, data) { for (const fn of this.listeners.get(type) ?? []) capture(fn, { type, data }); }
    close() { this.controller.abort(); }
    async read(path) {
      const res = await network(path, { headers: { Accept: 'text/event-stream' }, signal: this.controller.signal });
      assert.equal(res.status, 200, `EventSource ${path}`);
      assert.match(res.headers.get('content-type') ?? '', /^text\/event-stream/);
      this.emit('open');
      for await (const { event, data } of sseEvents(res)) {
        if (event === 'hello') this.hello = true;
        this.emit(event, data);
      }
    }
  }
  const later = (fn, ms, ...args) => {
    const timer = setTimeout(() => { timers.delete(timer); capture(fn, ...args); }, ms).unref();
    timers.add(timer); return timer;
  };
  const globals = { document, location: new URL(origin), URL, URLSearchParams, AbortController, EventSource, Headers,
    navigator: {},
    console: { log() {}, info() {}, debug() {}, warn: (...args) => errors.push(args.map(String).join(' ')),
      error: (...args) => errors.push(args.map(String).join(' ')) },
    fetch: (...args) => track(network(...args)),
    setTimeout: later, clearTimeout: timer => { timers.delete(timer); clearTimeout(timer); },
    setInterval(fn, ms, ...args) { const timer = setInterval(() => capture(fn, ...args), ms).unref(); timers.add(timer); return timer; },
    clearInterval: timer => { timers.delete(timer); clearInterval(timer); },
    requestAnimationFrame: fn => later(fn, 0, performance.now()),
    cancelAnimationFrame: timer => { timers.delete(timer); clearTimeout(timer); },
    localStorage: { getItem: key => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, String(value)),
      removeItem: key => storage.delete(key) },
    addEventListener() {}, removeEventListener() {},
  };
  globals.window = globals;
  const context = vm.createContext(globals);
  return { document, globals, requests, errors, feeds,
    async boot() {
      const source = scripts(html);
      const external = source.filter(s => s.src);
      const resources = Promise.all(external.map(async ({ src }) => ({ src, result: await network(src) })));
      for (const [i, { code }] of source.filter(s => !s.src).entries()) {
        vm.runInContext(code, context, { filename: `index.html#inline-${i + 1}`, timeout: 2500 });
      }
      for (const { src, result } of await resources) {
        assert.equal(result.status, 200, `${src} should load before frontend boot`);
        vm.runInContext(await result.text(), context, { filename: new URL(src, origin).pathname, timeout: 2500 });
      }
      document.readyState = 'interactive';
      document.dispatch('DOMContentLoaded');
      document.readyState = 'complete';
    },
    async settle() {
      // Drain the initial callbacks and every finite request they schedule; SSE streams stay open.
      do {
        await Promise.allSettled([...pending]);
        await new Promise(resolve => setImmediate(resolve));
      } while (pending.size);
    },
    async close() {
      stop.abort();
      for (const timer of timers) { clearTimeout(timer); clearInterval(timer); }
      await Promise.allSettled([...pending, ...feeds.map(feed => feed.done)]);
    } };
}

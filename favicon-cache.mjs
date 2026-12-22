import { createHash } from 'node:crypto';
import { lookup } from 'node:dns';
import { createReadStream } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import http from 'node:http';
import https from 'node:https';
import { BlockList, isIP } from 'node:net';
import path from 'node:path';
import { Readable } from 'node:stream';

import { fileURLToPath } from 'node:url';
const runtimeDir = fileURLToPath(new URL('./data/', import.meta.url));
const HTML_LIMIT = 128 * 1024;
const IMAGE_LIMIT = 256 * 1024;
const blocked = new BlockList();
blocked.addAddress('0.0.0.0');
blocked.addAddress('::', 'ipv6');
blocked.addSubnet('169.254.0.0', 16);
blocked.addSubnet('fe80::', 10, 'ipv6');
const loopback = new BlockList();
loopback.addSubnet('127.0.0.0', 8);
loopback.addAddress('::1', 'ipv6');

class BadAddress extends Error {}

function checkHost(host, allowLoopback) {
  const family = isIP(host) === 6 ? 'ipv6' : 'ipv4';
  const local = /^(?:.*\.)?localhost\.?$/i.test(host) || loopback.check(host, family);
  if (blocked.check(host, family) || (local && !allowLoopback)) throw new BadAddress();
  return local;
}

function checkUrl(url, allowLoopback) {
  if (!url?.hostname || !['http:', 'https:'].includes(url.protocol) || url.username || url.password) {
    throw new BadAddress();
  }
  return checkHost(url.hostname.replace(/^\[|\]$/g, ''), allowLoopback);
}

function isLoopbackIp({ hostname }) {
  return hostname === '[::1]' || (isIP(hostname) === 4 && hostname.startsWith('127.'));
}

// Check the addresses used by the socket itself, not a separate DNS preflight.
function request(url, { signal, headers, insecureLoopbackTls }) {
  const client = url.startsWith('https:') ? https : http;
  return new Promise((resolve, reject) => {
    client.get(url, {
      signal, headers, agent: false,
      ...(client === https && insecureLoopbackTls === true && isLoopbackIp(new URL(url)) ? { rejectUnauthorized: false } : {}),
      lookup(host, options, done) {
        lookup(host, options, (error, addresses, family) => {
          if (error) return done(error);
          try {
            const local = checkHost(host, true);
            for (const entry of Array.isArray(addresses) ? addresses : [{ address: addresses }]) {
              checkHost(entry.address, local);
            }
          } catch (err) { return done(err); }
          done(null, addresses, family);
        });
      },
    }, res => {
      resolve({ status: res.statusCode, headers: new Headers(res.headers), body: Readable.toWeb(res) });
    }).on('error', reject);
  });
}

async function readBounded(body, limit, truncate) {
  const chunks = [];
  let size = 0;
  for await (const chunk of body) {
    if (size + chunk.length > limit && !truncate) return null;
    chunks.push(chunk.subarray(0, limit - size));
    size += chunk.length;
    if (truncate && size >= limit) break;
  }
  return Buffer.concat(chunks);
}

async function load(fetchFn, url, allowLoopback, html) {
  try {
    for (let hops = 0; hops <= 3; hops++) {
      allowLoopback = checkUrl(url, allowLoopback);
      const res = await fetchFn(url.href, { redirect: 'manual', signal: AbortSignal.timeout(4000) });
      const mime = res.headers.get('content-type')?.split(';')[0].trim().toLowerCase();
      if (res.status === 200 && res.body && (html ? mime === 'text/html' || mime === 'application/xhtml+xml' : true)) {
        const body = await readBounded(res.body, html ? HTML_LIMIT : IMAGE_LIMIT, html);
        return { url, mime, body };
      }
      await res.body?.cancel();
      const location = res.headers.get('location');
      if (![301, 302, 303, 307, 308].includes(res.status) || !location) return { url, status: res.status };
      url = URL.parse(location, url);
    }
  } catch (err) {
    if (err instanceof BadAddress) throw err;
  }
  return {};
}

function discover(html, base) {
  const candidates = new Map();
  for (const [tag] of html.matchAll(/<link\b(?:[^<>"']|"[^"]*"|'[^']*')*>/gi)) {
    const attrs = Object.create(null);
    for (const [, key, double, single, bare] of tag.matchAll(/\s([^\s=/>]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g)) {
      attrs[key.toLowerCase()] = double ?? single ?? bare;
    }
    const rel = attrs.rel?.toLowerCase().split(/\s+/);
    const apple = rel?.includes('apple-touch-icon') || rel?.includes('apple-touch-icon-precomposed');
    if (!attrs.href || !(apple || rel?.includes('icon'))) continue;
    const icon = URL.parse(attrs.href.replace(/&amp;/gi, '&'), base);
    if (!icon) continue;
    icon.hash = '';
    let type = attrs.type?.toLowerCase();
    if (icon.protocol === 'data:') {
      type = inlineHeader.exec(icon.href)?.[1].toLowerCase();
      if (!imageTypes.has(type)) continue;
    } else if (!['https:', 'http:'].includes(icon.protocol)) continue;
    const rank = apple ? 3 : type === 'image/svg+xml' || /\.svg$/i.test(icon.pathname) ? 0 :
      type === 'image/png' || /\.png$/i.test(icon.pathname) ? 1 : 2;
    candidates.set(icon.href, Math.min(candidates.get(icon.href) ?? rank, rank));
  }
  return [...candidates].sort((a, b) => a[1] - b[1]).slice(0, 3).map(([href]) => href);
}

const imageTypes = new Set(['image/png', 'image/x-icon', 'image/vnd.microsoft.icon', 'image/svg+xml',
  'image/webp', 'image/jpeg', 'image/gif']);

function imageMime(body, mime) {
  if (!body?.length || body.length > IMAGE_LIMIT) return null;
  const hex = body.subarray(0, 12).toString('hex');
  if (hex.startsWith('89504e470d0a1a0a')) return 'image/png';
  if (hex.startsWith('00000100')) return mime === 'image/vnd.microsoft.icon' ? mime : 'image/x-icon';
  if (hex.startsWith('ffd8ff')) return 'image/jpeg';
  if (/^474946383[79]61/.test(hex)) return 'image/gif';
  if (/^52494646.{8}57454250/.test(hex)) return 'image/webp';
  let text = body.toString('utf8').trimStart();
  if (/<(?:!doctype\s+html|html|head|body|form)\b/i.test(text)) return null;
  // Consume XML prolog/comments individually so malformed input cannot backtrack across them.
  for (;;) {
    const preamble = /^<(?:(?:\?xml|!DOCTYPE\s+svg)\b[^>]*>|!--[\s\S]*?-->)\s*/i.exec(text);
    if (!preamble) break;
    text = text.slice(preamble[0].length);
  }
  if (/^<svg[\s/>]/i.test(text)) {
    if (/<(?:[\w.-]+:)?(?:script|foreignObject|iframe|embed|object)\b|\son[\w:-]+\s*=|javascript\s*:/i.test(text)) return null;
    return 'image/svg+xml';
  }
  if (text.startsWith('<') || mime === 'image/svg+xml') return null;
  return imageTypes.has(mime) ? mime : null;
}

const inlineHeader = /^data:([^;,]+)(?:;charset=[^;,]+)?(;base64)?,/i;

function decodeInline(href) {
  const [header, , base64] = inlineHeader.exec(href);
  // Decode bytes, not UTF-8 strings: percent-encoded PNGs can contain non-text octets.
  const payload = href.slice(header.length).replace(/%([a-f\d]{2})/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16)));
  if (base64 && !/^[a-z\d+/\s]*={0,2}$/i.test(payload)) return {};
  const body = Buffer.from(payload, base64 ? 'base64' : 'latin1');
  return { body }; // Require a recognized signature, never trust the data URL's declared type.
}

async function probe(fetchFn, url, local) {
  const page = await load(fetchFn, url, local, true);
  if (page.status === 401 || page.status === 403) return { status: 404 };
  const base = page.url || url;
  const candidates = page.body ? discover(page.body.toString('utf8'), base) : [];
  for (const prefix of [new URL('.', base).href, `${base.origin}/`]) {
    for (const ext of ['ico', 'svg', 'png']) candidates.push(`${prefix}favicon.${ext}`);
  }
  for (const href of new Set(candidates)) {
    const image = href.startsWith('data:') ? decodeInline(href) :
      await load(fetchFn, new URL(href), checkUrl(base, local), false);
    const mime = imageMime(image.body, image.mime);
    if (mime) return { status: 200, mime, body: image.body };
  }
  return { status: 404 };
}

async function probeLocal(fetchFn, upstream) {
  const target = URL.parse(upstream.url);
  if (!target || !isLoopbackIp(target)) return;
  const insecureLoopbackTls = target.protocol === 'https:' && upstream.insecureLoopbackTls === true;
  // Keep server-only headers on this exact listener, including every redirect and icon link.
  const localFetch = (href, options) => {
    if (new URL(href).origin !== target.origin) throw new BadAddress();
    return fetchFn(href, { ...options, headers: upstream.headers, insecureLoopbackTls });
  };
  try {
    return await probe(localFetch, target, true);
  } catch (err) {
    if (!(err instanceof BadAddress)) throw err;
  }
}

async function probeFile(filePath) {
  try {
    const body = await readBounded(createReadStream(filePath, { end: IMAGE_LIMIT }), IMAGE_LIMIT, false);
    const mime = imageMime(body);
    if (mime) return { status: 200, mime, body };
  } catch { /* A missing or unreadable local icon falls back to the public URL. */ }
}

const CAPACITY = 128;
const HIT_TTL = 24 * 60 * 60 * 1000;
const MISS_TTL = 10 * 60 * 1000;

// A fixed number of disk slots bounds storage without a timer or startup scan.
function diskSlot(dir, key) {
  const hash = createHash('sha256').update(key).digest('hex');
  const slot = parseInt(hash.slice(0, 2), 16) % CAPACITY;
  return { hash, file: path.join(dir, `${slot}.json`) };
}

async function readSlot({ hash, file }, time) {
  try {
    const entry = JSON.parse(await readFile(file, 'utf8'));
    if (entry.hash !== hash || !Number.isFinite(entry.expires) || entry.expires <= time) return;
    if (entry.status === 404) return { expires: entry.expires, result: { status: 404 } };
    const body = Buffer.from(entry.body, 'base64');
    const mime = imageMime(body, entry.mime);
    if (mime) return { expires: entry.expires, result: { status: 200, mime, body } };
  } catch { /* An absent or incomplete slot is a cache miss. */ }
}

export function createFaviconCache({
  runtime, cacheDir, dir = cacheDir ?? runtime?.paths?.faviconDir ?? path.join(runtimeDir, 'favicons'), fetchFn = request, now = Date.now, resolveLocalUpstream,
} = {}) {
  if (Number(process.env.PORTAL_RUNNER_PORT) === 0) dir = null;
  const memory = new Map();
  const inflight = new Map();

  function remember(key, entry) {
    memory.delete(key);
    memory.set(key, entry);
    if (memory.size > CAPACITY) memory.delete(memory.keys().next().value);
    return entry.result;
  }

  async function get(raw, { fresh = false } = {}) {
    try {
      if (typeof raw !== 'string' || !/^https?:\/\//i.test(raw) || /[\s\p{Cc}]/u.test(raw)) throw new BadAddress();
      const url = URL.parse(raw);
      const local = checkUrl(url, true);
      url.hash = '';
      const key = url.href;
      if (!fresh) {
        if (inflight.has(key)) return await inflight.get(key);
        const entry = memory.get(key);
        if (entry?.expires > now()) return remember(key, entry);
      }

      const pending = (async () => {
        const upstream = resolveLocalUpstream?.(url);
        const slot = dir && diskSlot(dir, upstream ? `local-v2:${key}` : key);
        if (!fresh && slot) {
          const cached = await readSlot(slot, now());
          if (cached && inflight.get(key) === pending) return remember(key, cached);
        }
        let result = upstream?.url && await probeLocal(fetchFn, upstream);
        if (result?.status !== 200 && upstream?.filePath) result = await probeFile(upstream.filePath);
        if (result?.status !== 200) result = await probe(fetchFn, url, local);
        // An explicit refresh supersedes an older request still in flight.
        if (inflight.get(key) !== pending) return result;
        const expires = now() + (result.status === 200 ? HIT_TTL : MISS_TTL);
        remember(key, { expires, result });
        if (slot) {
          try {
            await mkdir(dir, { recursive: true });
            const record = { hash: slot.hash, expires, ...result, body: result.body?.toString('base64') };
            await writeFile(slot.file, JSON.stringify(record));
          } catch { /* The memory cache remains usable on read-only hosts. */ }
        }
        return result;
      })();
      inflight.set(key, pending);
      try { return await pending; }
      finally { if (inflight.get(key) === pending) inflight.delete(key); }
    } catch (err) {
      if (err instanceof BadAddress) return { status: 400 };
      throw err;
    }
  }

  async function handle(res, params) {
    const { status, mime, body } = await get(params.get('url'), { fresh: params.get('fresh') === '1' });
    if (status === 200) {
      res.writeHead(200, {
        'Content-Type': mime,
        'Cache-Control': 'public, max-age=86400',
        'X-Content-Type-Options': 'nosniff',
        'Content-Security-Policy': "default-src 'none'; sandbox",
      });
      return res.end(body);
    }
    res.writeHead(status, {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': status === 404 ? 'private, max-age=300' : 'no-store',
      'X-Content-Type-Options': 'nosniff',
    });
    res.end(JSON.stringify({ ok: false, error: status === 404 ? '未探测到站点图标' : '无效图标探测地址' }));
  }
  return { get, handle };
}

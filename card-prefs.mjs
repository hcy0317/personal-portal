import { fileURLToPath } from 'node:url';
import { checkPortalOrigin } from './portal-runtime.mjs';
import { randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';

const DEFAULT_FILE = fileURLToPath(new URL('./data/card-prefs.json', import.meta.url));
export const DEFAULT_GROUPS = ['services', 'homelab', 'bookmarks'];
const ID_RE = /^[a-zA-Z0-9._:@-]{1,80}$/;
const FORBIDDEN_KEYS = new Set(['__proto__', 'prototype', 'constructor']);

function emptyPrefs() {
  return { version: 1, updatedAt: null, order: {}, overrides: {} };
}

class InvalidPrefs extends Error {}

function check(condition) {
  if (!condition) throw new InvalidPrefs();
}

function fields(value, allowed) {
  check(value !== null && typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype);
  if (allowed) check(Object.keys(value).every(key => allowed.includes(key)));
}

function validId(id) {
  return typeof id === 'string' && ID_RE.test(id) && !FORBIDDEN_KEYS.has(id);
}

function applyOrder(target, order, groups) {
  fields(order, groups);
  for (const [group, ids] of Object.entries(order)) {
    check(Array.isArray(ids) && ids.length <= 100 && ids.every(validId));
    if (ids.length) target[group] = [...new Set(ids)];
    else delete target[group];
  }
}

export function validLink(value) {
  if (!/^https?:\/\//i.test(value) || /[\s\p{Cc}<>\\]/u.test(value)) return false;
  try { const u = new URL(value); return !!u.hostname && !u.username && !u.password; } catch { return false; }
}

function checkUrl(text) {
  check(text.length <= 512 && validLink(text));
}

function checkIcon(text) {
  check(text.length <= 512 && !/\p{Cc}/u.test(text));
  if (/^preset:[a-z0-9-]{1,24}$/.test(text)) return;
  if (text.startsWith('emoji:')) {
    const emoji = text.slice(6).trim();
    check(emoji.length > 0 && emoji.length <= 16 && !/[<>"'`\\;\u2028\u2029]/u.test(emoji));
    return;
  }
  check(text.startsWith('url:') && /^https?:\/\//i.test(text.slice(4)));
  checkUrl(text.slice(4));
}

// Only literal colors and a short list of gradient tokens, never arbitrary CSS functions.
const channel = String.raw`(?:25[0-5]|2[0-4]\d|1\d\d|\d{1,2})`;
const rgb = String.raw`${channel} *, *${channel} *, *${channel}`;
const alpha = String.raw`(?:0|1(?:\.0+)?|0?\.\d+)`;
const color = String.raw`(?:#(?:[a-f\d]{3,4}|[a-f\d]{6}|[a-f\d]{8})|rgb\( *${rgb} *\)|rgba\( *${rgb} *, *${alpha} *\))`;
const direction = String.raw`(?:(?:(?:[12]?\d{1,2}|3[0-5]\d)(?:\.\d+)?|360(?:\.0+)?)deg|to +(?:(?:top|bottom)(?: +(?:left|right))?|left|right))`;
const stop = String.raw`${color}(?: +(?:100|\d{1,2}(?:\.\d+)?)%)?`;
export const iconBackground = new RegExp(String.raw`^(?:${color}|linear-gradient\( *(?:${direction} *, *)?${stop}(?: *, *${stop})+ *\))$`, 'i');

function applyOverride(target, id, patch) {
  check(validId(id));
  fields(patch, ['name', 'desc', 'url', 'icon', 'iconBg']);
  const card = Object.hasOwn(target, id) ? target[id] : {};
  for (const [key, value] of Object.entries(patch)) {
    check(typeof value === 'string');
    const text = value.trim();
    if (key === 'url') {
      if (text) checkUrl(text);
    } else if (key === 'icon') {
      if (text) checkIcon(text);
    } else if (key === 'iconBg') {
      if (text) check(text.length <= 160 && iconBackground.test(text));
    } else {
      check(!/\p{Cc}/u.test(value) && text.length <= (key === 'name' ? 60 : 160));
    }
    if (text) card[key] = text;
    else delete card[key];
  }
  if (card.name || card.desc || card.url || card.icon || card.iconBg) target[id] = card;
  else delete target[id];
}

export function replacePrefs({ order, overrides }, groups = DEFAULT_GROUPS) {
  const prefs = emptyPrefs();
  applyOrder(prefs.order, order, groups);
  fields(overrides);
  check(Object.keys(overrides).length <= 120);
  for (const [id, patch] of Object.entries(overrides)) applyOverride(prefs.overrides, id, patch);
  return prefs;
}

function parseJson(bytes) {
  try { return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)); }
  catch { throw new InvalidPrefs(); }
}

export async function readPrefs(file, groups = DEFAULT_GROUPS) {
  try {
    const data = parseJson(await readFile(file));
    fields(data, ['version', 'updatedAt', 'order', 'overrides']);
    const { updatedAt } = data;
    check(data.version === 1 && (updatedAt === null || (
      typeof updatedAt === 'string' && Number.isFinite(Date.parse(updatedAt)) &&
      new Date(updatedAt).toISOString() === updatedAt
    )));
    // Ignore removed groups only on disk; API writes still validate every key.
    fields(data.order);
    for (const key of Object.keys(data.order)) if (!groups.includes(key) || !Array.isArray(data.order[key])) delete data.order[key];
    for (const card of Object.values(data.overrides ?? {})) {
      if (card?.url && !validLink(card.url)) delete card.url;
      if (typeof card?.icon === 'string' && card.icon.startsWith('url:') && !validLink(card.icon.slice(4))) delete card.icon;
    }
    return { ...replacePrefs(data, groups), updatedAt };
  } catch (err) {
    if (err.code === 'ENOENT' || err instanceof InvalidPrefs) return emptyPrefs();
    throw err;
  }
}

export async function persist(file, prefs) {
  await mkdir(dirname(file), { recursive: true });
  const temp = `${file}.${randomUUID()}.tmp`;
  try {
    await writeFile(temp, Buffer.isBuffer(prefs) ? prefs : JSON.stringify(prefs, null, 2) + '\n', { flag: 'wx', mode: 0o600 });
    for (let retries = 0; ; retries++) {
      try { return await rename(temp, file); }
      catch (err) {
        if (retries >= 5 || !['EPERM', 'EBUSY', 'EACCES'].includes(err.code)) throw err;
        await delay(40);
      }
    }
  } finally {
    await rm(temp, { force: true });
  }
}

function applyChanges(prefs, body, groups) {
  fields(body);
  if (Object.hasOwn(body, 'overrides')) {
    fields(body, ['order', 'overrides']);
    return replacePrefs(body, groups);
  } else if (body.reset === 'all') {
    fields(body, ['reset']);
    return emptyPrefs();
  } else if (body.reset === 'order') {
    fields(body, ['reset', 'group']);
    if (body.group === undefined) prefs.order = {};
    else {
      check(groups.includes(body.group));
      delete prefs.order[body.group];
    }
  } else if (body.reset === 'override') {
    fields(body, ['reset', 'id']);
    check(validId(body.id));
    delete prefs.overrides[body.id];
  } else if (Object.hasOwn(body, 'patchOverride')) {
    fields(body, ['patchOverride']);
    fields(body.patchOverride);
    const { id, ...patch } = body.patchOverride;
    check(Object.keys(patch).length > 0);
    applyOverride(prefs.overrides, id, patch);
    check(Object.keys(prefs.overrides).length <= 120);
  } else {
    fields(body, ['order']);
    applyOrder(prefs.order, body.order, groups);
  }
  return prefs;
}

// Serialize the entire read-modify-rename cycle, not just the final write.
let writes = Promise.resolve();
export function pruneCardId(file, id) {
  const result = writes.then(async () => {
    let prefs;
    try { prefs = parseJson(await readFile(file)); }
    catch (err) { if (err.code === 'ENOENT') return; throw err; }
    let dirty = Object.hasOwn(prefs.overrides ?? {}, id);
    if (dirty) delete prefs.overrides[id];
    for (const [group, ids] of Object.entries(prefs.order ?? {})) {
      if (!Array.isArray(ids) || !ids.includes(id)) continue;
      prefs.order[group] = ids.filter(key => key !== id); dirty = true;
    }
    if (dirty) await persist(file, { ...prefs, updatedAt: new Date().toISOString() });
  });
  writes = result.catch(() => {});
  return result;
}

export function update(file, body, groups = DEFAULT_GROUPS) {
  const result = writes.then(async () => {
    const prefs = applyChanges(await readPrefs(file, groups), body, groups);
    prefs.updatedAt = new Date().toISOString();
    await persist(file, prefs);
    return prefs;
  });
  // The caller receives the original rejection; the next write may still proceed.
  writes = result.catch(() => {});
  return result;
}

export async function handleCardPrefsRequest(req, res, { sendJson, originCheck = checkPortalOrigin, allowedGroups = DEFAULT_GROUPS, file = process.env.PORTAL_CARD_PREFS_FILE || DEFAULT_FILE }) {
  try {
    const groups = typeof allowedGroups === 'function' ? allowedGroups() : allowedGroups;
    if (req.method === 'GET') return sendJson(res, 200, { ok: true, prefs: await readPrefs(file, groups) });
    if (req.method !== 'POST') return sendJson(res, 405, { ok: false, error: '请求方法不支持' });

    if (req.headers['x-portal-action'] !== '1' || !originCheck(req)) {
      return sendJson(res, 403, { ok: false, error: '卡片偏好请求未通过安全校验' });
    }
    if (!/^application\/json(?:\s*;\s*charset=utf-8)?$/i.test(req.headers['content-type'])) {
      return sendJson(res, 415, { ok: false, error: '请求类型必须为 JSON' });
    }

    const chunks = [];
    let total = 0;
    for await (const chunk of req.iterator({ destroyOnReturn: false })) {
      total += chunk.length;
      if (total > 32768) {
        req.resume();
        return sendJson(res, 413, { ok: false, error: '请求体过大' });
      }
      chunks.push(chunk);
    }
    const prefs = await update(file, parseJson(Buffer.concat(chunks)), groups);
    return sendJson(res, 200, { ok: true, prefs });
  } catch (err) {
    if (err instanceof InvalidPrefs) return sendJson(res, 400, { ok: false, error: '卡片偏好参数不合法' });
    return sendJson(res, 500, { ok: false, error: '卡片偏好存储失败' });
  }
}

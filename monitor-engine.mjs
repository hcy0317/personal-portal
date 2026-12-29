import http from 'node:http';
import https from 'node:https';
import net from 'node:net';
import dns from 'node:dns';
import { randomUUID } from 'node:crypto';
import { loadCollabPortalCatalog } from './collab-portal.mjs';
import { runtimeDir, snapshotStore } from './system-overview.mjs';
import { iconBackground, validLink } from './card-prefs.mjs';

function fail(message, statusCode = 400) { throw Object.assign(new Error(message), { statusCode }); }
const iso = ms => new Date(ms).toISOString();
const blocked = new net.BlockList();
blocked.addSubnet('169.254.0.0', 16);
blocked.addAddress('0.0.0.0');
blocked.addAddress('::', 'ipv6');
blocked.addSubnet('fe80::', 10, 'ipv6');
const loopback = new net.BlockList();
loopback.addSubnet('127.0.0.0', 8); // Includes IPv4-mapped IPv6.
loopback.addAddress('::1', 'ipv6');
export function isLoopback(host) {
  return /^localhost\.?$/i.test(host) || (net.isIP(host) && loopback.check(host, net.isIPv6(host) ? 'ipv6' : 'ipv4'));
}
function denied(address) {
  return blocked.check(address, net.isIPv6(address) ? 'ipv6' : 'ipv4');
}
export function target(raw, type) {
  let url;
  try { url = new URL(raw); } catch { fail('无效探测地址'); }
  const host = url.hostname.replace(/^\[|\]$/g, '');
  if (!host || url.username || url.password || (net.isIP(host) && denied(host))) fail('禁止此探测地址');
  if (type === 'tcp') {
    if (url.protocol !== 'tcp:' || !Number(url.port) || url.search || url.hash || !['', '/'].includes(url.pathname)) fail('需要 tcp://host:port');
  } else if (!['http:', 'https:'].includes(url.protocol)) fail('仅支持 HTTP/HTTPS');
  return { url, host };
}
// Validate the actual connect addresses too (aliases, redirects and DNS rebinding).
export function lookup(host, options, cb, blockLoopback = false) {
  dns.lookup(host, { ...options, all: true }, (err, rows) => {
    if (err) return cb(err);
    if (!rows.length || rows.some(r => denied(r.address) || (blockLoopback && isLoopback(r.address)))) {
      return cb(new Error('禁止此探测地址'));
    }
    if (options.all) cb(null, rows); else cb(null, rows[0].address, rows[0].family);
  });
}
export function accepts(status, codes) {
  return codes.some(range => {
    const [lo, hi = lo] = range.split('-').map(Number);
    return status >= lo && status <= hi;
  });
}
export function defaultCodes(id, tier, overrides = {}) {
  if (Object.hasOwn(overrides, id)) return [...overrides[id]];
  if (tier === 'collab') return ['200-399', '401', '403'];
  return ['200-399'];
}
export async function probeTarget(m, describe = err => err.code || err.message,
  { userAgent = 'PersonalPortal-LiveProbe/3.0' } = {}) {
  const started = Date.now();
  const signal = AbortSignal.timeout(m.timeoutMs);
  try {
    let { url, host } = target(m.url, m.type);
    if (m.type === 'tcp') {
      await new Promise((resolve, reject) => {
        const socket = net.createConnection({ host, port: Number(url.port), lookup, signal });
        socket.once('error', reject).once('connect', () => { socket.destroy(); resolve(); });
      });
      return { ok: true, status: 0, error: '', latencyMs: Date.now() - started };
    }
    for (let hop = 0; ; hop++) {
      const blockLoopback = hop > 0 && !isLoopback(host);
      if (blockLoopback && isLoopback(url.hostname.replace(/^\[|\]$/g, ''))) fail('禁止重定向到回环地址');
      const resolveHost = (name, options, cb) => lookup(name, options, cb, blockLoopback);
      const { status, location } = await new Promise((resolve, reject) => {
        const client = url.protocol === 'https:' ? https : http;
        client.get(url, { lookup: resolveHost, signal, agent: false, headers: { 'User-Agent': userAgent } }, res => {
          resolve({ status: res.statusCode, location: res.headers.location });
          res.destroy();
        }).once('error', reject);
      });
      if (m.followRedirects && location && [301,302,303,307,308].includes(status)) {
        if (hop >= 5) throw Error('重定向次数超限');
        url = target(new URL(location, url), 'http').url;
        continue;
      }
      const ok = accepts(status, m.acceptedStatusCodes);
      return { ok, status, error: ok ? '' : `HTTP ${status}`, latencyMs: Date.now() - started };
    }
  } catch (err) {
    return { ok: false, status: 0, latencyMs: Date.now() - started,
      error: signal.aborted ? describe(new Error('TIMEOUT'), m.timeoutMs) : describe(err, m.timeoutMs) };
  }
}

const ranges = { intervalSec: [3,86400], retryIntervalSec: [1,3600], maxRetries: [0,20], timeoutMs: [100,60000], resendIntervalMin: [0,10080] };
const flags = ['paused','hidden','followRedirects','notifyRecovery'];
const text = { name: 80, host: 255, url: 2048, desc: 256, icon: 512, iconBg: 160, linkUrl: 2048,
  hostChip: 40, auth: 48, detail: 1000, tip: 600, cli: 512 };
const settings = [...Object.keys(ranges), ...flags, 'maintenanceUntil', 'acceptedStatusCodes'];
const cardFields = [...Object.keys(text), 'type', 'group', 'tags', 'actions'];
function safeId(id) {
  return typeof id === 'string' && /^[a-z0-9][a-z0-9._:-]{0,79}$/i.test(id) && !/^collab:/i.test(id) && id !== 'prototype' && !(id in Object.prototype);
}
function validIcon(value) {
  return !value || /^(?:preset:)?[a-z0-9-]{1,24}$/.test(value) ||
    (/^emoji:[^<>"'`\\;\u2028\u2029]{1,16}$/u.test(value) && !!value.slice(6).trim()) ||
    (value.startsWith('url:') && validLink(value.slice(4)));
}
function validIconBg(value) {
  return typeof value === 'string' && value.length <= text.iconBg && (!value || iconBackground.test(value));
}
function singleLine(s, n) { return typeof s === 'string' && s.length <= n && !/[<>\p{Cc}\u2028\u2029]/u.test(s); }

// Historical display preferences are less restrictive than the monitor write API.
export function legacyCardOverride(source, groups) {
  const patch = {};
  for (const [key, raw] of Object.entries(source ?? {})) {
    if (key === 'hidden' && typeof raw === 'boolean') { patch.hidden = raw; continue; }
    if (key === 'group' && groups.includes(raw)) { patch.group = raw; continue; }
    const field = key === 'url' ? 'linkUrl' : key;
    if (typeof raw === 'string' && ['name', 'desc', 'linkUrl', 'icon', 'iconBg'].includes(field)) {
      let value = raw.trim();
      if (field === 'name' || field === 'desc') {
        value = value.replaceAll('->', '→').replace(/[<>\p{Cc}\u2028\u2029]/gu, '').trim()
          .slice(0, text[field]).replace(/[\uD800-\uDBFF]$/, '');
      }
      if (value && singleLine(value, text[field]) && (field !== 'linkUrl' || validLink(value)) &&
          (field !== 'icon' || validIcon(value)) && (field !== 'iconBg' || validIconBg(value))) {
        patch[field] = value; continue;
      }
    }
    console.warn('Ignored invalid legacy card field');
  }
  return patch;
}
function validAction(a) {
  if (!a || typeof a !== 'object' || Object.keys(a).some(k => !['id','label','confirm','params'].includes(k)) ||
      !safeId(a.id) || !singleLine(a.label, 100) || !a.label.trim() || ('confirm' in a && typeof a.confirm !== 'boolean')) return false;
  if (!('params' in a)) return true;
  return a.params && typeof a.params === 'object' && !Array.isArray(a.params) && Object.entries(a.params).every(([k,v]) =>
    safeId(k) && (singleLine(v, 512) || Number.isFinite(v) || typeof v === 'boolean'));
}
function configureMonitor(base, patch, custom, groups, extraFlags) {
  const allowed = custom ? [...settings, ...cardFields] : settings;
  const next = { ...base };
  for (const [k, value] of Object.entries(patch)) {
    if (!allowed.includes(k) && !extraFlags.includes(k)) fail(`不支持修改字段 ${k}`);
    if (ranges[k] && (!Number.isInteger(value) || value < ranges[k][0] || value > ranges[k][1])) fail(`无效参数 ${k}`);
    if ((flags.includes(k) || extraFlags.includes(k)) && typeof value !== 'boolean') fail(`无效开关 ${k}`);
    if (text[k]) {
      const multiline = k === 'detail' || k === 'tip';
      if (typeof value !== 'string' || value.length > text[k] ||
          (multiline ? /[<>\x00-\x08\x0b\x0c\x0e-\x1f\x7f-\x9f]/.test(value) : !singleLine(value, text[k]))) fail(`无效文本 ${k}`);
    }
    if (k === 'linkUrl' && value && !validLink(value)) fail('无效链接 linkUrl');
    if (k === 'icon' && !validIcon(value)) fail('无效图标 icon');
    if (k === 'tags') {
      if (!Array.isArray(value) || value.length > 20 || value.some(t => !singleLine(t, 40))) fail('无效标签 tags');
      next.tags = [...new Set(value.map(t => t.trim()).filter(Boolean))]; continue;
    }
    if (k === 'actions' && (!Array.isArray(value) || value.length > 12 || !value.every(validAction))) fail('无效操作 actions');
    if (k === 'iconBg' && !validIconBg(value)) fail('无效背景色 iconBg');
    if (k === 'acceptedStatusCodes' && (!Array.isArray(value) || !value.length || value.length > 32 || value.some(s => {
      if (typeof s !== 'string' || !/^[1-5]\d\d(?:-[1-5]\d\d)?$/.test(s)) return true;
      const [lo, hi = lo] = s.split('-').map(Number); return lo > hi;
    }))) fail('无效 HTTP 状态码范围');
    if (k === 'maintenanceUntil' && value != null) {
      const ms = typeof value === 'string' ? Date.parse(value) : value;
      if (!Number.isFinite(ms) || Math.abs(ms) > 8.64e15) fail('无效维护时间');
      next[k] = ms > 0 ? iso(ms) : null;
    } else next[k] = typeof value === 'string' ? value.trim() : value;
  }
  if (!next.name || !next.url || !['http','tcp'].includes(next.type)) fail('需要名称、地址和有效探测类型');
  if (custom && !groups.includes(next.group)) fail('无效分组');
  const { host } = target(next.url, next.type);
  next.host ||= host;
  return next;
}

function stats(m, now) {
  const recent = m.heartbeats.filter(h => Date.parse(h.ts) > now - 86400000);
  const times = recent.filter(h => h.ok).map(h => h.latencyMs).sort((a,b) => a-b);
  const bins = m.bins.filter(b => b.ts > now - 86400000);
  const n = bins.reduce((v,b) => v + b.total, 0);
  return { uptime24h: n ? +(bins.reduce((v,b) => v + b.up, 0) * 100 / n).toFixed(2) : null,
    avgLatencyMs: times.length ? Math.round(times.reduce((v,t) => v+t, 0) / times.length) : null,
    p95LatencyMs: times[Math.ceil(times.length * .95) - 1] ?? null };
}
function stateOf(m, now) {
  if (m.paused || m.hidden) return 'paused';
  if (Date.parse(m.maintenanceUntil) > now) return 'maintenance';
  if (!m.lastCheckAt) return 'unknown';
  return !m.consecutiveFailures ? 'up' : m.consecutiveFailures > m.maxRetries ? 'down' : 'pending';
}

export const noChannelDetail = '尚未绑定已启用的告警通知渠道，请在「告警通知渠道」中勾选或前往设置中心添加';

export async function createMonitorEngine({ core = [], seedPacks = [], maxMonitors = 80, catalog = loadCollabPortalCatalog, probe = probeTarget,
  registeredAction, bookmarkExists = () => false,
  extraFlags = [], defaultExtraFlags = {}, extraNotifier, codeOverrides = {},
  channelStore, notificationsEnabled = () => !!channelStore,
  notifier, onRemove, channelNotifier, allowedGroups = ['services', 'homelab', 'bookmarks'], dir = runtimeDir, now = Date.now, emit = () => {}, timeoutMs = 10000, freshTimeoutMs = 10_000 } = {}) {
  const store = snapshotStore(dir, 'monitors.json', 30000);
  const saved = store.load({ strict: true, initial: { items: {} } });
  const record = value => value && typeof value === 'object' && !Array.isArray(value);
  if (!record(saved) || !record(saved.items) || Object.entries(saved.items).some(([id, row]) =>
      !record(row) || row.id !== id ||
      ('custom' in row && typeof row.custom !== 'boolean') ||
      (row.tier === 'custom' && row.custom !== true) ||
      (row.custom === true && (!safeId(id) || ('tier' in row && row.tier !== 'custom'))) ||
      ['heartbeats', 'bins'].some(k => k in row && (!Array.isArray(row[k]) || !row[k].every(record)))) ||
      ('incidents' in saved && (!Array.isArray(saved.incidents) || !saved.incidents.every(record))) ||
      ['appliedSeeds', 'pendingSeedCleanups'].some(k => k in saved && (!Array.isArray(saved[k]) || !saved[k].every(safeId))) ||
      saved.pendingSeedCleanups?.some(id => !saved.appliedSeeds?.includes(id))) {
    throw new Error('Invalid monitors.json snapshot');
  }
  const appliedSeeds = new Set(saved.appliedSeeds || []);
  const pendingSeedCleanups = new Set(saved.pendingSeedCleanups);
  const dormant = new Map(Object.entries(saved.items).filter(([id]) => id.startsWith('collab:')));
  const items = new Map(), timers = new Map(), pending = new Map();
  const groups = () => typeof allowedGroups === 'function' ? allowedGroups() : allowedGroups;
  const removing = new Set(), sending = new Set();
  const incidents = (saved.incidents || []).slice(0,500);
  let muted = saved.globalMutedUntil ?? null, active = false, syncTimer, livePending;
  let updatedAt = saved.updatedAt || iso(now()), collab;
  const configure = (base, patch, custom, groups) => configureMonitor(base, patch, custom, groups, extraFlags);
  const primary = channelNotifier?.sendForMonitor?.bind(channelNotifier) ?? notifier;
  const enabled = key => typeof extraNotifier[key] === 'function' ? extraNotifier[key]() : extraNotifier[key];
  async function deliverExtra(m, kind, detail, opts) {
    if (enabled('active') === false) return;
    if (enabled('isMultiTarget') && !extraNotifier.hasSubscription?.(m.id)) return;
    return extraNotifier.send?.(m, kind, detail, opts);
  }
  async function deliver(m, kind, detail, opts) {
    const results = await Promise.allSettled([
      Promise.resolve().then(() => primary?.(m, kind, detail, opts)),
      deliverExtra(m, kind, detail, opts)
    ]);
    const deliveries = results.filter(r => r.status === 'fulfilled').map(r => r.value);
    return { sent: deliveries.some(d => d === true || d?.sent), results: deliveries.flatMap(d => d?.results ?? []) };
  }
  const dispatch = extraNotifier ? deliver : primary;
  async function testNotify(id, opts) {
    const m = byId(id);
    const detail = typeof opts?.detail === 'string' && opts.detail || '主动触发的服务通知测试';
    const explicitTarget = Boolean(opts && (opts.botId || (Array.isArray(opts.botIds) && opts.botIds.length)));
    const result = explicitTarget ? null : await channelNotifier?.sendForMonitor?.(m, 'test', detail);
    if (result && (result.sent === true || result.matched !== 0)) return result;
    let delivery;
    if (extraNotifier && enabled('active')) {
      delivery = typeof extraNotifier.test === 'function' ? await extraNotifier.test(m, opts) : await deliverExtra(m, 'test', detail, opts);
    }
    else if (typeof notifier?.active === 'function' ? notifier.active() : notifier?.active) {
      const send = typeof notifier === 'function' ? notifier : notifier.send.bind(notifier);
      delivery = await send(m, 'test', detail, opts);
    }
    if (delivery != null) return typeof delivery === 'boolean' ? { ok: delivery, sent: delivery, results: [] } : delivery;
    return result ?? { ok: false, sent: false, matched: 0, results: [], detail: noChannelDetail };
  }
  function publicMonitor(m, beats, now) {
    const { bins, heartbeats, ...fields } = m;
    const row = { ...fields, state: stateOf(m, now), ...stats(m, now), heartbeats: beats ? heartbeats.slice(-beats) : [] };
    if (registeredAction && row.actions) row.actions = row.actions.map(action => {
      const spec = registeredAction(action.id);
      return { ...action, confirm: Boolean(spec?.confirm || action.confirm),
        registeredAction: spec ? { title: spec.title, confirm: Boolean(spec.confirm) } : null };
    });
    return Object.assign(row, extraNotifier?.decorateMonitor?.(row));
  }
  function muteUntil() { return muted === -1 || Date.parse(muted) > now() ? muted : null; }
  function changed() {
    updatedAt = iso(now());
    store.mark(() => ({ appliedSeeds: [...appliedSeeds], pendingSeedCleanups: [...pendingSeedCleanups],
      updatedAt, globalMutedUntil: muteUntil(), items: Object.fromEntries([...dormant, ...items]), incidents }));
  }
  function configEvent(action, monitorId) {
    changed(); emit('monitor:config', { action, monitorId, globalMutedUntil: muteUntil() });
    return store.flush();
  }
  function seed(tier, input) {
    const { id, url, name, host } = input;
    const custom = tier === 'custom';
    // The legacy collab watcher already confirms failures with a second fresh probe.
    const defaults = { id, tier, custom, url, name, host, type: 'http', intervalSec: 300,
      maxRetries: tier === 'collab' ? 0 : 2, retryIntervalSec: 10,
      timeoutMs, followRedirects: false, acceptedStatusCodes: defaultCodes(id, tier, codeOverrides),
      notifyRecovery: true, resendIntervalMin: 360, paused: false, hidden: false, maintenanceUntil: null, state: 'unknown',
      consecutiveFailures: 0, lastCheckAt: null, lastStatus: null, lastLatencyMs: null, lastError: '', heartbeats: [], bins: [] };
    const extras = typeof defaultExtraFlags === 'function' ? defaultExtraFlags(id, tier) : defaultExtraFlags;
    for (const flag of extraFlags) defaults[flag] = extras?.[flag] ?? false;
    const previous = items.get(id) || dormant.get(id) || saved.items?.[id];
    const m = { ...defaults, ...previous, id, tier, custom, url, name, host, nextCheckAt: null };
    if (tier === 'core') m.group = input.group || 'ops';
    if (custom && !validIconBg(m.iconBg)) delete m.iconBg; // Discard unsafe pre-validation snapshots.
    if (tier === 'collab') Object.assign(m, { group: 'collab', host: '@' + input.egress, egress: input.egress, desc: input.desc });
    m.state = stateOf(m, now());
    return m;
  }
  for (const item of core) items.set(item.id, seed('core', item));
  for (const item of Object.values(saved.items || {})) {
    if (item.custom === true) items.set(item.id, seed('custom', item));
  }
  function forget(id) {
    clearTimeout(timers.get(id)); timers.delete(id); items.delete(id);
    closeOpenIncidents(id);
  }
  function closeOpenIncidents(id) {
    for (const i of incidents) if (!i.resolvedAt && i.monitorId === id) resolveIncident(i, now());
  }
  async function sync(forceFresh) {
    const latest = await catalog({ forceFresh });
    collab = latest;
    if (!latest.ok) return;
    const valid = new Set(latest.entries.map(c => c.id));
    let modified = dormant.size > 0;
    for (const id of dormant.keys()) if (!valid.has(id)) closeOpenIncidents(id);
    for (const m of items.values()) if (m.tier === 'collab' && !valid.has(m.id)) { forget(m.id); modified = true; }
    for (const item of latest.entries) {
      const old = items.get(item.id);
      if (old && old.url === item.url && old.name === item.name && old.egress === item.egress && old.desc === item.desc) continue;
      const m = seed('collab', item);
      items.set(item.id, m); schedule(m, true); modified = true;
    }
    dormant.clear();
    if (modified && forceFresh) changed();
    if (modified && active) emit('monitor:config', { action: 'sync' });
  }
  await sync(false);
  for (const pack of seedPacks) {
    if (appliedSeeds.has(pack.id) && !pendingSeedCleanups.has(pack.id)) continue;
    if (!safeId(pack.id)) fail('无效种子包 ID');
    const { overrides = {}, commit } = await pack.prepare?.({ dir, groups: groups() }) ?? {};
    if (appliedSeeds.has(pack.id)) {
      if (!commit) throw new Error('Missing pending seed cleanup');
      await commit();
      pendingSeedCleanups.delete(pack.id); changed(); await store.flush();
      continue;
    }
    for (const card of pack.items) {
      const { id } = card;
      if (!safeId(id)) fail('无效监控 ID');
      if (bookmarkExists(id)) {
        console.warn(`跳过种子包 ${pack.id} 的监控 ${id}：同 ID 书签已存在，保留原书签`);
        continue;
      }
      const merged = { ...card, ...saved.items?.[id], ...overrides[id], id };
      if (!groups().includes(merged.group)) merged.group = groups()[0];
      const patch = Object.fromEntries([...cardFields, ...settings, ...extraFlags]
        .filter(k => Object.hasOwn(merged, k)).map(k => [k, merged[k]]));
      const m = configure(seed('custom', merged), patch, true, groups());
      if (m.hidden) closeOpenIncidents(id);
      m.state = stateOf(m, now()); items.set(id, m);
    }
    for (const id of pack.dropIds ?? []) {
      if (!safeId(id)) fail('无效监控 ID');
      await onRemove?.(id); items.delete(id);
      for (let i = incidents.length - 1; i >= 0; i--) {
        if (incidents[i].monitorId === id && !incidents[i].resolvedAt) incidents.splice(i, 1);
      }
    }
    // The migration marker and merged cards must survive even if external cleanup fails.
    appliedSeeds.add(pack.id);
    if (commit) pendingSeedCleanups.add(pack.id);
    changed(); await store.flush();
    if (commit) {
      await commit();
      pendingSeedCleanups.delete(pack.id); changed(); await store.flush();
    }
  }
  // Bootstrap data must not resurrect a deleted monitor when its slug is reused.
  delete saved.items;
  function byId(id) { return items.get(id) || fail('监控不存在', 404); }
  function schedule(m, startup = false) {
    clearTimeout(timers.get(m.id)); timers.delete(m.id); m.nextCheckAt = null;
    if (!active || m.paused || m.hidden) return;
    const retry = m.consecutiveFailures > 0 && m.consecutiveFailures <= m.maxRetries;
    const seconds = retry ? m.retryIntervalSec : m.intervalSec;
    const delay = startup ? Math.random() * 3000 : seconds * 1000 * (.95 + Math.random() * .1);
    m.nextCheckAt = iso(now() + delay);
    timers.set(m.id, setTimeout(() => run(m).catch(() => {}), delay).unref());
  }
  function resolveIncident(i, ts) {
    i.resolvedAt = iso(ts); i.durationSec = Math.max(0, Math.floor((ts - Date.parse(i.startedAt)) / 1000));
  }
  async function notifyChannels(m, incident, kind) {
    if ((kind === 'recovery' && !m.notifyRecovery) || !dispatch || muteUntil() || sending.has(incident.id) || ['maintenance','paused'].includes(m.state)) return;
    sending.add(incident.id);
    try {
      const delivery = await dispatch(m, kind, m.lastError);
      if (delivery === true || delivery?.sent) {
        if (kind === 'resend') incident.resendCount++;
        incident[kind === 'recovery' ? 'recoveredNotifiedAt' : 'notifiedAt'] = iso(now());
        changed();
      }
    } catch { /* Channel failures must not interfere with probing. */ }
    finally { sending.delete(incident.id); }
    if (kind !== 'recovery' && incident.resolvedAt && items.get(m.id) === m) void notifyChannels(m, incident, 'recovery');
  }
  function transition(m, at) {
    const from = m.state, to = stateOf(m, at); m.state = to;
    let incident = incidents.find(i => i.monitorId === m.id && !i.resolvedAt);
    if (to === 'down') {
      if (!incident) {
        incident = { id: randomUUID(), monitorId: m.id, name: m.name, host: m.host, tier: m.tier, startedAt: iso(at),
          resolvedAt: null, durationSec: null, error: m.lastError, status: m.lastStatus, notifiedAt: null, resendCount: 0, recoveredNotifiedAt: null };
        incidents.unshift(incident);
        if (incidents.length > 500) incidents.splice(incidents.findLastIndex(i => i.resolvedAt), 1);
      }
      if (!incident.notifiedAt || (m.resendIntervalMin && at - Date.parse(incident.notifiedAt) >= m.resendIntervalMin * 60000)) {
        void notifyChannels(m, incident, incident.notifiedAt ? 'resend' : 'down');
      }
    } else if (incident && !m.consecutiveFailures && !m.paused) {
      resolveIncident(incident, at);
      void notifyChannels(m, incident, 'recovery');
    }
    if (from !== to) emit('monitor:state', { monitorId: m.id, name: m.name, host: m.host, tier: m.tier, from, to, error: m.lastError, incident: incident || null });
  }
  function run(m, { maxTimeoutMs = Infinity } = {}) {
    if (pending.has(m.id)) return pending.get(m.id);
    const work = (async () => {
      let result;
      const timeoutMs = Math.min(m.timeoutMs, maxTimeoutMs);
      try { result = await probe(timeoutMs === m.timeoutMs ? m : { ...m, timeoutMs }); }
      catch { result = { ok: false, status: 0, error: '探测失败', latencyMs: 0 }; }
      if (items.get(m.id) !== m) return null; // deleted or reconfigured in flight
      const at = now(), ts = iso(at);
      m.consecutiveFailures = result.ok ? 0 : m.consecutiveFailures + 1;
      Object.assign(m, { lastCheckAt: ts, lastStatus: result.status, lastLatencyMs: result.latencyMs, lastError: result.error });
      transition(m, at);
      const heartbeat = { ts, state: m.state, ...result };
      m.heartbeats.push(heartbeat); if (m.heartbeats.length > 180) m.heartbeats.shift();
      // 5-minute counts preserve a full day of availability beyond the 180-beat detail ring.
      const bucket = Math.floor(at / 300000) * 300000;
      if (m.bins.at(-1)?.ts !== bucket) m.bins.push({ ts: bucket, up: 0, total: 0 });
      if (m.bins.length > 288) m.bins.shift();
      m.bins.at(-1).total++; if (result.ok) m.bins.at(-1).up++;
      schedule(m); changed();
      emit('monitor:heartbeat', { monitorId: m.id, heartbeat, ...stats(m, at), state: m.state, nextCheckAt: m.nextCheckAt });
      return heartbeat;
    })().finally(() => {
      pending.delete(m.id);
      const current = items.get(m.id);
      if (current && current !== m) schedule(current, true);
    });
    pending.set(m.id, work); return work;
  }
  function probeAll(_includeCustom = true, opts) {
    return Promise.all([...items.values()].filter(m => !m.paused && !m.hidden).map(m => run(m, opts)));
  }
  function project(cached = true, elapsedMs = 0) {
    const services = {}, offlineList = [], collabOfflineList = [];
    const at = now();
    let total = 0, online = 0, collabTotal = 0, collabOnline = 0;
    for (const m of items.values()) {
      if (m.hidden || (m.tier === 'collab' && !collab.ok)) continue;
      const { id, name, host, tier, egress } = m;
      const status = m.lastStatus ?? 0, error = m.lastError;
      const state = stateOf(m, at);
      // Fresh core checks expose a failed attempt to health-check. The collab
      // watcher requires boolean ok to agree with its confirmed outage list.
      const ok = state !== 'down' && !(!cached && tier !== 'collab' && state === 'pending');
      services[id] = { name, host, tier, egress, state, ok, status, latencyMs: m.lastLatencyMs, error };
      if (tier !== 'collab') {
        total++; if (state === 'up') online++;
        if (state === 'down') offlineList.push({ id, name, host, status, error });
      } else {
        collabTotal++; if (state === 'up') collabOnline++;
        if (state === 'down') collabOfflineList.push({ id, name, host: id.slice(7), egress, status, error });
      }
    }
    return { ok: true, checkedAt: updatedAt, elapsedMs, total, online, offline: offlineList.length, offlineList,
      collabTotal, collabOnline, collabOffline: collabOfflineList.length, collabOfflineList,
      collabSource: collab.source, collabRev: collab.rev, collabItems: (collab.entries ?? []).filter(c => !items.get(c.id)?.hidden), services, cached,
      globalMutedUntil: muteUntil(), monitorEngineActive: true };
  }
  function live(fresh = false) {
    if (!fresh) return project();
    if (livePending) return livePending;
    const start = now();
    // An existing scheduled probe owns its full deadline and heartbeat. Bound only the reader.
    let timer, expired = false;
    const deadline = new Promise(resolve => {
      timer = setTimeout(() => { expired = true; resolve(); }, freshTimeoutMs + 500);
    });
    const refresh = sync(true).then(() => {
      if (!expired) return probeAll(true, { maxTimeoutMs: freshTimeoutMs });
    });
    livePending = Promise.race([refresh, deadline]).then(() => {
      if (expired) refresh.catch(() => {});
      return { ...project(expired, now() - start), timedOut: expired };
    }).finally(() => { clearTimeout(timer); livePending = null; });
    return livePending;
  }
  function list(beats = 60) {
    const rows = [...items.values()].map(m => publicMonitor(m, beats, now()));
    const summary = { total: rows.length, up: 0, pending: 0, down: 0, paused: 0, maintenance: 0 };
    for (const m of rows) summary[m.state === 'unknown' ? 'pending' : m.state]++;
    return { ok: true, updatedAt, globalMutedUntil: muteUntil(), summary, items: rows };
  }
  function history(id, limit = 50) { return incidents.filter(i => !id || i.monitorId === id).slice(0, limit); }
  function exportCustom() {
    const keys = ['id', ...settings, ...extraFlags, ...cardFields];
    return [...items.values()].filter(m => m.custom).map(m => Object.fromEntries(keys.filter(k => m[k] !== undefined).map(k => [k, m[k]])));
  }
  return { live, list, history, probeAll, exportCustom,
    async reassignRemovedGroups(validGroupIds) {
      if (!validGroupIds.length) return;
      let moved = false;
      for (const m of items.values()) {
        if (m.tier === 'collab' || validGroupIds.includes(m.group)) continue;
        m.group = validGroupIds[0]; moved = true;
      }
      if (moved) await configEvent('regroup');
    },
    setCollabLoader(loader) { catalog = loader; return sync(true); },
    async importCustom(rows, validGroups, dryRun) {
      if (!Array.isArray(rows) || rows.length > maxMonitors) fail('无效监控列表');
      const next = new Map();
      for (const { id, ...input } of rows) {
        if (!safeId(id) || (items.has(id) && !items.get(id).custom) || next.has(id)) fail('无效监控 ID');
        const base = seed('custom', { id });
        // An imported row replaces its settings, including absent optional fields.
        // Keep probe history from seed, not values introduced by a failed import.
        for (const key of cardFields) delete base[key];
        base.type = 'http'; base.hidden = false;
        next.set(id, configure(base, input, true, validGroups));
      }
      if (dryRun) return;
      for (const old of exportCustom()) if (!next.has(old.id)) await this.remove(old.id);
      for (const [id, m] of next) {
        if (m.hidden) closeOpenIncidents(id);
        m.state = stateOf(m, now()); items.set(id, m); schedule(m, true);
      }
      await configEvent('import');
    },
    has: id => items.has(id) && !removing.has(id),
    get collabCount() { return collab.entries?.length ?? 0; },
    health() {
      const unifiedAlertsActive = active && Boolean(channelStore) && notificationsEnabled();
      const ids = [...items.values()].filter(m => m.tier !== 'collab' && !m.paused && !m.hidden).map(m => m.id);
      const channelOwnedServiceIds = unifiedAlertsActive ? channelStore.ownedDownServiceIds(ids) : [];
      const health = { active, unifiedAlertsActive, channelOwnedServiceIds };
      try { return { ...extraNotifier?.healthContribution?.(), ...health }; }
      catch { return health; }
    },
    start() {
      if (active) return;
      active = true; for (const m of items.values()) schedule(m, true);
      syncTimer = setInterval(() => sync(true).catch(() => {}), 30000).unref();
    },
    async stop() {
      active = false; clearInterval(syncTimer);
      for (const t of timers.values()) clearTimeout(t); timers.clear();
      await store.flush();
    },
    get(id) { return publicMonitor(byId(id), 180, now()); },
    async probe(id) {
      const m = byId(id); if (m.paused || m.hidden) fail('监控已暂停', 409);
      return await run(m) || fail('监控配置已更改', 409);
    },
    test: testNotify, testNotify,
    async create(input) {
      if ([...items.values()].filter(m => m.custom).length >= maxMonitors) fail(`自定义监控上限为 ${maxMonitors}`, 409);
      const slug = String(input.name || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 48);
      const id = `custom:${slug || randomUUID().slice(0, 8)}`;
      if (items.has(id)) fail('监控名称已存在', 409);
      if (bookmarkExists(id)) fail('监控 ID 已被书签使用', 409);
      const m = configure(seed('custom', { id }), { group: groups().includes('ops') ? 'ops' : groups()[0], ...input }, true, groups());
      items.set(id, m); schedule(m, true); await configEvent('create', id); return publicMonitor(m, 180, now());
    },
    async update(id, patch) {
      const old = byId(id), m = configure(old, patch, old.custom === true && old.tier !== 'collab', groups());
      if (!old.hidden && m.hidden) closeOpenIncidents(id);
      if (old.url !== m.url || old.type !== m.type) {
        forget(id); Object.assign(m, { bins: [], heartbeats: [], lastCheckAt: null, lastLatencyMs: null, lastStatus: null, lastError: '', consecutiveFailures: 0 });
      }
      items.set(id, m); m.state = stateOf(m, now()); schedule(m, true);
      if (!m.hidden && m.state !== old.state) emit('monitor:state', { monitorId: id, name: m.name, host: m.host, tier: m.tier, from: old.state, to: m.state, error: m.lastError, incident: null });
      await configEvent('update', id); return publicMonitor(m, 180, now());
    },
    async remove(id) {
      if (byId(id).custom !== true) fail('仅允许删除自定义监控', 403);
      if (removing.has(id)) fail('监控正在删除', 409);
      // Block stale subscription writes while the serialized prune is in progress.
      removing.add(id);
      try {
        if (onRemove) await onRemove(id);
        forget(id); await configEvent('delete', id);
      } finally { removing.delete(id); }
    },
    async mute(minutes) {
      if (![0,30,120,480,-1].includes(minutes)) fail('无效静音时长');
      muted = minutes === -1 ? -1 : minutes ? iso(now() + minutes * 60000) : null;
      await configEvent('mute'); return muted;
    }
  };
}

export async function monitorRequest(engine, method, sub, params, body, send) {
  const count = (key, fallback, max) => Math.min(max, Math.max(0, parseInt(params.get(key) ?? fallback, 10) || 0));
  if (sub === '/monitors') {
    if (method === 'GET') return send(200, engine.list(count('beats', 60, 180)));
    if (method === 'POST') return send(201, { ok: true, monitor: await engine.create(body) });
  }
  if (method === 'GET' && sub === '/monitors/incidents') {
    return send(200, { ok: true, items: engine.history(params.get('monitorId'), count('limit', 50, 500)) });
  }
  if (method === 'POST' && sub === '/monitors/mute') return send(200, { ok: true, globalMutedUntil: await engine.mute(body.minutes) });
  if (method === 'POST' && sub === '/monitors/probe-all') {
    const probes = engine.probeAll();
    if (params.get('async') === '1') { probes.catch(() => {}); return send(202, { ok: true }); }
    await probes; return send(200, engine.list());
  }
  const match = sub.match(/^\/monitors\/([^/]+)(?:\/(probe|test-alert|test-notify))?$/);
  if (!match) fail('接口不存在', 404);
  let id; try { id = decodeURIComponent(match[1]); } catch { fail('无效 ID'); }
  if (match[2]) {
    if (method !== 'POST') fail('需要 POST', 405);
    if (match[2] !== 'probe') return send(200, await engine.testNotify(id, body));
    const heartbeat = await engine.probe(id); return send(200, { ok: true, monitor: engine.get(id), heartbeat });
  }
  if (method === 'GET') return send(200, { ok: true, monitor: engine.get(id), incidents: engine.history(id) });
  if (method === 'PATCH' || method === 'PUT') return send(200, { ok: true, monitor: await engine.update(id, body) });
  if (method === 'DELETE') { await engine.remove(id); return send(200, { ok: true, id }); }
  fail('无效请求方法', 405);
}

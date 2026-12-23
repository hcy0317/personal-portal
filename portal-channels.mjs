import { randomUUID, createHmac } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import http from 'node:http';
import https from 'node:https';
import { persist } from './card-prefs.mjs';
import { checkMutationCsrf } from './portal-runtime.mjs';
import { isLoopback, lookup, noChannelDetail, target } from './monitor-engine.mjs';

export const supportedTypes = Object.freeze(['webhook','feishu','slack','discord','telegram','ntfy','bark','wecom','dingtalk']);
const secretKeys = ['url','webhookUrl','signingSecret','botToken','bearerToken','headers'];
const mask = '[REDACTED]';
const date = () => new Date().toISOString();
function check(condition, statusCode = 400) {
  if (!condition) throw Object.assign(Error(statusCode === 404 ? '渠道不存在' : '无效的通知渠道'), { statusCode });
}
function text(s, limit = 256) { check(typeof s === 'string' && s.length <= limit && !/\p{Cc}/u.test(s)); return s.trim(); }
function object(x) { return x && typeof x === 'object' && Object.getPrototypeOf(x) === Object.prototype; }
const allowLoopback = () => process.env.PORTAL_ALLOW_LOOPBACK_WEBHOOK === '1' || process.env.PORTAL_WEBHOOK_ALLOW_LOOPBACK === '1';
function endpoint(value) {
  check(/^https?:\/\//i.test(value) && !/[\s\\]/.test(value));
  const { host, url } = target(value, 'http');
  check(allowLoopback() || !isLoopback(host));
  return url;
}
const eventKinds = ['down', 'recovery', 'resend'];
function normalizeEvents(events) {
  check(Array.isArray(events) && events.every(kind => eventKinds.includes(kind)));
  return [...new Set(events)];
}
function normalizeServiceEvents(raw) {
  check(object(raw) && Object.keys(raw).length <= 200);
  const result = {};
  for (const [id, values] of Object.entries(raw)) {
    check(/^[a-z0-9._:@-]{1,80}$/i.test(id) && !['__proto__', 'prototype', 'constructor'].includes(id));
    const events = normalizeEvents(values);
    if (events.length) result[id] = events;
  }
  return result;
}
function subscriptions(input, old) {
  const events = normalizeEvents(input.events === undefined ? old?.events ?? ['down', 'recovery'] : input.events);
  const explicit = Object.hasOwn(input, 'serviceEvents');
  const ids = input.serviceIds === undefined ? (explicit ? [] : old?.serviceIds ?? ['*']) : input.serviceIds;
  check(Array.isArray(ids) && ids.length <= 400 && ids.every(k => text(k, 120)));
  if (ids.includes('*')) return { events, serviceIds: ['*'], serviceEvents: {} };
  const serviceEvents = normalizeServiceEvents(explicit ? input.serviceEvents : Object.fromEntries(ids.map(id =>
    [id, old?.serviceEvents && Object.hasOwn(old.serviceEvents, id) ? old.serviceEvents[id] : events])));
  return { events, serviceIds: Object.keys(serviceEvents), serviceEvents };
}
function normalize(input, old) {
  check(object(input) && (input.config === undefined || object(input.config)));
  const data = { ...input, ...input.config };
  const { type = old?.type, name = old?.name, enabled = old?.enabled ?? true } = input;
  check(supportedTypes.includes(type) && (!old || old.type === type) && text(name, 80) && typeof enabled === 'boolean');
  const subscription = subscriptions(input, old);
  const id = old?.id ?? input.id ?? randomUUID();
  check(typeof id === 'string' && /^[a-z0-9._:-]{1,80}$/i.test(id) && !Object.hasOwn(Object.prototype, id) && id !== 'prototype');
  const config = { ...old?.config };
  if (data.webhookUrl && !data.url) data.url = data.webhookUrl;
  for (const k of ['url','botToken','bearerToken','signingSecret','keyword','chatId','priority']) {
    if (data[k] === undefined || data[k] === mask || (secretKeys.includes(k) && data[k] === '')) continue;
    config[k] = text(['chatId','priority'].includes(k) ? String(data[k]) : data[k], k === 'url' ? 4096 : 512);
  }
  if (data.clearSecret === true) delete config.signingSecret;
  if (data.clearToken === true) { delete config.botToken; delete config.bearerToken; }
  if (data.headers !== undefined && data.headers !== mask) {
    check(object(data.headers) && Object.keys(data.headers).length <= 24);
    config.headers = {};
    for (const [key, val] of Object.entries(data.headers)) {
      check(/^[a-z0-9-]{1,64}$/i.test(key) && !/^(host|connection|content-length|transfer-encoding|upgrade|proxy-.*|constructor|prototype)$/i.test(key));
      if (val !== mask) config.headers[key] = text(val, 2048);
      else if (old?.config.headers?.[key]) config.headers[key] = old.config.headers[key];
    }
  }
  if (type === 'telegram') {
    delete config.url;
    check(config.chatId && /^[a-zA-Z0-9:_-]+$/.test(config.botToken || ''));
  } else endpoint(config.url);
  return { id, type, name: name.trim(), enabled, ...subscription, config, createdAt: old?.createdAt || date(), updatedAt: date() };
}
export function sanitizeChannels(items) {
  return items?.map(item => {
    const copy = structuredClone(item);
    for (const obj of [copy, copy.config]) if (obj) for (const k of secretKeys) if (obj[k]) obj[k] = mask;
    return copy;
  }) ?? null;
}
function view({ config, ...item }, lastDelivery = null) {
  const { signingSecret, botToken, bearerToken, url, keyword = '', chatId = '', priority = '', headers = {} } = config;
  const flags = { urlMasked: url ? `${new URL(url).origin}/***` : '', hasSecret: !!signingSecret, hasToken: !!(botToken || bearerToken) };
  return { ...structuredClone(item), ...flags, lastDelivery, config: { ...flags, keyword, chatId, priority,
    headers: Object.fromEntries(Object.keys(headers).map(k => [k, mask])) } };
}
export function createChannelStore({ runtime, dir = runtime?.paths.dataDir, file = join(dir, 'channels.json') } = {}) {
  let items = [], pending = Promise.resolve();
  const deliveries = new Map();
  try {
    const saved = JSON.parse(readFileSync(file, 'utf8'));
    check(Array.isArray(saved.items) && saved.items.length <= 30);
    items = saved.items.map(row => {
      // Legacy wildcard covered all monitor events; manual tests bypass subscriptions.
      if (!Object.hasOwn(row, 'serviceEvents') && Array.isArray(row.events)) {
        row.events = row.events.includes('*') ? eventKinds : row.events.filter(kind => kind !== 'test');
      }
      return { ...normalize(row), createdAt: row.createdAt, updatedAt: row.updatedAt };
    });
  } catch (err) { if (!['ENOENT', 'EPERM', 'EACCES'].includes(err.code)) throw err; }
  function mutate(change) {
    const operation = pending.then(async () => {
      const draft = structuredClone(items), value = change(draft);
      if (value === false) return false; // No subscriptions to prune.
      check(draft.length <= 30 && new Set(draft.map(x => x.id)).size === draft.length);
      await persist(file, { version: 1, items: draft }); items = draft; return value;
    });
    pending = operation.catch(() => {}); return operation;
  }
  function index(rows, id) { const i = rows.findIndex(x => x.id === id); check(i !== -1, 404); return i; }
  const publicItem = item => view(item, deliveries.get(item.id));
  return { list: () => structuredClone(items), publicList: () => items.map(publicItem),
    summary: (rows = items) => rows.map(({ id, type, name, enabled }) => ({ id, type, name, enabled })),
    record: (id, delivery) => deliveries.set(id, delivery),
    create: data => mutate(rows => { const item = normalize(data); rows.push(item); return publicItem(item); }),
    update: (id, data) => mutate(rows => { const i = index(rows, id); rows[i] = normalize(data, rows[i]); return publicItem(rows[i]); }),
    remove: id => mutate(rows => { rows.splice(index(rows, id), 1); deliveries.delete(id); }),
    removeServiceId: id => mutate(rows => {
      let changed = false;
      for (const row of rows) {
        if (!Object.hasOwn(row.serviceEvents, id)) continue;
        delete row.serviceEvents[id];
        row.serviceIds = Object.keys(row.serviceEvents);
        row.updatedAt = date(); changed = true;
      }
      return changed;
    }),
    replace: (next, { restore = false } = {}) => mutate(rows => {
      rows.splice(0, rows.length, ...next.map(row => restore ? structuredClone(row) : normalize(row)));
    }),
    prepareImport(next, mode) {
      const result = new Map(mode === 'merge' ? items.map(x => [x.id, x]) : []);
      let skipped = 0;
      for (const row of next) {
        if (secretKeys.some(k => row[k] === mask || row.config?.[k] === mask)) {
          skipped++; const old = items.find(x => x.id === row.id); if (old) result.set(old.id, old);
        } else { const item = normalize(row); result.set(item.id, item); }
      }
      check(result.size <= 30); return { items: [...result.values()], skipped };
    }
  };
}
export const createPortalChannelStore = createChannelStore;

const maxResponseBytes = 8192;
function responseBuffer() {
  const chunks = [];
  let size = 0;
  return {
    push(chunk) {
      const bytes = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      if (size < maxResponseBytes) chunks.push(bytes.subarray(0, maxResponseBytes - size));
      size += bytes.length;
    },
    result: () => ({ rawText: Buffer.concat(chunks).toString('utf8'), bodyTruncated: size > maxResponseBytes })
  };
}
// Validate DNS records at connect time; no second lookup and no redirect following.
function request(url, { body, signal, headers }) {
  return new Promise((resolve, reject) => {
    const transport = url.protocol === 'https:' ? https : http;
    headers = { ...headers, 'Content-Length': String(Buffer.byteLength(body, 'utf8')) };
    const req = transport.request(url, { method: 'POST', signal, headers, agent: false,
      lookup: (host, options, cb) => lookup(host, options, cb, !allowLoopback()) }, res => {
      // Attach before returning: a close-delimited response can finish in this tick.
      const buffer = responseBuffer();
      res.on('data', buffer.push);
      res.on('error', reject);
      res.on('end', () => resolve({ ok: res.statusCode >= 200 && res.statusCode < 300, status: res.statusCode, ...buffer.result() }));
    });
    req.once('error', reject); req.end(body);
  });
}
const feishuErrors = {
  19024: '关键词不匹配', 19021: '签名校验失败或时间偏差', 19001: 'Webhook Token 无效', 19022: 'IP 不在白名单'
};
async function accepted(type, res) {
  if (!res.ok || res.status < 200 || res.status >= 300) return { ok: false, detail: '发送失败' };
  const success = { ok: true, detail: '发送成功' };
  const providers = { feishu: '飞书', wecom: '企业微信', dingtalk: '钉钉', telegram: 'Telegram' };
  if (!Object.hasOwn(providers, type)) { res.body?.destroy?.(); return success; }
  let { rawText, bodyTruncated } = res;
  if (typeof rawText !== 'string') {
    if (typeof res.text === 'function') rawText = await res.text();
    else {
      const buffer = responseBuffer();
      for await (const chunk of res.body) buffer.push(chunk);
      ({ rawText, bodyTruncated } = buffer.result());
    }
  }
  if (bodyTruncated || Buffer.byteLength(rawText) > maxResponseBytes) return { ok: false, detail: '渠道响应过长' };
  const data = JSON.parse(rawText);
  const code = type === 'feishu' ? data.code ?? data.StatusCode : type === 'telegram' ? data.error_code : data.errcode;
  if (type === 'telegram' ? data.ok === true && !code : code === 0) return success;
  if (!Number.isSafeInteger(code)) return { ok: false, detail: '渠道响应格式异常' };
  const reason = type === 'feishu' && feishuErrors[code] || '请求被拒绝，请检查渠道配置';
  return { ok: false, detail: `${providers[type]}错误 ${code}：${reason}` };
}
const eventStyles = {
  down: { label: '故障告警', emoji: '🚨', severity: 'critical', colorHex: '#DC2626', feishuTemplate: 'red', wecomColor: 'warning', tag: 'rotating_light' },
  recovery: { label: '已恢复', emoji: '✅', severity: 'success', colorHex: '#16A34A', feishuTemplate: 'green', wecomColor: 'info', tag: 'white_check_mark' },
  resend: { label: '持续异常', emoji: '⚠️', severity: 'warning', colorHex: '#EA580C', feishuTemplate: 'orange', wecomColor: 'warning', tag: 'warning' },
  test: { label: '通道测试', emoji: '🔔', severity: 'info', colorHex: '#2563EB', feishuTemplate: 'blue', wecomColor: 'comment', tag: 'bell' }
};
function alertView(item, subject, message, kind, { monitor, siteTitle, publicOrigin }) {
  const style = eventStyles[kind];
  const at = date();
  const heading = monitor?.name ?? subject;
  const title = `${style.emoji} ${style.label} · ${heading}`;
  const prefix = item.config.keyword ? `${item.config.keyword} ` : '';
  const all = item.serviceIds.includes('*');
  const fields = monitor ? [
    ['服务名', monitor.name], ['节点分组', monitor.group || monitor.tier || '—'], ['监控 ID', monitor.id],
    ['探测周期', monitor.intervalSec ? `${monitor.intervalSec} 秒` : '—'], ['连续失败', `${monitor.consecutiveFailures ?? 0} 次`]
  ] : [
    ['渠道名称', item.name], ['订阅范围', all ? '全部服务' : `${item.serviceIds.length} 个服务`],
    ['事件策略', all ? item.events.map(event => eventStyles[event].label).join(' / ') || '未订阅' : '按服务配置']
  ];
  const portalUrl = /^https?:\/\//i.test(publicOrigin) ? publicOrigin : null;
  return { ...style, kind, colorInt: parseInt(style.colorHex.slice(1), 16), title, prefixedTitle: prefix + title, heading: prefix + heading,
    subtitle: monitor ? `${siteTitle} · ${monitor.name}` : siteTitle, siteTitle, portalUrl, at,
    atFormatted: new Date(at).toLocaleString('zh-CN'), fields, detail: message || '—', monitor,
    urgent: kind === 'down' || kind === 'resend' };
}
const plain = content => ({ tag: 'plain_text', content });
function feishuCard({ kind, label, feishuTemplate: template, monitor, fields, detail, portalUrl, prefixedTitle, atFormatted, siteTitle }) {
  const metrics = monitor ? [['通知类型', kind === 'test' ? '卡片测试' : label], ...fields.slice(3)] : fields;
  const elements = [{ tag: 'column_set', flex_mode: 'none', horizontal_spacing: 'small',
    columns: metrics.map(([name, value]) => ({ tag: 'column', width: 'weighted', weight: 1, background_style: 'grey',
      elements: [{ tag: 'div', text: { ...plain(name), text_color: 'grey', text_size: 'notation' } },
        { tag: 'div', text: plain(value) }] })) }, { tag: 'hr' }];
  if (monitor) {
    elements.push({ tag: 'table', page_size: 4,
      columns: [{ name: 'field', display_name: '监控信息', data_type: 'text', width: '100px' },
        { name: 'value', display_name: '详情', data_type: 'text', width: 'auto' }],
      rows: [...fields.slice(0, 3), ['异常详情', detail]].map(([field, value]) => ({ field, value })) });
  } else {
    elements.push({ tag: 'div', text: plain(`测试说明：${detail}`) });
  }
  if (portalUrl) elements.push({ tag: 'button', type: 'primary', text: plain('打开门户'),
    behaviors: [{ type: 'open_url', default_url: portalUrl }] });
  elements.push({ tag: 'div', text: { ...plain(kind === 'test' ? '仅验证通知链路，不改变监控状态。' : '由服务监控自动发送。'),
    text_color: 'grey', text_size: 'notation' } });
  return { schema: '2.0', config: { wide_screen_mode: true }, header: { template,
    title: plain(prefixedTitle),
    subtitle: plain(`${atFormatted} · ${siteTitle}`),
    text_tag_list: [{ tag: 'text_tag', text: plain(monitor ? '服务监控' : '通知渠道'), color: template }]
  }, body: { elements } };
}
const escapeHtml = value => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
const clip = (value, max) => Array.from(value).slice(0, max).join('');
function telegramText(v) {
  const lines = [`<b>${escapeHtml(v.prefixedTitle)}</b>`, '', ...v.fields.map(([name, value]) =>
    `<b>${name}</b>：<code>${escapeHtml(value)}</code>`), '', `<blockquote>${escapeHtml(v.detail)}</blockquote>`,
    `${escapeHtml(v.siteTitle)} · ${escapeHtml(v.atFormatted)}`];
  if (v.portalUrl) lines.push(`<a href="${escapeHtml(v.portalUrl)}">打开门户</a>`);
  return lines.join('\n');
}
function markdownText(v, wecom = false) {
  const heading = wecom ? `<font color="${v.wecomColor}">${v.emoji} ${v.label}</font> **${escapeHtml(v.heading)}**` : `### ${escapeHtml(v.prefixedTitle)}`;
  const lines = [heading, '', ...v.fields.map(([name, value]) => `${wecom ? '' : '- '}**${name}**：${escapeHtml(value)}`),
    '', `> ${escapeHtml(v.detail)}`, '', `${escapeHtml(v.siteTitle)} · ${v.atFormatted}`];
  if (v.portalUrl) lines.push('', `[打开门户](${v.portalUrl})`);
  return lines.join('\n');
}
function discordEmbed(v) {
  return { title: clip(v.prefixedTitle, 256), description: clip(v.detail, 4096), color: v.colorInt,
    fields: v.fields.map(([name, value]) => ({ name, value, inline: true })),
    footer: { text: v.siteTitle }, timestamp: v.at, ...(v.portalUrl && { url: v.portalUrl }) };
}
function slackAttachment(v) {
  const text = value => ({ type: 'plain_text', text: value });
  const blocks = [
    { type: 'header', text: text(clip(v.prefixedTitle, 150)) },
    { type: 'section', fields: v.fields.map(([name, value]) => text(`${name}\n${value}`)) },
    { type: 'section', text: text(clip(v.detail, 3000)) },
    { type: 'context', elements: [text(`${v.siteTitle} · ${v.atFormatted}`)] }
  ];
  if (v.portalUrl) blocks.push({ type: 'actions', elements: [{ type: 'button', text: text('打开门户'), url: v.portalUrl }] });
  return { color: v.colorHex, blocks };
}
function webhookMonitor({ id, name, host, group, tier, state, intervalSec, consecutiveFailures, maxRetries }) {
  return { id, name, host, group: group || tier, state, intervalSec, consecutiveFailures, maxRetries };
}
function payload(item, title, message, kind, context) {
  const { type, config: c } = item;
  const url = endpoint(type === 'telegram' ? `https://api.telegram.org/bot${c.botToken}/sendMessage` : c.url);
  const v = alertView(item, title, message, kind, context);
  const headers = { ...c.headers };
  if (c.bearerToken) headers.Authorization = `Bearer ${c.bearerToken}`;
  let body;
  switch (type) {
    case 'telegram':
      body = { chat_id: c.chatId, parse_mode: 'HTML', text: telegramText(v), disable_web_page_preview: true };
      break;
    case 'slack':
      body = { text: escapeHtml(v.prefixedTitle), attachments: [slackAttachment(v)] };
      break;
    case 'discord':
      body = { embeds: [discordEmbed(v)], allowed_mentions: { parse: [] } };
      break;
    case 'bark':
      body = { title: v.prefixedTitle, subtitle: v.subtitle, group: v.siteTitle, level: v.urgent ? 'timeSensitive' : 'active',
        body: [...v.fields.map(([name, value]) => `${name}：${value}`), '', v.detail, '', v.atFormatted].join('\n'),
        ...(v.portalUrl && { url: v.portalUrl }) };
      break;
    case 'ntfy': {
      headers['Content-Type'] = 'text/plain; charset=utf-8';
      headers.Title = `=?UTF-8?B?${Buffer.from(v.prefixedTitle).toString('base64')}?=`;
      headers.Tags = v.tag;
      headers.Markdown = 'yes';
      headers.Priority = c.priority || (v.urgent ? '4' : '3');
      if (v.portalUrl) headers.Click = /^[\x21-\x7e]+$/.test(v.portalUrl) ? v.portalUrl : new URL(v.portalUrl).href;
      return { url, headers, body: markdownText(v) };
    }
    case 'feishu': {
      body = { msg_type: 'interactive', card: feishuCard(v) };
      if (c.signingSecret) {
        body.timestamp = String(Math.floor(Date.now() / 1000));
        body.sign = createHmac('sha256', `${body.timestamp}\n${c.signingSecret}`).digest('base64');
      }
      break;
    }
    case 'wecom':
      body = { msgtype: 'markdown', markdown: { content: markdownText(v, true) } };
      break;
    case 'dingtalk': {
      body = { msgtype: 'markdown', markdown: { title: v.prefixedTitle, text: markdownText(v) } };
      if (c.signingSecret) {
        const ts = String(Date.now());
        url.searchParams.set('timestamp', ts);
        url.searchParams.set('sign', createHmac('sha256', c.signingSecret).update(`${ts}\n${c.signingSecret}`).digest('base64'));
      }
      break;
    }
    default:
      body = { title, message, kind, schema: 'personal-portal.alert.v1', event: kind, severity: v.severity,
        site: v.siteTitle, portalUrl: v.portalUrl, channel: { id: item.id, name: item.name },
        ...(v.monitor && { monitor: webhookMonitor(v.monitor) }), sentAt: v.at };
  }
  return { url, headers: { 'Content-Type': 'application/json; charset=utf-8', ...headers }, body: JSON.stringify(body) };
}
export function createChannelNotifier(store, { siteTitleGetter = () => 'Portal', publicOriginGetter = () => null, fetchImpl = request } = {}) {
  const testing = new Map();
  async function deliver(item, title, message, kind, { monitor } = {}) {
    const controller = new AbortController(), timer = setTimeout(() => controller.abort(), 10000);
    let statusCode = null, ok = false, detail = '发送失败';
    try {
      const { url, headers, body } = payload(item, title, message, kind, { monitor, siteTitle: siteTitleGetter(), publicOrigin: publicOriginGetter() });
      const res = await fetchImpl(fetchImpl === request ? url : url.href, { method: 'POST', headers, body, redirect: 'manual', signal: controller.signal });
      statusCode = res.status; ({ ok, detail } = await accepted(item.type, res));
    } catch { /* Never include provider errors or request URLs in public delivery results. */ }
    finally { clearTimeout(timer); }
    const delivery = { ok, sent: ok, statusCode, detail, at: date() };
    store.record?.(item.id, delivery); return delivery;
  }
  return {
    testChannel(id, { title = siteTitleGetter(), message = '通知测试' } = {}) {
      if (testing.has(id)) return testing.get(id);
      const row = store.list().find(item => item.id === id); check(row, 404);
      const task = deliver(row, text(title), text(message, 2048), 'test').finally(() => testing.delete(id));
      testing.set(id, task); return task;
    },
    async sendForMonitor(monitor, kind, detail) {
      const rows = store.list().filter(c => {
        if (c.enabled !== true) return false;
        const all = c.serviceIds.includes('*');
        const specific = c.serviceEvents && Object.hasOwn(c.serviceEvents, monitor.id);
        if (kind === 'test') return all || specific || c.serviceIds.includes(monitor.id);
        if (all) return c.events.includes(kind);
        if (specific) return c.serviceEvents[monitor.id].includes(kind);
        return c.serviceIds.includes(monitor.id) && c.events.includes(kind);
      });
      if (!rows.length) return { ok: false, sent: false, matched: 0, results: [], detail: noChannelDetail };
      const results = await Promise.all(rows.map(c => deliver(c, `${siteTitleGetter()} · ${monitor.name} · ${kind}`, detail || '', kind, { monitor })));
      const sent = results.some(r => r.sent);
      return { ok: sent, sent, matched: rows.length, results,
        detail: sent ? (kind === 'test' ? '测试通知已发送' : '通知已发送') : results[0].detail };
    }
  };
}
export async function handlePortalChannelsRequest(req, res, deps) {
  const { channelStore: store, channelNotifier, sendJson, sub, readJson, runtime, onChannels } = deps;
  const match = /^\/channels(?:\/([^/]+)(\/test)?)?$/.exec(sub); check(match, 404);
  const [, id, test] = match;
  if (req.method === 'GET' && !id) return sendJson(res, 200, { ok: true, items: store.publicList(), supportedTypes });
  check(checkMutationCsrf(req, runtime), 403);
  const data = await readJson(req, !!test || req.method === 'DELETE');
  if (test && req.method === 'POST') {
    const delivery = await channelNotifier.testChannel(id, data); onChannels();
    return sendJson(res, 200, { ok: true, delivery });
  }
  let result;
  if (!id && req.method === 'POST') result = { channel: await store.create(data) };
  else if (id && !test && req.method === 'PUT') result = { channel: await store.update(id, data) };
  else if (id && !test && req.method === 'DELETE') { await store.remove(id); result = { deletedId: id }; }
  else check(false, 405);
  onChannels(); return sendJson(res, id ? 200 : 201, { ok: true, ...result });
}

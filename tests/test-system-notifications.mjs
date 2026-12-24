import test from 'node:test';
import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createHmac } from 'node:crypto';
import { createChannelStore, createChannelNotifier, supportedTypes } from '../portal-channels.mjs';
import { createMonitorEngine } from '../monitor-engine.mjs';
import { registerProfile } from '../portal-config.mjs';
import { portal, tempDir, fixtureServer, setEnv } from './support/fixture.mjs';

const row = { id: 'demo', name: 'Demo', type: 'webhook', url: 'https://example.test/private' };
const alert = { topic: 'service:job', event: 'alert', title: 'KW failed' };
test('legacy channels default to no system topics; exact and global subscriptions round trip', async t => {
  const dir = await tempDir(t);
  await writeFile(join(dir, 'channels.json'), JSON.stringify({ items: [row] }));
  const store = createChannelStore({ dir });
  const [old] = store.publicList();
  assert.deepEqual(old.systemTopics, []);
  assert.deepEqual(old.systemEvents, {});
  assert.deepEqual(old.systemGlobalEvents, ['alert', 'recovery']);
  assert.doesNotMatch(JSON.stringify(old), /private/);
  const update = data => store.update(row.id, data);
  assert.deepEqual((await update({ systemEvents: { job: ['summary', 'summary'] } })).systemTopics, ['job']);
  assert.deepEqual((await update({ systemTopics: ['job', 'new'] })).systemEvents, { job: ['summary'], new: ['alert', 'recovery'] });
  assert.deepEqual((await update({ systemTopics: ['*'], systemGlobalEvents: ['summary'] })).systemEvents, {});
  assert.deepEqual((await update({ enabled: false })).systemTopics, ['*']);
  assert.equal(store.hasActiveDownChannel('abc'), false);
  await update({ enabled: true, serviceEvents: { abc: ['down'], other: ['recovery'] }, systemEvents: { job: ['alert'] } });
  assert.deepEqual(store.ownedDownServiceIds(['abc', 'other']), ['abc']);
  assert.deepEqual(createChannelStore({ dir }).publicList()[0].systemTopics, ['job']);
  for (const systemEvents of [[], null, { job: [] }, { job: ['down'] }, { constructor: ['alert'] },
    JSON.parse('{"__proto__":["alert"]}'), { 'bad id': ['alert'] }, Object.fromEntries(Array.from({ length: 101 }, (_, i) => [i, ['alert']]))]) {
    await assert.rejects(update({ systemEvents }), { statusCode: 400 });
  }
  for (const patch of [{ systemTopics: ['prototype'] }, { systemTopics: 'job' }, { systemGlobalEvents: ['bad'] }]) {
    await assert.rejects(update(patch), { statusCode: 400 });
  }
});
test('system dispatch renders nine transports, signs once, filters events and records provider rejection', async t => {
  const store = createChannelStore({ dir: await tempDir(t) });
  const signingSecret = 'fixture-signing';
  for (const type of supportedTypes) {
    const config = type === 'telegram' ? { botToken: 'fixture', chatId: '42' } : { url: 'https://example.test/' + type };
    const topics = type === 'feishu' ? { systemEvents: { [alert.topic]: ['alert', 'summary'] } } : { systemTopics: ['*'] };
    await store.create({ id: type, type, name: type, ...topics, config, signingSecret, keyword: 'KW' });
  }
  await store.create({ ...row, enabled: false, systemTopics: ['*'] });
  const bodies = {};
  let code = 0;
  const notifier = createChannelNotifier(store, { fetchImpl: async (url, { body, redirect, signal }) => {
    assert.equal(redirect, 'manual'); assert.ok(signal);
    const type = url.includes('api.telegram.org') ? 'telegram' : new URL(url).pathname.slice(1);
    bodies[type] = type === 'ntfy' ? body : JSON.parse(body);
    return { ok: true, status: 200, rawText: JSON.stringify({ code, ok: true, errcode: 0 }) };
  } });
  const table = { columns: [{ name: 'status', label: 'State' }], rows: [{ status: 'running' }] };
  const rich = { ...alert, subtitle: 'Subtitle', message: 'Summary', metrics: [{ label: 'Count', value: '42', sub: 'recent' }],
    table, tags: [{ text: 'notice' }], markdownBlocks: ['one\ntwo'], fields: [['Unit', 'Unit A']], footer: 'Footer',
    buttons: [{ label: 'Open', url: 'https://example.test/open' }] };
  const send = notifier.sendSystemNotification;
  const result = await send(rich);
  assert.equal(result.matched, 9); assert.ok(result.results.every(r => r.sent));
  for (const type of supportedTypes) {
    const serialized = JSON.stringify(bodies[type]);
    for (const part of ['KW failed', 'Subtitle', 'Summary', 'Count', 'running', 'Unit A', 'Footer', 'https://example.test/open']) assert.ok(serialized.includes(part), type + ':' + part);
    assert.doesNotMatch(serialized, /KW KW|fixture-signing/);
  }
  assert.equal(bodies.webhook.schema, 'personal-portal.system-alert.v1');
  assert.deepEqual(bodies.webhook.table, table);
  const { timestamp, sign, card } = bodies.feishu;
  assert.equal(sign, createHmac('sha256', `${timestamp}\n${signingSecret}`).digest('base64'));
  assert.equal(card.schema, '2.0'); assert.equal(card.header.title.content, alert.title);
  assert.equal(card.header.template, 'red'); assert.equal(card.header.text_tag_list[0].text.content, 'notice');
  assert.equal(card.body.elements[0].tag, 'column_set');
  assert.equal(card.body.elements[1].columns[0].display_name, 'State');
  await notifier.testChannel('feishu', { title: 'KW test' });
  assert.equal(bodies.feishu.card.header.title.content.match(/KW/g).length, 1);
  assert.equal((await send({ ...alert, event: 'recovery' })).matched, 8);
  assert.equal(bodies.webhook.severity, 'success');
  assert.deepEqual(await send({ ...alert, topic: 'other', event: 'summary' }),
    { ok: true, sent: false, matched: 0, results: [], detail: '无匹配的系统通知渠道' });
  code = 19024;
  const failed = await send({ ...alert, title: 'Report', event: 'summary' });
  assert.equal(failed.matched, 1); assert.equal(failed.ok, false);
  assert.equal(bodies.feishu.card.header.template, 'blue'); assert.equal(bodies.feishu.card.header.title.content, 'KW Report');
  assert.match(failed.results[0].detail, /19024/);
  assert.deepEqual(store.publicList().find(c => c.id === 'feishu').lastDelivery, failed.results[0]);
});

test('invalid system notifications are rejected even without subscribers', async t => {
  const notifier = createChannelNotifier(createChannelStore({ dir: await tempDir(t) }));
  for (const invalid of [{ topic: 'bad id' }, { topic: 'constructor' }, { event: 'down' }, { title: ' ' },
    { title: 'x'.repeat(201) }, { subtitle: 'x'.repeat(201) }, { message: 'x'.repeat(4001) }, { severity: 'other' },
    { tags: Array(5).fill({ text: 'a' }) }, { metrics: Array(7).fill({ label: 'a', value: '1' }) },
    { markdownBlocks: ['x'.repeat(2001)] }, { markdownBlocks: Array(11).fill('a') }, { footer: 'x'.repeat(301) },
    { table: { columns: [{ name: 'x' }], rows: [{ x: 'a'.repeat(501) }] } }, { table: { columns: [{ name: 'x' }], rows: Array(31).fill({ x: '1' }) } },
    { fields: [['one']] }, { fields: Array(13).fill(['a', 'b']) }, { buttons: Array(5).fill({ label: 'a', url: 'https://example.test' }) },
    ...['javascript:alert(1)', '//example.test', 'http:/bad', 'https://', 'https:///bad'].map(url => ({ buttons: [{ label: 'a', url }] }))]) {
    await assert.rejects(notifier.sendSystemNotification({ ...alert, ...invalid }), { statusCode: 400 });
  }
});
test('dispatch token is restricted to the three POST routes; normal requests still need CSRF', async t => {
  const token = 'test-token-'.repeat(4);
  const remote = { 'x-forwarded-for': '192.0.2.10', Authorization: 'Bearer ' + token };
  let pluginCalls = 0;
  const app = await portal(t, { authMode: 'loopback', plugins: [{ handleRoute() { pluginCalls++; } }] });
  const path = '/portal/channels/dispatch';
  const post = { method: 'POST', body: alert };
  const dispatch = { ...post, headers: remote, csrf: false };
  const denied = async (url, options) => assert.equal((await app.get(url, options)).status, 403, url);
  await denied(path, dispatch);
  const file = join(app.dataDir, 'dispatch-token');
  await writeFile(file, 'short');
  await denied(path, { ...dispatch, headers: { ...remote, Authorization: 'Bearer short' } });
  await writeFile(file, ` ${token}\n`);
  await denied(path, { ...dispatch, headers: { ...remote, Authorization: 'Bearer ' + 'x'.repeat(token.length) } });
  await denied(path, { ...post, csrf: false });
  assert.deepEqual(await app.json(path, post), { ok: false, sent: false, matched: 0, results: [], detail: '通知模块未启用' });
  await app.json('/portal/config', { method: 'PATCH', body: { modules: { notifications: true } } });
  const callsBefore = pluginCalls;
  for (const prefix of ['', '/api', '/api/actions']) {
    assert.equal((await app.json(prefix + path, dispatch)).matched, 0);
    await denied(prefix + '/portal/channels', { headers: remote });
    await denied(prefix + '/portal/channels', { ...post, headers: remote });
    await denied(prefix + path, { headers: remote });
  }
  assert.equal(pluginCalls, callsBefore);
  await denied('/api/actions/channels/dispatch', dispatch);
  await denied(path + '/test', dispatch);
  await app.json(path, { ...dispatch, body: { ...alert, title: '' }, status: 400 });
  assert.equal((await app.json(path, post)).ok, true);
  setEnv(t, 'PORTAL_DISPATCH_TOKEN', 'z'.repeat(32));
  await denied(path, dispatch);
  await app.json(path, { ...dispatch, headers: { ...remote, Authorization: 'Bearer ' + 'z'.repeat(32) } });
});

test('saved topics override matching defaults and retain new profile and option topics after restart', async t => {
  const profile = 'topic-demo';
  const dataDir = await tempDir(t);
  const defaults = [{ id: 'job', name: 'Default' }];
  registerProfile(profile, base => ({ ...base, systemTopics: defaults }));
  const first = await portal(t, { profile, dataDir });
  await first.json('/portal/config', { method: 'PATCH', body: { systemTopics: [{ id: 'job', name: 'Saved' }] } });
  await first.close();
  defaults.push({ id: 'new', name: 'New' });
  const next = await portal(t, { profile, dataDir, systemTopics: [{ id: 'job', name: 'Option' }, { id: 'extra' }] });
  const { systemTopics } = await next.json('/portal/channels');
  assert.deepEqual(systemTopics.map(({ id, name }) => [id, name]), [['job', 'Saved'], ['new', 'New'], ['extra', 'extra']]);
});

test('config and option topics, plugin context and core alert ownership track live changes', async t => {
  let context;
  const app = await portal(t, { monitorOptions: { probe: async () => ({ ok: true, status: 200 }) },
    systemTopics: [{ id: 'global', events: ['summary'] }],
    plugins: [{ setup(ctx) { context = ctx; } }], liveTargets: [{ id: 'demo', name: 'Demo', url: row.url, host: 'example.test' }] });
  assert.equal(typeof context.channelNotifier.sendSystemNotification, 'function');
  assert.equal(context.getConfig().modules.notifications, false);
  const health = async () => (await app.json('/portal/health')).monitorEngine;
  await context.channelStore.create(row);
  assert.deepEqual((await health()).channelOwnedServiceIds, []);
  assert.equal((await health()).unifiedAlertsActive, false);
  const patch = body => app.json('/portal/config', { method: 'PATCH', body });
  await patch({ modules: { notifications: true }, systemTopics: [{ id: 'job', name: 'Job' }] });
  assert.deepEqual((await app.json('/portal/channels')).systemTopics, [
    { id: 'job', name: 'Job', group: '', desc: '', events: ['alert', 'recovery'] },
    { id: 'global', name: 'global', group: '', desc: '', events: ['summary'] }]);
  assert.equal((await health()).active, false);
  assert.equal((await health()).unifiedAlertsActive, false);
  assert.deepEqual((await health()).channelOwnedServiceIds, []);
  context.monitors.start();
  assert.deepEqual((await health()).channelOwnedServiceIds, ['demo']);
  assert.equal((await health()).unifiedAlertsActive, true);
  await context.monitors.update('demo', { paused: true });
  assert.deepEqual((await health()).channelOwnedServiceIds, []);
  await app.json('/portal/config', { method: 'PATCH', body: { systemTopics: [{ id: 'bad space' }] }, status: 400 });
});
test('fresh HTTP probes cap a 30s monitor without shortening its saved timeout', async t => {
  const url = await fixtureServer(t, (_, res) => { setTimeout(() => res.end('late'), 1800).unref(); });
  const engine = await createMonitorEngine({ dir: await tempDir(t), core: [{ id: 'http', name: 'HTTP', url }],
    timeoutMs: 30000, freshTimeoutMs: 150, catalog: async () => ({ ok: false }) });
  t.after(() => engine.stop());
  const start = performance.now();
  const live = await engine.live(true);
  assert.ok(performance.now() - start < 1400);
  assert.equal(live.cached, false); assert.equal(live.timedOut, false); assert.equal(live.services.http.ok, false);
  assert.equal(engine.get('http').timeoutMs, 30000);
  assert.match(live.services.http.error, /TIMEOUT/);
});

test('a late catalog rejection leaves the timed-out snapshot intact and permits the next refresh', async t => {
  let rejectCatalog;
  const engine = await createMonitorEngine({ dir: await tempDir(t), freshTimeoutMs: 100,
    catalog: async ({ forceFresh }) => {
      if (!forceFresh || rejectCatalog) return { ok: false };
      return new Promise((_, reject) => { rejectCatalog = reject; });
    } });
  t.after(() => engine.stop());
  const snapshot = await engine.live(true);
  rejectCatalog(new Error('late failure'));
  const next = await engine.live(true);
  assert.deepEqual([snapshot.cached, snapshot.timedOut], [true, true]);
  assert.deepEqual([next.cached, next.timedOut], [false, false]);
});

test('a fresh read times out independently of a pending background probe, with no duplicate heartbeat', async t => {
  let resolveProbe;
  const timeouts = [];
  const engine = await createMonitorEngine({ dir: await tempDir(t), core: [{ id: 'demo', name: 'Demo', url: row.url }],
    catalog: async () => ({ ok: false }), timeoutMs: 30000, freshTimeoutMs: 100,
    probe(m) { timeouts.push(m.timeoutMs); return new Promise(resolve => { resolveProbe = resolve; }); } });
  t.after(() => engine.stop());
  const background = engine.probeAll();
  const start = performance.now();
  const fallback = setTimeout(() => resolveProbe({ ok: true, status: 200 }), 2200);
  try {
    const [a, b] = await Promise.all([engine.live(true), engine.live(true)]);
    assert.equal(a, b); assert.equal(a.cached, true); assert.equal(a.timedOut, true);
    assert.ok(performance.now() - start < 1750);
    assert.deepEqual(timeouts, [30000]); assert.equal(engine.get('demo').heartbeats.length, 0);
  } finally { clearTimeout(fallback); resolveProbe({ ok: true, status: 200 }); await background; }
  assert.equal(engine.get('demo').heartbeats.length, 1);
});
test('plugin and HTTP dispatch honor the module flag and global summary-only filters', async t => {
  setEnv(t, 'PORTAL_ALLOW_LOOPBACK_WEBHOOK', '1');
  const receipts = [];
  const url = await fixtureServer(t, async (req, res) => {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    receipts.push(JSON.parse(Buffer.concat(chunks)));
    res.writeHead(204).end();
  });
  let context;
  const app = await portal(t, { plugins: [{ setup(ctx) { context = ctx; } }] });
  await app.json('/portal/channels', { method: 'POST', status: 201, body: { ...row, url, serviceIds: [],
    systemTopics: ['*'], systemGlobalEvents: ['summary'] } });
  const summary = { ...alert, event: 'summary' };
  assert.equal((await context.channelNotifier.sendSystemNotification(summary)).sent, false);
  await app.json('/portal/config', { method: 'PATCH', body: { modules: { notifications: true } } });
  assert.equal((await context.channelNotifier.sendSystemNotification(alert)).matched, 0);
  assert.equal((await app.json('/portal/channels/dispatch', { method: 'POST', body: summary })).sent, true);
  assert.equal(receipts.length, 1); assert.equal(receipts[0].event, 'summary');
  assert.equal((await app.json('/portal/channels')).items[0].lastDelivery.statusCode, 204);
});

for (const [requested, expected] of [[1250, 1250], [30000, 20000]]) {
  test(`fresh timeout override ${requested} caps only slower monitors at ${expected}`, async t => {
    setEnv(t, 'PORTAL_FRESH_PROBE_TIMEOUT_MS', String(requested));
    const observed = [];
    let context;
    const app = await portal(t, { plugins: [{ setup(ctx) { context = ctx; } }],
      liveTargets: ['fast', 'slow'].map(id => ({ id, name: id, url: row.url })),
      monitorOptions: { probe: async m => { observed.push(m.timeoutMs); return { ok: true, status: 200 }; } } });
    await context.monitors.update('fast', { timeoutMs: 500 });
    await context.monitors.update('slow', { timeoutMs: 30000 });
    await app.json('/api/actions/live-status?fresh=1');
    assert.deepEqual(observed, [500, expected]);
    await context.monitors.probeAll();
    assert.deepEqual(observed, [500, expected, 500, 30000]);
  });
}

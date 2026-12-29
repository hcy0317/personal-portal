import assert from 'node:assert/strict';
import test from 'node:test';
import { tmpdir } from 'node:os';
import { createMonitorEngine } from '../monitor-engine.mjs';
import { mkdir, mkdtemp, readFile, rename, rm, rmdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { portal, tempDir } from './support/fixture.mjs';
import { browserVm } from './support/browser-vm.mjs';

const configPath = '/api/portal/config';
const channelPath = '/api/portal/channels';
const prefsPath = '/api/actions/card-prefs';
const monitorPath = '/api/actions/monitors';
const authScenarios = {
  none: { yes: [{}, { 'X-Forwarded-For': '192.0.2.10' }], no: [] },
  loopback: { yes: [{}], no: [{ 'X-Forwarded-For': '192.0.2.10' }, { Forwarded: 'for=192.0.2.10' }] },
  header: { yes: [{ 'X-Test-Identity': '  TEST-OWNER  ' }], no: [{}, { 'X-Test-Identity': 'guest' },
    { 'X-Test-Identity': 'test-owner, guest' }, { 'Remote-User': 'test-owner' }] },
  tailscale: { yes: [{}, { 'Tailscale-User-Login': 'TEST-OWNER', 'X-Forwarded-For': '192.0.2.10' }],
    no: [{ 'X-Forwarded-For': '192.0.2.10' }, { 'Tailscale-User-Login': 'guest' }] }
};

for (const [authMode, { yes, no }] of Object.entries(authScenarios)) {
  test(`${authMode} gates reads and writes using the configured identity boundary`, async t => {
    const app = await portal(t, { authMode, authHeader: 'X-Test-Identity', allowUsers: ['test-owner'],
      ownerLogin: 'test-owner', allowLoopback: false });
    for (const headers of yes) {
      const response = await app.json(configPath, { headers });
      assert.equal(response.runtime.authMode, authMode);
      await app.json(configPath, { method: 'PATCH', body: { site: { title: 'Authorized write' } }, headers });
    }
    for (const headers of no) {
      await app.json(configPath, { status: 403, headers });
      await app.json(configPath, { method: 'PATCH', status: 403, body: { site: { title: 'Denied' } }, headers });
    }
    assert.equal((await app.json(configPath, { headers: yes[0] })).config.site.title, 'Authorized write');
  });
}

test('mutations require the action marker, JSON, and a permitted Origin and fetch site', async t => {
  const app = await portal(t, { allowedOrigins: ['https://portal.example.test'], trustProxy: false });
  const target = { method: 'PATCH', body: { site: { title: 'Origin checked' } } };
  for (const options of [
    { csrf: false }, { headers: { 'X-Portal-Action': '0' } }, { headers: { Origin: 'null' } },
    { headers: { Origin: 'https://untrusted.example.test' } },
    { headers: { Origin: 'https://spoof.example.test', 'X-Forwarded-Host': 'spoof.example.test', 'X-Forwarded-Proto': 'https' } },
    { headers: { Origin: app.origin, 'Sec-Fetch-Site': 'cross-site' } }
  ]) await app.json(configPath, { ...target, ...options, status: 403 });
  await app.json(configPath, { ...target, headers: { 'Content-Type': 'text/plain' }, status: 415 });
  assert.equal((await app.json(configPath)).persisted, false);
  for (const origin of [app.origin, 'https://portal.example.test']) {
    const { config } = await app.json(configPath, { ...target, headers: { Origin: origin } });
    assert.equal(config.site.title, 'Origin checked');
  }
});

test('all three prefixes share one writable configuration that survives reopening', async t => {
  const app = await portal(t);
  const prefixes = ['/api/portal', '/api/actions/portal', '/portal'];
  let previousTitle = 'Personal Portal';
  for (const prefix of prefixes) {
    const path = prefix + '/config';
    const { config } = await app.json(path);
    assert.equal(config.site.title, previousTitle);
    previousTitle = `Title from ${prefix}`;
    const body = { ...config, site: { ...config.site, title: previousTitle } };
    assert.equal((await app.json(path, { method: 'PUT', body })).config.site.title, previousTitle);
  }
  await app.close();
  const reopened = await portal(t, { dataDir: app.dataDir });
  for (const prefix of prefixes) {
    const { config, persisted } = await reopened.json(prefix + '/config');
    assert.equal(config.site.title, previousTitle);
    assert.equal(persisted, true);
  }
  await reopened.close();
});

async function readManifest(app) {
  const response = await app.get('/manifest.webmanifest');
  assert.equal(response.status, 200);
  return response.json();
}

test('site locale defaults to auto, sets manifest language, and rejects invalid writes', async t => {
  const app = await portal(t);
  assert.equal((await app.json(configPath)).config.site.locale, 'auto');
  assert.equal(Object.hasOwn(await readManifest(app), 'lang'), false);

  const { config } = await app.json(configPath, { method: 'PATCH', body: { site: { locale: 'en-US' } } });
  assert.equal(config.site.locale, 'en-US');
  assert.equal((await readManifest(app)).lang, 'en-US');

  for (const locale of ['fr-FR', 'en']) {
    await app.json(configPath, { method: 'PATCH', status: 400, body: { site: { locale } } });
  }
  assert.equal((await app.json(configPath)).config.site.locale, 'en-US');
  assert.equal((await readManifest(app)).lang, 'en-US');
});

for (const [legacy, canonical] of [['en', 'en-US'], ['zh', 'zh-CN']]) {
  test(`startup migrates persisted site locale ${legacy} to ${canonical}`, async t => {
    const fresh = await portal(t);
    const { config } = await fresh.json(configPath);
    await fresh.close();
    config.site.locale = legacy;
    await writeFile(join(fresh.dataDir, 'portal-config.json'), JSON.stringify(config));

    const restarted = await portal(t, { dataDir: fresh.dataDir });
    try {
      const { config: loaded, persisted } = await restarted.json(configPath);
      assert.equal(persisted, true);
      assert.equal(loaded.site.locale, canonical);
      assert.equal((await readManifest(restarted)).lang, canonical);
    } finally { await restarted.close(); }
  });
}

test('the four presets apply distinct flags and preserve site/cards when requested', async t => {
  const app = await portal(t);
  const presets = '/api/portal/presets';
  const expected = [
    ['starter', 'portal', true, false, false], ['minimal-nav', 'portal', false, false, false],
    ['homelab-monitor', 'portal', true, true, false], ['full-ops', 'ops', true, true, true]
  ];
  assert.deepEqual((await app.json(presets)).presets.map(p => p.id), expected.map(p => p[0]));
  const baseline = (await app.json(configPath)).config;
  const bookmarks = [...baseline.cards.bookmarks, { id: 'fixture', group: 'services', name: 'Fixture', url: 'https://example.test/' }];
  await app.json(configPath, { method: 'PATCH', body: { site: { title: 'Keep this title' }, cards: { bookmarks } } });
  for (const [presetId, defaultMode, showHero, telemetry, opsConsole] of expected) {
    const result = await app.json(presets, { method: 'POST', body: { presetId, preserveSite: true, preserveCards: true } });
    const { config } = result;
    assert.equal(result.presetId, presetId);
    assert.deepEqual([config.site.defaultMode, config.site.showHero, config.modules.telemetry, config.modules.opsConsole],
      [defaultMode, showHero, telemetry, opsConsole], presetId);
    assert.equal(config.telemetry.enabled, telemetry);
    assert.equal(config.onboarding.completed, true);
    assert.equal(config.site.title, 'Keep this title');
    assert.equal(config.cards.bookmarks.at(-1).id, 'fixture');
  }
  const { config } = await app.json(presets, { method: 'POST',
    body: { presetId: 'starter', preserveSite: false, preserveCards: false } });
  assert.equal(config.site.title, baseline.site.title);
  assert.deepEqual(config.cards.bookmarks, baseline.cards.bookmarks);
  await app.json(presets, { method: 'POST', body: { presetId: 'unknown' }, status: 400 });
});

test('removing a group moves its bookmarks to the first surviving group', async t => {
  const app = await portal(t);
  const { config: before } = await app.json(configPath);
  const groups = before.groups.filter(g => g.id !== 'bookmarks').reverse();
  const { config } = await app.json(configPath, { method: 'PATCH', body: { groups } });
  assert.deepEqual(config.groups.map(g => g.id), groups.map(g => g.id));
  assert.equal(config.cards.bookmarks.find(b => b.id === 'docs').group, 'homelab');
  assert.equal(config.cards.bookmarks.find(b => b.id === 'example').group, 'services');
  await app.json(configPath, { method: 'PATCH', body: { groups: [] }, status: 400 });
  assert.deepEqual((await app.json(configPath)).config, config);
});

test('exports redact URL and credentials unless explicitly action-authorized', async t => {
  const app = await portal(t);
  const url = 'https://example.test/hooks/private-fixture';
  const bearerToken = 'fixture-bearer-value';
  const signingSecret = 'fixture-signing-value';
  const cmdSecret = 'fixture-command-value';
  await app.json(channelPath, { method: 'POST', status: 201,
    body: { id: 'fixture', type: 'webhook', name: 'Fixture', config: { url, bearerToken, signingSecret } } });
  await app.json(configPath, { method: 'PATCH', body: { opsConsole: { customCommands: [
    { id: 'custom:fixture', cat: 'system', title: 'Fixture', kind: 'http', url: 'https://example.test/',
      headers: { Authorization: cmdSecret } }
  ] } } });
  const normal = `${configPath}/export`;
  const sensitive = `${normal}?includeSecrets=1`;
  const { bundle } = await app.json(normal);
  assert.equal(bundle.sanitized, true);
  for (const value of [url, bearerToken, signingSecret, cmdSecret]) assert.ok(!JSON.stringify(bundle).includes(value));
  assert.equal(bundle.channels[0].config.url, '[REDACTED]');
  assert.equal(bundle.config.opsConsole.customCommands[0].headers.Authorization, '[REDACTED]');
  await app.json(sensitive, { status: 403 });
  await app.json(sensitive, { status: 403, csrf: true, headers: { Origin: 'https://untrusted.example.test' } });
  const full = (await app.json(sensitive, { csrf: true, headers: { Origin: app.origin } })).bundle;
  assert.equal(full.sanitized, false);
  assert.deepEqual(full.channels[0].config, { url, bearerToken, signingSecret });
  assert.equal(full.config.opsConsole.customCommands[0].headers.Authorization, cmdSecret);
});

test('validation and dry runs do not write; a valid import commits all stores', async t => {
  const app = await portal(t);
  const { bundle } = await app.json(`${configPath}/export`);
  bundle.config.site.title = 'Imported fixture';
  bundle.cardPrefs = { order: { services: ['example'] }, overrides: {} };
  bundle.channels = [{ id: 'imported', type: 'webhook', name: 'Imported', url: 'https://example.test/hooks/imported' }];
  const importPath = `${configPath}/import`;
  const { config, summary, dryRun } = await app.json(importPath, { method: 'POST', body: { bundle, dryRun: true } });
  assert.equal(dryRun, true);
  assert.equal(config.site.title, 'Imported fixture');
  assert.equal(summary.channels, 1);
  const invalid = structuredClone(bundle);
  invalid.channels[0].type = 'invalid';
  await app.json(importPath, { method: 'POST', body: { bundle: invalid }, status: 400 });
  assert.equal((await app.json(configPath)).persisted, false);
  assert.deepEqual((await app.json(channelPath)).items, []);
  assert.deepEqual((await app.json(prefsPath)).prefs.order, {});
  const saved = await app.json(importPath, { method: 'POST', body: { bundle } });
  assert.equal(saved.dryRun, false);
  assert.equal((await app.json(configPath)).config.site.title, 'Imported fixture');
  assert.deepEqual((await app.json(prefsPath)).prefs.order, { services: ['example'] });
  assert.deepEqual((await app.json(channelPath)).items.map(c => c.id), ['imported']);
});

test('a disk failure at the final config commit rolls back channels, monitors and preferences', async t => {
  const app = await portal(t);
  await app.json(configPath, { method: 'PATCH', body: { site: { title: 'Original state' } } });
  await app.json(prefsPath, { method: 'POST', body: { order: { services: ['example'] } } });
  const { monitor } = await app.json(monitorPath, { method: 'POST', status: 201,
    body: { name: 'Original monitor', url: 'https://example.test/', paused: true } });
  await app.json(channelPath, { method: 'POST', status: 201,
    body: { id: 'original', type: 'webhook', name: 'Original', url: 'https://example.test/hooks/original',
      serviceEvents: { [monitor.id]: ['recovery'] } } });
  await app.json(prefsPath, { method: 'POST', body: { order: { services: ['example', monitor.id] } } });
  const exportPath = `${configPath}/export?includeSecrets=1`;
  const snapshot = async app => {
    const { bundle } = await app.json(exportPath, { csrf: true });
    delete bundle.exportedAt;
    return bundle;
  };
  const before = await snapshot(app);
  const next = structuredClone(before);
  next.config.site.title = 'Must not commit';
  next.cardPrefs.order.services = ['replacement'];
  next.customMonitors.splice(0, 1, { ...next.customMonitors[0], id: 'custom:replacement', name: 'Replacement' });
  next.channels.splice(0, 1, { id: 'replacement', type: 'webhook', name: 'Replacement', url: 'https://example.test/hooks/replacement' });

  // A directory at the final rename destination reliably forces a disk error even as root.
  const destination = join(app.dataDir, 'portal-config.json');
  const saved = join(app.dataDir, 'original-config.json');
  await rename(destination, saved);
  await mkdir(destination);
  try {
    const result = await app.json(`${configPath}/import`, { method: 'POST', body: { bundle: next }, status: 500 });
    assert.match(result.error, /已回滚/);
    assert.deepEqual(await snapshot(app), before);
    delete next.cardPrefs;
    await app.json(`${configPath}/import`, { method: 'POST', body: { bundle: next }, status: 500 });
    assert.deepEqual(await snapshot(app), before);
  } finally {
    await rmdir(destination);
    await rename(saved, destination);
  }
  await app.close();
  const reopened = await portal(t, { dataDir: app.dataDir });
  try { assert.deepEqual(await snapshot(reopened), before); }
  finally { await reopened.close(); }
});

test('standard cards migrate once, retain policy and stay removed across restarts', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'portal-cards-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const file = join(dir, 'monitors.json');
  const item = { id: 'status', name: 'Status', url: 'https://example.test/health', group: 'services' };
  await writeFile(file, JSON.stringify({ items: { status: { ...item, intervalSec: 42 } },
    incidents: [{ monitorId: 'obsolete', resolvedAt: null }] }));
  const removed = []; let prepared = 0, probes = 0;
  const load = () => createMonitorEngine({ dir, catalog: async () => ({ ok: true, entries: [] }),
    probe: async () => { probes++; return { ok: false, status: 503, latencyMs: 1 }; },
    onRemove: id => removed.push(id), seedPacks: [{ id: 'initial', items: [item], dropIds: ['obsolete'],
      prepare() { prepared++; return { overrides: { status: { name: 'Mine' } } }; } }] });
  const engine = await load();
  assert.deepEqual(JSON.parse(await readFile(file, 'utf8')).appliedSeeds, ['initial']);
  assert.equal(engine.get('status').intervalSec, 42); assert.equal(engine.get('status').name, 'Mine');
  assert.deepEqual(engine.history(), []);
  const card = await engine.update('status', { linkUrl: 'https://example.test/', maxRetries: 0, tags: [' a ', 'a'],
    detail: 'one\ntwo', icon: 'emoji:📌', actions: [{ id: 'inspect', label: 'Inspect', params: { lines: 10 } }] });
  assert.deepEqual(card.tags, ['a']);
  for (const patch of [{ linkUrl: 'https://user@example.test/' }, { icon: 'url:data:x' }, { tags: ['<b>'] },
    { actions: [{ id: 'inspect', label: 'Inspect', params: { nested: {} } }] }, { hidden: 1 }]) {
    await assert.rejects(engine.update('status', patch), { statusCode: 400 });
  }
  assert.equal((await engine.live(true)).total, 1); assert.equal(engine.history()[0].resolvedAt, null);
  await engine.update('status', { hidden: true });
  assert.equal(engine.get('status').state, 'paused'); assert.ok(engine.history()[0].resolvedAt);
  assert.equal((await engine.live(true)).total, 0); assert.equal(probes, 1);
  await engine.reassignRemovedGroups(['homelab']); await engine.stop();
  const restored = await load();
  assert.equal(restored.get('status').group, 'homelab'); assert.equal(restored.get('status').hidden, true);
  await restored.update('status', { hidden: false }); assert.equal(restored.live().total, 1);
  for (const id of ['collab:one', '__proto__', 'prototype', 'constructor']) {
    await assert.rejects(restored.importCustom([{ ...item, id }], ['services'], true), { statusCode: 400 });
  }
  await restored.remove('status'); await restored.stop();
  const final = await load(); assert.equal(final.has('status'), false); await final.stop();
  assert.equal(prepared, 1); assert.deepEqual(removed, ['obsolete', 'status']);
});

test('monitor deletion prunes every order and display override while group edits rehome cards', async t => {
  const app = await portal(t);
  const { monitor } = await app.json(monitorPath, { method: 'POST', status: 201,
    body: { name: 'Status', group: 'bookmarks', url: 'https://example.test/health' } });
  const path = `${monitorPath}/${encodeURIComponent(monitor.id)}`;
  const { config } = await app.json(configPath);
  const groups = config.groups.filter(g => g.id !== 'bookmarks');
  await app.json(configPath, { method: 'PATCH', body: { groups } });
  assert.equal((await app.json(path)).monitor.group, groups[0].id);
  const order = { services: [monitor.id, 'example'], homelab: ['other', monitor.id] };
  await app.json(prefsPath, { method: 'POST', body: { order } });
  await app.json(prefsPath, { method: 'POST', body: { patchOverride: { id: monitor.id, name: 'Old' } } });
  await app.json(path, { method: 'DELETE' });
  const { prefs } = await app.json(prefsPath);
  assert.deepEqual(prefs.order, { services: ['example'], homelab: ['other'] });
  assert.deepEqual(prefs.overrides, {});
});

test('snapshot BOM is harmless and invalid or unreadable snapshots never start migration', async t => {
  const dir = await tempDir(t), file = join(dir, 'monitors.json');
  let calls = 0;
  const open = () => createMonitorEngine({ dir, catalog: async () => ({ ok: true, entries: [] }),
    seedPacks: [{ id: 'once', items: [], prepare() { calls++; } }] });
  const original = '\uFEFF' + JSON.stringify({ items: {}, appliedSeeds: ['once'] });
  await writeFile(file, original); await (await open()).stop();
  assert.equal(await readFile(file, 'utf8'), original);
  for (const data of ['{', 'null', '[]', '{}', '{"items":[]}', '{"items":{"x":null}}', '{"items":{},"appliedSeeds":1}']) {
    await writeFile(file, data); await assert.rejects(open());
    assert.equal(await readFile(file, 'utf8'), data);
  }
  const row = { id: 'custom:x', tier: 'custom', custom: 'true', name: 'X', url: 'https://example.test/' };
  for (const patch of [{}, { custom: undefined }, { custom: false }, { custom: true, tier: 'collab' },
    { custom: true, tier: null }, { custom: true, id: 'collab:x' }]) {
    const data = Buffer.from(JSON.stringify({ items: { [patch.id ?? row.id]: { ...row, ...patch } } }));
    await writeFile(file, data); await assert.rejects(open(), /Invalid monitors.json snapshot/);
    assert.deepEqual(await readFile(file), data);
  }

  await rm(file); await mkdir(file); await assert.rejects(open());
  assert.equal(calls, 0);
});

test('offline shared catalog keeps sleeping cards without probing or exposing them', async t => {
  const dir = await tempDir(t), file = join(dir, 'monitors.json');
  const entry = { id: 'collab:demo', name: 'Demo', url: 'https://example.test/', egress: 'gateway' };
  const row = { ...entry, tier: 'collab', hidden: true, paused: true, intervalSec: 45,
    heartbeats: [{ ts: new Date().toISOString(), ok: true, latencyMs: 5 }], bins: [{ ts: Date.now(), total: 1, up: 1 }] };
  await writeFile(file, JSON.stringify({ items: { [entry.id]: row, 'collab:old': { ...row, id: 'collab:old' } } }));
  const engine = await createMonitorEngine({ dir, catalog: async () => ({ ok: false, entries: [] }) });
  assert.deepEqual(engine.list().items, []); await engine.mute(30);
  const read = async () => JSON.parse(await readFile(file, 'utf8')).items;
  assert.deepEqual((await read())[entry.id], row);
  await engine.setCollabLoader(async () => ({ ok: true, entries: [entry] }));
  await engine.stop(); const saved = await read();
  assert.deepEqual(Object.keys(saved), [entry.id]);
  for (const key of ['hidden', 'paused', 'intervalSec', 'heartbeats', 'bins']) assert.deepEqual(saved[entry.id][key], row[key]);
});

test('seed migration skips an existing bookmark without blocking later config saves', async t => {
  const initial = await portal(t);
  const bookmark = { id: 'status', group: 'services', name: 'Saved link', url: 'https://example.test/' };
  const { config } = await initial.json(configPath, { method: 'PATCH', body: { cards: { bookmarks: [bookmark] } } });
  await initial.close();
  const warn = t.mock.method(console, 'warn', () => {});
  const app = await portal(t, { dataDir: initial.dataDir, seedPacks: [{ id: 'initial', items: [
    { ...bookmark, name: 'Seed' }, { ...bookmark, id: 'other' }] }] });
  assert.ok(warn.mock.calls.some(c => /status.*书签/.test(c.arguments[0])));
  await app.json(`${monitorPath}/status`, { status: 404 });
  await app.json(`${monitorPath}/other`);
  const saved = await app.json(configPath, { method: 'PATCH', body: { site: { title: 'Updated' } } });
  assert.deepEqual(saved.config.cards.bookmarks, config.cards.bookmarks);
});

test('monitor failure shows retry above usable bookmarks until recovery', async t => {
  const app = await portal(t);
  const bookmark = { id: 'docs', group: 'services', name: 'Saved link', url: 'https://example.test/' };
  await app.json(configPath, { method: 'PATCH', body: { modules: { liveProbes: true }, cards: { bookmarks: [bookmark] } } });
  const page = browserVm(app.origin, await (await app.get('/')).text()); t.after(() => page.close());
  const w = page.globals, fetch = w.fetch;
  w.fetch = (url, opts) => String(url).includes('/monitors?') ? Promise.reject(Error('offline')) : fetch(url, opts);
  await page.boot(); await page.settle();
  const pane = page.document.getElementById('pane-services');
  assert.match(pane.innerHTML, /retry-monitor-load[\s\S]*is-bookmark[\s\S]*Saved link/);
  w.fetch = fetch;
  assert.equal(await page.document.getElementById('retry-monitor-load').onclick(), true);
  await page.settle();
  assert.doesNotMatch(pane.innerHTML, /retry-monitor-load/);
  assert.match(pane.innerHTML, /Saved link/);
  w.fetch = (url, opts) => String(url).includes('/monitors?') ? Promise.reject(Error('transient')) : fetch(url, opts);
  assert.equal(await w.PortalMonitor.load(), false);
  assert.match(pane.innerHTML, /retry-monitor-load/);
  w.fetch = fetch;
  assert.equal(await page.document.getElementById('retry-monitor-load').onclick(), true);
  await page.settle();
  assert.doesNotMatch(pane.innerHTML, /retry-monitor-load/);
});

test('bookmark and monitor IDs cannot collide on create, config writes or dry runs', async t => {
  const app = await portal(t);
  const bookmark = { id: 'custom:demo', group: 'services', name: 'Demo', url: 'https://example.test/' };
  const patch = (bookmarks, status = 200) => app.json(configPath, { method: 'PATCH', body: { cards: { bookmarks } }, status });
  const create = status => app.json(monitorPath, { method: 'POST', body: { name: 'Demo', url: bookmark.url }, status });
  await patch([bookmark]); await create(409); await patch([]); await create(201); await patch([bookmark], 409);
  const { bundle } = await app.json(`${configPath}/export`); bundle.config.cards.bookmarks.push(bookmark);
  await app.json(`${configPath}/import`, { method: 'POST', body: { bundle, dryRun: true }, status: 409 });
  await app.json(prefsPath, { method: 'POST', body: { patchOverride: { id: 'demo', url: 'https://user@example.test/' } }, status: 400 });
});

test('monitor UI retries load, honors registry confirmation, displays links and keeps standard cards visible', async t => {
  const app = await portal(t, { actions: { maintain: { title: 'Maintain', confirm: true } } });
  const { monitor } = await app.json(monitorPath, { method: 'POST', status: 201, body: {
    name: 'Demo', url: 'https://example.test/health', linkUrl: 'https://example.test/app/', host: 'node', icon: 'clock', iconBg: '#abcd',
    actions: [{ id: 'maintain', label: 'Run', confirm: false }, { id: 'missing', label: 'Unknown' }] } });
  assert.equal(monitor.actions[0].confirm, true);
  await app.json(configPath, { method: 'PATCH', body: { modules: { liveProbes: true, customMonitors: false }, cards: { bookmarks: [] } } });
  const page = browserVm(app.origin, await (await app.get('/')).text()); t.after(() => page.close());
  const w = page.globals, fetch = w.fetch;
  w.fetch = (url, opts) => String(url).includes('/monitors?') ? Promise.reject(Error('offline')) : fetch(url, opts);
  await page.boot(); await page.settle();
  const pm = w.PortalMonitor; assert.equal(pm.getState().loadError, true);
  assert.match(page.document.getElementById('pane-services').innerHTML, /retry-monitor-load/);
  w.fetch = fetch; assert.equal(await pm.load(), true); assert.equal(pm.getState().loadError, false);
  const svc = w.getAllServices().find(s => s.id === monitor.id); assert.ok(svc);
  assert.equal(w.getEffectiveService(svc).displayUrl, 'example.test/app');
  assert.equal(w.getEffectiveService(svc).icon, 'preset:clock');
  assert.equal(w.parseCardUrl('https://user@example.test/'), null);
  assert.match(w.renderCardAction(svc.actions[0]), /data-confirm="1"/);
  assert.match(w.renderCardAction(svc.actions[1]), / disabled/);
  assert.match(w.renderCardAction({ id: 'x"y', label: 'Test' }), /data-run="x&quot;y"/);
  await pm.updateMonitorCard(svc.id, { linkUrl: 'https://changed.test/new/' });
  assert.equal(w.getEffectiveService(pm.getCustomServices()[0]).displayUrl, 'changed.test/new');
  w.openSheet(svc.id, { edit: true });
  const input = id => page.document.getElementById('sheet-edit-' + id);
  assert.equal(input('host').getAttribute('maxlength'), '255');
  assert.equal(input('auth').getAttribute('maxlength'), '48');
  input('type').value = 'tcp'; input('probe-url').value = 'example.test:1234'; input('url').value = '';
  await w.saveCardOverrideFromSheet(svc.id);
  assert.equal(pm.getMonitor(svc.id).url, 'tcp://example.test:1234');
  assert.equal(pm.getMonitor(svc.id).icon, 'clock'); assert.equal(pm.getMonitor(svc.id).iconBg, '#abcd');
  assert.equal(w.getEffectiveService(pm.getCustomServices()[0]).displayUrl, 'node');
  await pm.updateMonitorCard(svc.id, { icon: '', type: 'http', url: 'https://example.test/' });
  const automatic = pm.getCustomServices()[0];
  assert.equal(w.getEffectiveService(automatic).iconMode, 'auto');
  assert.match(w.renderServiceIconTileHtml(automatic), /is-favicon-auto/);
  let request; w.fetch = (url, opts) => { if (opts?.method === 'DELETE') request = opts; return fetch(url, opts); };
  await pm.deleteMonitor(svc.id); assert.equal('body' in request, false); assert.equal('Content-Type' in request.headers, false);
});

test('legacy credential links are discarded without losing sibling display fields', async t => {
  const fresh = await portal(t); const { config } = await fresh.json(configPath); await fresh.close();
  const url = 'https://user@example.test/';
  config.cards.builtinOverrides.demo = { linkUrl: url, name: 'Legacy', iconBg: '#abcd' };
  await writeFile(join(fresh.dataDir, 'portal-config.json'), JSON.stringify(config));
  await writeFile(join(fresh.dataDir, 'card-prefs.json'), JSON.stringify({ version: 1, updatedAt: null,
    overrides: { demo: { url, name: 'Display' } }, order: { services: 'invalid' } }));
  const app = await portal(t, { dataDir: fresh.dataDir });
  try {
    assert.deepEqual((await app.json(configPath)).config.cards.builtinOverrides.demo, { name: 'Legacy', iconBg: '#abcd' });
    assert.deepEqual((await app.json(prefsPath)).prefs.overrides.demo, { name: 'Display' });
  } finally { await app.close(); }
});

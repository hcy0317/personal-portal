import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { tempDir as temporary } from './support/fixture.mjs';
import { join } from 'node:path';
import { resolvePortalRuntime, registerRuntimeProfile } from '../portal-runtime.mjs';
import { createPortalConfigStore, registerProfile, registerPreset } from '../portal-config.mjs';
import { createStandaloneServer } from '../server.mjs';
import { buildSshArgs, createTelemetryCollector } from '../telemetry-collector.mjs';
import { createOverviews } from '../system-overview.mjs';
import { defaultCodes } from '../monitor-engine.mjs';

test('profiles load lazily and standalone hides but accepts named presets', async t => {
  const dataDir = await temporary(t);
  assert.throws(() => registerRuntimeProfile('../bad'));
  let calls = 0;
  registerProfile('demo', (base, { runtime }) => {
    calls++; assert.equal(runtime.dataDir, dataDir);
    base.site.title = 'Demo'; return base;
  }, { reservedCategoryIds: ['reserved'] });
  registerPreset({ id: 'demo', profile: 'demo', hiddenInStandalone: true });
  const runtime = resolvePortalRuntime({ dataDir, profile: 'starter', capabilities: { actions: true } });
  assert.equal(runtime.capabilities.actions, true);
  const store = createPortalConfigStore({ runtime, extraPresets: [{ id: 'extra' }] });
  assert.ok(store.listPresets().some(p => p.id === 'extra'));
  assert.ok(!store.listPresets().some(p => p.id === 'demo'));
  assert.equal(calls, 0);
  const config = await store.applyPreset('demo', { preserveSite: false });
  assert.equal(config.site.title, 'Demo');
  assert.equal(store.buildManifest().icons.length, 3);
  await store.patch({ site: { faviconUrl: '/demo.svg' } });
  assert.deepEqual(store.buildManifest().icons, [{ src: '/demo.svg', sizes: 'any' }]);
  config.opsConsole.categories[0].id = 'reserved';
  await assert.rejects(store.replace(config));
});

async function serve(t, options) {
  const server = await createStandaloneServer({ port: 0, background: false, ...options });
  t.after(() => server.shutdown());
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  return { server, request: (path, init) => fetch(base + path, init) };
}

test('overlay wins, missing assets and extensions fall back', async t => {
  const dataDir = await temporary(t);
  const [siteDir, siteOverlayDir, builtinExtensionsDir] = ['site','overlay','bundled'].map(p => join(dataDir, p));
  for (const dir of [siteDir, siteOverlayDir, builtinExtensionsDir]) await mkdir(dir);
  await writeFile(join(siteDir, 'index.html'), 'base');
  await writeFile(join(siteOverlayDir, 'index.html'), '<head><title>Overlay</title></head>');
  await writeFile(join(siteDir, 'base.css'), 'common');
  await writeFile(join(builtinExtensionsDir, 'demo.js'), 'bundled');
  const { request } = await serve(t, { dataDir, siteDir, siteOverlayDir, builtinExtensionsDir, isLegacyProfile: true });
  assert.match(await (await request('/')).text(), /<title>Overlay<\/title>/);
  assert.equal(await (await request('/base.css')).text(), 'common');
  assert.equal(await (await request('/extensions/demo.js')).text(), 'bundled');
});

test('plugins run behind auth, own their CSRF exception and manage exclusive jobs', async t => {
  const dataDir = await temporary(t);
  const headers = { 'remote-user': 'reader' };
  const post = { method: 'POST', headers };
  const json = body => ({ method: 'POST', headers: { ...headers, 'content-type': 'application/json', 'x-portal-action': '1' }, body: JSON.stringify(body) });
  let ctx, finish, started = false, closed = false, hits = 0;
  const plugin = {
    actions: () => ({ demo: { title: 'Demo', category: 'system', exclusive: true, cooldownMs: 60000, build: params => ({ value: params.value }) } }),
    liveTargets: () => [{ id: 'sample', name: 'Sample', url: 'https://example.org/' }],
    setup(context) { ctx = context; },
    start() { started = true; },
    close() { closed = true; },
    health: () => ({ demo: started }),
    skipDefaultCsrf: sub => sub === '/demo',
    handleRoute(req, res, { sub, auth }) {
      if (sub !== '/demo' && sub !== '/protected') return false;
      hits++; ctx.sendJson(res, 200, { actor: auth.actor }); return true;
    },
    executeAction(exec, run) {
      run.append(exec.value); finish = run.finalize; return true;
    },
    cancelAction(id, job, accept) {
      accept(); finish('failed', 130); return true;
    }
  };
  const { server, request } = await serve(t, { dataDir, authMode: 'header', plugins: [{ close() { throw Error('cleanup'); } }, plugin] });
  assert.equal((await request('/api/actions/demo', { method: 'POST' })).status, 403);
  assert.equal((await request('/api/actions/protected', post)).status, 403);
  assert.equal(hits, 0);
  assert.deepEqual(await (await request('/api/actions/demo', post)).json(), { actor: 'reader' });
  const health = await (await request('/api/actions/health')).json();
  assert.deepEqual([health.actions, health.liveTargets, health.demo], [1, 1, true]);
  assert.ok(ctx.monitors.has('sample'));
  const catalog = await (await request('/api/actions/catalog', { headers })).json();
  assert.equal(catalog.actions[0].id, 'demo');
  const run = () => request('/api/actions/run', json({ action: 'demo', params: { value: 'ok' } }));
  const { job } = await (await run()).json();
  assert.equal(job.output, 'ok');
  assert.equal((await run()).status, 409);
  const cancelled = await (await request(`/api/actions/jobs/${job.id}/cancel`, json({}))).json();
  assert.equal(cancelled.job.cancelled, true);
  assert.equal((await run()).status, 429);
  await server.shutdown();
  assert.ok(closed);
});

test('monitor extensions decorate public rows, validate flags and deliver subscribed alerts', async t => {
  const dataDir = await temporary(t);
  const deliveries = [], removed = [], updates = [];
  const extraNotifier = {
    active: true, isMultiTarget: () => true,
    hasSubscription: id => id === 'custom:sample',
    decorateMonitor: m => ({ subscribed: m.enabledAlert }),
    send(m, kind) { deliveries.push([m.id, kind]); return { sent: true }; },
    healthContribution: () => ({ connected: true })
  };
  const { server, request } = await serve(t, { dataDir, extraNotifier,
    plugins: [{ monitorOptions: () => ({ extraFlags: ['enabledAlert'], defaultExtraFlags: () => ({ enabledAlert: true }),
      probe: async () => ({ ok: false, status: 503, error: 'offline', latencyMs: 1 }) }),
      onMonitorRemove: id => removed.push(id), onConfig: (next, prev) => updates.push([next.site.title, prev.site.title]) }] });
  const { monitors, configStore } = server.app;
  const title = configStore.get().site.title;
  const response = await request('/api/portal/config', { method: 'PATCH', headers: { 'content-type': 'application/json', 'x-portal-action': '1' },
    body: JSON.stringify({ site: { title: 'New' } }) });
  assert.equal(response.status, 200);
  assert.deepEqual(updates, [['New', title]]);
  const row = await monitors.create({ name: 'Sample', type: 'http', url: 'https://example.org/', maxRetries: 0 });
  assert.equal(row.subscribed, true);
  assert.equal(monitors.health().connected, true);
  await assert.rejects(monitors.update(row.id, { enabledAlert: 'bad' }));
  await monitors.probe(row.id);
  assert.deepEqual(deliveries, [[row.id, 'down']]);
  await monitors.remove(row.id);
  assert.deepEqual(removed, [row.id]);
  extraNotifier.healthContribution = () => { throw Error('offline'); };
  assert.equal(monitors.health().active, false);
});

test('deployment defaults reach runtime, telemetry and overview loaders', async t => {
  const dir = await temporary(t);
  const runtime = resolvePortalRuntime({ extraProfiles: ['lab'], defaultProfile: 'lab', defaultAuthMode: 'header',
    defaultDataDir: () => dir, defaultHealthLogsDir: ({ dataDir }) => join(dataDir, 'logs'),
    defaultOwnerLogin: ({ profile }) => profile, ownerLoginEnvVars: [], isLegacyProfile: profile => profile === 'lab',
    defaultAllowedOrigins: ['https://example.org'], includeDefaultOrigins: false });
  assert.deepEqual([runtime.profile, runtime.ownerLogin, runtime.authMode, runtime.isLegacyProfile], ['lab', 'lab', 'header', true]);
  assert.equal(runtime.paths.healthLogsDir, join(dir, 'logs'));
  assert.equal(runtime.allowedOrigins.size, 0);
  assert.deepEqual(defaultCodes('demo', 'core', { demo: ['204'] }), ['204']);
  const args = buildSshArgs({ sshTarget: 'example.org', sshConnectTimeout: 3, sshAliveInterval: 20 });
  assert.ok(args.includes('ConnectTimeout=3') && args.includes('ServerAliveInterval=20'));
  const collector = createTelemetryCollector({ dir, defaultHosts: [{ id: 'node', type: 'local' }] });
  t.after(() => collector.stop());
  assert.ok(collector.snapshot().hosts.node);
  const views = createOverviews({ fallbackDockerLoader: () => ({ engineUp: true }) });
  assert.equal((await views.get('docker')).engineUp, true);
});

test('direct options merge with plugin contributions without exposing executable specs', async t => {
  const dataDir = await temporary(t);
  const target = { id: 'one', name: 'One', url: 'https://example.org/' };
  const { request } = await serve(t, { dataDir,
    actions: { first: { title: 'First', privateField: 'internal' } }, liveTargets: [target],
    plugins: [{ actions: () => ({ second: { title: 'Second' } }), liveTargets: () => [target],
      skipDefaultCsrf: () => true, handleRoute: () => false }] });
  const health = await (await request('/api/actions/health')).json();
  assert.deepEqual([health.actions, health.liveTargets], [2, 1]);
  const catalog = await (await request('/api/actions/catalog')).json();
  assert.deepEqual(catalog.actions, [{ id: 'first', title: 'First' }, { id: 'second', title: 'Second' }]);
  assert.equal((await request('/api/actions/run', { method: 'POST' })).status, 403);
});

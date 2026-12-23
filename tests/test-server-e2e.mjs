import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { eventually, fixtureServer, portal, tempDir } from './support/fixture.mjs';
import { browserVm } from './support/browser-vm.mjs';
import { attributes, scripts, tags } from './support/html.mjs';
import { leakMarkers, scanPrivacy } from './support/privacy.mjs';
import { sseEvents } from './support/sse.mjs';

async function index(app) {
  const response = await app.get('/');
  assert.equal(response.status, 200);
  assert.match(response.headers.get('content-type') ?? '', /^text\/html\b/);
  return response.text();
}

test('the worktree privacy audit includes tests, documentation and hidden text files', async t => {
  const root = fileURLToPath(new URL('..', import.meta.url)).replace(/[\\/]$/, '');
  const report = await scanPrivacy(root);
  assert.ok(report.textFiles >= 30, `only scanned ${report.textFiles} text files`);
  assert.deepEqual(report.hits, []);
  t.diagnostic(`text=${report.textFiles}, binary=${report.binaries.length}, exact reviewed exceptions=${report.allowed.length}, unapproved hits=0`);
  for (const match of report.allowed) t.diagnostic(`${match.file}:${match.line} ${match.rule}`);
});

test('privacy exceptions cover only exact public repository URLs in root metadata', async t => {
  const root = await tempDir(t);
  const repo = 'https://github.com/' + ['h', 'cy', '0317'].join('') + '/personal-portal';
  const marker = ['h', 'cy'].join('');
  const legacyHost = ['git.', 'hehome.xyz'].join('');
  const backupMarker = ['百度', '冷备'].join('');
  const credentialMarker = ['ghp', '_', 'fixture'].join('');
  await mkdir(join(root, 'nested'));
  await Promise.all([
    writeFile(join(root, 'README.md'), [
      `git clone ${repo}.git`,
      `[Project](${repo}) and <${repo}.git>`,
      `${repo}-fork`,
      `${repo}/issues`,
      `${repo}?view=1`,
      `${repo}.git#about`,
      `https://example.test/?redirect=${repo}`,
      `https://${legacyHost}/project.git`,
      `${repo} ${marker} ${backupMarker} ${credentialMarker}`
    ].join('\n')),
    writeFile(join(root, 'README.zh-CN.md'), `<${repo}>`),
    writeFile(join(root, 'package.json'), JSON.stringify({ homepage: repo, repository: `git+${repo}.git` })),
    writeFile(join(root, 'other.md'), repo),
    writeFile(join(root, 'nested', 'README.md'), repo)
  ]);

  const report = await scanPrivacy(root);
  assert.equal(report.textFiles, 5);
  const locations = matches => matches.map(({ file, line, rule }) => `${file}:${line} ${rule}`).sort();
  assert.deepEqual(locations(report.allowed), [
    'README.md:1', 'README.md:2', 'README.md:2', 'README.md:9', 'README.zh-CN.md:1', 'package.json:1', 'package.json:1'
  ].map(location => `${location} public GitHub repository URL`).sort());
  assert.deepEqual(locations(report.hits), [
    'README.md:3', 'README.md:4', 'README.md:5', 'README.md:6', 'README.md:7', 'README.md:8', 'README.md:9', 'README.md:9',
    'other.md:1', 'nested/README.md:1'
  ].map(location => `${location} private marker`).concat('README.md:9 credential marker').sort());
});

test('MITNC-1.0 is consistent across the license, package metadata and both Readmes', async () => {
  const [license, pkg, english, chinese] = await Promise.all(['LICENSE', 'package.json', 'README.md', 'README.zh-CN.md']
    .map(file => readFile(new URL(`../${file}`, import.meta.url), 'utf8')));
  const title = 'MIT + NO CLAUDE License (MITNC-1.0)';
  const id = 'LicenseRef-MITNC-1.0';
  assert.ok(license.includes(title));
  assert.ok(license.includes(`SPDX-License-Identifier: ${id}`));
  assert.equal(JSON.parse(pkg).license, id);

  for (const [readme, other] of [[english, 'README.zh-CN.md'], [chinese, 'README.md']]) {
    assert.ok(readme.includes(`](./${other})`), `missing switch link to ${other}`);
    assert.ok(readme.includes(title) && readme.includes(id));
    assert.ok(readme.includes('](./LICENSE)'));
  }
});

test('standalone root and every declared local stylesheet, script and icon are real HTTP 200s', async t => {
  const app = await portal(t, { useDataEnv: true });
  const html = await index(app);
  assert.match(html, /<title>Personal Portal<\/title>/);
  assert.deepEqual(leakMarkers(html, { html: true }), []);
  const paths = new Set();
  for (const [, tag, attr] of tags(html)) {
    const attrs = attributes(attr);
    const path = /^link$/i.test(tag) ? attrs.href : /^script$/i.test(tag) ? attrs.src : undefined;
    if (path && /^\/(?!\/)/.test(path)) paths.add(path);
  }
  const manifest = await app.get('/manifest.webmanifest');
  assert.equal(manifest.status, 200);
  assert.match(manifest.headers.get('content-type') ?? '', /manifest\+json/);
  const { icons, name } = await manifest.json();
  assert.equal(name, 'Personal Portal');
  assert.ok(Array.isArray(icons) && icons.length >= 3);
  for (const { src } of icons) {
    assert.match(src, /^\/(?!\/)/, 'starter manifest must not depend on an external icon');
    paths.add(src);
  }
  for (const file of ['/favicon.svg', '/icon-192.png', '/portal-config.js', '/portal-settings.js', '/portal-monitor.js']) {
    assert.ok([...paths].some(p => new URL(p, app.origin).pathname === file), `did not discover ${file}`);
  }
  for (const path of paths) {
    const response = await app.get(path);
    assert.equal(response.status, 200, `GET ${path}`);
    assert.doesNotMatch(response.headers.get('content-type') ?? '', /^text\/html\b/, `unexpected HTML at ${path}`);
    assert.ok((await response.arrayBuffer()).byteLength > 0, `empty asset: ${path}`);
  }
  t.diagnostic(`GET / -> 200; ${paths.size}/${paths.size} unique declared asset URLs -> 200`);
});

test('monitor HTTP probe and card preferences round-trip; SSE emits hello and updates', async t => {
  const probeOrigin = await fixtureServer(t, (req, res) => {
    if (req.method !== 'GET' || req.url !== '/target') return res.writeHead(404).end();
    res.writeHead(204).end();
  });
  const app = await portal(t, { useDataEnv: true });
  const stream = await app.get('/api/actions/events', { headers: { Accept: 'text/event-stream' } });
  assert.equal(stream.status, 200);
  assert.match(stream.headers.get('content-type') ?? '', /^text\/event-stream/);
  const events = sseEvents(stream);
  const next = async name => {
    for (;;) {
      const { value, done } = await events.next();
      assert.ok(!done, `SSE stream ended before receiving ${name}`);
      if (value.event === name) return JSON.parse(value.data);
    }
  };
  try {
    assert.ok(Number.isFinite(Date.parse((await next('hello')).ts)));
    const monitors = '/api/actions/monitors';
    assert.deepEqual((await app.json(monitors)).items, []);
    const { monitor } = await app.json(monitors, { method: 'POST', status: 201,
      body: { name: 'Real probe', type: 'http', url: `${probeOrigin}/target`, group: 'services' } });
    const monitorConfig = await next('monitor:config');
    assert.deepEqual([monitorConfig.action, monitorConfig.monitorId], ['create', monitor.id]);
    const path = `${monitors}/${monitor.id}`;
    const { heartbeat } = await app.json(`${path}/probe`, { method: 'POST' });
    assert.deepEqual([heartbeat.ok, heartbeat.status], [true, 204]);
    const live = await next('monitor:heartbeat');
    assert.equal(live.monitorId, monitor.id);
    assert.deepEqual(live.heartbeat, heartbeat);
    const edited = await app.json(path, { method: 'PATCH', body: { intervalSec: 75 } });
    assert.equal(edited.monitor.intervalSec, 75);
    assert.deepEqual((await app.json(path)).monitor.heartbeats, [heartbeat]);

    const prefs = '/api/actions/card-prefs';
    const initial = (await app.json(prefs)).prefs;
    assert.deepEqual([initial.order, initial.overrides], [{}, {}]);
    const body = { order: { services: [monitor.id, 'example'] }, overrides: { example: { name: 'Renamed card' } } };
    const posted = await app.json(prefs, { method: 'POST', body });
    assert.deepEqual(posted.prefs.order, body.order);
    assert.deepEqual(posted.prefs.overrides, body.overrides);
    assert.deepEqual((await app.json(prefs)).prefs, posted.prefs);

    const title = 'Broadcast fixture title';
    await app.json('/api/portal/config', { method: 'PATCH', body: { site: { title } } });
    assert.equal((await next('portal:config')).config.site.title, title);
    assert.equal((await app.json(path, { method: 'DELETE' })).id, monitor.id);
    assert.deepEqual((await app.json(monitors)).items, []);
  } finally { await events.return(); }
});

test('real frontend scripts cold-boot in VM and the Settings button opens without non-200 requests', { timeout: 12000 }, async t => {
  const app = await portal(t, { useDataEnv: true });
  const html = await index(app);
  assert.ok(scripts(html).some(s => !s.src && s.code.includes('bootPortalInit')));
  const browser = browserVm(app.origin, html);
  try {
    await browser.boot();
    const { globals, document } = browser;
    assert.ok(globals.PortalConfig && globals.PortalMonitor && globals.PortalSettings, 'real deferred modules did not register');
    const config = await globals.PortalConfig.ready;
    assert.equal(config.profile, 'starter');
    assert.equal(globals.PortalConfig.getRuntime().standalone, true);
    await eventually(() => browser.feeds.some(feed => feed.hello), Boolean, 'browser did not receive SSE hello');
    await browser.settle();
    assert.equal(document.getElementById('cnt-services').textContent, '2');
    assert.deepEqual(document.getElementById('pane-services').querySelectorAll('.svc-card').map(el => el.getAttribute('data-svc-id')).sort(),
      ['docs', 'example']);
    assert.ok(document.getElementById('portal-onboard-host').innerHTML.includes('portal-onboard-backdrop'));
    globals.PortalSettings.closeOnboarding(false); // Close the first-run dialog without persisting any setting.
    document.getElementById('btn-portal-settings').click();
    await browser.settle();
    assert.equal(globals.PortalSettings.isOpen(), true);
    const host = document.getElementById('portal-settings-host');
    assert.ok(host.querySelector('[role=dialog]'));
    assert.match(host.innerHTML, /门户设置中心/);
    host.querySelector('[data-ps-tab=integrations]').click();
    await browser.settle();
    assert.match(host.innerHTML, /data-ps-tab="integrations"/);
    assert.match(host.innerHTML, /尚未启用|未启用|disabled/);
    assert.deepEqual(browser.errors, []);
    for (const api of ['/api/actions/card-prefs', '/api/actions/events', '/api/portal/integrations/status', '/api/portal/manifest.webmanifest']) {
      assert.ok(browser.requests.some(r => new URL(r.path, app.origin).pathname === api), `missing expected real request ${api}`);
    }
    assert.deepEqual(browser.requests.filter(r => r.status !== 200), []);
    t.diagnostic(`${browser.requests.length}/${browser.requests.length} real VM resource/API requests -> 200; SSE hello and settings rendered`);
  } finally { await browser.close(); }
});

test('topbar language switch updates the cold-booted VM and persists English settings', { timeout: 12000 }, async t => {
  const app = await portal(t);
  const browser = browserVm(app.origin, await index(app));
  const { globals, document } = browser;
  globals.navigator.language = 'zh-CN';
  try {
    await browser.boot();
    assert.equal((await globals.PortalConfig.ready).site.locale, 'auto');
    await browser.settle();
    assert.equal(document.documentElement.lang, 'zh-CN');
    assert.equal(document.getElementById('btn-lang-toggle').textContent, '🌐 中文');
    assert.equal(globals.PortalI18n.getLocale(), 'zh-CN');

    const i18n = browser.requests.find(r => new URL(r.path, app.origin).pathname === '/portal-i18n.js');
    assert.equal(i18n?.status, 200, 'GET /portal-i18n.js');
    globals.PortalSettings.closeOnboarding(false);
    document.getElementById('btn-lang-toggle').click();
    assert.equal(document.documentElement.lang, 'en-US');
    assert.equal(document.getElementById('btn-lang-toggle').textContent, '🌐 EN');
    assert.equal(globals.PortalI18n.getLocale(), 'en-US');

    document.getElementById('btn-portal-settings').click();
    await browser.settle();
    assert.equal(globals.PortalSettings.isOpen(), true);
    const host = document.getElementById('portal-settings-host');
    assert.ok(host.querySelector('[role=dialog]'));
    assert.match(host.innerHTML, /Portal Settings Center/);
    assert.match(host.innerHTML, /Site &amp; Appearance/);

    const { config, persisted } = await app.json('/api/portal/config');
    assert.equal(config.site.locale, 'en-US');
    assert.equal(persisted, true);
    const saved = JSON.parse(await readFile(join(app.dataDir, 'portal-config.json'), 'utf8'));
    assert.equal(saved.site.locale, 'en-US');
  } finally { await browser.close(); }
  assert.deepEqual(browser.requests.filter(r => r.status !== 200), []);
  assert.deepEqual(browser.errors, []);
  t.diagnostic(`${browser.requests.length}/${browser.requests.length} real VM requests -> 200; English settings rendered and locale persisted; 0 browser errors`);
});

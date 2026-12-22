import assert from 'node:assert/strict';
import test from 'node:test';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { eventually, fixtureServer, portal, setEnv } from './support/fixture.mjs';

const configPath = '/api/portal/config';
const integrationsPath = '/api/portal/integrations/status';
const dockerLimitsPath = '/api/portal/docker-limits';
const dockerOverviewPath = '/api/actions/docker-overview';
const mib = 1024 ** 2;

test('clean starter disables all six integrations and does not probe disabled endpoints', async t => {
  const app = await portal(t);
  const expected = ['backup', 'beszel', 'docker', 'hindsight', 'tailscale', 'tasks'];
  const verify = async () => {
    const status = await app.json(integrationsPath);
    assert.deepEqual(Object.keys(status.env).sort(), expected);
    for (const [key, value] of Object.entries(status.env)) {
      assert.deepEqual([value.enabled, value.reachable, value.status], [false, false, 'disabled'], key);
    }
  };
  assert.equal((await app.json(configPath)).persisted, false);
  await verify();
  const requests = [];
  const receiver = await fixtureServer(t, (req, res) => { requests.push(req.url); res.writeHead(500).end(); });
  await app.json(configPath, { method: 'PATCH', body: { integrations: {
    docker: { apiUrl: receiver }, beszel: { url: receiver }, hindsight: { apiUrl: receiver },
    backup: { mode: 'url', statusUrl: `${receiver}/summary` }
  } } });
  await verify();
  assert.deepEqual(requests, []);
});

test('read-only Docker proxy exposes effective rules and drift in all four limits modes', async t => {
  const app = await portal(t);
  const limitsFile = join(app.dataDir, 'fixture-limits.yml');
  await writeFile(limitsFile, [
    'containers:', '  alpha: { memory: 64m, cpus: 1 }',
    '  beta:', '    memory: 128m', '    memswap: -1', '    cpus: 0.5',
    '  ignored: { memory: incorrect }', ''
  ].join('\n'));
  const observed = [];
  const containers = ['alpha', 'beta', 'unmanaged'].map(name => ({ Id: name, Names: [`/${name}`], Image: 'example:stable',
    State: 'running', Status: 'Up 1 minute (healthy)', Created: 1, Labels: {}, Ports: [] }));
  const inspections = { alpha: { Memory: 64 * mib, NanoCpus: 1e9 }, beta: { Memory: 192 * mib, MemorySwap: -1, NanoCpus: 5e8 } };
  const proxy = await fixtureServer(t, (req, res) => {
    observed.push(`${req.method} ${req.url}`);
    res.setHeader('Content-Type', 'application/json');
    if (req.method === 'GET' && req.url === '/containers/json?all=1') return res.end(JSON.stringify(containers));
    const id = /^\/containers\/(alpha|beta)\/json$/.exec(req.url)?.[1];
    if (req.method === 'GET' && id) return res.end(JSON.stringify({ HostConfig: inspections[id], Config: { Env: ['DO_NOT_PUBLISH=fixture'] } }));
    res.writeHead(405).end();
  });
  const configRule = { id: 'config-alpha', name: 'alpha', matchType: 'exact', memory: '256m', memswap: '', cpus: '1', enabled: true };
  for (const [mode, expectedRules, drift, calls] of [
    ['config', [['alpha', '256m']], ['alpha'], ['/containers/alpha/json']],
    ['file', [['alpha', '64m'], ['beta', '128m']], ['beta'], ['/containers/alpha/json', '/containers/beta/json']],
    ['auto', [['alpha', '256m'], ['beta', '128m']], ['alpha', 'beta'], ['/containers/alpha/json', '/containers/beta/json']],
    ['disabled', [], [], []]
  ]) {
    await app.json(configPath, { method: 'PATCH', body: { integrations: { docker: {
      enabled: true, apiUrl: proxy, limitsMode: mode, limitsFile, limits: [configRule]
    } } } });
    const limits = await app.json(dockerLimitsPath);
    assert.equal(limits.mode, mode);
    assert.deepEqual(limits.effectiveRules.map(r => [r.name, r.memory]), expectedRules, mode);
    for (const rule of limits.effectiveRules.filter(r => r.name === 'beta')) {
      assert.deepEqual([rule.matchType, rule.memswap, rule.cpus], ['exact', '-1', '0.5']);
    }
    const view = await app.json(`${dockerOverviewPath}?fresh=1`);
    assert.equal(view.engineUp, true);
    assert.equal(view.summary.total, 3);
    assert.equal(view.summary.limitDrift, drift.length);
    assert.deepEqual(view.containers.filter(c => c.hasLimitDrift).map(c => c.name), drift, mode);
    assert.ok(!JSON.stringify(view).includes('DO_NOT_PUBLISH'));
    assert.deepEqual(observed.splice(0).sort(), ['/containers/json?all=1', ...calls].map(p => `GET ${p}`).sort(), mode);
  }
  const status = await app.json(integrationsPath);
  assert.deepEqual([status.env.docker.status, status.env.docker.sample.count], ['ok', 3]);
  assert.deepEqual(observed, ['GET /containers/json?all=1']);
});

test('generic 3-2-1 backup JSON and local telemetry are usable without external services', async t => {
  const app = await portal(t);
  const summaryFilePath = join(app.dataDir, 'fixture-backups.json');
  const summary = { updatedAt: new Date().toISOString(), ok: true, targets: {
    primary: { ageHours: 1 }, secondary: { age_hours: '2', status: 'ok' }, offsite: { ageHours: 4, detail: 'Fixture copy verified' }
  } };
  await writeFile(summaryFilePath, JSON.stringify(summary));
  await app.json(configPath, { method: 'PATCH', body: { integrations: { backup: {
    enabled: true, mode: 'file', summaryFilePath, maxAgeHours: 24, targets: [
      { id: 'primary', key: 'primary', label: 'Primary copy', warnHours: 8, enabled: true },
      { id: 'secondary', key: 'secondary', label: 'Second medium', warnHours: 8, enabled: true },
      { id: 'offsite', key: 'offsite', label: 'Off-site copy', warnHours: 12, enabled: true }
    ]
  } } } });
  const backupPath = '/api/portal/backup-status';
  const status = await app.json(backupPath);
  assert.equal(status.overallOk, true);
  assert.equal(status.updatedAt, summary.updatedAt);
  assert.deepEqual(status.items.map(s => [s.id, s.ageHours, s.status]), [
    ['primary', 1, 'ok'], ['secondary', 2, 'ok'], ['offsite', 4, 'ok']
  ]);
  summary.targets.offsite.ageHours = 13;
  await writeFile(summaryFilePath, JSON.stringify(summary));
  const degraded = await app.json(backupPath);
  assert.equal(degraded.overallOk, false);
  assert.deepEqual(degraded.items.map(s => s.status), ['ok', 'ok', 'warn']);
  const integration = await app.json(integrationsPath);
  assert.deepEqual([integration.env.backup.status, integration.env.backup.sample.count], ['ok', 3]);

  const telemetryPath = '/api/portal/telemetry/test-host';
  await app.json(telemetryPath, { method: 'POST', body: { host: { type: 'invalid' } }, status: 400 });
  const local = await app.json(telemetryPath, { method: 'POST', body: { host: { type: 'local' } } });
  assert.deepEqual([local.reachable, local.status], [true, 'ok']);
  assert.match(local.detail, /\d+.*CPU.*\d+(?:\.\d+)? GiB/);
});

const runPath = '/api/actions/run';
const jobPath = id => `/api/actions/jobs/${id}`;
const shell = { id: 'custom:shell', cat: 'system', title: 'Local Shell fixture', kind: 'shell', shell: 'auto', timeoutSec: 15,
  command: process.platform === 'win32' ? "Write-Output 'shell-fixture-ok'" : "printf '%s\n' 'shell-fixture-ok'" };

test('custom HTTP and Shell jobs run, report output, and cancel in flight', async t => {
  setEnv(t, 'PORTAL_ALLOW_LOOPBACK_WEBHOOK', '1');
  let abortSeen = false;
  const observed = [];
  const receiver = await fixtureServer(t, async (req, res) => {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    observed.push([req.method, req.url, req.headers['x-command-fixture'] ?? null, Buffer.concat(chunks).toString()]);
    if (req.url === '/slow') { res.once('close', () => { abortSeen = !res.writableEnded; }); return; }
    res.end('http-fixture-ok');
  });
  const httpCommand = { id: 'custom:http', cat: 'system', title: 'HTTP fixture', kind: 'http', method: 'POST',
    timeoutSec: 15, url: `${receiver}/success`, body: 'fixture-payload', headers: { 'X-Command-Fixture': 'fixture-header' } };
  const slow = { id: 'custom:slow', cat: 'system', title: 'Slow fixture', kind: 'http', method: 'GET', timeoutSec: 15, url: `${receiver}/slow` };
  const app = await portal(t);
  await app.json(configPath, { method: 'PATCH', body: { opsConsole: { customCommands: [httpCommand, shell, slow] } } });
  const catalog = await app.json('/api/actions/catalog');
  assert.deepEqual(catalog.customCommands.map(c => c.id), ['custom:http', 'custom:shell', 'custom:slow']);
  const run = async action => (await app.json(runPath, { method: 'POST', status: 202, body: { action } })).job;
  const get = async id => (await app.json(jobPath(id))).job;
  const finished = id => eventually(() => get(id), j => j.status !== 'running', 'job did not finish');
  const httpJob = await finished((await run('custom:http')).id);
  assert.deepEqual([httpJob.status, httpJob.exitCode], ['succeeded', 0]);
  assert.match(httpJob.output, /HTTP 200[\s\S]*http-fixture-ok/);
  assert.deepEqual(observed[0], ['POST', '/success', 'fixture-header', 'fixture-payload']);
  const verifyShell = async () => {
    const shellJob = await finished((await run('custom:shell')).id);
    assert.equal(shellJob.status, 'succeeded', shellJob.output);
    assert.equal(shellJob.exitCode, 0);
    assert.equal(shellJob.output.trim(), 'shell-fixture-ok');
  };
  await verifyShell();
  if (process.platform === 'win32') {
    // Keep the host's real SystemRoot, but remove executable search paths for this request.
    const pathKey = Object.keys(process.env).find(key => key.toUpperCase() === 'PATH') ?? 'PATH';
    const savedPath = process.env[pathKey];
    process.env[pathKey] = app.dataDir;
    try { await verifyShell(); }
    finally {
      if (savedPath === undefined) delete process.env[pathKey];
      else process.env[pathKey] = savedPath;
    }
    t.diagnostic('Windows Shell also succeeded with no PowerShell executable on PATH');
  }

  const pending = await run('custom:slow');
  await eventually(() => observed.length, n => n === 2, 'slow request did not reach the fixture');
  assert.equal((await get(pending.id)).status, 'running');
  const cancel = await app.json(`${jobPath(pending.id)}/cancel`, { method: 'POST' });
  assert.equal(cancel.job.cancelled, true);
  const cancelled = await finished(pending.id);
  assert.deepEqual([cancelled.status, cancelled.cancelled, cancelled.exitCode, cancelled.timedOut], ['failed', true, 130, false]);
  await eventually(() => abortSeen, Boolean, 'cancellation did not close the upstream connection');
});

test('an unauthenticated listener bound to a non-loopback address refuses custom Shell', async t => {
  const app = await portal(t, { host: '0.0.0.0', authMode: 'none' });
  const config = await app.json(configPath, { method: 'PATCH', body: { opsConsole: { customCommands: [shell] } } });
  assert.equal(config.config.opsConsole.customCommands[0].id, shell.id);
  assert.equal((await app.json(configPath)).runtime.capabilities.customShell, false);
  const result = await app.json(runPath, { method: 'POST', body: { action: shell.id }, status: 403 });
  assert.match(result.error, /Shell/);
  assert.deepEqual((await app.json('/api/actions/jobs')).items, []);
});

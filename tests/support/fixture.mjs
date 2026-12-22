import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer } from 'node:http';
import { setTimeout as delay } from 'node:timers/promises';
import { createStandaloneServer } from '../../server.mjs';

// Each test file runs in its own Node test process. Do not inherit a user's portal setup.
for (const key of Object.keys(process.env)) {
  if (key.toUpperCase().startsWith('PORTAL_')) delete process.env[key];
}

export function setEnv(t, key, value) {
  const saved = process.env[key];
  process.env[key] = value;
  t.after(() => { if (saved === undefined) delete process.env[key]; else process.env[key] = saved; });
}

async function listen(server, host) {
  server.listen(0, host);
  await once(server, 'listening');
  return 'http://127.0.0.1:' + server.address().port;
}

export async function tempDir(t) {
  const dir = await mkdtemp(join(tmpdir(), 'portal-test-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  return dir;
}

export async function fixtureServer(t, handler) {
  const server = createServer(handler);
  const origin = await listen(server, '127.0.0.1');
  t.after(async () => {
    const closed = once(server, 'close');
    server.close();
    server.closeAllConnections();
    await closed;
  });
  return origin;
}

export function request(origin, path, { method = 'GET', body, headers = {}, csrf = method !== 'GET', signal } = {}) {
  return fetch(new URL(path, origin), {
    method, signal: signal ?? AbortSignal.timeout(6000), redirect: 'manual',
    headers: { ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      ...(csrf ? { 'X-Portal-Action': '1' } : {}), ...headers },
    ...(body === undefined ? {} : { body: JSON.stringify(body) })
  });
}

export async function portal(t, { dataDir, useDataEnv = false, host = '127.0.0.1', ...options } = {}) {
  const ownDir = dataDir === undefined;
  dataDir ??= await mkdtemp(join(tmpdir(), 'portal-test-'));
  let server;
  let closing;
  const close = () => closing ??= server?.shutdown();
  t.after(async () => {
    try { await close(); }
    finally { if (ownDir) await rm(dataDir, { recursive: true, force: true }); }
  });
  if (useDataEnv) setEnv(t, 'PORTAL_DATA_DIR', dataDir);
  server = await createStandaloneServer({
    profile: 'starter', authMode: 'none', background: false, host, port: 0,
    ...(useDataEnv ? {} : { dataDir }), ...options
  });
  const origin = await listen(server, host);

  return { origin, dataDir, close, get: (path, opts) => request(origin, path, opts),
    async json(path, { status = 200, ...opts } = {}) {
      const response = await request(origin, path, opts);
      const body = await response.text();
      const message = `${opts.method ?? 'GET'} ${path}`;
      assert.equal(response.status, status, `${message}: ${body}`);
      assert.match(response.headers.get('content-type') ?? '', /^application\/json\b/i, message);
      return JSON.parse(body);
    } };
}

export async function eventually(read, done, message, timeoutMs = 5000) {
  const deadline = performance.now() + timeoutMs;
  let value;
  do {
    value = await read();
    if (done(value)) return value;
    await delay(25);
  } while (performance.now() < deadline);
  assert.fail(`${message}: ${JSON.stringify(value)}`);
}

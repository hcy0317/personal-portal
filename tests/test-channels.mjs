import assert from 'node:assert/strict';
import test from 'node:test';
import { createChannelNotifier, createChannelStore } from '../portal-channels.mjs';
import { fixtureServer, portal, setEnv, tempDir } from './support/fixture.mjs';

const channels = '/api/portal/channels';
const types = ['webhook', 'feishu', 'slack', 'discord', 'telegram', 'ntfy', 'bark', 'wecom', 'dingtalk'];

test('all nine channel types support CRUD and keep secrets out of public views', async t => {
  const app = await portal(t);
  const original = await app.json(channels);
  assert.deepEqual(original.items, []);
  assert.deepEqual(original.supportedTypes, types);
  const sensitive = ['fixture-url-tail', 'fixture-bot-value', 'fixture-signing-value', 'fixture-bearer-value', 'fixture-header-value'];
  const secretFree = data => {
    for (const value of sensitive) assert.ok(!JSON.stringify(data).includes(value), `public output contains ${value}`);
  };
  for (const type of types) {
    const config = { signingSecret: sensitive[2], bearerToken: sensitive[3], headers: { 'X-Test-Secret': sensitive[4] } };
    if (type === 'telegram') Object.assign(config, { chatId: '1234', botToken: sensitive[1] });
    else config.url = `https://example.test/${type}/${sensitive[0]}`;
    const created = await app.json(channels, { method: 'POST', status: 201, body: { id: type, type, name: `Fixture ${type}`, config } });
    assert.equal(created.channel.id, type);
    assert.equal(created.channel.enabled, true);
    assert.equal(created.channel.hasToken, true);
    assert.equal(created.channel.hasSecret, true);
    assert.equal(created.channel.urlMasked, type === 'telegram' ? '' : 'https://example.test/***');
    assert.deepEqual(created.channel.config.headers, { 'X-Test-Secret': '[REDACTED]' });
    secretFree(created);
    const edited = await app.json(`${channels}/${type}`, { method: 'PUT', body: { name: `Edited ${type}`, enabled: false } });
    assert.equal(edited.channel.name, `Edited ${type}`);
    assert.equal(edited.channel.enabled, false);
    assert.equal(edited.channel.hasToken, true, 'edits must preserve undisclosed credentials');
    secretFree(edited);
  }
  const listed = await app.json(channels);
  assert.deepEqual(listed.items.map(c => [c.type, c.name, c.enabled]), types.map(type => [type, `Edited ${type}`, false]));
  secretFree(listed);
  const summaries = (await app.json('/api/portal/config')).config.notifications.channels;
  assert.equal(summaries.length, 9);
  for (const summary of summaries) assert.deepEqual(Object.keys(summary).sort(), ['enabled', 'id', 'name', 'type']);
  secretFree(summaries);
  for (const type of types) assert.equal((await app.json(`${channels}/${type}`, { method: 'DELETE' })).deletedId, type);
  assert.deepEqual((await app.json(channels)).items, []);
  await app.json(`${channels}/webhook`, { method: 'DELETE', status: 404 });
});

test('per-card subscriptions deliver the exact down/recovery/resend matrix', async t => {
  setEnv(t, 'PORTAL_ALLOW_LOOPBACK_WEBHOOK', '1');
  const receipts = [];
  const receiver = await fixtureServer(t, async (req, res) => {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    receipts.push({ method: req.method, path: req.url, body: JSON.parse(Buffer.concat(chunks)) });
    res.writeHead(204).end();
  });
  const dir = await tempDir(t);
  const store = createChannelStore({ dir });
  const add = (id, subscription) => store.create({ id, name: id, type: 'webhook', url: `${receiver}/${id}`, ...subscription });
  await add('primary', { events: ['down', 'recovery', 'resend'], serviceEvents: { alpha: ['down', 'resend'], beta: ['recovery'] } });
  await add('secondary', { events: [], serviceEvents: { alpha: ['recovery'], beta: ['down', 'resend'] } });
  await add('wildcard', { serviceIds: ['*'], events: ['resend'] });
  await add('disabled', { enabled: false, serviceIds: ['*'], events: ['down', 'recovery', 'resend'] });
  const notifier = createChannelNotifier(store, { siteTitleGetter: () => 'Fixture portal' });
  const send = async (id, kind, paths) => {
    const result = await notifier.sendForMonitor({ id, name: `Card ${id}` }, kind, 'Fixture detail');
    const received = receipts.splice(0).sort((a, b) => a.path.localeCompare(b.path));
    assert.deepEqual(received, paths.sort().map(path => ({ method: 'POST', path: `/${path}`,
      body: { title: `Fixture portal · Card ${id} · ${kind}`, message: 'Fixture detail', kind } })), `${id}/${kind}`);
    assert.equal(result.sent, paths.length > 0, `${id}/${kind}`);
    assert.deepEqual(result.results.map(r => [r.ok, r.sent, r.statusCode]), paths.map(() => [true, true, 204]));
  };
  await send('alpha', 'down', ['primary']);
  await send('alpha', 'recovery', ['secondary']);
  await send('alpha', 'resend', ['primary', 'wildcard']);
  await send('beta', 'down', ['secondary']);
  await send('beta', 'recovery', ['primary']);
  await send('beta', 'resend', ['secondary', 'wildcard']);
  await send('unsubscribed', 'down', []);
  await send('unsubscribed', 'recovery', []);
  await send('unsubscribed', 'resend', ['wildcard']);

  assert.equal(await store.removeServiceId('alpha'), true);
  assert.equal(await store.removeServiceId('alpha'), false);
  const persisted = createChannelStore({ dir }).publicList();
  assert.deepEqual(persisted.slice(0, 3).map(c => [c.id, c.serviceIds, c.serviceEvents]), [
    ['primary', ['beta'], { beta: ['recovery'] }], ['secondary', ['beta'], { beta: ['down', 'resend'] }],
    ['wildcard', ['*'], {}]
  ]);
  await send('alpha', 'down', []);
  await send('alpha', 'recovery', []);
  await send('alpha', 'resend', ['wildcard']);
  await send('beta', 'recovery', ['primary']);
});

test('deleting a monitor via HTTP prunes its channel subscriptions only', async t => {
  const app = await portal(t);
  const monitors = '/api/actions/monitors';
  const make = async name => (await app.json(monitors, { method: 'POST', status: 201,
    body: { name, url: 'https://example.test/', paused: true } })).monitor.id;
  const first = await make('First');
  const second = await make('Second');
  await app.json(channels, { method: 'POST', status: 201, body: { id: 'prune', name: 'Prune', type: 'webhook',
    url: 'https://example.test/hooks/prune', serviceEvents: { [first]: ['down'], [second]: ['recovery', 'resend'] } } });
  assert.equal((await app.json(`${monitors}/${first}`, { method: 'DELETE' })).id, first);
  const { items: [updated] } = await app.json(channels);
  assert.deepEqual(updated.serviceIds, [second]);
  assert.deepEqual(updated.serviceEvents, { [second]: ['recovery', 'resend'] });
});

test('webhooks deny loopback by default, still deny metadata when explicitly allowing local delivery', async t => {
  const receipts = [];
  const receiver = await fixtureServer(t, async (req, res) => {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    receipts.push({ method: req.method, path: req.url, body: JSON.parse(Buffer.concat(chunks)) });
    res.writeHead(204).end();
  });
  const app = await portal(t);
  const local = `${receiver}/hook-fixture`;
  const metadata = 'http://169.254.169.254/'; // Validated on save; no network request to this address is made.
  const add = (url, status) => app.json(channels, { method: 'POST', status,
    body: { id: 'local-check', type: 'webhook', name: 'Receiver', url } });
  for (const url of [local, local.replace('127.0.0.1', 'localhost'), 'http://[::1]/', metadata]) await add(url, 400);
  assert.deepEqual((await app.json(channels)).items, []);
  assert.deepEqual(receipts, []);
  setEnv(t, 'PORTAL_ALLOW_LOOPBACK_WEBHOOK', '1');
  await add(metadata, 400);
  await add(local, 201);
  const { delivery } = await app.json(`${channels}/local-check/test`, { method: 'POST',
    body: { title: 'Local fixture', message: 'Received by the loopback listener' } });
  assert.deepEqual([delivery.ok, delivery.sent, delivery.statusCode], [true, true, 204]);
  assert.deepEqual(receipts, [{ method: 'POST', path: '/hook-fixture',
    body: { title: 'Local fixture', message: 'Received by the loopback listener', kind: 'test' } }]);
});

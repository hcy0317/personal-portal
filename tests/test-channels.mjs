import assert from 'node:assert/strict';
import test from 'node:test';
import { createHmac } from 'node:crypto';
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

test('ntfy sends ASCII-safe titles and event metadata through the native HTTP transport', async t => {
  setEnv(t, 'PORTAL_ALLOW_LOOPBACK_WEBHOOK', '1');
  const receipts = [];
  const receiver = await fixtureServer(t, async (req, res) => {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    receipts.push({ headers: req.headers, body: Buffer.concat(chunks).toString() });
    res.writeHead(200).end();
  });
  const store = createChannelStore({ dir: await tempDir(t) });
  await store.create({ id: 'topic', name: '测试', type: 'ntfy', url: receiver, serviceIds: ['*'], events: ['down', 'resend', 'recovery'] });
  const notifier = createChannelNotifier(store, { publicOriginGetter: () => receiver });
  for (const [kind, priority, tag] of [['test', '3', 'bell'], ['down', '4', 'rotating_light'],
    ['resend', '4', 'warning'], ['recovery', '3', 'white_check_mark']]) {
    const result = await notifier.sendForMonitor({ id: 'demo', name: '示例 🔔' }, kind, '说明');
    assert.equal(result.sent, true);
    const { headers, body } = receipts.shift();
    assert.equal(headers['content-type'], 'text/plain; charset=utf-8');
    assert.equal(headers.priority, priority);
    assert.equal(headers.tags, tag);
    assert.equal(headers.click, receiver);
    assert.equal(headers.markdown, 'yes');
    assert.match(headers.title, /^=\?UTF-8\?B\?[a-zA-Z0-9+/=]+\?=$/);
    assert.match(Buffer.from(headers.title.split('?')[3], 'base64').toString(), /示例 🔔/);
    assert.match(body, /- .*示例 🔔[\s\S]*说明/);
  }
  await store.update('topic', { priority: '5' });
  await notifier.testChannel('topic');
  assert.equal(receipts.shift().headers.priority, '5');
});

test('monitor events use native rich payloads without leaking channel or monitor secrets', async t => {
  const store = createChannelStore({ dir: await tempDir(t) });
  const signingSecret = 'fixture-signing-value';
  for (const type of types) {
    const config = type === 'telegram' ? { botToken: 'fixture-token', chatId: '42' } : { url: `https://example.test/${type}` };
    await store.create({ id: type, name: type, type, config, serviceIds: ['*'], events: ['down'], keyword: '消息', signingSecret });
  }
  const portalUrl = 'https://example.test/?a=1&b=2';
  const bodies = {}, targets = {};
  const notifier = createChannelNotifier(store, { siteTitleGetter: () => 'Portal & Co', publicOriginGetter: () => portalUrl,
    fetchImpl: async (target, { body }) => {
      const url = new URL(target);
      const type = url.hostname === 'api.telegram.org' ? 'telegram' : url.pathname.slice(1);
      bodies[type] = type === 'ntfy' ? body : JSON.parse(body);
      targets[type] = url;
      return { ok: true, status: 200, rawText: JSON.stringify({ code: 0, errcode: 0, ok: true }) };
    } });
  const monitor = { id: 'example', name: 'Demo <A>', host: 'example.test', group: 'A&B', state: 'down',
    intervalSec: 60, consecutiveFailures: 3, maxRetries: 2 };
  const detail = '<script>&';
  const result = await notifier.sendForMonitor({ ...monitor, url: 'https://example.test/private-path' }, 'down', detail);
  assert.equal(result.results.filter(r => r.sent).length, types.length);
  assert.doesNotMatch(JSON.stringify(bodies), /fixture-signing-value|fixture-token|private-path/);
  const { feishu, wecom, dingtalk, discord, slack, telegram, bark, webhook } = bodies;
  assert.equal(feishu.card.schema, '2.0');
  assert.equal(feishu.card.header.template, 'red');
  assert.match(feishu.card.header.title.content, /^消息 .*故障告警/);
  assert.equal(wecom.msgtype, 'markdown');
  assert.match(wecom.markdown.content, /<font color="warning">.*故障告警/);
  assert.match(wecom.markdown.content, /消息[\s\S]*连续失败[\s\S]*打开门户/);
  const ts = targets.dingtalk.searchParams.get('timestamp');
  assert.match(ts, /^\d+$/);
  assert.equal(targets.dingtalk.searchParams.get('sign'), createHmac('sha256', signingSecret).update(`${ts}\n${signingSecret}`).digest('base64'));
  assert.equal(dingtalk.msgtype, 'markdown');
  assert.match(dingtalk.markdown.title, /消息/);
  assert.match(dingtalk.markdown.text, /^### 消息 🚨[\s\S]*- .*60 秒[\s\S]*> .*打开门户/s);
  assert.deepEqual(discord.allowed_mentions, { parse: [] });
  const [embed] = discord.embeds;
  assert.match(embed.title, /消息 .*故障告警/);
  assert.equal(embed.url, portalUrl);
  assert.equal(embed.description, detail);
  assert.ok(embed.fields.some(f => f.value === '3 次'));
  assert.ok(Date.parse(embed.timestamp));
  const [{ color, blocks }] = slack.attachments;
  assert.match(slack.text, /故障告警/);
  assert.equal(embed.color, parseInt(color.slice(1), 16));
  assert.deepEqual(blocks.map(b => b.type), ['header', 'section', 'section', 'context', 'actions']);
  assert.equal(blocks.at(-1).elements[0].url, portalUrl);
  assert.equal(telegram.parse_mode, 'HTML');
  assert.equal(telegram.disable_web_page_preview, true);
  assert.match(telegram.text, /<b>消息 .*Demo &lt;A&gt;<\/b>/);
  assert.match(telegram.text, /A&amp;B[\s\S]*<code>example<\/code>/);
  assert.match(telegram.text, /<blockquote>&lt;script&gt;&amp;<\/blockquote>/);
  assert.ok(telegram.text.includes('href="https://example.test/?a=1&amp;b=2"'));
  assert.doesNotMatch(telegram.text, /<script>|<A>/);
  assert.match(bark.title, /🚨/);
  assert.match(bark.subtitle, /Demo/);
  assert.match(bark.body, /连续失败.*3 次/);
  assert.deepEqual([bark.group, bark.level, bark.url], ['Portal & Co', 'timeSensitive', portalUrl]);
  assert.ok(Date.parse(webhook.sentAt));
  assert.deepEqual(webhook, { title: 'Portal & Co · Demo <A> · down', message: detail, kind: 'down',
    schema: 'personal-portal.alert.v1', event: 'down', severity: 'critical', site: 'Portal & Co', portalUrl,
    channel: { id: 'webhook', name: 'webhook' }, monitor, sentAt: webhook.sentAt });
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
    const legacy = received.map(({ method, path, body: { title, message, kind } }) => ({ method, path, body: { title, message, kind } }));
    assert.deepEqual(legacy, paths.sort().map(path => ({ method: 'POST', path: `/${path}`,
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
    body: { title: 'Local fixture', message: 'Received by the loopback listener', kind: 'test',
      schema: 'personal-portal.alert.v1', event: 'test', severity: 'info', site: 'Personal Portal', portalUrl: null,
      channel: { id: 'local-check', name: 'Receiver' }, sentAt: receipts[0].body.sentAt } }]);
});

async function cardReceiver(t) {
  setEnv(t, 'PORTAL_ALLOW_LOOPBACK_WEBHOOK', '1');
  const receipts = [];
  const receiver = await fixtureServer(t, async (req, res) => {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const raw = Buffer.concat(chunks);
    receipts.push({ path: req.url, headers: req.headers, size: raw.length, body: JSON.parse(raw) });
    res.writeHead(200, { Connection: 'close', 'Content-Type': 'application/json' });
    res.end(JSON.stringify(req.url === '/reject' ? { code: 19024, msg: 'Key Words Not Found', data: 'https://example.test/fixture-secret' } :
      { StatusCode: 0, StatusMessage: 'success', code: 0, data: {}, msg: 'success' }));
  });
  return { receiver, receipts };
}

test('Feishu business errors on closed HTTP 200 responses expose only safe diagnostics', async t => {
  const { receiver } = await cardReceiver(t);
  const store = createChannelStore({ dir: await tempDir(t) });
  await store.create({ id: 'reject', type: 'feishu', name: 'Rejected', url: `${receiver}/reject`, signingSecret: 'fixture-secret' });
  const result = await createChannelNotifier(store).testChannel('reject');
  assert.deepEqual([result.ok, result.statusCode], [false, 200]);
  assert.match(result.detail, /19024.*关键词/);
  assert.doesNotMatch(result.detail, /https?:|fixture-secret|reject|Key Words/);
});

test('Feishu signs keyword-prefixed interactive channel tests over a closing connection', async t => {
  const { receiver, receipts } = await cardReceiver(t);
  const store = createChannelStore({ dir: await tempDir(t) });
  const signingSecret = 'fixture-secret';
  await store.create({ id: 'card', name: 'Channel', type: 'feishu', url: receiver, keyword: '消息', signingSecret });
  const result = await createChannelNotifier(store, { publicOriginGetter: () => receiver }).testChannel('card');
  assert.deepEqual([result.ok, result.statusCode], [true, 200]);
  const [{ headers, size, body }] = receipts;
  assert.equal(headers['content-length'], String(size));
  assert.equal(headers['content-type'], 'application/json; charset=utf-8');
  assert.equal(body.msg_type, 'interactive');
  assert.equal(body.card.schema, '2.0');
  assert.match(body.card.header.title.content, /^消息 .*通道测试/);
  assert.equal(body.card.header.template, 'green');
  assert.equal(body.card.body.elements.find(e => e.tag === 'column_set').columns.length, 3);
  const btnRow = body.card.body.elements.findLast(e => e.tag === 'column_set');
  assert.equal(btnRow.horizontal_align, 'center');
  assert.equal(btnRow.columns[0].elements[0].behaviors[0].default_url, receiver);
  assert.match(body.timestamp, /^[0-9]+$/);
  assert.equal(body.sign, createHmac('sha256', `${body.timestamp}\n${signingSecret}`).digest('base64'));
});

test('monitor test-notify routes only to enabled subscriptions and never retries matched failures via legacy', async t => {
  const { receiver, receipts } = await cardReceiver(t);
  const legacy = { active: false, send: () => { legacy.calls++; return { sent: true }; }, calls: 0 };
  const app = await portal(t, { publicOrigin: receiver, extraNotifier: legacy });
  const monitors = '/api/actions/monitors';
  const { monitor } = await app.json(monitors, { method: 'POST', status: 201,
    body: { name: 'Example', url: receiver, paused: true, intervalSec: 120 } });
  const send = (route = 'test-notify') => app.json(`${monitors}/${monitor.id}/${route}`, { method: 'POST' });
  const add = (id, subscription) => app.json(channels, { method: 'POST', status: 201,
    body: { id, name: id, type: 'feishu', url: `${receiver}/${id}`, events: [], ...subscription } });
  await add('disabled', { enabled: false });
  await add('other', { serviceEvents: { other: ['down'] } });
  assert.match((await send()).detail, /通知模块未启用/);
  await app.json('/api/portal/config', { method: 'PATCH', body: { modules: { notifications: true } } });
  const empty = await send();
  assert.deepEqual([empty.ok, empty.sent, empty.matched, empty.results], [false, false, 0, []]);
  assert.match(empty.detail, /尚未绑定已启用的告警通知渠道/);
  legacy.active = true;
  assert.equal((await send('test-alert')).sent, true);
  assert.equal(legacy.calls, 1);
  await add('reject', { serviceIds: ['*'] });
  const rejected = await send();
  assert.deepEqual([rejected.ok, rejected.sent, rejected.matched], [false, false, 1]);
  assert.match(rejected.detail, /19024/);
  assert.equal(legacy.calls, 1);
  await app.json(`${channels}/reject`, { method: 'DELETE' });
  receipts.length = 0;
  await add('all', { serviceIds: ['*'] });
  await add('specific', { serviceEvents: { [monitor.id]: ['recovery'] } });
  const result = await send();
  assert.deepEqual([result.ok, result.sent, result.matched, result.detail], [true, true, 2, '测试通知已发送']);
  assert.equal(legacy.calls, 1);
  assert.deepEqual(receipts.map(r => r.path).sort(), ['/all', '/specific']);
  for (const { body } of receipts) {
    assert.equal(body.msg_type, 'interactive');
    assert.equal(body.card.schema, '2.0');
    const elements = body.card.body.elements;
    assert.match(JSON.stringify(elements.find(e => e.tag === 'column_set')), /120 秒/);
    assert.deepEqual(elements.find(e => e.tag === 'table').rows,
      [{ svc: monitor.name, node: [monitor.host, monitor.group].filter(Boolean).join(' / '), id: monitor.id, state: '主动触发的服务通知测试' }]);
    assert.equal(elements.findLast(e => e.tag === 'column_set').columns[0].elements[0].behaviors[0].default_url, receiver);
  }
});

test('Web responses and iterable bodies return provider codes without echoing their messages', async t => {
  setEnv(t, 'PORTAL_ALLOW_LOOPBACK_WEBHOOK', '1');
  const receiver = await fixtureServer(t, (req, res) => {
    req.resume();
    const code = req.url === '/telegram' ? { ok: false, error_code: 403 } : { errcode: 40001 };
    res.end(JSON.stringify({ ...code, msg: 'fixture-secret' }));
  });
  const store = createChannelStore({ dir: await tempDir(t) });
  for (const type of ['wecom', 'dingtalk', 'telegram']) {
    const config = type === 'telegram' ? { chatId: '1', botToken: 'fixture-secret' } : { url: receiver };
    await store.create({ id: type, name: type, type, config });
    const notifier = createChannelNotifier(store, { fetchImpl: async (_, options) => {
      const response = await fetch(`${receiver}/${type}`, options);
      return type === 'wecom' ? { ok: response.ok, status: response.status, body: response.body } : response;
    } });
    const result = await notifier.testChannel(type);
    assert.equal(result.ok, false);
    assert.match(result.detail, type === 'telegram' ? /403/ : /40001/);
    assert.doesNotMatch(result.detail, /fixture-secret|https?:/);
  }
});

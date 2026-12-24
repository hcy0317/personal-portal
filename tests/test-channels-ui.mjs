import assert from 'node:assert/strict';
import test from 'node:test';
import { browserVm } from './support/browser-vm.mjs';
import { eventually, fixtureServer, portal, setEnv } from './support/fixture.mjs';

async function openMonitorSettings(app, t) {
  const res = await fetch(`${app.origin}/`);
  assert.equal(res.status, 200);
  const html = await res.text();
  const browser = browserVm(app.origin, html);
  t.after(() => browser.close());
  await browser.boot();
  await browser.globals.PortalConfig.ready;
  await eventually(() => browser.feeds.some(feed => feed.hello), Boolean, 'SSE hello');
  await browser.settle();
  browser.globals.PortalSettings.closeOnboarding(false);
  browser.globals.PortalSettings.open('monitor');
  await browser.settle();
  return browser;
}

test('Feishu channel editor renders generic keyword field and clearing sends empty string', { timeout: 15000 }, async t => {
  setEnv(t, 'PORTAL_ALLOW_LOOPBACK_WEBHOOK', '1');
  const receiver = await fixtureServer(t, (_, res) => { res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify({ code: 0 })); });
  const app = await portal(t, { useDataEnv: true });
  const browser = await openMonitorSettings(app, t);
  const { document } = browser;
  const host = document.getElementById('portal-settings-host');

  host.querySelector('[data-ps-action=new-channel]').click();
  await browser.settle();
  const typeSel = document.getElementById('ps-ch-type');
  typeSel.value = 'feishu';
  typeSel.dispatch('change');
  await browser.settle();

  const kwInput = document.getElementById('ps-ch-keyword');
  assert.ok(kwInput, 'Feishu channel editor must render #ps-ch-keyword');
  assert.match(host.innerHTML, /安全关键词/);
  assert.ok(!host.innerHTML.includes('钉钉安全关键词'), 'keyword placeholder should be generic, not DingTalk-only');

  document.getElementById('ps-ch-name').value = 'Feishu Alert';
  document.getElementById('ps-ch-url').value = `${receiver}/hook`;
  kwInput.value = 'OpsKeyword';
  host.querySelector('[data-ps-action=save-channel]').click();
  await browser.settle();

  let list = await app.json('/portal/channels');
  assert.equal(list.items.length, 1);
  assert.equal(list.items[0].type, 'feishu');
  assert.equal(list.items[0].config.keyword, 'OpsKeyword');

  // Re-open editor, verify pre-filled keyword, clear it, and verify empty string clears backend value
  host.querySelector(`[data-ps-ch-edit="${list.items[0].id}"]`).click();
  await browser.settle();
  const editKw = document.getElementById('ps-ch-keyword');
  assert.equal(editKw.value, 'OpsKeyword');
  editKw.value = '';
  host.querySelector('[data-ps-action=save-channel]').click();
  await browser.settle();

  list = await app.json('/portal/channels');
  assert.equal(list.items[0].config.keyword, '');
  assert.deepEqual(browser.errors, []);
});

test('serviceIds: [] never displays as global, lastDelivery renders fail/ok badges safely without XSS', { timeout: 15000 }, async t => {
  setEnv(t, 'PORTAL_ALLOW_LOOPBACK_WEBHOOK', '1');
  const feishuFail = await fixtureServer(t, (_, res) => {
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ code: 19024, msg: 'Key Words Not Match' }));
  });
  const webhookOk = await fixtureServer(t, (_, res) => { res.writeHead(204).end(); });
  const app = await portal(t, {
    useDataEnv: true,
    systemTopics: [{ id: 'backup-job', name: '备份任务', group: '备份与归档', desc: '加密备份任务状态', events: ['alert', 'recovery'] }]
  });
  const chFail = (await app.json('/portal/channels', {
    method: 'POST', status: 201,
    body: { name: 'Feishu SysOnly', type: 'feishu', url: `${feishuFail}/f`, serviceIds: [], systemTopics: ['backup-job'], systemEvents: { 'backup-job': ['alert'] } }
  })).channel;
  const chOk = (await app.json('/portal/channels', {
    method: 'POST', status: 201,
    body: { name: 'Webhook AllSys', type: 'webhook', url: `${webhookOk}/w`, serviceIds: [], systemTopics: ['*'], systemGlobalEvents: ['alert', 'summary'] }
  })).channel;
  await app.json(`/portal/channels/${chFail.id}/test`, { method: 'POST', body: {} });
  await app.json(`/portal/channels/${chOk.id}/test`, { method: 'POST', body: {} });

  const browser = await openMonitorSettings(app, t);
  const { document } = browser;
  const host = document.getElementById('portal-settings-host');
  const html = host.innerHTML;

  assert.match(html, /0 项服务（未订阅服务卡片）/);
  assert.ok(!html.includes('全部监控项 (*)'), 'serviceIds: [] must never display as global monitor wildcard');
  assert.match(html, /1 项系统通知 \(告警 1\)/);
  assert.match(html, /全部系统通知 \(\*\) \(告警 \/ 摘要\)/);
  assert.ok(!html.includes('异常告警') && !html.includes('恢复通知') && !html.includes('正常摘要'), 'channel list must use unified 告警 / 恢复 / 摘要 copy');
  assert.match(html, /ps-ch-delivery is-fail/);
  assert.match(html, /最近投递失败：飞书错误 19024：关键词不匹配/);
  assert.match(html, /ps-ch-delivery is-ok/);
  assert.match(html, /最近投递正常/);

  // Verify XSS escaping if a delivery error detail contains HTML markup
  const origFetch = browser.globals.fetch;
  browser.globals.fetch = async (input, opts) => {
    const url = new URL(input, app.origin);
    if (url.pathname.endsWith('/test')) {
      return new Response(JSON.stringify({ ok: true, delivery: { ok: false, statusCode: 400, detail: '<img src=x onerror=alert(1)>', at: new Date().toISOString() } }),
        { status: 200, headers: { 'Content-Type': 'application/json' } });
    }
    return origFetch(input, opts);
  };
  host.querySelector(`[data-ps-ch-test="${chOk.id}"]`).click();
  await browser.settle();
  assert.ok(!host.innerHTML.includes('<img src=x'), 'raw HTML tag must never be injected into lastDelivery banner');
  assert.ok(host.innerHTML.includes('&lt;img src=x onerror=alert(1)&gt;'), 'XSS payload must be HTML-escaped');

  // Opening editor for serviceIds: [] channel must stay in per-card mode (not global)
  host.querySelector(`[data-ps-ch-edit="${chFail.id}"]`).click();
  await browser.settle();
  assert.equal(document.getElementById('ps-ch-sub-all').checked, false);
  assert.deepEqual(browser.errors, []);
});

test('systemTopics section supports grouping, supported-event pills, batch buttons, system-only save, and global mode', { timeout: 15000 }, async t => {
  setEnv(t, 'PORTAL_ALLOW_LOOPBACK_WEBHOOK', '1');
  const receiver = await fixtureServer(t, (_, res) => { res.writeHead(204).end(); });
  const topics = [
    { id: 'backup-job', name: '加密备份任务', group: '备份与归档', desc: '定时加密备份执行结果', events: ['alert', 'recovery', 'summary'] },
    { id: 'snapshot-verify', name: '恢复抽检校验', group: '备份与归档', desc: '周期恢复校验状态', events: ['alert', 'recovery'] },
    { id: 'daily-digest', name: '每日巡检摘要', group: '巡检报告', desc: '每日健康汇总', events: ['summary'] }
  ];
  const app = await portal(t, { useDataEnv: true, systemTopics: topics });
  const browser = await openMonitorSettings(app, t);
  const { document } = browser;
  const host = document.getElementById('portal-settings-host');

  host.querySelector('[data-ps-action=new-channel]').click();
  await browser.settle();
  assert.ok(host.querySelector('[data-ps-sys-section="1"]'), 'system topics section must render when catalog is non-empty');
  assert.match(host.innerHTML, /系统运维通知（非服务卡片）/);
  assert.match(host.innerHTML, /备份与归档/);
  assert.match(host.innerHTML, /巡检报告/);
  assert.match(host.innerHTML, /定时加密备份执行结果/);

  // Verify unified event copy: service cards use 宕机 / 恢复 / 周期重发, system section uses 告警 / 恢复 / 摘要
  const editorHtml = host.innerHTML;
  const eventTitles = [...editorHtml.matchAll(/<span class="ps-event-title">([^<]+)<\/span>/g)].map(m => m[1]);
  assert.deepEqual(eventTitles, ['宕机', '恢复', '周期重发']);
  assert.match(editorHtml, /data-ps-sys-topic="backup-job" data-ps-sys-ev="alert"[^>]*>🔴 告警<\/button>/);
  assert.match(editorHtml, /data-ps-sys-topic="backup-job" data-ps-sys-ev="recovery"[^>]*>🟢 恢复<\/button>/);
  assert.match(editorHtml, /data-ps-sys-topic="backup-job" data-ps-sys-ev="summary"[^>]*>📋 摘要<\/button>/);
  assert.match(editorHtml, /data-ps-ch-sys-preset="alert-only">仅告警<\/button>/);
  assert.match(editorHtml, /data-ps-sys-scope-summary="1">已订阅 0 项 · 告警 0 \/ 恢复 0 \/ 摘要 0<\/div>/);
  for (const legacy of ['恢复通知', '异常告警', '正常摘要', '仅选全部告警']) {
    assert.ok(!editorHtml.includes(legacy), `editor HTML must not contain legacy copy: ${legacy}`);
  }
  const backupPillEls = host.querySelectorAll('[data-ps-sys-topic="backup-job"][data-ps-sys-ev]');

  // Each topic only renders pills for its supported events
  const backupPills = backupPillEls.map(el => el.getAttribute('data-ps-sys-ev'));
  const verifyPills = host.querySelectorAll('[data-ps-sys-topic="snapshot-verify"][data-ps-sys-ev]').map(el => el.getAttribute('data-ps-sys-ev'));
  const digestPills = host.querySelectorAll('[data-ps-sys-topic="daily-digest"][data-ps-sys-ev]').map(el => el.getAttribute('data-ps-sys-ev'));
  assert.deepEqual(backupPills, ['alert', 'recovery', 'summary']);
  assert.deepEqual(verifyPills, ['alert', 'recovery']);
  assert.deepEqual(digestPills, ['summary']);

  // Switch service cards to custom mode (0 service cards subscribed) so we test system-only save
  document.getElementById('ps-ch-name').value = 'Ops System Channel';
  document.getElementById('ps-ch-url').value = `${receiver}/sys`;
  host.querySelector('[data-ps-ch-scope-mode=custom]').click();
  await browser.settle();

  // Test batch button: Alerts Only
  host.querySelector('[data-ps-ch-sys-preset=alert-only]').click();
  assert.equal(host.querySelector('[data-ps-sys-scope-summary]').textContent.trim(), '已订阅 2 项 · 告警 2 / 恢复 0 / 摘要 0');
  assert.equal(host.querySelector('[data-ps-sys-topic="backup-job"][data-ps-sys-ev=alert]').getAttribute('aria-pressed'), 'true');
  assert.equal(host.querySelector('[data-ps-sys-topic="backup-job"][data-ps-sys-ev=recovery]').getAttribute('aria-pressed'), 'false');
  assert.equal(host.querySelector('[data-ps-sys-topic="snapshot-verify"][data-ps-sys-ev=alert]').getAttribute('aria-pressed'), 'true');
  assert.equal(host.querySelector('[data-ps-sys-topic="daily-digest"][data-ps-sys-ev=summary]').getAttribute('aria-pressed'), 'false');

  // Test batch button: Select All, then Clear Group on 备份与归档, then toggle backup-job alert pill
  host.querySelector('[data-ps-ch-sys-preset=all]').click();
  assert.equal(host.querySelector('[data-ps-sys-topic="daily-digest"][data-ps-sys-ev=summary]').getAttribute('aria-pressed'), 'true');
  host.querySelector('[data-ps-ch-sys-group="备份与归档"][data-ps-ch-sys-group-mode=clear]').click();
  assert.equal(host.querySelector('[data-ps-sys-topic="backup-job"][data-ps-sys-ev=alert]').getAttribute('aria-pressed'), 'false');
  assert.equal(host.querySelector('[data-ps-sys-topic="daily-digest"][data-ps-sys-ev=summary]').getAttribute('aria-pressed'), 'true');
  host.querySelector('[data-ps-sys-topic="backup-job"][data-ps-sys-ev=alert]').click();

  // Save with 0 service cards + 2 system topics
  host.querySelector('[data-ps-action=save-channel]').click();
  await browser.settle();
  let saved = (await app.json('/portal/channels')).items[0];
  assert.deepEqual(saved.serviceIds, []);
  assert.deepEqual(saved.serviceEvents, {});
  assert.deepEqual(saved.systemEvents, { 'daily-digest': ['summary'], 'backup-job': ['alert'] });
  assert.deepEqual([...saved.systemTopics].sort(), ['backup-job', 'daily-digest']);

  // Edit and switch to Global System Topics (*) with alert + recovery + summary
  host.querySelector(`[data-ps-ch-edit="${saved.id}"]`).click();
  await browser.settle();
  host.querySelector('[data-ps-ch-sys-mode=all]').click();
  await browser.settle();
  const globalModeHtml = host.innerHTML;
  const sysGlobalTitles = [...globalModeHtml.matchAll(/<span class="ps-event-title">([^<]+)<\/span>/g)].map(m => m[1]);
  assert.deepEqual(sysGlobalTitles, ['告警', '恢复', '摘要']);
  for (const legacy of ['恢复通知', '异常告警', '正常摘要', '仅选全部告警']) {
    assert.ok(!globalModeHtml.includes(legacy), `global system mode HTML must not contain legacy copy: ${legacy}`);
  }
  const summaryCb = host.querySelector('[data-ps-ch-sys-global-ev=summary]');
  summaryCb.checked = true;
  summaryCb.dispatch('change');
  host.querySelector('[data-ps-action=save-channel]').click();
  await browser.settle();
  assert.match(host.innerHTML, /全部系统通知 \(\*\) \(告警 \/ 恢复 \/ 摘要\)/);
  saved = (await app.json('/portal/channels')).items[0];
  assert.deepEqual(saved.systemTopics, ['*']);
  assert.deepEqual(saved.systemGlobalEvents, ['alert', 'recovery', 'summary']);
  assert.deepEqual(saved.systemEvents, {});

  // Edit again: enable global service cards, switch system topics to custom and Clear all -> sends systemEvents: {}, systemTopics: []
  host.querySelector(`[data-ps-ch-edit="${saved.id}"]`).click();
  await browser.settle();
  host.querySelector('[data-ps-ch-scope-mode=all]').click();
  await browser.settle();
  host.querySelector('[data-ps-ch-sys-mode=custom]').click();
  await browser.settle();
  host.querySelector('[data-ps-ch-sys-clear]').click();
  host.querySelector('[data-ps-action=save-channel]').click();
  await browser.settle();
  saved = (await app.json('/portal/channels')).items[0];
  assert.deepEqual(saved.serviceIds, ['*']);
  assert.deepEqual(saved.systemTopics, []);
  assert.deepEqual(saved.systemEvents, {});
  assert.deepEqual(browser.errors, []);
});

test('starter mode hides empty systemTopics section and preserves existing channel systemTopics on edit', { timeout: 15000 }, async t => {
  setEnv(t, 'PORTAL_ALLOW_LOOPBACK_WEBHOOK', '1');
  const receiver = await fixtureServer(t, (_, res) => { res.writeHead(204).end(); });
  const app = await portal(t, { useDataEnv: true });
  const ch = (await app.json('/portal/channels', {
    method: 'POST', status: 201,
    body: { name: 'Legacy Kept', type: 'webhook', url: `${receiver}/keep`, serviceIds: ['*'], systemTopics: ['*'], systemGlobalEvents: ['alert', 'summary'] }
  })).channel;

  const browser = await openMonitorSettings(app, t);
  const { document } = browser;
  const host = document.getElementById('portal-settings-host');
  host.querySelector(`[data-ps-ch-edit="${ch.id}"]`).click();
  await browser.settle();
  assert.equal(host.querySelector('[data-ps-sys-section]'), null, 'starter mode should not render empty systemTopics section');
  document.getElementById('ps-ch-name').value = 'Legacy Renamed';
  host.querySelector('[data-ps-action=save-channel]').click();
  await browser.settle();

  const updated = (await app.json('/portal/channels')).items[0];
  assert.equal(updated.name, 'Legacy Renamed');
  assert.deepEqual(updated.systemTopics, ['*']);
  assert.deepEqual(updated.systemGlobalEvents, ['alert', 'summary']);
  assert.deepEqual(browser.errors, []);
});

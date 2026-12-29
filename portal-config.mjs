import { readFileSync } from 'node:fs';
import { readFile, rm } from 'node:fs/promises';
import { iconBackground, validLink, persist, readPrefs, replacePrefs, update } from './card-prefs.mjs';
import { isValidProfile, registerRuntimeProfile, resolvePortalRuntime, checkMutationCsrf } from './portal-runtime.mjs';
import { supportedTypes, sanitizeChannels, normalizeSystemTopics } from './portal-channels.mjs';
import { target } from './monitor-engine.mjs';
import { validMemory } from './portal-integrations.mjs';
import { normalizeSshHost } from './telemetry-collector.mjs';

const modules = ['liveProbes','telemetry','backupMatrix','controlPlaneViews','opsConsole','tailnetLock','hindsightModels',
  'collabSites','notifications','customMonitors','cardDragReorder'];
const flags = names => Object.fromEntries(modules.map(k => [k, !['tailnetLock','hindsightModels'].includes(k) && names.includes(k)]));
const basic = ['cardDragReorder'];
const home = [...basic,'liveProbes','telemetry','notifications','customMonitors'];
export const PRESETS = [
  ['starter', '默认门户', '服务与书签', '🧭', basic, { defaultMode: 'portal', showHero: true }],
  ['minimal-nav', '极简导航', '仅书签与分组', '🧭', basic, { defaultMode: 'portal', showHero: false }],
  ['homelab-monitor', '家庭实验室', '主机遥测与服务监控', '🏠', home, { defaultMode: 'portal', showHero: true }],
  ['full-ops', '完整运维', '启用全部运维模块', '🛠️', modules, { defaultMode: 'ops', showHero: true }],
].map(([id, name, desc, badge, enabled, defaultSitePatch]) => ({ id, name, desc, badge, modules: flags(enabled), defaultSitePatch }));

const factories = new Map();
export function registerProfile(name, factory, { reservedCategoryIds = [] } = {}) {
  if (typeof factory !== 'function') throw TypeError('Invalid profile factory');
  registerRuntimeProfile(name);
  factories.set(name, { factory, reservedCategoryIds: [...reservedCategoryIds] });
}

export function registerPreset(preset) {
  const index = PRESETS.findIndex(p => p.id === preset.id);
  if (index < 0) PRESETS.push(preset); else PRESETS[index] = preset;
}

export function createDefaultConfig(profile = 'starter', ctx = {}) {
  const groups = [['services','服务','🧩'],['homelab','家庭实验室','🏠'],['bookmarks','书签','⭐']];
  const config = { version: 1, profile, updatedAt: null,
    site: { title: 'Personal Portal', shortTitle: 'Portal', subtitle: '我的服务与书签', networkBadge: '', logoEmoji: '🧭',
      logoUrl: '', faviconUrl: '/favicon.svg', theme: 'dark', accentColor: '#38BDF8', density: 'comfortable', gridColumns: 'auto',
      defaultMode: 'portal', defaultView: 'services', showHero: true, showSearch: true, locale: 'auto' },
    modules: flags(basic), systemTopics: [],
    groups: groups.map(([id, label, icon, subtitle = ''], order) => ({ id, label, icon, subtitle, order, builtin: false, hidden: false })),
    cards: { hideAllBuiltins: true, hiddenBuiltins: [], builtinOverrides: {}, bookmarks: [
      { id: 'example', hidden: false, group: 'services', name: 'Example', desc: '示例站点', url: 'https://example.com/', icon: 'emoji:🌐', iconBg: '#2563eb' },
      { id: 'docs', hidden: false, group: 'bookmarks', name: 'MDN', desc: 'Web 文档', url: 'https://developer.mozilla.org/', icon: 'emoji:📚', iconBg: '#0f766e' }
    ] },
    opsConsole: { hideAllBuiltins: true, pinnedIds: [], hiddenBuiltinIds: [], builtinOverrides: {}, customCommands: [],
      categories: [['system','系统维护','⚙️'],['containers','容器与服务','📦'],['shortcuts','常用脚本','⚡']]
        .map(([id, label, icon], order) => ({ id, label, icon, order, hidden: false })) },
    telemetry: { enabled: false, intervalSec: 5, windowMinutes: 15, hosts: [{ id: 'local', label: 'Local', type: 'local', enabled: true, gpu: 'auto' }] },
    collab: { enabled: false, mode: 'disabled', filePath: '', inlineSites: '', excludeDomains: [] },
    integrations: {
      beszel: { enabled: false, url: '' },
      docker: { enabled: false, apiUrl: 'http://127.0.0.1:23750', dozzleUrl: '', limitsMode: 'config', limitsFile: '', limits: [] },
      backup: { enabled: false, mode: 'disabled', summaryFilePath: '', statusUrl: '', maxAgeHours: 26, targets: [] },
      tailscale: { tailnetName: '', tailnetLockEnabled: false },
      tasks: { enabled: false, prefixes: [] },
      hindsight: { enabled: false, apiUrl: 'http://127.0.0.1:8888', configDir: '', containerName: 'hindsight' },
    },
    notifications: { channels: [] }, onboarding: { completed: false, dismissed: false }, extensions: [] };
  return factories.get(profile)?.factory(config, { ...ctx, profile }) ?? config;
}

function check(ok, message = '无效的门户配置', statusCode = 400) {
  if (!ok) throw Object.assign(Error(message), { statusCode });
}
const object = x => !!x && typeof x === 'object' && Object.getPrototypeOf(x) === Object.prototype;
const forbidden = ['__proto__','prototype','constructor'];
function safe(x, depth = 0) {
  check(depth < 24);
  if (x && typeof x === 'object') {
    check(Array.isArray(x) || object(x));
    for (const [key, val] of Object.entries(x)) { check(!forbidden.includes(key)); safe(val, depth + 1); }
  }
}
function merge(a, b) {
  const out = { ...a };
  for (const [key, val] of Object.entries(b)) out[key] = object(val) && object(a[key]) ? merge(a[key], val) : val;
  return out;
}
function mergeConfig(base, patch) {
  const next = merge(base, patch);
  for (const section of ['cards', 'opsConsole']) {
    for (const [key, value] of Object.entries(patch[section]?.builtinOverrides ?? {})) {
      if (value === null) delete next[section].builtinOverrides[key];
    }
  }
  return next;
}
function fields(x, keys) { check(object(x) && Object.keys(x).every(k => keys.includes(k))); }
function text(x, max = 160, required = false) {
  check(typeof x === 'string' && x.length <= max && !/\p{Cc}/u.test(x) && (!required || x.trim()));
}
function id(x) { check(typeof x === 'string' && /^[a-zA-Z0-9._:@-]{1,80}$/.test(x) && !Object.hasOwn(Object.prototype, x) && !forbidden.includes(x)); }
function bool(x) { check(typeof x === 'boolean'); }
function list(x, max, ids = false) {
  check(Array.isArray(x) && x.length <= max);
  if (ids) { check(x.every(object) && new Set(x.map(y => y.id)).size === x.length); x.forEach(y => id(y.id)); }
}
function url(x) {
  text(x, 2048, true); check(/^https?:\/\//i.test(x) && !/[\s\\]/.test(x) && URL.canParse(x));
  const parsed = new URL(x); check(!parsed.username && !parsed.password);
}
function endpoint(value, relative = false) {
  text(value, 2048, true);
  if (relative && value.startsWith('/')) {
    check(/^\/(?!\/)[^\s\\<>?#]*$/.test(value) && !/(?:\.\.|%2[ef]|%5c|%25)/i.test(value));
  } else {
    url(value); target(value);
    check(!/[?#]/.test(value), '接入地址不能包含查询参数或片段');
  }
}
function localPath(value) {
  text(value, 1024);
  check(!/^[\\/]{2}/.test(value), '仅支持本地路径');
}
function validateIntegrations(settings, defaults) {
  fields(settings, Object.keys(defaults));
  for (const [key, value] of Object.entries(settings)) {
    fields(value, Object.keys(defaults[key]));
    if (key !== 'tailscale') bool(value.enabled);
  }
  const { beszel, docker, backup, tailscale, tasks, hindsight } = settings;
  for (const value of [beszel.url, docker.dozzleUrl]) if (value !== '') endpoint(value, true);
  endpoint(docker.apiUrl); endpoint(hindsight.apiUrl);
  localPath(hindsight.configDir); localPath(docker.limitsFile); localPath(backup.summaryFilePath);
  text(hindsight.containerName, 128, true); check(/^[a-zA-Z0-9][a-zA-Z0-9_.-]*$/.test(hindsight.containerName));
  check(['auto','config','file','disabled'].includes(docker.limitsMode));
  list(docker.limits, 100, true);
  for (const rule of docker.limits) {
    fields(rule, ['id','name','matchType','memory','memswap','cpus','enabled']);
    text(rule.name, 120, true); bool(rule.enabled);
    check(['exact','regex'].includes(rule.matchType));
    if (rule.matchType === 'regex') {
      check(!/\)[+*{]|\\[1-9]/.test(rule.name), '不支持重复组或反向引用');
      try { new RegExp(rule.name); } catch { check(false, '容器匹配正则无效'); }
    }
    check(validMemory(rule.memory), '无效内存限额');
    if (rule.memswap) check(rule.memswap === '-1' || validMemory(rule.memswap));
    text(rule.memswap, 32); text(rule.cpus, 20);
    check(!rule.cpus || /^[0-9]+(?:[.][0-9]+)?$/.test(rule.cpus));
  }
  check(['disabled','file','url'].includes(backup.mode));
  if (backup.statusUrl !== '' || backup.mode === 'url') { url(backup.statusUrl); target(backup.statusUrl); }
  const hours = x => check(Number.isFinite(x) && x >= 1 && x <= 720);
  hours(backup.maxAgeHours); list(backup.targets, 20, true);
  for (const row of backup.targets) {
    fields(row, ['id','label','key','warnHours','enabled']); bool(row.enabled);
    id(row.key); check(/^[a-zA-Z0-9_.-]+$/.test(row.key)); text(row.label, 80, true); hours(row.warnHours);
  }
  bool(tailscale.tailnetLockEnabled); text(tailscale.tailnetName, 253);
  check(/^[a-zA-Z0-9.-]*$/.test(tailscale.tailnetName));
  list(tasks.prefixes, 20); tasks.prefixes.forEach(x => { text(x, 40); check(/^[a-zA-Z0-9_-]+$/.test(x)); });
}

const choices = { theme: ['dark','light','system'], density: ['compact','comfortable','spacious'], gridColumns: ['auto',2,3,4],
  defaultMode: ['portal','ops'], defaultView: ['services','console'], locale: ['auto','zh-CN','en-US'] };
const customId = /^custom:[a-z0-9][a-z0-9_-]{0,47}$/;
function validateOpsConsole(ops, defaults, reserved) {
  fields(ops, Object.keys(defaults));
  bool(ops.hideAllBuiltins);
  list(ops.categories, 24, true);
  check(ops.categories.length, '至少保留一个指令分类');
  const categories = new Set(ops.categories.map(c => c.id));
  const category = key => check(categories.has(key), '无效指令分类');
  for (const c of ops.categories) {
    fields(c, ['id','label','icon','order','hidden']);
    check(/^[a-z0-9][a-z0-9_-]{0,31}$/.test(c.id) && !reserved.has(c.id), '无效分类 ID');
    text(c.label, 32, true); text(c.icon, 16); check(Number.isFinite(c.order)); bool(c.hidden);
  }
  function builtin(key) { id(key); check(/^[a-z0-9][a-z0-9_-]*$/.test(key), '无效内置指令 ID'); }
  list(ops.hiddenBuiltinIds, 100); ops.hiddenBuiltinIds.forEach(builtin);
  check(object(ops.builtinOverrides) && Object.keys(ops.builtinOverrides).length <= 100);
  for (const [key, item] of Object.entries(ops.builtinOverrides)) {
    builtin(key); fields(item, ['title','desc','cat','confirm','order']);
    if ('title' in item) text(item.title, 60, true);
    if ('desc' in item) text(item.desc, 160);
    if ('cat' in item) category(item.cat);
    if ('confirm' in item) bool(item.confirm);
    if ('order' in item) check(Number.isFinite(item.order));
  }
  list(ops.customCommands, 100, true);
  for (const cmd of ops.customCommands) {
    check(customId.test(cmd.id), '无效自定义指令 ID'); category(cmd.cat);
    const common = ['id','cat','title','desc','kind','confirm','timeoutSec'];
    text(cmd.title, 60, true);
    if (!('desc' in cmd)) cmd.desc = '';
    if (!('confirm' in cmd)) cmd.confirm = false;
    if (!('timeoutSec' in cmd)) cmd.timeoutSec = 60;
    text(cmd.desc, 200); bool(cmd.confirm);
    check(Number.isInteger(cmd.timeoutSec) && cmd.timeoutSec >= 5 && cmd.timeoutSec <= 300, '超时时间应为 5–300 秒');
    if (cmd.kind === 'http') {
      fields(cmd, [...common,'method','url','headers','body']);
      url(cmd.url); target(cmd.url, 'http');
      if (!('method' in cmd)) cmd.method = 'POST';
      check(['GET','POST','PUT','DELETE'].includes(cmd.method));
      if ('body' in cmd) check(typeof cmd.body === 'string' && Buffer.byteLength(cmd.body) <= 8192 && !(cmd.method === 'GET' && cmd.body));
      if ('headers' in cmd) {
        check(object(cmd.headers) && Object.keys(cmd.headers).length <= 8);
        const names = new Set();
        for (const [key, value] of Object.entries(cmd.headers)) {
          check(/^[a-z0-9!#$%&'*+.^_`|~-]{1,128}$/i.test(key) && !names.has(key.toLowerCase()) &&
            !/^(host|cookie|content-length|connection|transfer-encoding|upgrade|expect|proxy-.*)$/i.test(key), '无效 HTTP 请求头');
          names.add(key.toLowerCase()); text(value, 8192); check(!/[^\x20-\xff]/.test(value));
        }
      }
    } else {
      check(cmd.kind === 'shell'); fields(cmd, [...common,'command','cwd','shell']);
      check(typeof cmd.command === 'string' && cmd.command.trim() && cmd.command.length <= 1000 && !cmd.command.includes('\0'), '无效 Shell 命令');
      if ('cwd' in cmd) text(cmd.cwd, 260);
      if (!('shell' in cmd)) cmd.shell = 'auto';
      check(['auto','pwsh','sh'].includes(cmd.shell));
    }
  }
  list(ops.pinnedIds, 24);
  for (const key of ops.pinnedIds) if (!ops.customCommands.some(cmd => cmd.id === key)) builtin(key);
  for (const ids of [ops.pinnedIds, ops.hiddenBuiltinIds]) check(new Set(ids).size === ids.length);
}

function redactCommandHeaders(commands, previous = null) {
  for (const cmd of commands) {
    if (cmd.kind !== 'http' || !cmd.headers) continue;
    const old = previous?.find(c => c.id === cmd.id && c.url === cmd.url && c.kind === 'http');
    for (const key of Object.keys(cmd.headers)) {
      if (!previous) cmd.headers[key] = '[REDACTED]';
      else if (cmd.headers[key] === '[REDACTED]') {
        const prior = Object.keys(old?.headers ?? {}).find(k => k.toLowerCase() === key.toLowerCase());
        if (prior) cmd.headers[key] = old.headers[prior];
        else delete cmd.headers[key];
      }
    }
  }
}

// Only persisted configs and imported bundles may use legacy locale codes.
function migrateLocale(config) {
  if (!object(config) || (config.site !== undefined && !object(config.site))) return config;
  const { locale = 'auto' } = config.site ?? {};
  const normalized = locale === 'en' ? 'en-US' : locale === 'zh' ? 'zh-CN' : locale;
  return { ...config, site: { ...config.site, locale: normalized } };
}

export function mergeSystemTopics(configured, defaults) {
  const topics = normalizeSystemTopics(configured);
  const ids = new Set(topics.map(topic => topic.id));
  for (const topic of normalizeSystemTopics(defaults)) {
    if (!ids.has(topic.id)) topics.push(topic);
  }
  check(topics.length <= 100);
  return topics;
}

export function validatePortalConfig(input, ctx = {}) {
  safe(input); check(object(input) && isValidProfile(input.profile) && input.version === 1);
  const defaults = createDefaultConfig(input.profile, ctx);
  fields(input, Object.keys(defaults));
  const c = merge(defaults, structuredClone(input));
  c.systemTopics = mergeSystemTopics(input.systemTopics, defaults.systemTopics);
  const reserved = new Set(['all', ...(ctx.reservedCategoryIds ?? []), ...(factories.get(input.profile)?.reservedCategoryIds ?? [])]);
  validateOpsConsole(c.opsConsole, defaults.opsConsole, reserved);
  validateIntegrations(c.integrations, defaults.integrations);
  const { site, cards, telemetry, collab } = c;
  check(c.updatedAt === null || typeof c.updatedAt === 'string' && Number.isFinite(Date.parse(c.updatedAt)));
  for (const k of ['site','cards','modules','telemetry','collab','notifications','onboarding']) fields(c[k], Object.keys(defaults[k]));
  for (const [k, allowed] of Object.entries(choices)) check(allowed.includes(site[k]), `无效 site.${k}，可选值：${allowed.join('、')}`);
  for (const key of ['title','shortTitle','subtitle','networkBadge','logoEmoji']) text(site[key], 200, key === 'title');
  for (const x of [site.logoUrl, site.faviconUrl]) if (x !== '') {
    text(x, 2048, true);
    if (x.startsWith('/')) check(/^\/(?!\/)[^\s\\<>]+$/.test(x) && !x.includes('..'));
    else url(x);
  }
  check(typeof site.accentColor === 'string' && /^#[a-f\d]{6}$/i.test(site.accentColor));
  [site.showHero, site.showSearch, cards.hideAllBuiltins, ...Object.values(c.modules), ...Object.values(c.onboarding)].forEach(bool);
  list(c.groups, 32, true);
  check(c.groups.length > 0, '至少保留一个分组');
  for (const g of c.groups) {
    fields(g, ['id','label','subtitle','icon','order','builtin','hidden']);
    text(g.label, 80, true); text(g.subtitle); text(g.icon); check(Number.isSafeInteger(g.order)); bool(g.builtin); bool(g.hidden);
  }
  const group = x => check(c.groups.some(g => g.id === x), '无效分组');
  list(cards.hiddenBuiltins, 300); cards.hiddenBuiltins.forEach(id);
  list(cards.bookmarks, 200, true); check(object(cards.builtinOverrides));
  const common = ['name','desc','group','url','icon','iconBg'];
  for (const [key, card] of Object.entries(cards.builtinOverrides)) {
    id(key); fields(card, [...common,'hidden']); if ('hidden' in card) bool(card.hidden);
  }
  for (const b of cards.bookmarks) {
    fields(b, [...common,'id','tags','badge','openInNewTab','hidden']);
    if ('hidden' in b) bool(b.hidden); else b.hidden = false;
    text(b.name, 100, true); group(b.group); url(b.url);
    if ('badge' in b) text(b.badge, 50);
    if ('tags' in b) { list(b.tags, 30); b.tags.forEach(t => text(t, 60)); }
    if ('openInNewTab' in b) bool(b.openInNewTab);
    for (const k of ['icon','iconBg','desc']) if (!(k in b)) b[k] = '';
  }
  for (const card of [...cards.bookmarks, ...Object.values(cards.builtinOverrides)]) {
    for (const k of ['name','desc','icon']) if (k in card) text(card[k], 512);
    if ('group' in card) group(card.group); if ('url' in card) url(card.url);
    if (card.icon?.startsWith('url:')) url(card.icon.slice(4));
    if ('iconBg' in card) { text(card.iconBg); check(!card.iconBg || iconBackground.test(card.iconBg)); }
  }
  bool(telemetry.enabled); check([3,5,10,15,30,60].includes(telemetry.intervalSec) && [5,15,60].includes(telemetry.windowMinutes));
  list(telemetry.hosts, 12, true);
  for (const h of telemetry.hosts) {
    const sshFields = ['sshTarget','sshUser','sshPort','sshKeyPath','sshStrictHostKey'];
    fields(h, ['id','label','type','enabled',...sshFields,'disks','gpu','winNetStream','useWinNetStream','sshConnectTimeout','sshAliveInterval']);
    text(h.label, 80, true); bool(h.enabled); check(['local','ssh'].includes(h.type) && /^[a-zA-Z0-9._-]+$/.test(h.id));
    if (h.type === 'ssh' || sshFields.some(key => key in h)) Object.assign(h, normalizeSshHost(h));
    if ('disks' in h) { list(h.disks, 20); h.disks.forEach(d => { text(d, 256, true); check(!/^[\\/]{2}/.test(d)); }); }
    if ('gpu' in h) check([true,false,'auto'].includes(h.gpu));
    if ('winNetStream' in h) bool(h.winNetStream);
    if ('useWinNetStream' in h) bool(h.useWinNetStream);
    for (const key of ['sshConnectTimeout','sshAliveInterval']) if (key in h) check(Number.isSafeInteger(h[key]) && h[key] >= 0);
  }
  bool(collab.enabled); check(['disabled','file','inline'].includes(collab.mode)); text(collab.filePath, 512);
  check(typeof collab.inlineSites === 'string' && collab.inlineSites.length <= 65536);
  list(collab.excludeDomains, 256); collab.excludeDomains.forEach(d => text(d, 253, true));
  list(c.notifications.channels, 30, true);
  for (const ch of c.notifications.channels) { fields(ch, ['id','name','type','enabled']); text(ch.name); bool(ch.enabled); check(supportedTypes.includes(ch.type)); }
  list(c.extensions, 20, true);
  for (const e of c.extensions) {
    fields(e, ['id','name','enabled','scriptUrl','styleUrl','settings']); text(e.name, 80, true); bool(e.enabled);
    for (const k of ['scriptUrl','styleUrl']) if (k in e) {
      if (e[k] === '') { delete e[k]; continue; }
      text(e[k], 512); check(/^\/extensions\/[a-z0-9_./-]+$/i.test(e[k]) && !e[k].includes('..'));
    }
    if ('settings' in e) check(object(e.settings));
  }
  return c;
}

function combine(a, b) {
  check(Array.isArray(b) && b.every(object));
  return [...new Map([...a, ...b].map(x => [x.id, x])).values()];
}
export function createPortalConfigStore({ runtime = resolvePortalRuntime(), file = runtime.paths.configFile, profile = runtime.profile,
  extraPresets = [], reservedCategoryIds = [], monitorExists = () => false } = {}) {
  const ctx = { runtime, reservedCategoryIds };
  const validate = input => validatePortalConfig(input, ctx);
  const presets = () => new Map([...PRESETS, ...extraPresets].map(p => [p.id, p]));
  let config, persisted = false, writes = Promise.resolve();
  try {
    const saved = JSON.parse(readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
    for (const card of Object.values(saved?.cards?.builtinOverrides ?? {})) {
      if (!object(card)) continue;
      if ('linkUrl' in card) { card.url = card.linkUrl; delete card.linkUrl; }
      if ('url' in card && !validLink(card.url)) { delete card.url; console.warn('Ignored invalid legacy card URL'); }
      if (typeof card.icon === 'string' && card.icon.startsWith('url:') && !validLink(card.icon.slice(4))) delete card.icon;
      if (card.iconBg && !iconBackground.test(card.iconBg)) { delete card.iconBg; console.warn('Ignored invalid legacy background'); }
    }
    config = validate(migrateLocale(saved)); persisted = true;
  } catch (err) { if (!['ENOENT', 'EPERM', 'EACCES'].includes(err.code)) throw err; config = createDefaultConfig(profile, ctx); }
  const get = () => structuredClone(config);
  let pendingBookmarks;
  function commit(change) {
    const result = writes.then(async () => {
      const next = validate(change(get()));
      next.updatedAt = new Date().toISOString();
      check(!next.cards.bookmarks.some(b => monitorExists(b.id)), '书签 ID 已被监控使用', 409);
      pendingBookmarks = next.cards.bookmarks;
      try { await persist(file, next); config = next; persisted = true; return get(); }
      finally { pendingBookmarks = undefined; }
    });
    writes = result.catch(() => {}); return result;
  }
  return { get, validate, isPersisted: () => persisted, getGroupIds: () => config.groups.map(g => g.id),
    bookmarkExists: id => (pendingBookmarks ?? config.cards.bookmarks).some(b => b.id === id),
    replace: full => commit(() => full),
    patch: partial => commit(old => {
      check(object(partial)); safe(partial);
      const next = mergeConfig(old, partial);
      // A group-only PATCH should not orphan existing cards. Explicitly invalid
      // references still fail validation, as do empty groups and invalid imports.
      if (Array.isArray(partial.groups) && partial.groups.length && Array.isArray(next.cards?.bookmarks) && object(next.cards.builtinOverrides)) {
        const removed = new Set(old.groups.map(g => g.id));
        for (const group of partial.groups) removed.delete(group?.id);
        for (const card of [...next.cards.bookmarks, ...Object.values(next.cards.builtinOverrides)]) {
          if (removed.has(card?.group)) card.group = partial.groups[0]?.id;
        }
      }
      const ops = partial.opsConsole;
      if (Array.isArray(ops?.customCommands) && !('pinnedIds' in ops)) {
        const kept = new Set(ops.customCommands.map(cmd => cmd?.id));
        next.opsConsole.pinnedIds = old.opsConsole.pinnedIds.filter(key => !customId.test(key) || kept.has(key));
      }
      if (Array.isArray(ops?.categories) && ops.categories.length) {
        const removed = new Set(old.opsConsole.categories.map(c => c.id));
        for (const c of ops.categories) removed.delete(c?.id);
        const fallback = ops.categories[0]?.id;
        if (!('customCommands' in ops)) {
          for (const cmd of next.opsConsole.customCommands) if (removed.has(cmd.cat)) cmd.cat = fallback;
        }
        if (object(next.opsConsole.builtinOverrides)) {
          for (const [key, item] of Object.entries(next.opsConsole.builtinOverrides)) {
            if (removed.has(item?.cat) && !Object.hasOwn(ops.builtinOverrides?.[key] ?? {}, 'cat')) item.cat = fallback;
          }
        }
      }
      return next;
    }),
    listPresets: () => structuredClone([...presets().values()].filter(p => !(runtime.standalone === true && p.hiddenInStandalone === true))),
    applyPreset(presetId, { preserveSite = true, preserveCards = true } = {}) {
      return commit(old => {
        const preset = presets().get(presetId); check(preset, '无效预设');
        bool(preserveSite); bool(preserveCards);
        const next = createDefaultConfig(preset.profile || 'starter', ctx);
        next.modules = { ...next.modules, ...preset.modules }; next.telemetry.enabled = next.modules.telemetry;
        next.site = { ...(preserveSite ? old.site : next.site), ...preset.defaultSitePatch };
        if (preserveCards) { next.cards = old.cards; next.groups = old.groups; }
        next.onboarding.completed = true; next.systemTopics = old.systemTopics; next.notifications = old.notifications; next.extensions = old.extensions;
        return next;
      });
    },
    buildManifest() {
      const s = config.site;
      return { name: s.title, short_name: s.shortTitle || s.title, description: s.subtitle,
        ...(s.locale === 'auto' ? {} : { lang: s.locale }), start_url: '/', scope: '/',
        display: 'standalone', theme_color: s.accentColor, background_color: s.theme === 'light' ? '#ffffff' : '#0f172a',
        icons: s.faviconUrl && s.faviconUrl !== '/favicon.svg' ? [{ src: s.faviconUrl, sizes: 'any' }] : [
          { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }
        ] };
    },
    exportBundle({ cardPrefs = null, customMonitors = [], channels = [], includeSecrets = false } = {}) {
      const exported = get();
      if (!includeSecrets) redactCommandHeaders(exported.opsConsole.customCommands);
      return { bundleVersion: 1, exportedAt: new Date().toISOString(), sanitized: !includeSecrets, config: exported, cardPrefs, customMonitors,
        channels: includeSecrets ? structuredClone(channels) : sanitizeChannels(channels) };
    },
    validateImportBundle(payload) {
      safe(payload); check(object(payload)); const bundle = payload.bundle ?? payload;
      check(bundle.bundleVersion === 1 && object(bundle.config));
      if (bundle.channels != null) list(bundle.channels, 30, true);
      if (bundle.customMonitors != null) list(bundle.customMonitors, 80, true);
      let next = migrateLocale(bundle.config);
      if (payload.mode === 'merge') {
        next = mergeConfig(config, next);
        check(object(next.cards) && object(next.telemetry));
        next.groups = combine(config.groups, next.groups); next.cards.bookmarks = combine(config.cards.bookmarks, next.cards.bookmarks);
        check(object(next.opsConsole));
        for (const key of ['categories', 'customCommands']) next.opsConsole[key] = combine(config.opsConsole[key], next.opsConsole[key]);
        next.extensions = combine(config.extensions, next.extensions); next.telemetry.hosts = combine(config.telemetry.hosts, next.telemetry.hosts);
      }
      const validated = validate(next);
      redactCommandHeaders(validated.opsConsole.customCommands, config.opsConsole.customCommands);
      return { ...bundle, config: validated };
    }
  };
}

async function importBundle(body, { configStore, channelStore, monitors, runtime, onChannels }) {
  const { mode = 'replace', dryRun = false } = body;
  check(['merge','replace'].includes(mode) && object(body.bundle)); bool(dryRun);
  const { config, cardPrefs, channels, customMonitors } = configStore.validateImportBundle(body);
  const groups = config.groups.map(g => g.id), file = runtime.paths.cardPrefsFile;
  let prefs, rows, plan;
  if (cardPrefs != null) {
    try {
      prefs = replacePrefs(cardPrefs, groups);
      if (mode === 'merge') prefs = merge(await readPrefs(file, groups), { order: prefs.order, overrides: prefs.overrides });
      replacePrefs(prefs, groups);
    } catch { check(false, '无效卡片偏好'); }
  }
  if (customMonitors != null) {
    rows = mode === 'merge' ? combine(monitors.exportCustom(), customMonitors) : customMonitors;
    await monitors.importCustom(rows, groups, true);
  }
  const monitorIds = new Set((rows ?? monitors.exportCustom()).map(m => m.id));
  check(!config.cards.bookmarks.some(b => monitorIds.has(b.id) || (monitors.has(b.id) && !monitors.get(b.id).custom)), '书签 ID 已被监控使用', 409);
  if (channels != null) plan = channelStore.prepareImport(channels, mode);
  config.notifications.channels = channelStore.summary(plan?.items);
  configStore.validate(config);
  const summary = { groups: groups.length, bookmarks: config.cards.bookmarks.length, customMonitors: rows?.length || 0,
    channels: plan?.items.length || 0, skippedRedactedSecrets: plan?.skipped || 0 };
  if (dryRun) return { dryRun, summary, config };
  // Snapshot before the first write. The config store publishes only after its
  // atomic rename, so it is always the final commit and needs no compensating write.
  const previous = { config: configStore.get(), channels: (plan || rows) && channelStore.list(),
    monitors: rows && monitors.exportCustom(), prefs: null };
  if (prefs || rows) {
    try { previous.prefs = await readFile(file); }
    catch (err) { if (err.code !== 'ENOENT') throw err; }
  }
  const undo = [];
  let saved;
  try {
    if (prefs) await update(file, { order: prefs.order, overrides: prefs.overrides }, groups);
    // Removing imported monitors also prunes preferences, even for monitor-only bundles.
    if (prefs || rows) undo.push(() => previous.prefs ? persist(file, previous.prefs) : rm(file, { force: true }));
    // Monitor removals prune subscriptions, including during rollback. Restore channels last.
    if (plan) await channelStore.replace(plan.items);
    if (previous.channels) undo.push(async () => {
      await channelStore.replace(previous.channels, { restore: true });
      onChannels();
    });
    if (rows) {
      // Unlike the file stores, the monitor engine can mutate before flush fails.
      const oldGroups = previous.config.groups.map(g => g.id).concat(previous.monitors.map(m => m.group));
      undo.push(() => monitors.importCustom(previous.monitors, oldGroups, false));
      await monitors.importCustom(rows, groups, false);
    }
    saved = await configStore.replace(config);
  } catch {
    let failed = false;
    for (const rollback of undo.reverse()) {
      try { await rollback(); } catch { failed = true; }
    }
    check(false, failed ? '导入失败，部分存储回滚失败，请检查数据目录' : '导入失败，已回滚', 500);
  }
  if (plan) onChannels();
  return { dryRun, summary, config: saved };
}

export async function handlePortalConfigRequest(req, res, deps) {
  const { runtime, configStore: store, channelStore, monitors, sendJson, readJson, onConfig, sub, params } = deps;
  const send = data => sendJson(res, 200, { ok: true, ...data });
  const current = () => ({ ...store.get(), notifications: { channels: channelStore.summary() } });
  if (req.method === 'GET') {
    if (sub === '/manifest.webmanifest') {
      res.writeHead(200, { 'Content-Type': 'application/manifest+json', 'Cache-Control': 'no-cache' });
      return res.end(JSON.stringify(store.buildManifest()));
    }
    if (sub === '/config') {
      const { authMode, standalone, capabilities } = runtime, config = current();
      return send({ config, persisted: store.isPersisted(), runtime: { profile: config.profile, authMode, standalone, capabilities } });
    }
    if (sub === '/presets') return send({ activeProfile: store.get().profile, presets: store.listPresets() });
    if (sub === '/config/export') {
      const includeSecrets = params.get('includeSecrets') === '1';
      check(!includeSecrets || checkMutationCsrf(req, runtime), '请求未通过安全校验', 403);
      const bundle = store.exportBundle({ includeSecrets, channels: params.get('includeChannels') === '0' ? null : channelStore.list(),
        customMonitors: params.get('includeMonitors') === '0' ? null : monitors.exportCustom(),
        cardPrefs: params.get('includeCardPrefs') === '0' ? null : await readPrefs(runtime.paths.cardPrefsFile, store.getGroupIds()) });
      bundle.config.notifications.channels = channelStore.summary();
      if (params.get('download') === '1') res.setHeader('Content-Disposition', 'attachment; filename=portal-bundle.json');
      return send({ bundle });
    }
  }
  check(['PUT','PATCH','POST'].includes(req.method), '请求方法不支持', 405);
  check(checkMutationCsrf(req, runtime), '请求未通过安全校验', 403);
  const body = await readJson(req); safe(body);
  let result;
  if (sub === '/config' && ['PUT','PATCH'].includes(req.method)) {
    const input = body.config ?? body; check(object(input));
    input.notifications = { channels: channelStore.summary() };
    result = { config: await (req.method === 'PUT' ? store.replace(input) : store.patch(input)) };
  } else if (sub === '/config/import' && req.method === 'POST') result = await importBundle(body, deps);
  else if (sub === '/presets' && req.method === 'POST') result = { presetId: body.presetId, config: await store.applyPreset(body.presetId, body) };
  else check(false, '请求方法不支持', 405);
  if (!result.dryRun) { result.config = current(); await onConfig(result.config); }
  return send(result);
}

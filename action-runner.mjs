#!/usr/bin/env node
import { fileURLToPath } from 'node:url';
import http from 'node:http';
import https from 'node:https';
import { statSync } from 'node:fs';
import { isIP } from 'node:net';
import { createMonitorEngine, probeTarget, monitorRequest, target, lookup, isLoopback } from './monitor-engine.mjs';
import { createTelemetryCollector } from './telemetry-collector.mjs';
import { createEventHub, createOverviews, jobDelta } from './system-overview.mjs';
import crypto from 'node:crypto';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { loadCollabPortalCatalog } from './collab-portal.mjs';
import { handleCardPrefsRequest, pruneCardId } from './card-prefs.mjs';
import { createFaviconCache } from './favicon-cache.mjs';
import { resolvePortalRuntime, checkPortalOrigin, createAuthChecker, checkDispatchToken, checkMutationCsrf } from './portal-runtime.mjs';
import { createPortalConfigStore, handlePortalConfigRequest, mergeSystemTopics } from './portal-config.mjs';
import { createChannelStore, createChannelNotifier, handlePortalChannelsRequest } from './portal-channels.mjs';
import { handlePortalIntegrationsRequest } from './portal-integrations.mjs';

export async function createPortalApp(options = {}) {
const runtime = options.runtime || resolvePortalRuntime(options);
const { paths, capabilities } = runtime;
const { plugins = [] } = options;
let monitors;
const configStore = createPortalConfigStore({ ...options.configStoreOptions, runtime,
  monitorExists: id => monitors?.has(id) });
let config = configStore.get();
const checkAuth = createAuthChecker(runtime);
const originCheck = req => checkPortalOrigin(req, runtime);
const HOST = options.host || '127.0.0.1';
const PORT = Number(options.port ?? process.env.PORTAL_RUNNER_PORT ?? 8089);
const ENABLE_BG_DAEMONS = options.background ?? (process.env.PORTAL_BG_DAEMONS !== undefined ? process.env.PORTAL_BG_DAEMONS === '1' : PORT !== 0);
function resolvePowerShellExe() {
  if (process.platform !== 'win32') return 'pwsh';
  const dirs = String(process.env.PATH || process.env.Path || '').split(path.delimiter).filter(Boolean);
  for (const exe of ['pwsh.exe', 'pwsh', 'powershell.exe']) {
    for (const dir of dirs) {
      const full = path.join(dir, exe);
      try { if (statSync(full).isFile()) return full; } catch {}
    }
  }
  const sysRoot = process.env.SystemRoot || process.env.WINDIR || 'C:\\Windows';
  const builtin = path.join(sysRoot, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
  try { if (statSync(builtin).isFile()) return builtin; } catch {}
  return 'powershell.exe';
}
const MAX_OUTPUT_CHARS = 200_000;
const MAX_JOBS = 30;
const STARTED_AT = Date.now();
const hub = createEventHub();
const LIVE_PROBE_TIMEOUT_MS = 10_000;
const requestedFreshTimeout = Number(process.env.PORTAL_FRESH_PROBE_TIMEOUT_MS);
const freshTimeoutMs = Number.isInteger(requestedFreshTimeout) && requestedFreshTimeout >= 1000
  ? Math.min(20000, requestedFreshTimeout) : LIVE_PROBE_TIMEOUT_MS;

const REDACT_PATTERNS = [
  /tskey-[A-Za-z0-9_-]{12,}/g,
  /gitea_[A-Za-z0-9]{16,}/g,
  /AGE-SECRET-KEY-[A-Z0-9]{20,}/g,
  /https:\/\/open\.(?:feishu\.cn|larksuite\.com)\/open-apis\/bot\/v2\/hook\/[A-Za-z0-9_-]+/g,
  /(Bearer\s+)[A-Za-z0-9._-]{16,}/gi,
  /(client_secret["'`]?\s*[:=]\s*["'`]?)[^\s"',}]+/gi
];

function redact(text) {
  let out = String(text || '');
  for (const re of REDACT_PATTERNS) {
    out = out.replace(re, (m, p1) => (typeof p1 === 'string' ? `${p1}[REDACTED]` : '[REDACTED]'));
  }
  return out;
}

function logLine(msg) {
  const ts = new Date().toISOString();
  console.log(`[${ts}] [portal-action-runner] ${msg}`);
}

function killProcessTree(child) {
  if (!child || !child.pid) return;
  try {
    if (process.platform === 'win32') {
      const killer = spawn('taskkill', ['/PID', String(child.pid), '/T', '/F'], {
        stdio: 'ignore',
        windowsHide: true
      });
      killer.on('error', () => { try { child.kill('SIGKILL'); } catch {} });
    } else {
      child.kill('SIGKILL');
    }
  } catch {
    try { child.kill(); } catch {}
  }
}

function humanProbeError(err, timeoutMs) {
  const code = err?.code || '';
  if (code === 'ETIMEDOUT' || err?.message === 'TIMEOUT') {
    if (timeoutMs !== LIVE_PROBE_TIMEOUT_MS) return `连接超时 (>${timeoutMs / 1000}s)`;
    return code === 'ETIMEDOUT' ? '连接超时 (>10s) · TCP' : '连接超时 (>10s)';
  }
  if (code === 'ECONNREFUSED') return '端口拒绝连接（服务未运行）';
  if (code === 'ENOTFOUND' || code === 'EAI_AGAIN') return 'DNS 解析失败';
  if (code === 'ECONNRESET') return '连接被远端重置';
  if (code === 'EHOSTUNREACH' || code === 'ENETUNREACH') return '主机不可达（网络中断）';
  if (/CERT|TLS|SSL/i.test(code || err?.message || '')) return `TLS 证书异常 (${code || 'TLS'})`;
  return code || err?.message || '探活失败';
}

const STATE_DIR = paths.dataDir;
const channelStore = createChannelStore({ runtime });
const notificationsEnabled = () => config.modules.notifications;
const channelNotifier = createChannelNotifier(channelStore, { notificationsEnabled, siteTitleGetter: () => config.site.title,
  publicOriginGetter: () => runtime.publicOrigin, fetchImpl: options.fetchImpl });
const preCtx = { runtime, configStore, getConfig: () => config, hub, channelStore, channelNotifier,
  checkAuth, originCheck, sendJson, readJson, readBody, redact, logLine,
  enableBgDaemons: ENABLE_BG_DAEMONS, liveProbeTimeoutMs: LIVE_PROBE_TIMEOUT_MS };
const seedPacks = [...(options.seedPacks ?? [])];
const actions = { ...options.actions }, targets = [...(options.liveTargets ?? [])];
const optionKeys = ['monitorOptions', 'telemetryOptions', 'overviewOptions', 'collabOptions'];
const extensions = Object.fromEntries(optionKeys.map(key => [key, { ...options[key] }]));
for (const plugin of plugins) {
  Object.assign(actions, await plugin.actions?.(preCtx));
  seedPacks.push(...(await plugin.seedPacks?.(preCtx) ?? []));
  targets.push(...(await plugin.liveTargets?.(preCtx) ?? []));
  for (const key of optionKeys) Object.assign(extensions[key], await plugin[key]?.(preCtx));
}
const liveTargets = [...new Map(targets.map(item => [item.id, item])).values()];
const catalog = opts => loadCollabPortalCatalog({ ...config.collab, ...extensions.collabOptions, ...opts,
  mode: config.modules.collabSites && config.collab.enabled ? (extensions.collabOptions.mode ?? config.collab.mode) : 'disabled' });
const telemetryOptions = () => ({ ...config.telemetry, enabled: config.modules.telemetry && config.telemetry.enabled });
monitors = await createMonitorEngine({ catalog, dir: STATE_DIR,
  bookmarkExists: configStore.bookmarkExists,
  registeredAction: id => id.startsWith('custom:') ? config.opsConsole.customCommands.find(cmd => cmd.id === id)
    : Object.hasOwn(actions, id) ? actions[id] : null,
  allowedGroups: configStore.getGroupIds, emit: hub.emit, timeoutMs: LIVE_PROBE_TIMEOUT_MS, freshTimeoutMs,
  channelStore, notificationsEnabled,
  channelNotifier: { sendForMonitor: (...args) => config.modules.notifications ? channelNotifier.sendForMonitor(...args) :
    { ok: false, sent: false, matched: 0, results: [], detail: '通知模块未启用，请在设置中心开启通知渠道' } },
  probe: target => probeTarget(target, options.humanProbeError || humanProbeError, extensions.monitorOptions),
  extraNotifier: options.extraNotifier, ...extensions.monitorOptions, core: liveTargets, seedPacks,
  onRemove: async id => {
    await pruneCardId(paths.cardPrefsFile, id);
    if (await channelStore.removeServiceId(id)) onChannels();
    await extensions.monitorOptions.onRemove?.(id);
    for (const plugin of plugins) await plugin.onMonitorRemove?.(id);
  } });
config = configStore.get();
const telemetry = createTelemetryCollector({ dir: STATE_DIR, emit: hub.emit,
  ...extensions.telemetryOptions, telemetryConfig: telemetryOptions() });
let lastRequestAt = 0;
const isActive = () => hub.clientCount() > 0 || Date.now() - lastRequestAt < 60_000;
const overviews = createOverviews({ emit: hub.emit, isActive, healthLogsDir: paths.healthLogsDir,
  dataDir: paths.dataDir, defaultLimitsFile: paths.dockerLimitsFile, getIntegrations: () => config.integrations, ...extensions.overviewOptions });
function onChannels() {
  hub.broadcast('portal:channels', { items: channelStore.publicList(), updatedAt: new Date().toISOString() });
}
function syncOverviewPolling() {
  overviews.stop();
  const { docker, tasks } = config.integrations;
  if (docker.enabled || (tasks.enabled && process.platform === 'win32')) overviews.start();
}
async function onConfig(next) {
  const old = config; config = next;
  overviews.invalidate();
  if (started && ENABLE_BG_DAEMONS && (old.integrations.docker.enabled !== next.integrations.docker.enabled ||
      old.integrations.tasks.enabled !== next.integrations.tasks.enabled)) syncOverviewPolling();
  if (JSON.stringify(old.telemetry) !== JSON.stringify(next.telemetry) || old.modules.telemetry !== next.modules.telemetry) {
    telemetry.reload(telemetryOptions());
  }
  await monitors.reassignRemovedGroups(next.groups.map(g => g.id));
  await monitors.setCollabLoader(catalog);
  if (started && ENABLE_BG_DAEMONS) {
    if (config.modules.liveProbes || config.modules.customMonitors) monitors.start(); else await monitors.stop();
  }
  for (const plugin of plugins) await plugin.onConfig?.(next, old);
  hub.broadcast('portal:config', { config, updatedAt: config.updatedAt });
}

const faviconCache = createFaviconCache({ runtime });

const jobs = new Map(), lastRun = new Map();
const jobOrder = [];

function pruneJobs() {
  while (jobOrder.length > MAX_JOBS) {
    const index = jobOrder.findIndex(id => jobs.get(id).status !== 'running');
    if (index === -1) break;
    const [oldId] = jobOrder.splice(index, 1);
    jobs.delete(oldId);
  }
}

function sendJson(res, status, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff'
  });
  res.end(body);
}

const jsonType = /^application\/json(?:\s*;\s*charset=utf-8)?$/i;
async function readJson(req, optional = false) {
  if (optional && !req.headers['transfer-encoding'] && !Number(req.headers['content-length'])) return {};
  if (!jsonType.test(req.headers['content-type'])) throw Object.assign(Error('需要 JSON 请求'), { statusCode: 415 });
  const chunks = []; let size = 0;
  for await (const chunk of req.iterator({ destroyOnReturn: false })) {
    if ((size += chunk.length) > 2 * 1024 * 1024) { req.resume(); throw Object.assign(Error('请求体过大'), { statusCode: 413 }); }
    chunks.push(chunk);
  }
  try {
    const value = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks)));
    if (value && typeof value === 'object' && !Array.isArray(value)) return value;
  } catch { /* Report malformed input without echoing secrets. */ }
  throw Object.assign(Error('需要 JSON 对象'), { statusCode: 400 });
}

function readBody(req, limitBytes = 16384) {
  return new Promise((resolve, reject) => {
    let total = 0;
    const chunks = [];
    req.on('data', c => {
      total += c.length;
      if (total > limitBytes) { reject(new Error('请求体过大')); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

function customSpec(actionId, req) {
  const cmd = configStore.get().opsConsole.customCommands.find(c => c.id === actionId);
  if (!cmd) throw Object.assign(Error('未找到自定义指令'), { statusCode: 404 });
  const spec = { title: cmd.title, timeoutMs: cmd.timeoutSec * 1000 };
  if (cmd.kind === 'http') return { ...spec, build: () => ({ httpCommand: cmd, socket: req.socket }) };
  if (!capabilities.customShell) {
    throw Object.assign(Error('当前运行模式未开启自定义 Shell 执行（请启用鉴权或设置 PORTAL_ALLOW_CUSTOM_SHELL=1）'), { statusCode: 403 });
  }
  const cwd = cmd.cwd || process.cwd();
  let directory;
  try { directory = statSync(cwd); } catch { /* Do not expose local paths in errors. */ }
  if (!directory?.isDirectory()) {
    throw Object.assign(Error('工作目录不存在或不是目录'), { statusCode: 400 });
  }
  const pwsh = cmd.shell === 'pwsh' || (cmd.shell === 'auto' && process.platform === 'win32');
  return { ...spec, build: () => ({ cwd, file: pwsh ? resolvePowerShellExe() : 'sh',
    args: pwsh ? ['-NoProfile', '-NonInteractive', '-Command', cmd.command] : ['-lc', cmd.command] }) };
}

// Built-in fetch cannot inject a guarded DNS lookup without an external dispatcher.
// Use it for literal addresses only; resolve names inside the actual socket connect.
async function requestCommand(cmd, socket, signal) {
  const { url, host } = target(cmd.url, 'http');
  const sameListener = isLoopback(socket.localAddress || '') && isLoopback(host) &&
    Number(url.port || (url.protocol === 'https:' ? 443 : 80)) === socket.localPort &&
    (host === socket.localAddress || host === 'localhost');
  const blockLoopback = process.env.PORTAL_ALLOW_LOOPBACK_WEBHOOK !== '1' && !sameListener;
  if (blockLoopback && isLoopback(host)) throw Error('禁止访问回环地址');
  const options = { method: cmd.method, headers: cmd.headers, signal };
  const body = cmd.method === 'GET' ? undefined : cmd.body;
  if (isIP(host)) return fetch(url, { ...options, body, redirect: 'manual' });
  const client = url.protocol === 'https:' ? https : http;
  return new Promise((resolve, reject) => {
    const request = client.request(url, { ...options, agent: false,
      lookup: (name, opts, cb) => lookup(name, opts, cb, blockLoopback) }, res => {
      resolve({ status: res.statusCode, ok: res.statusCode >= 200 && res.statusCode < 300, body: res });
    });
    request.on('error', reject); request.end(body);
  });
}

const controllers = new Map();
async function runHttpCommand({ httpCommand: cmd, socket }, job, append, finalize) {
  const controller = new AbortController();
  controllers.set(job.id, controller);
  const timer = setTimeout(() => { job.timedOut = true; controller.abort(); }, job.timeoutMs);
  try {
    append(`${cmd.method} ${new URL(cmd.url).origin}\n`);
    const response = await requestCommand(cmd, socket, controller.signal);
    append(`HTTP ${response.status}\n`);
    let remaining = 32 * 1024;
    const decoder = new TextDecoder();
    for await (const chunk of response.body ?? []) {
      if (chunk.length > remaining) job.truncated = true;
      append(decoder.decode(chunk.subarray(0, remaining), { stream: true }));
      remaining -= chunk.length;
      if (remaining <= 0) break;
    }
    append(decoder.decode());
    controller.signal.throwIfAborted();
    finalize(response.ok ? 'succeeded' : 'failed', response.ok ? 0 : 1);
  } catch (err) {
    if (!job.cancelled) append(job.timedOut ? '\n[超时终止] HTTP 请求超时\n' : `\n[请求失败] ${err.message}\n`);
    finalize('failed', job.cancelled ? 130 : job.timedOut ? 124 : 1);
  } finally {
    clearTimeout(timer); controllers.delete(job.id);
  }
}

function startJob(actionId, actor, req, params = {}) {
  const spec = actionId.startsWith('custom:') ? customSpec(actionId, req) : Object.hasOwn(actions, actionId) && actions[actionId];
  if (!spec) throw Object.assign(Error('未知指令'), { statusCode: 404 });
  const t0 = Date.now();
  if (spec.exclusive && [...jobs.values()].some(j => j.actionId === actionId && j.status === 'running')) {
    throw Object.assign(Error('指令正在执行'), { statusCode: 409 });
  }
  if (spec.cooldownMs && lastRun.has(actionId) && t0 - lastRun.get(actionId) < spec.cooldownMs) {
    throw Object.assign(Error('指令冷却中'), { statusCode: 429 });
  }
  const execSpec = spec.build(params);
  if (spec.cooldownMs) lastRun.set(actionId, t0);
  const id = crypto.randomBytes(6).toString('hex');
  const timeoutMs = spec.timeoutMs || 60_000;
  const job = {
    id,
    actionId,
    title: spec.title,
    actor,
    status: 'running',
    exitCode: null,
    timedOut: false,
    cancellable: spec.cancellable ?? true,
    cancelled: false,
    timeoutMs,
    refreshHealth: spec.refreshHealth ?? false,
    startedAt: new Date(t0).toISOString(),
    finishedAt: null,
    durationMs: 0,
    output: '',
    truncated: false
  };
  jobs.set(id, job);
  jobOrder.push(id);
  pruneJobs();

  logLine(`start job=${id} action=${actionId} actor=${actor} timeout=${timeoutMs}ms`);

  let sentOffset = 0;
  const publish = () => {
    hub.emit('job:update', jobDelta(job, sentOffset));
    sentOffset = job.output.length;
  };
  publish();
  const append = (chunk) => {
    const clean = redact(chunk.toString('utf8'));
    if (clean.length + job.output.length > MAX_OUTPUT_CHARS) job.truncated = true;
    job.output += clean.slice(0, MAX_OUTPUT_CHARS - job.output.length);
    job.durationMs = Date.now() - t0;
    publish();
  };

  let settled = false;
  const finalize = (status, code) => {
    if (settled) return;
    settled = true;
    job.exitCode = code;
    job.status = status;
    job.finishedAt = new Date().toISOString();
    job.durationMs = Date.now() - t0;
    logLine(`done job=${id} action=${actionId} status=${status} exit=${code} dur=${job.durationMs}ms`);
    publish();
    pruneJobs();
  };

  try {
    for (const plugin of plugins) {
      if (plugin.executeAction?.(execSpec, { ...ctx, id, jobId: id, job, actionId, actor, params, spec, req, append, finalize, timeoutMs })) return job;
    }
  } catch (err) {
    append(err.message); finalize('failed', 1); return job;
  }
  if (execSpec.httpCommand) {
    void runHttpCommand(execSpec, job, append, finalize);
    return job;
  }

  const detached = process.platform !== 'win32';
  let child;
  try {
    child = spawn(execSpec.file, execSpec.args, { cwd: execSpec.cwd, detached, windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe'] });
  } catch (err) {
    append(err.message); finalize('failed', 1); return job;
  }
  const controller = new AbortController();
  controllers.set(id, controller);
  controller.signal.addEventListener('abort', () => {
    if (detached && child.pid) {
      try { process.kill(-child.pid, 'SIGKILL'); return; } catch { /* Fall back to the direct child. */ }
    }
    killProcessTree(child);
  }, { once: true });
  const timer = setTimeout(() => {
    if (controller.signal.aborted) return;
    job.timedOut = true; append('\n[超时终止] 指令执行超时\n'); controller.abort();
  }, timeoutMs);
  child.stdout.setEncoding('utf8').on('data', append);
  child.stderr.setEncoding('utf8').on('data', append);
  child.once('error', err => append(err.message));
  child.once('close', code => {
    clearTimeout(timer); controllers.delete(id);
    const exitCode = job.cancelled ? 130 : job.timedOut ? 124 : code ?? 1;
    finalize(exitCode === 0 ? 'succeeded' : 'failed', exitCode);
  });
  return job;
}

function cancelJob(id, actor) {
  const job = jobs.get(id);
  if (!job) throw Object.assign(new Error('任务记录不存在或已过期'), { statusCode: 404 });
  if (job.status !== 'running' || job.cancelled || !job.cancellable) return job;
  const onAccepted = () => {
    job.cancelled = true;
    job.output += `\n[手动终止] 已由 ${actor} 主动取消执行。\n`;
  };
  for (const plugin of plugins) if (plugin.cancelAction?.(id, job, onAccepted)) return job;
  const controller = controllers.get(id);
  if (controller && !controller.signal.aborted) {
    onAccepted(); controller.abort();
  } else return job;
  logLine(`cancel job=${id} action=${job.actionId} actor=${actor}`);
  return job;
}

async function handle(req, res) {
  try {
    const url = new URL(req.url || '/', 'http://localhost');
    // Serve may strip /api/actions before forwarding /portal/* to this listener.
    const portal = /^\/(?:api\/(?:actions\/)?)?portal(?:\/|$)/.test(url.pathname);
    const sub = url.pathname.replace(/^\/(?:api\/(?:actions\/portal|portal|actions)|portal)(?=\/|$)/, '') || '/';

    if (req.method === 'GET' && sub === '/health') {
      let running = 0;
      for (const j of jobs.values()) if (j.status === 'running') running++;
      return sendJson(res, 200, {
        ok: true,
        profile: config.profile, portalConfigVersion: config.version,
        actions: Object.keys(actions).length,
        liveTargets: monitors.list(0).items.filter(m => m.tier !== 'collab' && !m.hidden).length,
        collabTargets: monitors.collabCount,
        startedAt: new Date(STARTED_AT).toISOString(), pid: process.pid,
        monitorEngine: monitors.health(), telemetry: telemetry.health(),
        runningJobs: running,
        uptimeSec: Math.floor((Date.now() - STARTED_AT) / 1000),
        ...Object.assign({}, ...plugins.map(plugin => plugin.health?.()))
      });
    }

    // Never forward a dispatch-only identity to plugins or general portal handlers.
    if (req.method === 'POST' && portal && sub === '/channels/dispatch' && req.url.split('?')[0] === url.pathname && checkDispatchToken(req, runtime)) {
      return await handlePortalChannelsRequest(req, res, { runtime, sub, configStore, channelStore, channelNotifier,
        sendJson, readJson, onChannels, dispatchAuth: true });
    }
    const auth = checkAuth(req);
    if (!auth.ok) {
      logLine(`auth-denied path=${sub} remote=${req.socket.remoteAddress} code=403`);
      return sendJson(res, 403, { ok: false, error: auth.reason });
    }

    lastRequestAt = Date.now(); // Exclude unauthenticated requests and automated /health probes.
    const params = url.searchParams;
    const mutation = req.method !== 'GET';
    const invalidType = runtime.standalone && (req.headers['transfer-encoding'] || Number(req.headers['content-length'])) && !jsonType.test(req.headers['content-type']);
    // A CSRF exception belongs only to the plugin that handles the request.
    for (const plugin of plugins) {
      if (!plugin.handleRoute) continue;
      if (mutation && plugin.skipDefaultCsrf?.(sub, req) !== true && (!checkMutationCsrf(req, runtime) || invalidType)) continue;
      if (await plugin.handleRoute(req, res, { sub, url, params, auth })) return;
    }
    if (portal && sub !== '/events') {
      const deps = { runtime, sub, params, configStore, channelStore, channelNotifier, sendJson, readJson, monitors, onConfig, onChannels };
      if (['/config','/config/export','/config/import','/presets','/manifest.webmanifest'].includes(sub)) {
        return await handlePortalConfigRequest(req, res, deps);
      }
      if (/^\/channels(?:\/|$)/.test(sub)) return await handlePortalChannelsRequest(req, res, { ...deps,
        getSystemTopics: () => mergeSystemTopics(config.systemTopics, options.systemTopics) });
      if (['/integrations/status', '/integrations/test', '/telemetry/test-host', '/docker-limits', '/backup-status'].includes(sub)) {
        return await handlePortalIntegrationsRequest(req, res, deps);
      }
      return sendJson(res, 404, { ok: false });
    }
    if (req.method !== 'GET' && sub !== '/card-prefs') {
      if (!checkMutationCsrf(req, runtime)) return sendJson(res, 403, { ok: false, error: 'CSRF 请求未通过安全校验' });
      if (invalidType) {
        return sendJson(res, 415, { ok: false, error: '需要 JSON 请求' });
      }
    }
    if ((!capabilities.dockerOverview && !config.integrations.docker.enabled && sub === '/docker-overview') ||
        (!capabilities.tasksOverview && !(process.platform === 'win32' && config.integrations.tasks.enabled) && sub === '/tasks-overview')) {
      return sendJson(res, 404, { ok: false, error: '当前环境不支持此功能' });
    }
    if (req.method === 'GET' && sub === '/favicon') return await faviconCache.handle(res, params);
    if (req.method === 'GET' && sub === '/events') return hub.connect(res);
    if (sub === '/monitors' || sub.startsWith('/monitors/') || sub === '/host-metrics/config') {
      let body = {};
      if (req.method !== 'GET') {
        const raw = await readBody(req);
        try { body = JSON.parse(raw || '{}'); } catch { body = null; }
        if (!body || typeof body !== 'object' || Array.isArray(body)) return sendJson(res, 400, { ok: false, error: '需要 JSON 对象' });
      }
      if (sub === '/host-metrics/config') {
        if (req.method !== 'POST') return sendJson(res, 405, { ok: false });
        return sendJson(res, 200, await telemetry.configure(body.intervalSec));
      }
      return await monitorRequest(monitors, req.method, sub, params, body, (status, data) => sendJson(res, status, data));
    }
    if (req.method === 'GET' && sub === '/host-metrics') {
      return sendJson(res, 200, telemetry.snapshot(params.get('host') || 'all', Number(params.get('history') ?? 180)));
    }
    if (req.method === 'GET' && (sub === '/docker-overview' || sub === '/tasks-overview')) {
      return sendJson(res, 200, await overviews.get(sub.slice(1, -9), params.get('fresh') === '1'));
    }
    if (req.method === 'GET' && sub === '/service-watch') return sendJson(res, 200, overviews.serviceWatch());

    if (sub === '/card-prefs') {
      return await handleCardPrefsRequest(req, res, { sendJson, originCheck, file: paths.cardPrefsFile, allowedGroups: configStore.getGroupIds });
    }

    if (req.method === 'GET' && sub === '/live-status') {
      const fresh = url.searchParams.get('fresh') === '1';
      const live = await monitors.live(fresh);
      return sendJson(res, 200, live);
    }

    if (req.method === 'GET' && sub === '/collab-services') {
      const fresh = url.searchParams.get('fresh') === '1';
      const cat = await catalog({ forceFresh: fresh });

      return sendJson(res, 200, {
        ok: cat.ok,
        checkedAt: new Date().toISOString(),
        source: cat.source,
        rev: cat.rev,
        count: cat.entries.length,
        items: cat.entries,
        error: cat.error || ''
      });
    }

    if (req.method === 'GET' && sub === '/catalog') {
      const customCommands = configStore.get().opsConsole.customCommands.map(({ id, title, cat, desc, kind, confirm, timeoutSec }) =>
        ({ id, title, cat, desc, kind, confirm, timeoutMs: timeoutSec * 1000 }));
      const summaries = Object.entries(actions).map(([id, { title, category, cat, desc, confirm, timeoutMs, exclusive, cooldownMs, refreshHealth }]) =>
        ({ id, title, category: category ?? cat, cat: cat ?? category, desc, confirm, timeoutMs, exclusive, cooldownMs, refreshHealth }));
      return sendJson(res, 200, { ok: true, actor: auth.actor, actions: summaries, customCommands });
    }

    if (req.method === 'GET' && sub === '/jobs') {
      const items = [...jobs.values()].reverse().slice(0, 15).map(j => ({
        id: j.id, actionId: j.actionId, title: j.title, status: j.status,
        exitCode: j.exitCode, timedOut: Boolean(j.timedOut),
        cancellable: j.cancellable, cancelled: Boolean(j.cancelled),
        startedAt: j.startedAt, finishedAt: j.finishedAt, durationMs: j.durationMs
      }));
      return sendJson(res, 200, { ok: true, items });
    }

    const cancelMatch = sub.match(/^\/jobs\/([a-f0-9]{12})\/cancel$/);
    if (req.method === 'POST' && cancelMatch) {
      if (req.headers['x-portal-action'] !== '1') {
        return sendJson(res, 403, { ok: false, error: '缺少 CSRF 校验头 X-Portal-Action' });
      }
      const job = cancelJob(cancelMatch[1], auth.actor);
      return sendJson(res, 200, { ok: true, job });
    }

    const jobMatch = sub.match(/^\/jobs\/([a-f0-9]{12})$/);
    if (req.method === 'GET' && jobMatch) {
      const job = jobs.get(jobMatch[1]);
      if (!job) return sendJson(res, 404, { ok: false, error: '任务记录不存在或已过期' });
      if (job.status === 'running') job.durationMs = Date.now() - Date.parse(job.startedAt);
      if (params.has('offset')) return sendJson(res, 200, { ok: true, job: jobDelta(job, Number(params.get('offset'))) });
      return sendJson(res, 200, { ok: true, job });
    }

    if (req.method === 'POST' && sub === '/run') {
      if (req.headers['x-portal-action'] !== '1') {
        return sendJson(res, 403, { ok: false, error: '缺少 CSRF 校验头 X-Portal-Action' });
      }
      const raw = await readBody(req);
      let body = {};
      try { body = raw ? JSON.parse(raw) : {}; } catch { return sendJson(res, 400, { ok: false, error: 'JSON 格式错误' }); }
      const action = typeof body?.action === 'string' ? body.action : '';
      const actionId = action.startsWith('custom:') ? action : action.trim();
      const job = startJob(actionId, auth.actor, req, body.params);
      return sendJson(res, 202, { ok: true, job });
    }

    return sendJson(res, 404, { ok: false, error: '接口不存在' });
  } catch (err) {
    return sendJson(res, err.statusCode || 500, { ok: false, error: err.message || '执行器内部错误' });
  }
}

let started = false;
const ctx = { ...preCtx, monitors, telemetry, overviews, isActive, startJob, cancelJob, jobs,
  controllers, actions, spawn, killProcessTree };
for (const plugin of plugins) await plugin.setup?.(ctx);
function start() {
  if (started) return;
  started = true;
  for (const plugin of plugins) plugin.start?.();
  if (!ENABLE_BG_DAEMONS) return;
  hub.onClientCountChange(telemetry.setActiveViewers);
  telemetry.setActiveViewers(hub.clientCount());
  if (config.modules.liveProbes || config.modules.customMonitors) monitors.start();
  telemetry.start();
  syncOverviewPolling();
}
async function close() {
  for (const controller of controllers.values()) controller.abort();
  hub.close(); overviews.stop();
  await Promise.allSettled(plugins.map(async plugin => plugin.close?.()));
  await Promise.all([monitors.stop(), telemetry.stop()]);
}
return { handle, start, close, runtime, checkAuth, configStore, monitors, telemetry, channelStore, channelNotifier, hub, host: HOST, port: PORT };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const app = await createPortalApp();
  const server = http.createServer(app.handle);
  server.keepAliveTimeout = 65_000; server.headersTimeout = 66_000; server.requestTimeout = 0;
  for (const signal of ['SIGINT','SIGTERM','SIGBREAK']) process.once(signal, () => {
    setTimeout(() => process.exit(0), 5000).unref();
    server.close(); void app.close();
  });
  server.listen(app.port, app.host, () => {
    app.start();
    console.log(`[portal-action-runner] listening on http://${app.host}:${server.address().port}`);
  });
}

import { randomUUID } from 'node:crypto';
import { readFileSync, statSync } from 'node:fs';
import { mkdir, rename, rm, writeFile } from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import { dockerContainers, dockerHostConfig, dockerLimits, memoryBytes, taskPattern } from './portal-integrations.mjs';

export const runtimeDir = process.env.PORTAL_DATA_DIR || process.env.PORTAL_RUNTIME_DIR || fileURLToPath(new URL('./data/', import.meta.url));

// Shared by the two daemons. Write immutable snapshots in enqueue order; flush before rename.
export function snapshotStore(dir, filename, debounceMs) {
  const file = dir && join(dir, filename);
  let pending = Promise.resolve(), timer, dirty;
  async function commit(data) {
    await mkdir(dir, { recursive: true });
    const tmp = `${file}.${randomUUID()}.tmp`;
    try {
      await writeFile(tmp, data, { flag: 'wx', flush: true });
      for (let retry = 0; ; retry++) {
        try { return await rename(tmp, file); }
        catch (err) {
          if (retry >= 3 || !['EBUSY', 'EPERM'].includes(err.code)) throw err;
          await delay(40 * (retry + 1));
        }
      }
    } finally { await rm(tmp, { force: true }); }
  }
  function flush() {
    clearTimeout(timer); timer = null;
    if (dirty) {
      const data = JSON.stringify(dirty());
      dirty = null;
      pending = pending.catch(() => {}).then(() => commit(data));
    }
    return pending;
  }
  return {
    load({ strict = false, initial = {} } = {}) {
      if (!file) return initial;
      try {
        const value = JSON.parse(readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
        return strict ? value : value ?? initial;
      } catch (err) {
        if (err.code === 'ENOENT') return initial;
        if (strict) throw err;
        console.warn(`Cannot load ${filename}`); return {};
      }
    },
    mark(snapshot) {
      if (!file) return;
      dirty = snapshot;
      timer ??= setTimeout(() => flush().catch(() => console.warn(`Cannot save ${filename}`)), debounceMs).unref();
    },
    flush
  };
}

export function createEventHub() {
  const clients = new Set();
  const listeners = new Set();
  function notify() { for (const listener of listeners) listener(clients.size); }
  let keepalive;
  function drop(res) {
    if (!clients.delete(res)) return;
    if (!clients.size) { clearInterval(keepalive); keepalive = null; }
    notify();
  }
  function push(res, data) {
    if (res.destroyed || !res.write(data)) { drop(res); res.destroy(); }
  }
  function emit(event, data) {
    if (!clients.size) return;
    const frame = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
    for (const res of clients) push(res, frame);
  }
  return {
    emit, broadcast: emit,
    clientCount: () => clients.size,
    onClientCountChange(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    connect(res) {
      if (clients.size >= 16) { res.writeHead(503); return res.end(); }
      res.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-cache, no-transform',
        Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
      clients.add(res);
      res.once('close', () => drop(res));
      notify();
      keepalive ??= setInterval(() => { for (const c of clients) push(c, ': keepalive\n\n'); }, 15_000).unref();
      push(res, `event: hello\ndata: ${JSON.stringify({ ts: new Date().toISOString() })}\n\n`);
    },
    close() { for (const res of clients) { drop(res); res.end(); } }
  };
}

export function jobDelta({ output, ...job }, offset) {
  const length = output.length;
  const outputOffset = Number.isSafeInteger(offset) && offset >= 0 ? Math.min(length, offset) : 0;
  return { ...job, outputOffset, outputDelta: output.slice(outputOffset), nextOffset: length, totalLength: length };
}

export function dockerOverview(raw, limits, drift) {
  const managed = new Set(Array.from(limits.matchAll(/^  ([\w.-]+):\s*\{\s*memory:/gm), m => m[1]));
  const containers = raw.map(c => {
    const name = (c.Names?.[0] || c.Id).replace(/^\//, '');
    return { id: c.Id, shortId: c.Id.slice(0, 12), name, image: c.Image,
      project: c.Labels?.['com.docker.compose.project'] || 'standalone', state: c.State, status: c.Status,
      health: c.Status?.match(/\((?:health: )?(healthy|unhealthy|starting)\)/)?.[1] || 'none',
      ports: (c.Ports || []).map(v => `${v.PublicPort ? v.PublicPort + '→' : ''}${v.PrivatePort}/${v.Type}`),
      created: new Date(c.Created * 1000).toISOString(), hasLimitDrift: managed.has(name) && drift.includes(name) };
  });
  const count = check => containers.filter(check).length;
  const running = count(c => c.state === 'running');
  const restarting = count(c => c.state === 'restarting');
  return { engineUp: true, summary: { total: containers.length, running, stopped: containers.length - running - restarting,
    restarting, unhealthy: count(c => c.health === 'unhealthy'), limitDrift: count(c => c.hasLimitDrift) },
    projects: [...new Set(containers.map(c => c.project))].sort(), containers };
}

const taskScript = pattern => `
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [Text.UTF8Encoding]::new($false)
$tasks = @(Get-ScheduledTask | Where-Object TaskName -Match '${pattern}' | ForEach-Object {
  $info = $_ | Get-ScheduledTaskInfo
  [ordered]@{ name=$_.TaskName; group=($_.TaskName -split '-',2)[0]; state=[string]$_.State
    enabled=($_.State -ne 'Disabled' -and $_.Settings.Enabled); lastRunAt=$info.LastRunTime?.ToString('o')
    nextRunAt=$info.NextRunTime?.ToString('o'); lastResult=$info.LastTaskResult
    lastResultHex=('0x{0:X8}' -f $info.LastTaskResult); missedRuns=$info.NumberOfMissedRuns
    intervalIso=$_.Triggers?[0].Repetition.Interval }
})
ConvertTo-Json -InputObject $tasks -Compress`;

export function tasksOverview(tasks) {
  const count = check => tasks.filter(check).length;
  return { tasks, summary: { total: tasks.length, running: count(t => t.state === 'Running'),
    ready: count(t => t.state === 'Ready'), disabled: count(t => !t.enabled),
    failed: count(t => t.enabled && t.state !== 'Running' && ![0, 0x41300, 0x41301, 0x41303].includes(t.lastResult)) } };
}

const logs = process.env.PORTAL_HEALTH_LOGS_DIR || join(runtimeDir, 'logs');
function hasDrift(host, rule) {
  if (host.Memory !== memoryBytes(rule.memory)) return true;
  if (rule.memswap && host.MemorySwap !== (rule.memswap === '-1' ? -1 : memoryBytes(rule.memswap))) return true;
  if (!rule.cpus) return false;
  const nano = host.NanoCpus || (host.CpuQuota > 0 ? Math.round(host.CpuQuota * 1e9 / (host.CpuPeriod || 100000)) : 0);
  return nano !== Math.round(Number(rule.cpus) * 1e9);
}

async function configuredDocker(docker, defaultLimitsFile, healthLogsDir) {
  if (!docker.enabled) return { ...dockerOverview([], '', []), engineUp: false };
  const raw = await dockerContainers(docker.apiUrl);
  const view = dockerOverview(raw, '', []);
  if (docker.limitsMode === 'disabled') return view;
  const rules = docker.limitsMode === 'config' ? docker.limits.filter(r => r.enabled)
    : (await dockerLimits(docker, defaultLimitsFile)).effectiveRules;
  if (!rules.length) return view;
  const matches = rules.map(rule => rule.matchType === 'regex' ? new RegExp(rule.name) : rule.name);
  let snapshot = [];
  try {
    snapshot = JSON.parse(readFileSync(join(healthLogsDir, 'last-health-check.json'), 'utf8').replace(/^\uFEFF/, '')).docker_limit_drift || [];
  } catch { /* No legacy fallback. */ }
  // Docker list normally omits memory/CPU fields. Inspect only managed containers,
  // with bounded parallelism; never return inspect data (it may include secrets).
  let cursor = 0;
  async function worker() {
    while (cursor < raw.length) {
      const index = cursor++, row = view.containers[index];
      const rule = rules[matches.findIndex(m => typeof m === 'string' ? m === row.name : m.test(row.name))];
      if (!rule) continue;
      let host = raw[index].HostConfig;
      if (host?.Memory == null) host = await dockerHostConfig(docker.apiUrl, row.id).catch(() => null);
      row.hasLimitDrift = host?.Memory != null ? hasDrift(host, rule)
        : !docker.limits.includes(rule) && Array.isArray(snapshot) && snapshot.includes(row.name);
    }
  }
  await Promise.all(Array.from({ length: Math.min(6, raw.length) }, worker));
  view.summary.limitDrift = view.containers.filter(row => row.hasLimitDrift).length;
  return view;
}

async function loadTasks({ enabled = false, prefixes = [] } = {}) {
  if (!enabled || !prefixes.length || process.platform !== 'win32') return tasksOverview([]);
  const pattern = taskPattern(prefixes);
  const { stdout } = await promisify(execFile)('pwsh', ['-NoProfile', '-NonInteractive', '-Command', taskScript(pattern)],
    { windowsHide: true, timeout: 45_000 });
  return tasksOverview(JSON.parse(stdout));
}

// Check activity on each active tick so returning viewers never wait for a full idle period.
export function adaptivePoll(refresh, isActive, activeMs, idleMs) {
  let elapsedMs = 0;
  refresh();
  return setInterval(() => {
    elapsedMs += activeMs;
    if (!isActive() && elapsedMs < idleMs) return;
    elapsedMs = 0;
    refresh();
  }, activeMs).unref();
}

export function createOverviews({ emit = () => {}, healthLogsDir = logs, isActive = () => true,
  getIntegrations = () => ({ docker: { enabled: false } }), dataDir = runtimeDir,
  defaultLimitsFile = join(dataDir, 'docker-limits.yaml'), defaultTaskPrefixes = [], fallbackDockerLoader,
  docker = () => {
    const config = getIntegrations().docker;
    if (!config.enabled && fallbackDockerLoader) return fallbackDockerLoader();
    return configuredDocker(config, defaultLimitsFile, healthLogsDir);
  },
  tasks = () => {
    const config = getIntegrations().tasks;
    return loadTasks({ ...config, prefixes: config?.prefixes?.length ? config.prefixes : defaultTaskPrefixes });
  },
  watchFile = join(healthLogsDir, 'last-service-watch.json') } = {}) {
  const timers = [];
  let cache = {}, inflight = {}, watch, mtime;
  function invalidate() { cache = {}; inflight = {}; }
  function get(kind, fresh = false) {
    if (!fresh && cache[kind]) return { ...cache[kind], cached: true };
    const pending = inflight;
    return pending[kind] ??= (async () => {
      let data;
      try { data = { ok: true, ...await (kind === 'docker' ? docker() : tasks()) }; }
      catch {
        data = { ok: false, ...(kind === 'docker' ? { ...dockerOverview([], '', []), engineUp: false } : tasksOverview([])),
          error: `${kind} overview unavailable` };
      }
      const updatedAt = new Date().toISOString();
      if (pending !== inflight) return { ...data, updatedAt, cached: false };
      cache[kind] = { ...data, updatedAt, cached: false };
      emit('overview:updated', { kind, updatedAt });
      return cache[kind];
    })().finally(() => { delete pending[kind]; });
  }
  function serviceWatch() {
    try {
      const stat = statSync(watchFile);
      if (mtime !== stat.mtimeMs) {
        const raw = JSON.parse(readFileSync(watchFile, 'utf8').replace(/^\uFEFF/, ''));
        watch = { ok: true, updatedAt: raw.checked_at || stat.mtime.toISOString(), total: raw.total, healthy: raw.healthy,
          faultCount: raw.fault_count, checks: raw.checks, collab: raw.collab };
        mtime = stat.mtimeMs;
        emit('overview:updated', { kind: 'service-watch', updatedAt: watch.updatedAt });
      }
      const ageSec = Math.max(0, Math.floor((Date.now() - Date.parse(watch.updatedAt)) / 1000));
      return { ...watch, ageSec, stale: ageSec > 600 };
    } catch { return { ok: false, updatedAt: null, ageSec: null, stale: true, total: 0, healthy: 0, faultCount: 0, checks: [], collab: null }; }
  }
  return { get, serviceWatch, invalidate,
    start() {
      timers.push(adaptivePoll(() => get('docker', true), isActive, 15_000, 60_000));
      timers.push(adaptivePoll(() => get('tasks', true), isActive, 60_000, 300_000));
      timers.push(setInterval(serviceWatch, 15000).unref());
    },
    stop() { timers.splice(0).forEach(clearInterval); }
  };
}

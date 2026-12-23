import http from 'node:http';
import https from 'node:https';
import os from 'node:os';
import { open, stat } from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { join } from 'node:path';
import { checkMutationCsrf, isSameHostOrigin } from './portal-runtime.mjs';

const run = promisify(execFile);
const record = x => x !== null && typeof x === 'object' && !Array.isArray(x);
const memoryPattern = /^([0-9]+(?:\.[0-9]+)?)([kmg])b?$/i;
export function memoryBytes(value) {
  const match = typeof value === 'string' && value.length <= 32 && value.match(memoryPattern);
  if (!match) return null;
  const bytes = Math.round(Number(match[1]) * 1024 ** ('kmg'.indexOf(match[2].toLowerCase()) + 1));
  return Number.isSafeInteger(bytes) && bytes > 0 ? bytes : null;
}
export const validMemory = value => memoryBytes(value) !== null;

async function localText(path, timeout) {
  const signal = AbortSignal.timeout(timeout);
  if (!(await stat(path)).isFile()) throw Error('Invalid file');
  const file = await open(path, 'r');
  try {
    const info = await file.stat();
    if (!info.isFile() || info.size > 1024 * 1024) throw Error('Invalid file');
    return (await file.readFile({ encoding: 'utf8', signal })).replace(/^\uFEFF/, '');
  } finally { await file.close(); }
}

// Parse the repository's containers mapping (inline and block scalar fields only).
export function parseLimitsYaml(text) {
  const rules = [];
  let name, values, inside = false;
  function finish() {
    if (!name || !validMemory(values.memory) || rules.length >= 100) return;
    const rule = { id: `yaml-${rules.length + 1}`, name, matchType: 'exact', memory: values.memory, memswap: '', cpus: '', enabled: true };
    const swap = values.memswap ?? values.swap;
    if (swap === '-1' || validMemory(swap)) rule.memswap = swap;
    if (/^\d+(?:\.\d+)?$/.test(values.cpus) && Number(values.cpus) > 0 && values.cpus.length <= 20) rule.cpus = values.cpus;
    rules.push(rule);
  }
  for (let line of text.split(/\r?\n/)) {
    line = line.replace(/#.*/, '').trimEnd();
    if (!line) continue;
    if (!line.startsWith(' ')) { inside = /^containers:\s*$/.test(line); continue; }
    if (!inside) continue;
    const entry = /^  ['"]?([\w.-]{1,128})['"]?:\s*(.*)$/.exec(line);
    if (entry) { finish(); name = entry[1]; values = {}; line = entry[2]; }
    if (!name) continue;
    for (const [, key, value] of line.matchAll(/\b(memory|swap|memswap|cpus):\s*['"]?([^,'"}\s]+)/g)) values[key] = value;
  }
  finish(); return rules;
}

export async function dockerLimits(docker, defaultFile, timeout = 2500) {
  const { limitsMode: mode, limits: configRules, limitsFile } = docker;
  let yamlRules = [];
  if (docker.enabled !== false && ['file', 'auto'].includes(mode)) {
    try { yamlRules = parseLimitsYaml(await localText(limitsFile || defaultFile, timeout)); } catch { /* Optional file. */ }
  }
  const selected = mode === 'file' ? yamlRules : mode === 'config' ? configRules : mode === 'auto'
    ? [...configRules, ...yamlRules.filter(y => !configRules.some(c => c.name === y.name))] : [];
  return { mode, limitsFile: limitsFile || defaultFile, yamlRules, configRules, effectiveRules: selected.filter(rule => rule.enabled) };
}

export function taskPattern(prefixes) {
  if (!prefixes.length || prefixes.length > 20 || !prefixes.every(x => typeof x === 'string' && /^[A-Za-z0-9_-]{1,40}$/.test(x))) {
    throw Error('Invalid task prefixes');
  }
  return `^(${prefixes.join('|')})-`;
}

// Use the monitor's address policy at connect time, including DNS answers. Never follow redirects.
async function requestJson(address, timeout, allowLoopback, maxBytes = 1024 * 1024) {
  const { target, isLoopback, lookup } = await import('./monitor-engine.mjs');
  const { url, host } = target(address);
  if (!allowLoopback && isLoopback(host)) throw Error('Loopback denied');
  const options = { agent: false, signal: AbortSignal.timeout(timeout),
    lookup: (name, opts, cb) => lookup(name, opts, cb, !allowLoopback || !isLoopback(host)) };
  return new Promise((resolve, reject) => {
    const client = url.protocol === 'https:' ? https : http;
    client.get(url, options, res => {
      const chunks = []; let size = 0;
      res.on('error', reject);
      if (res.statusCode < 200 || res.statusCode >= 300) {
        res.destroy(); reject(Object.assign(Error('HTTP'), { httpStatus: res.statusCode })); return;
      }
      res.on('data', chunk => {
        if ((size += chunk.length) > maxBytes) res.destroy(Error('Response too large'));
        else chunks.push(chunk);
      });
      res.on('end', () => {
        try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8').replace(/^\uFEFF/, ''))); } catch (err) { reject(err); }
      });
    }).on('error', reject);
  });
}
const append = (base, path) => base.replace(/\/+$/, '') + path;
export async function dockerContainers(apiUrl, timeout = 5000) {
  const rows = await requestJson(append(apiUrl, '/containers/json?all=1'), timeout, true, 8 * 1024 * 1024);
  if (!Array.isArray(rows)) throw Error('Invalid Docker response');
  return rows;
}

export async function dockerHostConfig(apiUrl, id) {
  if (!/^[a-z0-9_-]+$/i.test(id)) throw Error('Invalid container id');
  const data = await requestJson(append(apiUrl, `/containers/${id}/json`), 2000, true, 4 * 1024 * 1024);
  return data.HostConfig;
}

const defaultLimits = runtime => runtime.paths.dockerLimitsFile || join(runtime.paths.dataDir, 'docker-limits.yaml');
function backupSource(config, runtime) {
  if (config.mode === 'file') return config.summaryFilePath || join(runtime.paths.healthLogsDir, 'health-summary.json');
  if (config.mode === 'url') return config.statusUrl;
  return '';
}

async function readBackup(config, runtime, req, timeout) {
  let source = backupSource(config, runtime);
  let data;
  if (config.mode === 'file') {
    try { data = JSON.parse(await localText(source, timeout)); } catch (error) {
      // Older health checks publish this file under /api/health-summary.json.
      if (error.code !== 'ENOENT' || config.summaryFilePath) throw error;
      source = join(runtime.paths.healthLogsDir, 'last-health-check.json');
      data = JSON.parse(await localText(source, timeout));
    }
  } else {
    const allow = process.env.PORTAL_ALLOW_LOOPBACK_WEBHOOK === '1' || process.env.PORTAL_WEBHOOK_ALLOW_LOOPBACK === '1' ||
      isSameHostOrigin(req, new URL(source).origin, runtime);
    data = await requestJson(source, timeout, allow);
  }
  if (!record(data)) throw Error('Invalid backup summary');
  return { source, data };
}

function summaryTargets(data) {
  if (record(data.targets)) return data.targets;
  const sourceObj = record(data.backups) ? data.backups : record(data.backup) ? data.backup : data;
  const rows = Object.entries(sourceObj);
  return Object.fromEntries(rows.filter(([key]) => key.endsWith('_age_hours'))
    .map(([key, ageHours]) => [key.slice(0, -10), { ageHours }]));
}

export function backupStatus(config, source, data) {
  const enabled = config.enabled && config.mode !== 'disabled';
  const base = { enabled, mode: config.mode, source, updatedAt: null, overallOk: false, items: [] };
  if (!enabled) return base;
  const rows = summaryTargets(data || {});
  const stamp = data?.updatedAt ?? data?.checked_at ?? data?.updated_at;
  const updatedAt = typeof stamp === 'string' && Number.isFinite(Date.parse(stamp)) ? stamp : null;
  const stale = updatedAt && Date.now() - Date.parse(updatedAt) > config.maxAgeHours * 36e5;
  const targets = config.targets.length ? config.targets.filter(t => t.enabled) :
    Object.keys(rows).slice(0, 20).map(key => ({ key, label: key, id: key, warnHours: config.maxAgeHours }));
  const items = targets.map(({ key, label, id, warnHours }) => {
    const row = Object.hasOwn(rows, key) ? rows[key] : null;
    const age = row?.ageHours ?? row?.age_hours;
    const ageHours = (typeof age === 'number' || typeof age === 'string' && age.trim()) && Number.isFinite(+age) && +age >= 0 ? +age : null;
    let status = ['ok','warn','error','unknown'].includes(row?.status) ? row.status : ageHours === null ? 'unknown' : 'ok';
    let detail = typeof row?.detail === 'string' ? row.detail.slice(0, 512) : '';
    if (!data) { status = 'error'; detail = '未能读取备份摘要'; }
    else if (status !== 'error' && (ageHours > warnHours || stale)) {
      status = 'warn'; detail ||= stale ? '摘要已过期' : '超过备份告警阈值';
    } else if (status === 'unknown') detail ||= '未找到有效的备份状态';
    return { id, label, key, ageHours, warnHours, status, detail };
  });
  const overallOk = !!data && data.ok !== false && data.backup?.ok !== false && !stale &&
    (items.length > 0 || data.ok === true) && items.every(item => item.status === 'ok');
  return { ...base, updatedAt, overallOk, items };
}

const result = (status, summary, detail = '', sample) => ({
  reachable: status === 'ok' || status === 'warn', status, summary, detail, sample,
});
async function probe(integration, item, runtime, req, timeout, { explicit = false } = {}) {
  if (integration === 'tasks' && process.platform !== 'win32') return result('disabled', '仅 Windows 宿主机支持');
  if (item.enabled === false || (integration === 'backup' && item.mode === 'disabled')) return result('disabled', '尚未启用');
  if (integration === 'tailscale' && !explicit && !item.tailnetLockEnabled && !item.tailnetName && runtime.authMode !== 'tailscale') {
    return result('disabled', '尚未启用 Tailscale', `当前认证模式：${runtime.authMode}`);
  }
  const options = { timeout, windowsHide: true };
  try {
    switch (integration) {
      case 'docker': {
        const rows = await dockerContainers(item.apiUrl, timeout);
        return result('ok', `检测到 ${rows.length} 个容器`, 'Docker 只读代理可用', { count: rows.length });
      }
      case 'beszel': {
        if (!item.url) return result('disabled', '请先设置 Beszel 地址');
        const base = item.url.startsWith('/')
          ? new URL(item.url, runtime.defaultGatewayOrigin || runtime.publicOrigin || `http://127.0.0.1:${req.socket.localPort}`).href
          : item.url;
        const data = await requestJson(append(base, '/api/collections/systems/records?perPage=1'), timeout, true);
        return result('ok', 'Beszel 接口可达', '', { count: Number(data?.totalItems) || 0 });
      }
      case 'backup': {
        const { data } = await readBackup(item, runtime, req, timeout);
        const count = Object.keys(summaryTargets(data)).length;
        return result('ok', `已解析 ${count} 个备份项`, '备份摘要可读', { count });
      }
      case 'tailscale': {
        const { stdout } = await run('tailscale', ['version'], options);
        return result('ok', `Tailscale ${stdout.trim().split(/\r?\n/)[0]}`, `当前认证模式：${runtime.authMode}`);
      }
      case 'tasks': {
        if (!item.prefixes.length) return result('disabled', '尚未配置计划任务前缀');
        const command = `@(Get-ScheduledTask -ErrorAction Stop | Where-Object TaskName -Match '${taskPattern(item.prefixes)}').Count`;
        const { stdout } = await run('pwsh', ['-NoProfile', '-NonInteractive', '-Command', command], options);
        return result('ok', `匹配 ${Number(stdout)} 个计划任务`, '', { count: Number(stdout) });
      }
      case 'hindsight': {
        const data = await requestJson(append(item.apiUrl, '/v1/default/banks'), timeout, true);
        return result('ok', 'Hindsight 接口可达', '', { count: (Array.isArray(data) ? data : data?.banks)?.length ?? 0 });
      }
    }
  } catch (err) {
    if (integration === 'beszel' && [401,403].includes(err.httpStatus)) return result('warn', 'Beszel 需要登录', `HTTP ${err.httpStatus}`);
    const hint = { docker: '请检查 Docker 只读代理地址和容器列表权限', beszel: '请检查 Beszel 地址',
      tasks: '请检查 PowerShell 和任务查询权限', hindsight: '请检查 Hindsight API 地址',
      tailscale: `未检测到可用的 Tailscale CLI；当前认证模式：${runtime.authMode}`,
      backup: '请检查摘要路径、JSON 格式或 URL 安全限制（禁止元数据地址和重定向）' };
    return result('error', hint[integration], err.httpStatus ? `HTTP ${err.httpStatus}` : err.code || '连接失败或响应无效');
  }
}

async function bounded(work, timeout, fallback) {
  let timer;
  const expired = new Promise(resolve => { timer = setTimeout(resolve, timeout, fallback); });
  try { return await Promise.race([work, expired]); } finally { clearTimeout(timer); }
}

async function status(runtime, integrations, req) {
  const { authMode, standalone, ownerLogin, allowedOrigins } = runtime;
  const entries = Object.entries(integrations).map(async ([name, item]) => {
    const limitMs = name === 'tasks' ? 5000 : 2300;
    const state = await bounded(probe(name, item, runtime, req, limitMs), limitMs + 250, result('error', '检测超时'));
    return [name, { enabled: item.enabled ?? item.tailnetLockEnabled, ...state }];
  });
  const [states, limits] = await Promise.all([Promise.all(entries),
    integrations.docker.enabled && !['disabled', 'config'].includes(integrations.docker.limitsMode)
      ? bounded(dockerLimits(integrations.docker, defaultLimits(runtime), 2300), 2450, { yamlRules: [] }) : { yamlRules: [] }]);
  return { platform: process.platform, authMode, standalone, ownerLoginsCount: ownerLogin.split(',').filter(s => s.trim()).length,
    allowedOrigins: [...allowedOrigins], dockerLimitsYamlCount: limits.yamlRules.length, env: Object.fromEntries(states) };
}

function sshFailure({ code, killed, stderr = '' }) {
  if (code === 'ENOENT') return '本机未检测到 ssh 命令，请先安装 OpenSSH 客户端';
  if (killed || /timed out/i.test(stderr)) return '连接超时：请检查网络连通性、防火墙或端口号';
  if (/REMOTE HOST IDENTIFICATION HAS CHANGED/i.test(stderr)) return '远端主机指纹已变更：请联系管理员核实新指纹';
  if (/Host key verification failed/i.test(stderr)) return '未知主机指纹：请先在本机手动 ssh 确认一次，或将主机指纹策略改为 accept-new';
  if (/Could not resolve hostname/i.test(stderr)) return '无法解析主机名：请检查 IP/域名或本机 ~/.ssh/config 中是否存在该别名';
  if (/Connection refused/i.test(stderr)) return '连接被拒绝：请检查目标主机 SSH 服务是否启动及端口号';
  if (/Permission denied|publickey/i.test(stderr)) return 'SSH 免密认证失败：请先配置 ssh-copy-id 或填写已授权私钥路径（后台为非交互 BatchMode，不支持输密码）';
  return 'SSH 测试失败：请检查连接配置及远端是否支持执行命令';
}

async function testTelemetryHost(host) {
  if (host.type === 'local') {
    return { reachable: true, status: 'ok', summary: '本机环境就绪',
      detail: `${os.type()} ${os.release()} · ${os.cpus().length} 核 CPU · ${(os.totalmem() / 2 ** 30).toFixed(1)} GiB 内存` };
  }
  const { buildSshArgs } = await import('./telemetry-collector.mjs');
  const args = buildSshArgs(host, { connectTimeout: 4 });
  args.push('uname -srm && (command -v python3 || echo NO_PYTHON3)');
  try {
    const { stdout } = await run('ssh', args, { timeout: 6000, windowsHide: true });
    const lines = stdout.trim().split(/\r?\n/);
    if (!/\bpython3$/.test(lines.at(-1))) {
      return { reachable: true, status: 'warn', summary: 'SSH 已连通，但远端缺少 python3',
        detail: '远端采集依赖 python3，请在远端安装 python3 后重试' };
    }
    const uname = lines.at(-2) || '';
    const system = /^[a-zA-Z0-9._+ -]{1,160}$/.test(uname) ? uname : '远端主机';
    return { reachable: true, status: 'ok', summary: 'SSH 免密连接成功（Linux 环境就绪）', detail: `${system} · 已检测到 python3` };
  } catch (err) {
    return { reachable: false, status: 'error', summary: 'SSH 连接失败', detail: sshFailure(err) };
  }
}

export async function handlePortalIntegrationsRequest(req, res, deps) {
  const { runtime, configStore, sendJson, readJson, sub } = deps;
  const config = configStore.get(), { integrations } = config;
  const send = data => sendJson(res, 200, { ok: true, ...data });
  if (req.method === 'GET') {
    if (sub === '/integrations/status') return send(await status(runtime, integrations, req));
    if (sub === '/docker-limits') return send(await dockerLimits(integrations.docker, defaultLimits(runtime)));
    if (sub === '/backup-status') {
      const item = integrations.backup;
      const summary = item.enabled && item.mode !== 'disabled' ? await readBackup(item, runtime, req, 3000).catch(() => null) : null;
      return send(backupStatus(item, summary?.source ?? backupSource(item, runtime), summary?.data));
    }
  }
  if (req.method !== 'POST' || !['/integrations/test', '/telemetry/test-host'].includes(sub)) return sendJson(res, 405, { ok: false });
  if (!checkMutationCsrf(req, runtime)) return sendJson(res, 403, { ok: false, error: '请求未通过安全校验' });
  if (sub === '/telemetry/test-host') {
    const { host } = await readJson(req);
    if (!record(host) || !['local', 'ssh'].includes(host.type)) return sendJson(res, 400, { ok: false, error: '无效的遥测主机' });
    return send(await testTelemetryHost(host));
  }
  const { integration, override = {} } = await readJson(req);
  if (typeof integration !== 'string' || !Object.hasOwn(integrations, integration) || !record(override)) {
    return sendJson(res, 400, { ok: false, error: '无效集成或测试参数' });
  }
  const { validatePortalConfig } = await import('./portal-config.mjs');
  integrations[integration] = { ...integrations[integration], ...override };
  const item = validatePortalConfig(config).integrations[integration];
  return send({ integration, ...await probe(integration, item, runtime, req, integration === 'tasks' ? 6000 : 3000, { explicit: true }) });
}

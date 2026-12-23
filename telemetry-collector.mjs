import path from 'node:path';
import os from 'node:os';
import { readFileSync, statfsSync } from 'node:fs';
import { spawn, spawnSync } from 'node:child_process';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import { runtimeDir, snapshotStore } from './system-overview.mjs';

export const allowedIntervals = Object.freeze([3,5,10,15,30,60]);
const round = n => Math.round(n * 10) / 10;
const percent = (n, total) => total > 0 ? round(Math.min(100, Math.max(0, n * 100 / total))) : null;
function disk(mount, total, free, used = total - free) {
  const gb = bytes => round(bytes / 2**30);
  return { mount, label: mount, usedGb: gb(used), totalGb: gb(total), freeGb: gb(free), usedPct: percent(used, total) };
}
export function netRate(prev, next, interval) {
  const nics = next?.nics || [];
  const dt = next?.ts - prev?.ts;
  const rate = field => {
    if (!(dt > 0 && dt <= interval * 3000) || String(prev.nics) !== String(nics)) return 0;
    const bytes = BigInt(next[field]) - BigInt(prev[field]);
    return bytes < 0n ? 0 : Math.round(Number(bytes) * 1000 / dt);
  };
  return { rxBps: rate('rx'), txBps: rate('tx'), nics };
}
export function parseGpu(line) {
  const fields = line.split(',').map(s => s.trim());
  if (fields.length < 5) return null;
  const [utilPct, vramUsedMb, vramTotalMb, tempC] = fields.splice(-4).map(s => Number.isFinite(+s) ? +s : null);
  return { name: fields.join(', '), utilPct, vramUsedMb, vramTotalMb, tempC };
}
function cpuPct(prev, next) {
  if (!prev) return null;
  const total = next.total - prev.total;
  return percent(total - (next.idle - prev.idle), total);
}
function linuxNet() {
  const row = { ts: Date.now(), nics: [], rx: 0n, tx: 0n };
  try {
    for (const line of readFileSync('/proc/net/dev', 'utf8').split('\n').slice(2)) {
      const [name, rest] = line.trim().split(':');
      if (!rest || name === 'lo') continue;
      const fields = rest.trim().split(/\s+/);
      row.nics.push(name); row.rx += BigInt(fields[0]); row.tx += BigInt(fields[8]);
    }
    return row;
  } catch { return null; }
}
function localSample(prev, gpu, net, mounts) {
  const cpu = { total: 0, idle: 0 };
  for (const { times } of os.cpus()) {
    cpu.idle += times.idle;
    for (const n of Object.values(times)) cpu.total += n;
  }
  const disks = [];
  for (const drive of mounts || [path.parse(process.cwd()).root]) {
    try {
      const { blocks, bsize, bavail } = statfsSync(drive);
      disks.push(disk(drive, blocks * bsize, bavail * bsize));
    } catch { /* optional volume */ }
  }
  const memTotalMb = Math.round(os.totalmem() / 2**20), memUsedMb = memTotalMb - Math.round(os.freemem() / 2**20);
  return { cpu, sample: { cpuPct: cpuPct(prev, cpu), memUsedPct: percent(memUsedMb, memTotalMb), memUsedMb, memTotalMb,
    swapUsedPct: null, load1: process.platform === 'win32' ? null : os.loadavg()[0], uptimeSec: Math.trunc(os.uptime()), disks, gpu, net } };
}

// Fixed program, sent once per connection. Only an allowlisted numeric interval is interpolated.
const remote = `import json, os, re, select, sys, time
interval = int(sys.argv[1])
while True:
    with open("/proc/stat") as f:
        cpu = list(map(int, f.readline().split()[1:9]))
    with open("/proc/meminfo") as f:
        mem = {p[0][:-1]: int(p[1]) for p in map(str.split, f)}
    with open("/proc/loadavg") as f:
        load = float(f.read().split()[0])
    with open("/proc/uptime") as f:
        uptime = int(float(f.read().split()[0]))
    st = os.statvfs("/")
    total = st.f_blocks * st.f_frsize
    free = st.f_bavail * st.f_frsize
    used = (st.f_blocks - st.f_bfree) * st.f_frsize
    rx, tx, nics = 0, 0, []
    with open("/proc/net/dev") as f:
        for line in f.readlines()[2:]:
            nic, data = line.strip().split(":", 1)
            if re.match("^(lo|veth|docker|br-|virbr|tun|tap|tailscale|wg|cni|flannel|cali)", nic):
                continue
            nics.append(nic)
            fields = data.split()
            rx += int(fields[0])
            tx += int(fields[8])
    print(json.dumps(dict(ts=time.time_ns()//1000000, total=sum(cpu), idle=cpu[3]+cpu[4],
        mem=mem["MemTotal"], available=mem["MemAvailable"], swap=mem["SwapTotal"], swapFree=mem["SwapFree"],
        load=load, uptime=uptime, disk=[total,free,used], rx=str(rx), tx=str(tx), nics=sorted(nics))))
    while select.select([sys.stdin], [], [], interval)[0]:
        # Avoid buffering a second command past the next select.
        line = sys.stdin.buffer.raw.readline()
        if not line:
            sys.exit(0)
        value = line.strip()
        if value.isdigit() and 1 <= int(value) <= 300:
            interval = int(value)
            break`;

export function remoteSample(prev, row, interval) {
  const used = row.mem - row.available;
  return { cpuPct: cpuPct(prev, row), memUsedPct: percent(used, row.mem), memUsedMb: Math.round(used / 1024),
    memTotalMb: Math.round(row.mem / 1024), swapUsedPct: percent(row.swap - row.swapFree, row.swap), load1: row.load,
    uptimeSec: row.uptime, disks: [disk('/', ...row.disk)], gpu: null, net: netRate(prev, row, interval) };
}
function compact(s) {
  return { ts: s.ts, cpuPct: s.cpuPct, memUsedPct: s.memUsedPct, gpuUtilPct: s.gpu?.utilPct ?? null, gpuTempC: s.gpu?.tempC ?? null,
    vramUsedMb: s.gpu?.vramUsedMb ?? null, diskRootPct: s.disks[0]?.usedPct ?? null, netRxBps: s.net.rxBps, netTxBps: s.net.txBps };
}

function killTree(child) {
  if (!child) return;
  if (process.platform === 'win32' && child.pid && child.exitCode == null && child.signalCode == null) {
    try {
      const result = spawnSync('taskkill', ['/PID', String(child.pid), '/T', '/F'], {
        windowsHide: true, stdio: 'ignore', timeout: 3000
      });
      if (result.status === 0) return;
    } catch { /* Fall back to stopping the direct child. */ }
  }
  child.kill();
}

export function normalizeSshHost({ sshTarget, sshUser = '', sshPort = null, sshKeyPath = '', sshStrictHostKey = 'default' }) {
  function requireField(ok, field) {
    if (!ok) throw Object.assign(Error(`无效的 SSH 配置：${field}`), { statusCode: 400 });
  }
  requireField(typeof sshTarget === 'string' && /^(?!-)[a-zA-Z0-9._:@-]{1,128}$/.test(sshTarget), 'sshTarget');
  requireField(typeof sshUser === 'string' && /^(?!-)[a-zA-Z0-9._-]{0,64}$/.test(sshUser), 'sshUser');
  requireField(sshPort === null || Number.isInteger(sshPort) && sshPort >= 1 && sshPort <= 65535, 'sshPort');
  requireField(typeof sshKeyPath === 'string' && sshKeyPath.length <= 260 && !/^-|[\p{Cc}\u2028\u2029]/u.test(sshKeyPath), 'sshKeyPath');
  requireField(['default', 'accept-new', 'yes', 'no'].includes(sshStrictHostKey), 'sshStrictHostKey');
  return { sshTarget, sshUser, sshPort, sshKeyPath, sshStrictHostKey };
}

export function buildSshArgs(host, { connectTimeout = host.sshConnectTimeout ?? 8, aliveInterval = host.sshAliveInterval ?? 15 } = {}) {
  const { sshTarget, sshUser, sshPort, sshKeyPath, sshStrictHostKey } = normalizeSshHost(host);
  const args = ['-o', 'BatchMode=yes', '-o', `ConnectTimeout=${connectTimeout}`,
    '-o', `ServerAliveInterval=${aliveInterval}`, '-o', 'ServerAliveCountMax=3'];
  if (sshStrictHostKey !== 'default') args.push('-o', `StrictHostKeyChecking=${sshStrictHostKey}`);
  if (sshPort !== null) args.push('-p', String(sshPort));
  if (sshKeyPath) args.push('-i', sshKeyPath);
  if (sshUser && !sshTarget.includes('@')) args.push('-l', sshUser);
  return [...args, '--', sshTarget];
}

export function createTelemetryCollector({ dir = runtimeDir, spawnFn = spawn, emit = () => {}, now = Date.now,
  defaultHosts = [{ id: 'local', label: 'Local', type: 'local', gpu: 'auto' }], defaultDisks,
  telemetryConfig, hostsConfig, idleIntervalSec = 30, idleGraceMs = 60_000 } = {}) {
  const store = snapshotStore(dir, 'telemetry.json', 60000);
  const saved = store.load();
  let enabled, specs, requested = false, viewers;
  function validate(config) {
    const rows = config.hosts == null || (Array.isArray(config.hosts) && !config.hosts.length)
      ? defaultHosts : config.hosts;
    if (!Array.isArray(rows) || rows.length > 12 || new Set(rows.map(h => h.id)).size !== rows.length) throw Error('Invalid telemetry hosts');
    for (const h of rows) {
      if (typeof h.id !== 'string' || !/^[a-zA-Z0-9._-]{1,80}$/.test(h.id) || Object.hasOwn(Object.prototype, h.id)) throw Error('Invalid host ID');
      if (h.type === 'ssh') normalizeSshHost(h);
      if (!['ssh', 'local'].includes(h.type)) throw Error('Invalid host type');
    }
    enabled = config.enabled !== false;
    specs = structuredClone(rows.filter(h => h.enabled !== false));
  }
  validate(telemetryConfig || { hosts: hostsConfig });
  let intervalSec = [telemetryConfig?.intervalSec, saved.intervalSec, 5].find(v => allowedIntervals.includes(v));
  let effectiveIntervalSec = intervalSec, idleMode = false, idleTimer;
  let active = false, updatedAt = saved.updatedAt || null;
  const hosts = {}, samplers = [];
  const summary = () => ({ active, intervalSec, effectiveIntervalSec, idleMode });
  function updateCadence() {
    const next = idleMode ? Math.max(intervalSec, idleIntervalSec) : intervalSec;
    if (next === effectiveIntervalSec) return;
    effectiveIntervalSec = next;
    for (const sampler of samplers) sampler.retime();
  }
  function setActiveViewers(count) {
    viewers = count;
    if (!enabled) return;
    if (count > 0) {
      clearTimeout(idleTimer); idleTimer = null;
      idleMode = false;
      updateCadence();
    } else if (count === 0 && !idleMode && !idleTimer) {
      idleTimer = setTimeout(() => {
        idleTimer = null;
        idleMode = true;
        updateCadence();
      }, idleGraceMs).unref();
    }
  }
  function initialize() {
    const oldHosts = { ...hosts };
    for (const id of Object.keys(hosts)) delete hosts[id];
    for (const { id, label } of specs) {
      const old = oldHosts[id] || saved.hosts?.[id];
      hosts[id] = { id, label: label || id, lastSampleAt: old?.lastSampleAt || null, error: '', current: old?.current || null, history: old?.history?.slice(-720) || [] };
    }
  }
  initialize();
  const mark = () => store.mark(() => ({ intervalSec, updatedAt, hosts }));
  function record(id, data) {
    const h = hosts[id];
    updatedAt = h.lastSampleAt = new Date(now()).toISOString();
    h.current = { ...data, ts: updatedAt }; h.error = '';
    h.history.push(compact(h.current)); if (h.history.length > 720) h.history.shift();
    emit('telemetry:sample', { hostId: id, label: h.label, status: 'online', sample: h.current });
    mark();
  }
  function stream(file, argsForInterval, onLine, reset) {
    let child, retry, stopped = false, restarting = false, wait = 2000;
    function reconnect() {
      if (stopped) return;
      reset();
      retry = setTimeout(connect, Math.min(60000, wait * (1 + Math.random() * .25))).unref();
      wait = Math.min(60000, wait * 2);
    }
    function connect() {
      const stdin = file === 'nvidia-smi' ? 'ignore' : 'pipe';
      try { child = spawnFn(file, argsForInterval(effectiveIntervalSec), { windowsHide: true, stdio: [stdin,'pipe','ignore'] }); }
      catch { reconnect(); return; }
      child.stdin?.on('error', () => {}); // A control write may race a disconnect.
      const lines = createInterface({ input: child.stdout, crlfDelay: Infinity });
      lines.on('line', line => {
        if (stopped) return;
        try { onLine(line); wait = 2000; } catch { /* ignore banners or incomplete samples */ }
      });
      child.on('error', () => {}); // close also follows failed spawn
      child.once('close', () => {
        lines.close(); child = null;
        if (restarting && !stopped) { restarting = false; connect(); }
        else reconnect();
      });
    }
    samplers.push({
      retime() {
        if (!child || restarting) return;
        if (file === 'nvidia-smi') {
          // Only the GPU CLI lacks a control pipe. Reopen it after the old process exits.
          restarting = true; child.kill();
        } else child.stdin?.write(`${effectiveIntervalSec}\n`);
      },
      stop() { stopped = true; clearTimeout(retry); killTree(child); }
    });
    connect();
  }
  function startLocal(spec) {
    let cpu, counters, timer, gpu = null, net = netRate(null, null, effectiveIntervalSec);
    const gpuAvailable = spec.gpu === true || (spec.gpu === 'auto' && spawnSync('nvidia-smi', ['-L'], {
      stdio: 'ignore', windowsHide: true, timeout: 1500
    }).status === 0);
    if (gpuAvailable) stream('nvidia-smi', sec => ['--query-gpu=name,utilization.gpu,memory.used,memory.total,temperature.gpu',
      '--format=csv,noheader,nounits', '-l', String(sec)], line => { gpu = parseGpu(line); }, () => { gpu = null; });
    if (process.platform === 'win32' && (spec.useWinNetStream ?? spec.winNetStream) !== false) stream('python', sec => ['-u', fileURLToPath(new URL('./win-net-stream.py', import.meta.url)), String(sec)], line => {
      const row = JSON.parse(line); net = netRate(counters, row, effectiveIntervalSec); counters = row;
    }, () => { counters = null; net = netRate(null, null, effectiveIntervalSec); });
    function tick() {
      if (process.platform === 'linux') {
        const row = linuxNet(); net = netRate(counters, row, effectiveIntervalSec); counters = row;
      }
      const mounts = spec.disks?.length ? spec.disks : defaultDisks;
      const next = localSample(cpu, gpu, net, mounts); cpu = next.cpu; record(spec.id, next.sample);
    }
    function retime() {
      clearInterval(timer);
      timer = setInterval(tick, effectiveIntervalSec * 1000).unref();
    }
    tick(); retime();
    samplers.push({ retime, stop: () => clearInterval(timer) });
  }
  function start() {
    requested = true;
    if (active || !enabled) return;
    active = true;
    for (const spec of specs) {
      if (spec.type === 'local') { startLocal(spec); continue; }
      const { id } = spec;
      const args = buildSshArgs(spec);
      let prev;
      stream('ssh', sec => ['-T', ...args, `python3 -u -c '${remote}' ${sec}`], line => {
        const row = JSON.parse(line); record(id, remoteSample(prev, row, effectiveIntervalSec)); prev = row;
      }, () => {
        prev = null;
        const h = hosts[id];
        h.error = 'SSH 连接中断，等待重试';
        emit('telemetry:sample', { hostId: id, label: h.label, status: h.current ? 'stale' : 'offline', error: h.error });
      });
    }
  }
  function halt() {
    active = false;
    clearTimeout(idleTimer); idleTimer = null;
    for (const sampler of samplers.splice(0)) {
      try { sampler.stop(); } catch { /* Always release the other streams and timer. */ }
    }
  }
  function snapshot(host = 'all', history = 180) {
    if (host !== 'all' && !Object.hasOwn(hosts, host)) throw Object.assign(Error('无效主机'), { statusCode: 400 });
    const rows = {};
    for (const h of Object.values(hosts)) {
      if (host !== 'all' && h.id !== host) continue;
      const age = now() - Date.parse(h.lastSampleAt);
      const status = !h.current ? (h.error ? 'offline' : 'connecting') : age > effectiveIntervalSec * 6000 ? 'offline'
        : h.error || age > effectiveIntervalSec * 2500 ? 'stale' : 'online';
      rows[h.id] = { ...h, status, history: history > 0 ? h.history.slice(-Math.min(history, 720)) : [] };
    }
    return { ok: true, intervalSec, effectiveIntervalSec, idleMode, allowedIntervals, updatedAt, hosts: rows };
  }
  return { start, snapshot, health: summary, summary, setActiveViewers,
    async configure(seconds) {
      if (!allowedIntervals.includes(seconds)) throw Object.assign(Error('无效采样间隔'), { statusCode: 400 });
      if (seconds !== intervalSec) {
        intervalSec = seconds; updateCadence();
        mark(); await store.flush(); emit('telemetry:config', { intervalSec });
      }
      return { ok: true, intervalSec };
    },
    reload(next) {
      // Compare complete host specs, including SSH identity, port and fingerprint policy.
      const previous = JSON.stringify([enabled, specs]);
      validate(next);
      const changed = previous !== JSON.stringify([enabled, specs]);
      if (changed) { halt(); initialize(); }
      if (allowedIntervals.includes(next.intervalSec)) intervalSec = next.intervalSec;
      updateCadence();
      if (changed && requested) { start(); setActiveViewers(viewers); }
      return summary();
    },
    async stop() { requested = false; halt(); await store.flush(); }
  };
}

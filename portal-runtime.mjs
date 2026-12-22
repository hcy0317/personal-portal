import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { isIPv4 } from 'node:net';

export const AUTH_MODES = Object.freeze(['tailscale', 'loopback', 'header', 'none']);
export const PROFILES = Object.freeze(['starter', 'custom']);
const split = s => (s instanceof Set ? [...s] : Array.isArray(s) ? s : String(s || '').split(',')).map(x => x.trim()).filter(Boolean);

export function resolvePortalRuntime(overrides = {}) {
  const env = process.env, standalone = overrides.standalone ?? true;
  const requested = overrides.profile || env.PORTAL_PROFILE;
  let profile = requested || 'starter';
  const authMode = overrides.authMode || env.PORTAL_AUTH_MODE || 'none';
  const portalRoot = path.resolve(overrides.portalRoot || fileURLToPath(new URL('.', import.meta.url)));
  const dataDir = path.resolve(overrides.dataDir || env.PORTAL_DATA_DIR || env.PORTAL_STATE_DIR || env.PORTAL_RUNTIME_DIR ||
    path.join(portalRoot, 'data'));
  const file = name => path.join(dataDir, name), configFile = file('portal-config.json');
  if (!requested) { try { if (existsSync(configFile)) profile = JSON.parse(readFileSync(configFile, 'utf8').replace(/^\uFEFF/, '')).profile || profile; } catch { /* ignore missing or restricted config */ } }
  if (!PROFILES.includes(profile) || !AUTH_MODES.includes(authMode)) throw Error('Invalid portal profile or auth mode');
  const healthLogsDir = overrides.healthLogsDir || env.PORTAL_HEALTH_LOGS_DIR || file('logs');
  const paths = { portalRoot, siteDir: overrides.siteDir || path.join(portalRoot, 'site'), dataDir, configFile,
    cardPrefsFile: env.PORTAL_CARD_PREFS_FILE || file('card-prefs.json'), monitorsFile: file('monitors.json'),
    telemetryFile: file('telemetry.json'), channelsFile: file('channels.json'),
    faviconDir: file('favicons'), healthLogsDir, extensionsDir: file('extensions') };
  const host = overrides.host || env.PORTAL_HOST || '127.0.0.1';
  const customShell = env.PORTAL_ALLOW_CUSTOM_SHELL === '1' || (env.PORTAL_ALLOW_CUSTOM_SHELL !== '0' &&
    (authMode !== 'none' || ['127.0.0.1', '::1', 'localhost'].includes(host)));
  const capabilities = { dockerOverview: false, tasksOverview: false, healthLogs: existsSync(healthLogsDir),
    ...overrides.capabilities, actions: false, tailnetLock: false, hindsightModels: false, hasInfraOps: false, customShell };
  const ownerLogin = overrides.ownerLogin || env.PORTAL_OWNER_LOGIN || '';
  const trustProxy = overrides.trustProxy ?? env.PORTAL_TRUST_PROXY === '1';
  const publicOrigin = overrides.publicOrigin || env.PORTAL_PUBLIC_ORIGIN;
  const allowedOrigins = buildAllowedOrigins({ extraOrigins: overrides.allowedOrigins || env.PORTAL_ALLOWED_ORIGINS, publicOrigin });
  return { standalone, profile, authMode, dataDir, paths, capabilities, ownerLogin, trustProxy, publicOrigin, allowedOrigins,
    allowSameHost: overrides.allowSameHostOrigin ?? standalone, authHeader: overrides.authHeader || env.PORTAL_AUTH_HEADER || 'remote-user',
    allowUsers: overrides.allowUsers ?? env.PORTAL_AUTH_ALLOW_USERS, allowLoopback: overrides.allowLoopback ?? env.PORTAL_AUTH_ALLOW_LOOPBACK === '1' };
}

export function createAuthChecker(runtime) {
  const mode = runtime.authMode, users = split(mode === 'tailscale' ? runtime.ownerLogin : runtime.allowUsers).map(x => x.toLowerCase());
  return req => {
    const headers = req.headers, ip = (req.socket?.remoteAddress || '').replace(/^::ffff:/i, '');
    const local = ip === '::1' || (isIPv4(ip) && ip.startsWith('127.'));
    const direct = local && !Object.keys(headers).some(k => /^(?:forwarded$|x-forwarded-|x-real-ip$|via$)/i.test(k));
    const ok = actor => ({ ok: true, actor, mode });
    if (mode === 'none') return ok('local');
    if (mode === 'tailscale' || mode === 'header') {
      const key = mode === 'tailscale' ? 'tailscale-user-login' : runtime.authHeader.toLowerCase();
      const actor = String(headers[key] || '').trim().toLowerCase();
      if (actor && !/[,\r\n]/.test(actor) && ((mode === 'header' && !users.length) || users.includes(actor))) return ok(actor);
      if (!actor && (mode === 'tailscale' ? local && !('x-forwarded-for' in headers) : runtime.allowLoopback && direct)) return ok('localhost');
    } else if (mode === 'loopback' && direct) return ok('localhost');
    return { ok: false, actor: null, mode, reason: '身份无权操作' };
  };
}

function validOrigin(value) {
  try { return typeof value === 'string' && /^https?:\/\//.test(value) && new URL(value).origin === value; }
  catch { return false; }
}
export function buildAllowedOrigins({ extraOrigins, publicOrigin } = {}) {
  const origins = new Set();
  for (const origin of [...split(extraOrigins), ...split(publicOrigin)]) {
    const normalized = origin.replace(/\/$/, '');
    if (!validOrigin(normalized)) throw Error('Invalid portal origin');
    origins.add(normalized);
  }
  return origins;
}
export function isSameHostOrigin(req, origin, { trustProxy = false } = {}) {
  if (!validOrigin(origin)) return false;
  const h = req.headers, host = (trustProxy && h['x-forwarded-host']) || h.host;
  const proto = (trustProxy && h['x-forwarded-proto']) || (req.socket?.encrypted ? 'https' : 'http');
  if (!host || !/^[a-z0-9.[\]:_-]+$/i.test(host) || !['https', 'http'].includes(proto)) return false;
  try { return new URL(`${proto}://${host}`).origin === origin; } catch { return false; }
}
export function checkPortalOrigin(req, opts = {}) {
  const { origin, 'sec-fetch-site': site } = req.headers;
  if (site !== undefined && !['same-origin', 'none'].includes(site)) return false;
  return origin === undefined || (validOrigin(origin) && (new Set(opts.allowedOrigins).has(origin) ||
    !!(opts.allowSameHost ?? opts.allowSameHostOrigin) && isSameHostOrigin(req, origin, opts)));
}
export function checkMutationCsrf(req, opts = {}) {
  return req.headers['x-portal-action'] === '1' && checkPortalOrigin(req, opts);
}

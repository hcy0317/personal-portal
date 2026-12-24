import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { isIPv4 } from 'node:net';
import { timingSafeEqual } from 'node:crypto';

export const AUTH_MODES = Object.freeze(['tailscale', 'loopback', 'header', 'none']);
export const PROFILES = Object.freeze(['starter', 'custom']);
const profiles = new Set(PROFILES);
export function registerRuntimeProfile(name) {
  if (typeof name !== 'string' || !/^[a-z0-9][a-z0-9_-]{0,31}$/.test(name)) throw Error('Invalid portal profile');
  profiles.add(name);
}
export const isValidProfile = name => profiles.has(name);
const resolveDefault = (value, ctx) => typeof value === 'function' ? value(ctx) : value;
const split = s => (s instanceof Set ? [...s] : Array.isArray(s) ? s : String(s || '').split(',')).map(x => x.trim()).filter(Boolean);

export function resolvePortalRuntime(overrides = {}) {
  const env = process.env, standalone = overrides.standalone ?? true;
  for (const name of overrides.extraProfiles ?? []) registerRuntimeProfile(name);
  const requested = overrides.profile || env.PORTAL_PROFILE;
  let profile = requested || overrides.defaultProfile || 'starter';
  const authMode = overrides.authMode || env.PORTAL_AUTH_MODE || overrides.defaultAuthMode || 'none';
  const portalRoot = path.resolve(overrides.portalRoot || fileURLToPath(new URL('.', import.meta.url)));
  const ctx = { env, standalone, portalRoot, profile, authMode };
  const dataDir = path.resolve(overrides.dataDir || env.PORTAL_DATA_DIR || env.PORTAL_STATE_DIR || env.PORTAL_RUNTIME_DIR ||
    resolveDefault(overrides.defaultDataDir, ctx) || path.join(portalRoot, 'data'));
  const file = name => path.join(dataDir, name), configFile = file('portal-config.json');
  if (!requested) { try { if (existsSync(configFile)) profile = JSON.parse(readFileSync(configFile, 'utf8').replace(/^\uFEFF/, '')).profile || profile; } catch { /* ignore missing or restricted config */ } }
  if (!isValidProfile(profile) || !AUTH_MODES.includes(authMode)) throw Error('Invalid portal profile or auth mode');
  Object.assign(ctx, { profile, dataDir });
  const isLegacyProfile = !!resolveDefault(overrides.isLegacyProfile, profile);
  const healthLogsDir = overrides.healthLogsDir || env.PORTAL_HEALTH_LOGS_DIR ||
    resolveDefault(overrides.defaultHealthLogsDir, ctx) || file('logs');
  const paths = { portalRoot, siteDir: overrides.siteDir || path.join(portalRoot, 'site'), dataDir, configFile,
    cardPrefsFile: env.PORTAL_CARD_PREFS_FILE || file('card-prefs.json'), monitorsFile: file('monitors.json'),
    telemetryFile: file('telemetry.json'), channelsFile: file('channels.json'), dispatchTokenFile: file('dispatch-token'),
    faviconDir: file('favicons'), healthLogsDir, extensionsDir: file('extensions'),
    siteOverlayDir: overrides.siteOverlayDir ?? null, builtinExtensionsDir: overrides.builtinExtensionsDir ?? null,
    ...overrides.extraPaths };
  const host = overrides.host || env.PORTAL_HOST || '127.0.0.1';
  const customShell = env.PORTAL_ALLOW_CUSTOM_SHELL === '1' || (env.PORTAL_ALLOW_CUSTOM_SHELL !== '0' &&
    ((!standalone && overrides.defaultCustomShellWhenNonStandalone) || authMode !== 'none' || ['127.0.0.1', '::1', 'localhost'].includes(host)));
  const capabilities = { dockerOverview: false, tasksOverview: false, healthLogs: existsSync(healthLogsDir),
    actions: false, tailnetLock: false, hindsightModels: false, hasInfraOps: false, ...overrides.capabilities, customShell };
  const ownerVars = overrides.ownerLoginEnvVars ?? ['PORTAL_OWNER_LOGIN'];
  const ownerLogin = overrides.ownerLogin || ownerVars.map(key => env[key]).find(Boolean) ||
    resolveDefault(overrides.defaultOwnerLogin, { ...ctx, paths }) || '';
  const trustProxy = overrides.trustProxy ?? env.PORTAL_TRUST_PROXY === '1';
  const publicOrigin = overrides.publicOrigin || env.PORTAL_PUBLIC_ORIGIN;
  const allowedOrigins = buildAllowedOrigins({ extraOrigins: overrides.allowedOrigins || env.PORTAL_ALLOWED_ORIGINS, publicOrigin,
    defaultOrigins: overrides.defaultAllowedOrigins, includeDefaults: overrides.includeDefaultOrigins });
  return { standalone, profile, authMode, dataDir, paths, capabilities, ownerLogin, trustProxy, publicOrigin, allowedOrigins,
    isLegacyProfile, defaultGatewayOrigin: overrides.defaultGatewayOrigin || '',
    allowSameHost: overrides.allowSameHostOrigin ?? standalone, authHeader: overrides.authHeader || env.PORTAL_AUTH_HEADER || 'remote-user',
    allowUsers: overrides.allowUsers ?? env.PORTAL_AUTH_ALLOW_USERS, allowLoopback: overrides.allowLoopback ?? env.PORTAL_AUTH_ALLOW_LOOPBACK === '1' };
}

export function checkDispatchToken(req, runtime) {
  const bearer = /^Bearer ([^\s]+)$/i.exec(req.headers.authorization ?? '');
  if (!bearer) return false;
  let token = process.env.PORTAL_DISPATCH_TOKEN;
  if (token === undefined) {
    try { token = readFileSync(runtime.paths.dispatchTokenFile, 'utf8'); }
    catch { return false; }
  }
  token = token.trim();
  if (token.length < 32) return false;
  const expected = Buffer.from(token), actual = Buffer.from(bearer[1]);
  return actual.length === expected.length && timingSafeEqual(actual, expected);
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
export function buildAllowedOrigins({ extraOrigins, publicOrigin, defaultOrigins = [], includeDefaults = true } = {}) {
  const origins = new Set();
  for (const origin of [...(includeDefaults ? split(defaultOrigins) : []), ...split(extraOrigins), ...split(publicOrigin)]) {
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

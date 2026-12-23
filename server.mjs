#!/usr/bin/env node
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { access, constants, mkdir, readFile, realpath } from 'node:fs/promises';
import { resolvePortalRuntime } from './portal-runtime.mjs';
import { createPortalApp } from './action-runner.mjs';

const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.webp': 'image/webp',
  '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };
const logs = new Map([['/api/health-summary.json', 'last-health-check.json'], ['/api/service-watch.json', 'last-service-watch.json']]);
function fail(res, status) { res.writeHead(status); res.end(); }
function renderIndex(data, { configStore, channelStore, runtime }) {
  const config = configStore.get();
  config.notifications.channels = channelStore.summary();
  const { authMode, standalone, capabilities } = runtime;
  const bootstrap = JSON.stringify({ config, persisted: configStore.isPersisted(),
    runtime: { profile: config.profile, authMode, standalone, capabilities } }).replaceAll('<', '\\u003c');
  let html = data.toString('utf8');
  const escape = text => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
  const s = config.site;
  if (!runtime.isLegacyProfile) html = html.replace(/<title>[^<]*<\/title>/i, () => `<title>${escape(s.title)}</title>`)
    .replace(/<link rel="icon" [^>]*>/i, () => `<link rel="icon" href="${escape(s.faviconUrl || '/icon-192.png')}">`)
    .replace(/(<meta name="apple-mobile-web-app-title" content=")[^"]*/i, (_, start) => start + escape(s.shortTitle || s.title))
    .replace(/(<div class="brand-mark">)[^<]*/, (_, start) => start + escape(s.logoEmoji || s.shortTitle))
    .replace(/(<span id="greeting">)[^<]*/, (_, start) => start + escape(s.title))
    .replace(/(<span class="net-pill">)[^<]*/, (_, start) => start + escape(s.networkBadge))
    .replace(/(<div id="clock-line"[^>]*>)[^<]*/, (_, start) => start + escape(s.subtitle));
  return Buffer.from(html.replace('</head>', () => `<script id="portal-bootstrap">window.__PORTAL_BOOTSTRAP__=${bootstrap};</script></head>`));
}
async function serve(req, res, root, name, extension = false, app) {
  const suffix = path.extname(name).toLowerCase();
  if (!Object.hasOwn(types, suffix) || (extension && !['.js','.css','.svg','.png'].includes(suffix))) return fail(res, 404);
  let base, file;
  for (const dir of [root].flat().filter(Boolean)) {
    try {
      base = await realpath(dir);
      file = await realpath(path.resolve(base, name));
      break;
    } catch (err) { if (err.code !== 'ENOENT' && err.code !== 'ENOTDIR') throw err; }
  }
  if (!file) return fail(res, 404);
  const relative = path.relative(base, file);
  if (path.isAbsolute(relative) || relative.split(path.sep).some(p => p.startsWith('.'))) return fail(res, 403);
  let data = await readFile(file);
  if (app && name === 'index.html') data = renderIndex(data, app);
  res.writeHead(200, { 'Content-Type': types[suffix], 'Content-Length': data.length, 'Cache-Control': 'no-cache',
    'X-Content-Type-Options': 'nosniff' });
  res.end(req.method === 'HEAD' ? undefined : data);
}

export async function createStandaloneServer(options = {}) {
  const host = options.host || process.env.PORTAL_HOST || '127.0.0.1';
  const port = Number(options.port ?? process.env.PORTAL_PORT ?? 8080);
  const { createApp = createPortalApp, resolveRuntime = resolvePortalRuntime } = options;
  const runtime = options.runtime || await resolveRuntime({ ...options, standalone: true, allowSameHostOrigin: true });
  const { paths, authMode } = runtime;
  try {
    await mkdir(paths.dataDir, { recursive: true });
    await access(paths.dataDir, constants.W_OK);
  } catch {
    console.error(`门户数据目录不可写：${paths.dataDir}。请检查挂载权限，容器宿主机可执行 chown -R 1000:1000 <数据目录>。`);
  }
  const app = await createApp({ ...options, standalone: true, runtime, host, port });
  const server = http.createServer(async (req, res) => {
    try {
      // Inspect the original path before URL normalization erases dot segments.
      const raw = req.url.split('?')[0];
      let pathname;
      try { pathname = decodeURIComponent(raw); } catch { return fail(res, 400); }
      if (!pathname.startsWith('/') || pathname.includes('//') || /[\\%?#\p{Cc}]/u.test(pathname) ||
          pathname.split('/').some(p => p.startsWith('.') || /[. ]$/.test(p))) return fail(res, 403);
      if (/^\/(?:api\/(?:portal|actions)|portal)(?:\/|$)/.test(raw)) return await app.handle(req, res);
      if (pathname.includes(':')) return fail(res, 403);
      if (!app.checkAuth(req).ok) return fail(res, 403);
      if (!['GET','HEAD'].includes(req.method)) return fail(res, 405);
      if (pathname === '/manifest.webmanifest') {
        res.writeHead(200, { 'Content-Type': 'application/manifest+json', 'Cache-Control': 'no-cache' });
        return res.end(JSON.stringify(app.configStore.buildManifest()));
      }
      if (logs.has(pathname)) return await serve(req, res, paths.healthLogsDir, logs.get(pathname));
      if (pathname.startsWith('/extensions/')) return await serve(req, res, [paths.extensionsDir, paths.builtinExtensionsDir], pathname.slice(12), true);
      return await serve(req, res, [options.siteOverlayDir ?? paths.siteOverlayDir, paths.siteDir], pathname === '/' ? 'index.html' : pathname.slice(1), false, app);
    } catch { return fail(res, 404); }
  });
  let closing;
  function stop() { return closing ??= app.close(); }
  server.once('listening', () => {
    const addr = server.address();
    if (authMode === 'none' && !['127.0.0.1','::1'].includes(addr.address)) {
      console.warn('⚠ SECURITY WARNING: 门户正在非回环地址监听，未启用身份验证，任何可访问者都能修改配置！');
    }
    app.start();
  });
  server.once('close', () => void stop());
  async function shutdown() {
    const closed = server.listening ? new Promise(resolve => server.close(resolve)) : Promise.resolve();
    await Promise.all([closed, stop()]);
  }
  return Object.assign(server, { app, server, shutdown });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const server = await createStandaloneServer();
  const { host, port } = server.app;
  server.listen(port, host, () => console.log(`Portal: http://${host}:${server.address().port}`));
  for (const signal of ['SIGINT','SIGTERM']) process.once(signal, () => void server.shutdown());
}

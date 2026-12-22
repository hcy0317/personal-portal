// Personal Portal — 声明式节点共享直连。门户清单仅用于展示和探活。
import { readFileSync } from "node:fs";
import { isIP } from "node:net";

const DNS_HOST_RE = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/;
const EGRESS_NAME_RE = /^[a-z0-9][a-z0-9-]{0,31}$/;
const PORTAL_TAG_RE = /^@portal(?:\s|$)/i;
const PORTAL_BODY_RE = /^@portal\s+(.+)$/i;
const PORTAL_PATH_RE = /^\/[A-Za-z0-9._~/?#=&%-]{0,120}$/;
const UNSAFE_TEXT_RE = /[\u0000-\u001f\u007f<>]/;
const DEFAULT_CACHE_TTL_MS = 15_000;

export function isValidDnsHost(host) {
  if (typeof host !== "string") return false;
  const normalized = host.toLowerCase();
  if (normalized.length > 253 || !DNS_HOST_RE.test(normalized)) return false;
  if (isIP(normalized) !== 0) return false;
  const tld = normalized.slice(normalized.lastIndexOf(".") + 1);
  return !/^\d+$/.test(tld);
}

function matchesHostList(host, hostSet) {
  for (const denied of hostSet) {
    if (host === denied || host.endsWith(`.${denied}`)) return true;
  }
  return false;
}

export function parseCollabPortalEntries(text, excludeDomains = []) {
  const deniedHosts = new Set(excludeDomains.map(s => s.toLowerCase()));
  const seenHosts = new Set();
  const pending = [];

  for (const rawLine of String(text || "").split(/\r?\n/)) {
    const raw = rawLine.trim();
    if (!raw || raw.startsWith("#")) continue;

    const hashIdx = raw.indexOf("#");
    const rulePart = (hashIdx === -1 ? raw : raw.slice(0, hashIdx)).trim().toLowerCase();
    const comment = hashIdx === -1 ? "" : raw.slice(hashIdx + 1).trim();
    if (!rulePart) continue;

    if (rulePart.startsWith("!")) {
      const denied = rulePart.slice(1);
      if (isValidDnsHost(denied)) deniedHosts.add(denied);
      continue;
    }

    if (rulePart.startsWith(".")) continue;

    const tokens = rulePart.split(/\s+/);
    const host = tokens[0];
    if (!isValidDnsHost(host) || seenHosts.has(host)) continue;

    let egress = "default";
    let upstream = null;
    let idx = 1;

    if (idx < tokens.length && tokens[idx].startsWith("@")) {
      const name = tokens[idx].slice(1);
      if (!EGRESS_NAME_RE.test(name)) continue;
      egress = name;
      idx += 1;
    }

    if (idx < tokens.length && tokens[idx] === "->") {
      if (idx + 1 >= tokens.length || !isValidDnsHost(tokens[idx + 1])) continue;
      upstream = tokens[idx + 1];
      idx += 2;
    }

    if (idx !== tokens.length) continue;
    seenHosts.add(host);

    if (!PORTAL_TAG_RE.test(comment)) continue;


    const match = PORTAL_BODY_RE.exec(comment);
    if (!match) continue;
    const parts = match[1].split("|").map((part) => part.trim());
    if (parts.length < 1 || parts.length > 3) continue;

    const [name, desc = "", rawPath = ""] = parts;
    if (!name || name.length > 40 || UNSAFE_TEXT_RE.test(name)) continue;
    if (desc.length > 120 || UNSAFE_TEXT_RE.test(desc)) continue;

    const path = rawPath || "/";
    if (!PORTAL_PATH_RE.test(path) || path.includes("..") || path.includes("//")) continue;

    pending.push({
      id: `collab:${host}`,
      host,
      egress,
      upstream,
      name,
      desc: desc || "外部共享服务",
      path,
      url: `https://${host}${path}`,
      tier: "collab"
    });
  }

  return pending.filter((item) => !matchesHostList(item.host, deniedHosts));
}

let cachedCatalog = null;
let cachedAt = 0;

export function clearCollabPortalCache() {
  cachedCatalog = null;
  cachedAt = 0;
}

let cachedKey;
export async function loadCollabPortalCatalog({ forceFresh = false, cacheTtlMs = DEFAULT_CACHE_TTL_MS,
  mode = 'disabled', filePath, inlineSites = '', excludeDomains } = {}) {
  if (mode === 'disabled') return { ok: true, source: mode, rev: '', count: 0, entries: [], error: '', cached: false };
  const key = JSON.stringify([mode, filePath, inlineSites, excludeDomains]);
  if (!forceFresh && cachedKey === key && cachedCatalog && Date.now() - cachedAt < cacheTtlMs) {
    return { ...cachedCatalog, cached: true };
  }

  try {
    const entries = parseCollabPortalEntries(mode === 'inline' ? inlineSites : readFileSync(filePath, 'utf8'), excludeDomains);
    cachedCatalog = { ok: true, source: mode, rev: "", count: entries.length, entries, error: "", cached: false };
  } catch (err) {
    cachedCatalog = { ok: false, source: "error", rev: "", count: 0, entries: [], error: err.message, cached: false };
  }
  cachedKey = key;
  cachedAt = Date.now();
  return cachedCatalog;
}

(function () {
  "use strict";

  function cssEsc(s) { return (typeof CSS !== "undefined" && typeof CSS.escape === "function") ? CSS.escape(String(s)) : String(s).replace(/["\\]/g, "\\$&"); }
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c];
    });
  }

  const DEFAULT_CUSTOM_BG = "linear-gradient(135deg,#0d9488,#0284c7)";
  function sanitizeCssBg(raw, fallback) {
    const def = fallback || DEFAULT_CUSTOM_BG;
    if (typeof raw !== "string") return def;
    const v = raw.trim();
    if (!v || v.length > 160) return def;
    if (/["';<>\\{}]|url\s*\(|expression\s*\(|javascript:|data:|@import/i.test(v)) return def;
    const hexRe = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/;
    const rgbRe = /^rgba?\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}(?:\s*,\s*(?:0|1|0?\.\d+))?\s*\)$/i;
    const gradRe = /^linear-gradient\(\s*(?:\d{1,3}deg|to\s+(?:top|bottom|left|right)(?:\s+(?:top|bottom|left|right))?)\s*(?:,\s*(?:#[0-9a-fA-F]{3,8}|rgba?\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}(?:\s*,\s*(?:0|1|0?\.\d+))?\s*\))(?:\s+\d{1,3}%)?){2,6}\s*\)$/i;
    if (hexRe.test(v) || rgbRe.test(v) || gradRe.test(v)) return v;
    return def;
  }

  function t(key, vars, fallback) {
    if (typeof window !== "undefined" && window.PortalI18n && typeof window.PortalI18n.t === "function") {
      return window.PortalI18n.t(key, vars);
    }
    return fallback !== undefined ? fallback : key;
  }
  function tx(zh, en, vars) {
    if (typeof window !== "undefined" && window.PortalI18n && typeof window.PortalI18n.tx === "function") {
      return window.PortalI18n.tx(zh, en, vars);
    }
    return zh;
  }
  function localeTag() {
    return (typeof window !== "undefined" && window.PortalI18n && typeof window.PortalI18n.getLocale === "function") ? window.PortalI18n.getLocale() : "zh-CN";
  }

  function fmtClock(iso) {
    if (!iso) return "";
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return String(iso);
    return d.toLocaleString(localeTag(), { month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false });
  }

  function fmtDuration(sec) {
    if (sec == null || sec === "") return tx("进行中", "Ongoing");
    const n = Number(sec);
    if (!Number.isFinite(n) || n < 0) return tx("进行中", "Ongoing");
    if (n < 60) return Math.round(n) + tx("秒", "s");
    const m = Math.floor(n / 60);
    if (m < 60) return m + tx("分", "m") + (n % 60 ? (Math.round(n % 60) + tx("秒", "s")) : "");
    const h = Math.floor(m / 60);
    return h + tx("小时", "h") + (m % 60 ? (m % 60) + tx("分", "m") : "");
  }

  function getIntervalPresets() {
    return [
      { sec: 30, label: tx("每 30 秒", "Every 30s") },
      { sec: 60, label: tx("每 1 分钟", "Every 1m") },
      { sec: 300, label: tx("每 5 分钟", "Every 5m") },
      { sec: 900, label: tx("每 15 分钟", "Every 15m") },
      { sec: 1800, label: tx("每 30 分钟", "Every 30m") },
      { sec: 2700, label: tx("每 45 分钟", "Every 45m") },
      { sec: 3600, label: tx("每 1 小时", "Every 1h") },
      { sec: 7200, label: tx("每 2 小时", "Every 2h") },
      { sec: 21600, label: tx("每 6 小时", "Every 6h") }
    ];
  }

  const STATUS_CODE_PRESETS = [
    "200-399",
    "200-399,401",
    "200-399,401,403"
  ];

  function getChannelTypeMeta(type) {
    const clsMap = {
      webhook: "ch-webhook", feishu: "ch-feishu", slack: "ch-slack", discord: "ch-discord",
      telegram: "ch-telegram", ntfy: "ch-ntfy", bark: "ch-bark", wecom: "ch-wecom", dingtalk: "ch-dingtalk"
    };
    const key = String(type || "webhook");
    if (Object.prototype.hasOwnProperty.call(clsMap, key)) {
      return { label: t("channel.short." + key, null, key), cls: clsMap[key] };
    }
    return { label: String(type || tx("通知", "Alert")), cls: "ch-webhook" };
  }

  const state = {
    loaded: false, loadError: false,
    monitors: new Map(), // id -> monitor object
    incidentsByMonitor: new Map(), // id -> incidents[]
    globalMutedUntil: null,
    summary: null,
    sse: null,
    sseReconnectTimer: null,
    sseBackoffMs: 1000,
    sseHadDisconnect: false,
    activeSheetSvcId: null,
    activeSheetSvc: null,
    activeSheetExtTabs: [],
    activeSheetTab: "overview", // "overview" | "monitor" | "edit" | custom ext tab
    policyDirty: false,
    policyDraft: null,
    policyRenderedSvcId: null,
    channels: [],
    channelsLoaded: false,
    channelsSummary: null,
    channelsSavingIds: new Set(),
    testingMonitors: new Set(),
    addMonitorDraft: null,
    initialized: false
  };

  function toast(msg) {
    if (typeof window.showToast === "function") window.showToast(msg);
  }

  function isModuleOn(key) {
    return !(window.PortalConfig && typeof window.PortalConfig.isModuleEnabled === "function" && !window.PortalConfig.isModuleEnabled(key));
  }

  function isCapOn(key) {
    if (!window.PortalConfig || typeof window.PortalConfig.getRuntime !== "function") return true;
    const rt = window.PortalConfig.getRuntime();
    if (!rt || !rt.capabilities || !Object.prototype.hasOwnProperty.call(rt.capabilities, key)) return true;
    return Boolean(rt.capabilities[key]);
  }

  function getMonitor(id) {
    return state.monitors.get(id) || null;
  }

  function getCustomServices(opts = {}) {
    const out = [];
    state.monitors.forEach(function (m) {
      if (!m || m.tier === "collab" || (m.hidden === true && !opts.includeHidden)) return;
      let host = m.host || "";
      if (!host && m.url) {
        try { host = new URL(m.url).host; } catch (_) { host = m.url; }
      }
      out.push({
        id: m.id, group: m.group || "ops", name: m.name || m.id, probe: m.id,
        url: m.linkUrl || m.url, probeUrl: m.url, linkUrl: m.linkUrl || "", type: m.type || "http",
        host, hostChip: m.hostChip || "", auth: m.auth || "", tags: m.tags || [],
        icon: m.icon || "", iconBg: m.iconBg || "", bg: sanitizeCssBg(m.iconBg, DEFAULT_CUSTOM_BG),
        desc: m.desc || "", detail: m.detail || "", tip: m.tip || "", cli: m.cli || "",
        actions: m.actions || [], hidden: m.hidden === true, custom: m.custom !== false, tier: m.tier || "custom"
      });
    });
    return out;
  }

  function getAllUserMonitors(opts = {}) {
    return getCustomServices({ includeHidden: true, ...opts });
  }

  function getCollabMonitors(opts = {}) {
    return Array.from(state.monitors.values()).filter(m => m.tier === "collab" && (opts.includeHidden !== false || !m.hidden));
  }

  function getCustomMonitorsSignature() {
    return JSON.stringify([getAllUserMonitors(), getCollabMonitors().map(m => [m.id, m.name, m.url, m.hidden])]);
  }

  function syncMonitorCards() {
    window.__portalSyncServices?.();
    window.PortalSettings?.onMonitorsChanged?.();
  }

  async function mutateMonitor(id, method, patch) {
    const res = await fetch("/api/actions/monitors/" + encodeURIComponent(id), {
      method, headers: { "X-Portal-Action": "1", ...(patch !== undefined && { "Content-Type": "application/json" }) },
      ...(patch !== undefined && { body: JSON.stringify(patch) })
    });
    const data = await res.json().catch(() => null);
    if (!res.ok || !data?.ok || (method === "PATCH" && !data.monitor)) throw new Error(data?.error || ("HTTP " + res.status));
    if (method === "DELETE") state.monitors.delete(id);
    else state.monitors.set(id, data.monitor);
    syncMonitorCards();
    return data.monitor;
  }

  function updateMonitorCard(id, patch) { return mutateMonitor(id, "PATCH", patch); }
  function setMonitorHidden(id, hidden) { return updateMonitorCard(id, { hidden: Boolean(hidden) }); }
  function deleteMonitor(id) { return mutateMonitor(id, "DELETE"); }

  function notifyLiveStatusChange(mon) {
    if (!mon || !mon.id) return;
    if (typeof window.__portalOnMonitorLiveUpdate === "function") {
      window.__portalOnMonitorLiveUpdate(mon);
    }
  }

  function stateLabel(st) {
    if (st === "up") return "在线";
    if (st === "pending") return "重试确认中";
    if (st === "down") return "不可达";
    if (st === "paused") return "已暂停";
    if (st === "maintenance") return "维护中";
    return "待探测";
  }

  function beatClass(b) {
    if (!b) return "unknown";
    if (b.state) return b.state;
    return b.ok ? "up" : "down";
  }

  function buildHeartbeatBarsHtml(svcId, beats, count) {
    const list = Array.isArray(beats) ? beats.slice(-count) : [];
    const padCount = Math.max(0, count - list.length);
    const parts = [];
    for (let i = 0; i < padCount; i++) {
      parts.push("<span class=\"hb-bar unknown\" aria-hidden=\"true\"></span>");
    }
    const startIdx = Math.max(0, (Array.isArray(beats) ? beats.length : 0) - list.length);
    for (let i = 0; i < list.length; i++) {
      const cls = beatClass(list[i]);
      parts.push("<span class=\"hb-bar " + esc(cls) + "\" data-hb-svc=\"" + esc(svcId) + "\" data-hb-idx=\"" + (startIdx + i) + "\"></span>");
    }
    return parts.join("");
  }

  function buildCardHeartbeatRowHtml(svcId) {
    const m = getMonitor(svcId);
    const beats = m && Array.isArray(m.heartbeats) ? m.heartbeats : [];
    const bars = buildHeartbeatBarsHtml(svcId, beats, 24);
    let metaHtml = "";
    if (!m) {
      metaHtml = "<span class=\"hb-uptime muted\">采集中</span>";
    } else if (m.paused || m.state === "paused") {
      metaHtml = "<span class=\"chip paused\">已暂停</span>";
    } else if (m.state === "maintenance" || (m.maintenanceUntil && Date.parse(m.maintenanceUntil) > Date.now())) {
      metaHtml = "<span class=\"chip maintenance\">维护中</span>";
    } else {
      const up = typeof m.uptime24h === "number" && Number.isFinite(m.uptime24h) ? m.uptime24h : null;
      const upCls = up == null ? " muted" : (up >= 99 ? "" : (up >= 95 ? " warn" : " down"));
      const upTxt = up == null ? "采集中" : (up.toFixed(up >= 99.95 ? 1 : 1) + "%");
      metaHtml = "<span class=\"hb-uptime" + upCls + "\" title=\"24 小时可用率\">" + esc(upTxt) + "</span>";
    }
    return "<div class=\"hb-row\" data-hb-row=\"" + esc(svcId) + "\"><div class=\"hb-bars\">" + bars + "</div><div class=\"hb-meta\">" + metaHtml + "</div></div>";
  }

  function patchCardElement(card, m) {
    if (!card || !m) return;
    const id = m.id;
    const isCollab = card.getAttribute("data-svc-group") === "collab" || m.tier === "collab";
    const dot = card.querySelector(".live-dot");
    const badge = card.querySelector(".svc-live-badge");
    if (dot) {
      dot.classList.remove("up", "warn", "down", "unknown", "paused", "maintenance", "pending");
      card.classList.remove("is-down", "is-collab-down");
      if (m.paused || m.state === "paused") {
        dot.classList.add("paused");
        dot.title = tx("监控已暂停", "Monitor paused");
        if (badge) badge.innerHTML = "<span class=\"chip paused\">" + esc(t("mon.statePaused", null, "已暂停")) + "</span>";
      } else if (m.state === "maintenance" || (m.maintenanceUntil && Date.parse(m.maintenanceUntil) > Date.now())) {
        dot.classList.add("maintenance");
        dot.title = tx("维护静音至 ", "Maintenance until ") + fmtClock(m.maintenanceUntil);
        if (badge) badge.innerHTML = "<span class=\"chip maintenance\">" + esc(t("mon.stateMaintenance", null, "维护中")) + "</span>";
      } else if (m.state === "up") {
        dot.classList.add("up");
        dot.title = tx("实时在线", "Live Online") + " · HTTP " + (m.lastStatus || 200) + " · " + (m.lastLatencyMs != null ? m.lastLatencyMs + "ms" : "");
        if (badge) badge.innerHTML = m.lastLatencyMs != null ? ("<span class=\"chip latency\">" + Math.round(m.lastLatencyMs) + "ms</span>") : "";
      } else if (m.state === "pending") {
        dot.classList.add("pending");
        dot.title = tx("探测重试中 · ", "Retrying probe · ") + (m.lastError || "");
        if (badge) badge.innerHTML = "<span class=\"chip warn\">" + esc(t("mon.badgePending", null, "重试中")) + "</span>";
      } else if (m.state === "down") {
        if (isCollab) {
          dot.classList.add("warn");
          card.classList.add("is-collab-down");
          dot.title = tx("共享服务暂不可达 · ", "Shared service unreachable · ") + (m.lastError || ("HTTP " + (m.lastStatus || "")));
          if (badge) badge.innerHTML = "<span class=\"chip warn\" title=\"" + esc(m.lastError || "") + "\">" + esc(t("mon.badgeCollabDown", null, "暂不可达")) + "</span>";
        } else {
          dot.classList.add("down");
          card.classList.add("is-down");
          dot.title = tx("实时不可达 · ", "Unreachable · ") + (m.lastError || ("HTTP " + (m.lastStatus || "")));
          if (badge) badge.innerHTML = "<span class=\"chip down\" title=\"" + esc(m.lastError || "") + "\">" + esc(t("mon.stateDown", null, "不可达")) + "</span>";
        }
      } else {
        dot.classList.add("unknown");
        dot.title = tx("等待首次探测...", "Waiting for first probe...");
        if (badge) badge.innerHTML = "<span class=\"chip\">" + esc(t("mon.badgeWaiting", null, "待检")) + "</span>";
      }
    }
    const hbRow = card.querySelector("[data-hb-row]");
    const nextHtml = buildCardHeartbeatRowHtml(id);
    if (hbRow) {
      const tmp = document.createElement("div");
      tmp.innerHTML = nextHtml;
      if (tmp.firstElementChild) hbRow.replaceWith(tmp.firstElementChild);
    } else {
      const body = card.querySelector(".svc-body");
      if (body) body.insertAdjacentHTML("beforeend", nextHtml);
    }
  }

  function patchAllCards() {
    const pane = document.getElementById("pane-services");
    if (!pane) return;
    const cards = pane.querySelectorAll(".svc-card[data-svc-id]");
    for (let i = 0; i < cards.length; i++) {
      const card = cards[i];
      const id = card.getAttribute("data-svc-id");
      const m = getMonitor(id);
      if (m) patchCardElement(card, m);
    }
  }

  function drawLatencyCanvas(canvas, beats) {
    if (!canvas || typeof canvas.getContext !== "function") return;
    const rect = canvas.getBoundingClientRect();
    const cssW = Math.max(180, Math.round(rect.width || canvas.clientWidth || 440));
    const cssH = Math.max(76, Math.round(rect.height || canvas.clientHeight || 92));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(cssH * dpr);
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, cssW, cssH);

    const valid = (Array.isArray(beats) ? beats : []).filter(function (b) {
      return typeof b.latencyMs === "number" && Number.isFinite(b.latencyMs) && b.latencyMs >= 0;
    });
    if (valid.length === 0) {
      ctx.fillStyle = "rgba(148,163,184,0.6)";
      ctx.font = "11.5px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(t("mon.noLatencyData", null, "暂无延迟采样数据"), cssW / 2, cssH / 2 + 4);
      ctx.restore();
      return;
    }
    let maxLat = 50;
    for (let i = 0; i < valid.length; i++) if (valid[i].latencyMs > maxLat) maxLat = valid[i].latencyMs;
    maxLat = Math.ceil(maxLat * 1.15);

    const padL = 8, padR = 8, padT = 14, padB = 14;
    const plotW = cssW - padL - padR;
    const plotH = cssH - padT - padB;
    const n = valid.length;
    const xAt = function (i) { return n <= 1 ? padL + plotW : padL + (i / (n - 1)) * plotW; };
    const yAt = function (v) { return padT + plotH - (Math.max(0, Math.min(maxLat, v)) / maxLat) * plotH; };

    // Horizontal reference line
    ctx.strokeStyle = "rgba(148,163,184,0.14)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(padL, Math.round(padT + plotH / 2) + 0.5);
    ctx.lineTo(cssW - padR, Math.round(padT + plotH / 2) + 0.5);
    ctx.stroke();

    // Area fill
    const grad = ctx.createLinearGradient(0, padT, 0, padT + plotH);
    grad.addColorStop(0, "rgba(16, 185, 129, 0.28)");
    grad.addColorStop(1, "rgba(16, 185, 129, 0.0)");
    ctx.beginPath();
    ctx.moveTo(xAt(0), padT + plotH);
    for (let i = 0; i < n; i++) ctx.lineTo(xAt(i), yAt(valid[i].latencyMs));
    ctx.lineTo(xAt(n - 1), padT + plotH);
    ctx.closePath();
    ctx.fillStyle = grad;
    ctx.fill();

    // Stroke
    ctx.beginPath();
    ctx.lineWidth = 1.8;
    ctx.strokeStyle = "#10b981";
    ctx.lineJoin = "round";
    for (let i = 0; i < n; i++) {
      if (i === 0) ctx.moveTo(xAt(i), yAt(valid[i].latencyMs));
      else ctx.lineTo(xAt(i), yAt(valid[i].latencyMs));
    }
    ctx.stroke();

    // Peak label
    ctx.fillStyle = "rgba(148,163,184,0.75)";
    ctx.font = "10px ui-monospace, Menlo, Consolas, monospace";
    ctx.textAlign = "right";
    ctx.fillText("max " + Math.round(maxLat) + "ms", cssW - 8, 11);
    ctx.restore();
  }

  function hydrateSheetOverview(svcId) {
    const host = document.getElementById("sheet-monitor-overview");
    if (!host) return;
    const m = getMonitor(svcId);
    if (!m) {
      host.innerHTML = "<div class=\"sheet-label\">实时心跳与延迟趋势</div><div class=\"shimmer-pill\">正在同步监控引擎数据...</div>";
      return;
    }
    const beats = Array.isArray(m.heartbeats) ? m.heartbeats : [];
    const bars60 = buildHeartbeatBarsHtml(svcId, beats, 60);
    const upTxt = typeof m.uptime24h === "number" ? (m.uptime24h.toFixed(1) + "%") : "采集中";
    const avgTxt = typeof m.avgLatencyMs === "number" ? (Math.round(m.avgLatencyMs) + "ms") : "采集中";
    const p95Txt = typeof m.p95LatencyMs === "number" ? (Math.round(m.p95LatencyMs) + "ms") : "采集中";
    host.innerHTML =
      "<div style=\"display:flex;align-items:center;justify-content:space-between;gap:8px\">" +
        "<span class=\"sheet-label\">近 60 次心跳与延迟曲线（" + esc(stateLabel(m.state)) + "）</span>" +
        "<button class=\"btn btn-sm\" type=\"button\" data-mon-probe=\"" + esc(svcId) + "\">⚡ 立即探测</button>" +
      "</div>" +
      "<div class=\"sheet-hb-60\">" + bars60 + "</div>" +
      "<div class=\"sheet-latency-box\"><canvas id=\"sheet-latency-canvas\"></canvas></div>" +
      "<div class=\"sheet-kpi-strip\">" +
        "<div class=\"sheet-kpi\"><span class=\"sheet-kpi-label\">24h 可用率</span><span class=\"sheet-kpi-num\" style=\"color:var(--ok)\">" + esc(upTxt) + "</span></div>" +
        "<div class=\"sheet-kpi\"><span class=\"sheet-kpi-label\">平均延迟</span><span class=\"sheet-kpi-num\">" + esc(avgTxt) + "</span></div>" +
        "<div class=\"sheet-kpi\"><span class=\"sheet-kpi-label\">P95 延迟</span><span class=\"sheet-kpi-num\">" + esc(p95Txt) + "</span></div>" +
      "</div>";
    const canvas = document.getElementById("sheet-latency-canvas");
    if (canvas) drawLatencyCanvas(canvas, beats.slice(-60));
  }

  function isChannelGlobal(ch) {
    return Boolean(ch && Array.isArray(ch.serviceIds) && ch.serviceIds.indexOf("*") >= 0);
  }

  const CHANNEL_EVENT_KEYS = ["down", "recovery", "resend"];
  const CHANNEL_EVENT_META = [
    { key: "down", icon: "🔴", label: "故障" },
    { key: "recovery", icon: "🟢", label: "恢复" },
    { key: "resend", icon: "🔁", label: "重发" }
  ];
  const CHANNEL_EVENT_LABEL_MAP = { down: "故障", recovery: "恢复", resend: "重发", test: "测试" };

  function getChannelEventMeta() {
    return [
      { key: "down", icon: "🔴", label: tx("故障", "Down") },
      { key: "recovery", icon: "🟢", label: tx("恢复", "Recovery") },
      { key: "resend", icon: "🔁", label: tx("重发", "Resend") }
    ];
  }

  function normalizeChannelEvents(list) {
    if (!Array.isArray(list)) return [];
    if (list.indexOf("*") >= 0) return CHANNEL_EVENT_KEYS.slice();
    const seen = new Set();
    list.forEach(function (k) {
      if (CHANNEL_EVENT_KEYS.indexOf(k) >= 0) seen.add(k);
    });
    return CHANNEL_EVENT_KEYS.filter(function (k) { return seen.has(k); });
  }

  function formatEventLabels(evs, sep) {
    const list = normalizeChannelEvents(evs);
    const map = { down: tx("故障", "Down"), recovery: tx("恢复", "Recovery"), resend: tx("重发", "Resend"), test: tx("测试", "Test") };
    return list.map(function (k) { return map[k] || CHANNEL_EVENT_LABEL_MAP[k] || k; }).join(sep || " / ");
  }

  function getChannelEventsForService(ch, svcId) {
    if (!ch || !svcId) return [];
    if (ch.serviceEvents && typeof ch.serviceEvents === "object" && !Array.isArray(ch.serviceEvents) && Object.prototype.hasOwnProperty.call(ch.serviceEvents, svcId)) {
      return normalizeChannelEvents(ch.serviceEvents[svcId]);
    }
    const ids = Array.isArray(ch.serviceIds) ? ch.serviceIds : [];
    if (ids.indexOf(svcId) >= 0) {
      return normalizeChannelEvents(Array.isArray(ch.events) && ch.events.length ? ch.events : ["down", "recovery"]);
    }
    return [];
  }

  function buildChannelServiceEventsMap(ch) {
    const map = {};
    if (!ch || typeof ch !== "object") return map;
    const fallbackEvs = normalizeChannelEvents(Array.isArray(ch.events) && ch.events.length ? ch.events : ["down", "recovery"]);
    const raw = (ch.serviceEvents && typeof ch.serviceEvents === "object" && !Array.isArray(ch.serviceEvents)) ? ch.serviceEvents : null;
    if (raw) {
      Object.keys(raw).forEach(function (sid) {
        if (!sid || sid === "*" || sid === "__proto__" || sid === "prototype" || sid === "constructor") return;
        const evs = normalizeChannelEvents(raw[sid]);
        if (evs.length > 0) map[sid] = evs;
      });
    }
    const ids = Array.isArray(ch.serviceIds) ? ch.serviceIds.filter(function (x) { return x && x !== "*"; }) : [];
    ids.forEach(function (sid) {
      if (Object.prototype.hasOwnProperty.call(map, sid)) return;
      if (raw && Object.prototype.hasOwnProperty.call(raw, sid)) return;
      if (fallbackEvs.length > 0) map[sid] = fallbackEvs.slice();
    });
    return map;
  }

  function formatChannelTypeBadge(type) {
    const meta = getChannelTypeMeta(type);
    return "<span class=\"mon-ch-type " + esc(meta.cls) + "\">" + esc(meta.label) + "</span>";
  }

  function formatChannelEventsSummary(ch) {
    const evs = Array.isArray(ch && ch.events) ? ch.events : ["down", "recovery"];
    if (evs.indexOf("*") >= 0) return formatEventLabels(CHANNEL_EVENT_KEYS, " / ");
    return formatEventLabels(evs, " / ") || formatEventLabels(["down", "recovery"], " / ");
  }

  function buildSheetChannelsHtml(svcId) {
    const channels = Array.isArray(state.channels) ? state.channels : [];
    const enabledCount = channels.filter(function (c) { return c && c.enabled !== false; }).length;
    const evMeta = getChannelEventMeta();
    let bodyHtml = "";
    if (!state.channelsLoaded && channels.length === 0) {
      bodyHtml = "<div class=\"sheet-hint mon-bot-empty\">" + esc(tx("正在加载通知渠道…", "Loading notification channels…")) + "</div>";
    } else if (channels.length === 0) {
      bodyHtml = "<div class=\"sheet-hint mon-bot-empty\">" + esc(tx("尚未配置告警通知渠道（支持 Webhook / 飞书 / Slack / Discord / Telegram / ntfy / Bark / 企微 / 钉钉），点击下方按钮添加。", "No alert channels configured yet (Webhook / Feishu / Slack / Discord / Telegram / ntfy / Bark / WeCom / DingTalk). Click below to add one.")) + "</div>";
    } else {
      let coveringEnabled = 0;
      const rowsHtml = channels.map(function (ch) {
        const isEnabled = ch.enabled !== false;
        const isGlobal = isChannelGlobal(ch);
        const cardEvs = isGlobal ? normalizeChannelEvents(Array.isArray(ch.events) ? ch.events : ["down", "recovery"]) : getChannelEventsForService(ch, svcId);
        const isSubscribed = isGlobal || cardEvs.length > 0;
        if (isEnabled && isSubscribed) coveringEnabled++;
        const isSaving = state.channelsSavingIds.has(ch.id);
        const globalEvSummary = formatChannelEventsSummary(ch);
        const subCount = isGlobal ? 0 : Object.keys(buildChannelServiceEventsMap(ch)).length;
        const scopeControlHtml = isGlobal
          ? ("<div class=\"mon-ch-global-actions\">" +
              "<span class=\"mon-ch-global-badge is-static\">" + esc(tx("全局订阅 (*) · ", "Global (*) · ")) + esc(globalEvSummary) + "</span>" +
              "<button type=\"button\" class=\"mon-ch-global-switch-btn\" data-mon-edit-channel=\"" + esc(ch.id) + "\" title=\"" + esc(tx("打开渠道编辑器切换为按卡片配置", "Open channel editor to switch to per-card scope")) + "\">" + esc(tx("切换为按卡片配置", "Per-card Scope")) + "</button>" +
            "</div>")
          : ("<div class=\"mon-ch-ev-pills" + (isSaving ? " is-saving" : "") + "\" role=\"group\" aria-label=\"" + esc(ch.name || ch.id) + " " + esc(tx("对当前服务的触发事件", "trigger events")) + "\">" +
              evMeta.map(function (em) {
                const active = cardEvs.indexOf(em.key) >= 0;
                return "<button type=\"button\" class=\"mon-ch-ev-pill is-" + em.key + (active ? " is-active" : "") + "\" data-mon-ch-id=\"" + esc(ch.id) + "\" data-mon-svc=\"" + esc(svcId) + "\" data-mon-ch-ev=\"" + em.key + "\" aria-pressed=\"" + (active ? "true" : "false") + "\"" + (isSaving ? " disabled" : "") + ">" + em.icon + " " + esc(em.label) + "</button>";
              }).join("") +
            "</div>");
        const scopeText = isGlobal
          ? (tx("全局订阅 (*) · ", "Global (*) · ") + globalEvSummary)
          : (isSaving
              ? tx("正在保存触发事件…", "Saving trigger events…")
              : (cardEvs.length > 0
                  ? tx("当前服务触发：{evs} · 渠道共订阅 {n} 项", "Triggers: {evs} · {n} subscribed", { evs: formatEventLabels(cardEvs, " / "), n: subCount })
                  : tx("当前服务未开启 · 渠道共订阅 {n} 项", "Inactive for this card · {n} subscribed", { n: subCount })));
        return "<div class=\"mon-ch-item" + (isEnabled ? "" : " is-disabled") + (isSubscribed ? " is-subscribed" : "") + "\" data-mon-channel-id=\"" + esc(ch.id) + "\">" +
          "<div class=\"mon-ch-main\">" +
            "<div class=\"mon-ch-title-row\">" +
              formatChannelTypeBadge(ch.type) +
              "<span class=\"mon-ch-name\">" + esc(ch.name || ch.id) + "</span>" +
              "<span class=\"mon-ch-status " + (isEnabled ? "is-on" : "is-off") + "\">" + esc(isEnabled ? t("common.enabled", null, "已启用") : t("common.disabled", null, "已停用")) + "</span>" +
            "</div>" +
            "<div class=\"mon-ch-meta\">" + esc(scopeText) + "</div>" +
          "</div>" +
          "<div class=\"mon-ch-action\">" + scopeControlHtml + "</div>" +
        "</div>";
      }).join("");
      bodyHtml = "<div class=\"mon-ch-list\">" + rowsHtml + "</div>" +
        (coveringEnabled === 0 ? "<div class=\"sheet-hint mon-bot-disabled-hint\">" + esc(tx("当前没有已启用的通知渠道覆盖此服务，故障或恢复时不会推送告警", "No enabled channels cover this service; alerts will not be sent on outage or recovery.")) + "</div>" : "");
    }
    return "<div class=\"mon-channels-box\">" +
      "<div class=\"mon-channels-head\">" +
        "<span>" + esc(t("mon.configuredChannels", { enabled: enabledCount, total: channels.length }, "已配置渠道（" + enabledCount + "/" + channels.length + " 已启用）")) + "</span>" +
      "</div>" +
      bodyHtml +
      "<div class=\"mon-channels-foot\">" +
        "<button class=\"btn btn-sm\" type=\"button\" data-mon-open-channels=\"1\">" + esc(t("mon.manageChannels", null, "⚙ 管理通知渠道")) + "</button>" +
      "</div>" +
    "</div>";
  }

  function renderSheetPolicyChannels(svcId) {
    const host = document.getElementById("sheet-mon-channels");
    if (host) host.innerHTML = buildSheetChannelsHtml(svcId);
  }

  function openChannelsSettings(channelId) {
    if (typeof window.__portalCloseSheet === "function") window.__portalCloseSheet();
    if (channelId && window.PortalSettings && typeof window.PortalSettings.openChannelEditor === "function") {
      window.PortalSettings.openChannelEditor(channelId);
      return;
    }
    if (window.PortalSettings && typeof window.PortalSettings.open === "function") {
      window.PortalSettings.open("monitor");
    }
  }

  async function updateChannelServiceEvents(chId, nextServiceEvents) {
    const payload = {
      serviceEvents: nextServiceEvents,
      serviceIds: Object.keys(nextServiceEvents)
    };
    if (window.PortalConfig && typeof window.PortalConfig.updateChannel === "function") {
      return window.PortalConfig.updateChannel(chId, payload);
    }
    const apiBase = (window.PortalConfig && typeof window.PortalConfig.getApiBase === "function") ? window.PortalConfig.getApiBase() : "/api/portal";
    const res = await fetch(apiBase + "/channels/" + encodeURIComponent(chId), {
      method: "PUT",
      headers: { "Content-Type": "application/json", "X-Portal-Action": "1" },
      body: JSON.stringify(payload)
    });
    const data = await res.json().catch(function () { return null; });
    if (!res.ok || !data || data.ok === false) throw new Error((data && data.error) || ("HTTP " + res.status));
    return data;
  }

  async function toggleChannelEventForService(chId, svcId, evKey) {
    if (!chId || !svcId || CHANNEL_EVENT_KEYS.indexOf(evKey) < 0 || state.channelsSavingIds.has(chId)) return;
    const idx = state.channels.findIndex(function (c) { return c && c.id === chId; });
    if (idx < 0) return;
    const ch = state.channels[idx];
    if (isChannelGlobal(ch)) return;
    const nextMap = buildChannelServiceEventsMap(ch);
    const curEvs = Array.isArray(nextMap[svcId]) ? nextMap[svcId].slice() : [];
    const pos = curEvs.indexOf(evKey);
    if (pos >= 0) curEvs.splice(pos, 1);
    else curEvs.push(evKey);
    const nextEvs = normalizeChannelEvents(curEvs);
    if (nextEvs.length > 0) nextMap[svcId] = nextEvs;
    else delete nextMap[svcId];
    const nextIds = Object.keys(nextMap);
    state.channelsSavingIds.add(chId);
    if (state.activeSheetSvcId === svcId && state.activeSheetTab === "monitor") {
      renderSheetPolicyChannels(svcId);
    }
    try {
      const resp = await updateChannelServiceEvents(chId, nextMap);
      if (resp && resp.item) {
        state.channels[idx] = resp.item;
      } else {
        state.channels[idx] = Object.assign({}, ch, { serviceEvents: nextMap, serviceIds: nextIds });
      }
      const chLabel = ch.name || ch.id;
      if (nextEvs.length > 0) {
        toast(tx("已更新「{ch}」对当前服务的触发事件：{evs}", "Updated triggers for {ch}: {evs}", { ch: chLabel, evs: formatEventLabels(nextEvs, " / ") }));
      } else {
        toast(tx("已取消「{ch}」对当前服务的告警推送", "Unsubscribed {ch} from this service", { ch: chLabel }));
      }
    } catch (err) {
      toast(tx("更新渠道订阅失败：", "Failed to update channel subscription: ") + ((err && err.message) || t("common.networkError", null, "网络异常")));
    } finally {
      state.channelsSavingIds.delete(chId);
      if (state.activeSheetSvcId === svcId && state.activeSheetTab === "monitor") {
        renderSheetPolicyChannels(svcId);
      }
    }
  }

  function clearPolicyDraft() {
    state.policyDirty = false;
    state.policyDraft = null;
  }

  function capturePolicyDraft(svcId) {
    if (!svcId) return;
    const pausedEl = document.getElementById("mon-paused");
    const intEl = document.getElementById("mon-interval");
    const retEl = document.getElementById("mon-retries");
    const retSecEl = document.getElementById("mon-retry-sec");
    const toEl = document.getElementById("mon-timeout");
    const codesEl = document.getElementById("mon-codes");
    const redirEl = document.getElementById("mon-redirects");
    const resendEl = document.getElementById("mon-resend");
    if (!intEl && !codesEl && !pausedEl && !resendEl) return;
    const prevDraft = (state.policyDraft && state.policyDraft.svcId === svcId) ? state.policyDraft : null;
    const m = getMonitor(svcId);
    state.policyDraft = {
      svcId: svcId,
      paused: pausedEl ? Boolean(pausedEl.checked) : (prevDraft ? prevDraft.paused : Boolean(m && m.paused)),
      intervalSec: intEl ? Number(intEl.value) : (prevDraft ? prevDraft.intervalSec : (Number(m && m.intervalSec) || 60)),
      maxRetries: retEl ? retEl.value : (prevDraft ? prevDraft.maxRetries : "1"),
      retryIntervalSec: retSecEl ? retSecEl.value : (prevDraft ? prevDraft.retryIntervalSec : "15"),
      timeoutMs: toEl ? toEl.value : (prevDraft ? prevDraft.timeoutMs : "10000"),
      codesRaw: codesEl ? String(codesEl.value) : (prevDraft ? prevDraft.codesRaw : "200-399"),
      followRedirects: redirEl ? Boolean(redirEl.checked) : (prevDraft ? prevDraft.followRedirects : true),
      resendIntervalMin: resendEl ? resendEl.value : (prevDraft ? prevDraft.resendIntervalMin : "0")
    };
  }

  function buildSheetPolicyIncidentsHtml(svcId) {
    const incidents = state.incidentsByMonitor.get(svcId) || [];
    return incidents.length === 0
      ? "<div class=\"sheet-hint\">" + esc(t("mon.noRecentIncidents", null, "近期无故障告警记录")) + "</div>"
      : ("<div class=\"mon-incident-list\">" + incidents.slice(0, 10).map(function (inc) {
          const open = !inc.resolvedAt;
          return "<div class=\"mon-incident-item" + (open ? " open" : "") + "\">" +
            "<div style=\"display:flex;justify-content:space-between;gap:8px\"><b>" + esc(open ? tx("🔴 故障进行中", "🔴 Ongoing Outage") : tx("✅ 已恢复", "✅ Recovered")) + "</b><span class=\"ops-mono\">" + esc(fmtDuration(inc.durationSec)) + "</span></div>" +
            "<div style=\"color:var(--text-soft)\">" + esc(inc.error || ("HTTP " + (inc.status || ""))) + "</div>" +
            "<div class=\"sheet-hint\">" + esc(tx("开始：", "Started: ")) + esc(fmtClock(inc.startedAt)) + (inc.resolvedAt ? (esc(tx(" · 恢复：", " · Recovered: ")) + esc(fmtClock(inc.resolvedAt))) : "") + "</div>" +
          "</div>";
        }).join("") + "</div>");
  }

  function renderSheetPolicyIncidents(svcId) {
    const box = document.getElementById("sheet-mon-incidents");
    if (box) box.innerHTML = buildSheetPolicyIncidentsHtml(svcId);
  }

  function renderSheetPolicyPane(svcId) {
    const pane = document.getElementById("sheet-pane-monitor");
    if (!pane) return;
    const m = getMonitor(svcId);
    if (!m) {
      pane.innerHTML = "<div class=\"sheet-section\"><div class=\"sheet-label\">" + esc(tx("监控策略", "Monitor Policy")) + "</div><div class=\"sheet-text\">" + esc(tx("未找到该服务的监控引擎配置（可能尚未就绪）。", "Monitor engine config not found for this service (may still be initializing).")) + "</div></div>";
      state.policyRenderedSvcId = null;
      return;
    }
    const draft = (state.policyDirty && state.policyDraft && state.policyDraft.svcId === svcId) ? state.policyDraft : null;
    const pausedVal = draft ? draft.paused : Boolean(m.paused);
    const intervalVal = (draft && Number.isFinite(Number(draft.intervalSec)) && Number(draft.intervalSec) > 0) ? Number(draft.intervalSec) : (Number(m.intervalSec) || 300);
    const retriesVal = draft ? draft.maxRetries : (m.maxRetries != null ? m.maxRetries : 1);
    const retrySecVal = draft ? draft.retryIntervalSec : (m.retryIntervalSec != null ? m.retryIntervalSec : 15);
    const timeoutVal = draft ? draft.timeoutMs : (m.timeoutMs != null ? m.timeoutMs : 10000);
    const followRedirectsVal = draft ? draft.followRedirects : (m.followRedirects !== false);
    const channelsBlockHtml = "<div id=\"sheet-mon-channels\">" + buildSheetChannelsHtml(svcId) + "</div>";
    const isTesting = state.testingMonitors.has(svcId);
    const resendVal = draft ? draft.resendIntervalMin : (m.resendIntervalMin != null ? m.resendIntervalMin : 0);
    const intervalPresets = getIntervalPresets();
    const hasPreset = intervalPresets.some(function (p) { return p.sec === intervalVal; });
    const intOpts = (hasPreset ? [] : [{ sec: intervalVal, label: tx("当前：每 {s} 秒", "Current: Every {s}s", { s: intervalVal }) }]).concat(intervalPresets).map(function (p) {
      return "<option value=\"" + p.sec + "\"" + (p.sec === intervalVal ? " selected" : "") + ">" + esc(p.label) + "</option>";
    }).join("");
    const codesStr = draft ? draft.codesRaw : (Array.isArray(m.acceptedStatusCodes) ? m.acceptedStatusCodes.join(",") : "200-399");
    const inMaint = Boolean(m.maintenanceUntil && Date.parse(m.maintenanceUntil) > Date.now());
    const incHtml = buildSheetPolicyIncidentsHtml(svcId);

    const presetChips = STATUS_CODE_PRESETS.map(function (p) {
      return "<button class=\"mon-preset-chip\" type=\"button\" data-mon-code-preset=\"" + esc(p) + "\">" + esc(p) + "</button>";
    }).join("");

    state.policyRenderedSvcId = svcId;
    pane.innerHTML =
      "<div class=\"sheet-section\">" +
        "<div class=\"sheet-label\">" + esc(tx("运行状态与维护静音", "Status & Maintenance Mute")) + "</div>" +
        "<div class=\"mon-toggle-row\"><span>" + esc(tx("暂停此服务探活", "Pause probing for this service")) + "</span><label><input id=\"mon-paused\" type=\"checkbox\"" + (pausedVal ? " checked" : "") + "> " + esc(tx("暂停", "Paused")) + "</label></div>" +
        "<div style=\"display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-top:4px\">" +
          "<span class=\"sheet-hint\" style=\"margin-right:4px\">" + esc(tx("快速维护静音：", "Quick maintenance:")) + "</span>" +
          "<button class=\"btn btn-sm\" type=\"button\" data-mon-maint=\"30\" data-mon-id=\"" + esc(svcId) + "\">30m</button>" +
          "<button class=\"btn btn-sm\" type=\"button\" data-mon-maint=\"120\" data-mon-id=\"" + esc(svcId) + "\">2h</button>" +
          "<button class=\"btn btn-sm\" type=\"button\" data-mon-maint=\"1440\" data-mon-id=\"" + esc(svcId) + "\">24h</button>" +
          (inMaint ? "<button class=\"btn btn-sm btn-warn\" type=\"button\" data-mon-maint=\"0\" data-mon-id=\"" + esc(svcId) + "\">" + esc(tx("取消维护", "End Maintenance")) + "</button>" : "") +
        "</div>" +
        (inMaint ? "<div class=\"sheet-hint\" style=\"color:var(--accent)\">" + esc(tx("当前维护静音至：", "Maintenance muted until: ")) + esc(fmtClock(m.maintenanceUntil)) + "</div>" : "") +
      "</div>" +
      "<div class=\"sheet-section\">" +
        "<div class=\"sheet-label\">" + esc(tx("探测与重试参数", "Probe & Retry Parameters")) + "</div>" +
        "<div class=\"mon-form-grid\">" +
          "<div class=\"sheet-field\"><label class=\"sheet-label\" for=\"mon-interval\">" + esc(tx("探测频率", "Probe Interval")) + "</label><select id=\"mon-interval\" class=\"param-select\">" + intOpts + "</select></div>" +
          "<div class=\"sheet-field\"><label class=\"sheet-label\" for=\"mon-retries\">" + esc(tx("最大重试次数 (0-5)", "Max Retries (0-5)")) + "</label><input id=\"mon-retries\" class=\"sheet-input\" type=\"number\" min=\"0\" max=\"5\" value=\"" + esc(retriesVal) + "\"></div>" +
          "<div class=\"sheet-field\"><label class=\"sheet-label\" for=\"mon-retry-sec\">" + esc(tx("重试间隔 (秒)", "Retry Interval (s)")) + "</label><input id=\"mon-retry-sec\" class=\"sheet-input\" type=\"number\" min=\"5\" max=\"300\" value=\"" + esc(retrySecVal) + "\"></div>" +
          "<div class=\"sheet-field\"><label class=\"sheet-label\" for=\"mon-timeout\">" + esc(tx("超时时间 (ms)", "Timeout (ms)")) + "</label><input id=\"mon-timeout\" class=\"sheet-input\" type=\"number\" min=\"1000\" max=\"30000\" step=\"500\" value=\"" + esc(timeoutVal) + "\"></div>" +
          "<div class=\"sheet-field full\"><label class=\"sheet-label\" for=\"mon-codes\">" + esc(tx("正常状态码 (Accepted Status Codes)", "Accepted Status Codes")) + "</label>" +
            "<input id=\"mon-codes\" class=\"sheet-input\" type=\"text\" value=\"" + esc(codesStr) + "\" placeholder=\"200-399,401\">" +
            "<div class=\"mon-preset-chips\">" + presetChips + "</div>" +
          "</div>" +
          "<div class=\"sheet-field full\"><div class=\"mon-toggle-row\"><span>" + esc(tx("跟随 HTTP 重定向 (Follow Redirects)", "Follow HTTP Redirects")) + "</span><label><input id=\"mon-redirects\" type=\"checkbox\"" + (followRedirectsVal ? " checked" : "") + "> " + esc(tx("开启", "On")) + "</label></div></div>" +
        "</div>" +
      "</div>" +
      "<div class=\"sheet-section\">" +
        "<div class=\"sheet-label\">" + esc(t("mon.channelsHeader", null, "告警通知渠道")) + "</div>" +
        channelsBlockHtml +
        "<div class=\"sheet-field\"><label class=\"sheet-label\" for=\"mon-resend\">" + esc(tx("持续故障重发间隔（分钟，0 为不重发）", "Resend Interval on Outage (min, 0 = off)")) + "</label><input id=\"mon-resend\" class=\"sheet-input\" type=\"number\" min=\"0\" max=\"1440\" value=\"" + esc(resendVal) + "\"></div>" +
        "<div style=\"display:flex;flex-wrap:wrap;gap:8px;margin-top:6px\">" +
          "<button class=\"btn btn-sm btn-primary\" type=\"button\" data-mon-save=\"" + esc(svcId) + "\">" + esc(t("mon.savePolicy", null, "💾 保存策略")) + "</button>" +
          "<button class=\"btn btn-sm\" type=\"button\" data-mon-probe=\"" + esc(svcId) + "\">" + esc(t("mon.probeNow", null, "⚡ 立即探测")) + "</button>" +
          "<button class=\"btn btn-sm btn-warn\" type=\"button\" data-mon-test-alert=\"" + esc(svcId) + "\"" + (isTesting ? " disabled" : "") + ">" + esc(isTesting ? t("mon.sending", null, "发送中...") : t("mon.sendTestAlert", null, "🔔 发送测试通知")) + "</button>" +
        "</div>" +
      "</div>" +
      "<div class=\"sheet-section\">" +
        "<div class=\"sheet-label\">" + esc(t("mon.recentIncidents", null, "近期故障事件记录")) + "</div><div id=\"sheet-mon-incidents\">" + incHtml + "</div>" +
      "</div>";
  }

  async function fetchSingleMonitor(svcId) {
    try {
      const res = await fetch("/api/actions/monitors/" + encodeURIComponent(svcId) + "?t=" + Date.now(), { cache: "no-store" });
      const data = await res.json().catch(function () { return null; });
      if (!res.ok || !data || !data.ok || !data.monitor) return;
      state.monitors.set(svcId, data.monitor);
      const incidents = Array.isArray(data.incidents) ? data.incidents : (Array.isArray(data.monitor.incidents) ? data.monitor.incidents : []);
      state.incidentsByMonitor.set(svcId, incidents);
      if (state.activeSheetSvcId === svcId) {
        hydrateSheetOverview(svcId);
        if (state.activeSheetTab === "monitor") {
          if (state.policyDirty && state.policyDraft && state.policyDraft.svcId === svcId) {
            renderSheetPolicyIncidents(svcId);
          } else {
            renderSheetPolicyPane(svcId);
          }
        }
      }
    } catch (_) {}
  }

  function resolveSheetService(svcId, svcArg) {
    if (svcArg && typeof svcArg === "object") return svcArg;
    if (svcId && typeof window !== "undefined" && window.__portalHooks && typeof window.__portalHooks.getAllServices === "function") {
      try {
        const list = window.__portalHooks.getAllServices();
        if (Array.isArray(list)) {
          const hit = list.find(function (x) { return x && x.id === svcId; });
          if (hit) return hit;
        }
      } catch (_) {}
    }
    return svcId ? { id: svcId } : null;
  }

  function hydrateExtensionSheetPane(tabDef, pane, svc) {
    if (!tabDef || !pane) return;
    if (typeof tabDef.render === "function") {
      try {
        const html = tabDef.render(svc, pane);
        if (typeof html === "string") pane.innerHTML = html;
      } catch (err) {
        if (typeof console !== "undefined" && console.warn) {
          console.warn("[PortalMonitor] extension tab render failed", tabDef.id, err);
        }
      }
    } else if (typeof tabDef.html === "string") {
      pane.innerHTML = tabDef.html;
    }
    if (typeof tabDef.mount === "function") {
      try {
        tabDef.mount(pane, svc);
      } catch (err) {
        if (typeof console !== "undefined" && console.warn) {
          console.warn("[PortalMonitor] extension tab mount failed", tabDef.id, err);
        }
      }
    }
  }

  function renderExtensionSheetTabs(svc, activeTab) {
    const extApi = (typeof window !== "undefined" && window.PortalExtensions) ? window.PortalExtensions : null;
    const rawTabs = (extApi && typeof extApi.getSheetTabs === "function") ? extApi.getSheetTabs(svc) : [];
    const builtinIds = new Set(["overview", "monitor", "edit"]);
    const tabs = (Array.isArray(rawTabs) ? rawTabs : []).filter(function (tb) {
      return tb && typeof tb === "object" && typeof tb.id === "string" && tb.id.trim() && !builtinIds.has(tb.id.trim());
    });
    state.activeSheetExtTabs = tabs;
    if (tabs.length === 0) return;
    const sheet = document.getElementById("service-sheet");
    if (!sheet) return;
    const tabsBar = sheet.querySelector(".sheet-tabs");
    sheet.querySelectorAll("[data-ext-sheet-tab], [data-ext-sheet-pane]").forEach(function (el) {
      if (el && el.parentNode) el.parentNode.removeChild(el);
    });
    tabs.forEach(function (tb) {
      const tid = tb.id.trim();
      const isActive = activeTab === tid;
      if (tabsBar) {
        const btn = document.createElement("button");
        btn.className = "sheet-tab-btn" + (isActive ? " active" : "");
        btn.type = "button";
        btn.setAttribute("data-sheet-tab", tid);
        btn.setAttribute("data-ext-sheet-tab", "1");
        btn.textContent = String(tb.label || tid);
        tabsBar.appendChild(btn);
      }
      const pane = document.createElement("div");
      pane.id = "sheet-pane-ext-" + tid;
      pane.className = "sheet-tab-pane" + (isActive ? "" : " hidden");
      pane.setAttribute("data-ext-sheet-pane", tid);
      pane.style.display = "flex";
      pane.style.flexDirection = "column";
      pane.style.gap = "12px";
      sheet.appendChild(pane);
      if (isActive) hydrateExtensionSheetPane(tb, pane, svc);
    });
  }

  function emitSheetEvent(eventName, payload) {
    if (typeof window !== "undefined" && window.PortalExtensions && typeof window.PortalExtensions.emit === "function") {
      window.PortalExtensions.emit(eventName, payload);
    }
  }

  function onSheetOpened(svcId, initialTab, svcArg) {
    if (state.activeSheetSvcId !== svcId) {
      clearPolicyDraft();
    }
    const svc = resolveSheetService(svcId, svcArg);
    state.policyRenderedSvcId = null;
    state.activeSheetSvcId = svcId;
    state.activeSheetSvc = svc;
    const requested = initialTab || "overview";
    renderExtensionSheetTabs(svc, requested);
    const validOpenTabs = ["overview", "monitor", "edit"].concat((state.activeSheetExtTabs || []).map(function (tb) { return tb && tb.id; }).filter(Boolean));
    state.activeSheetTab = validOpenTabs.indexOf(requested) >= 0 ? requested : "overview";
    hydrateSheetOverview(svcId);
    if (state.activeSheetTab === "monitor") renderSheetPolicyPane(svcId);
    if (state.activeSheetTab !== requested) switchSheetTab(state.activeSheetTab);
    fetchSingleMonitor(svcId);
    loadChannels();
    emitSheetEvent("sheet:open", {
      svcId: svcId,
      svc: svc,
      tab: state.activeSheetTab,
      sheet: document.getElementById("service-sheet")
    });
  }

  function onSheetClosed() {
    const prevSvcId = state.activeSheetSvcId;
    const prevSvc = state.activeSheetSvc;
    const prevTab = state.activeSheetTab;
    state.activeSheetSvcId = null;
    state.activeSheetSvc = null;
    state.activeSheetExtTabs = [];
    state.activeSheetTab = "overview";
    state.policyRenderedSvcId = null;
    clearPolicyDraft();
    emitSheetEvent("sheet:close", {
      svcId: prevSvcId,
      svc: prevSvc,
      tab: prevTab
    });
  }

  function switchSheetTab(requestedTab) {
    const prevTab = state.activeSheetTab;
    const validTabs = ["overview", "monitor", "edit"].concat((state.activeSheetExtTabs || []).map(function (tb) { return tb && tb.id; }).filter(Boolean));
    const tab = validTabs.indexOf(requestedTab) >= 0 ? requestedTab : "overview";
    if (state.activeSheetTab === "monitor" && state.policyDirty && state.activeSheetSvcId) {
      capturePolicyDraft(state.activeSheetSvcId);
    }
    state.activeSheetTab = tab;
    const sheet = document.getElementById("service-sheet");
    if (!sheet) return;
    sheet.querySelectorAll("[data-sheet-tab]").forEach(function (b) {
      b.classList.toggle("active", b.getAttribute("data-sheet-tab") === tab);
    });
    const pOverview = document.getElementById("sheet-pane-overview");
    const pMonitor = document.getElementById("sheet-pane-monitor");
    const pEdit = document.getElementById("sheet-pane-edit");
    if (pOverview) pOverview.classList.toggle("hidden", tab !== "overview");
    if (pMonitor) pMonitor.classList.toggle("hidden", tab !== "monitor");
    if (pEdit) pEdit.classList.toggle("hidden", tab !== "edit");
    let activeExtPane = null;
    sheet.querySelectorAll("[data-ext-sheet-pane]").forEach(function (pane) {
      const match = pane.getAttribute("data-ext-sheet-pane") === tab;
      pane.classList.toggle("hidden", !match);
      if (match) activeExtPane = pane;
    });
    if (typeof window.__portalOnSheetTabChange === "function") {
      window.__portalOnSheetTabChange(tab);
    }
    if (tab === "overview" && state.activeSheetSvcId) hydrateSheetOverview(state.activeSheetSvcId);
    if (tab === "monitor" && state.activeSheetSvcId) {
      if (state.policyDirty && state.policyDraft && state.policyDraft.svcId === state.activeSheetSvcId && state.policyRenderedSvcId === state.activeSheetSvcId && pMonitor && pMonitor.innerHTML) {
        renderSheetPolicyIncidents(state.activeSheetSvcId);
      } else {
        renderSheetPolicyPane(state.activeSheetSvcId);
      }
    }
    if (activeExtPane && Array.isArray(state.activeSheetExtTabs)) {
      const extTab = state.activeSheetExtTabs.find(function (tb) { return tb && tb.id && tb.id.trim() === tab; });
      if (extTab) hydrateExtensionSheetPane(extTab, activeExtPane, state.activeSheetSvc);
    }
    emitSheetEvent("sheet:tab", {
      svcId: state.activeSheetSvcId,
      svc: state.activeSheetSvc,
      tab: tab,
      prevTab: prevTab,
      sheet: sheet
    });
  }

  async function probeMonitor(svcId, btnEl) {
    if (btnEl) { btnEl.disabled = true; btnEl.textContent = t("mon.probing", null, "探测中..."); }
    try {
      const res = await fetch("/api/actions/monitors/" + encodeURIComponent(svcId) + "/probe", {
        method: "POST",
        headers: { "X-Portal-Action": "1" }
      });
      const data = await res.json().catch(function () { return null; });
      if (!res.ok || !data || !data.ok) throw new Error((data && data.error) || ("HTTP " + res.status));
      if (data.monitor) {
        state.monitors.set(svcId, data.monitor);
        const card = document.querySelector(".svc-card[data-svc-id=\"" + cssEsc(svcId) + "\"]");
        if (card) patchCardElement(card, data.monitor);
      }
      if (state.activeSheetSvcId === svcId) hydrateSheetOverview(svcId);
      const hb = data.heartbeat;
      toast(hb && hb.ok ? (tx("探测成功 · ", "Probe OK · ") + hb.latencyMs + "ms") : (tx("探测异常 · ", "Probe failed · ") + ((hb && hb.error) || t("mon.stateDown", null, "不可达"))));
    } catch (e) {
      toast(tx("立即探测失败：", "Probe failed: ") + (e.message || t("common.networkError", null, "网络异常")));
    } finally {
      if (btnEl) { btnEl.disabled = false; btnEl.textContent = t("mon.probeNow", null, "⚡ 立即探测"); }
    }
  }

  async function sendTestAlert(svcId, btnEl) {
    if (!svcId || state.testingMonitors.has(svcId)) return false;
    state.testingMonitors.add(svcId);
    const activeBtn = btnEl || document.querySelector("[data-mon-test-alert=\"" + cssEsc(svcId) + "\"]");
    if (activeBtn) { activeBtn.disabled = true; activeBtn.textContent = t("mon.sending", null, "发送中..."); }
    try {
      const res = await fetch("/api/actions/monitors/" + encodeURIComponent(svcId) + "/test-alert", {
        method: "POST",
        headers: { "X-Portal-Action": "1" }
      });
      const data = await res.json().catch(function () { return null; });
      if (!res.ok || !data) throw new Error((data && data.error) || ("HTTP " + res.status));
      if (data.deduplicated === true) {
        toast(data.detail || tx("测试通知正在发送或刚刚已发送，已忽略重复触发", "Test alert already sent recently; duplicate skipped."));
        return true;
      }
      if (typeof data.attempted === "number") {
        if (data.attempted === 0) {
          toast(tx("尚未绑定已启用的告警通知渠道，请在「告警通知渠道」中勾选或前往设置中心添加", "No enabled alert channels bound to this service. Enable one above or add in Settings.") + (data.detail ? " (" + data.detail + ")" : ""));
        } else if ((data.succeeded || 0) > 0 && (data.failed || 0) > 0) {
          toast(tx("测试通知部分成功：{ok}/{all} 成功，{fail} 失败", "Test alert partial: {ok}/{all} succeeded, {fail} failed", { ok: data.succeeded, all: data.attempted, fail: data.failed }) + (data.detail ? " · " + data.detail : ""));
        } else if ((data.succeeded || 0) > 0 || data.sent) {
          toast(tx("测试通知已发送（{ok}/{all} 个渠道成功）", "Test alert sent ({ok}/{all} channels succeeded)", { ok: data.succeeded || data.attempted, all: data.attempted }) + (data.detail ? " · " + data.detail : ""));
        } else {
          toast(tx("测试通知发送失败（{fail}/{all}）：", "Test alert failed ({fail}/{all}): ", { fail: data.failed || data.attempted, all: data.attempted }) + (data.detail || tx("请检查渠道配置", "Please check channel config")));
        }
      } else {
        toast(data.sent ? (tx("测试通知已发送：", "Test alert sent: ") + (data.detail || tx("成功", "OK"))) : (tx("测试通知发送未成功：", "Test alert failed: ") + (data.detail || tx("请检查渠道配置", "Please check channel config"))));
      }
      return true;
    } catch (e) {
      toast(tx("发送测试通知失败：", "Failed to send test alert: ") + (e.message || t("common.networkError", null, "网络异常")));
      return false;
    } finally {
      state.testingMonitors.delete(svcId);
      const liveBtn = document.querySelector("[data-mon-test-alert=\"" + cssEsc(svcId) + "\"]");
      if (liveBtn) { liveBtn.disabled = false; liveBtn.textContent = t("mon.sendTestAlert", null, "🔔 发送测试通知"); }
      if (btnEl && btnEl !== liveBtn) { btnEl.disabled = false; btnEl.textContent = t("mon.sendTestAlert", null, "🔔 发送测试通知"); }
    }
  }

  async function patchMonitorConfig(svcId, payload, successMsg, opts) {
    try {
      const res = await fetch("/api/actions/monitors/" + encodeURIComponent(svcId), {
        method: "PATCH",
        headers: { "Content-Type": "application/json", "X-Portal-Action": "1" },
        body: JSON.stringify(payload)
      });
      const data = await res.json().catch(function () { return null; });
      if (!res.ok || !data || !data.ok || !data.monitor) throw new Error((data && data.error) || ("HTTP " + res.status));
      state.monitors.set(svcId, data.monitor);
      if (opts && opts.clearDraft) clearPolicyDraft();
      if (!opts || !opts.skipRender) {
        const card = document.querySelector(".svc-card[data-svc-id=\"" + cssEsc(svcId) + "\"]");
        if (card) patchCardElement(card, data.monitor);
        notifyLiveStatusChange(data.monitor);
        if (state.activeSheetSvcId === svcId) {
          hydrateSheetOverview(svcId);
          if (state.activeSheetTab === "monitor") renderSheetPolicyPane(svcId);
        }
      }
      if (!opts || !opts.silent) toast(successMsg || tx("监控策略已保存", "Monitor policy saved"));
      return true;
    } catch (e) {
      toast(tx("保存策略失败：", "Failed to save policy: ") + (e.message || t("common.networkError", null, "网络异常")));
      return false;
    }
  }

  async function savePolicyFromSheet(svcId) {
    const codesRaw = (document.getElementById("mon-codes") && document.getElementById("mon-codes").value) || "200-399";
    const codes = codesRaw.split(/[,\s]+/).map(function (s) { return s.trim(); }).filter(Boolean);
    const payload = {
      paused: Boolean(document.getElementById("mon-paused") && document.getElementById("mon-paused").checked),
      intervalSec: Number(document.getElementById("mon-interval") && document.getElementById("mon-interval").value) || 300,
      maxRetries: Math.max(0, Math.min(5, Number(document.getElementById("mon-retries") && document.getElementById("mon-retries").value) || 0)),
      retryIntervalSec: Math.max(5, Math.min(300, Number(document.getElementById("mon-retry-sec") && document.getElementById("mon-retry-sec").value) || 15)),
      timeoutMs: Math.max(1000, Math.min(30000, Number(document.getElementById("mon-timeout") && document.getElementById("mon-timeout").value) || 10000)),
      acceptedStatusCodes: codes.length ? codes : ["200-399"],
      followRedirects: Boolean(document.getElementById("mon-redirects") && document.getElementById("mon-redirects").checked),
      resendIntervalMin: Math.max(0, Number(document.getElementById("mon-resend") && document.getElementById("mon-resend").value) || 0)
    };
    await patchMonitorConfig(svcId, payload, tx("监控策略已保存生效", "Monitor policy saved and applied"), { clearDraft: true });
  }

  async function deleteCustomMonitor(svcId) {
    try {
      await deleteMonitor(svcId);
      window.__portalCloseSheet?.();
      toast(tx("已删除监控卡片", "Monitor card deleted"));
    } catch (e) {
      toast(tx("删除失败：", "Delete failed: ") + (e.message || t("common.networkError", null, "网络异常")));
    }
  }

  function closeAddMonitorModal() {
    state.addMonitorDraft = null;
    const host = document.getElementById("portal-modal-host");
    if (host) host.innerHTML = "";
  }

  function buildAddMonitorChannelsHtml() {
    const draft = state.addMonitorDraft || { channelEvents: {} };
    const draftMap = (draft && draft.channelEvents && typeof draft.channelEvents === "object") ? draft.channelEvents : {};
    const channels = Array.isArray(state.channels) ? state.channels : [];
    let bodyHtml = "";
    const evMeta = getChannelEventMeta();
    if (channels.length === 0) {
      bodyHtml = "<div class=\"sheet-hint mon-bot-empty\">" + esc(tx("尚未配置告警通知渠道，创建后可在「⚙ 设置 → 遥测与统一通知」中添加并订阅。", "No alert channels configured yet. Add and subscribe channels in Settings → Telemetry & Alerts.")) + "</div>";
    } else {
      bodyHtml = "<div class=\"mon-ch-list\">" + channels.map(function (ch) {
        const isEnabled = ch.enabled !== false;
        const isGlobal = isChannelGlobal(ch);
        const selectedEvs = !isGlobal ? normalizeChannelEvents(draftMap[ch.id]) : [];
        const hasSelected = selectedEvs.length > 0;
        const globalEvSummary = formatChannelEventsSummary(ch);
        const controlHtml = isGlobal
          ? "<span class=\"mon-ch-global-badge is-static\">" + esc(tx("全局订阅 (*) · ", "Global (*) · ")) + esc(globalEvSummary) + "</span>"
          : ("<div class=\"mon-ch-ev-pills\" role=\"group\" aria-label=\"" + esc(ch.name || ch.id) + " " + esc(tx("初始触发事件", "initial trigger events")) + "\">" +
              evMeta.map(function (em) {
                const active = selectedEvs.indexOf(em.key) >= 0;
                return "<button type=\"button\" class=\"mon-ch-ev-pill is-" + em.key + (active ? " is-active" : "") + "\" data-add-ch-id=\"" + esc(ch.id) + "\" data-add-ch-ev=\"" + em.key + "\" aria-pressed=\"" + (active ? "true" : "false") + "\">" + em.icon + " " + esc(em.label) + "</button>";
              }).join("") +
            "</div>");
        const metaText = isGlobal
          ? (tx("自动覆盖新增监控 · ", "Auto-covers new monitors · ") + globalEvSummary)
          : (hasSelected ? (tx("初始触发事件：", "Initial triggers: ") + formatEventLabels(selectedEvs, " / ")) : tx("点击右侧胶囊勾选初始触发事件（可单独选故障 / 恢复 / 重发）", "Click pills on the right to pick initial trigger events"));
        return "<div class=\"mon-ch-item" + (isEnabled ? "" : " is-disabled") + (isGlobal || hasSelected ? " is-subscribed" : "") + "\">" +
          "<div class=\"mon-ch-main\">" +
            "<div class=\"mon-ch-title-row\">" +
              formatChannelTypeBadge(ch.type) +
              "<span class=\"mon-ch-name\">" + esc(ch.name || ch.id) + "</span>" +
              "<span class=\"mon-ch-status " + (isEnabled ? "is-on" : "is-off") + "\">" + esc(isEnabled ? t("common.enabled", null, "已启用") : t("common.disabled", null, "已停用")) + "</span>" +
            "</div>" +
            "<div class=\"mon-ch-meta\">" + esc(metaText) + "</div>" +
          "</div>" +
          "<div class=\"mon-ch-action\">" + controlHtml + "</div>" +
        "</div>";
      }).join("") + "</div>";
    }
    return "<div class=\"mon-channels-box\">" +
      "<div class=\"mon-channels-head\">" +
        "<span>" + esc(t("mon.channelsHeader", null, "告警通知渠道")) + "</span>" +
        "<button class=\"btn btn-sm\" type=\"button\" data-mon-open-channels=\"1\">" + esc(t("mon.manageChannels", null, "⚙ 管理通知渠道")) + "</button>" +
      "</div>" +
      bodyHtml +
    "</div>";
  }

  function openAddMonitorModal() {
    if (window.PortalConfig && typeof window.PortalConfig.isModuleEnabled === "function" && !window.PortalConfig.isModuleEnabled("customMonitors")) {
      toast(tx("当前已关闭自定义监控模块，可在「⚙ 设置」中开启", "Custom Monitors module is disabled. Enable it in Settings."));
      return;
    }
    let host = document.getElementById("portal-modal-host");
    if (!host && document.body) {
      host = document.createElement("div");
      host.id = "portal-modal-host";
      document.body.appendChild(host);
    }
    if (!host) return;
    state.addMonitorDraft = { channelEvents: {} };
    const localizeDef = function (s) {
      return (window.PortalI18n && typeof window.PortalI18n.localizeDefaultText === "function") ? window.PortalI18n.localizeDefaultText(s) : s;
    };
    let groupOptsHtml = "<option value=\"services\" selected>" + esc(tx("服务", "Services")) + "</option><option value=\"homelab\">" + esc(tx("家庭实验室", "Homelab")) + "</option><option value=\"bookmarks\">" + esc(tx("书签", "Bookmarks")) + "</option>";
    if (window.PortalConfig && typeof window.PortalConfig.get === "function") {
      const cfg = window.PortalConfig.get();
      const cfgGroups = (cfg && Array.isArray(cfg.groups) ? cfg.groups : []).filter(function (g) { return g && g.id && !g.hidden && g.id !== "collab"; });
      if (cfgGroups.length > 0) {
        groupOptsHtml = cfgGroups.map(function (g, idx) {
          const sel = (g.id === "ops" || (idx === 0 && !cfgGroups.some(function (x) { return x.id === "ops"; }))) ? " selected" : "";
          return "<option value=\"" + esc(g.id) + "\"" + sel + ">" + esc(localizeDef(g.label || g.id)) + "</option>";
        }).join("");
      }
    }
    const intOpts = getIntervalPresets().map(function (p) {
      return "<option value=\"" + p.sec + "\"" + (p.sec === 300 ? " selected" : "") + ">" + esc(p.label) + "</option>";
    }).join("");
    const presetChips = STATUS_CODE_PRESETS.map(function (p) {
      return "<button class=\"mon-preset-chip\" type=\"button\" data-add-code-preset=\"" + esc(p) + "\">" + esc(p) + "</button>";
    }).join("");
    host.innerHTML =
      "<div class=\"portal-modal-backdrop\" data-modal-backdrop=\"1\">" +
        "<div class=\"portal-modal\" role=\"dialog\" aria-modal=\"true\" aria-label=\"" + esc(t("mon.addAria", null, "新增自定义监控")) + "\">" +
          "<div class=\"portal-modal-head\"><span class=\"portal-modal-title\">" + esc(t("mon.addTitle", null, "+ 新增自定义监控")) + "</span><button class=\"btn btn-sm\" type=\"button\" data-modal-close=\"1\">" + esc(t("common.close", null, "关闭")) + "</button></div>" +
          "<div class=\"mon-form-grid\">" +
            "<div class=\"sheet-field full\"><label class=\"sheet-label\" for=\"add-mon-name\">" + esc(tx("服务名称 *", "Service Name *")) + "</label><input id=\"add-mon-name\" class=\"sheet-input\" type=\"text\" maxlength=\"60\" placeholder=\"" + esc(tx("例如：内网 API 网关", "e.g. Internal API Gateway")) + "\"></div>" +
            "<div class=\"sheet-field full\"><label class=\"sheet-label\" for=\"add-mon-url\">" + esc(tx("探测目标 URL / host:port *", "Target URL / host:port *")) + "</label><input id=\"add-mon-url\" class=\"sheet-input\" type=\"text\" placeholder=\"" + esc(tx("https://status.example.com/health 或 100.64.0.1:5432（TCP 自动补全 tcp://）", "https://status.example.com/health or 100.64.0.1:5432 (auto tcp://)")) + "\"></div>" +
            '<div class="sheet-field full"><label class="sheet-label" for="add-mon-link">' + esc(tx("打开链接（可选）", "Open URL (optional)")) + '</label><input id="add-mon-link" class="sheet-input" type="url"></div>' +
            '<div class="sheet-field full"><label class="sheet-label" for="add-mon-tags">' + esc(tx("标签（逗号分隔）", "Tags (comma-separated)")) + '</label><input id="add-mon-tags" class="sheet-input" type="text"></div>' +
            "<div class=\"sheet-field\"><label class=\"sheet-label\" for=\"add-mon-type\">" + esc(tx("协议类型", "Protocol")) + "</label><select id=\"add-mon-type\" class=\"param-select\"><option value=\"http\" selected>HTTP / HTTPS</option><option value=\"tcp\">" + esc(tx("TCP 端口", "TCP Port")) + "</option></select></div>" +
            "<div class=\"sheet-field\"><label class=\"sheet-label\" for=\"add-mon-group\">" + esc(tx("所属分组", "Group")) + "</label><select id=\"add-mon-group\" class=\"param-select\">" + groupOptsHtml + "</select></div>" +
            "<div class=\"sheet-field\"><label class=\"sheet-label\" for=\"add-mon-host\">" + esc(tx("主机标识（可选）", "Host Label (optional)")) + "</label><input id=\"add-mon-host\" class=\"sheet-input\" type=\"text\" placeholder=\"" + esc(tx("自动提取或自定义", "Auto-detected or custom")) + "\"></div>" +
            "<div class=\"sheet-field\"><label class=\"sheet-label\" for=\"add-mon-interval\">" + esc(tx("探测频率", "Probe Interval")) + "</label><select id=\"add-mon-interval\" class=\"param-select\">" + intOpts + "</select></div>" +
            "<div class=\"sheet-field full\"><label class=\"sheet-label\" for=\"add-mon-desc\">" + esc(tx("简短描述（可选）", "Short Description (optional)")) + "</label><input id=\"add-mon-desc\" class=\"sheet-input\" type=\"text\" maxlength=\"120\" placeholder=\"" + esc(tx("卡片副标题说明", "Card subtitle")) + "\"></div>" +
            "<div class=\"sheet-field full\"><label class=\"sheet-label\" for=\"add-mon-codes\">" + esc(tx("正常状态码", "Accepted Status Codes")) + "</label><input id=\"add-mon-codes\" class=\"sheet-input\" type=\"text\" value=\"200-399\"><div class=\"mon-preset-chips\">" + presetChips + "</div></div>" +
            "<div class=\"sheet-field full\" id=\"add-mon-channels\">" + buildAddMonitorChannelsHtml() + "</div>" +
          "</div>" +
          "<div id=\"add-mon-error\" class=\"sheet-edit-error hidden\"></div>" +
          "<div class=\"portal-modal-foot\">" +
            "<button class=\"btn btn-sm\" type=\"button\" data-modal-close=\"1\">" + esc(t("common.cancel", null, "取消")) + "</button>" +
            "<button id=\"btn-submit-add-monitor\" class=\"btn btn-sm btn-primary\" type=\"button\" data-add-mon-submit=\"1\">" + esc(t("mon.createAndProbe", null, "创建并开始探测")) + "</button>" +
          "</div>" +
        "</div>" +
      "</div>";
    const nameEl = document.getElementById("add-mon-name");
    if (nameEl) nameEl.focus();
    if (!state.channelsLoaded) loadChannels();
  }

  async function submitAddMonitor() {
    const errEl = document.getElementById("add-mon-error");
    const btn = document.getElementById("btn-submit-add-monitor");
    const name = (document.getElementById("add-mon-name") && document.getElementById("add-mon-name").value || "").trim();
    let url = (document.getElementById("add-mon-url") && document.getElementById("add-mon-url").value || "").trim();
    const type = (document.getElementById("add-mon-type") && document.getElementById("add-mon-type").value) || "http";
    const group = (document.getElementById("add-mon-group") && document.getElementById("add-mon-group").value) || "ops";
    const host = (document.getElementById("add-mon-host") && document.getElementById("add-mon-host").value || "").trim();
    const desc = (document.getElementById("add-mon-desc") && document.getElementById("add-mon-desc").value || "").trim();
    const intervalSec = Number(document.getElementById("add-mon-interval") && document.getElementById("add-mon-interval").value) || 300;
    const codesRaw = (document.getElementById("add-mon-codes") && document.getElementById("add-mon-codes").value || "200-399").trim();
    const draftChEvents = state.addMonitorDraft && state.addMonitorDraft.channelEvents && typeof state.addMonitorDraft.channelEvents === "object"
      ? state.addMonitorDraft.channelEvents
      : {};
    const selectedChannelEntries = Object.keys(draftChEvents).map(function (cid) {
      return { id: cid, events: normalizeChannelEvents(draftChEvents[cid]) };
    }).filter(function (entry) { return entry.events.length > 0; });
    if (!name || !url) {
      if (errEl) { errEl.textContent = tx("请填写服务名称和探测目标地址", "Please enter both service name and target URL."); errEl.classList.remove("hidden"); }
      return;
    }
    if (type === "tcp" && !/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(url)) {
      url = "tcp://" + url;
    }
    if (errEl) errEl.classList.add("hidden");
    if (btn) { btn.disabled = true; btn.textContent = t("mon.creating", null, "创建中..."); }
    try {
      const payload = {
        name: name, url: url, type: type, group: group, intervalSec: intervalSec,
        linkUrl: document.getElementById("add-mon-link")?.value.trim() || "",
        tags: (document.getElementById("add-mon-tags")?.value || "").split(/[,，]/).map(s => s.trim()).filter(Boolean),
        acceptedStatusCodes: codesRaw.split(/[,\s]+/).map(function (s) { return s.trim(); }).filter(Boolean)
      };
      if (host) payload.host = host;
      if (desc) payload.desc = desc;
      const res = await fetch("/api/actions/monitors", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Portal-Action": "1" },
        body: JSON.stringify(payload)
      });
      const data = await res.json().catch(function () { return null; });
      if (!res.ok || !data || !data.ok || !data.monitor) throw new Error((data && data.error) || ("HTTP " + res.status));
      state.monitors.set(data.monitor.id, data.monitor);
      let bindError = null;
      if (selectedChannelEntries.length > 0) {
        try {
          for (let i = 0; i < selectedChannelEntries.length; i++) {
            const entry = selectedChannelEntries[i];
            const cid = entry.id;
            const ch = state.channels.find(function (c) { return c && c.id === cid; });
            if (!ch || isChannelGlobal(ch)) continue;
            const nextMap = buildChannelServiceEventsMap(ch);
            nextMap[data.monitor.id] = entry.events.slice();
            const resp = await updateChannelServiceEvents(cid, nextMap);
            if (resp && resp.item) {
              const pos = state.channels.findIndex(function (c) { return c && c.id === cid; });
              if (pos >= 0) state.channels[pos] = resp.item;
            }
          }
        } catch (be) {
          bindError = be;
        }
      }
      closeAddMonitorModal();
      syncMonitorCards();
      if (bindError) {
        toast(tx("已新增监控：{name}，但通知渠道订阅更新失败：{err}", "Monitor added: {name}, but channel subscription failed: {err}", { name: data.monitor.name, err: bindError.message || t("common.networkError", null, "网络异常") }));
      } else {
        toast(tx("已新增监控：{name}", "Monitor added: {name}", { name: data.monitor.name }));
      }
    } catch (e) {
      if (errEl) { errEl.textContent = e.message || tx("创建失败", "Creation failed"); errEl.classList.remove("hidden"); }
    } finally {
      if (btn) { btn.disabled = false; btn.textContent = t("mon.createAndProbe", null, "创建并开始探测"); }
    }
  }

  async function load() {
    if (!isModuleOn("liveProbes") && !isModuleOn("customMonitors")) {
      return false;
    }
    try {
      const res = await fetch("/api/actions/monitors?beats=60&t=" + Date.now(), { cache: "no-store" });
      const data = await res.json().catch(function () { return null; });
      if (!res.ok || !data || !data.ok || !Array.isArray(data.items)) throw new Error("Invalid monitor response");
      const firstLoad = !state.loaded;
      const hadError = Boolean(state.loadError);
      const prevCustomSig = getCustomMonitorsSignature();
      state.monitors.clear();
      for (let i = 0; i < data.items.length; i++) {
        state.monitors.set(data.items[i].id, data.items[i]);
      }
      state.globalMutedUntil = data.globalMutedUntil !== undefined ? data.globalMutedUntil : null;
      state.summary = data.summary || null;
      state.loaded = true;
      state.loadError = false;
      if (window.PortalCharts && typeof window.PortalCharts.setGlobalMutedUntil === "function") {
        window.PortalCharts.setGlobalMutedUntil(state.globalMutedUntil);
      }
      const nextCustomSig = getCustomMonitorsSignature();
      if (firstLoad || hadError || nextCustomSig !== prevCustomSig) {
        syncMonitorCards();
      } else {
        patchAllCards();
      }
      if (state.activeSheetSvcId) {
        hydrateSheetOverview(state.activeSheetSvcId);
        if (state.activeSheetTab === "monitor" && !state.policyDirty) {
          renderSheetPolicyPane(state.activeSheetSvcId);
        }
      }
      loadChannels();
      return true;
    } catch (_) {
      state.loadError = true;
      syncMonitorCards();
      return false;
    }
  }

  function updateChannelsBadgeFromState() {
    const total = state.channels.length;
    const enabled = state.channels.filter(function (c) { return c && c.enabled !== false; }).length;
    state.channelsSummary = { total: total, enabled: enabled };
    const badge = document.getElementById("feishu-bot-badge");
    if (!badge) return;
    badge.classList.remove("hidden", "ok", "warn", "paused");
    if (enabled > 0) {
      badge.textContent = t("mon.channelsBadge", { count: enabled }, enabled + " 个渠道");
      badge.classList.add("ok");
    } else if (total > 0) {
      badge.textContent = t("common.disabled", null, "已停用");
      badge.classList.add("paused");
    } else {
      badge.textContent = t("common.unconfigured", null, "未配置");
      badge.classList.add("warn");
    }
  }

  function applyChannelsList(items) {
    if (!Array.isArray(items)) return;
    state.channels = items.slice();
    state.channelsLoaded = true;
    updateChannelsBadgeFromState();
    if (state.activeSheetSvcId && state.activeSheetTab === "monitor") {
      const chHost = document.getElementById("sheet-mon-channels");
      if (chHost) renderSheetPolicyChannels(state.activeSheetSvcId);
      else if (!state.policyDirty) renderSheetPolicyPane(state.activeSheetSvcId);
    }
    if (state.addMonitorDraft) {
      const addChHost = document.getElementById("add-mon-channels");
      if (addChHost) addChHost.innerHTML = buildAddMonitorChannelsHtml();
    }
  }

  async function loadChannels() {
    if (!isModuleOn("notifications")) {
      return false;
    }
    try {
      let items = null;
      if (window.PortalConfig && typeof window.PortalConfig.listChannels === "function") {
        const data = await window.PortalConfig.listChannels();
        if (data && Array.isArray(data.items)) items = data.items;
      } else {
        const res = await fetch("/api/portal/channels?t=" + Date.now(), { cache: "no-store" });
        const data = await res.json().catch(function () { return null; });
        if (res.ok && data && Array.isArray(data.items)) items = data.items;
      }
      if (!Array.isArray(items)) return false;
      applyChannelsList(items);
      return true;
    } catch (_) {
      return false;
    }
  }

  function handleHeartbeatEvent(ev) {
    if (!ev || !ev.monitorId) return;
    const id = ev.monitorId;
    const m = state.monitors.get(id);
    if (!m) { load(); return; }
    const prevState = m.state;
    const hb = ev.heartbeat;
    if (hb) {
      if (!Array.isArray(m.heartbeats)) m.heartbeats = [];
      m.heartbeats.push(hb);
      if (m.heartbeats.length > 180) m.heartbeats.splice(0, m.heartbeats.length - 180);
      m.lastCheckAt = hb.ts || new Date().toISOString();
      m.lastStatus = hb.status;
      m.lastLatencyMs = hb.latencyMs;
      m.lastError = hb.error;
    }
    if (ev.uptime24h !== undefined) m.uptime24h = ev.uptime24h;
    if (ev.avgLatencyMs !== undefined) m.avgLatencyMs = ev.avgLatencyMs;
    if (ev.p95LatencyMs !== undefined) m.p95LatencyMs = ev.p95LatencyMs;
    if (ev.state) m.state = ev.state;
    if (ev.nextCheckAt) m.nextCheckAt = ev.nextCheckAt;
    // Targeted in-place DOM patch for ONLY this service card!
    const card = document.querySelector(".svc-card[data-svc-id=\"" + cssEsc(id) + "\"]");
    if (card) patchCardElement(card, m);
    if (state.activeSheetSvcId === id) hydrateSheetOverview(id);
    if (ev.state && ev.state !== prevState) {
      notifyLiveStatusChange(m);
    }
  }

  function connectSse() {
    if (typeof EventSource !== "function") {
      if (window.PortalCharts) window.PortalCharts.setSseStatus("offline");
      return;
    }
    if (state.sse) {
      try { state.sse.close(); } catch (_) {}
      state.sse = null;
    }
    clearTimeout(state.sseReconnectTimer);
    try {
      const es = new EventSource("/api/actions/events");
      state.sse = es;
      let resyncedOnThisConn = false;
      function handleSseOpen() {
        state.sseBackoffMs = 1000;
        if (window.PortalCharts && typeof window.PortalCharts.setSseStatus === "function") {
          window.PortalCharts.setSseStatus("live");
        }
        if (state.sseHadDisconnect && !resyncedOnThisConn) {
          resyncedOnThisConn = true;
          state.sseHadDisconnect = false;
          if (window.PortalCharts) {
            if (typeof window.PortalCharts.refreshSnapshot === "function") window.PortalCharts.refreshSnapshot();
            else if (typeof window.PortalCharts.load === "function") window.PortalCharts.load();
          }
          load();
        }
      }
      es.addEventListener("hello", handleSseOpen);
      es.addEventListener("open", handleSseOpen);
      es.addEventListener("monitor:heartbeat", function (e) {
        try { handleHeartbeatEvent(JSON.parse(e.data)); } catch (_) {}
      });
      es.addEventListener("monitor:state", function (e) {
        try {
          const d = JSON.parse(e.data);
          if (d && d.monitorId) {
            const m = state.monitors.get(d.monitorId);
            if (m) {
              m.state = d.to || m.state;
              m.lastError = d.error || null;
              const card = document.querySelector(".svc-card[data-svc-id=\"" + cssEsc(d.monitorId) + "\"]");
              if (card) patchCardElement(card, m);
              notifyLiveStatusChange(m);
            } else {
              notifyLiveStatusChange({ id: d.monitorId, name: d.name, host: d.host, tier: d.tier, state: d.to, lastError: d.error || null });
            }
            if (d.to === "down") toast(tx("⚠ 服务不可达：", "⚠ Service unreachable: ") + (d.name || d.monitorId) + (d.error ? " · " + d.error : ""));
            else if (d.from === "down" && d.to === "up") toast(tx("✅ 服务已恢复：", "✅ Service recovered: ") + (d.name || d.monitorId));
            if (window.PortalOpsViews) window.PortalOpsViews.onOverviewUpdated("incidents");
          }
        } catch (_) {}
      });
      es.addEventListener("monitor:config", function (e) {
        try {
          const d = JSON.parse(e.data);
          if (d && d.globalMutedUntil !== undefined) {
            state.globalMutedUntil = d.globalMutedUntil;
            if (window.PortalCharts) window.PortalCharts.setGlobalMutedUntil(d.globalMutedUntil);
          }
          if (d && d.action && d.action !== "mute") load();
        } catch (_) {}
      });
      es.addEventListener("telemetry:sample", function (e) {
        try {
          if (window.PortalCharts) window.PortalCharts.ingestSample(JSON.parse(e.data));
        } catch (_) {}
      });
      es.addEventListener("telemetry:config", function (e) {
        try {
          if (window.PortalCharts) window.PortalCharts.applyConfig(JSON.parse(e.data));
        } catch (_) {}
      });
      es.addEventListener("job:update", function (e) {
        try {
          const payload = JSON.parse(e.data);
          if (typeof window.__portalOnSseJobUpdate === "function") {
            window.__portalOnSseJobUpdate(payload);
          } else if (window.PortalDock && typeof window.PortalDock.applySseUpdate === "function") {
            window.PortalDock.applySseUpdate(payload);
          }
        } catch (_) {}
      });
      es.addEventListener("overview:updated", function (e) {
        try {
          const d = JSON.parse(e.data);
          if (window.PortalOpsViews && d && d.kind) window.PortalOpsViews.onOverviewUpdated(d.kind);
        } catch (_) {}
      });
      es.addEventListener("portal:config", function (e) {
        try {
          const d = JSON.parse(e.data);
          if (window.PortalConfig && typeof window.PortalConfig.onSseEvent === "function") {
            window.PortalConfig.onSseEvent("portal:config", d);
          }
        } catch (_) {}
      });
      es.addEventListener("portal:channels", function (e) {
        try {
          const d = JSON.parse(e.data);
          if (window.PortalConfig && typeof window.PortalConfig.onSseEvent === "function") {
            window.PortalConfig.onSseEvent("portal:channels", d);
          } else if (d && Array.isArray(d.items)) {
            applyChannelsList(d.items);
          } else {
            loadChannels();
          }
        } catch (_) {}
      });
      es.onerror = function () {
        state.sseHadDisconnect = true;
        if (window.PortalCharts) window.PortalCharts.setSseStatus("reconnecting");
        try { es.close(); } catch (_) {}
        state.sse = null;
        const delay = state.sseBackoffMs;
        state.sseBackoffMs = Math.min(15000, Math.round(state.sseBackoffMs * 1.8));
        clearTimeout(state.sseReconnectTimer);
        state.sseReconnectTimer = setTimeout(connectSse, delay);
      };
    } catch (_) {
      if (window.PortalCharts) window.PortalCharts.setSseStatus("offline");
    }
  }

  function showHbTooltip(barEl, e) {
    const tip = document.getElementById("portal-hb-tooltip");
    if (!tip) return;
    const svcId = barEl.getAttribute("data-hb-svc");
    const idx = Number(barEl.getAttribute("data-hb-idx"));
    const m = getMonitor(svcId);
    const beat = m && Array.isArray(m.heartbeats) ? m.heartbeats[idx] : null;
    if (!beat) return;
    const st = beatClass(beat);
    const statusLine = beat.status ? ("HTTP " + beat.status) : stateLabel(st);
    const latLine = typeof beat.latencyMs === "number" ? (Math.round(beat.latencyMs) + "ms") : "";
    tip.innerHTML =
      "<div style=\"font-weight:700\">" + esc(stateLabel(st)) + (latLine ? " · " + esc(latLine) : "") + "</div>" +
      "<div style=\"color:rgba(226,234,255,0.75)\">" + esc(statusLine) + " · " + esc(fmtClock(beat.ts)) + "</div>" +
      (beat.error ? "<div style=\"color:#fb7185;margin-top:2px\">" + esc(beat.error) + "</div>" : "");
    tip.classList.remove("hidden");
    const rect = barEl.getBoundingClientRect();
    const vw = window.innerWidth || 1280;
    const w = tip.offsetWidth || 210;
    const h = tip.offsetHeight || 54;
    let left = (e && e.clientX ? e.clientX : rect.left) - w / 2;
    left = Math.max(10, Math.min(vw - w - 10, left));
    let top = rect.top - h - 8;
    if (top < 10) top = rect.bottom + 8;
    tip.style.left = Math.round(left) + "px";
    tip.style.top = Math.round(top) + "px";
  }

  function hideHbTooltip() {
    const tip = document.getElementById("portal-hb-tooltip");
    if (tip) tip.classList.add("hidden");
  }

  function init() {
    if (state.initialized) return;
    state.initialized = true;

    document.addEventListener("mouseover", function (e) {
      const bar = e.target && e.target.closest ? e.target.closest(".hb-bar[data-hb-svc]") : null;
      if (bar) showHbTooltip(bar, e);
    });
    document.addEventListener("mouseout", function (e) {
      const bar = e.target && e.target.closest ? e.target.closest(".hb-bar[data-hb-svc]") : null;
      if (bar) hideHbTooltip();
    });

    function onPolicyFieldChange(e) {
      const t = e && e.target;
      if (!t) return;
      if (!t.id) return;
      if (t.id === "mon-paused" || t.id === "mon-interval" || t.id === "mon-retries" ||
          t.id === "mon-retry-sec" || t.id === "mon-timeout" || t.id === "mon-codes" ||
          t.id === "mon-redirects" || t.id === "mon-resend") {
        if (state.activeSheetSvcId) {
          state.policyDirty = true;
          capturePolicyDraft(state.activeSheetSvcId);
        }
      }
    }
    document.addEventListener("input", onPolicyFieldChange);
    document.addEventListener("change", onPolicyFieldChange);

    document.addEventListener("click", function (e) {
      const tabBtn = e.target && e.target.closest ? e.target.closest("[data-sheet-tab]") : null;
      if (tabBtn) {
        switchSheetTab(tabBtn.getAttribute("data-sheet-tab"));
        return;
      }
      const addBtn = e.target && e.target.closest ? e.target.closest("#btn-add-monitor") : null;
      if (addBtn) {
        openAddMonitorModal();
        return;
      }
      const openChBtn = e.target && e.target.closest ? e.target.closest("[data-mon-open-channels]") : null;
      if (openChBtn) {
        if (typeof e.preventDefault === "function") e.preventDefault();
        closeAddMonitorModal();
        openChannelsSettings(null);
        return;
      }
      const editChBtn = e.target && e.target.closest ? e.target.closest("[data-mon-edit-channel]") : null;
      if (editChBtn) {
        if (typeof e.preventDefault === "function") e.preventDefault();
        openChannelsSettings(editChBtn.getAttribute("data-mon-edit-channel"));
        return;
      }
      const monEvBtn = e.target && e.target.closest ? e.target.closest("[data-mon-ch-ev][data-mon-ch-id]") : null;
      if (monEvBtn) {
        if (typeof e.preventDefault === "function") e.preventDefault();
        const chId = monEvBtn.getAttribute("data-mon-ch-id");
        const svcId = monEvBtn.getAttribute("data-mon-svc") || state.activeSheetSvcId;
        const evKey = monEvBtn.getAttribute("data-mon-ch-ev");
        toggleChannelEventForService(chId, svcId, evKey);
        return;
      }
      const addEvBtn = e.target && e.target.closest ? e.target.closest("[data-add-ch-ev][data-add-ch-id]") : null;
      if (addEvBtn) {
        if (typeof e.preventDefault === "function") e.preventDefault();
        const chId = addEvBtn.getAttribute("data-add-ch-id");
        const evKey = addEvBtn.getAttribute("data-add-ch-ev");
        if (chId && CHANNEL_EVENT_KEYS.indexOf(evKey) >= 0) {
          if (!state.addMonitorDraft || !state.addMonitorDraft.channelEvents) {
            state.addMonitorDraft = { channelEvents: {} };
          }
          const cur = normalizeChannelEvents(state.addMonitorDraft.channelEvents[chId]);
          const pos = cur.indexOf(evKey);
          if (pos >= 0) cur.splice(pos, 1);
          else cur.push(evKey);
          const next = normalizeChannelEvents(cur);
          if (next.length > 0) state.addMonitorDraft.channelEvents[chId] = next;
          else delete state.addMonitorDraft.channelEvents[chId];
          const addHost = document.getElementById("add-mon-channels");
          if (addHost) addHost.innerHTML = buildAddMonitorChannelsHtml();
        }
        return;
      }
      if (e.target && e.target.closest && e.target.closest("[data-modal-close]")) {
        closeAddMonitorModal();
        return;
      }
      if (e.target && e.target.getAttribute && e.target.getAttribute("data-modal-backdrop") === "1") {
        closeAddMonitorModal();
        return;
      }
      if (e.target && e.target.closest && e.target.closest("[data-add-mon-submit]")) {
        submitAddMonitor();
        return;
      }
      const addCodePreset = e.target && e.target.closest ? e.target.closest("[data-add-code-preset]") : null;
      if (addCodePreset) {
        const inp = document.getElementById("add-mon-codes");
        if (inp) inp.value = addCodePreset.getAttribute("data-add-code-preset");
        return;
      }
      const codePreset = e.target && e.target.closest ? e.target.closest("[data-mon-code-preset]") : null;
      if (codePreset) {
        const inp = document.getElementById("mon-codes");
        if (inp) {
          inp.value = codePreset.getAttribute("data-mon-code-preset");
          if (state.activeSheetSvcId) {
            state.policyDirty = true;
            capturePolicyDraft(state.activeSheetSvcId);
          }
        }
        return;
      }
      const probeBtn = e.target && e.target.closest ? e.target.closest("[data-mon-probe]") : null;
      if (probeBtn) {
        probeMonitor(probeBtn.getAttribute("data-mon-probe"), probeBtn);
        return;
      }
      const testAlertBtn = e.target && e.target.closest ? e.target.closest("[data-mon-test-alert]") : null;
      if (testAlertBtn) {
        if (typeof e.preventDefault === "function") e.preventDefault();
        if (typeof e.stopPropagation === "function") e.stopPropagation();
        sendTestAlert(testAlertBtn.getAttribute("data-mon-test-alert"), testAlertBtn);
        return;
      }
      const savePolicyBtn = e.target && e.target.closest ? e.target.closest("[data-mon-save]") : null;
      if (savePolicyBtn) {
        savePolicyFromSheet(savePolicyBtn.getAttribute("data-mon-save"));
        return;
      }
      const maintBtn = e.target && e.target.closest ? e.target.closest("[data-mon-maint]") : null;
      if (maintBtn) {
        const mins = Number(maintBtn.getAttribute("data-mon-maint"));
        const id = maintBtn.getAttribute("data-mon-id");
        const until = mins > 0 ? new Date(Date.now() + mins * 60000).toISOString() : null;
        patchMonitorConfig(id, { maintenanceUntil: until }, mins > 0 ? tx("已开启维护静音 {m} 分钟", "Maintenance muted for {m} min", { m: mins }) : tx("已取消维护静音", "Maintenance mute cleared"));
        return;
      }
      const delBtn = e.target && e.target.closest ? e.target.closest("[data-mon-delete]") : null;
      if (delBtn) {
        const id = delBtn.getAttribute("data-mon-delete");
        if (!delBtn.classList.contains("btn-confirming")) {
          delBtn.classList.add("btn-confirming");
          delBtn.textContent = t("mon.confirmDelete", null, "再次点击确认删除");
          setTimeout(function () {
            if (delBtn.classList.contains("btn-confirming")) {
              delBtn.classList.remove("btn-confirming");
              delBtn.textContent = t("mon.deleteCustom", null, "🗑 删除自定义监控");
            }
          }, 3500);
          return;
        }
        deleteCustomMonitor(id);
        return;
      }
    });

    const readyP = (window.PortalConfig && window.PortalConfig.ready && typeof window.PortalConfig.ready.then === "function")
      ? window.PortalConfig.ready
      : Promise.resolve();
    if (window.PortalConfig && typeof window.PortalConfig.subscribe === "function") {
      window.PortalConfig.subscribe(function (_cfg, eventType, detail) {
        if (eventType === "channels") {
          if (detail && Array.isArray(detail.items)) {
            applyChannelsList(detail.items);
          } else {
            loadChannels();
          }
        }
      });
    }
    readyP.then(function () {
      if (isModuleOn("liveProbes") || isModuleOn("customMonitors")) {
        load();
      } else if (isModuleOn("notifications")) {
        loadChannels();
      }
      connectSse();
    });
    if (window.PortalI18n && typeof window.PortalI18n.subscribe === "function") {
      window.PortalI18n.subscribe(function () {
        patchAllCards();
        if (state.channelsLoaded) updateChannelsBadgeFromState();
        if (state.activeSheetSvcId) {
          hydrateSheetOverview(state.activeSheetSvcId);
          if (state.activeSheetTab === "monitor" && !state.policyDirty) {
            renderSheetPolicyPane(state.activeSheetSvcId);
          }
        }
      });
    }
  }

  window.PortalMonitor = {
    init: init,
    load: load,
    getMonitor: getMonitor,
    getCustomServices, getAllUserMonitors, getCollabMonitors,
    updateMonitorCard, setMonitorHidden, deleteMonitor,
    sanitizeCssBg: sanitizeCssBg,
    fmtDuration: fmtDuration,
    buildCardHeartbeatRowHtml: buildCardHeartbeatRowHtml,
    patchAllCards: patchAllCards,
    patchCardElement: patchCardElement,
    onSheetOpened: onSheetOpened,
    onSheetClosed: onSheetClosed,
    switchSheetTab: switchSheetTab,
    hydrateSheetOverview: hydrateSheetOverview,
    openAddMonitorModal: openAddMonitorModal,
    closeAddMonitorModal: closeAddMonitorModal,
    submitAddMonitor: submitAddMonitor,
    loadChannels: loadChannels,
    loadFeishuBotsBadge: loadChannels,
    sendTestAlert: sendTestAlert,
    savePolicyFromSheet: savePolicyFromSheet,
    handleHeartbeatEvent: handleHeartbeatEvent,
    setGlobalMutedUntil: function (val) { state.globalMutedUntil = val; },
    getState: function () {
      return {
        loaded: state.loaded, loadError: state.loadError, items: Array.from(state.monitors.values()),
        count: state.monitors.size,
        customCount: getCustomServices().length,
        globalMutedUntil: state.globalMutedUntil,
        activeSheetTab: state.activeSheetTab,
        policyDirty: state.policyDirty,
        channelsLoaded: state.channelsLoaded,
        channelsCount: state.channels.length,
        feishuBotsLoaded: state.channelsLoaded,
        feishuBotsCount: state.channels.length,
        testingCount: state.testingMonitors.size
      };
    }
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();

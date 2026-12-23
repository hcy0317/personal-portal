(function () {
  "use strict";

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c];
    });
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
  function localizeDefault(text) {
    if (typeof window !== "undefined" && window.PortalI18n && typeof window.PortalI18n.localizeDefaultText === "function") {
      return window.PortalI18n.localizeDefaultText(text);
    }
    return text;
  }

  function formatBps(bps) {
    const n = Number(bps);
    if (!Number.isFinite(n) || n < 0) return "0 B/s";
    if (n < 1024) return Math.round(n) + " B/s";
    if (n < 1048576) return (n / 1024).toFixed(1) + " KB/s";
    if (n < 1073741824) return (n / 1048576).toFixed(2) + " MB/s";
    return (n / 1073741824).toFixed(2) + " GB/s";
  }

  function formatBpsAxis(bps) {
    const n = Number(bps);
    if (!Number.isFinite(n) || n <= 0) return "0";
    if (n < 1024) return Math.round(n) + " B/s";
    if (n < 1048576) return (n / 1024).toFixed(n < 10240 ? 1 : 0) + " KB/s";
    if (n < 1073741824) return (n / 1048576).toFixed(1) + " MB/s";
    return (n / 1073741824).toFixed(2) + " GB/s";
  }

  function formatStorageGb(gb) {
    const n = Number(gb);
    if (gb == null || !Number.isFinite(n) || n < 0) return "--";
    if (n >= 1024) return (n / 1024).toFixed(2) + " TB";
    return n.toFixed(1) + " GB";
  }

  function formatAxisTime(ts, showSeconds) {
    if (!ts) return "";
    const d = new Date(ts);
    if (Number.isNaN(d.getTime())) return "";
    return d.toLocaleTimeString(localeTag(), showSeconds
      ? { hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false }
      : { hour: "2-digit", minute: "2-digit", hour12: false });
  }

  function computeSeriesStats(points, getter) {
    if (!Array.isArray(points) || points.length === 0) {
      return { count: 0, avg: null, max: null, min: null, latest: null };
    }
    let sum = 0;
    let count = 0;
    let max = -Infinity;
    let min = Infinity;
    let latest = null;
    for (let i = 0; i < points.length; i++) {
      const v = getter(points[i]);
      if (typeof v === "number" && Number.isFinite(v)) {
        sum += v;
        count++;
        if (v > max) max = v;
        if (v < min) min = v;
        latest = v;
      }
    }
    if (count === 0) return { count: 0, avg: null, max: null, min: null, latest: null };
    return { count: count, avg: sum / count, max: max, min: min, latest: latest };
  }

  function formatClock(ts) {
    if (!ts) return "";
    const d = new Date(ts);
    if (Number.isNaN(d.getTime())) return "";
    return d.toLocaleTimeString(localeTag(), { hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false });
  }

  function formatUptime(sec) {
    const s = Number(sec);
    if (!Number.isFinite(s) || s <= 0) return t("common.running", null, "运行中");
    const d = Math.floor(s / 86400);
    const h = Math.floor((s % 86400) / 3600);
    const m = Math.floor((s % 3600) / 60);
    if (d > 0) return d + tx("天 ", "d ") + h + tx("时", "h");
    if (h > 0) return h + tx("时 ", "h ") + m + tx("分", "m");
    return Math.max(1, m) + tx("分钟", "m");
  }

  function formatMuteUntil(val) {
    if (val === -1 || val === "-1") return { muted: true, indefinite: true, label: t("charts.mutedForever", null, "🔕 永久静音"), banner: t("charts.mutedForeverBanner", null, "全局告警通知已永久静音（监控探活仍在后台运行）") };
    if (!val) return { muted: false, indefinite: false, label: t("charts.alertsOn", null, "🔔 告警开"), banner: "" };
    const ms = Date.parse(val);
    if (!Number.isFinite(ms) || ms <= Date.now()) {
      return { muted: false, indefinite: false, label: t("charts.alertsOn", null, "🔔 告警开"), banner: "" };
    }
    const d = new Date(ms);
    const hm = d.toLocaleTimeString(localeTag(), { hour: "2-digit", minute: "2-digit", hour12: false });
    const full = d.toLocaleString(localeTag(), { month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false });
    return { muted: true, indefinite: false, label: t("charts.mutedUntil", { time: hm }, "🔕 静音至 " + hm), banner: t("charts.mutedUntilBanner", { time: full }, "全局告警通知静音中，将于 " + full + " 自动恢复") };
  }

  const HOST_DEFAULTS = {
    local: { id: "local", label: "Local · 本机主机" }
  };

  function isTelemetryEnabled() {
    return !(window.PortalConfig && typeof window.PortalConfig.isModuleEnabled === "function" && !window.PortalConfig.isModuleEnabled("telemetry"));
  }

  function isBackupMatrixEnabled() {
    return !(window.PortalConfig && typeof window.PortalConfig.isModuleEnabled === "function" && !window.PortalConfig.isModuleEnabled("backupMatrix"));
  }

  function getBackupIntegrationConfig(cfg) {
    const c = cfg || (window.PortalConfig && typeof window.PortalConfig.get === "function" ? window.PortalConfig.get() : null);
    return (c && c.integrations && c.integrations.backup) ? c.integrations.backup : null;
  }

  function isBackupIntegrationEnabled(cfg) {
    const b = getBackupIntegrationConfig(cfg);
    return Boolean(b && b.enabled && b.mode && b.mode !== "disabled");
  }

  function computeBackupSignature(cfg) {
    const b = getBackupIntegrationConfig(cfg);
    const modOn = !(cfg && cfg.modules && cfg.modules.backupMatrix === false);
    if (!b) return JSON.stringify({ modOn: modOn, enabled: false });
    return JSON.stringify({
      modOn: modOn,
      enabled: Boolean(b.enabled),
      mode: b.mode || "disabled",
      summaryFilePath: b.summaryFilePath || "",
      statusUrl: b.statusUrl || "",
      maxAgeHours: b.maxAgeHours || 0,
      targets: Array.isArray(b.targets) ? b.targets : []
    });
  }

  function formatBackupTime(iso) {
    if (!iso) return "";
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return String(iso);
    return d.toLocaleString("zh-CN", { month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false });
  }

  function getConfiguredHosts() {
    if (!window.PortalConfig || typeof window.PortalConfig.get !== "function") return [];
    const cfg = window.PortalConfig.get();
    return (cfg && cfg.telemetry && Array.isArray(cfg.telemetry.hosts)) ? cfg.telemetry.hosts : [];
  }

  function getOverlayHostDefaults() {
    const raw = (typeof window !== "undefined" && window.__PORTAL_OVERLAY__) ? window.__PORTAL_OVERLAY__.hostDefaults : null;
    if (!raw || typeof raw !== "object") return { ids: [], map: {} };
    const ids = [];
    const map = {};
    if (Array.isArray(raw)) {
      raw.forEach(function (item) {
        const id = typeof item === "string" ? item.trim() : (item && typeof item.id === "string" ? item.id.trim() : "");
        if (!id || map[id]) return;
        const label = (item && typeof item === "object" && typeof item.label === "string" && item.label.trim()) ? item.label.trim() : id;
        ids.push(id);
        map[id] = { id: id, label: label };
      });
    } else {
      Object.keys(raw).forEach(function (key) {
        const v = raw[key];
        const id = (v && typeof v === "object" && typeof v.id === "string" && v.id.trim()) ? v.id.trim() : String(key || "").trim();
        if (!id || map[id]) return;
        const label = typeof v === "string" ? v.trim() : ((v && typeof v === "object" && typeof v.label === "string" && v.label.trim()) ? v.label.trim() : id);
        ids.push(id);
        map[id] = { id: id, label: label };
      });
    }
    return { ids: ids, map: map };
  }

  function getHostLabel(hostId, hostObj) {
    if (hostObj && hostObj.label) return hostObj.label;
    const cfgHosts = getConfiguredHosts();
    const matched = cfgHosts.find(function (h) { return h && h.id === hostId; });
    if (matched && matched.label) return matched.label;
    const ovHosts = getOverlayHostDefaults();
    if (ovHosts.map[hostId] && ovHosts.map[hostId].label) {
      return ovHosts.map[hostId].label;
    }
    if (HOST_DEFAULTS[hostId] && HOST_DEFAULTS[hostId].label) {
      return HOST_DEFAULTS[hostId].label;
    }
    return hostId;
  }

  function computeHostsSignature(cfg) {
    const hosts = (cfg && cfg.telemetry && Array.isArray(cfg.telemetry.hosts)) ? cfg.telemetry.hosts : [];
    return JSON.stringify(hosts.map(function (h) {
      return h ? [h.id || "", h.label || "", h.type || "", h.enabled !== false, h.sshTarget || "", h.gpu, Array.isArray(h.disks) ? h.disks.join(",") : ""] : null;
    }));
  }

  function computeHistoryLimit() {
    const windowMinutes = Math.max(1, Math.round((state.windowSec || 900) / 60));
    const intervalSec = Math.max(1, Number(state.intervalSec) || 5);
    return Math.min(MAX_HISTORY_POINTS, Math.max(180, Math.ceil((windowMinutes * 60) / intervalSec) + 12));
  }

  function getHostOrder() {
    const keys = Object.keys(state.hosts);
    let cfgEnabled = getConfiguredHosts().filter(function (h) { return h && h.id && h.enabled !== false; }).map(function (h) { return h.id; });
    if (cfgEnabled.length === 0) {
      const ovIds = getOverlayHostDefaults().ids;
      if (ovIds.length > 0) cfgEnabled = ovIds;
    }
    if (keys.length > 0) {
      const ordered = [];
      cfgEnabled.forEach(function (id) { if (Object.prototype.hasOwnProperty.call(state.hosts, id) && !ordered.includes(id)) ordered.push(id); });
      keys.forEach(function (id) { if (!ordered.includes(id)) ordered.push(id); });
      return ordered;
    }
    return cfgEnabled;
  }

  const MAX_HISTORY_POINTS = 720;

  const state = {
    loaded: false,
    loading: true,
    available: false,
    intervalSec: 5,
    effectiveIntervalSec: null,
    idleMode: false,
    allowedIntervals: [3, 5, 10, 15, 30, 60],
    windowSec: 900, // 300 (5m) | 900 (15m) | 3600 (1h)
    sseStatus: "connecting", // "live" | "reconnecting" | "offline" | "connecting"
    globalMutedUntil: null,
    muteMenuOpen: false,
    hosts: {},
    expandedHost: null,
    detailHoverIndex: null,
    detailHoverChart: null,
    hoveredCanvasKey: null,
    pendingHover: null,
    hoverRafId: null,
    stalenessTimer: null,
    backupStatus: null,
    backupLoading: false,
    backupError: null,
    fallbackCtx: { health: null, beszel: {}, live: null },
    rafDrawId: null,
    initialized: false
  };

  function getCssVar(name, fallback) {
    if (typeof getComputedStyle !== "function" || !document.documentElement) return fallback;
    const v = getComputedStyle(document.documentElement).getPropertyValue(name);
    return (v && v.trim()) || fallback;
  }

  function getTooltipEl() {
    let el = document.getElementById("portal-chart-tooltip");
    if (!el && document.body) {
      el = document.createElement("div");
      el.id = "portal-chart-tooltip";
      el.className = "chart-tooltip hidden";
      document.body.appendChild(el);
    }
    return el;
  }

  function showTooltip(clientX, clientY, html) {
    const el = getTooltipEl();
    if (!el) return;
    el.innerHTML = html;
    el.classList.remove("hidden");
    const pad = 14;
    const vw = window.innerWidth || 1280;
    const vh = window.innerHeight || 720;
    const w = el.offsetWidth || 200;
    const h = el.offsetHeight || 70;
    let left = clientX + pad;
    let top = clientY - h - 10;
    if (left + w > vw - 10) left = Math.max(10, clientX - w - pad);
    if (top < 10) top = Math.min(vh - h - 10, clientY + pad);
    el.style.left = left + "px";
    el.style.top = top + "px";
  }

  function hideTooltip() {
    const el = document.getElementById("portal-chart-tooltip");
    if (el) el.classList.add("hidden");
  }

  function filterHistoryByWindow(history) {
    if (!Array.isArray(history) || history.length === 0) return [];
    const now = Date.now();
    const cutoff = now - state.windowSec * 1000;
    const filtered = history.filter(function (pt) {
      const t = typeof pt.ts === "number" ? pt.ts : Date.parse(pt.ts);
      return !Number.isFinite(t) || t >= cutoff;
    });
    return filtered.length >= 2 ? filtered : history.slice(-Math.min(history.length, 60));
  }

  function getHistoryCoverageHint(history) {
    if (!Array.isArray(history) || history.length < 2) return "";
    let minTs = Infinity;
    let maxTs = -Infinity;
    for (let i = 0; i < history.length; i++) {
      const t = typeof history[i].ts === "number" ? history[i].ts : Date.parse(history[i].ts);
      if (!Number.isFinite(t)) continue;
      if (t < minTs) minTs = t;
      if (t > maxTs) maxTs = t;
    }
    if (!Number.isFinite(minTs) || !Number.isFinite(maxTs) || maxTs <= minTs) return "";
    const spanSec = Math.round((maxTs - minTs) / 1000);
    if (spanSec >= state.windowSec * 0.9) return "";
    if (spanSec < 60) return t("charts.sampledSpan", { span: Math.max(1, spanSec) + "s" }, "已采 " + Math.max(1, spanSec) + "s");
    if (spanSec < 3600) return t("charts.sampledSpan", { span: Math.max(1, Math.round(spanSec / 60)) + "m" }, "已采 " + Math.max(1, Math.round(spanSec / 60)) + "m");
    return t("charts.sampledSpan", { span: (spanSec / 3600).toFixed(1) + "h" }, "已采 " + (spanSec / 3600).toFixed(1) + "h");
  }

  function renderControls() {
    const bar = document.getElementById("hero-controls-bar");
    if (bar) {
      const sseLabel = state.sseStatus === "live" ? t("charts.sseLive", null, "实时") : (state.sseStatus === "reconnecting" ? t("charts.sseReconnecting", null, "重连中") : (state.sseStatus === "offline" ? t("charts.ssePolling", null, "轮询") : t("charts.sseConnecting", null, "连接中")));
      const sseCls = state.sseStatus === "live" ? "live" : (state.sseStatus === "reconnecting" ? "reconnecting" : "offline");
      const intOpts = state.allowedIntervals.map(function (sec) {
        return "<option value=\"" + sec + "\"" + (Number(state.intervalSec) === sec ? " selected" : "") + ">" + sec + "s</option>";
      }).join("");
      const winBtns = [
        { sec: 300, label: tx("5 分钟", "5m") },
        { sec: 900, label: tx("15 分钟", "15m") },
        { sec: 3600, label: tx("1 小时", "1h") }
      ].map(function (w) {
        return "<button class=\"ctrl-seg-btn" + (state.windowSec === w.sec ? " active" : "") + "\" type=\"button\" data-chart-window=\"" + w.sec + "\">" + esc(w.label) + "</button>";
      }).join("");
      const muteInfo = formatMuteUntil(state.globalMutedUntil);
      const effSec = Number(state.effectiveIntervalSec) > 0 ? Number(state.effectiveIntervalSec) : null;
      let intervalTitle = t("charts.intervalTitle", { sec: state.intervalSec }, "主机指标采样频率（当前配置 " + state.intervalSec + "s；无浏览器打开时后台自动降频节能）");
      if (state.idleMode && effSec && effSec !== Number(state.intervalSec)) {
        intervalTitle = t("charts.intervalTitleIdle", { sec: state.intervalSec, eff: effSec }, "主机指标采样频率（已配置 " + state.intervalSec + "s；空闲节能实际 " + effSec + "s，无浏览器打开时后台自动降频）");
      } else if (effSec && effSec !== Number(state.intervalSec)) {
        intervalTitle = t("charts.intervalTitleEff", { sec: state.intervalSec, eff: effSec }, "主机指标采样频率（已配置 " + state.intervalSec + "s，实际 " + effSec + "s；无浏览器打开时后台自动降频节能）");
      }
      const selectCls = "ctrl-select" + (state.idleMode ? " is-idle-mode" : "");
      bar.innerHTML =
        "<span id=\"sse-status-pill\" class=\"sse-pill " + sseCls + "\" title=\"" + esc(t("charts.sseTitle", null, "SSE 实时推送通道状态")) + "\"><span class=\"sse-dot\"></span>" + esc(sseLabel) + "</span>" +
        "<select id=\"telemetry-interval-select\" class=\"" + selectCls + "\" data-idle-mode=\"" + (state.idleMode ? "1" : "0") + "\" data-effective-interval=\"" + (effSec || state.intervalSec) + "\" title=\"" + esc(intervalTitle) + "\" aria-label=\"" + esc(t("charts.sampleIntervalAria", null, "采样频率")) + "\">" + intOpts + "</select>" +
        "<div class=\"ctrl-seg\" role=\"group\" aria-label=\"" + esc(t("charts.windowAria", null, "波形时间窗")) + "\">" + winBtns + "</div>" +
        "<div id=\"mute-control-wrap\" class=\"mute-wrap\">" +
          "<button id=\"btn-global-mute\" class=\"mute-btn" + (muteInfo.muted ? " muted" : "") + "\" type=\"button\" data-mute-toggle=\"1\">" + esc(muteInfo.label) + " ▾</button>" +
          "<div id=\"mute-menu\" class=\"mute-menu" + (state.muteMenuOpen ? "" : " hidden") + "\">" +
            "<button class=\"mute-menu-item\" type=\"button\" data-mute-minutes=\"0\">" + esc(t("charts.muteResumeItem", null, "🔔 恢复告警（开启）")) + "</button>" +
            "<button class=\"mute-menu-item\" type=\"button\" data-mute-minutes=\"30\">" + esc(t("charts.mute30m", null, "🔕 静音 30 分钟")) + "</button>" +
            "<button class=\"mute-menu-item\" type=\"button\" data-mute-minutes=\"120\">" + esc(t("charts.mute2h", null, "🔕 静音 2 小时")) + "</button>" +
            "<button class=\"mute-menu-item\" type=\"button\" data-mute-minutes=\"480\">" + esc(t("charts.mute8h", null, "🔕 静音 8 小时")) + "</button>" +
            "<button class=\"mute-menu-item danger\" type=\"button\" data-mute-minutes=\"-1\">" + esc(t("charts.muteForeverItem", null, "⛔ 永久静音")) + "</button>" +
          "</div>" +
        "</div>";
    }
    const banner = document.getElementById("global-mute-banner");
    if (banner) {
      const muteInfo = formatMuteUntil(state.globalMutedUntil);
      if (muteInfo.muted) {
        banner.classList.remove("hidden");
        banner.innerHTML =
          "<span>🔕 " + esc(muteInfo.banner) + "</span>" +
          "<button class=\"btn btn-sm\" type=\"button\" data-mute-minutes=\"0\">" + esc(t("charts.resumeAlerts", null, "恢复告警")) + "</button>";
      } else {
        banner.classList.add("hidden");
        banner.innerHTML = "";
      }
    }
  }

  async function updateInterval(sec) {
    const prev = state.intervalSec;
    state.intervalSec = sec;
    renderControls();
    try {
      const res = await fetch("/api/actions/host-metrics/config", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Portal-Action": "1" },
        body: JSON.stringify({ intervalSec: sec })
      });
      const data = await res.json().catch(function () { return null; });
      if (!res.ok || !data || !data.ok) throw new Error((data && data.error) || ("HTTP " + res.status));
      state.intervalSec = Number(data.intervalSec) || sec;
      if (Number(data.effectiveIntervalSec) > 0) state.effectiveIntervalSec = Number(data.effectiveIntervalSec);
      if (typeof data.idleMode === "boolean") state.idleMode = data.idleMode;
      renderControls();
      if (typeof window.showToast === "function") window.showToast(tx("采样间隔已调整为每 {sec} 秒", "Sampling interval set to {sec}s", { sec: state.intervalSec }));
    } catch (e) {
      state.intervalSec = prev;
      renderControls();
      if (typeof window.showToast === "function") window.showToast(tx("调整采样间隔失败：", "Failed to update sampling interval: ") + (e.message || t("common.networkError", null, "网络异常")));
    }
  }

  async function updateGlobalMute(minutes) {
    state.muteMenuOpen = false;
    renderControls();
    try {
      const res = await fetch("/api/actions/monitors/mute", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Portal-Action": "1" },
        body: JSON.stringify({ minutes: minutes })
      });
      const data = await res.json().catch(function () { return null; });
      if (!res.ok || !data || !data.ok) throw new Error((data && data.error) || ("HTTP " + res.status));
      state.globalMutedUntil = data.globalMutedUntil !== undefined ? data.globalMutedUntil : null;
      renderControls();
      if (window.PortalMonitor && typeof window.PortalMonitor.setGlobalMutedUntil === "function") {
        window.PortalMonitor.setGlobalMutedUntil(state.globalMutedUntil);
      }
      if (typeof window.showToast === "function") {
        window.showToast(minutes === 0 ? tx("已恢复全局告警通知", "Global alert notifications resumed") : (minutes === -1 ? tx("已开启永久全局静音", "Global alerts muted indefinitely") : tx("全局告警已静音 {m} 分钟", "Global alerts muted for {m} min", { m: minutes })));
      }
    } catch (e) {
      if (typeof window.showToast === "function") window.showToast(tx("设置全局静音失败：", "Failed to update global mute: ") + (e.message || t("common.networkError", null, "网络异常")));
    }
  }

  function drawLineSeries(canvas, points, seriesList, opts) {
    if (!canvas || typeof canvas.getContext !== "function") return;
    const rect = canvas.getBoundingClientRect();
    const cssW = Math.max(120, Math.round(rect.width || canvas.clientWidth || 240));
    const showAxes = Boolean(opts && opts.showAxes);
    const cssH = Math.max(showAxes ? 110 : 54, Math.round(rect.height || canvas.clientHeight || (showAxes ? 148 : 76)));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (canvas.width !== Math.round(cssW * dpr) || canvas.height !== Math.round(cssH * dpr)) {
      canvas.width = Math.round(cssW * dpr);
      canvas.height = Math.round(cssH * dpr);
    }
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, cssW, cssH);

    const padL = (opts && opts.padL != null) ? opts.padL : (showAxes ? (opts && opts.autoScale ? 64 : 40) : 4);
    const padR = (opts && opts.padR != null) ? opts.padR : (showAxes ? 10 : 4);
    const padT = (opts && opts.padT != null) ? opts.padT : (showAxes ? 12 : 18);
    const padB = (opts && opts.padB != null) ? opts.padB : (showAxes ? 22 : 6);
    const plotW = Math.max(10, cssW - padL - padR);
    const plotH = Math.max(10, cssH - padT - padB);
    canvas.__chartLayout = { padL: padL, padR: padR, padT: padT, padB: padB, cssW: cssW, cssH: cssH, plotW: plotW, plotH: plotH };

    // Compute Y scale up front so axis tick labels match data range
    let maxVal = (opts && opts.maxY != null) ? opts.maxY : 100;
    if (opts && opts.autoScale && points && points.length > 0) {
      let peak = 0;
      for (let s = 0; s < seriesList.length; s++) {
        const acc = seriesList[s].get;
        for (let i = 0; i < points.length; i++) {
          const v = acc(points[i]);
          if (typeof v === "number" && Number.isFinite(v) && v > peak) peak = v;
        }
      }
      maxVal = Math.max(peak * 1.15, (opts && opts.minMaxY) || 1024);
    } else if (opts && opts.autoScale) {
      maxVal = (opts && opts.minMaxY) || 10240;
    }

    // Subtle horizontal gridlines (+ Y-axis tick labels when showAxes is enabled)
    const gridColor = getCssVar("--chart-grid", "rgba(148,163,184,0.12)");
    const axisColor = getCssVar("--text-dim", "rgba(186,200,234,0.62)");
    const formatY = (opts && typeof opts.formatY === "function")
      ? opts.formatY
      : function (v) { return Math.round(v) + "%"; };

    for (let g = 0; g <= 2; g++) {
      const gy = Math.round(padT + (plotH * g) / 2) + 0.5;
      ctx.save();
      ctx.strokeStyle = gridColor;
      ctx.lineWidth = 1;
      if (showAxes && g < 2 && typeof ctx.setLineDash === "function") {
        ctx.setLineDash([3, 3]);
      }
      ctx.beginPath();
      ctx.moveTo(padL, gy);
      ctx.lineTo(cssW - padR, gy);
      ctx.stroke();
      ctx.restore();
      if (showAxes) {
        const tickVal = g === 0 ? maxVal : (g === 1 ? maxVal / 2 : 0);
        ctx.fillStyle = axisColor;
        ctx.font = "10px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";
        ctx.textAlign = "right";
        ctx.textBaseline = "middle";
        ctx.fillText(formatY(tickVal), padL - 6, gy);
      }
    }

    if (!points || points.length === 0) {
      ctx.fillStyle = axisColor;
      ctx.font = "11px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText((opts && opts.emptyText) || t("common.collectingEllipsis", null, "采集中..."), padL + plotW / 2, padT + plotH / 2);
      ctx.restore();
      return;
    }

    const n = points.length;
    const xAt = function (i) {
      return n <= 1 ? (padL + plotW) : (padL + (i / (n - 1)) * plotW);
    };
    const yAt = function (v) {
      const clamped = Math.max(0, Math.min(maxVal, v));
      return padT + plotH - (clamped / maxVal) * plotH;
    };

    // Bottom X-axis time tick labels (start / mid / latest)
    if (showAxes && n > 0) {
      const firstTs = points[0] && points[0].ts;
      const lastTs = points[n - 1] && points[n - 1].ts;
      const t0 = typeof firstTs === "number" ? firstTs : Date.parse(firstTs);
      const t1 = typeof lastTs === "number" ? lastTs : Date.parse(lastTs);
      const spanSec = (Number.isFinite(t0) && Number.isFinite(t1)) ? Math.abs(t1 - t0) / 1000 : 0;
      const useSec = spanSec > 0 && spanSec < 120;
      const axisY = padT + plotH + 13;
      ctx.fillStyle = axisColor;
      ctx.font = "10px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";
      ctx.textBaseline = "middle";
      const startLbl = formatAxisTime(firstTs, useSec);
      const endLbl = formatAxisTime(lastTs, useSec);
      if (startLbl) {
        ctx.textAlign = "left";
        ctx.fillText(startLbl, padL, axisY);
      }
      if (n >= 3) {
        const midIdx = Math.floor((n - 1) / 2);
        const midLbl = formatAxisTime(points[midIdx] && points[midIdx].ts, useSec);
        if (midLbl) {
          ctx.textAlign = "center";
          ctx.fillText(midLbl, padL + plotW / 2, axisY);
        }
      }
      if (n >= 2 && endLbl) {
        ctx.textAlign = "right";
        ctx.fillText(endLbl, padL + plotW, axisY);
      }
    }

    for (let s = 0; s < seriesList.length; s++) {
      const ser = seriesList[s];
      const coords = [];
      for (let i = 0; i < n; i++) {
        const v = ser.get(points[i]);
        if (typeof v === "number" && Number.isFinite(v)) {
          coords.push({ x: xAt(i), y: yAt(v), i: i, v: v });
        }
      }
      if (coords.length === 0) continue;

      // Gradient area fill for primary series
      if (ser.fill) {
        const grad = ctx.createLinearGradient(0, padT, 0, padT + plotH);
        grad.addColorStop(0, ser.fillTop || "rgba(56, 189, 248, 0.24)");
        grad.addColorStop(1, "rgba(56, 189, 248, 0.0)");
        ctx.beginPath();
        ctx.moveTo(coords[0].x, padT + plotH);
        for (let k = 0; k < coords.length; k++) ctx.lineTo(coords[k].x, coords[k].y);
        ctx.lineTo(coords[coords.length - 1].x, padT + plotH);
        ctx.closePath();
        ctx.fillStyle = grad;
        ctx.fill();
      }

      ctx.beginPath();
      ctx.lineWidth = ser.width || (showAxes ? 2 : 1.75);
      ctx.strokeStyle = ser.color;
      ctx.lineJoin = "round";
      ctx.lineCap = "round";
      if (Array.isArray(ser.dash) && typeof ctx.setLineDash === "function") {
        ctx.setLineDash(ser.dash);
      }
      for (let k = 0; k < coords.length; k++) {
        if (k === 0) ctx.moveTo(coords[k].x, coords[k].y);
        else ctx.lineTo(coords[k].x, coords[k].y);
      }
      ctx.stroke();
      if (Array.isArray(ser.dash) && typeof ctx.setLineDash === "function") {
        ctx.setLineDash([]);
      }

      // Highlight active hover dot
      const hoverIdx = opts && typeof opts.hoverIndex === "number" ? opts.hoverIndex : null;
      if (hoverIdx != null && hoverIdx >= 0 && hoverIdx < n) {
        const hv = ser.get(points[hoverIdx]);
        if (typeof hv === "number" && Number.isFinite(hv)) {
          const hx = xAt(hoverIdx);
          const hy = yAt(hv);
          if (showAxes) {
            ctx.beginPath();
            ctx.arc(hx, hy, 5.2, 0, Math.PI * 2);
            ctx.fillStyle = getCssVar("--surface-elevated", "rgba(15,23,42,0.92)");
            ctx.fill();
          }
          ctx.beginPath();
          ctx.arc(hx, hy, showAxes ? 3.5 : 3.2, 0, Math.PI * 2);
          ctx.fillStyle = ser.color;
          ctx.fill();
        }
      }
    }

    // Vertical hover crosshair line
    const hoverIdx = opts && typeof opts.hoverIndex === "number" ? opts.hoverIndex : null;
    if (hoverIdx != null && hoverIdx >= 0 && hoverIdx < n) {
      const cx = Math.round(xAt(hoverIdx)) + 0.5;
      ctx.strokeStyle = "rgba(148, 163, 184, 0.45)";
      ctx.lineWidth = 1;
      if (typeof ctx.setLineDash === "function") ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(cx, padT);
      ctx.lineTo(cx, padT + plotH);
      ctx.stroke();
      if (typeof ctx.setLineDash === "function") ctx.setLineDash([]);
    }

    ctx.restore();
  }

  const drawChart = drawLineSeries;

  function renderStatusBadge(status) {
    if (status === "online") return "<span class=\"t-tag ok\">" + esc(t("charts.hostOnline", null, "在线")) + "</span>";
    if (status === "stale") return "<span class=\"t-tag warn\">" + esc(t("charts.hostStale", null, "延迟")) + "</span>";
    if (status === "offline") return "<span class=\"t-tag err\">" + esc(t("charts.hostOffline", null, "探针离线")) + "</span>";
    if (status === "connecting") return "<span class=\"shimmer-pill\">" + esc(t("common.collecting", null, "采集中")) + "</span>";
    return "<span class=\"status-muted-chip\">" + esc(t("common.notReported", null, "暂未上报")) + "</span>";
  }

  function buildDiskBarsHtml(disks) {
    if (!Array.isArray(disks) || disks.length === 0) return "";
    return "<div class=\"t-disk-bars\">" + disks.slice(0, 3).map(function (dk) {
      const pct = typeof dk.usedPct === "number" && Number.isFinite(dk.usedPct) ? Math.max(0, Math.min(100, dk.usedPct)) : 0;
      const cls = pct >= 85 ? " high" : (pct >= 70 ? " warn" : "");
      const lbl = dk.label || dk.mount || "/";
      const tip = lbl + ": " + (dk.usedGb != null ? dk.usedGb + "G / " + dk.totalGb + "G" + tx("（余 " + dk.freeGb + "G）", " (" + dk.freeGb + "G free)") : Math.round(pct) + "%");
      return "<div class=\"t-disk-row\" title=\"" + esc(tip) + "\">" +
        "<span class=\"t-disk-lbl\">" + esc(lbl) + "</span>" +
        "<div class=\"drive-bar\"><div class=\"drive-fill" + cls + "\" style=\"width:" + pct.toFixed(1) + "%\"></div></div>" +
        "<span class=\"t-disk-val\">" + Math.round(pct) + "%</span>" +
      "</div>";
    }).join("") + "</div>";
  }

  function computeHostCardModel(hostId) {
    const host = state.hosts[hostId] || { id: hostId, label: getHostLabel(hostId, null), status: state.loading ? "connecting" : "offline", current: null, history: [] };
    const cur = host.current;
    const isExpanded = state.expandedHost === hostId;
    const label = getHostLabel(hostId, host);
    const badgeHtml = renderStatusBadge(host.status);
    const hasGpu = Boolean(cur && cur.gpu);
    const cpuStr = cur && typeof cur.cpuPct === "number" ? (Math.round(cur.cpuPct) + "%") : (host.status === "connecting" ? t("common.collecting", null, "采集中") : t("common.notReported", null, "暂未上报"));
    const memStr = cur && typeof cur.memUsedPct === "number" ? (Math.round(cur.memUsedPct) + "%") : (host.status === "connecting" ? t("common.collecting", null, "采集中") : t("common.notReported", null, "暂未上报"));
    const memTip = cur && cur.memTotalMb ? ((cur.memUsedMb / 1024).toFixed(1) + " / " + (cur.memTotalMb / 1024).toFixed(1) + " GB") : "";
    const rxStr = cur && cur.net ? formatBps(cur.net.rxBps) : "0 B/s";
    const txStr = cur && cur.net ? formatBps(cur.net.txBps) : "0 B/s";
    const coverageHint = getHistoryCoverageHint(host.history);
    const legendItems = [
      "<span class=\"t-leg-item\"><span class=\"t-leg-dot\" style=\"background:var(--chart-cpu)\"></span>CPU</span>",
      "<span class=\"t-leg-item\"><span class=\"t-leg-dot\" style=\"background:var(--chart-mem)\"></span>RAM</span>"
    ];
    if (hasGpu) {
      legendItems.push("<span class=\"t-leg-item\"><span class=\"t-leg-dot\" style=\"background:var(--chart-gpu)\"></span>GPU</span>");
    }
    if (coverageHint) {
      legendItems.push("<span class=\"t-coverage-hint\" data-role=\"coverage\">" + esc(coverageHint) + "</span>");
    }
    let gpuValTxt = "";
    let gpuTitle = "GPU";
    if (hasGpu) {
      const g = cur.gpu;
      const vramTxt = g.vramTotalMb ? ((g.vramUsedMb / 1024).toFixed(1) + "/" + (g.vramTotalMb / 1024).toFixed(0) + "G") : "";
      const tempTxt = typeof g.tempC === "number" ? (Math.round(g.tempC) + "°C") : "";
      gpuValTxt = Math.round(g.utilPct || 0) + "%" + (tempTxt ? " · " + tempTxt : "") + (vramTxt ? " · " + vramTxt : "");
      gpuTitle = g.name || "GPU";
    }
    const hasNet = Boolean(cur && cur.net);
    const netValTxt = hasNet ? ("↓ " + rxStr + " · ↑ " + txStr) : "";
    const diskHtml = cur && cur.disks ? buildDiskBarsHtml(cur.disks) : "";
    const errText = (!cur && host.error) ? String(host.error) : "";
    return {
      host: host, cur: cur, isExpanded: isExpanded, label: label, badgeHtml: badgeHtml,
      hasGpu: hasGpu, cpuStr: cpuStr, memStr: memStr, memTip: memTip, coverageHint: coverageHint,
      legendHtml: legendItems.join(""), gpuValTxt: gpuValTxt, gpuTitle: gpuTitle,
      hasNet: hasNet, netValTxt: netValTxt, diskHtml: diskHtml, errText: errText
    };
  }

  function buildHostWaveCardHtml(hostId) {
    const m = computeHostCardModel(hostId);
    const gpuKpiHtml = "<div class=\"t-kpi-pill full-span" + (m.hasGpu ? "" : " hidden") + "\" data-role=\"gpu-pill\" title=\"" + esc(m.gpuTitle) + "\"><span class=\"t-kpi-lbl\">GPU</span><span class=\"t-kpi-val\" data-role=\"gpu-val\">" + esc(m.gpuValTxt) + "</span></div>";
    const netKpiHtml = "<div class=\"t-kpi-pill full-span" + (m.hasNet ? "" : " hidden") + "\" data-role=\"net-pill\" title=\"" + esc(t("charts.netTitle", null, "实时网络吞吐")) + "\"><span class=\"t-kpi-lbl\">NET</span><span class=\"t-kpi-val\" data-role=\"net-val\">" + esc(m.netValTxt) + "</span></div>";
    const errLine = "<div class=\"t-meta-line" + (m.errText ? "" : " hidden") + "\" data-role=\"err\" style=\"color:var(--err)\">" + esc(m.errText) + "</div>";

    return "<div class=\"t-card t-host-card" + (m.isExpanded ? " is-expanded" : "") + "\" data-host-card=\"" + esc(hostId) + "\">" +
      "<div class=\"t-head\">" +
        "<a class=\"t-head-link\" data-role=\"label\" href=\"/monitor/\" target=\"_blank\" rel=\"noopener\" title=\"" + esc(t("charts.beszelTitle", null, "在 Beszel 中查看历史曲线")) + "\">" + esc(localizeDefault(m.label)) + "</a>" +
        "<div class=\"t-head-actions\">" +
          "<span data-role=\"badge\">" + m.badgeHtml + "</span>" +
          "<button class=\"t-expand-btn\" data-role=\"expand-btn\" type=\"button\" data-expand-host=\"" + esc(hostId) + "\">" + esc(m.isExpanded ? t("charts.collapseChart", null, "收起 ▴") : t("charts.expandChart", null, "展开波形 ▾")) + "</button>" +
        "</div>" +
      "</div>" +
      "<div class=\"t-wave-wrap\">" +
        "<canvas class=\"t-wave-canvas\" data-host-canvas=\"" + esc(hostId) + "\"></canvas>" +
        "<div class=\"t-wave-legend\" data-role=\"legend\">" + m.legendHtml + "</div>" +
      "</div>" +
      "<div class=\"t-kpi-grid\">" +
        "<div class=\"t-kpi-pill\"><span class=\"t-kpi-lbl\">CPU</span><span class=\"t-kpi-val\" data-role=\"cpu-val\">" + esc(m.cpuStr) + "</span></div>" +
        "<div class=\"t-kpi-pill\" data-role=\"ram-pill\" title=\"" + esc(m.memTip) + "\"><span class=\"t-kpi-lbl\">RAM</span><span class=\"t-kpi-val\" data-role=\"ram-val\">" + esc(m.memStr) + "</span></div>" +
        gpuKpiHtml + netKpiHtml +
      "</div>" +
      "<div data-role=\"disks\">" + m.diskHtml + "</div>" + errLine +
    "</div>";
  }

  function patchHostCardInPlace(cardEl, hostId) {
    if (!cardEl) return false;
    const m = computeHostCardModel(hostId);
    cardEl.classList.toggle("is-expanded", m.isExpanded);
    const lblEl = cardEl.querySelector("[data-role=\"label\"]");
    const displayLbl = localizeDefault(m.label);
    if (lblEl) {
      if (lblEl.textContent !== displayLbl) lblEl.textContent = displayLbl;
      lblEl.title = t("charts.beszelTitle", null, "在 Beszel 中查看历史曲线");
    }
    const badgeEl = cardEl.querySelector("[data-role=\"badge\"]");
    if (badgeEl && badgeEl.innerHTML !== m.badgeHtml) badgeEl.innerHTML = m.badgeHtml;
    const expBtn = cardEl.querySelector("[data-role=\"expand-btn\"]");
    const expTxt = m.isExpanded ? t("charts.collapseChart", null, "收起 ▴") : t("charts.expandChart", null, "展开波形 ▾");
    if (expBtn && expBtn.textContent !== expTxt) expBtn.textContent = expTxt;
    const legEl = cardEl.querySelector("[data-role=\"legend\"]");
    if (legEl && legEl.innerHTML !== m.legendHtml) legEl.innerHTML = m.legendHtml;
    const cpuEl = cardEl.querySelector("[data-role=\"cpu-val\"]");
    if (cpuEl && cpuEl.textContent !== m.cpuStr) cpuEl.textContent = m.cpuStr;
    const ramPill = cardEl.querySelector("[data-role=\"ram-pill\"]");
    if (ramPill && ramPill.title !== m.memTip) ramPill.title = m.memTip;
    const ramEl = cardEl.querySelector("[data-role=\"ram-val\"]");
    if (ramEl && ramEl.textContent !== m.memStr) ramEl.textContent = m.memStr;
    const gpuPill = cardEl.querySelector("[data-role=\"gpu-pill\"]");
    if (gpuPill) {
      gpuPill.classList.toggle("hidden", !m.hasGpu);
      if (gpuPill.title !== m.gpuTitle) gpuPill.title = m.gpuTitle;
      const gpuVal = cardEl.querySelector("[data-role=\"gpu-val\"]");
      if (gpuVal && gpuVal.textContent !== m.gpuValTxt) gpuVal.textContent = m.gpuValTxt;
    }
    const netPill = cardEl.querySelector("[data-role=\"net-pill\"]");
    if (netPill) {
      netPill.classList.toggle("hidden", !m.hasNet);
      const netVal = cardEl.querySelector("[data-role=\"net-val\"]");
      if (netVal && netVal.textContent !== m.netValTxt) netVal.textContent = m.netValTxt;
    }
    const disksEl = cardEl.querySelector("[data-role=\"disks\"]");
    if (disksEl && disksEl.innerHTML !== m.diskHtml) disksEl.innerHTML = m.diskHtml;
    const errEl = cardEl.querySelector("[data-role=\"err\"]");
    if (errEl) {
      errEl.classList.toggle("hidden", !m.errText);
      if (errEl.textContent !== m.errText) errEl.textContent = m.errText;
    }
    return true;
  }

  async function refreshBackupStatus() {
    if (!isBackupMatrixEnabled() || !isBackupIntegrationEnabled()) {
      state.backupStatus = null;
      state.backupLoading = false;
      state.backupError = null;
      renderTelemetry();
      return null;
    }
    if (!window.PortalConfig || typeof window.PortalConfig.getBackupStatus !== "function") {
      state.backupError = t("backup.apiUnavailable", null, "备份状态接口不可用");
      state.backupStatus = { enabled: true, items: [], error: state.backupError };
      state.backupLoading = false;
      renderTelemetry();
      return null;
    }
    state.backupLoading = true;
    state.backupError = null;
    try {
      const data = await window.PortalConfig.getBackupStatus();
      if (data && data.ok !== false) {
        state.backupStatus = data;
        state.backupError = null;
      } else {
        state.backupError = (data && data.error) ? String(data.error) : t("backup.readFailed", null, "读取备份状态失败");
        state.backupStatus = { enabled: true, items: [], error: state.backupError };
      }
    } catch (err) {
      state.backupError = (err && err.message) ? String(err.message) : t("backup.readFailed", null, "读取备份状态失败");
      state.backupStatus = { enabled: true, items: [], error: state.backupError };
    } finally {
      state.backupLoading = false;
      renderTelemetry();
    }
    return state.backupStatus;
  }

  function mapBackupItemStatus(rawStatus) {
    const s = String(rawStatus || "").toLowerCase();
    if (s === "ok") return { key: "ok", text: t("common.normal", null, "正常"), color: "var(--ok)" };
    if (s === "warn" || s === "stale") return { key: "warn", text: t("common.stale", null, "陈旧"), color: "var(--warn)" };
    if (s === "error" || s === "err" || s === "failed") return { key: "error", text: t("common.error", null, "异常"), color: "var(--err)" };
    return { key: "missing", text: t("common.missing", null, "缺失"), color: "var(--text-dim)" };
  }

  function buildBackupCardHtml() {
    const integrationOn = isBackupIntegrationEnabled();
    const bs = state.backupStatus;
    const backupTitle = t("backup.title", null, "3-2-1 备份状态");
    if (integrationOn && state.backupLoading && !bs) {
      return "<div class=\"t-card t-host-card\" data-backup-card=\"1\">" +
        "<div class=\"t-head\"><span class=\"t-head-link\">" + esc(backupTitle) + "</span><span class=\"shimmer-pill\">" + esc(t("backup.reading", null, "读取中")) + "</span></div>" +
        "<div class=\"t-meta\" style=\"border-top:none;margin-top:4px;padding-top:0\">" +
          "<div class=\"t-meta-line\" style=\"white-space:normal\">" + esc(t("backup.readingDesc", null, "正在读取备份状态摘要...")) + "</div>" +
          "<div class=\"t-meta-line\" style=\"margin-top:6px\"><button class=\"btn btn-sm\" type=\"button\" data-open-settings=\"integrations\">" + esc(t("backup.configure", null, "⚙ 配置备份接入")) + "</button></div>" +
        "</div>" +
      "</div>";
    }
    if (!integrationOn || !bs || !bs.enabled) {
      return "<div class=\"t-card t-host-card\" data-backup-card=\"1\">" +
        "<div class=\"t-head\"><span class=\"t-head-link\">" + esc(backupTitle) + "</span><span class=\"t-tag\" style=\"background:var(--surface-sub);color:var(--text-dim)\">" + esc(t("backup.notConnected", null, "未接入")) + "</span></div>" +
        "<div class=\"t-meta\" style=\"border-top:none;margin-top:4px;padding-top:0\">" +
          "<div class=\"t-meta-line\" style=\"white-space:normal;line-height:1.45\">" + esc(t("backup.notConnectedDesc", null, "尚未配置备份状态源，支持 Restic / Borg / rclone 或自定义 JSON 摘要")) + "</div>" +
          "<div class=\"t-meta-line\" style=\"margin-top:8px\"><button class=\"btn btn-sm\" type=\"button\" data-open-settings=\"integrations\">" + esc(t("backup.configure", null, "⚙ 配置备份接入")) + "</button></div>" +
        "</div>" +
      "</div>";
    }
    const targets = Array.isArray(bs.items) ? bs.items : (Array.isArray(bs.targets) ? bs.targets : []);
    const readErr = state.backupError || (typeof bs.error === "string" && bs.error) || "";
    if (readErr || targets.length === 0) {
      const isErr = Boolean(readErr);
      const badgeHtml = isErr ? "<span class=\"t-tag err\">" + esc(t("common.error", null, "异常")) + "</span>" : "<span class=\"t-tag warn\">" + esc(t("backup.pendingTargets", null, "待配置目标")) + "</span>";
      const msgText = isErr ? readErr : t("backup.noTargetsDesc", null, "已启用备份状态源，但尚未配置或检测到任何备份目标");
      return "<div class=\"t-card t-host-card\" data-backup-card=\"1\">" +
        "<div class=\"t-head\"><span class=\"t-head-link\">" + esc(backupTitle) + "</span>" + badgeHtml + "</div>" +
        "<div class=\"t-meta\" style=\"border-top:none;margin-top:4px;padding-top:0\">" +
          "<div class=\"t-meta-line\" style=\"white-space:normal;line-height:1.45\" title=\"" + esc(msgText) + "\">" + esc(msgText) + "</div>" +
          "<div class=\"t-meta-line\" style=\"margin-top:8px;display:flex;gap:6px;flex-wrap:wrap\">" +
            "<button class=\"btn btn-sm\" type=\"button\" data-open-settings=\"integrations\">" + esc(t("backup.editTargets", null, "⚙ 编辑备份目标")) + "</button>" +
            "<button class=\"btn btn-sm\" type=\"button\" data-refresh-backup=\"1\">" + esc(t("common.refresh", null, "↻ 刷新")) + "</button>" +
          "</div>" +
        "</div>" +
      "</div>";
    }
    let okCount = 0;
    let warnCount = 0;
    let errCount = 0;
    const rowsHtml = targets.map(function (it) {
      const item = it || {};
      const label = item.label || item.key || item.id || t("backup.unnamedTarget", null, "未命名目标");
      const st = mapBackupItemStatus(item.status);
      if (st.key === "ok") okCount++;
      else if (st.key === "warn") warnCount++;
      else if (st.key === "error") errCount++;
      let metricText = "";
      if (item.ageHours != null && Number.isFinite(Number(item.ageHours))) {
        metricText = t("backup.hoursAgo", { h: Math.round(Number(item.ageHours) * 10) / 10 }, (Math.round(Number(item.ageHours) * 10) / 10) + "h 前");
      } else if (item.updatedAt) {
        metricText = formatBackupTime(item.updatedAt);
      } else if (item.detail) {
        metricText = String(item.detail);
      }
      const tipParts = [];
      if (item.detail) tipParts.push(String(item.detail));
      if (item.warnHours) tipParts.push(t("backup.threshold", { h: item.warnHours }, "阈值 " + item.warnHours + "h"));
      if (item.updatedAt) tipParts.push(t("backup.updated", { time: formatBackupTime(item.updatedAt) }, "更新 " + formatBackupTime(item.updatedAt)));
      const valHtml = metricText && metricText !== st.text
        ? ("<span style=\"color:var(--text-soft);font-weight:500\">" + esc(metricText) + "</span><span style=\"color:" + st.color + "\">" + esc(st.text) + "</span>")
        : ("<span style=\"color:" + st.color + "\">" + esc(st.text) + "</span>");
      return "<div class=\"t-kpi-pill full-span\" title=\"" + esc(tipParts.join(" · ") || label) + "\">" +
        "<span class=\"t-kpi-lbl\" style=\"overflow:hidden;text-overflow:ellipsis\">" + esc(label) + "</span>" +
        "<span class=\"t-kpi-val\" style=\"display:inline-flex;align-items:center;gap:6px\">" + valHtml + "</span>" +
      "</div>";
    }).join("");
    const overallBadge = (bs.overallOk || (okCount === targets.length && errCount === 0 && warnCount === 0))
      ? "<span class=\"t-tag ok\">" + esc(t("common.normal", null, "正常")) + "</span>"
      : (errCount > 0
        ? "<span class=\"t-tag err\">" + esc(t("common.error", null, "异常")) + "</span>"
        : (warnCount > 0 ? "<span class=\"t-tag warn\">" + esc(t("common.stale", null, "陈旧")) + "</span>" : "<span class=\"t-tag warn\">" + esc(t("common.missing", null, "缺失")) + "</span>"));
    const srcLabel = bs.mode === "url" ? t("backup.httpJson", null, "HTTP JSON") : t("backup.localJson", null, "本地 JSON");
    const updPart = bs.updatedAt ? (" · " + formatBackupTime(bs.updatedAt)) : "";
    const summaryLine = t("backup.summaryLine", { ok: okCount, total: targets.length, src: srcLabel, upd: updPart }, okCount + "/" + targets.length + " 正常 · " + srcLabel + updPart);
    return "<div class=\"t-card t-host-card\" data-backup-card=\"1\">" +
      "<div class=\"t-head\"><span class=\"t-head-link\">" + esc(backupTitle) + "</span>" + overallBadge + "</div>" +
      "<div class=\"t-kpi-grid\">" + rowsHtml + "</div>" +
      "<div class=\"t-meta\">" +
        "<div class=\"t-meta-line\" title=\"" + esc(summaryLine) + "\">" + esc(summaryLine) + "</div>" +
        "<div class=\"t-meta-line\" style=\"margin-top:4px;display:flex;gap:6px;flex-wrap:wrap\">" +
          "<button class=\"btn btn-sm\" type=\"button\" data-refresh-backup=\"1\">" + esc(t("common.refresh", null, "↻ 刷新")) + "</button>" +
          "<button class=\"btn btn-sm\" type=\"button\" data-open-settings=\"integrations\">" + esc(t("backup.editTargets", null, "⚙ 编辑备份目标")) + "</button>" +
        "</div>" +
      "</div>" +
    "</div>";
  }

  function drawCardCanvas(hid, hoverIdx) {
    const canvas = document.querySelector("canvas[data-host-canvas=\"" + hid + "\"]");
    if (!canvas) return;
    const cpuCol = getCssVar("--chart-cpu", "#38bdf8");
    const memCol = getCssVar("--chart-mem", "#a78bfa");
    const gpuCol = getCssVar("--chart-gpu", "#34d399");
    const host = state.hosts[hid];
    const pts = filterHistoryByWindow(host && host.history ? host.history : []);
    const hasGpu = Boolean(host && host.current && host.current.gpu) || pts.some(function (p) { return typeof p.gpuUtilPct === "number"; });
    const series = [
      { name: "CPU", color: cpuCol, fill: true, fillTop: "rgba(56,189,248,0.22)", get: function (p) { return p.cpuPct; } },
      { name: "RAM", color: memCol, fill: false, get: function (p) { return p.memUsedPct; } }
    ];
    if (hasGpu) {
      series.push({ name: "GPU", color: gpuCol, fill: false, get: function (p) { return p.gpuUtilPct; } });
    }
    drawLineSeries(canvas, pts, series, {
      maxY: 100,
      hoverIndex: hoverIdx != null ? hoverIdx : null,
      emptyText: host && host.status === "offline" ? t("charts.hostOffline", null, "探针离线") : t("common.collectingEllipsis", null, "采集中...")
    });
  }

  function drawAllCardCanvases(hoverHostId, hoverIdx) {
    const order = getHostOrder();
    for (let i = 0; i < order.length; i++) {
      const hid = order[i];
      drawCardCanvas(hid, hoverHostId === hid ? hoverIdx : null);
    }
  }

  function renderDetailPanel() {
    const panel = document.getElementById("host-detail-panel");
    if (!panel) return;
    if (!state.expandedHost) {
      panel.classList.add("hidden");
      panel.innerHTML = "";
      return;
    }
    const hid = state.expandedHost;
    const host = state.hosts[hid] || Object.assign({ id: hid, label: getHostLabel(hid, null), status: "connecting", current: null, history: [] }, HOST_DEFAULTS[hid]);
    const cur = host.current;
    const pts = filterHistoryByWindow(host && host.history ? host.history : []);
    const hasGpu = Boolean(cur && cur.gpu);
    panel.classList.remove("hidden");

    const tabsHtml = getHostOrder().map(function (id) {
      return "<button class=\"sub-pill" + (id === hid ? " active" : "") + "\" type=\"button\" data-expand-host-tab=\"" + id + "\">" + esc(localizeDefault(getHostLabel(id, state.hosts[id]))) + "</button>";
    }).join("");

    const curLbl = t("charts.current", null, "当前");
    const avgLbl = t("charts.avg", null, "均值");
    const peakLbl = t("charts.peak", null, "峰值");
    const metaParts = [];
    if (cur && cur.uptimeSec) metaParts.push(t("charts.uptimePrefix", null, "运行") + " " + formatUptime(cur.uptimeSec));
    if (cur && typeof cur.load1 === "number") metaParts.push("Load1 " + cur.load1.toFixed(2));
    if (cur && cur.memTotalMb) metaParts.push(t("charts.memPrefix", null, "内存") + " " + (cur.memUsedMb / 1024).toFixed(1) + " / " + (cur.memTotalMb / 1024).toFixed(1) + " GB");
    if (!hasGpu) metaParts.push(t("charts.noGpu", null, "无独显"));

    const fmtPct = function (v) { return (typeof v === "number" && Number.isFinite(v)) ? (Math.round(v * 10) / 10).toFixed(1).replace(/\.0$/, "") + "%" : "--"; };
    const fmtTemp = function (v) { return (typeof v === "number" && Number.isFinite(v)) ? Math.round(v) + "°C" : "--"; };
    const legendRow = function (colorVar, name, metricsText, dashed) {
      const lineCls = dashed ? "detail-leg-line is-dashed" : "detail-leg-line";
      return "<div class=\"detail-leg-item\">" +
        "<span class=\"" + lineCls + "\" style=\"--leg-col:var(" + colorVar + ")\"></span>" +
        "<span class=\"detail-leg-name\">" + esc(name) + "</span>" +
        "<span class=\"detail-leg-stats\">" + esc(metricsText) + "</span>" +
      "</div>";
    };

    const cpuStats = computeSeriesStats(pts, function (p) { return p.cpuPct; });
    const cpuCur = (cur && typeof cur.cpuPct === "number") ? cur.cpuPct : cpuStats.latest;
    const cpuLegendHtml = legendRow(
      "--chart-cpu",
      t("charts.cpuUsage", null, "CPU 使用率"),
      curLbl + " " + fmtPct(cpuCur) + " · " + avgLbl + " " + fmtPct(cpuStats.avg) + " · " + peakLbl + " " + fmtPct(cpuStats.max),
      false
    );

    const memStats = computeSeriesStats(pts, function (p) { return p.memUsedPct; });
    const memCur = (cur && typeof cur.memUsedPct === "number") ? cur.memUsedPct : memStats.latest;
    const memGbText = (cur && cur.memTotalMb)
      ? ((cur.memUsedMb / 1024).toFixed(1) + " / " + (cur.memTotalMb / 1024).toFixed(1) + " GB")
      : "";
    const memLegendHtml = legendRow(
      "--chart-mem",
      t("charts.memUsage", null, "内存占用"),
      curLbl + " " + fmtPct(memCur) + " · " + peakLbl + " " + fmtPct(memStats.max) + (memGbText ? " · " + memGbText : ""),
      false
    );

    let gpuCardHtml = "";
    if (hasGpu) {
      const gpuUtilStats = computeSeriesStats(pts, function (p) { return p.gpuUtilPct; });
      const gpuTempStats = computeSeriesStats(pts, function (p) { return p.gpuTempC; });
      const gpuUtilCur = (cur && cur.gpu && typeof cur.gpu.utilPct === "number") ? cur.gpu.utilPct : gpuUtilStats.latest;
      const gpuTempCur = (cur && cur.gpu && typeof cur.gpu.tempC === "number") ? cur.gpu.tempC : gpuTempStats.latest;
      const gpuHeadMeta = [
        cur.gpu.name ? cur.gpu.name : "",
        cur.gpu.vramTotalMb ? (t("charts.vramShort", null, "显存") + " " + (cur.gpu.vramUsedMb / 1024).toFixed(1) + "/" + (cur.gpu.vramTotalMb / 1024).toFixed(0) + " GB") : ""
      ].filter(Boolean).join(" · ");
      const gpuLegendHtml =
        legendRow("--chart-gpu", t("charts.gpuUtil", null, "GPU 利用率 (%)"), curLbl + " " + fmtPct(gpuUtilCur) + " · " + peakLbl + " " + fmtPct(gpuUtilStats.max), false) +
        legendRow("--chart-temp", t("charts.gpuTemp", null, "GPU 温度 (°C)"), curLbl + " " + fmtTemp(gpuTempCur) + " · " + peakLbl + " " + fmtTemp(gpuTempStats.max), true);
      gpuCardHtml =
        "<div class=\"detail-chart-card\">" +
          "<div class=\"detail-chart-head\"><span>" + esc(t("charts.gpuUtilTemp", null, "GPU 利用率 / 温度")) + "</span><span class=\"detail-chart-val\">" +
            esc(gpuHeadMeta || (fmtPct(gpuUtilCur) + " · " + fmtTemp(gpuTempCur))) +
          "</span></div>" +
          "<div class=\"detail-chart-legend\">" + gpuLegendHtml + "</div>" +
          "<div class=\"detail-canvas-box\" data-detail-box=\"gpu\"><canvas data-detail-chart=\"gpu\"></canvas><div class=\"detail-hover-tip hidden\" data-detail-tip=\"gpu\"></div></div>" +
        "</div>";
    }

    const rxStats = computeSeriesStats(pts, function (p) { return p.netRxBps; });
    const txStats = computeSeriesStats(pts, function (p) { return p.netTxBps; });
    const rxCur = (cur && cur.net && typeof cur.net.rxBps === "number") ? cur.net.rxBps : rxStats.latest;
    const txCur = (cur && cur.net && typeof cur.net.txBps === "number") ? cur.net.txBps : txStats.latest;
    const nicsList = (cur && cur.net && Array.isArray(cur.net.nics)) ? cur.net.nics.filter(Boolean) : [];
    const nicsTagHtml = nicsList.length
      ? "<span class=\"detail-nic-tag\" title=\"" + esc(t("charts.nicTitle", null, "活跃网卡")) + "\">" + esc(t("charts.nicLabel", null, "网卡")) + ": " + esc(nicsList.join(", ")) + "</span>"
      : "";
    const netLegendHtml =
      legendRow("--chart-net-rx", t("charts.netRx", null, "下行接收 (↓ RX)"), curLbl + " " + (rxCur != null ? formatBps(rxCur) : "--") + " · " + peakLbl + " " + (rxStats.max != null ? formatBps(rxStats.max) : "--"), false) +
      legendRow("--chart-net-tx", t("charts.netTx", null, "上行发送 (↑ TX)"), curLbl + " " + (txCur != null ? formatBps(txCur) : "--") + " · " + peakLbl + " " + (txStats.max != null ? formatBps(txStats.max) : "--"), false);

    // Disk capacity detail cards (full-width section)
    const disksArr = (cur && Array.isArray(cur.disks)) ? cur.disks : [];
    let diskSummaryText = t("common.notReported", null, "暂未上报");
    if (disksArr.length > 0) {
      let sumTotal = 0;
      let sumUsed = 0;
      let sumFree = 0;
      let hasGb = false;
      for (let i = 0; i < disksArr.length; i++) {
        const dk = disksArr[i];
        if (dk && dk.totalGb != null && Number.isFinite(Number(dk.totalGb))) {
          hasGb = true;
          const tGb = Number(dk.totalGb);
          const uGb = (dk.usedGb != null && Number.isFinite(Number(dk.usedGb))) ? Number(dk.usedGb) : 0;
          const fGb = (dk.freeGb != null && Number.isFinite(Number(dk.freeGb))) ? Number(dk.freeGb) : Math.max(0, tGb - uGb);
          sumTotal += tGb;
          sumUsed += uGb;
          sumFree += fGb;
        }
      }
      if (hasGb && sumTotal > 0) {
        const sumPct = ((sumUsed / sumTotal) * 100).toFixed(1);
        diskSummaryText = tx(
          "共 {n} 卷 · 总容量 {tot} · 已用 {used} ({pct}%) · 剩余 {free}",
          "{n} vol(s) · Total {tot} · Used {used} ({pct}%) · Free {free}",
          { n: disksArr.length, tot: formatStorageGb(sumTotal), used: formatStorageGb(sumUsed), pct: sumPct, free: formatStorageGb(sumFree) }
        );
      } else {
        diskSummaryText = tx("共 {n} 卷", "{n} vol(s)", { n: disksArr.length });
      }
    }

    const diskIconSvg = "<svg class=\"disk-detail-icon\" viewBox=\"0 0 24 24\" width=\"16\" height=\"16\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.9\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><rect x=\"3\" y=\"5\" width=\"18\" height=\"14\" rx=\"2.5\"/><line x1=\"3\" y1=\"14\" x2=\"21\" y2=\"14\"/><circle cx=\"7.5\" cy=\"16.5\" r=\"0.9\" fill=\"currentColor\" stroke=\"none\"/><line x1=\"13\" y1=\"16.5\" x2=\"17.5\" y2=\"16.5\"/></svg>";
    const disksGridHtml = disksArr.length > 0
      ? "<div class=\"disk-detail-grid\">" + disksArr.map(function (dk) {
          const pct = Math.max(0, Math.min(100, Number(dk.usedPct) || 0));
          const lvl = pct >= 85 ? "high" : (pct >= 70 ? "warn" : "ok");
          const statusLbl = pct >= 85 ? t("common.alert", null, "告警") : (pct >= 70 ? t("common.warn", null, "偏高") : t("common.normal", null, "正常"));
          const title = dk.label || dk.mount || "/";
          const subMount = (dk.label && dk.mount && dk.label !== dk.mount) ? dk.mount : "";
          const usedVal = dk.usedGb != null ? formatStorageGb(dk.usedGb) : "--";
          const freeVal = dk.freeGb != null ? formatStorageGb(dk.freeGb) : (dk.totalGb != null && dk.usedGb != null ? formatStorageGb(Math.max(0, Number(dk.totalGb) - Number(dk.usedGb))) : "--");
          const totalVal = dk.totalGb != null ? formatStorageGb(dk.totalGb) : "--";
          return "<div class=\"disk-detail-card is-" + lvl + "\">" +
            "<div class=\"disk-detail-top\">" +
              "<div class=\"disk-detail-title-wrap\">" +
                "<span class=\"disk-detail-icon-box\">" + diskIconSvg + "</span>" +
                "<div class=\"disk-detail-names\">" +
                  "<div class=\"disk-detail-name\" title=\"" + esc(title) + "\">" + esc(title) + "</div>" +
                  (subMount ? "<div class=\"disk-detail-mount\" title=\"" + esc(subMount) + "\">" + esc(subMount) + "</div>" : "") +
                "</div>" +
              "</div>" +
              "<span class=\"disk-status-badge is-" + lvl + "\">" + esc(pct.toFixed(1) + "% · " + statusLbl) + "</span>" +
            "</div>" +
            "<div class=\"disk-detail-bar\"><div class=\"disk-detail-fill is-" + lvl + "\" style=\"width:" + pct.toFixed(1) + "%\"></div></div>" +
            "<div class=\"disk-kpi-row\">" +
              "<div class=\"disk-kpi-item\"><span class=\"disk-kpi-lbl\">" + esc(t("charts.diskUsed", null, "已用")) + "</span><span class=\"disk-kpi-val\">" + esc(usedVal) + "</span></div>" +
              "<div class=\"disk-kpi-item\"><span class=\"disk-kpi-lbl\">" + esc(t("charts.diskFree", null, "可用")) + "</span><span class=\"disk-kpi-val\">" + esc(freeVal) + "</span></div>" +
              "<div class=\"disk-kpi-item\"><span class=\"disk-kpi-lbl\">" + esc(t("charts.diskTotal", null, "总容量")) + "</span><span class=\"disk-kpi-val\">" + esc(totalVal) + "</span></div>" +
            "</div>" +
          "</div>";
        }).join("") + "</div>"
      : "<div class=\"status-muted-chip\">" + esc(t("charts.diskEmpty", null, "暂未上报磁盘数据")) + "</div>";

    panel.innerHTML =
      "<div class=\"host-detail-head\">" +
        "<div class=\"host-detail-tabs\">" + tabsHtml + "</div>" +
        "<div style=\"display:flex;align-items:center;gap:8px;flex-wrap:wrap\">" +
          "<span class=\"checked-meta\">" + esc(metaParts.join(" · ")) + "</span>" +
          "<button class=\"btn btn-sm\" type=\"button\" data-close-host-detail=\"1\">" + esc(t("charts.collapsePanel", null, "收起面板")) + "</button>" +
        "</div>" +
      "</div>" +
      "<div class=\"host-detail-grid\">" +
        "<div class=\"detail-chart-card\">" +
          "<div class=\"detail-chart-head\"><span>" + esc(t("charts.cpuUsage", null, "CPU 使用率")) + "</span><span class=\"detail-chart-val\">" + esc(cpuCur != null ? fmtPct(cpuCur) : t("common.collecting", null, "采集中")) + "</span></div>" +
          "<div class=\"detail-chart-legend\">" + cpuLegendHtml + "</div>" +
          "<div class=\"detail-canvas-box\" data-detail-box=\"cpu\"><canvas data-detail-chart=\"cpu\"></canvas><div class=\"detail-hover-tip hidden\" data-detail-tip=\"cpu\"></div></div>" +
        "</div>" +
        "<div class=\"detail-chart-card\">" +
          "<div class=\"detail-chart-head\"><span>" + esc(t("charts.memUsage", null, "内存占用")) + "</span><span class=\"detail-chart-val\">" + esc(memCur != null ? (fmtPct(memCur) + (memGbText ? " · " + memGbText : "")) : t("common.collecting", null, "采集中")) + "</span></div>" +
          "<div class=\"detail-chart-legend\">" + memLegendHtml + "</div>" +
          "<div class=\"detail-canvas-box\" data-detail-box=\"mem\"><canvas data-detail-chart=\"mem\"></canvas><div class=\"detail-hover-tip hidden\" data-detail-tip=\"mem\"></div></div>" +
        "</div>" +
        gpuCardHtml +
        "<div class=\"detail-chart-card\">" +
          "<div class=\"detail-chart-head\"><span>" + esc(t("charts.netThroughput", null, "网络吞吐")) + "</span><span class=\"detail-chart-val\">" + nicsTagHtml + (nicsTagHtml ? " " : "") + esc(cur && cur.net ? ("↓ " + formatBps(cur.net.rxBps) + " · ↑ " + formatBps(cur.net.txBps)) : t("common.collecting", null, "采集中")) + "</span></div>" +
          "<div class=\"detail-chart-legend\">" + netLegendHtml + "</div>" +
          "<div class=\"detail-canvas-box\" data-detail-box=\"net\"><canvas data-detail-chart=\"net\"></canvas><div class=\"detail-hover-tip hidden\" data-detail-tip=\"net\"></div></div>" +
        "</div>" +
        "<div class=\"detail-chart-card detail-chart-card--disks\">" +
          "<div class=\"detail-chart-head\"><span>" + esc(t("charts.diskDetails", null, "磁盘容量明细")) + "</span><span class=\"detail-chart-val\">" + esc(diskSummaryText) + "</span></div>" +
          disksGridHtml +
        "</div>" +
      "</div>";

    bindDetailCanvasPointers(panel);
    drawDetailCanvases(state.detailHoverIndex);
    if (state.detailHoverIndex != null && state.detailHoverChart) {
      updateDetailHoverTips(state.detailHoverIndex, state.detailHoverChart);
    }
  }

  function buildDetailHoverTipHtml(chartKind, pt, cur) {
    if (!pt) return "";
    const row = function (colorVar, label, val, dashed) {
      return "<div class=\"detail-tip-row\">" +
        "<span class=\"detail-tip-dot" + (dashed ? " is-dashed" : "") + "\" style=\"--leg-col:var(" + colorVar + ")\"></span>" +
        "<span class=\"detail-tip-lbl\">" + esc(label) + "</span>" +
        "<span class=\"detail-tip-val\">" + esc(val) + "</span>" +
      "</div>";
    };
    const rows = [];
    if (chartKind === "cpu") {
      rows.push(row("--chart-cpu", t("charts.cpuUsage", null, "CPU 使用率"), typeof pt.cpuPct === "number" ? (Math.round(pt.cpuPct * 10) / 10).toFixed(1) + "%" : "--"));
    } else if (chartKind === "mem") {
      const pctStr = typeof pt.memUsedPct === "number" ? (Math.round(pt.memUsedPct * 10) / 10).toFixed(1) + "%" : "--";
      const estGb = (typeof pt.memUsedPct === "number" && cur && cur.memTotalMb)
        ? (" (" + ((cur.memTotalMb * pt.memUsedPct / 100) / 1024).toFixed(1) + " GB)")
        : "";
      rows.push(row("--chart-mem", t("charts.memUsage", null, "内存占用"), pctStr + estGb));
    } else if (chartKind === "gpu") {
      rows.push(row("--chart-gpu", t("charts.gpuUtilShort", null, "GPU 利用率"), typeof pt.gpuUtilPct === "number" ? (Math.round(pt.gpuUtilPct * 10) / 10).toFixed(1) + "%" : "--"));
      rows.push(row("--chart-temp", t("charts.gpuTempShort", null, "GPU 温度"), typeof pt.gpuTempC === "number" ? Math.round(pt.gpuTempC) + "°C" : "--", true));
      if (typeof pt.vramUsedMb === "number" && Number.isFinite(pt.vramUsedMb)) {
        rows.push(row("--text-dim", t("charts.vramUsage", null, "显存占用"), (pt.vramUsedMb / 1024).toFixed(1) + " GB"));
      }
    } else if (chartKind === "net") {
      rows.push(row("--chart-net-rx", t("charts.netRx", null, "下行接收 (↓ RX)"), typeof pt.netRxBps === "number" ? formatBps(pt.netRxBps) : "--"));
      rows.push(row("--chart-net-tx", t("charts.netTx", null, "上行发送 (↑ TX)"), typeof pt.netTxBps === "number" ? formatBps(pt.netTxBps) : "--"));
    }
    return "<div class=\"detail-tip-time\">" + esc(formatClock(pt.ts) || "--:--:--") + "</div>" + rows.join("");
  }

  function hideDetailHoverTips() {
    const panel = document.getElementById("host-detail-panel");
    if (!panel || typeof panel.querySelectorAll !== "function") return;
    panel.querySelectorAll(".detail-hover-tip").forEach(function (el) {
      el.classList.add("hidden");
    });
  }

  function updateDetailHoverTips(hoverIdx, activeKind) {
    const panel = document.getElementById("host-detail-panel");
    if (!panel || !state.expandedHost || typeof panel.querySelectorAll !== "function") return;
    const host = state.hosts[state.expandedHost];
    const pts = filterHistoryByWindow(host && host.history ? host.history : []);
    if (!pts.length || hoverIdx == null || hoverIdx < 0 || hoverIdx >= pts.length) {
      hideDetailHoverTips();
      return;
    }
    const pt = pts[hoverIdx];
    const cur = host && host.current;
    const ratio = pts.length > 1 ? (hoverIdx / (pts.length - 1)) : 1;
    const placeLeft = ratio > 0.55;
    panel.querySelectorAll(".detail-hover-tip").forEach(function (tipEl) {
      const kind = tipEl.getAttribute("data-detail-tip");
      if (activeKind && kind !== activeKind) {
        tipEl.classList.add("hidden");
        return;
      }
      tipEl.innerHTML = buildDetailHoverTipHtml(kind, pt, cur);
      tipEl.classList.toggle("is-left", placeLeft);
      tipEl.classList.toggle("is-right", !placeLeft);
      tipEl.classList.remove("hidden");
    });
  }

  function bindDetailCanvasPointers(panel) {
    if (!panel || typeof panel.querySelectorAll !== "function") return;
    const boxes = panel.querySelectorAll(".detail-canvas-box[data-detail-box]");
    boxes.forEach(function (box) {
      if (!box || typeof box.addEventListener !== "function") return;
      const kind = box.getAttribute("data-detail-box");
      box.addEventListener("pointermove", function (e) {
        if (!state.expandedHost) return;
        const host = state.hosts[state.expandedHost];
        const pts = filterHistoryByWindow(host && host.history ? host.history : []);
        if (!pts.length) return;
        const canvas = box.querySelector("canvas[data-detail-chart]");
        if (!canvas || typeof canvas.getBoundingClientRect !== "function") return;
        const rect = canvas.getBoundingClientRect();
        const layout = canvas.__chartLayout || { padL: 40, padR: 10, plotW: Math.max(1, rect.width - 50) };
        const localX = e.clientX - rect.left - layout.padL;
        const relX = Math.max(0, Math.min(1, localX / Math.max(1, layout.plotW)));
        const idx = Math.round(relX * (pts.length - 1));
        hideTooltip();
        state.detailHoverIndex = idx;
        state.detailHoverChart = kind;
        drawDetailCanvases(idx);
        updateDetailHoverTips(idx, kind);
      });
      box.addEventListener("pointerleave", function () {
        state.detailHoverIndex = null;
        state.detailHoverChart = null;
        drawDetailCanvases(null);
        hideDetailHoverTips();
      });
    });
  }

  function drawDetailCanvases(hoverIdx) {
    if (!state.expandedHost) return;
    const host = state.hosts[state.expandedHost];
    const pts = filterHistoryByWindow(host && host.history ? host.history : []);
    const panel = document.getElementById("host-detail-panel");
    if (!panel) return;
    const cpuC = panel.querySelector("canvas[data-detail-chart=\"cpu\"]");
    const memC = panel.querySelector("canvas[data-detail-chart=\"mem\"]");
    const gpuC = panel.querySelector("canvas[data-detail-chart=\"gpu\"]");
    const netC = panel.querySelector("canvas[data-detail-chart=\"net\"]");
    const fmtPctAxis = function (v) { return Math.round(v) + "%"; };
    if (cpuC) drawChart(cpuC, pts, [{ color: getCssVar("--chart-cpu", "#38bdf8"), fill: true, fillTop: "rgba(56,189,248,0.24)", get: function (p) { return p.cpuPct; } }], { maxY: 100, showAxes: true, formatY: fmtPctAxis, hoverIndex: hoverIdx });
    if (memC) drawChart(memC, pts, [{ color: getCssVar("--chart-mem", "#a78bfa"), fill: true, fillTop: "rgba(167,139,250,0.24)", get: function (p) { return p.memUsedPct; } }], { maxY: 100, showAxes: true, formatY: fmtPctAxis, hoverIndex: hoverIdx });
    if (gpuC) drawChart(gpuC, pts, [
      { color: getCssVar("--chart-gpu", "#34d399"), fill: true, fillTop: "rgba(52,211,153,0.20)", get: function (p) { return p.gpuUtilPct; } },
      { color: getCssVar("--chart-temp", "#fb923c"), fill: false, dash: [5, 3], get: function (p) { return p.gpuTempC; } }
    ], { maxY: 100, showAxes: true, formatY: function (v) { return String(Math.round(v)); }, hoverIndex: hoverIdx });
    if (netC) drawChart(netC, pts, [
      { color: getCssVar("--chart-net-rx", "#2dd4bf"), fill: true, fillTop: "rgba(45,212,191,0.20)", get: function (p) { return p.netRxBps; } },
      { color: getCssVar("--chart-net-tx", "#f472b6"), fill: false, get: function (p) { return p.netTxBps; } }
    ], { autoScale: true, minMaxY: 10240, showAxes: true, formatY: formatBpsAxis, hoverIndex: hoverIdx });
  }

  function scheduleDraw() {
    if (state.rafDrawId) return;
    state.rafDrawId = (typeof requestAnimationFrame === "function" ? requestAnimationFrame : setTimeout)(function () {
      state.rafDrawId = null;
      drawAllCardCanvases(null, null);
      drawDetailCanvases(state.detailHoverIndex);
    }, 0);
  }

  function renderTelemetry(fallbackCtx) {
    if (fallbackCtx) state.fallbackCtx = Object.assign({}, state.fallbackCtx, fallbackCtx);
    const telEl = document.getElementById("telemetry");
    if (!telEl) return false;
    const telOn = isTelemetryEnabled();
    const backupOn = isBackupMatrixEnabled();
    if (!telOn && !backupOn) {
      telEl.innerHTML = "";
      state.expandedHost = null;
      renderDetailPanel();
      return true;
    }
    if (!telOn) {
      telEl.innerHTML = buildBackupCardHtml();
      state.expandedHost = null;
      renderDetailPanel();
      return true;
    }
    if (!state.available && !state.loading) {
      return false; // allow graceful snapshot fallback when host-metrics endpoint is offline
    }
    const hostsHtml = getHostOrder().map(buildHostWaveCardHtml).join("");
    telEl.innerHTML = hostsHtml + (backupOn ? buildBackupCardHtml() : "");
    scheduleDraw();
    renderDetailPanel();
    return true;
  }

  function ingestSample(payload) {
    if (!payload || !payload.hostId) return;
    const hid = payload.hostId;
    const existing = state.hosts[hid] || { id: hid, label: getHostLabel(hid, null), status: "online", current: null, history: [] };
    if (payload.label) existing.label = payload.label;
    if (payload.status) existing.status = payload.status;
    if (payload.error !== undefined) existing.error = payload.error;
    if (payload.sample) {
      const s = payload.sample;
      existing.current = s;
      existing.lastSampleAt = s.ts || new Date().toISOString();
      const pt = {
        ts: s.ts || new Date().toISOString(),
        cpuPct: s.cpuPct,
        memUsedPct: s.memUsedPct,
        gpuUtilPct: s.gpu ? s.gpu.utilPct : null,
        gpuTempC: s.gpu ? s.gpu.tempC : null,
        vramUsedMb: s.gpu ? s.gpu.vramUsedMb : null,
        diskRootPct: s.disks && s.disks[0] ? s.disks[0].usedPct : null,
        netRxBps: s.net ? s.net.rxBps : null,
        netTxBps: s.net ? s.net.txBps : null
      };
      const hist = Array.isArray(existing.history) ? existing.history : [];
      hist.push(pt);
      if (hist.length > MAX_HISTORY_POINTS) hist.splice(0, hist.length - MAX_HISTORY_POINTS);
      existing.history = hist;
    }
    state.hosts[hid] = existing;
    state.available = true;
    state.loading = false;
    renderTelemetry();
  }

  async function load() {
    if (!isTelemetryEnabled()) {
      state.loading = false;
      renderTelemetry();
      return false;
    }
    try {
      const historyLimit = computeHistoryLimit();
      const res = await fetch("/api/actions/host-metrics?history=" + historyLimit + "&host=all&t=" + Date.now(), { cache: "no-store" });
      const data = await res.json().catch(function () { return null; });
      if (!res.ok || !data || !data.ok || !data.hosts) {
        state.loading = false;
        return false;
      }
      if (Number(data.intervalSec) > 0) state.intervalSec = Number(data.intervalSec);
      state.effectiveIntervalSec = Number(data.effectiveIntervalSec) > 0 ? Number(data.effectiveIntervalSec) : null;
      state.idleMode = Boolean(data.idleMode);
      if (Array.isArray(data.allowedIntervals) && data.allowedIntervals.length) {
        state.allowedIntervals = data.allowedIntervals.map(Number).filter(Boolean);
      }
      const incomingKeys = Object.keys(data.hosts);
      const nextHosts = {};
      for (let i = 0; i < incomingKeys.length; i++) {
        const hid = incomingKeys[i];
        if (data.hosts[hid]) nextHosts[hid] = data.hosts[hid];
      }
      state.hosts = nextHosts;
      if (state.expandedHost && !Object.prototype.hasOwnProperty.call(state.hosts, state.expandedHost)) {
        state.expandedHost = null;
      }
      state.available = true;
      state.loaded = true;
      state.loading = false;
      renderControls();
      renderTelemetry();
      return true;
    } catch (_) {
      state.loading = false;
      return false;
    }
  }

  function handleCanvasHover(e) {
    const canvas = e.target && e.target.closest ? e.target.closest("canvas[data-host-canvas]") : null;
    if (!canvas) return;
    const hostId = canvas.getAttribute("data-host-canvas");
    if (!hostId) return;
    const host = state.hosts[hostId];
    const pts = filterHistoryByWindow(host && host.history ? host.history : []);
    if (!pts.length) return;
    const rect = canvas.getBoundingClientRect();
    const relX = Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width)));
    const idx = Math.round(relX * (pts.length - 1));
    const pt = pts[idx];
    if (!pt) return;
    drawAllCardCanvases(hostId, idx);
    const lines = ["<div style=\"font-weight:700;margin-bottom:2px\">" + esc((host && host.label) || hostId) + " · " + esc(formatClock(pt.ts)) + "</div>"];
    if (typeof pt.cpuPct === "number") lines.push("CPU: <b>" + Math.round(pt.cpuPct) + "%</b>");
    if (typeof pt.memUsedPct === "number") lines.push("RAM: <b>" + Math.round(pt.memUsedPct) + "%</b>");
    if (typeof pt.gpuUtilPct === "number") lines.push("GPU: <b>" + Math.round(pt.gpuUtilPct) + "%</b>" + (typeof pt.gpuTempC === "number" ? " · " + Math.round(pt.gpuTempC) + "°C" : ""));
    if (typeof pt.netRxBps === "number" || typeof pt.netTxBps === "number") lines.push("NET: ↓ " + formatBps(pt.netRxBps || 0) + " · ↑ " + formatBps(pt.netTxBps || 0));
    showTooltip(e.clientX, e.clientY, lines.join("<br>"));
  }

  function init() {
    if (state.initialized) return;
    state.initialized = true;
    renderControls();

    document.addEventListener("click", function (e) {
      const winBtn = e.target && e.target.closest ? e.target.closest("[data-chart-window]") : null;
      if (winBtn) {
        const nextSec = Number(winBtn.getAttribute("data-chart-window")) || 900;
        const grew = nextSec > state.windowSec;
        state.windowSec = nextSec;
        renderControls();
        if (state.expandedHost) renderDetailPanel();
        scheduleDraw();
        if (grew && state.loaded && isTelemetryEnabled()) load();
        return;
      }
      const muteToggle = e.target && e.target.closest ? e.target.closest("[data-mute-toggle]") : null;
      if (muteToggle) {
        e.stopPropagation();
        state.muteMenuOpen = !state.muteMenuOpen;
        renderControls();
        return;
      }
      const muteItem = e.target && e.target.closest ? e.target.closest("[data-mute-minutes]") : null;
      if (muteItem) {
        updateGlobalMute(Number(muteItem.getAttribute("data-mute-minutes")));
        return;
      }
      if (state.muteMenuOpen && !(e.target && e.target.closest && e.target.closest("#mute-control-wrap"))) {
        state.muteMenuOpen = false;
        renderControls();
      }
      const expBtn = e.target && e.target.closest ? e.target.closest("[data-expand-host]") : null;
      if (expBtn) {
        const hid = expBtn.getAttribute("data-expand-host");
        state.expandedHost = state.expandedHost === hid ? null : hid;
        state.detailHoverIndex = null;
        state.detailHoverChart = null;
        renderTelemetry();
        return;
      }
      const tabBtn = e.target && e.target.closest ? e.target.closest("[data-expand-host-tab]") : null;
      if (tabBtn) {
        state.expandedHost = tabBtn.getAttribute("data-expand-host-tab");
        state.detailHoverIndex = null;
        state.detailHoverChart = null;
        renderTelemetry();
        return;
      }
      if (e.target && e.target.closest && e.target.closest("[data-close-host-detail]")) {
        state.expandedHost = null;
        state.detailHoverIndex = null;
        state.detailHoverChart = null;
        renderTelemetry();
        return;
      }
      const openSettingsBtn = e.target && e.target.closest ? e.target.closest("[data-open-settings]") : null;
      if (openSettingsBtn) {
        const requestedTab = openSettingsBtn.getAttribute("data-open-settings") || "integrations";
        const resolvedTab = requestedTab === "telemetry" ? "integrations" : requestedTab;
        if (window.PortalSettings && typeof window.PortalSettings.open === "function") {
          window.PortalSettings.open(resolvedTab);
        }
        return;
      }
      const refreshBackupBtn = e.target && e.target.closest ? e.target.closest("[data-refresh-backup]") : null;
      if (refreshBackupBtn) {
        refreshBackupStatus();
        return;
      }
    });

    document.addEventListener("change", function (e) {
      if (e.target && e.target.id === "telemetry-interval-select") {
        const sec = Number(e.target.value);
        if (sec > 0) updateInterval(sec);
      }
    });

    document.addEventListener("mousemove", handleCanvasHover);
    document.addEventListener("mouseout", function (e) {
      if (e.target && e.target.matches && e.target.matches("canvas[data-host-canvas]")) {
        hideTooltip();
        drawAllCardCanvases(null, null);
      }
    });

    let resizeTimer = null;
    window.addEventListener("resize", function () {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(scheduleDraw, 120);
    });

    // Observe theme toggle to re-paint canvas colors cleanly
    if (typeof MutationObserver === "function" && document.documentElement) {
      new MutationObserver(scheduleDraw).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    }

    let lastHostsSig = null;
    let lastBackupSig = null;
    const applyCfgTelemetry = function (cfg) {
      const wm = cfg && cfg.telemetry && Number(cfg.telemetry.windowMinutes);
      let windowChanged = false;
      if ([5, 15, 60].includes(wm) && state.windowSec !== wm * 60) {
        state.windowSec = wm * 60;
        windowChanged = true;
      }
      const iv = cfg && cfg.telemetry && Number(cfg.telemetry.intervalSec);
      if (iv > 0 && state.intervalSec !== iv) {
        state.intervalSec = iv;
        windowChanged = true;
      }
      if (windowChanged) {
        renderControls();
        scheduleDraw();
      }
      return windowChanged;
    };
    const pruneRemovedHosts = function (cfg) {
      const cfgHosts = (cfg && cfg.telemetry && Array.isArray(cfg.telemetry.hosts)) ? cfg.telemetry.hosts : [];
      if (cfgHosts.length > 0) {
        const enabledSet = new Set(cfgHosts.filter(function (h) { return h && h.id && h.enabled !== false; }).map(function (h) { return h.id; }));
        Object.keys(state.hosts).forEach(function (hid) {
          if (!enabledSet.has(hid)) delete state.hosts[hid];
        });
        if (state.expandedHost && !enabledSet.has(state.expandedHost)) state.expandedHost = null;
      } else {
        state.hosts = {};
        state.expandedHost = null;
      }
    };
    if (window.PortalConfig && typeof window.PortalConfig.subscribe === "function") {
      window.PortalConfig.subscribe(function (cfg, eventType) {
        if (eventType !== "config") return;
        const winChanged = applyCfgTelemetry(cfg);
        const nextSig = computeHostsSignature(cfg);
        const hostsChanged = lastHostsSig !== null && nextSig !== lastHostsSig;
        lastHostsSig = nextSig;
        const nextBackupSig = computeBackupSignature(cfg);
        const backupChanged = lastBackupSig !== null && nextBackupSig !== lastBackupSig;
        lastBackupSig = nextBackupSig;
        if (hostsChanged) pruneRemovedHosts(cfg);
        if (backupChanged) refreshBackupStatus();
        if (isTelemetryEnabled()) {
          if (!state.loaded || hostsChanged || winChanged) load();
          else renderTelemetry();
        } else {
          renderTelemetry();
        }
      });
    }

    const readyP = (window.PortalConfig && window.PortalConfig.ready && typeof window.PortalConfig.ready.then === "function")
      ? window.PortalConfig.ready
      : Promise.resolve();
    readyP.then(function () {
      if (window.PortalConfig && typeof window.PortalConfig.get === "function") {
        const cfg = window.PortalConfig.get();
        applyCfgTelemetry(cfg);
        lastHostsSig = computeHostsSignature(cfg);
        lastBackupSig = computeBackupSignature(cfg);
      }
      if (isBackupMatrixEnabled()) {
        refreshBackupStatus();
      }
      if (isTelemetryEnabled()) {
        load();
      } else {
        state.loading = false;
        renderTelemetry();
      }
    });
    if (window.PortalI18n && typeof window.PortalI18n.subscribe === "function") {
      window.PortalI18n.subscribe(function () {
        renderControls();
        renderTelemetry();
        if (state.expandedHost) renderDetailPanel();
      });
    }
  }

  window.PortalCharts = {
    init: init,
    load: load,
    refreshBackupStatus: refreshBackupStatus,
    ingestSample: ingestSample,
    applyConfig: function (cfg) {
      if (!cfg || typeof cfg !== "object") return;
      let changed = false;
      if (Number(cfg.intervalSec) > 0) {
        state.intervalSec = Number(cfg.intervalSec);
        changed = true;
      }
      if (Object.prototype.hasOwnProperty.call(cfg, "effectiveIntervalSec")) {
        state.effectiveIntervalSec = Number(cfg.effectiveIntervalSec) > 0 ? Number(cfg.effectiveIntervalSec) : null;
        changed = true;
      }
      if (Object.prototype.hasOwnProperty.call(cfg, "idleMode")) {
        state.idleMode = Boolean(cfg.idleMode);
        changed = true;
      }
      if (changed) renderControls();
    },
    setSseStatus: function (st) {
      state.sseStatus = st;
      renderControls();
    },
    setGlobalMutedUntil: function (val) {
      state.globalMutedUntil = val === undefined ? null : val;
      renderControls();
    },
    renderTelemetry: renderTelemetry,
    renderControls: renderControls,
    formatBps: formatBps,
    formatMuteUntil: formatMuteUntil,
    toggleExpandHost: function (hid) {
      state.expandedHost = state.expandedHost === hid ? null : hid;
      renderTelemetry();
    },
    getState: function () {
      return {
        available: state.available,
        intervalSec: state.intervalSec,
        effectiveIntervalSec: state.effectiveIntervalSec,
        idleMode: state.idleMode,
        windowSec: state.windowSec,
        sseStatus: state.sseStatus,
        globalMutedUntil: state.globalMutedUntil,
        expandedHost: state.expandedHost,
        hostIds: Object.keys(state.hosts)
      };
    }
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();

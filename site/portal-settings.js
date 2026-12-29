(function () {
  "use strict";

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c];
    });
  }

  function toast(msg) {
    if (typeof window.showToast === "function") window.showToast(msg);
  }

  function i18nT(key, vars, fallback) {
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
  function localizeDef(text) {
    if (typeof window !== "undefined" && window.PortalI18n && typeof window.PortalI18n.localizeDefaultText === "function") {
      return window.PortalI18n.localizeDefaultText(text);
    }
    return text;
  }

  function copyStr(text, msg) {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
      navigator.clipboard.writeText(text).then(function () { toast(msg || tx("已复制到剪贴板", "Copied to clipboard")); }).catch(function () { toast(msg || tx("复制失败，请手动复制", "Copy failed, please copy manually")); });
    } else {
      toast(tx("当前环境不支持剪贴板 API", "Clipboard API unavailable in this environment"));
    }
  }

  function getAccentSwatches() {
    return [
      { hex: "#60a5fa", label: tx("天蓝", "Sky Blue") },
      { hex: "#34d399", label: tx("翡翠", "Emerald") },
      { hex: "#a78bfa", label: tx("紫罗兰", "Violet") },
      { hex: "#fbbf24", label: tx("琥珀", "Amber") },
      { hex: "#fb7185", label: tx("玫瑰", "Rose") },
      { hex: "#2dd4bf", label: tx("青碧", "Teal") }
    ];
  }
  const ACCENT_SWATCHES = getAccentSwatches();

  const ICON_BG_PRESETS = [
    { bg: "linear-gradient(135deg,#0ea5e9,#6366f1)", label: "Ocean Indigo" },
    { bg: "linear-gradient(135deg,#10b981,#0d9488)", label: "Emerald Teal" },
    { bg: "linear-gradient(135deg,#8b5cf6,#ec4899)", label: "Nebula Pink" },
    { bg: "linear-gradient(135deg,#f59e0b,#ef4444)", label: "Sunset" },
    { bg: "linear-gradient(135deg,#334155,#0f172a)", label: "Slate" }
  ];

  const MONITOR_ICON_PRESETS = [
    ["globe", "网页 / Globe"], ["server", "服务器 / Server"], ["database", "数据库 / Database"],
    ["box", "容器 / Container"], ["cloud", "云服务 / Cloud"], ["cpu", "算力 / CPU"],
    ["bot", "AI 助手 / Bot"], ["git", "代码仓 / Git"], ["shield", "安全 / Shield"],
    ["key", "密钥 / Key"], ["pulse", "监控 / Monitor"], ["chart", "图表 / Chart"],
    ["logs", "日志 / Logs"], ["term", "终端 / Terminal"], ["sliders", "控制台 / Console"],
    ["book", "知识库 / Docs"], ["photo", "相册 / Media"], ["play", "影音 / Play"],
    ["rocket", "应用 / Rocket"], ["wrench", "工具 / Tools"], ["screen", "大屏 / Screen"],
    ["clock", "定时 / Clock"], ["pen", "笔记 / Notes"]
  ];

  function localizePreset(p) {
    if (!p || !p.id) return p;
    const id = p.id;
    const known = ["starter", "minimal-nav", "homelab-monitor", "full-ops"].indexOf(id) >= 0;
    if (!known) {
      return Object.assign({}, p, {
        name: p.name || id,
        badge: p.badge || "",
        desc: p.desc || ""
      });
    }
    return Object.assign({}, p, {
      name: i18nT("preset." + id + ".name", null, p.name || id),
      badge: i18nT("preset." + id + ".badge", null, p.badge || ""),
      desc: i18nT("preset." + id + ".desc", null, p.desc || "")
    });
  }

  function getFallbackPresets() {
    return ["minimal-nav", "homelab-monitor", "full-ops"].map(function (id) {
      return localizePreset({ id: id });
    });
  }
  const FALLBACK_PRESETS = getFallbackPresets();

  function resolveLocalizedField(val, fallbackEn) {
    if (typeof val === "function") {
      try { return String(val() || ""); } catch (_) { return ""; }
    }
    if (val && typeof val === "object") {
      return tx(String(val.zh || val.en || ""), String(val.en || val.zh || ""));
    }
    const zh = String(val || "");
    return fallbackEn ? tx(zh, String(fallbackEn)) : zh;
  }

  function getModuleGroups(rt) {
    const groups = [
      {
        id: "core",
        title: tx("核心展示与探活", "Core Dashboard & Probes"),
        items: [
          { key: "liveProbes", title: tx("实时服务探活", "Live Service Probes"), desc: tx("显示卡片在线圆点、延迟角标与 Hero 顶部状态条", "Show live status dots, latency badges, and Hero status pill") },
          { key: "telemetry", title: tx("主机性能遥测", "Host Performance Telemetry"), desc: tx("在 Hero 区域展示多主机 CPU / 内存 / GPU / 网络实时波形", "Display multi-host CPU / RAM / GPU / Network live waveform charts") },
          { key: "backupMatrix", title: tx("备份矩阵与深度巡检", "3-2-1 Backup Matrix & Audits"), desc: tx("显示备份/快照卡片与定时巡检周期状态", "Show backup/snapshot status cards and scheduled audit status") },
          { key: "cardDragReorder", title: tx("卡片拖拽排序", "Drag-to-Reorder Cards"), desc: tx("允许在分组内长按卡片拖拽自定义排列顺序", "Long-press and drag cards within groups to customize order") }
        ]
      },
      {
        id: "monitoring",
        title: tx("监控与告警生态", "Monitoring & Alerting"),
        items: [
          { key: "customMonitors", title: tx("自定义 HTTP / TCP 监控", "Custom HTTP / TCP Monitors"), desc: tx("允许创建和管理自定义探活监控卡片与心跳历史", "Create and manage custom probe cards with heartbeat history") },
          { key: "notifications", title: tx("告警通知渠道", "Alert Notification Channels"), desc: tx("启用通用通知渠道（Webhook/飞书/Slack/Telegram 等）与提醒", "Enable multi-channel alerts (Webhook/Feishu/Slack/Telegram, etc.)") },
          { key: "collabSites", title: tx("外部共享服务发现", "Shared Services Discovery"), desc: tx("自动加载并展示协作共享站点清单", "Auto-load and display shared external service catalogs") }
        ]
      },
      {
        id: "ops",
        title: tx("控制平面与运维控制台", "Control Plane & Ops Console"),
        items: [
          { key: "controlPlaneViews", title: tx("控制平面视图", "Control Plane Views"), desc: tx("启用容器概览、计划任务与告警事件子视图", "Enable Containers, Scheduled Tasks, and Incidents views") },
          { key: "opsConsole", title: tx("运维指令控制台", "Ops Command Console"), desc: tx("启用运维控制台标签页、自定义 HTTP Webhook / Shell 指令与浮动执行终端", "Enable Ops Console tab, custom HTTP/Shell commands, and floating runner") }
        ]
      }
    ];
    const extMods = (typeof window !== "undefined" && window.PortalExtensions && typeof window.PortalExtensions.getExtraModules === "function")
      ? window.PortalExtensions.getExtraModules()
      : [];
    if (!Array.isArray(extMods) || extMods.length === 0) return groups;
    const seenKeys = new Set();
    groups.forEach(function (g) { g.items.forEach(function (it) { seenKeys.add(it.key); }); });
    const caps = (rt && rt.capabilities && typeof rt.capabilities === "object") ? rt.capabilities : {};
    const extraGroupsByKey = new Map();
    extMods.forEach(function (mod) {
      if (!mod || typeof mod !== "object" || typeof mod.key !== "string") return;
      const key = mod.key.trim();
      if (!key || seenKeys.has(key)) return;
      if (mod.requiresCap && !caps[mod.requiresCap] && !mod.showWhenCapUnavailable) return;
      seenKeys.add(key);
      const item = {
        key: key,
        title: resolveLocalizedField(mod.title || key, mod.titleEn),
        desc: resolveLocalizedField(mod.desc || "", mod.descEn),
        requiresCap: mod.requiresCap || ""
      };
      const targetGroup = mod.group ? groups.find(function (g) { return g.id === mod.group || g.title === mod.group; }) : null;
      if (targetGroup) {
        targetGroup.items.push(item);
      } else {
        const grpKey = String(mod.group || "__extensions__");
        let grp = extraGroupsByKey.get(grpKey);
        if (!grp) {
          const grpTitle = mod.groupTitle
            ? resolveLocalizedField(mod.groupTitle, mod.groupTitleEn)
            : (mod.group ? String(mod.group) : tx("扩展模块", "Extension Modules"));
          grp = { id: grpKey, title: grpTitle, items: [] };
          extraGroupsByKey.set(grpKey, grp);
          groups.push(grp);
        }
        grp.items.push(item);
      }
    });
    return groups;
  }

  const CHANNEL_TYPE_META = {
    webhook: { label: "通用 Webhook", fields: ["url", "bearerToken", "headers"] },
    feishu: { label: "飞书机器人", fields: ["url", "keyword", "signingSecret"] },
    slack: { label: "Slack Webhook", fields: ["url"] },
    discord: { label: "Discord Webhook", fields: ["url"] },
    telegram: { label: "Telegram Bot", fields: ["botToken", "chatId"] },
    ntfy: { label: "ntfy 推送", fields: ["url", "bearerToken", "priority"] },
    bark: { label: "Bark (iOS)", fields: ["url", "bearerToken"] },
    wecom: { label: "企业微信机器人", fields: ["url"] },
    dingtalk: { label: "钉钉机器人", fields: ["url", "signingSecret", "keyword"] }
  };
  function getChannelTypeLabel(type) {
    const base = CHANNEL_TYPE_META[type];
    return i18nT("channel.type." + type, null, base ? base.label : String(type || ""));
  }

  const NAV_TABS = [
    { id: "site", icon: "🎨", key: "settings.tab.site", label: "站点与外观" },
    { id: "modules", icon: "🧩", key: "settings.tab.modules", label: "功能模块与预设" },
    { id: "cards", icon: "🗂", key: "settings.tab.cards", label: "分组与卡片" },
    { id: "integrations", icon: "🔌", key: "settings.tab.integrations", label: "外部集成与接入" },
    { id: "monitor", icon: "🔔", key: "settings.tab.monitor", label: "遥测与统一通知" },
    { id: "backup", icon: "📦", key: "settings.tab.backup", label: "导入导出与分享部署" }
  ];

  const TAB_ALIASES = {
    catalog: "cards",
    notifications: "monitor",
    share: "backup"
  };

  function resolveTabId(tab) {
    if (!tab) return null;
    const mapped = TAB_ALIASES[tab] || tab;
    return NAV_TABS.some(function (t) { return t.id === mapped; }) ? mapped : null;
  }

  const BACKUP_JSON_TEMPLATE = [
    "{",
    "  \"updatedAt\": \"2026-04-12T03:00:00Z\",",
    "  \"items\": {",
    "    \"vaultwarden\": { \"updatedAt\": \"2026-04-12T02:30:00Z\", \"ok\": true, \"detail\": \"restic snapshot ok\" },",
    "    \"nas_daily\":   { \"ageHours\": 6.5, \"ok\": true, \"detail\": \"borg 128GB synced\" },",
    "    \"cloud_321\":   { \"ageHours\": 14, \"ok\": true, \"detail\": \"rclone encrypted copy\" }",
    "  }",
    "}"
  ].join("\n");

  const state = {
    open: false,
    tab: "site",
    lastRenderedTab: null,
    lastEditorKey: null,
    busy: false,
    siteDraft: null,
    siteDirty: false,
    presets: null,
    preservePresetData: true,
    cardFilter: "all",
    cardsSubtab: "catalog",
    cmdFilter: "all",
    cmdSearch: "",
    editingGroup: null,
    editingBookmark: null,
    editingMonitor: null,
    editingBuiltinId: null,
    editingCommand: null,
    editingCommandError: "",
    editingConsoleCats: null,
    editingConsoleCatsError: "",
    pendingEditChannelId: null,
    telemetryDraft: null,
    editingHostIdx: null,
    editingHostDraft: null,
    hostTesting: false,
    hostTestResult: null,
    channels: [],
    systemTopics: [],
    channelsLoaded: false,
    channelsError: "",
    editingChannel: null,
    channelScopeQuery: "",
    channelTestFeedback: {},
    integrationsDraft: null,
    integrationsDirty: false,
    integrationsStatus: null,
    integrationsStatusLoading: false,
    integrationsStatusError: "",
    integrationTestResults: {},
    integrationTesting: {},
    editingLimitIdx: null,
    editingBackupTargetIdx: null,
    exportOpts: { includeMonitors: true, includeCardPrefs: true, includeChannels: true, includeSecrets: false },
    importMode: "merge",
    importRaw: "",
    importPreviewRaw: "",
    importDryRun: null,
    importError: "",
    addingExt: false,
    onboardOpen: false,
    onboardStep: 1,
    onboardPreset: "homelab-monitor",
    onboardSite: null,
    onboardBookmarks: [],
    initialized: false
  };

  function getPC() { return window.PortalConfig || null; }

  function getHostEl() {
    let el = document.getElementById("portal-settings-host");
    if (!el && document.body) {
      el = document.createElement("div");
      el.id = "portal-settings-host";
      document.body.appendChild(el);
    }
    return el;
  }

  function getOnboardHostEl() {
    let el = document.getElementById("portal-onboard-host");
    if (!el && document.body) {
      el = document.createElement("div");
      el.id = "portal-onboard-host";
      document.body.appendChild(el);
    }
    return el;
  }

  function initSiteDraft() {
    const pc = getPC();
    const cfg = pc ? pc.get() : null;
    const s = (cfg && cfg.site) ? Object.assign({}, cfg.site) : {};
    state.siteDraft = Object.assign({
      title: "", shortTitle: "", subtitle: "", networkBadge: "",
      logoEmoji: "", logoUrl: "", faviconUrl: "",
      theme: "dark", accentColor: "#60a5fa", density: "comfortable",
      gridColumns: "auto", defaultView: "services", showHero: true, showSearch: true
    }, s);
    state.siteDirty = false;
  }

  function initTelemetryDraft() {
    const pc = getPC();
    const cfg = pc ? pc.get() : null;
    const t = (cfg && cfg.telemetry) ? JSON.parse(JSON.stringify(cfg.telemetry)) : { enabled: true, intervalSec: 5, windowMinutes: 15, hosts: [] };
    if (!Array.isArray(t.hosts)) t.hosts = [];
    state.telemetryDraft = t;
  }

  function initIntegrationsDraft() {
    const pc = getPC();
    const cfg = pc ? pc.get() : null;
    const raw = (cfg && cfg.integrations) ? JSON.parse(JSON.stringify(cfg.integrations)) : {};
    state.integrationsDraft = {
      beszel: Object.assign({ enabled: false, url: "" }, raw.beszel || {}),
      docker: Object.assign({ enabled: false, apiUrl: "http://127.0.0.1:23750", dozzleUrl: "", limitsMode: "config", limitsFile: "", limits: [] }, raw.docker || {}),
      backup: Object.assign({ enabled: false, mode: "disabled", summaryFilePath: "", statusUrl: "", maxAgeHours: 26, targets: [] }, raw.backup || {}),
      tailscale: Object.assign({ tailnetName: "", tailnetLockEnabled: false }, raw.tailscale || {}),
      tasks: Object.assign({ enabled: false, prefixes: [] }, raw.tasks || {}),
      hindsight: Object.assign({ enabled: false, apiUrl: "http://127.0.0.1:8888", configDir: "", containerName: "hindsight" }, raw.hindsight || {})
    };
    if (!Array.isArray(state.integrationsDraft.docker.limits)) state.integrationsDraft.docker.limits = [];
    if (!Array.isArray(state.integrationsDraft.backup.targets)) state.integrationsDraft.backup.targets = [];
    if (!Array.isArray(state.integrationsDraft.tasks.prefixes)) state.integrationsDraft.tasks.prefixes = [];
    state.integrationsDirty = false;
  }

  async function loadIntegrationsStatus(silent) {
    const pc = getPC();
    if (!pc || typeof pc.getIntegrationsStatus !== "function") return;
    state.integrationsStatusLoading = true;
    state.integrationsStatusError = "";
    if (state.open && state.tab === "integrations" && !silent) render();
    try {
      const data = await pc.getIntegrationsStatus();
      state.integrationsStatus = data || null;
    } catch (e) {
      state.integrationsStatusError = (e && (e.friendlyHint || e.message)) || "无法检测当前环境状态";
    } finally {
      state.integrationsStatusLoading = false;
      if (state.open && state.tab === "integrations") render();
    }
  }

  async function loadPresetsIfNeeded() {
    const pc = getPC();
    if (!pc || state.presets) return;
    try {
      const res = await pc.getPresets();
      if (res && Array.isArray(res.presets)) {
        state.presets = res.presets;
        if (state.open && state.tab === "modules") render();
      }
    } catch (_) {}
  }

  async function loadChannels() {
    const pc = getPC();
    if (!pc) return;
    state.channelsError = "";
    try {
      const data = await pc.listChannels();
      state.channels = Array.isArray(data && data.items) ? data.items : [];
      state.systemTopics = Array.isArray(data && data.systemTopics) ? data.systemTopics : [];
    } catch (e) {
      state.channelsError = (e && (e.friendlyHint || e.message)) || "无法读取通知渠道列表";
    }
    state.channelsLoaded = true;
    if (state.open && state.tab === "monitor") {
      if (state.editingChannel) syncChannelFormToState();
      render();
    }
  }

  function getLogoMode(site) {
    if (site && site.logoUrl && String(site.logoUrl).trim()) return "url";
    if (site && site.logoEmoji && String(site.logoEmoji).trim()) return "emoji";
    return "initials";
  }

  function parseBookmarkIconMode(icon) {
    const s = String(icon || "").trim();
    if (s.startsWith("emoji:")) return { mode: "emoji", val: s.slice(6) };
    if (s.startsWith("url:")) return { mode: "url", val: s.slice(4) };
    if (s && !s.startsWith("preset:") && !/^[a-z0-9_-]+$/i.test(s)) return { mode: "emoji", val: s };
    return { mode: "auto", val: "" };
  }

  function parseMonitorIconMode(icon) {
    const s = String(icon || "").trim();
    if (s.startsWith("preset:")) return { mode: "preset", val: s.slice(7) || "globe" };
    if (/^[a-z0-9-]{1,24}$/.test(s)) return { mode: "preset", val: s };
    if (s.startsWith("emoji:")) return { mode: "emoji", val: s.slice(6) };
    if (s.startsWith("url:")) return { mode: "url", val: s.slice(4) };
    if (s && !/^[a-z0-9_-]+$/i.test(s)) return { mode: "emoji", val: s };
    return { mode: "auto", val: "" };
  }

  function normalizeHostGpu(val) {
    if (val === true || val === "true" || val === "nvidia") return true;
    if (val === "auto") return "auto";
    return false;
  }

  function formatHostGpuLabel(val) {
    const g = normalizeHostGpu(val);
    if (g === true) return "NVIDIA GPU";
    if (g === "auto") return "自动探测";
    return "禁用";
  }

  function formatHostConnectionSummary(h) {
    if (!h || h.type !== "ssh") return "本机直接采集";
    const target = String(h.sshTarget || "").trim();
    const user = String(h.sshUser || "").trim();
    const portRaw = h.sshPort;
    const portNum = (portRaw !== null && portRaw !== undefined && portRaw !== "") ? Number(portRaw) : null;
    const port = (Number.isInteger(portNum) && portNum >= 1 && portNum <= 65535) ? portNum : null;
    const keyPath = String(h.sshKeyPath || "").trim();
    if (!target) return "SSH: 未配置目标";
    const isExplicit = Boolean(user || port || target.includes("@") || target.includes(".") || target.includes(":"));
    if (isExplicit) {
      const endpoint = (user && !target.includes("@") ? (user + "@") : "") + target + (port ? (":" + port) : "");
      return "SSH: " + endpoint + (keyPath ? " · 私钥已配置" : "");
    }
    return "SSH 别名: " + target + " (~/.ssh/config)" + (keyPath ? " · 私钥已配置" : "");
  }

  function clearAllEditors() {
    state.editingGroup = null;
    state.editingBookmark = null;
    state.editingMonitor = null;
    state.editingBuiltinId = null;
    state.editingLimitIdx = null;
    state.editingBackupTargetIdx = null;
    state.editingHostIdx = null;
    state.editingHostDraft = null;
    state.hostTesting = false;
    state.hostTestResult = null;
    state.editingChannel = null;
    state.channelScopeQuery = "";
    state.editingCommand = null;
    state.editingCommandError = "";
    state.editingConsoleCats = null;
    state.editingConsoleCatsError = "";
    state.pendingEditChannelId = null;
  }

  function getActiveEditorKey() {
    if (state.editingGroup) return "group:" + (state.editingGroup.isNew ? "new" : String(state.editingGroup.id || ""));
    if (state.editingBookmark) return "bookmark:" + (state.editingBookmark.isNew ? "new" : String(state.editingBookmark.id || ""));
    if (state.editingMonitor) return "monitor:" + String(state.editingMonitor.id || "");
    if (state.editingBuiltinId) return "builtin:" + String(state.editingBuiltinId);
    if (state.editingLimitIdx !== null) return "limit:" + String(state.editingLimitIdx);
    if (state.editingBackupTargetIdx !== null) return "backupTarget:" + String(state.editingBackupTargetIdx);
    if (state.editingHostIdx !== null) return "host:" + String(state.editingHostIdx);
    if (state.editingChannel) return "channel:" + (state.editingChannel.isNew ? "new" : String(state.editingChannel.id || ""));
    if (state.editingCommand) return "command:" + (state.editingCommand.isNew ? "new" : String(state.editingCommand.id || ""));
    if (state.editingConsoleCats) return "console-cats";
    return null;
  }

  function hasActiveEditor() {
    return getActiveEditorKey() !== null;
  }

  function closeActiveEditor() {
    if (!hasActiveEditor()) return;
    clearAllEditors();
    render();
  }

  function openHostEditor(idx) {
    clearAllEditors();
    if (!state.telemetryDraft) initTelemetryDraft();
    state.editingHostIdx = idx;
    const isNew = idx === -1;
    const src = (!isNew && state.telemetryDraft && state.telemetryDraft.hosts[idx])
      ? state.telemetryDraft.hosts[idx]
      : null;
    state.editingHostDraft = {
      id: src ? String(src.id || "") : "",
      label: src ? String(src.label || "") : "",
      type: (src && src.type === "ssh") ? "ssh" : "local",
      enabled: src ? (src.enabled !== false) : true,
      sshTarget: src ? String(src.sshTarget || "") : "",
      sshUser: src ? String(src.sshUser || "") : "",
      sshPort: (src && src.sshPort !== null && src.sshPort !== undefined && src.sshPort !== "") ? String(src.sshPort) : "",
      sshKeyPath: src ? String(src.sshKeyPath || "") : "",
      sshStrictHostKey: (src && ["default", "accept-new", "yes", "no"].includes(src.sshStrictHostKey)) ? src.sshStrictHostKey : "default",
      disksStr: src ? (Array.isArray(src.disks) ? src.disks.join(", ") : String(src.disks || "")) : "",
      gpu: src ? normalizeHostGpu(src.gpu) : false,
      winNetStream: src ? Boolean(src.winNetStream) : false
    };
    state.hostTesting = false;
    state.hostTestResult = null;
    render();
  }

  function syncHostFormToState() {
    if (state.editingHostIdx === null) return;
    if (!state.editingHostDraft) {
      state.editingHostDraft = {
        id: "", label: "", type: "local", enabled: true,
        sshTarget: "", sshUser: "", sshPort: "", sshKeyPath: "", sshStrictHostKey: "default",
        disksStr: "", gpu: false, winNetStream: false
      };
    }
    const d = state.editingHostDraft;
    const idEl = document.getElementById("ps-host-id");
    if (idEl) d.id = String(idEl.value || "");
    const labelEl = document.getElementById("ps-host-label");
    if (labelEl) d.label = String(labelEl.value || "");
    const typeEl = document.getElementById("ps-host-type");
    if (typeEl) d.type = typeEl.value === "ssh" ? "ssh" : "local";
    const sshEl = document.getElementById("ps-host-ssh");
    if (sshEl) d.sshTarget = String(sshEl.value || "");
    const userEl = document.getElementById("ps-host-ssh-user");
    if (userEl) d.sshUser = String(userEl.value || "");
    const portEl = document.getElementById("ps-host-ssh-port");
    if (portEl) d.sshPort = String(portEl.value || "");
    const keyEl = document.getElementById("ps-host-ssh-key");
    if (keyEl) d.sshKeyPath = String(keyEl.value || "");
    const strictEl = document.getElementById("ps-host-ssh-strict");
    if (strictEl && ["default", "accept-new", "yes", "no"].includes(strictEl.value)) {
      d.sshStrictHostKey = strictEl.value;
    }
    const disksEl = document.getElementById("ps-host-disks");
    if (disksEl) d.disksStr = String(disksEl.value || "");
    const gpuEl = document.getElementById("ps-host-gpu");
    if (gpuEl) d.gpu = normalizeHostGpu(gpuEl.value);
    const winEl = document.getElementById("ps-host-winnet");
    if (winEl) d.winNetStream = Boolean(winEl.checked);
  }

  function buildHostPayloadFromDraft(requireIdentity) {
    syncHostFormToState();
    const d = state.editingHostDraft || {};
    const hid = String(d.id || "").trim();
    const hlabel = String(d.label || "").trim();
    const htype = d.type === "ssh" ? "ssh" : "local";
    const hdisks = String(d.disksStr || "").split(/[,，]/).map(function (x) { return x.trim(); }).filter(Boolean);
    const hgpu = normalizeHostGpu(d.gpu);
    const hwin = Boolean(d.winNetStream);
    if (requireIdentity && (!hid || !hlabel)) {
      return { error: "请填写主机 ID 和名称" };
    }
    const prevHost = (state.telemetryDraft && state.editingHostIdx >= 0 && state.telemetryDraft.hosts[state.editingHostIdx])
      ? state.telemetryDraft.hosts[state.editingHostIdx]
      : null;
    const preservedEnabled = prevHost ? (prevHost.enabled !== false) : (d.enabled !== false);
    const item = {
      id: hid,
      label: hlabel,
      type: htype,
      enabled: preservedEnabled,
      disks: hdisks,
      gpu: hgpu,
      winNetStream: htype === "local" ? hwin : false
    };
    if (htype === "ssh") {
      const sshTarget = String(d.sshTarget || "").trim();
      const sshUser = String(d.sshUser || "").trim();
      const portRaw = String(d.sshPort == null ? "" : d.sshPort).trim();
      const sshKeyPath = String(d.sshKeyPath || "").trim();
      const sshStrictHostKey = ["default", "accept-new", "yes", "no"].includes(d.sshStrictHostKey) ? d.sshStrictHostKey : "default";
      if (!sshTarget) return { error: "远端 SSH 主机必须填写主机地址或 SSH 别名" };
      if (sshTarget.startsWith("-") || !/^[a-zA-Z0-9._:@-]{1,128}$/.test(sshTarget)) {
        return { error: "主机地址 / SSH 别名格式无效（1–128 位字母/数字/._:@-，且不能以 - 开头）" };
      }
      if (sshUser && !/^[a-zA-Z0-9._-]{1,64}$/.test(sshUser)) {
        return { error: "SSH 用户名格式无效（1–64 位字母/数字/._-）" };
      }
      let sshPort = null;
      if (portRaw !== "") {
        if (!/^[0-9]{1,5}$/.test(portRaw)) return { error: "SSH 端口须为 1–65535 之间的整数" };
        const p = Number(portRaw);
        if (!Number.isInteger(p) || p < 1 || p > 65535) return { error: "SSH 端口须为 1–65535 之间的整数" };
        sshPort = p;
      }
      if (sshKeyPath && (sshKeyPath.length > 260 || sshKeyPath.startsWith("-") || /[\x00-\x1f\x7f]/.test(sshKeyPath))) {
        return { error: "私钥路径格式无效（最长 260 字符，禁止控制字符及 - 开头）" };
      }
      item.sshTarget = sshTarget;
      item.sshUser = sshUser;
      item.sshPort = sshPort;
      item.sshKeyPath = sshKeyPath;
      item.sshStrictHostKey = sshStrictHostKey;
    }
    return { host: item };
  }

  async function handleTestHostItem() {
    const pc = getPC();
    if (!pc || state.editingHostIdx === null || state.hostTesting) return;
    const built = buildHostPayloadFromDraft(false);
    if (built.error) {
      state.hostTestResult = { status: "error", reachable: false, summary: "参数校验未通过", detail: built.error };
      toast(built.error);
      render();
      return;
    }
    state.hostTesting = true;
    state.hostTestResult = null;
    render();
    try {
      const res = await pc.testTelemetryHost(built.host);
      const status = (res && ["ok", "warn", "error"].includes(res.status))
        ? res.status
        : (res && res.reachable ? "ok" : "error");
      state.hostTestResult = {
        status: status,
        reachable: Boolean(res && res.reachable),
        summary: (res && res.summary) || (status === "ok" ? tx("连通测试通过", "Connection test passed") : tx("检测完成", "Check complete")),
        detail: (res && res.detail) || ""
      };
      toast(state.hostTestResult.summary);
    } catch (err) {
      const msg = (err && (err.friendlyHint || err.message)) || tx("连通测试失败", "Connection test failed");
      state.hostTestResult = { status: "error", reachable: false, summary: tx("连通测试失败", "Connection test failed"), detail: msg };
      toast(tx("连通测试失败：{msg}", "Connection test failed: {msg}", { msg: msg }));
    } finally {
      state.hostTesting = false;
      render();
    }
  }

  function syncSiteDirtyUi() {
    const hintEl = document.getElementById("ps-site-dirty-hint");
    if (hintEl) {
      hintEl.textContent = state.siteDirty
        ? tx("✨ 已开启实时预览，点击右侧保存使修改持久化", "✨ Live preview active — click Save to persist changes")
        : tx("所有外观改动均可即时在背景预览", "All visual edits preview live in the background");
    }
    const revBtn = document.getElementById("ps-site-revert-btn");
    if (revBtn) {
      revBtn.classList.toggle("hidden", !state.siteDirty);
    }
  }

  function syncChannelFormToState() {
    if (!state.editingChannel) return;
    const ec = state.editingChannel;
    if (!ec.config || typeof ec.config !== "object") ec.config = {};
    const nameEl = document.getElementById("ps-ch-name");
    if (nameEl) ec.name = String(nameEl.value || "");
    const typeEl = document.getElementById("ps-ch-type");
    if (typeEl && ec.isNew) ec.type = String(typeEl.value || ec.type || "webhook");
    const enabledEl = document.getElementById("ps-ch-enabled");
    if (enabledEl) ec.enabled = Boolean(enabledEl.checked);
    const urlEl = document.getElementById("ps-ch-url");
    if (urlEl) ec.config.url = String(urlEl.value || "");
    const secretEl = document.getElementById("ps-ch-secret");
    if (secretEl) ec.config.signingSecret = String(secretEl.value || "");
    const kwEl = document.getElementById("ps-ch-keyword");
    if (kwEl) ec.config.keyword = String(kwEl.value || "");
    const botTokenEl = document.getElementById("ps-ch-bottoken");
    if (botTokenEl) ec.config.botToken = String(botTokenEl.value || "");
    const chatIdEl = document.getElementById("ps-ch-chatid");
    if (chatIdEl) ec.config.chatId = String(chatIdEl.value || "");
    const bearerEl = document.getElementById("ps-ch-bearer");
    if (bearerEl) ec.config.bearerToken = String(bearerEl.value || "");
    const priEl = document.getElementById("ps-ch-priority");
    if (priEl) ec.config.priority = Number(priEl.value) || 3;
    const hdrEl = document.getElementById("ps-ch-headers");
    if (hdrEl) ec.config.headers = String(hdrEl.value || "");
    const clrSecEl = document.getElementById("ps-ch-clear-secret");
    if (clrSecEl) ec.clearSecret = Boolean(clrSecEl.checked);
    const clrTokEl = document.getElementById("ps-ch-clear-token");
    if (clrTokEl) ec.clearToken = Boolean(clrTokEl.checked);
    const evNodes = document.querySelectorAll("[data-ps-ch-event], [data-ps-ch-ev]");
    if (evNodes && evNodes.length) {
      const evs = [];
      const seenEv = new Set();
      evNodes.forEach(function (el) {
        const evKey = el.getAttribute("data-ps-ch-event") || el.getAttribute("data-ps-ch-ev");
        if (el.checked && evKey && !seenEv.has(evKey)) {
          seenEv.add(evKey);
          evs.push(evKey);
        }
      });
      ec.events = normalizeChannelEvents(evs);
    }
    const subAllEl = document.getElementById("ps-ch-sub-all");
    if (subAllEl) ec.subAll = Boolean(subAllEl.checked);
    if (!ec.subAll) {
      ec.serviceEvents = cloneServiceEventsMap(ec.serviceEvents);
      ec.serviceIds = Object.keys(ec.serviceEvents);
    }
    const sysSubAllEl = document.getElementById("ps-ch-sys-sub-all");
    if (sysSubAllEl) ec.sysSubAll = Boolean(sysSubAllEl.checked);
    const sysGlobalNodes = document.querySelectorAll("[data-ps-ch-sys-global-ev]");
    if (sysGlobalNodes && sysGlobalNodes.length) {
      const sysEvs = [];
      const seenSysEv = new Set();
      sysGlobalNodes.forEach(function (el) {
        const evKey = el.getAttribute("data-ps-ch-sys-global-ev");
        if (el.checked && evKey && !seenSysEv.has(evKey)) {
          seenSysEv.add(evKey);
          sysEvs.push(evKey);
        }
      });
      ec.systemGlobalEvents = normalizeSystemEventsList(sysEvs);
    }
    if (!ec.sysSubAll) {
      ec.systemEvents = cloneSystemEventsMap(ec.systemEvents, false);
      ec.systemTopics = Object.keys(ec.systemEvents);
    }
  }

  const CHANNEL_EVENT_KEYS = ["down", "recovery", "resend"];
  function getChannelEventLabel(k) {
    if (k === "down") return i18nT("mon.evDown", null, "宕机");
    if (k === "recovery") return i18nT("mon.evRecovery", null, "恢复");
    if (k === "resend") return i18nT("mon.evResend", null, "周期重发");
    return k;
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

  function cloneServiceEventsMap(rawMap) {
    const out = {};
    if (!rawMap || typeof rawMap !== "object" || Array.isArray(rawMap)) return out;
    Object.keys(rawMap).forEach(function (sid) {
      if (!sid || sid === "*" || sid === "__proto__" || sid === "prototype" || sid === "constructor") return;
      const evs = normalizeChannelEvents(rawMap[sid]);
      if (evs.length > 0) out[sid] = evs;
    });
    return out;
  }

  function buildServiceEventsMap(ch) {
    const out = {};
    if (!ch || typeof ch !== "object") return out;
    const fallbackEvs = normalizeChannelEvents(Array.isArray(ch.events) && ch.events.length ? ch.events : ["down", "recovery"]);
    const rawMap = (ch.serviceEvents && typeof ch.serviceEvents === "object" && !Array.isArray(ch.serviceEvents)) ? ch.serviceEvents : null;
    if (rawMap) {
      Object.keys(rawMap).forEach(function (sid) {
        if (!sid || sid === "*" || sid === "__proto__" || sid === "prototype" || sid === "constructor") return;
        const evs = normalizeChannelEvents(rawMap[sid]);
        if (evs.length > 0) out[sid] = evs;
      });
    }
    const ids = Array.isArray(ch.serviceIds) ? ch.serviceIds.filter(function (x) { return x && x !== "*"; }) : [];
    ids.forEach(function (sid) {
      if (Object.prototype.hasOwnProperty.call(out, sid)) return;
      if (rawMap && Object.prototype.hasOwnProperty.call(rawMap, sid)) return;
      if (fallbackEvs.length > 0) out[sid] = fallbackEvs.slice();
    });
    return out;
  }

  function computeUnionEvents(serviceEventsMap) {
    const seen = new Set();
    Object.keys(serviceEventsMap || {}).forEach(function (sid) {
      normalizeChannelEvents(serviceEventsMap[sid]).forEach(function (k) { seen.add(k); });
    });
    const out = CHANNEL_EVENT_KEYS.filter(function (k) { return seen.has(k); });
    return out.length ? out : ["down", "recovery"];
  }

  function computeServiceEventsStats(serviceEventsMap) {
    const map = cloneServiceEventsMap(serviceEventsMap);
    let subscribed = 0;
    let down = 0;
    let recovery = 0;
    let resend = 0;
    Object.keys(map).forEach(function (sid) {
      const evs = map[sid];
      if (!evs || !evs.length) return;
      subscribed++;
      if (evs.indexOf("down") >= 0) down++;
      if (evs.indexOf("recovery") >= 0) recovery++;
      if (evs.indexOf("resend") >= 0) resend++;
    });
    return { subscribed: subscribed, down: down, recovery: recovery, resend: resend };
  }

  function formatServiceEventsSummaryLine(serviceEventsMap) {
    const st = computeServiceEventsStats(serviceEventsMap);
    return tx("已订阅 {s} 项 · 宕机 {d} / 恢复 {r} / 周期重发 {rs}", "{s} subscribed · Down {d} / Recovery {r} / Resend {rs}", { s: st.subscribed, d: st.down, r: st.recovery, rs: st.resend });
  }

  const SYSTEM_EVENT_KEYS = ["alert", "recovery", "summary"];
  function getSystemEventLabel(k) {
    if (k === "alert") return i18nT("mon.evAlert", null, "告警");
    if (k === "recovery") return i18nT("mon.evRecovery", null, "恢复");
    if (k === "summary") return i18nT("mon.evSummary", null, "摘要");
    return k;
  }

  function isChannelServiceGlobal(ch) {
    return Boolean(ch && Array.isArray(ch.serviceIds) && ch.serviceIds.includes("*"));
  }

  function isChannelSystemGlobal(ch) {
    return Boolean(ch && Array.isArray(ch.systemTopics) && ch.systemTopics.includes("*"));
  }

  function normalizeSystemEventsList(list, allowed) {
    if (!Array.isArray(list)) return [];
    const allowSet = Array.isArray(allowed) && allowed.length ? new Set(allowed) : null;
    const seen = new Set();
    list.forEach(function (k) {
      if (SYSTEM_EVENT_KEYS.indexOf(k) >= 0 && (!allowSet || allowSet.has(k))) seen.add(k);
    });
    return SYSTEM_EVENT_KEYS.filter(function (k) { return seen.has(k); });
  }

  function getSystemTopicById(tid) {
    return (state.systemTopics || []).find(function (t) { return t && t.id === tid; }) || null;
  }

  function cloneSystemEventsMap(rawMap, clampToCatalog) {
    const out = {};
    if (!rawMap || typeof rawMap !== "object" || Array.isArray(rawMap)) return out;
    Object.keys(rawMap).forEach(function (tid) {
      if (!tid || tid === "*" || tid === "__proto__" || tid === "prototype" || tid === "constructor") return;
      const topic = clampToCatalog ? getSystemTopicById(tid) : null;
      const allowed = topic && Array.isArray(topic.events) ? topic.events : null;
      const evs = normalizeSystemEventsList(rawMap[tid], allowed);
      if (evs.length > 0) out[tid] = evs;
    });
    return out;
  }

  function buildSystemEventsMap(ch) {
    const out = {};
    if (!ch || typeof ch !== "object") return out;
    const fallbackEvs = normalizeSystemEventsList(
      Array.isArray(ch.systemGlobalEvents) && ch.systemGlobalEvents.length ? ch.systemGlobalEvents : ["alert", "recovery"]
    );
    const rawMap = (ch.systemEvents && typeof ch.systemEvents === "object" && !Array.isArray(ch.systemEvents)) ? ch.systemEvents : null;
    if (rawMap) {
      Object.keys(rawMap).forEach(function (tid) {
        if (!tid || tid === "*" || tid === "__proto__" || tid === "prototype" || tid === "constructor") return;
        const evs = normalizeSystemEventsList(rawMap[tid]);
        if (evs.length > 0) out[tid] = evs;
      });
    }
    const tids = Array.isArray(ch.systemTopics) ? ch.systemTopics.filter(function (x) { return x && x !== "*"; }) : [];
    tids.forEach(function (tid) {
      if (Object.prototype.hasOwnProperty.call(out, tid)) return;
      if (rawMap && Object.prototype.hasOwnProperty.call(rawMap, tid)) return;
      if (fallbackEvs.length > 0) out[tid] = fallbackEvs.slice();
    });
    return out;
  }

  function computeSystemEventsStats(sysEventsMap) {
    const map = cloneSystemEventsMap(sysEventsMap, false);
    let subscribed = 0;
    let alert = 0;
    let recovery = 0;
    let summary = 0;
    Object.keys(map).forEach(function (tid) {
      const evs = map[tid];
      if (!evs || !evs.length) return;
      subscribed++;
      if (evs.indexOf("alert") >= 0) alert++;
      if (evs.indexOf("recovery") >= 0) recovery++;
      if (evs.indexOf("summary") >= 0) summary++;
    });
    return { subscribed: subscribed, alert: alert, recovery: recovery, summary: summary };
  }

  function formatSystemEventsSummaryLine(sysEventsMap) {
    const st = computeSystemEventsStats(sysEventsMap);
    return tx("已订阅 {s} 项 · 告警 {a} / 恢复 {r} / 摘要 {sm}", "{s} subscribed · Alert {a} / Recovery {r} / Summary {sm}", { s: st.subscribed, a: st.alert, r: st.recovery, sm: st.summary });
  }

  function groupSystemTopics(topics) {
    const list = Array.isArray(topics) ? topics : [];
    const map = new Map();
    const ordered = [];
    list.forEach(function (topic) {
      if (!topic || !topic.id) return;
      const rawGroup = String(topic.group || "").trim();
      const gid = rawGroup || "__default__";
      const label = rawGroup || tx("通用系统通知", "General System Topics");
      if (!map.has(gid)) {
        const bucket = { id: gid, label: label, items: [] };
        map.set(gid, bucket);
        ordered.push(bucket);
      }
      map.get(gid).items.push(topic);
    });
    return ordered;
  }

  function formatDeliveryTime(iso) {
    if (!iso) return "";
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return String(iso);
    const pad = function (n) { return String(n).padStart(2, "0"); };
    return pad(d.getMonth() + 1) + "-" + pad(d.getDate()) + " " + pad(d.getHours()) + ":" + pad(d.getMinutes()) + ":" + pad(d.getSeconds());
  }

  function resolveChannelLastDelivery(ch) {
    const fb = ch && ch.id ? state.channelTestFeedback[ch.id] : null;
    const srv = ch && ch.lastDelivery ? ch.lastDelivery : null;
    if (fb && srv) {
      const fbTs = fb.at ? Date.parse(fb.at) : NaN;
      const srvTs = srv.at ? Date.parse(srv.at) : NaN;
      if (Number.isFinite(srvTs) && (!Number.isFinite(fbTs) || srvTs >= fbTs)) return srv;
      return fb;
    }
    return fb || srv || null;
  }

  function renderChannelDeliveryStatus(lastDel) {
    if (!lastDel || typeof lastDel !== "object") return "";
    const timeText = formatDeliveryTime(lastDel.at);
    if (lastDel.ok === false) {
      const detailText = lastDel.detail ? String(lastDel.detail) : tx("发送失败", "Delivery failed");
      const statusText = (lastDel.statusCode !== null && lastDel.statusCode !== undefined && lastDel.statusCode !== "")
        ? ("HTTP " + String(lastDel.statusCode))
        : "";
      return "<div class=\"ps-ch-delivery is-fail\" data-ps-ch-delivery=\"fail\">" +
        "<span class=\"ps-ch-delivery-text\">❌ " + esc(tx("最近投递失败：", "Last delivery failed: ")) + esc(detailText) + "</span>" +
        (statusText ? "<span class=\"ps-ch-delivery-meta\">(" + esc(statusText) + ")</span>" : "") +
        (timeText ? "<span class=\"ps-ch-delivery-time\">" + esc(timeText) + "</span>" : "") +
      "</div>";
    }
    if (lastDel.ok === true) {
      return "<div class=\"ps-ch-delivery is-ok\" data-ps-ch-delivery=\"ok\">" +
        "<span class=\"ps-ch-delivery-text\">✅ " + esc(tx("最近投递正常", "Last delivery OK")) + "</span>" +
        (timeText ? "<span class=\"ps-ch-delivery-time\">" + esc(timeText) + "</span>" : "") +
      "</div>";
    }
    return "";
  }

  function formatChannelListScopeSummary(ch) {
    const isGlobal = isChannelServiceGlobal(ch);
    let svcSummary = "";
    if (isGlobal) {
      const evs = normalizeChannelEvents(Array.isArray(ch && ch.events) && ch.events.length ? ch.events : ["down", "recovery"]);
      const evText = evs.map(getChannelEventLabel).join(" / ") || (getChannelEventLabel("down") + " / " + getChannelEventLabel("recovery"));
      svcSummary = tx("全部监控项 (*) · 事件：{evs}", "All monitors (*) · Events: {evs}", { evs: evText });
    } else {
      const st = computeServiceEventsStats(buildServiceEventsMap(ch));
      if (st.subscribed === 0) {
        svcSummary = tx("0 项服务（未订阅服务卡片）", "0 services (no service cards)");
      } else {
        const parts = [];
        if (st.down > 0) parts.push(getChannelEventLabel("down") + " " + st.down);
        if (st.recovery > 0) parts.push(getChannelEventLabel("recovery") + " " + st.recovery);
        if (st.resend > 0) parts.push(getChannelEventLabel("resend") + " " + st.resend);
        svcSummary = tx("{s} 项监控", "{s} monitor(s)", { s: st.subscribed }) + (parts.length ? (" (" + parts.join(" · ") + ")") : "");
      }
    }
    if (Array.isArray(state.systemTopics) && state.systemTopics.length > 0) {
      let sysSummary = "";
      if (isChannelSystemGlobal(ch)) {
        const sysEvs = normalizeSystemEventsList(Array.isArray(ch && ch.systemGlobalEvents) && ch.systemGlobalEvents.length ? ch.systemGlobalEvents : ["alert", "recovery"]);
        const sysEvText = sysEvs.map(getSystemEventLabel).join(" / ");
        sysSummary = tx("全部系统通知 (*)", "All system topics (*)") + (sysEvText ? (" (" + sysEvText + ")") : "");
      } else {
        const sysSt = computeSystemEventsStats(buildSystemEventsMap(ch));
        const sysParts = [];
        if (sysSt.alert > 0) sysParts.push(getSystemEventLabel("alert") + " " + sysSt.alert);
        if (sysSt.recovery > 0) sysParts.push(getSystemEventLabel("recovery") + " " + sysSt.recovery);
        if (sysSt.summary > 0) sysParts.push(getSystemEventLabel("summary") + " " + sysSt.summary);
        sysSummary = tx("{s} 项系统通知", "{s} system topic(s)", { s: sysSt.subscribed }) + (sysParts.length ? (" (" + sysParts.join(" · ") + ")") : "");
      }
      return svcSummary + " · " + sysSummary;
    }
    return svcSummary;
  }

  function initEditingChannelFromItem(found) {
    const isSubAll = isChannelServiceGlobal(found);
    const evs = normalizeChannelEvents(Array.isArray(found.events) && found.events.length ? found.events : ["down", "recovery"]);
    const svcEvents = isSubAll ? {} : buildServiceEventsMap(found);
    const isSysSubAll = isChannelSystemGlobal(found);
    const sysGlobalEvs = normalizeSystemEventsList(Array.isArray(found.systemGlobalEvents) && found.systemGlobalEvents.length ? found.systemGlobalEvents : ["alert", "recovery"]);
    const sysEvents = isSysSubAll ? {} : buildSystemEventsMap(found);
    const next = Object.assign({ isNew: false }, JSON.parse(JSON.stringify(found)));
    next.subAll = isSubAll;
    next.events = evs.length ? evs : ["down", "recovery"];
    next.serviceEvents = svcEvents;
    next.serviceIds = isSubAll ? ["*"] : Object.keys(svcEvents);
    next._savedCustomServiceEvents = cloneServiceEventsMap(svcEvents);
    next.sysSubAll = isSysSubAll;
    next.systemGlobalEvents = sysGlobalEvs.length ? sysGlobalEvs : ["alert", "recovery"];
    next.systemEvents = sysEvents;
    next.systemTopics = isSysSubAll ? ["*"] : Object.keys(sysEvents);
    next._savedCustomSystemEvents = cloneSystemEventsMap(sysEvents, false);
    next.clearSecret = false;
    next.clearToken = false;
    next.config = Object.assign({}, found.config || {}, { url: "", signingSecret: "", botToken: "", bearerToken: "" });
    state.channelScopeQuery = "";
    state.editingChannel = next;
  }

  function setChannelScopeMode(nextAll) {
    if (!state.editingChannel) return;
    syncChannelFormToState();
    const ec = state.editingChannel;
    if (Boolean(ec.subAll) === Boolean(nextAll)) return;
    if (nextAll) {
      ec._savedCustomServiceEvents = cloneServiceEventsMap(ec.serviceEvents);
      ec.subAll = true;
      ec.serviceIds = ["*"];
      ec.serviceEvents = {};
    } else {
      ec.subAll = false;
      ec.serviceEvents = cloneServiceEventsMap(ec._savedCustomServiceEvents || {});
      ec.serviceIds = Object.keys(ec.serviceEvents);
    }
    render();
  }

  function setChannelSystemScopeMode(nextAll) {
    if (!state.editingChannel) return;
    syncChannelFormToState();
    const ec = state.editingChannel;
    if (Boolean(ec.sysSubAll) === Boolean(nextAll)) return;
    if (nextAll) {
      ec._savedCustomSystemEvents = cloneSystemEventsMap(ec.systemEvents, false);
      ec.sysSubAll = true;
      ec.systemTopics = ["*"];
      ec.systemEvents = {};
      if (!Array.isArray(ec.systemGlobalEvents) || ec.systemGlobalEvents.length === 0) {
        ec.systemGlobalEvents = ["alert", "recovery"];
      }
    } else {
      ec.sysSubAll = false;
      ec.systemEvents = cloneSystemEventsMap(ec._savedCustomSystemEvents || {}, false);
      ec.systemTopics = Object.keys(ec.systemEvents);
    }
    render();
  }

  function formatChannelServiceMeta(svc) {
    if (!svc) return "";
    const rawUrl = String(svc.url || "").trim();
    if (rawUrl) {
      const compact = rawUrl.replace(/^https?:\/\//i, "").replace(/\/+$/, "");
      if (compact) return compact.length > 48 ? (compact.slice(0, 46) + "…") : compact;
    }
    if (svc.host) return String(svc.host);
    return String(svc.id || "");
  }

  function groupChannelServices(allSvcs, pc) {
    const svcs = Array.isArray(allSvcs) ? allSvcs : [];
    const visibleGroups = (pc && typeof pc.getVisibleGroups === "function") ? pc.getVisibleGroups(svcs) : [];
    const groupMap = {};
    const ordered = [];
    visibleGroups.forEach(function (g) {
      if (!g || !g.id || groupMap[g.id]) return;
      const bucket = { id: g.id, label: g.label || g.id, items: [] };
      groupMap[g.id] = bucket;
      ordered.push(bucket);
    });
    const customBucket = { id: "__custom__", label: "自定义监控", items: [] };
    const otherBucket = { id: "__other__", label: "其他服务", items: [] };
    svcs.forEach(function (s) {
      if (!s || !s.id) return;
      const gid = s.group || "";
      if (gid && groupMap[gid]) {
        groupMap[gid].items.push(s);
      } else if (s.isCustom || String(s.id).startsWith("custom:") || gid === "custom") {
        customBucket.items.push(s);
      } else {
        otherBucket.items.push(s);
      }
    });
    const out = ordered.filter(function (g) { return g.items.length > 0; });
    if (customBucket.items.length > 0) out.push(customBucket);
    if (otherBucket.items.length > 0) out.push(otherBucket);
    return out;
  }

  function syncChannelScopeUiInPlace() {
    if (!state.editingChannel) return;
    const ec = state.editingChannel;
    // Sync event cards visual selected state & count pill
    const evCards = document.querySelectorAll(".ps-event-card[data-ps-ch-event-card]");
    let evSelected = 0;
    evCards.forEach(function (card) {
      const inp = card.querySelector ? card.querySelector("input[data-ps-ch-event], input[data-ps-ch-ev]") : null;
      const checked = Boolean(inp && inp.checked);
      if (checked) evSelected++;
      if (card.classList) card.classList.toggle("is-selected", checked);
    });
    const evCountEl = document.querySelector("[data-ps-event-count]");
    if (evCountEl) evCountEl.textContent = "已选 " + evSelected + " / 3";

    // Sync per-card event pills, checkboxes, group counters, and live summary
    const svcMap = cloneServiceEventsMap(ec.serviceEvents);
    ec.serviceEvents = svcMap;
    if (!ec.subAll) ec.serviceIds = Object.keys(svcMap);
    const cards = document.querySelectorAll(".ps-scope-card[data-ps-scope-card-id]");
    const groupTotals = {};
    const groupSelected = {};
    cards.forEach(function (card) {
      const sid = card.getAttribute("data-ps-scope-card-id");
      const evs = sid && Array.isArray(svcMap[sid]) ? svcMap[sid] : [];
      const hasAny = evs.length > 0;
      if (card.classList) card.classList.toggle("is-selected", hasAny);
      const inp = card.querySelector ? card.querySelector("input[data-ps-ch-svc]") : null;
      if (inp) inp.checked = hasAny;
      if (card.querySelectorAll) {
        card.querySelectorAll("[data-ps-card-ev]").forEach(function (pill) {
          const evKey = pill.getAttribute("data-ps-card-ev");
          const active = evs.indexOf(evKey) >= 0;
          if (pill.classList) pill.classList.toggle("is-active", active);
          if (typeof pill.setAttribute === "function") pill.setAttribute("aria-pressed", active ? "true" : "false");
        });
      }
      const gid = card.getAttribute("data-ps-scope-group-id") || "";
      if (gid) {
        groupTotals[gid] = (groupTotals[gid] || 0) + 1;
        if (hasAny) groupSelected[gid] = (groupSelected[gid] || 0) + 1;
      }
    });
    const countPill = document.querySelector("[data-ps-scope-count]");
    if (countPill) {
      if (ec.subAll) {
        countPill.textContent = "全部监控项";
      } else {
        countPill.textContent = formatServiceEventsSummaryLine(svcMap);
      }
    }
    const summaryBar = document.querySelector("[data-ps-scope-summary]");
    if (summaryBar && summaryBar !== countPill && !ec.subAll) {
      summaryBar.textContent = formatServiceEventsSummaryLine(svcMap);
    }
    document.querySelectorAll("[data-ps-scope-group-count]").forEach(function (el) {
      const gid = el.getAttribute("data-ps-scope-group-count");
      const sel = groupSelected[gid] || 0;
      const tot = groupTotals[gid] || 0;
      el.textContent = sel + " / " + tot;
    });
  }

  function syncChannelSystemUiInPlace() {
    if (!state.editingChannel) return;
    const ec = state.editingChannel;
    const sysEvCards = document.querySelectorAll(".ps-event-card[data-ps-sys-event-card]");
    let sysEvSelected = 0;
    sysEvCards.forEach(function (card) {
      const inp = card.querySelector ? card.querySelector("input[data-ps-ch-sys-global-ev]") : null;
      const checked = Boolean(inp && inp.checked);
      if (checked) sysEvSelected++;
      if (card.classList) card.classList.toggle("is-selected", checked);
    });
    const sysEvCountEl = document.querySelector("[data-ps-sys-event-count]");
    if (sysEvCountEl) sysEvCountEl.textContent = tx("已选 {n} / 3", "{n} / 3 selected", { n: sysEvSelected });

    const sysMap = cloneSystemEventsMap(ec.systemEvents, false);
    ec.systemEvents = sysMap;
    if (!ec.sysSubAll) ec.systemTopics = Object.keys(sysMap);
    const cards = document.querySelectorAll(".ps-scope-card[data-ps-sys-topic-id]");
    const groupTotals = {};
    const groupSelected = {};
    cards.forEach(function (card) {
      const tid = card.getAttribute("data-ps-sys-topic-id");
      const evs = tid && Array.isArray(sysMap[tid]) ? sysMap[tid] : [];
      const hasAny = evs.length > 0;
      if (card.classList) card.classList.toggle("is-selected", hasAny);
      const inp = card.querySelector ? card.querySelector("input[data-ps-ch-sys-topic]") : null;
      if (inp) inp.checked = hasAny;
      if (card.querySelectorAll) {
        card.querySelectorAll("[data-ps-sys-ev]").forEach(function (pill) {
          const evKey = pill.getAttribute("data-ps-sys-ev");
          const active = evs.indexOf(evKey) >= 0;
          if (pill.classList) pill.classList.toggle("is-active", active);
          if (typeof pill.setAttribute === "function") pill.setAttribute("aria-pressed", active ? "true" : "false");
        });
      }
      const gid = card.getAttribute("data-ps-sys-group-id") || "";
      if (gid) {
        groupTotals[gid] = (groupTotals[gid] || 0) + 1;
        if (hasAny) groupSelected[gid] = (groupSelected[gid] || 0) + 1;
      }
    });
    const countPill = document.querySelector("[data-ps-sys-scope-count]");
    if (countPill) {
      countPill.textContent = ec.sysSubAll ? tx("全部系统通知 (*)", "All system topics (*)") : formatSystemEventsSummaryLine(sysMap);
    }
    const summaryBar = document.querySelector("[data-ps-sys-scope-summary]");
    if (summaryBar && summaryBar !== countPill && !ec.sysSubAll) {
      summaryBar.textContent = formatSystemEventsSummaryLine(sysMap);
    }
    document.querySelectorAll("[data-ps-sys-group-count]").forEach(function (el) {
      const gid = el.getAttribute("data-ps-sys-group-count");
      const sel = groupSelected[gid] || 0;
      const tot = groupTotals[gid] || 0;
      el.textContent = sel + " / " + tot;
    });
  }

  function applyChannelScopeSearchFilter(rawQuery) {
    state.channelScopeQuery = String(rawQuery || "");
    const q = state.channelScopeQuery.trim().toLowerCase();
    const clearBtn = document.querySelector("[data-ps-ch-scope-clear-search]");
    if (clearBtn && clearBtn.classList) clearBtn.classList.toggle("hidden", !q);
    const groups = document.querySelectorAll(".ps-scope-group[data-ps-scope-group]");
    let visibleCards = 0;
    groups.forEach(function (grp) {
      const cards = grp.querySelectorAll ? grp.querySelectorAll(".ps-scope-card") : [];
      let groupVisible = 0;
      cards.forEach(function (card) {
        const hay = String(card.getAttribute("data-ps-scope-search-text") || "").toLowerCase();
        const match = !q || hay.includes(q);
        if (card.classList) card.classList.toggle("hidden", !match);
        if (match) {
          groupVisible++;
          visibleCards++;
        }
      });
      if (grp.classList) grp.classList.toggle("hidden", groupVisible === 0);
    });
    const emptyEl = document.querySelector(".ps-scope-empty-search");
    if (emptyEl && emptyEl.classList) {
      emptyEl.classList.toggle("hidden", !(q && visibleCards === 0));
    }
  }

  function buildBookmarkIconValue(mode, val) {
    const v = String(val || "").trim();
    if (mode === "emoji" && v) return "emoji:" + v;
    if (mode === "url" && v) return "url:" + v;
    return "";
  }

  function buildMonitorIconValue(mode, val) {
    const v = String(val || "").trim();
    if (mode === "preset") return "preset:" + (v || "globe");
    if (mode === "emoji" && v) return "emoji:" + v;
    if (mode === "url" && v) return "url:" + v;
    return "";
  }

  // ==========================================================================
  // Tab 1: Site & Appearance
  // ==========================================================================
  function renderSiteTab() {
    if (!state.siteDraft) initSiteDraft();
    const d = state.siteDraft;
    const logoMode = getLogoMode(d);
    const curLocaleMode = (d.locale === "auto" || d.locale === "zh-CN" || d.locale === "en-US")
      ? d.locale
      : ((window.PortalI18n && typeof window.PortalI18n.getMode === "function") ? window.PortalI18n.getMode() : "auto");
    const swatchesHtml = getAccentSwatches().map(function (sw) {
      const active = String(d.accentColor || "").toLowerCase() === sw.hex.toLowerCase() ? " active" : "";
      return "<button type=\"button\" class=\"ps-swatch" + active + "\" data-ps-accent=\"" + esc(sw.hex) + "\" style=\"background:" + esc(sw.hex) + "\" title=\"" + esc(sw.label + " " + sw.hex) + "\" aria-label=\"" + esc(sw.label) + "\"></button>";
    }).join("");

    return (
      "<div class=\"ps-section\">" +
        "<div class=\"ps-section-head\"><div><div class=\"ps-section-title\">" + esc(i18nT("settings.site.identityTitle", null, "站点身份与品牌")) + "</div><div class=\"ps-section-desc\">" + esc(i18nT("settings.site.identityDesc", null, "定制页面标题、副标题、Logo 与网络标识，修改后实时预览")) + "</div></div></div>" +
        "<div class=\"ps-form-grid\">" +
          "<div class=\"ps-field\"><label class=\"ps-label\" for=\"ps-site-title\">" + esc(tx("站点标题", "Site Title")) + "</label><input id=\"ps-site-title\" class=\"ps-input\" data-site-field=\"title\" value=\"" + esc(d.title || "") + "\" maxlength=\"64\" placeholder=\"" + esc(tx("例如：My Homelab Portal", "e.g. My Homelab Portal")) + "\"></div>" +
          "<div class=\"ps-field\"><label class=\"ps-label\" for=\"ps-site-short\">" + esc(tx("短标题（PWA 桌面名称）", "Short Title (PWA Name)")) + "</label><input id=\"ps-site-short\" class=\"ps-input\" data-site-field=\"shortTitle\" value=\"" + esc(d.shortTitle || "") + "\" maxlength=\"24\" placeholder=\"" + esc(tx("例如：Homelab", "e.g. Homelab")) + "\"></div>" +
          "<div class=\"ps-field span-2\"><label class=\"ps-label\" for=\"ps-site-sub\">" + esc(tx("顶部副标题", "Top Subtitle")) + "</label><input id=\"ps-site-sub\" class=\"ps-input\" data-site-field=\"subtitle\" value=\"" + esc(d.subtitle || "") + "\" maxlength=\"120\" placeholder=\"" + esc(tx("个人导航与基础设施监控面板", "Self-hosted navigation & observability dashboard")) + "\"></div>" +
          "<div class=\"ps-field\"><label class=\"ps-label\" for=\"ps-site-net\">" + esc(tx("网络徽章（留空自动隐藏）", "Network Badge (empty to hide)")) + "</label><input id=\"ps-site-net\" class=\"ps-input\" data-site-field=\"networkBadge\" value=\"" + esc(d.networkBadge || "") + "\" maxlength=\"64\" placeholder=\"" + esc(tx("如 home.arpa 或留空", "e.g. home.arpa or leave empty")) + "\"></div>" +
          "<div class=\"ps-field\"><label class=\"ps-label\" for=\"ps-site-fav\">" + esc(tx("自定义 Favicon URL（可选）", "Custom Favicon URL (optional)")) + "</label><input id=\"ps-site-fav\" class=\"ps-input\" data-site-field=\"faviconUrl\" value=\"" + esc(d.faviconUrl || "") + "\" placeholder=\"" + esc(tx("https://... 或 /icon-192.png", "https://... or /icon-192.png")) + "\"></div>" +
          "<div class=\"ps-field span-2\">" +
            "<div class=\"ps-label\">" + esc(tx("品牌 Logo 模式", "Brand Logo Mode")) + "</div>" +
            "<div class=\"ps-row\">" +
              "<div class=\"ps-seg\">" +
                "<button type=\"button\" class=\"ps-seg-btn" + (logoMode === "initials" ? " active" : "") + "\" data-ps-logo-mode=\"initials\">" + esc(tx("默认首字", "Initials")) + "</button>" +
                "<button type=\"button\" class=\"ps-seg-btn" + (logoMode === "emoji" ? " active" : "") + "\" data-ps-logo-mode=\"emoji\">" + esc(tx("Emoji 图标", "Emoji")) + "</button>" +
                "<button type=\"button\" class=\"ps-seg-btn" + (logoMode === "url" ? " active" : "") + "\" data-ps-logo-mode=\"url\">" + esc(tx("图片 URL", "Image URL")) + "</button>" +
              "</div>" +
              (logoMode === "emoji" ? "<input id=\"ps-site-emoji\" class=\"ps-input\" style=\"max-width:140px\" data-site-field=\"logoEmoji\" value=\"" + esc(d.logoEmoji || "") + "\" placeholder=\"🚀 / 🏠\" maxlength=\"8\">" : "") +
              (logoMode === "url" ? "<input id=\"ps-site-logourl\" class=\"ps-input\" style=\"flex:1;min-width:200px\" data-site-field=\"logoUrl\" value=\"" + esc(d.logoUrl || "") + "\" placeholder=\"https://example.com/logo.png\">" : "") +
            "</div>" +
          "</div>" +
        "</div>" +
      "</div>" +

      "<div class=\"ps-section\">" +
        "<div class=\"ps-section-head\"><div><div class=\"ps-section-title\">" + esc(i18nT("settings.site.themeTitle", null, "主题与视觉排版")) + "</div><div class=\"ps-section-desc\">" + esc(i18nT("settings.site.themeDesc", null, "极光暗色 / 磨砂浅色双主题，自由调节强调色、语言、密度与网格列数")) + "</div></div></div>" +
        "<div class=\"ps-form-grid\">" +
          "<div class=\"ps-field\">" +
            "<div class=\"ps-label\">" + esc(tx("外观主题", "Theme")) + "</div>" +
            "<div class=\"ps-seg\">" +
              [["dark", tx("深色极光", "Dark Aurora")], ["light", tx("浅色磨砂", "Light Frosted")], ["system", tx("跟随系统", "System")]].map(function (it) {
                return "<button type=\"button\" class=\"ps-seg-btn" + (d.theme === it[0] ? " active" : "") + "\" data-ps-site-set=\"theme\" data-ps-val=\"" + it[0] + "\">" + esc(it[1]) + "</button>";
              }).join("") +
            "</div>" +
          "</div>" +
          "<div class=\"ps-field\">" +
            "<div class=\"ps-label\">" + esc(tx("强调色", "Accent Color")) + "</div>" +
            "<div class=\"ps-swatch-grid\">" + swatchesHtml +
              "<input id=\"ps-accent-picker\" class=\"ps-color-picker\" type=\"color\" value=\"" + esc(d.accentColor || "#60a5fa") + "\" title=\"" + esc(tx("自定义强调色", "Custom accent color")) + "\">" +
              "<span class=\"ps-tag\">" + esc(d.accentColor || "#60a5fa") + "</span>" +
            "</div>" +
          "</div>" +
          "<div class=\"ps-field\">" +
            "<div class=\"ps-label\">" + esc(tx("卡片密度", "Card Density")) + "</div>" +
            "<div class=\"ps-seg\">" +
              [["compact", tx("紧凑", "Compact")], ["comfortable", tx("舒适", "Comfortable")], ["spacious", tx("宽松", "Spacious")]].map(function (it) {
                return "<button type=\"button\" class=\"ps-seg-btn" + (d.density === it[0] ? " active" : "") + "\" data-ps-site-set=\"density\" data-ps-val=\"" + it[0] + "\">" + esc(it[1]) + "</button>";
              }).join("") +
            "</div>" +
          "</div>" +
          "<div class=\"ps-field\">" +
            "<div class=\"ps-label\">" + esc(tx("网格列数（桌面端）", "Grid Columns (Desktop)")) + "</div>" +
            "<div class=\"ps-seg\">" +
              [["auto", tx("自动", "Auto")], ["2", tx("2 列", "2 Cols")], ["3", tx("3 列", "3 Cols")], ["4", tx("4 列", "4 Cols")]].map(function (it) {
                return "<button type=\"button\" class=\"ps-seg-btn" + (String(d.gridColumns) === it[0] ? " active" : "") + "\" data-ps-site-set=\"gridColumns\" data-ps-val=\"" + it[0] + "\">" + esc(it[1]) + "</button>";
              }).join("") +
            "</div>" +
          "</div>" +
          "<div class=\"ps-field\">" +
            "<div class=\"ps-label\">" + esc(tx("默认首页视图", "Default Landing View")) + "</div>" +
            "<div class=\"ps-seg\">" +
              [["services", i18nT("nav.services", null, "服务工作台")], ["console", i18nT("nav.console", null, "运维控制台")]].map(function (it) {
                return "<button type=\"button\" class=\"ps-seg-btn" + (d.defaultView === it[0] ? " active" : "") + "\" data-ps-site-set=\"defaultView\" data-ps-val=\"" + it[0] + "\">" + esc(it[1]) + "</button>";
              }).join("") +
            "</div>" +
          "</div>" +
          "<div class=\"ps-field\">" +
            "<label class=\"ps-label\" for=\"ps-site-locale\">" + esc(i18nT("settings.locale.label", null, "界面语言 / Language")) + "</label>" +
            "<select id=\"ps-site-locale\" class=\"ps-select\" data-site-select=\"locale\">" +
              "<option value=\"auto\"" + (curLocaleMode === "auto" ? " selected" : "") + ">" + esc(i18nT("settings.locale.auto", null, "跟随浏览器 (Auto)")) + "</option>" +
              "<option value=\"zh-CN\"" + (curLocaleMode === "zh-CN" ? " selected" : "") + ">" + esc(i18nT("settings.locale.zhCN", null, "简体中文 (zh-CN)")) + "</option>" +
              "<option value=\"en-US\"" + (curLocaleMode === "en-US" ? " selected" : "") + ">" + esc(i18nT("settings.locale.enUS", null, "English (en-US)")) + "</option>" +
            "</select>" +
          "</div>" +
        "</div>" +
        "<div class=\"ps-module-grid\">" +
          buildSwitchHtml("ps-site-hero", tx("显示顶部状态总览（Hero）", "Show Hero Overview Panel"), tx("展示实时探活状态条、主机遥测波形与告警横幅", "Display live probe status bar, host telemetry charts, and alerts"), d.showHero !== false, "data-site-toggle=\"showHero\"") +
          buildSwitchHtml("ps-site-search", tx("显示顶栏搜索框", "Show Topbar Search Box"), tx("支持 / 快捷键快速检索服务卡片与指令", "Supports / shortcut to quickly filter services and commands"), d.showSearch !== false, "data-site-toggle=\"showSearch\"") +
        "</div>" +
      "</div>" +

      "<div class=\"ps-sticky-save\">" +
        "<div id=\"ps-site-dirty-hint\" class=\"ps-hint\">" + esc(state.siteDirty ? i18nT("settings.site.dirtyHint", null, "✨ 已开启实时预览，点击右侧保存使修改持久化") : i18nT("settings.site.cleanHint", null, "所有外观改动均可即时在背景预览")) + "</div>" +
        "<div class=\"ps-row\">" +
          "<button id=\"ps-site-revert-btn\" type=\"button\" class=\"btn btn-sm" + (state.siteDirty ? "" : " hidden") + "\" data-ps-action=\"revert-site\">" + esc(i18nT("common.revert", null, "还原")) + "</button>" +
          "<button type=\"button\" class=\"btn btn-sm btn-primary\" data-ps-action=\"save-site\"" + (state.busy ? " disabled" : "") + ">" + esc(state.busy ? i18nT("common.saving", null, "保存中...") : i18nT("settings.site.saveBtn", null, "💾 保存站点与外观")) + "</button>" +
        "</div>" +
      "</div>"
    );
  }

  function buildSwitchHtml(id, title, desc, checked, extraAttr, badgeText) {
    return (
      "<div class=\"ps-switch-row\">" +
        "<div class=\"ps-switch-info\"><div class=\"ps-switch-title\">" + esc(title) + (badgeText ? " <span class=\"ps-tag warn\">" + esc(badgeText) + "</span>" : "") + "</div>" +
          (desc ? "<div class=\"ps-switch-sub\">" + esc(desc) + "</div>" : "") +
        "</div>" +
        "<label class=\"ps-switch\" for=\"" + esc(id) + "\">" +
          "<input id=\"" + esc(id) + "\" type=\"checkbox\"" + (checked ? " checked" : "") + " " + (extraAttr || "") + ">" +
          "<span class=\"ps-switch-slider\"></span>" +
        "</label>" +
      "</div>"
    );
  }

  // ==========================================================================
  // Tab 2: Modules & Presets
  // ==========================================================================
  function renderModulesTab() {
    const pc = getPC();
    const cfg = pc.get();
    const rt = pc.getRuntime();
    const allPresets = Array.isArray(state.presets) && state.presets.length ? state.presets.map(localizePreset) : getFallbackPresets();
    const mainPresets = allPresets.slice();

    const presetsHtml = mainPresets.map(function (p) {
      return (
        "<div class=\"ps-preset-card\">" +
          "<div class=\"ps-preset-head\"><span class=\"ps-preset-name\">" + esc(p.name) + "</span>" + (p.badge ? "<span class=\"ps-tag\">" + esc(p.badge) + "</span>" : "") + "</div>" +
          "<div class=\"ps-preset-desc\">" + esc(p.desc || "") + "</div>" +
          "<button type=\"button\" class=\"btn btn-sm btn-primary\" data-ps-apply-preset=\"" + esc(p.id) + "\"" + (state.busy ? " disabled" : "") + ">" + esc(tx("应用此预设", "Apply Preset")) + "</button>" +
        "</div>"
      );
    }).join("");

    const groupsHtml = getModuleGroups(rt).map(function (grp) {
      const cards = grp.items.map(function (it) {
        const on = Boolean(cfg.modules && cfg.modules[it.key]);
        const capUnavailable = Boolean(it.requiresCap && rt && rt.capabilities && rt.capabilities[it.requiresCap] === false);
        return buildSwitchHtml("ps-mod-" + it.key, it.title, it.desc, on, "data-ps-module=\"" + esc(it.key) + "\"", capUnavailable ? tx("需宿主机代理", "Host Agent Needed") : "");
      }).join("");
      return "<div class=\"ps-section\"><div class=\"ps-section-title\">" + esc(grp.title) + "</div><div class=\"ps-module-grid\">" + cards + "</div></div>";
    }).join("");

    return (
      "<div class=\"ps-callout\">" +
        "<div><div class=\"ps-callout-title\">" + esc(tx("✨ 核心门户零外部依赖；以下模块全部按需开关", "✨ Zero external dependencies; toggle any module on demand")) + "</div><div class=\"ps-callout-sub\">" + esc(tx("无需安装 Beszel、Docker、Tailscale 或任何外部脚本即可作为纯粹导航站使用；需要外部系统时可在「🔌 外部集成与接入」逐项接入。", "Works standalone without Beszel, Docker, or Tailscale. Connect external tools anytime under Integrations.")) + "</div></div>" +
        "<button type=\"button\" class=\"btn btn-sm\" data-ps-tab=\"integrations\">" + esc(tx("🔌 前往外部集成与接入", "🔌 Open Integrations")) + "</button>" +
      "</div>" +
      "<div class=\"ps-section\">" +
        "<div class=\"ps-section-head\">" +
          "<div><div class=\"ps-section-title\">" + esc(tx("场景预设", "Scene Presets")) + "</div><div class=\"ps-section-desc\">" + esc(tx("一键切换整套功能组合，当前档位：", "Switch feature bundles in one click. Active profile: ")) + esc(cfg.profile) + "</div></div>" +
          "<label class=\"ps-check\"><input type=\"checkbox\" id=\"ps-preserve-preset\"" + (state.preservePresetData ? " checked" : "") + ">" + esc(tx("保留现有卡片与站点信息", "Keep existing cards & site branding")) + "</label>" +
        "</div>" +
        "<div class=\"ps-preset-grid\">" + presetsHtml + "</div>" +
      "</div>" +
      groupsHtml
    );
  }

  // ==========================================================================
  // Tab 3: Groups & Cards Management
  // ==========================================================================
  function renderCardsTab() {
    const pc = getPC();
    const cfg = pc.get();
    const rt = pc.getRuntime();
    const activeSubtab = state.cardsSubtab === "commands" ? "commands" : "catalog";
    const subtabBarHtml =
      "<div class=\"ps-subtabs\" role=\"tablist\" aria-label=\"" + esc(tx("目录与指令管理切换", "Catalog & Commands Switcher")) + "\">" +
        "<button type=\"button\" class=\"ps-subtab-btn" + (activeSubtab === "catalog" ? " active" : "") + "\" data-ps-cards-subtab=\"catalog\">" + esc(tx("🗂 服务目录（分组与卡片）", "🗂 Service Catalog (Groups & Cards)")) + "</button>" +
        "<button type=\"button\" class=\"ps-subtab-btn" + (activeSubtab === "commands" ? " active" : "") + "\" data-ps-cards-subtab=\"commands\">" + esc(tx("⚡ 运维指令（分类与命令）", "⚡ Ops Commands (Categories & Scripts)")) + "</button>" +
      "</div>";
    if (activeSubtab === "commands") {
      return subtabBarHtml + renderCommandsSubtab(cfg, rt);
    }
    const groups = (cfg.groups || []).slice().sort(function (a, b) { return (a.order || 0) - (b.order || 0); });
    const cardsCfg = cfg.cards || { hideAllBuiltins: false, hiddenBuiltins: [], builtinOverrides: {}, bookmarks: [] };
    const hiddenSet = new Set(cardsCfg.hiddenBuiltins || []);
    const overrides = cardsCfg.builtinOverrides || {};

    // Groups list
    const groupListHtml = groups.map(function (g, idx) {
      return (
        "<div class=\"ps-list-item\">" +
          "<div class=\"ps-list-main\">" +
            "<div class=\"ps-list-title\">" + esc(localizeDef(g.label)) +
              "<span class=\"ps-tag\">" + esc(g.id) + "</span>" +
              (g.builtin ? "<span class=\"ps-tag\">" + esc(tx("预置分组", "Built-in")) + "</span>" : "<span class=\"ps-tag ok\">" + esc(tx("自定义", "Custom")) + "</span>") +
              (g.hidden ? "<span class=\"ps-tag warn\">" + esc(tx("已隐藏", "Hidden")) + "</span>" : "") +
            "</div>" +
            (g.subtitle ? "<div class=\"ps-list-meta\">" + esc(localizeDef(g.subtitle)) + "</div>" : "") +
          "</div>" +
          "<div class=\"ps-list-actions\">" +
            "<button type=\"button\" class=\"btn btn-sm\" data-ps-grp-move=\"" + esc(g.id) + ":-1\"" + (idx === 0 ? " disabled" : "") + " title=\"" + esc(tx("上移", "Move Up")) + "\">↑</button>" +
            "<button type=\"button\" class=\"btn btn-sm\" data-ps-grp-move=\"" + esc(g.id) + ":1\"" + (idx === groups.length - 1 ? " disabled" : "") + " title=\"" + esc(tx("下移", "Move Down")) + "\">↓</button>" +
            "<button type=\"button\" class=\"btn btn-sm\" data-ps-grp-toggle=\"" + esc(g.id) + "\">" + esc(g.hidden ? tx("显示", "Show") : tx("隐藏", "Hide")) + "</button>" +
            "<button type=\"button\" class=\"btn btn-sm\" data-ps-grp-edit=\"" + esc(g.id) + "\">" + esc(i18nT("common.edit", null, "编辑")) + "</button>" +
            "<button type=\"button\" class=\"btn btn-sm btn-danger\" data-ps-grp-del=\"" + esc(g.id) + "\"" + (groups.length <= 1 ? " disabled title=\"" + esc(tx("至少保留一个分组", "Keep at least 1 group")) + "\"" : "") + ">" + esc(i18nT("common.delete", null, "删除")) + "</button>" +
          "</div>" +
        "</div>"
      );
    }).join("");

    // Gather cards across categories (flattened user catalog: monitors + bookmarks, including hidden)
    const showBuiltins = !cardsCfg.hideAllBuiltins;
    const builtins = (showBuiltins && window.__portalHooks && typeof window.__portalHooks.getBuiltinServices === "function") ? window.__portalHooks.getBuiltinServices() : [];
    const pm = window.PortalMonitor || null;
    const userMons = (pm && typeof pm.getAllUserMonitors === "function")
      ? pm.getAllUserMonitors({ includeHidden: true })
      : ((pm && typeof pm.getCustomServices === "function") ? pm.getCustomServices({ includeHidden: true }) : []);
    const collabMons = (pm && typeof pm.getCollabMonitors === "function")
      ? pm.getCollabMonitors({ includeHidden: true })
      : [];
    const bookmarks = Array.isArray(cardsCfg.bookmarks) ? cardsCfg.bookmarks : [];

    const groupOrderIdx = {};
    const groupMap = {};
    groups.forEach(function (g, i) { groupMap[g.id] = g.label; groupOrderIdx[g.id] = i; });
    const cardPrefs = (window.__portalHooks && typeof window.__portalHooks.getCardPrefs === "function") ? window.__portalHooks.getCardPrefs() : null;
    const orderMap = (cardPrefs && cardPrefs.order && typeof cardPrefs.order === "object") ? cardPrefs.order : {};

    const rawUserRows = [];
    userMons.forEach(function (m) {
      rawUserRows.push({ kind: "monitor", id: m.id, name: m.name || m.id, desc: m.desc || "", url: m.url || m.probeUrl || "", group: m.group || "services", hidden: Boolean(m.hidden), raw: m });
    });
    bookmarks.forEach(function (b) {
      rawUserRows.push({ kind: "bookmark", id: b.id, name: b.name || b.id, desc: b.desc || "", url: b.url || "", group: b.group || "bookmarks", hidden: Boolean(b.hidden), raw: b });
    });

    // Build deterministic per-group order aligned with cardPrefs.order[groupId]
    const groupBuckets = {};
    rawUserRows.forEach(function (r) {
      const gid = r.group || "services";
      if (!groupBuckets[gid]) groupBuckets[gid] = [];
      groupBuckets[gid].push(r);
    });
    const orderedIdsByGroup = {};
    const userRows = [];
    const orderedGroupIds = Object.keys(groupBuckets).sort(function (a, b) {
      const ia = Object.prototype.hasOwnProperty.call(groupOrderIdx, a) ? groupOrderIdx[a] : 9999;
      const ib = Object.prototype.hasOwnProperty.call(groupOrderIdx, b) ? groupOrderIdx[b] : 9999;
      return ia !== ib ? (ia - ib) : a.localeCompare(b);
    });
    orderedGroupIds.forEach(function (gid) {
      const list = groupBuckets[gid];
      const prefOrder = Array.isArray(orderMap[gid]) ? orderMap[gid] : [];
      const byId = {};
      list.forEach(function (item) { byId[item.id] = item; });
      const sorted = [];
      const seen = {};
      prefOrder.forEach(function (id) {
        if (byId[id] && !seen[id]) { seen[id] = true; sorted.push(byId[id]); }
      });
      list.forEach(function (item) {
        if (!seen[item.id]) { seen[item.id] = true; sorted.push(item); }
      });
      orderedIdsByGroup[gid] = sorted.map(function (item) { return item.id; });
      sorted.forEach(function (item) { userRows.push(item); });
    });

    const collabRows = collabMons.map(function (c) {
      return {
        kind: "collab",
        id: c.id,
        name: c.name || c.id,
        desc: c.desc || "",
        url: c.url || c.probeUrl || "",
        group: "collab",
        hostChip: c.hostChip || "",
        hidden: Boolean(c.hidden),
        raw: c
      };
    });

    const builtinRows = [];
    builtins.forEach(function (b) {
      const ov = overrides[b.id] || {};
      builtinRows.push({
        kind: "builtin",
        id: b.id,
        name: ov.name || b.name,
        desc: ov.desc !== undefined && ov.desc !== "" ? ov.desc : b.desc,
        url: ov.url || b.url,
        group: ov.group || b.group,
        hidden: cardsCfg.hideAllBuiltins || hiddenSet.has(b.id) || Boolean(ov.hidden),
        raw: b
      });
    });

    const hiddenRows = userRows.filter(function (r) { return r.hidden; }).concat(collabRows.filter(function (c) { return c.hidden; }));
    const effectiveFilter = (state.cardFilter === "monitor" || state.cardFilter === "bookmark" || state.cardFilter === "hidden") ? state.cardFilter : "all";
    const filteredRows = effectiveFilter === "hidden"
      ? hiddenRows
      : userRows.filter(function (r) {
          if (effectiveFilter === "all") return true;
          return r.kind === effectiveFilter;
        });

    function renderCardRow(r) {
      const kindTag = r.kind === "bookmark"
        ? "<span class=\"ps-tag ok\">" + esc(tx("书签", "Bookmark")) + "</span>"
        : (r.kind === "monitor"
          ? "<span class=\"ps-tag\">" + esc(tx("监控", "Monitor")) + "</span>"
          : (r.kind === "collab"
            ? "<span class=\"ps-tag\">" + esc(tx("协作", "Collab")) + "</span>"
            : "<span class=\"ps-tag\">" + esc(tx("预置", "Built-in")) + "</span>"));
      const grpTag = r.kind === "collab"
        ? (r.hostChip ? "<span class=\"ps-tag\">" + esc(r.hostChip) + "</span>" : "")
        : "<span class=\"ps-tag\">" + esc(localizeDef(groupMap[r.group] || r.group)) + "</span>";
      const hideTag = r.hidden ? "<span class=\"ps-tag warn\">" + esc(tx("已隐藏", "Hidden")) + "</span>" : "";
      let btns = "";
      if (r.kind === "bookmark" || r.kind === "monitor") {
        const siblings = orderedIdsByGroup[r.group] || [];
        const sibIdx = siblings.indexOf(r.id);
        const moveBtns = effectiveFilter !== "hidden" ? (
          "<button type=\"button\" class=\"btn btn-sm\" data-ps-card-move=\"" + esc(r.group) + ":" + esc(r.id) + ":-1\"" + (sibIdx <= 0 ? " disabled" : "") + " title=\"" + esc(tx("同分组内上移", "Move up in group")) + "\" aria-label=\"" + esc(tx("上移", "Move up")) + "\">↑</button>" +
          "<button type=\"button\" class=\"btn btn-sm\" data-ps-card-move=\"" + esc(r.group) + ":" + esc(r.id) + ":1\"" + (sibIdx < 0 || sibIdx >= siblings.length - 1 ? " disabled" : "") + " title=\"" + esc(tx("同分组内下移", "Move down in group")) + "\" aria-label=\"" + esc(tx("下移", "Move down")) + "\">↓</button>"
        ) : "";
        if (r.kind === "bookmark") {
          btns = moveBtns +
            "<button type=\"button\" class=\"btn btn-sm\" data-ps-bm-edit=\"" + esc(r.id) + "\">" + esc(i18nT("common.edit", null, "编辑")) + "</button>" +
            "<button type=\"button\" class=\"btn btn-sm\" data-ps-bm-toggle=\"" + esc(r.id) + "\">" + esc(r.hidden ? tx("显示", "Show") : tx("隐藏", "Hide")) + "</button>" +
            "<button type=\"button\" class=\"btn btn-sm btn-danger\" data-ps-bm-del=\"" + esc(r.id) + "\">" + esc(i18nT("common.delete", null, "删除")) + "</button>";
        } else {
          btns = moveBtns +
            "<button type=\"button\" class=\"btn btn-sm\" data-ps-mon-edit=\"" + esc(r.id) + "\">" + esc(i18nT("common.edit", null, "编辑")) + "</button>" +
            "<button type=\"button\" class=\"btn btn-sm\" data-ps-mon-open=\"" + esc(r.id) + "\">" + esc(tx("策略", "Policy")) + "</button>" +
            "<button type=\"button\" class=\"btn btn-sm\" data-ps-mon-toggle=\"" + esc(r.id) + "\" data-ps-mon-hidden=\"" + (r.hidden ? "1" : "0") + "\">" + esc(r.hidden ? tx("显示", "Show") : tx("隐藏", "Hide")) + "</button>" +
            "<button type=\"button\" class=\"btn btn-sm btn-danger\" data-ps-mon-del=\"" + esc(r.id) + "\">" + esc(i18nT("common.delete", null, "删除")) + "</button>";
        }
      } else if (r.kind === "collab") {
        btns = "<button type=\"button\" class=\"btn btn-sm\" data-ps-mon-toggle=\"" + esc(r.id) + "\" data-ps-mon-hidden=\"" + (r.hidden ? "1" : "0") + "\">" + esc(r.hidden ? tx("显示", "Show") : tx("隐藏", "Hide")) + "</button>" +
          "<button type=\"button\" class=\"btn btn-sm\" data-ps-collab-open=\"" + esc(r.id) + "\">" + esc(tx("查看详情", "Details")) + "</button>";
      } else {
        btns = "<button type=\"button\" class=\"btn btn-sm\" data-ps-bi-edit=\"" + esc(r.id) + "\">" + esc(i18nT("common.edit", null, "编辑")) + "</button>" +
          "<button type=\"button\" class=\"btn btn-sm\" data-ps-bi-toggle=\"" + esc(r.id) + "\"" + (cardsCfg.hideAllBuiltins ? " disabled" : "") + ">" + esc(r.hidden ? tx("显示", "Show") : tx("隐藏", "Hide")) + "</button>";
      }
      return (
        "<div class=\"ps-list-item\">" +
          "<div class=\"ps-list-main\">" +
            "<div class=\"ps-list-title\">" + esc(r.name) + kindTag + grpTag + hideTag + "</div>" +
            "<div class=\"ps-list-meta\">" + esc(r.url || "") + (r.desc ? " · " + esc(r.desc) : "") + "</div>" +
          "</div>" +
          "<div class=\"ps-list-actions\">" + btns + "</div>" +
        "</div>"
      );
    }

    const emptyCatalogHint = effectiveFilter === "hidden"
      ? tx("当前没有已隐藏的卡片。", "No hidden cards.")
      : tx("当前暂无卡片，点击上方「+ 新增书签卡片」或「+ 新增监控卡片」即可开始打造你的专属门户。", "No cards yet. Click + Add Bookmark or + Add Monitor above to build your dashboard.");
    const cardListHtml = filteredRows.length
      ? filteredRows.map(renderCardRow).join("")
      : "<div class=\"ps-hint\">" + esc(emptyCatalogHint) + "</div>";

    const collabSectionHtml = collabRows.length > 0 ? (
      "<div class=\"ps-section\" style=\"margin-top:12px\">" +
        "<div class=\"ps-section-head\">" +
          "<div><div class=\"ps-section-title\">" + esc(tx("协作共享卡片（自动发现 · {n} 项）", "Collaborative Shared Cards (Auto-discovered · {n})", { n: collabRows.length })) + "</div><div class=\"ps-section-desc\">" + esc(tx("由协作清单自动同步发现，不支持删除；可按需隐藏或查看详情", "Auto-synced from collaborative sites list. Cannot be deleted; hide or view details.")) + "</div></div>" +
        "</div>" +
        "<div class=\"ps-list\">" + collabRows.map(renderCardRow).join("") + "</div>" +
      "</div>"
    ) : "";

    const legacySectionHtml = (showBuiltins && builtinRows.length > 0) ? (
      "<details class=\"ps-collapsible\">" +
        "<summary>" + esc(tx("📦 预置卡片（{n} 项）", "📦 Built-in Cards ({n})", { n: builtinRows.length })) + "</summary>" +
        "<div class=\"ps-list\">" + builtinRows.map(renderCardRow).join("") + "</div>" +
      "</details>"
    ) : "";

    const cleanCatalogBanner = ("<div class=\"ps-callout ps-callout-clean\">" +
      "<div><div class=\"ps-callout-title\">" + esc(tx("✨ 自由定制你的导航目录", "✨ Customize Your Dashboard Catalog")) + "</div><div class=\"ps-callout-sub\">" + esc(tx("所有分组、监控卡片与书签均可自由增删改排及显隐管理，修改实时通过 SSE 同步到全部标签页。", "Add, edit, hide, or reorder groups, monitors, and bookmarks. Changes sync across tabs in real time via SSE.")) + "</div></div>" +
      "<button type=\"button\" class=\"btn btn-sm\" data-ps-action=\"clean-catalog\">" + esc(tx("🧹 重置默认分组", "🧹 Reset Default Groups")) + "</button>" +
    "</div>");

    return (
      subtabBarHtml +
      cleanCatalogBanner +
      "<div class=\"ps-section\">" +
        "<div class=\"ps-section-head\">" +
          "<div><div class=\"ps-section-title\">" + esc(tx("分组管理", "Groups")) + "</div><div class=\"ps-section-desc\">" + esc(tx("所有分组均可编辑、排序、显隐与删除（至少保留 1 个分组）", "Edit, reorder, hide, or delete groups (keep at least 1 group).")) + "</div></div>" +
          "<button type=\"button\" class=\"btn btn-sm btn-primary\" data-ps-action=\"new-group\">" + esc(tx("+ 新增分组", "+ Add Group")) + "</button>" +
        "</div>" +
        "<div class=\"ps-list\">" + groupListHtml + "</div>" +
      "</div>" +

      "<div class=\"ps-section\">" +
        "<div class=\"ps-section-head\">" +
          "<div><div class=\"ps-section-title\">" + esc(tx("我的卡片目录", "My Cards")) + "</div><div class=\"ps-section-desc\">" + esc(tx("平铺管理全部监控卡片与书签卡片，支持编辑、显隐、同分组排序与删除", "Manage all monitor cards and bookmarks: edit, show/hide, reorder within group, or delete.")) + "</div></div>" +
          "<div class=\"ps-row\">" +
            "<button type=\"button\" class=\"btn btn-sm btn-primary\" data-ps-action=\"new-bookmark\">" + esc(tx("+ 新增书签卡片", "+ Add Bookmark")) + "</button>" +
            (pc.isModuleEnabled("customMonitors") ? "<button type=\"button\" class=\"btn btn-sm\" data-ps-action=\"open-add-monitor\">" + esc(tx("+ 新增监控卡片", "+ Add Monitor")) + "</button>" : "") +
          "</div>" +
        "</div>" +
        "<div class=\"ps-seg\" role=\"tablist\" aria-label=\"" + esc(tx("卡片筛选", "Card filter")) + "\">" +
          [
            ["all", tx("全部", "All") + " (" + userRows.length + ")"],
            ["monitor", tx("监控卡片", "Monitor Cards") + " (" + userMons.length + ")"],
            ["bookmark", tx("书签卡片", "Bookmarks") + " (" + bookmarks.length + ")"],
            ["hidden", tx("已隐藏", "Hidden") + " (" + hiddenRows.length + ")"]
          ].map(function (it) {
            return "<button type=\"button\" class=\"ps-seg-btn" + (effectiveFilter === it[0] ? " active" : "") + "\" data-ps-card-filter=\"" + it[0] + "\" role=\"tab\" aria-selected=\"" + (effectiveFilter === it[0] ? "true" : "false") + "\">" + esc(it[1]) + "</button>";
          }).join("") +
        "</div>" +
        "<div class=\"ps-list\">" + cardListHtml + "</div>" +
        legacySectionHtml +
      "</div>" +
      collabSectionHtml
    );
  }

  function getBuiltinCommandsList() {
    if (typeof window !== "undefined" && window.__portalHooks && typeof window.__portalHooks.getBuiltinCommands === "function") {
      return window.__portalHooks.getBuiltinCommands();
    }
    return [];
  }

  function getOpsConsoleCfg(cfg) {
    const pc = getPC();
    if (cfg && cfg.opsConsole && typeof cfg.opsConsole === "object") return cfg.opsConsole;
    if (pc && typeof pc.normalizeOpsConsole === "function") return pc.normalizeOpsConsole(null);
    return { hideAllBuiltins: true, pinnedIds: [], hiddenBuiltinIds: [], builtinOverrides: {}, customCommands: [], categories: [{ id: "system", label: "系统维护", icon: "⚙️", order: 0, hidden: false }] };
  }

  function renderCommandsSubtab(cfg, rt) {
    const ops = getOpsConsoleCfg(cfg);
    const caps = (rt && rt.capabilities) || {};
    const hasActions = caps.actions !== false;
    const customShell = Boolean(caps.customShell);
    const cats = (Array.isArray(ops.categories) ? ops.categories.slice() : []).sort(function (a, b) { return (a.order || 0) - (b.order || 0); });
    const catMap = {};
    cats.forEach(function (c) { catMap[c.id] = c; });
    const pinnedSet = new Set(Array.isArray(ops.pinnedIds) ? ops.pinnedIds : []);
    const hiddenSet = new Set(Array.isArray(ops.hiddenBuiltinIds) ? ops.hiddenBuiltinIds : []);
    const overrides = (ops.builtinOverrides && typeof ops.builtinOverrides === "object") ? ops.builtinOverrides : {};
    const customCmds = Array.isArray(ops.customCommands) ? ops.customCommands : [];
    const builtins = getBuiltinCommandsList();
    const hasAnyOverride = hiddenSet.size > 0 || Object.keys(overrides).length > 0;

    const catRowsHtml = cats.map(function (c, idx) {
      const count = customCmds.filter(function (x) { return x.cat === c.id; }).length +
        (!ops.hideAllBuiltins && hasActions ? builtins.filter(function (b) {
          const ov = overrides[b.action];
          const effCat = (ov && ov.cat) ? ov.cat : (catMap[b.cat] ? b.cat : (b.cat === "watch" && catMap.health ? "health" : (b.cat === "remote" && catMap.system ? "system" : (cats[0] && cats[0].id))));
          return effCat === c.id && !hiddenSet.has(b.action);
        }).length : 0);
      return (
        "<div class=\"ps-list-item\">" +
          "<div class=\"ps-list-main\">" +
            "<div class=\"ps-list-title\">" + (c.icon ? esc(c.icon) + " " : "") + esc(localizeDef(c.label || c.id)) +
              "<span class=\"ps-tag\">" + esc(c.id) + "</span>" +
              "<span class=\"ps-tag\">" + esc(tx("{n} 条", "{n} items", { n: count })) + "</span>" +
              (c.hidden ? "<span class=\"ps-tag warn\">" + esc(tx("已隐藏", "Hidden")) + "</span>" : "") +
            "</div>" +
          "</div>" +
          "<div class=\"ps-list-actions\">" +
            "<button type=\"button\" class=\"btn btn-sm\" data-ps-ccat-move=\"" + esc(c.id) + ":-1\"" + (idx === 0 ? " disabled" : "") + " title=\"" + esc(tx("上移", "Move Up")) + "\">↑</button>" +
            "<button type=\"button\" class=\"btn btn-sm\" data-ps-ccat-move=\"" + esc(c.id) + ":1\"" + (idx === cats.length - 1 ? " disabled" : "") + " title=\"" + esc(tx("下移", "Move Down")) + "\">↓</button>" +
            "<button type=\"button\" class=\"btn btn-sm\" data-ps-ccat-toggle=\"" + esc(c.id) + "\">" + esc(c.hidden ? tx("显示", "Show") : tx("隐藏", "Hide")) + "</button>" +
            "<button type=\"button\" class=\"btn btn-sm btn-danger\" data-ps-ccat-del=\"" + esc(c.id) + "\"" + (cats.length <= 1 ? " disabled title=\"" + esc(tx("至少保留 1 个分类", "Keep at least 1 category")) + "\"" : "") + ">" + esc(i18nT("common.delete", null, "删除")) + "</button>" +
          "</div>" +
        "</div>"
      );
    }).join("");

    const allRows = [];
    customCmds.forEach(function (cmd) {
      allRows.push({
        id: cmd.id,
        title: cmd.title || cmd.id,
        desc: cmd.desc || "",
        cat: cmd.cat,
        kind: cmd.kind === "shell" ? "shell" : "http",
        preview: cmd.kind === "shell" ? (cmd.command || "") : ((cmd.method || "POST") + " " + (cmd.url || "")),
        isCustom: true,
        isPinned: pinnedSet.has(cmd.id),
        isHidden: false,
        hasOverride: false
      });
    });
    if (hasActions) {
      builtins.forEach(function (b) {
        const ov = overrides[b.action];
        const effCat = (ov && ov.cat) ? ov.cat : (catMap[b.cat] ? b.cat : (b.cat === "watch" && catMap.health ? "health" : (b.cat === "remote" && catMap.system ? "system" : (cats[0] && cats[0].id) || b.cat)));
        allRows.push({
          id: b.action,
          title: (ov && ov.title) || b.title,
          desc: (ov && ov.desc !== undefined) ? ov.desc : (b.desc || ""),
          cat: effCat,
          kind: "builtin",
          preview: b.cmd || b.action,
          isCustom: false,
          isPinned: pinnedSet.has(b.action),
          isHidden: Boolean(ops.hideAllBuiltins || hiddenSet.has(b.action)),
          individuallyHidden: hiddenSet.has(b.action),
          hasOverride: Boolean(ov && Object.keys(ov).length > 0)
        });
      });
    }

    const q = String(state.cmdSearch || "").trim().toLowerCase();
    const filteredRows = allRows.filter(function (r) {
      if (state.cmdFilter === "custom" && !r.isCustom) return false;
      if (state.cmdFilter === "builtin" && r.isCustom) return false;
      if (state.cmdFilter === "pinned" && !r.isPinned) return false;
      if (state.cmdFilter === "hidden" && !r.isHidden) return false;
      if (q) {
        const hay = [r.id, r.title, r.desc, r.preview, r.cat].join(" ").toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const cmdRowsHtml = filteredRows.length > 0 ? filteredRows.map(function (r) {
      const catObj = catMap[r.cat];
      const catLabel = catObj ? ((catObj.icon ? catObj.icon + " " : "") + localizeDef(catObj.label)) : r.cat;
      const kindTag = r.isCustom
        ? (r.kind === "http" ? "<span class=\"ps-tag ok\">HTTP</span>" : "<span class=\"ps-tag\">SHELL</span>")
        : "<span class=\"ps-tag\">" + esc(tx("预置", "Built-in")) + "</span>";
      return (
        "<div class=\"ps-list-item\">" +
          "<div class=\"ps-list-main\">" +
            "<div class=\"ps-list-title\">" + esc(r.title) +
              kindTag +
              "<span class=\"ps-tag\">" + esc(catLabel) + "</span>" +
              (r.isPinned ? "<span class=\"ps-tag ok\">" + esc(tx("★ 高频快捷", "★ Pinned")) + "</span>" : "") +
              (r.hasOverride ? "<span class=\"ps-tag\">" + esc(tx("已自定义", "Customized")) + "</span>" : "") +
              (r.isHidden ? "<span class=\"ps-tag warn\">" + esc(tx("已隐藏", "Hidden")) + "</span>" : "") +
            "</div>" +
            "<div class=\"ps-list-sub\">" + esc(r.preview) + (r.desc ? (" · " + esc(r.desc)) : "") + "</div>" +
          "</div>" +
          "<div class=\"ps-list-actions\">" +
            "<button type=\"button\" class=\"btn btn-sm\" data-ps-cmd-pin=\"" + esc(r.id) + "\" title=\"" + esc(r.isPinned ? tx("取消置顶", "Unpin") : tx("置顶到高频快捷", "Pin to quick actions")) + "\">" + (r.isPinned ? "★" : "☆") + "</button>" +
            "<button type=\"button\" class=\"btn btn-sm\" data-ps-cmd-edit=\"" + esc(r.id) + "\">" + esc(i18nT("common.edit", null, "编辑")) + "</button>" +
            (r.isCustom
              ? "<button type=\"button\" class=\"btn btn-sm btn-danger\" data-ps-cmd-del=\"" + esc(r.id) + "\">" + esc(i18nT("common.delete", null, "删除")) + "</button>"
              : ("<button type=\"button\" class=\"btn btn-sm\" data-ps-cmd-toggle-hide=\"" + esc(r.id) + "\">" + esc(r.individuallyHidden ? tx("恢复显示", "Show") : tx("隐藏", "Hide")) + "</button>" +
                 (r.hasOverride ? "<button type=\"button\" class=\"btn btn-sm\" data-ps-cmd-reset=\"" + esc(r.id) + "\">" + esc(tx("恢复默认", "Reset")) + "</button>" : ""))) +
          "</div>" +
        "</div>"
      );
    }).join("") : "<div class=\"ps-hint\">" + esc(tx("当前筛选条件下暂无指令，点击「+ 新增指令」添加 HTTP Webhook 或本机 Shell 指令。", "No commands match the current filter. Click + Add Command to add an HTTP webhook or shell command.")) + "</div>";

    return (
      (!customShell ? "<div class=\"ps-alert-warn\">" + tx("⚠️ 当前部署未开启本机 Shell 自定义指令（<code>capabilities.customShell = false</code>），但 HTTP Webhook / API 指令始终可用。如需开启 Shell 指令，请启用门户鉴权或设置 <code>PORTAL_ALLOW_CUSTOM_SHELL=1</code>。", "⚠️ Custom local shell commands are disabled (<code>capabilities.customShell = false</code>), while HTTP Webhook / API commands remain available. Enable portal auth or set <code>PORTAL_ALLOW_CUSTOM_SHELL=1</code> to allow shell commands.") + "</div>" : "") +
      "<div class=\"ps-section\">" +
        "<div class=\"ps-section-head\">" +
          "<div><div class=\"ps-section-title\">" + esc(tx("控制台指令分组", "Console Categories")) + "</div><div class=\"ps-section-desc\">" + esc(tx("自由增删、重命名、改图标、排序与隐藏分组（至少保留 1 个分类）", "Create, rename, reorder, or hide command categories (keep at least 1).")) + "</div></div>" +
          "<button type=\"button\" class=\"btn btn-sm btn-primary\" data-ps-action=\"open-console-cats\">" + esc(tx("📁 管理分组", "📁 Manage Categories")) + "</button>" +
        "</div>" +
        "<div class=\"ps-list\">" + catRowsHtml + "</div>" +
      "</div>" +
      "<div class=\"ps-section\">" +
        "<div class=\"ps-section-head\">" +
          "<div><div class=\"ps-section-title\">" + esc(tx("指令目录与预置控制", "Commands & Built-ins")) + "</div><div class=\"ps-section-desc\">" + esc(tx("管理全部自定义 HTTP/Shell 指令与预置运维指令，支持高频快捷置顶", "Manage custom HTTP/Shell commands and built-in actions, including pinned shortcuts.")) + "</div></div>" +
          "<div class=\"ps-row\">" +
            "<button type=\"button\" class=\"btn btn-sm btn-primary\" data-ps-action=\"new-command\">" + esc(tx("+ 新增指令", "+ Add Command")) + "</button>" +
            (hasActions && hasAnyOverride ? "<button type=\"button\" class=\"btn btn-sm\" data-ps-action=\"reset-all-cmd-overrides\">" + esc(tx("↺ 重置预置覆盖", "↺ Reset Overrides")) + "</button>" : "") +
          "</div>" +
        "</div>" +
        "<div class=\"ps-switch-row\" style=\"margin-bottom:10px\">" +
          "<div><div class=\"ps-switch-title\">" + esc(tx("隐藏全部预置指令", "Hide All Built-in Commands")) + "</div><div class=\"ps-switch-desc\">" + esc(hasActions ? tx("开启后控制台仅展示你自定义的指令，隐藏全部内置运维脚本", "Show only your custom commands and hide built-in host scripts.") : tx("当前为独立/精简模式，未加载宿主机内置运维脚本，仅自定义指令可用", "Standalone mode: built-in host scripts are not loaded; only custom commands are available.")) + "</div></div>" +
          "<label class=\"ps-switch\"><input type=\"checkbox\" data-ps-hide-all-builtins-cmd=\"1\"" + (ops.hideAllBuiltins ? " checked" : "") + "><span class=\"ps-slider\"></span></label>" +
        "</div>" +
        "<div class=\"ps-row-between\" style=\"gap:8px;flex-wrap:wrap;margin-bottom:10px\">" +
          "<div class=\"ps-seg\">" +
            [["all", tx("全部", "All") + " (" + allRows.length + ")"], ["custom", tx("自定义", "Custom") + " (" + customCmds.length + ")"], ["pinned", tx("★ 高频", "★ Pinned") + " (" + allRows.filter(function (x) { return x.isPinned; }).length + ")"], ["builtin", tx("预置", "Built-in") + " (" + (hasActions ? builtins.length : 0) + ")"], ["hidden", tx("已隐藏", "Hidden")]].map(function (it) {
              return "<button type=\"button\" class=\"ps-seg-btn" + (state.cmdFilter === it[0] ? " active" : "") + "\" data-ps-cmd-filter=\"" + it[0] + "\">" + esc(it[1]) + "</button>";
            }).join("") +
          "</div>" +
          "<input id=\"ps-cmd-search\" class=\"ps-input\" style=\"max-width:220px\" value=\"" + esc(state.cmdSearch) + "\" placeholder=\"" + esc(tx("搜索指令名 / 命令 / 分组…", "Search name / command / category…")) + "\">" +
        "</div>" +
        "<div class=\"ps-list\">" + cmdRowsHtml + "</div>" +
      "</div>"
    );
  }

  // ==========================================================================
  // Tab 4: External Integrations & Onboarding Guides
  // ==========================================================================
  function statusBadgeHtml(entry, fallbackEnabled) {
    const st = (entry && entry.status) || (fallbackEnabled ? "warn" : "disabled");
    const labelMap = {
      ok: tx("● 已连通", "● Connected"),
      warn: tx("▲ 需关注", "▲ Attention"),
      error: tx("✕ 不可达", "✕ Unreachable"),
      disabled: tx("○ 未启用", "○ Disabled")
    };
    const cls = ["ok", "warn", "error", "disabled"].includes(st) ? st : "disabled";
    return "<span class=\"ps-status-pill " + cls + "\">" + esc((entry && entry.summary) || labelMap[cls] || tx("未检测", "Unchecked")) + "</span>";
  }

  function renderIntegrationFeedback(key) {
    const res = state.integrationTestResults[key];
    if (!res) return "";
    const cls = ["ok", "warn", "error"].includes(res.status) ? res.status : "";
    const sampleTxt = (res.sample && typeof res.sample === "object") ? ("<div class=\"ps-list-meta\" style=\"margin-top:4px\">" + esc(tx("样本：", "Sample: ")) + esc(JSON.stringify(res.sample).slice(0, 220)) + "</div>") : "";
    return (
      "<div class=\"ps-int-feedback " + cls + "\">" +
        "<div><strong>" + esc(res.summary || (res.reachable ? tx("连通正常", "Connected") : tx("检测结果", "Check Result"))) + "</strong></div>" +
        (res.detail ? "<div class=\"ps-list-meta\">" + esc(res.detail) + "</div>" : "") +
        sampleTxt +
      "</div>"
    );
  }

  function renderIntegrationsTab() {
    const pc = getPC();
    const rt = pc.getRuntime();
    if (!state.integrationsDraft) initIntegrationsDraft();
    const d = state.integrationsDraft;
    const st = state.integrationsStatus;
    const env = (st && st.env) || {};

    const capLabels = [
      ["beszel", "Beszel"],
      ["docker", "Docker"],
      ["backup", i18nT("backup.shortTitle", null, "3-2-1 备份")],
      ["tailscale", "Tailscale"],
      ["tasks", i18nT("nav.tasks", null, "计划任务")]
    ];
    const envPillsHtml = capLabels.map(function (pair) {
      const item = env[pair[0]];
      const s = item && item.status ? item.status : "disabled";
      const cls = ["ok", "warn", "error", "disabled"].includes(s) ? s : "disabled";
      const tip = item ? ((item.summary || "") + (item.detail ? " · " + item.detail : "")) : "点击「检测当前环境」获取状态";
      return "<span class=\"ps-status-pill " + cls + "\" title=\"" + esc(tip) + "\">" + esc(pair[1]) + "：" + esc((item && item.summary) || (st ? "未启用" : "待检测")) + "</span>";
    }).join("");

    const platformVal = (st && st.platform) || "未检测";
    const authModeVal = (st && st.authMode) || (rt && rt.authMode) || "none";
    const standaloneVal = st ? Boolean(st.standalone) : Boolean(rt && rt.standalone);
    const originsCount = (st && Array.isArray(st.allowedOrigins)) ? st.allowedOrigins.length : 0;
    const yamlCount = (st && Number.isFinite(Number(st.dockerLimitsYamlCount))) ? Number(st.dockerLimitsYamlCount) : null;

    const limitListHtml = d.docker.limits.length ? d.docker.limits.map(function (r, idx) {
      return (
        "<div class=\"ps-list-item\">" +
          "<div class=\"ps-list-main\">" +
            "<div class=\"ps-list-title\"><code>" + esc(r.name) + "</code>" +
              "<span class=\"ps-tag\">" + (r.matchType === "regex" ? "正则" : "精确") + "</span>" +
              "<span class=\"ps-tag ok\">内存 " + esc(r.memory) + "</span>" +
              (r.memswap ? "<span class=\"ps-tag\">Swap " + esc(r.memswap) + "</span>" : "") +
              (r.cpus ? "<span class=\"ps-tag\">CPU " + esc(r.cpus) + "</span>" : "") +
              (r.enabled === false ? "<span class=\"ps-tag warn\">已停用</span>" : "") +
            "</div>" +
          "</div>" +
          "<div class=\"ps-list-actions\">" +
            "<button type=\"button\" class=\"btn btn-sm\" data-ps-lim-toggle=\"" + idx + "\">" + (r.enabled !== false ? "停用" : "启用") + "</button>" +
            "<button type=\"button\" class=\"btn btn-sm\" data-ps-lim-edit=\"" + idx + "\">编辑</button>" +
            "<button type=\"button\" class=\"btn btn-sm btn-danger\" data-ps-lim-del=\"" + idx + "\">删除</button>" +
          "</div>" +
        "</div>"
      );
    }).join("") : "<div class=\"ps-hint\">尚未配置可视化限额规则，可点击「+ 新增限额规则」或「📥 从 docker-limits.yaml 导入规则」。</div>";

    const btListHtml = d.backup.targets.length ? d.backup.targets.map(function (bt, idx) {
      return (
        "<div class=\"ps-list-item\">" +
          "<div class=\"ps-list-main\">" +
            "<div class=\"ps-list-title\">" + esc(bt.label || bt.key) +
              "<span class=\"ps-tag\">key: " + esc(bt.key) + "</span>" +
              "<span class=\"ps-tag\">阈值 " + esc(bt.warnHours) + "h</span>" +
              (bt.enabled === false ? "<span class=\"ps-tag warn\">已停用</span>" : "<span class=\"ps-tag ok\">监控中</span>") +
            "</div>" +
          "</div>" +
          "<div class=\"ps-list-actions\">" +
            "<button type=\"button\" class=\"btn btn-sm\" data-ps-bt-toggle=\"" + idx + "\">" + (bt.enabled !== false ? "停用" : "启用") + "</button>" +
            "<button type=\"button\" class=\"btn btn-sm\" data-ps-bt-edit=\"" + idx + "\">编辑</button>" +
            "<button type=\"button\" class=\"btn btn-sm btn-danger\" data-ps-bt-del=\"" + idx + "\">删除</button>" +
          "</div>" +
        "</div>"
      );
    }).join("") : "<div class=\"ps-hint\">尚未添加备份监控项（支持对接任意 Restic / Borg / Kopia / NAS 脚本生成的 JSON 状态）。</div>";

    const prefixChipsHtml = d.tasks.prefixes.length ? d.tasks.prefixes.map(function (pfx, idx) {
      return "<span class=\"ps-chip\">" + esc(pfx) + "<button type=\"button\" class=\"ps-chip-del\" data-ps-task-pfx-del=\"" + idx + "\" aria-label=\"移除前缀\">×</button></span>";
    }).join("") : "<span class=\"ps-hint\">未设置任务前缀（不会拉取任何计划任务）</span>";

    const isNonWindows = Boolean(st && st.platform && st.platform !== "win32");

    return (
      "<div class=\"ps-env-bar\">" +
        "<div class=\"ps-row-between\">" +
          "<div><div class=\"ps-section-title\">" + esc(tx("🔍 运行环境与外部能力自检", "🔍 Runtime & Integration Diagnostics")) + "</div><div class=\"ps-section-desc\">" + esc(tx("所有外部工具均为可选插件：没装可直接保持关闭，装了可在此自定义地址并测试连通", "All external integrations are optional — keep them off or configure endpoints and test connectivity here.")) + "</div></div>" +
          "<div class=\"ps-row\">" +
            "<button type=\"button\" class=\"btn btn-sm\" data-ps-action=\"check-integrations-env\"" + (state.integrationsStatusLoading ? " disabled" : "") + ">" + esc(state.integrationsStatusLoading ? tx("检测中...", "Checking...") : tx("🔍 检测当前环境", "🔍 Check Environment")) + "</button>" +
            "<button type=\"button\" class=\"btn btn-sm btn-primary\" data-ps-action=\"save-integrations\">" + esc(tx("💾 保存集成配置", "💾 Save Integrations")) + "</button>" +
          "</div>" +
        "</div>" +
        "<div class=\"ps-env-meta\">" +
          "<span class=\"ps-env-chip\">" + esc(tx("系统：", "OS: ")) + esc(platformVal) + "</span>" +
          "<span class=\"ps-env-chip\">" + esc(tx("鉴权模式：", "Auth: ")) + esc(authModeVal) + "</span>" +
          "<span class=\"ps-env-chip\">" + esc(tx("部署形态：", "Mode: ")) + esc(standaloneVal ? tx("独立版 (Standalone)", "Standalone") : tx("集成执行器", "Integrated")) + "</span>" +
          (st && st.ownerLoginsCount !== undefined ? "<span class=\"ps-env-chip\">" + esc(tx("Owner 账号：", "Owners: ")) + esc(st.ownerLoginsCount) + "</span>" : "") +
          (st ? "<span class=\"ps-env-chip\">" + esc(tx("允许 Origin：", "Origins: ")) + esc(originsCount || tx("默认同源", "Same-origin")) + "</span>" : "") +
          (yamlCount !== null ? "<span class=\"ps-env-chip\">" + esc(tx("YAML 限额规则：", "YAML Limits: ")) + esc(yamlCount) + "</span>" : "") +
        "</div>" +
        "<div class=\"ps-env-pills\">" + envPillsHtml + "</div>" +
        (state.integrationsStatusError ? "<div class=\"ps-err-box\">" + esc(state.integrationsStatusError) + "</div>" : "") +
      "</div>" +

      // Card 1: Beszel
      "<div class=\"ps-int-card\">" +
        "<div class=\"ps-int-head\">" +
          "<div class=\"ps-int-title-wrap\">" +
            "<div class=\"ps-int-title-row\">" + esc(tx("📊 Beszel 主机监控 ", "📊 Beszel Host Monitor ")) + statusBadgeHtml(state.integrationTestResults.beszel || env.beszel, d.beszel.enabled) + "</div>" +
            "<div class=\"ps-section-desc\">" + esc(tx("可选：对接已有 Beszel Hub 展示扩展主机曲线与硬件细节", "Optional: Connect an existing Beszel Hub for extended host charts and hardware details.")) + "</div>" +
          "</div>" +
          "<div class=\"ps-row\">" +
            "<label class=\"ps-check\"><input type=\"checkbox\" data-ps-int-toggle=\"beszel.enabled\"" + (d.beszel.enabled ? " checked" : "") + ">" + esc(tx("启用", "Enable")) + "</label>" +
            "<button type=\"button\" class=\"btn btn-sm\" data-ps-int-test=\"beszel\"" + (state.integrationTesting.beszel ? " disabled" : "") + ">" + esc(state.integrationTesting.beszel ? tx("测试中...", "Testing...") : tx("⚡ 测试连通", "⚡ Test")) + "</button>" +
          "</div>" +
        "</div>" +
        "<div class=\"ps-form-grid\">" +
          "<div class=\"ps-field span-2\"><label class=\"ps-label\">Beszel 地址（支持相对反代路径或 http(s)://）</label><input id=\"ps-int-beszel-url\" class=\"ps-input\" data-ps-int-field=\"beszel.url\" value=\"" + esc(d.beszel.url || "") + "\" placeholder=\"如 http://192.168.1.50:8090 或 /monitor\"></div>" +
        "</div>" +
        renderIntegrationFeedback("beszel") +
        "<details class=\"ps-guide\"><summary>📖 如何接入（没装也能用）</summary><div class=\"ps-guide-body\">" +
          "<div><strong>没装 Beszel 也能用：</strong>门户内置了轻量「本机 + SSH 主机遥测」，无需安装任何 Beszel Agent/Hub，直接在「🔔 遥测与统一通知」开启即可查看实时 CPU/内存/磁盘/网络波形。</div>" +
          "<div><strong>已有 Beszel 怎么接：</strong>在上方开启并填入 Beszel 地址（如 <code>http://192.168.1.50:8090</code> 或同源反代路径 <code>/monitor</code>），点击「测试连通」验证即可；关闭时门户完全不发起任何 Beszel 请求。</div>" +
        "</div></details>" +
      "</div>" +

      // Card 2: Docker & Auto-Limits
      "<div class=\"ps-int-card\">" +
        "<div class=\"ps-int-head\">" +
          "<div class=\"ps-int-title-wrap\">" +
            "<div class=\"ps-int-title-row\">" + esc(tx("🐳 Docker 容器与自动限额 ", "🐳 Docker & Auto-Limits ")) + statusBadgeHtml(state.integrationTestResults.docker || env.docker, d.docker.enabled) + "</div>" +
            "<div class=\"ps-section-desc\">" + esc(tx("监控容器状态、直达 Dozzle 日志，并可视化管理容器内存/CPU 自动限额规则", "Inspect containers, jump to Dozzle logs, and manage container memory/CPU limits.")) + "</div>" +
          "</div>" +
          "<div class=\"ps-row\">" +
            "<label class=\"ps-check\"><input type=\"checkbox\" data-ps-int-toggle=\"docker.enabled\"" + (d.docker.enabled ? " checked" : "") + ">" + esc(tx("启用", "Enable")) + "</label>" +
            "<button type=\"button\" class=\"btn btn-sm\" data-ps-int-test=\"docker\"" + (state.integrationTesting.docker ? " disabled" : "") + ">" + esc(state.integrationTesting.docker ? tx("测试中...", "Testing...") : tx("⚡ 测试连通", "⚡ Test")) + "</button>" +
          "</div>" +
        "</div>" +
        "<div class=\"ps-form-grid\">" +
          "<div class=\"ps-field\"><label class=\"ps-label\">Docker 只读 API URL</label><input id=\"ps-int-docker-api\" class=\"ps-input\" data-ps-int-field=\"docker.apiUrl\" value=\"" + esc(d.docker.apiUrl || "") + "\" placeholder=\"http://127.0.0.1:23750\"></div>" +
          "<div class=\"ps-field\"><label class=\"ps-label\">Dozzle 日志地址（可选）</label><input id=\"ps-int-docker-dozzle\" class=\"ps-input\" data-ps-int-field=\"docker.dozzleUrl\" value=\"" + esc(d.docker.dozzleUrl || "") + "\" placeholder=\"如 /logs 或 http://192.168.1.50:8080\"></div>" +
        "</div>" +
        renderIntegrationFeedback("docker") +
        "<div class=\"ps-int-subsection\">" +
          "<div class=\"ps-section-head\">" +
            "<div><div class=\"ps-section-title\">Docker 自动限额规则管理器（" + d.docker.limits.length + " 条）</div><div class=\"ps-section-desc\">无需手写 YAML，可直接在页面增删改容器内存 / Swap / CPU 上限规则</div></div>" +
            "<div class=\"ps-row\">" +
              "<button type=\"button\" class=\"btn btn-sm\" data-ps-action=\"import-docker-yaml\">📥 从 docker-limits.yaml 导入规则</button>" +
              "<button type=\"button\" class=\"btn btn-sm btn-primary\" data-ps-action=\"new-docker-limit\">+ 新增限额规则</button>" +
            "</div>" +
          "</div>" +
          "<div class=\"ps-form-grid\">" +
            "<div class=\"ps-field\"><label class=\"ps-label\">限额生效模式</label><select id=\"ps-int-docker-lmode\" class=\"ps-select\" data-ps-int-select=\"docker.limitsMode\">" +
              "<option value=\"auto\"" + (d.docker.limitsMode === "auto" ? " selected" : "") + ">自动合并（下方规则优先 + YAML 兜底）</option>" +
              "<option value=\"config\"" + (d.docker.limitsMode === "config" ? " selected" : "") + ">仅用下方可视化规则</option>" +
              "<option value=\"file\"" + (d.docker.limitsMode === "file" ? " selected" : "") + ">仅用外部 YAML 文件</option>" +
              "<option value=\"disabled\"" + (d.docker.limitsMode === "disabled" ? " selected" : "") + ">关闭限额管理</option>" +
            "</select></div>" +
            "<div class=\"ps-field\"><label class=\"ps-label\">外部 YAML 路径（可选，留空用默认路径）</label><input id=\"ps-int-docker-lfile\" class=\"ps-input\" data-ps-int-field=\"docker.limitsFile\" value=\"" + esc(d.docker.limitsFile || "") + "\" placeholder=\"留空回退仓库默认 docker-limits.yaml\"></div>" +
          "</div>" +
          "<div class=\"ps-list\">" + limitListHtml + "</div>" +
        "</div>" +
        "<details class=\"ps-guide\"><summary>📖 如何接入（没装也能用）</summary><div class=\"ps-guide-body\">" +
          "<div><strong>没装 Docker 也能用：</strong>关闭此开关即可，不影响书签导航、HTTP/TCP 监控与告警通知。</div>" +
          "<div><strong>安全接入 Docker 只读代理：</strong>请勿把 Docker Socket 直接暴露到公网！推荐在同机运行 <code>tecnativa/docker-socket-proxy</code>（仅开启 <code>CONTAINERS=1</code>）或仓库附带的 <code>Caddyfile.docker-ro</code>，监听 <code>127.0.0.1:23750</code> 后填入上方地址。</div>" +
        "</div></details>" +
      "</div>" +

      // Card 3: 3-2-1 Backup Monitoring
      "<div class=\"ps-int-card\">" +
        "<div class=\"ps-int-head\">" +
          "<div class=\"ps-int-title-wrap\">" +
            "<div class=\"ps-int-title-row\">" + esc(tx("🛡 3-2-1 备份监控 ", "🛡 3-2-1 Backup Monitor ")) + statusBadgeHtml(state.integrationTestResults.backup || env.backup, d.backup.enabled) + "</div>" +
            "<div class=\"ps-section-desc\">" + esc(tx("通用备份新鲜度监控：支持本地 JSON 文件或 HTTP JSON 接口", "Generic backup freshness monitoring via local JSON file or HTTP JSON endpoint.")) + "</div>" +
          "</div>" +
          "<div class=\"ps-row\">" +
            "<label class=\"ps-check\"><input type=\"checkbox\" data-ps-int-toggle=\"backup.enabled\"" + (d.backup.enabled ? " checked" : "") + ">" + esc(tx("启用", "Enable")) + "</label>" +
            "<button type=\"button\" class=\"btn btn-sm\" data-ps-int-test=\"backup\"" + (state.integrationTesting.backup ? " disabled" : "") + ">" + esc(state.integrationTesting.backup ? tx("读取中...", "Reading...") : tx("🔍 测试读取", "🔍 Test Read")) + "</button>" +
          "</div>" +
        "</div>" +
        "<div class=\"ps-form-grid\">" +
          "<div class=\"ps-field\"><label class=\"ps-label\">" + esc(tx("数据源模式", "Data Source Mode")) + "</label><select id=\"ps-int-backup-mode\" class=\"ps-select\" data-ps-int-select=\"backup.mode\">" +
            "<option value=\"disabled\"" + (d.backup.mode === "disabled" ? " selected" : "") + ">" + esc(tx("关闭（不读取备份状态）", "Disabled")) + "</option>" +
            "<option value=\"file\"" + (d.backup.mode === "file" ? " selected" : "") + ">" + esc(tx("本地 JSON 文件", "Local JSON File")) + "</option>" +
            "<option value=\"url\"" + (d.backup.mode === "url" ? " selected" : "") + ">" + esc(tx("HTTP(S) JSON 接口", "HTTP(S) JSON Endpoint")) + "</option>" +
          "</select></div>" +
          "<div class=\"ps-field\"><label class=\"ps-label\">" + esc(tx("全局过期告警阈值（小时，1–720）", "Global Max Age Threshold (hours, 1–720)")) + "</label><input id=\"ps-int-backup-maxage\" class=\"ps-input\" type=\"number\" min=\"1\" max=\"720\" data-ps-int-num=\"backup.maxAgeHours\" value=\"" + esc(d.backup.maxAgeHours || 26) + "\"></div>" +
          (d.backup.mode === "file" ? "<div class=\"ps-field span-2\"><label class=\"ps-label\">" + esc(tx("本地 JSON 文件路径（留空回退默认 health-summary.json）", "Local JSON File Path")) + "</label><input id=\"ps-int-backup-file\" class=\"ps-input\" data-ps-int-field=\"backup.summaryFilePath\" value=\"" + esc(d.backup.summaryFilePath || "") + "\" placeholder=\"" + esc(tx("如 /var/lib/portal/backup-status.json", "e.g. /var/lib/portal/backup-status.json")) + "\"></div>" : "") +
          (d.backup.mode === "url" ? "<div class=\"ps-field span-2\"><label class=\"ps-label\">" + esc(tx("HTTP(S) JSON 状态地址", "HTTP(S) JSON Status URL")) + "</label><input id=\"ps-int-backup-url\" class=\"ps-input\" data-ps-int-field=\"backup.statusUrl\" value=\"" + esc(d.backup.statusUrl || "") + "\" placeholder=\"https://nas.example.com/backup-status.json\"></div>" : "") +
        "</div>" +
        renderIntegrationFeedback("backup") +
        "<div class=\"ps-int-subsection\">" +
          "<div class=\"ps-section-head\">" +
            "<div><div class=\"ps-section-title\">" + esc(tx("自定义备份监控项（{n} / 20）", "Custom Backup Targets ({n} / 20)", { n: d.backup.targets.length })) + "</div><div class=\"ps-section-desc\">" + esc(tx("配置要在首页 Hero 展示的备份条目及其对应的 JSON 键名", "Configure backup targets displayed on the Hero dashboard card.")) + "</div></div>" +
            "<button type=\"button\" class=\"btn btn-sm btn-primary\" data-ps-action=\"new-backup-target\">" + esc(tx("+ 新增备份项", "+ Add Target")) + "</button>" +
          "</div>" +
          "<div class=\"ps-list\">" + btListHtml + "</div>" +
        "</div>" +
        "<details class=\"ps-guide\"><summary>📖 如何接入（10 行通用 JSON 模板，适配 Restic / Borg / Kopia / NAS 脚本）</summary><div class=\"ps-guide-body\">" +
          "<div><strong>没配置 3-2-1 备份也能用：</strong>将数据源模式保持为「关闭」即可，首页不会显示备份卡片也不会报错。</div>" +
          "<div><strong>任意备份脚本快速接入：</strong>在你的 Restic / Borg / Kopia / rclone 定时任务结束时，写入下面这份 10 行标准 JSON 到本地文件或内部 HTTP 接口，即可自动计算新鲜度并高亮过期项：</div>" +
          "<div class=\"ps-row-between\"><span class=\"ps-hint\">支持 <code>updatedAt</code>（ISO 时间）或 <code>ageHours</code>（距今小时数）</span><button type=\"button\" class=\"btn btn-sm\" data-ps-action=\"copy-backup-json-tpl\">📋 复制模板</button></div>" +
          "<pre class=\"ps-code-block\">" + esc(BACKUP_JSON_TEMPLATE) + "</pre>" +
        "</div></details>" +
      "</div>" +

      // Card 4: Tailscale & Auth
      "<div class=\"ps-int-card\">" +
        "<div class=\"ps-int-head\">" +
          "<div class=\"ps-int-title-wrap\">" +
            "<div class=\"ps-int-title-row\">" + esc(tx("🔐 Tailscale 与访问鉴权 ", "🔐 Tailscale & Access Auth ")) + statusBadgeHtml(state.integrationTestResults.tailscale || env.tailscale, Boolean(d.tailscale.tailnetName)) + "</div>" +
            "<div class=\"ps-section-desc\">" + esc(tx("Tailscale 仅为可选鉴权与组网方案；局域网、反代 Header 与 Cloudflare Access 均原生支持", "Optional overlay & auth; LAN, reverse-proxy headers, and Cloudflare Access work natively.")) + "</div>" +
          "</div>" +
          "<div class=\"ps-row\">" +
            "<button type=\"button\" class=\"btn btn-sm\" data-ps-int-test=\"tailscale\"" + (state.integrationTesting.tailscale ? " disabled" : "") + ">" + esc(state.integrationTesting.tailscale ? tx("检测中...", "Checking...") : tx("⚡ 测试连通", "⚡ Test")) + "</button>" +
          "</div>" +
        "</div>" +
        "<div class=\"ps-env-meta\">" +
          "<span class=\"ps-env-chip\">本机 Tailscale CLI：" + esc((env.tailscale && env.tailscale.reachable) ? "已检测到" : (st ? "未检测到" : "待检测")) + "</span>" +
          "<span class=\"ps-env-chip\">当前鉴权：" + esc(authModeVal) + "</span>" +
          "<span class=\"ps-env-chip\">Origin 策略：" + esc((st && Array.isArray(st.allowedOrigins) && st.allowedOrigins.length) ? st.allowedOrigins.join(", ") : "默认同源") + "</span>" +
        "</div>" +
        "<div class=\"ps-form-grid\">" +
          "<div class=\"ps-field span-2\"><label class=\"ps-label\">Tailnet 域名（可选，未用 Tailscale 请留空）</label><input id=\"ps-int-ts-name\" class=\"ps-input\" data-ps-int-field=\"tailscale.tailnetName\" value=\"" + esc(d.tailscale.tailnetName || "") + "\" placeholder=\"如 my-tailnet.ts.net\"></div>" +
        "</div>" +
        renderIntegrationFeedback("tailscale") +
        "<details class=\"ps-guide\"><summary>📖 没装 Tailscale 怎么用（局域网 / 反代 Header / Cloudflare Access / Authentik）</summary><div class=\"ps-guide-body\">" +
          "<ul>" +
            "<li><strong>家庭局域网 / 本机使用：</strong>设置 <code>PORTAL_AUTH_MODE=none</code>（或 <code>loopback</code> 仅允许本机写配置），无需任何外网或 VPN。</li>" +
            "<li><strong>Nginx / Caddy / Traefik + Authentik / Authelia：</strong>设置 <code>PORTAL_AUTH_MODE=header</code>，由反代认证后注入 <code>Remote-User</code> 请求头。</li>" +
            "<li><strong>Cloudflare Access (Zero Trust)：</strong>同样使用 <code>PORTAL_AUTH_MODE=header</code> 并配合 Cloudflare 透传用户邮箱头。</li>" +
            "<li><strong>Tailscale Serve：</strong>设置 <code>PORTAL_AUTH_MODE=tailscale</code> 与 <code>PORTAL_OWNER_LOGINS</code>，自动基于 <code>Tailscale-User-Login</code> 鉴权。</li>" +
          "</ul>" +
        "</div></details>" +
      "</div>" +

      // Card 5: Scheduled Tasks
      "<div class=\"ps-int-card\">" +
        "<div class=\"ps-int-head\">" +
          "<div class=\"ps-int-title-wrap\">" +
            "<div class=\"ps-int-title-row\">" + esc(tx("🗓 Windows 计划任务 ", "🗓 Windows Scheduled Tasks ")) + statusBadgeHtml(state.integrationTestResults.tasks || env.tasks, d.tasks.enabled) + "</div>" +
            "<div class=\"ps-section-desc\">" + esc(tx("可选运维扩展：按任务名前缀查看 Windows Task Scheduler 定时任务状态（非 Windows 主机直接保持关闭）", "Optional: Monitor Windows Task Scheduler tasks by prefix (keep disabled on non-Windows hosts).")) + "</div>" +
          "</div>" +
          "<div class=\"ps-row\">" +
            "<label class=\"ps-check\"><input type=\"checkbox\" data-ps-int-toggle=\"tasks.enabled\"" + (d.tasks.enabled ? " checked" : "") + ">" + esc(tx("启用", "Enable")) + "</label>" +
            "<button type=\"button\" class=\"btn btn-sm\" data-ps-int-test=\"tasks\"" + (state.integrationTesting.tasks ? " disabled" : "") + ">" + esc(state.integrationTesting.tasks ? tx("测试中...", "Testing...") : tx("⚡ 测试", "⚡ Test")) + "</button>" +
          "</div>" +
        "</div>" +
        (isNonWindows ? "<div class=\"ps-hint\">ℹ️ 检测到当前服务器为 " + esc(st.platform) + "（非 Windows），Windows 计划任务监控自动不可用，保持关闭即可。</div>" : "") +
        "<div class=\"ps-field\"><label class=\"ps-label\">监听任务名前缀（最多 20 项，仅字母/数字/下划线/短横线）</label>" +
          "<div class=\"ps-chip-list\">" + prefixChipsHtml + "</div>" +
          "<div class=\"ps-row\" style=\"margin-top:6px\"><input id=\"ps-int-task-prefix-input\" class=\"ps-input\" style=\"flex:1\" placeholder=\"输入前缀如 Backup 或 Homelab\"><button type=\"button\" class=\"btn btn-sm\" data-ps-action=\"add-task-prefix\">+ 添加</button></div>" +
        "</div>" +
        renderIntegrationFeedback("tasks") +
        "<details class=\"ps-guide\"><summary>📖 如何接入（没装也能用）</summary><div class=\"ps-guide-body\">" +
          "<div><strong>计划任务：</strong>仅用于查看 Windows Task Scheduler 中指定前缀的定时任务状态；Linux / macOS / Docker 容器部署时请保持关闭。</div>" +
        "</div></details>" +
      "</div>" +

      "<div class=\"ps-preview-bar\">" +
        "<span class=\"ps-hint\">" + (state.integrationsDirty ? "✨ 有未保存的集成修改，点击右侧保存生效" : "所有外部集成均可随时单独启停并实时测试连通性") + "</span>" +
        "<div class=\"ps-row\">" +
          (state.integrationsDirty ? "<button type=\"button\" class=\"btn btn-sm\" data-ps-action=\"revert-integrations\">" + esc(tx("放弃修改", "Discard")) + "</button>" : "") +
          "<button type=\"button\" class=\"btn btn-sm btn-primary\" data-ps-action=\"save-integrations\">" + esc(tx("💾 保存全部集成配置", "💾 Save All Integrations")) + "</button>" +
        "</div>" +
      "</div>"
    );
  }

  // ==========================================================================
  // Tab 5: Host Telemetry & Unified Notification Channels
  // ==========================================================================
  function renderMonitorTab() {
    const pc = getPC();
    const rt = pc.getRuntime();
    if (!state.telemetryDraft) initTelemetryDraft();
    const tel = state.telemetryDraft;

    const hostsHtml = (tel.hosts || []).length ? tel.hosts.map(function (h, idx) {
      const connSummary = formatHostConnectionSummary(h);
      return (
        "<div class=\"ps-list-item\">" +
          "<div class=\"ps-list-main\">" +
            "<div class=\"ps-list-title\">" + esc(h.label || h.id) +
              "<span class=\"ps-tag\">" + esc(h.type === "ssh" ? tx("远端 SSH", "Remote SSH") : tx("本机 local", "Local")) + "</span>" +
              (h.enabled !== false ? "<span class=\"ps-tag ok\">" + esc(i18nT("common.enabled", null, "已启用")) + "</span>" : "<span class=\"ps-tag warn\">" + esc(i18nT("common.disabled", null, "已停用")) + "</span>") +
            "</div>" +
            "<div class=\"ps-list-meta\">ID: " + esc(h.id) + " · " + esc(connSummary) + " · GPU: " + esc(formatHostGpuLabel(h.gpu)) + "</div>" +
          "</div>" +
          "<div class=\"ps-list-actions\">" +
            "<button type=\"button\" class=\"btn btn-sm\" data-ps-host-toggle=\"" + idx + "\">" + esc(h.enabled !== false ? tx("停用", "Disable") : tx("启用", "Enable")) + "</button>" +
            "<button type=\"button\" class=\"btn btn-sm\" data-ps-host-edit=\"" + idx + "\">" + esc(i18nT("common.edit", null, "编辑")) + "</button>" +
            "<button type=\"button\" class=\"btn btn-sm btn-danger\" data-ps-host-del=\"" + idx + "\">" + esc(i18nT("common.delete", null, "删除")) + "</button>" +
          "</div>" +
        "</div>"
      );
    }).join("") : "<div class=\"ps-hint\">" + esc(tx("当前未配置自定义主机列表（将使用服务端默认主机探测）。", "No custom hosts configured (using server default host probe).")) + "</div>";

    // Channels section
    const chItemsHtml = state.channels.map(function (ch) {
      const lastDel = resolveChannelLastDelivery(ch);
      const delHtml = renderChannelDeliveryStatus(lastDel);
      const maskLine = (ch.urlMasked || (ch.config && ch.config.urlMasked) || (ch.config && ch.config.chatId ? "Chat: " + ch.config.chatId : "")) || tx("已配置", "Configured");
      const secTags = (ch.hasSecret ? "<span class=\"ps-tag\">" + esc(tx("已设签名密钥", "Signed")) + "</span>" : "") + (ch.hasToken ? "<span class=\"ps-tag\">" + esc(tx("已设 Token", "Token Set")) + "</span>" : "");
      const scopeSummary = formatChannelListScopeSummary(ch);
      return (
        "<div class=\"ps-list-item\">" +
          "<div class=\"ps-list-main\">" +
            "<div class=\"ps-list-title\">" + esc(ch.name) +
              "<span class=\"ps-tag\">" + esc(getChannelTypeLabel(ch.type)) + "</span>" +
              (ch.enabled !== false ? "<span class=\"ps-tag ok\">" + esc(i18nT("common.enabled", null, "已启用")) + "</span>" : "<span class=\"ps-tag warn\">" + esc(i18nT("common.disabled", null, "已停用")) + "</span>") +
              secTags +
            "</div>" +
            "<div class=\"ps-list-meta\">" + esc(maskLine) + " · " + esc(scopeSummary) + "</div>" +
            delHtml +
          "</div>" +
          "<div class=\"ps-list-actions\">" +
            "<button type=\"button\" class=\"btn btn-sm\" data-ps-ch-test=\"" + esc(ch.id) + "\">" + esc(tx("🔔 测试发送", "🔔 Test")) + "</button>" +
            "<button type=\"button\" class=\"btn btn-sm\" data-ps-ch-edit=\"" + esc(ch.id) + "\">" + esc(i18nT("common.edit", null, "编辑")) + "</button>" +
            "<button type=\"button\" class=\"btn btn-sm btn-danger\" data-ps-ch-del=\"" + esc(ch.id) + "\">" + esc(i18nT("common.delete", null, "删除")) + "</button>" +
          "</div>" +
        "</div>"
      );
    });

    const chListHtml = (state.channelsError ? "<div class=\"ps-err-box\">" + esc(state.channelsError) + "</div>" : "") +
      (chItemsHtml.length ? chItemsHtml.join("") : (state.channelsError ? "" : "<div class=\"ps-hint\">" + esc(tx("尚未配置告警通知渠道，点击右上角新增（支持 Webhook / 飞书 / Slack / Discord / Telegram / ntfy / Bark / 企业微信 / 钉钉）。", "No alert channels configured yet. Click + Add Channel (supports Webhook / Feishu / Slack / Discord / Telegram / ntfy / Bark / WeCom / DingTalk).")) + "</div>"));

    return (
      "<div class=\"ps-section\">" +
        "<div class=\"ps-section-head\">" +
          "<div><div class=\"ps-section-title\">" + esc(tx("本机 / SSH 主机遥测配置", "Local / SSH Host Telemetry")) + "</div><div class=\"ps-section-desc\">" + esc(tx("无需安装 Beszel，本机指标开箱即用；远端主机只需配置 SSH 免密即可采集", "Local host metrics work out-of-the-box; remote hosts collect via passwordless SSH.")) + "</div></div>" +
          "<button type=\"button\" class=\"btn btn-sm\" data-ps-action=\"new-host-item\">" + esc(tx("+ 添加主机", "+ Add Host")) + "</button>" +
        "</div>" +
        buildSwitchHtml("ps-tel-enabled", tx("启用主机遥测", "Enable Host Telemetry"), tx("定时采集 CPU / 内存 / 磁盘 / GPU / 网络速率", "Periodically collect CPU / RAM / Disk / GPU / Network metrics"), tel.enabled !== false, "data-ps-tel-toggle=\"1\"") +
        "<div class=\"ps-form-grid\">" +
          "<div class=\"ps-field\"><label class=\"ps-label\">" + esc(tx("采样间隔", "Sampling Interval")) + "</label><select id=\"ps-tel-interval\" class=\"ps-select\">" +
            [3, 5, 10, 15, 30, 60].map(function (iv) { return "<option value=\"" + iv + "\"" + (Number(tel.intervalSec) === iv ? " selected" : "") + ">" + esc(tx("每 {s} 秒", "Every {s}s", { s: iv })) + "</option>"; }).join("") +
          "</select></div>" +
          "<div class=\"ps-field\"><label class=\"ps-label\">" + esc(tx("默认波形时间窗", "Default Chart Window")) + "</label><select id=\"ps-tel-window\" class=\"ps-select\">" +
            [[5, tx("最近 5 分钟", "Last 5 min")], [15, tx("最近 15 分钟", "Last 15 min")], [60, tx("最近 60 分钟", "Last 60 min")]].map(function (w) { return "<option value=\"" + w[0] + "\"" + (Number(tel.windowMinutes) === w[0] ? " selected" : "") + ">" + esc(w[1]) + "</option>"; }).join("") +
          "</select></div>" +
        "</div>" +
        "<div class=\"ps-list\">" + hostsHtml + "</div>" +
        "<div class=\"ps-row\"><button type=\"button\" class=\"btn btn-sm btn-primary\" data-ps-action=\"save-telemetry\">" + esc(tx("💾 保存主机遥测配置", "💾 Save Telemetry Settings")) + "</button></div>" +
      "</div>" +

      "<div class=\"ps-section\">" +
        "<div class=\"ps-section-head\">" +
          "<div><div class=\"ps-section-title\">" + esc(tx("统一告警通知中心", "Unified Alert Notification Channels")) + "</div><div class=\"ps-section-desc\">" + esc(tx("统一管理全部 9 种通用通知渠道（Webhook / 飞书 / Slack / Discord / Telegram / ntfy / Bark / 企业微信 / 钉钉），支持按卡片独立配置事件", "Manage all 9 notification channel types with global or per-card event subscriptions (Down / Recovery / Resend).")) + "</div></div>" +
          "<div class=\"ps-row\">" +
            "<button type=\"button\" class=\"btn btn-sm btn-primary\" data-ps-action=\"new-channel\">" + esc(tx("+ 新增通知渠道", "+ Add Channel")) + "</button>" +
          "</div>" +
        "</div>" +
        "<div class=\"ps-list\">" + chListHtml + "</div>" +
      "</div>"
    );
  }

  // ==========================================================================
  // Tab 5: Export / Import, Deploy Snippets & Extensions
  // ==========================================================================
  function buildDeploySnippets(cfg) {
    const envText = [
      "PORTAL_HOST=0.0.0.0",
      "PORTAL_PORT=8080",
      "PORTAL_PROFILE=starter",
      "PORTAL_AUTH_MODE=none",
      "PORTAL_DATA_DIR=./data"
    ].join("\n");
    const dockerCmd = "docker compose up -d";
    const nodeCmd = "PORTAL_PROFILE=starter PORTAL_PORT=8080 PORTAL_AUTH_MODE=none node server.mjs";
    return { envText: envText, dockerCmd: dockerCmd, nodeCmd: nodeCmd };
  }

  function renderBackupTab() {
    const pc = getPC();
    const cfg = pc.get();
    const sn = buildDeploySnippets(cfg);
    const exts = Array.isArray(cfg.extensions) ? cfg.extensions : [];
    const loadedExts = (window.PortalExtensions && typeof window.PortalExtensions.list === "function") ? window.PortalExtensions.list() : [];
    const loadedIds = new Set(loadedExts.map(function (x) { return x.id; }));

    let dryRunHtml = "";
    if (state.importError) {
      dryRunHtml = "<div class=\"ps-err-box\">" + esc(state.importError) + "</div>";
    } else if (state.importDryRun) {
      const sm = state.importDryRun.summary || {};
      dryRunHtml = (
        "<div class=\"ps-summary-box\">" +
          "<div><strong>导入预览摘要（模式：" + esc(state.importMode === "replace" ? "完全覆盖" : "合并导入") + "）</strong></div>" +
          "<div>分组：" + (sm.groups || 0) + " · 书签：" + (sm.bookmarks || 0) + " · 自定义监控：" + (sm.customMonitors || 0) + " · 通知渠道：" + (sm.channels || 0) + " · 跳过脱敏密钥：" + (sm.skippedRedactedSecrets || 0) + "</div>" +
          "<div class=\"ps-row\" style=\"margin-top:8px\"><button type=\"button\" class=\"btn btn-sm btn-primary\" data-ps-action=\"confirm-import\">✅ 确认执行导入</button><button type=\"button\" class=\"btn btn-sm\" data-ps-action=\"clear-import\">取消</button></div>" +
        "</div>"
      );
    }

    const extListHtml = exts.length ? exts.map(function (ex, idx) {
      return (
        "<div class=\"ps-list-item\">" +
          "<div class=\"ps-list-main\">" +
            "<div class=\"ps-list-title\">" + esc(ex.name || ex.id) +
              "<span class=\"ps-tag\">" + esc(ex.id) + "</span>" +
              (ex.enabled ? "<span class=\"ps-tag ok\">已启用</span>" : "<span class=\"ps-tag warn\">已停用</span>") +
              (loadedIds.has(ex.id) ? "<span class=\"ps-tag ok\">已注册</span>" : "") +
            "</div>" +
            "<div class=\"ps-list-meta\">" + esc([ex.scriptUrl, ex.styleUrl].filter(Boolean).join(" · ") || "无外部资源") + "</div>" +
          "</div>" +
          "<div class=\"ps-list-actions\">" +
            "<button type=\"button\" class=\"btn btn-sm\" data-ps-ext-toggle=\"" + idx + "\">" + (ex.enabled ? "停用" : "启用") + "</button>" +
            "<button type=\"button\" class=\"btn btn-sm btn-danger\" data-ps-ext-del=\"" + idx + "\">删除</button>" +
          "</div>" +
        "</div>"
      );
    }).join("") : "<div class=\"ps-hint\">尚未配置前端扩展。仅允许同源 <code>/extensions/...</code> 路径（防止跨站脚本注入）。</div>";

    const addExtHtml = state.addingExt ? (
      "<div class=\"ps-subform\">" +
        "<div class=\"ps-section-title\">添加同源前端扩展</div>" +
        "<div class=\"ps-form-grid\">" +
          "<div class=\"ps-field\"><label class=\"ps-label\">扩展 ID *</label><input id=\"ps-ext-id\" class=\"ps-input\" placeholder=\"如 weather-widget\"></div>" +
          "<div class=\"ps-field\"><label class=\"ps-label\">显示名称</label><input id=\"ps-ext-name\" class=\"ps-input\" placeholder=\"天气微件\"></div>" +
          "<div class=\"ps-field\"><label class=\"ps-label\">脚本路径 (仅 /extensions/...)</label><input id=\"ps-ext-js\" class=\"ps-input\" placeholder=\"/extensions/weather/index.js\"></div>" +
          "<div class=\"ps-field\"><label class=\"ps-label\">样式路径 (仅 /extensions/...)</label><input id=\"ps-ext-css\" class=\"ps-input\" placeholder=\"/extensions/weather/style.css\"></div>" +
        "</div>" +
        "<div class=\"ps-row\"><button type=\"button\" class=\"btn btn-sm btn-primary\" data-ps-action=\"save-ext\">添加扩展</button><button type=\"button\" class=\"btn btn-sm\" data-ps-action=\"cancel-ext\">取消</button></div>" +
      "</div>"
    ) : "";

    return (
      "<div class=\"ps-section\">" +
        "<div class=\"ps-section-head\"><div><div class=\"ps-section-title\">" + esc(tx("配置导出（默认自动脱敏）", "Export Config Bundle (Redacted by Default)")) + "</div><div class=\"ps-section-desc\">" + esc(tx("一键打包站点外观、分组、书签、自定义监控与通知渠道，便于迁移或分享", "Export appearance, groups, bookmarks, monitors, and channels for backup or sharing.")) + "</div></div></div>" +
        "<div class=\"ps-checkbox-group\">" +
          "<label class=\"ps-check\"><input type=\"checkbox\" data-ps-exp-opt=\"includeMonitors\"" + (state.exportOpts.includeMonitors ? " checked" : "") + ">" + esc(tx("包含自定义监控", "Include Custom Monitors")) + "</label>" +
          "<label class=\"ps-check\"><input type=\"checkbox\" data-ps-exp-opt=\"includeCardPrefs\"" + (state.exportOpts.includeCardPrefs ? " checked" : "") + ">" + esc(tx("包含卡片偏好与排序", "Include Card Prefs & Order")) + "</label>" +
          "<label class=\"ps-check\"><input type=\"checkbox\" data-ps-exp-opt=\"includeChannels\"" + (state.exportOpts.includeChannels ? " checked" : "") + ">" + esc(tx("包含通知渠道", "Include Alert Channels")) + "</label>" +
          "<label class=\"ps-check\" style=\"color:var(--warn)\"><input type=\"checkbox\" data-ps-exp-opt=\"includeSecrets\"" + (state.exportOpts.includeSecrets ? " checked" : "") + ">" + esc(tx("包含明文密钥（仅限私有备份）", "Include Plaintext Secrets (Private Backup Only)")) + "</label>" +
        "</div>" +
        "<div class=\"ps-row\">" +
          "<button type=\"button\" class=\"btn btn-sm btn-primary\" data-ps-action=\"export-download\">" + esc(tx("⬇ 下载 JSON 文件", "⬇ Download JSON")) + "</button>" +
          "<button type=\"button\" class=\"btn btn-sm\" data-ps-action=\"export-copy\">" + esc(tx("📋 复制脱敏 JSON", "📋 Copy Redacted JSON")) + "</button>" +
        "</div>" +
      "</div>" +

      "<div class=\"ps-section\">" +
        "<div class=\"ps-section-head\"><div><div class=\"ps-section-title\">" + esc(tx("配置导入（Dry-Run 预检）", "Import Config Bundle (Dry-Run Preview)")) + "</div><div class=\"ps-section-desc\">" + esc(tx("上传或粘贴导出的 JSON 配置包，先预览变更摘要再确认生效", "Upload or paste a JSON bundle to preview changes before applying.")) + "</div></div></div>" +
        "<div class=\"ps-row\">" +
          "<input id=\"ps-import-file\" type=\"file\" accept=\"application/json,.json\" style=\"font-size:12px\">" +
          "<div class=\"ps-seg\">" +
            "<button type=\"button\" class=\"ps-seg-btn" + (state.importMode === "merge" ? " active" : "") + "\" data-ps-import-mode=\"merge\">" + esc(tx("合并模式", "Merge")) + "</button>" +
            "<button type=\"button\" class=\"ps-seg-btn" + (state.importMode === "replace" ? " active" : "") + "\" data-ps-import-mode=\"replace\">" + esc(tx("覆盖模式", "Replace")) + "</button>" +
          "</div>" +
        "</div>" +
        "<textarea id=\"ps-import-text\" class=\"ps-textarea\" placeholder=\"" + esc(tx("在此粘贴导出包 JSON 内容，或通过上方选择 .json 文件...", "Paste exported JSON bundle here or select a .json file above...")) + "\">" + esc(state.importRaw) + "</textarea>" +
        "<div class=\"ps-row\"><button type=\"button\" class=\"btn btn-sm btn-primary\" data-ps-action=\"preview-import\">" + esc(tx("🔍 预览导入变更 (Dry-Run)", "🔍 Preview Import (Dry-Run)")) + "</button></div>" +
        dryRunHtml +
      "</div>" +

      "<div class=\"ps-section\">" +
        "<div class=\"ps-section-head\"><div><div class=\"ps-section-title\">" + esc(tx("可分享自部署片段生成器", "Self-Hosting & Deploy Snippets")) + "</div><div class=\"ps-section-desc\">" + esc(tx("无需绑定特定内网拓扑，一键在其他机器部署同款独立个人门户", "Launch an identical standalone Personal Portal on any host in seconds.")) + "</div></div></div>" +
        "<div class=\"ps-field\"><div class=\"ps-label\"><span>" + esc(tx("Docker Compose 独立启动", "Docker Compose Standalone")) + "</span><button type=\"button\" class=\"btn btn-sm\" data-ps-copy-snip=\"docker\">" + esc(i18nT("common.copy", null, "复制")) + "</button></div><pre class=\"ps-code-box\">" + esc(sn.dockerCmd) + "</pre></div>" +
        "<div class=\"ps-field\"><div class=\"ps-label\"><span>" + esc(tx(".env 环境变量模板", ".env Environment Template")) + "</span><button type=\"button\" class=\"btn btn-sm\" data-ps-copy-snip=\"env\">" + esc(i18nT("common.copy", null, "复制")) + "</button></div><pre class=\"ps-code-box\">" + esc(sn.envText) + "</pre></div>" +
        "<div class=\"ps-field\"><div class=\"ps-label\"><span>" + esc(tx("Node.js 直接启动", "Direct Node.js Launch")) + "</span><button type=\"button\" class=\"btn btn-sm\" data-ps-copy-snip=\"node\">" + esc(i18nT("common.copy", null, "复制")) + "</button></div><pre class=\"ps-code-box\">" + esc(sn.nodeCmd) + "</pre></div>" +
      "</div>" +

      "<div class=\"ps-section\">" +
        "<div class=\"ps-section-head\">" +
          "<div><div class=\"ps-section-title\">" + esc(tx("前端扩展管理", "Frontend Extensions")) + "</div><div class=\"ps-section-desc\">" + esc(tx("通过 PortalExtensions 注册自定义微件与样式（严格限制同源 /extensions/...）", "Register custom widgets and styles via PortalExtensions (same-origin /extensions/... only).")) + "</div></div>" +
          "<button type=\"button\" class=\"btn btn-sm\" data-ps-action=\"new-ext\">" + esc(tx("+ 添加扩展", "+ Add Extension")) + "</button>" +
        "</div>" +
        addExtHtml +
        "<div class=\"ps-list\">" + extListHtml + "</div>" +
      "</div>"
    );
  }

  // ==========================================================================
  // Centered Secondary Editor Modal (Unified for All 7 Editor Forms)
  // ==========================================================================
  function wrapEditorDialog(opts) {
    const enteringCls = opts.isEntering ? " is-entering" : "";
    const wideCls = opts.wide ? " ps-editor-wide ps-editor-dialog--wide" : "";
    return (
      "<div id=\"portal-editor-backdrop\" class=\"ps-editor-backdrop open" + enteringCls + "\" role=\"presentation\">" +
        "<div class=\"ps-editor-dialog" + wideCls + "\" role=\"dialog\" aria-modal=\"true\" aria-labelledby=\"ps-editor-title\">" +
          "<div class=\"ps-editor-header\">" +
            "<div class=\"ps-editor-header-main\">" +
              "<div id=\"ps-editor-title\" class=\"ps-editor-title\">" + opts.titleHtml + "</div>" +
              (opts.subtitleHtml ? "<div class=\"ps-editor-subtitle\">" + opts.subtitleHtml + "</div>" : "") +
            "</div>" +
            "<button type=\"button\" class=\"ps-editor-close\" data-ps-action=\"close-editor\" aria-label=\"关闭编辑弹窗\" title=\"关闭 (Esc)\">✕</button>" +
          "</div>" +
          "<div class=\"ps-editor-body\">" + opts.bodyHtml + "</div>" +
          "<div class=\"ps-editor-footer\">" +
            "<div class=\"ps-editor-footer-left\">" + (opts.footerLeftHtml || "") + "</div>" +
            "<div class=\"ps-editor-footer-right\">" + (opts.footerRightHtml || "") + "</div>" +
          "</div>" +
        "</div>" +
      "</div>"
    );
  }

  function renderActiveEditorModal(cfg, rt, isEntering) {
    const pc = getPC();
    if (!pc) return "";
    const groups = (cfg.groups || []).slice().sort(function (a, b) { return (a.order || 0) - (b.order || 0); });

    // 1. Group editor
    if (state.editingGroup) {
      const g = state.editingGroup;
      const bodyHtml =
        "<div class=\"ps-form-grid\">" +
          "<div class=\"ps-field\"><label class=\"ps-label\">分组 ID（英文/数字/短横线）</label><input id=\"ps-grp-id\" class=\"ps-input\" value=\"" + esc(g.id || "") + "\"" + (g.isNew ? "" : " disabled") + " placeholder=\"如 media 或 ai-tools\"></div>" +
          "<div class=\"ps-field\"><label class=\"ps-label\">分组名称</label><input id=\"ps-grp-label\" class=\"ps-input\" value=\"" + esc(g.label || "") + "\" placeholder=\"例如：影音娱乐\"></div>" +
          "<div class=\"ps-field span-2\"><label class=\"ps-label\">分组标题/副标题</label><input id=\"ps-grp-sub\" class=\"ps-input\" value=\"" + esc(g.subtitle || "") + "\" placeholder=\"显示在分区顶部的说明标题\"></div>" +
        "</div>";
      return wrapEditorDialog({
        isEntering: isEntering,
        titleHtml: g.isNew ? "新增分组" : ("编辑分组：" + esc(g.id)),
        subtitleHtml: "配置门户首页的卡片分区标识与标题",
        bodyHtml: bodyHtml,
        footerRightHtml:
          "<button type=\"button\" class=\"btn btn-sm\" data-ps-action=\"cancel-group\">取消</button>" +
          "<button type=\"button\" class=\"btn btn-sm btn-primary\" data-ps-action=\"save-group\">保存分组</button>"
      });
    }

    // 2. Bookmark editor
    if (state.editingBookmark) {
      const bm = state.editingBookmark;
      const parsedIcon = parseBookmarkIconMode(bm.icon);
      const iconMode = bm._iconMode || parsedIcon.mode;
      const iconVal = bm._iconVal !== undefined ? bm._iconVal : parsedIcon.val;
      const grpOpts = groups.filter(function (g) { return g.id !== "collab"; }).map(function (g) {
        return "<option value=\"" + esc(g.id) + "\"" + (bm.group === g.id ? " selected" : "") + ">" + esc(g.label) + "</option>";
      }).join("");
      const bgSwatches = ICON_BG_PRESETS.map(function (sw) {
        const active = bm.iconBg === sw.bg ? " active" : "";
        return "<button type=\"button\" class=\"ps-swatch" + active + "\" data-ps-bm-bg=\"" + esc(sw.bg) + "\" style=\"background:" + esc(sw.bg) + "\" title=\"" + esc(sw.label) + "\"></button>";
      }).join("");
      const bodyHtml =
        "<div class=\"ps-form-grid\">" +
          "<div class=\"ps-field\"><label class=\"ps-label\">名称 *</label><input id=\"ps-bm-name\" class=\"ps-input\" value=\"" + esc(bm.name || "") + "\" placeholder=\"例如：GitHub\"></div>" +
          "<div class=\"ps-field\"><label class=\"ps-label\">所属分组</label><select id=\"ps-bm-group\" class=\"ps-select\">" + grpOpts + "</select></div>" +
          "<div class=\"ps-field span-2\"><label class=\"ps-label\">访问网址 (URL) *</label><input id=\"ps-bm-url\" class=\"ps-input\" value=\"" + esc(bm.url || "") + "\" placeholder=\"https://...\"></div>" +
          "<div class=\"ps-field span-2\"><label class=\"ps-label\">描述</label><input id=\"ps-bm-desc\" class=\"ps-input\" value=\"" + esc(bm.desc || "") + "\" placeholder=\"一句话说明用途\"></div>" +
          "<div class=\"ps-field\"><label class=\"ps-label\">徽标（可选）</label><input id=\"ps-bm-badge\" class=\"ps-input\" value=\"" + esc(bm.badge || "") + "\" placeholder=\"如 常用 / Docs\"></div>" +
          "<div class=\"ps-field\"><label class=\"ps-label\">标签（逗号分隔）</label><input id=\"ps-bm-tags\" class=\"ps-input\" value=\"" + esc((bm.tags || []).join(", ")) + "\" placeholder=\"dev, docs\"></div>" +
          "<div class=\"ps-field span-2\">" +
            "<div class=\"ps-label\">图标模式</div>" +
            "<div class=\"ps-row\">" +
              "<div class=\"ps-seg\">" +
                [["auto", "自动 Favicon"], ["emoji", "Emoji"], ["url", "图片 URL"]].map(function (it) {
                  return "<button type=\"button\" class=\"ps-seg-btn" + (iconMode === it[0] ? " active" : "") + "\" data-ps-bm-imode=\"" + it[0] + "\">" + it[1] + "</button>";
                }).join("") +
              "</div>" +
              (iconMode === "emoji" ? "<input id=\"ps-bm-ival\" class=\"ps-input\" style=\"max-width:140px\" value=\"" + esc(iconVal) + "\" placeholder=\"🔗 / ⭐\" maxlength=\"16\">" : "") +
              (iconMode === "url" ? "<input id=\"ps-bm-ival\" class=\"ps-input\" style=\"flex:1;min-width:180px\" value=\"" + esc(iconVal) + "\" placeholder=\"https://.../icon.png\">" : "") +
            "</div>" +
          "</div>" +
          "<div class=\"ps-field span-2\"><div class=\"ps-label\">图标底色</div><div class=\"ps-swatch-grid\">" + bgSwatches + "</div></div>" +
          "<div class=\"ps-field span-2\"><label class=\"ps-check\"><input id=\"ps-bm-newtab\" type=\"checkbox\"" + (bm.openInNewTab !== false ? " checked" : "") + ">在新标签页中打开链接</label></div>" +
        "</div>";
      return wrapEditorDialog({
        isEntering: isEntering,
        wide: true,
        titleHtml: bm.isNew ? "新增书签卡片" : ("编辑书签：" + esc(bm.name || bm.id)),
        subtitleHtml: "自定义快捷导航卡片的名称、网址、分组与图标风格",
        bodyHtml: bodyHtml,
        footerRightHtml:
          "<button type=\"button\" class=\"btn btn-sm\" data-ps-action=\"cancel-bookmark\">" + esc(i18nT("common.cancel", null, "取消")) + "</button>" +
          "<button type=\"button\" class=\"btn btn-sm btn-primary\" data-ps-action=\"save-bookmark\">" + esc(tx("保存书签", "Save Bookmark")) + "</button>"
      });
    }

    // 2b. Monitor card editor
    if (state.editingMonitor) {
      const m = state.editingMonitor;
      const parsedIcon = parseMonitorIconMode(m.icon);
      const iconMode = m._iconMode || parsedIcon.mode;
      const iconVal = m._iconVal !== undefined ? m._iconVal : parsedIcon.val;
      const monGroups = groups.filter(function (g) { return g.id !== "collab"; }).slice();
      if (m.group && !monGroups.some(function (g) { return g.id === m.group; })) {
        monGroups.push({ id: m.group, label: m.group });
      }
      const grpOpts = monGroups.map(function (g) {
        return "<option value=\"" + esc(g.id) + "\"" + (m.group === g.id ? " selected" : "") + ">" + esc(localizeDef(g.label || g.id)) + "</option>";
      }).join("");
      const presetOpts = MONITOR_ICON_PRESETS.map(function (it) {
        const curPreset = (iconMode === "preset" && iconVal) ? iconVal : "globe";
        return "<option value=\"" + esc(it[0]) + "\"" + (curPreset === it[0] ? " selected" : "") + ">" + esc(it[1]) + "</option>";
      }).join("");
      const bgSwatches =
        "<button type=\"button\" class=\"btn btn-sm" + (!m.iconBg ? " btn-primary" : "") + "\" data-ps-mon-bg=\"\">" + esc(tx("默认", "Default")) + "</button>" +
        ICON_BG_PRESETS.map(function (sw) {
          const active = m.iconBg === sw.bg ? " active" : "";
          return "<button type=\"button\" class=\"ps-swatch" + active + "\" data-ps-mon-bg=\"" + esc(sw.bg) + "\" style=\"background:" + esc(sw.bg) + "\" title=\"" + esc(sw.label) + "\" aria-label=\"" + esc(sw.label) + "\"></button>";
        }).join("");
      const bodyHtml =
        "<div class=\"ps-form-grid\">" +
          "<div class=\"ps-field\"><label class=\"ps-label\" for=\"ps-mon-name\">" + esc(tx("卡片标题 *", "Card Title *")) + "</label><input id=\"ps-mon-name\" class=\"ps-input\" maxlength=\"80\" value=\"" + esc(m.name || "") + "\" placeholder=\"" + esc(tx("例如：我的服务", "e.g. My Service")) + "\"></div>" +
          "<div class=\"ps-field\"><label class=\"ps-label\" for=\"ps-mon-group\">" + esc(tx("所属分组", "Group")) + "</label><select id=\"ps-mon-group\" class=\"ps-select\">" + grpOpts + "</select></div>" +
          "<div class=\"ps-field span-2\"><label class=\"ps-label\" for=\"ps-mon-link-url\">" + esc(tx("点击访问网址 (linkUrl)", "Click-through URL (linkUrl)")) + "</label><input id=\"ps-mon-link-url\" class=\"ps-input\" maxlength=\"2048\" value=\"" + esc(m.linkUrl || "") + "\" placeholder=\"" + esc(tx("留空则复用后台探活地址", "Leave empty to use probe URL")) + "\"></div>" +
          "<div class=\"ps-field\"><label class=\"ps-label\" for=\"ps-mon-url\">" + esc(tx("后台探活地址 (url) *", "Probe URL (url) *")) + "</label><input id=\"ps-mon-url\" class=\"ps-input\" maxlength=\"2048\" value=\"" + esc(m.url || "") + "\" placeholder=\"https://... or host:port\"></div>" +
          "<div class=\"ps-field\"><label class=\"ps-label\" for=\"ps-mon-type\">" + esc(tx("探测协议", "Probe Type")) + "</label><select id=\"ps-mon-type\" class=\"ps-select\"><option value=\"http\"" + (m.type !== "tcp" ? " selected" : "") + ">HTTP / HTTPS</option><option value=\"tcp\"" + (m.type === "tcp" ? " selected" : "") + ">TCP</option></select></div>" +
          "<div class=\"ps-field span-2\"><label class=\"ps-label\" for=\"ps-mon-desc\">" + esc(tx("卡片描述", "Description")) + "</label><input id=\"ps-mon-desc\" class=\"ps-input\" maxlength=\"256\" value=\"" + esc(m.desc || "") + "\" placeholder=\"" + esc(tx("一句话说明用途", "Short description")) + "\"></div>" +
          "<div class=\"ps-field\"><label class=\"ps-label\" for=\"ps-mon-host\">" + esc(tx("主机标识 (host)", "Host")) + "</label><input id=\"ps-mon-host\" class=\"ps-input\" maxlength=\"255\" value=\"" + esc(m.host || "") + "\" placeholder=\"app.example.com\"></div>" +
          "<div class=\"ps-field\"><label class=\"ps-label\" for=\"ps-mon-host-chip\">" + esc(tx("主机徽标 (hostChip)", "Host Badge")) + "</label><input id=\"ps-mon-host-chip\" class=\"ps-input\" maxlength=\"40\" value=\"" + esc(m.hostChip || "") + "\" placeholder=\"@node-1\"></div>" +
          "<div class=\"ps-field\"><label class=\"ps-label\" for=\"ps-mon-auth\">" + esc(tx("认证徽标 (auth)", "Auth Badge")) + "</label><input id=\"ps-mon-auth\" class=\"ps-input\" maxlength=\"48\" value=\"" + esc(m.auth || "") + "\" placeholder=\"OIDC / Token\"></div>" +
          "<div class=\"ps-field\"><label class=\"ps-label\" for=\"ps-mon-tags\">" + esc(tx("标签（逗号分隔）", "Tags (comma-separated)")) + "</label><input id=\"ps-mon-tags\" class=\"ps-input\" maxlength=\"400\" value=\"" + esc((m.tags || []).join(", ")) + "\" placeholder=\"ops, web\"></div>" +
          "<div class=\"ps-field span-2\">" +
            "<div class=\"ps-label\">" + esc(tx("图标模式", "Icon Mode")) + "</div>" +
            "<div class=\"ps-row\">" +
              "<div class=\"ps-seg\">" +
                [["auto", tx("自动 Favicon", "Auto Favicon")], ["preset", tx("内置图标", "Preset")], ["emoji", "Emoji"], ["url", tx("图片 URL", "Image URL")]].map(function (it) {
                  return "<button type=\"button\" class=\"ps-seg-btn" + (iconMode === it[0] ? " active" : "") + "\" data-ps-mon-imode=\"" + it[0] + "\">" + esc(it[1]) + "</button>";
                }).join("") +
              "</div>" +
              (iconMode === "preset" ? "<select id=\"ps-mon-ival\" class=\"ps-select\" style=\"max-width:200px\">" + presetOpts + "</select>" : "") +
              (iconMode === "emoji" ? "<input id=\"ps-mon-ival\" class=\"ps-input\" style=\"max-width:140px\" value=\"" + esc(iconVal) + "\" placeholder=\"🚀 / ⚡\" maxlength=\"16\">" : "") +
              (iconMode === "url" ? "<input id=\"ps-mon-ival\" class=\"ps-input\" style=\"flex:1;min-width:180px\" value=\"" + esc(iconVal) + "\" placeholder=\"https://.../icon.png\">" : "") +
            "</div>" +
          "</div>" +
          "<div class=\"ps-field span-2\"><div class=\"ps-label\">" + esc(tx("图标底色", "Icon Background")) + "</div><div class=\"ps-swatch-grid\">" + bgSwatches + "</div></div>" +
        "</div>";
      return wrapEditorDialog({
        isEntering: isEntering,
        wide: true,
        titleHtml: esc(tx("编辑监控卡片：", "Edit Monitor Card: ")) + esc(m.name || m.id),
        subtitleHtml: esc(tx("修改监控卡片的基础信息、探活地址、徽标标签与图标样式", "Edit monitor card metadata, probe URL, badges, tags, and icon style.")),
        bodyHtml: bodyHtml,
        footerRightHtml:
          "<button type=\"button\" class=\"btn btn-sm\" data-ps-action=\"cancel-monitor\">" + esc(i18nT("common.cancel", null, "取消")) + "</button>" +
          "<button type=\"button\" class=\"btn btn-sm btn-primary\" data-ps-action=\"save-monitor\"" + (state.busy ? " disabled" : "") + ">" + esc(state.busy ? i18nT("common.saving", null, "保存中...") : tx("保存修改", "Save Changes")) + "</button>"
      });
    }

    // 3. Legacy builtin card override editor
    if (state.editingBuiltinId) {
      const cardsCfg = cfg.cards || { hideAllBuiltins: false, hiddenBuiltins: [], builtinOverrides: {}, bookmarks: [] };
      const overrides = cardsCfg.builtinOverrides || {};
      const builtins = (window.__portalHooks && typeof window.__portalHooks.getBuiltinServices === "function")
        ? window.__portalHooks.getBuiltinServices()
        : [];
      const b = builtins.find(function (x) { return x.id === state.editingBuiltinId; });
      if (b) {
        const ov = overrides[b.id] || {};
        const grpOpts = groups.filter(function (g) { return g.id !== "collab"; }).map(function (g) {
          return "<option value=\"" + esc(g.id) + "\"" + ((ov.group || b.group) === g.id ? " selected" : "") + ">" + esc(g.label) + "</option>";
        }).join("");
        const bodyHtml =
          "<div class=\"ps-form-grid\">" +
            "<div class=\"ps-field\"><label class=\"ps-label\">显示名称</label><input id=\"ps-bi-name\" class=\"ps-input\" value=\"" + esc(ov.name || b.name) + "\"></div>" +
            "<div class=\"ps-field\"><label class=\"ps-label\">所属分组</label><select id=\"ps-bi-group\" class=\"ps-select\">" + grpOpts + "</select></div>" +
            "<div class=\"ps-field span-2\"><label class=\"ps-label\">访问网址</label><input id=\"ps-bi-url\" class=\"ps-input\" value=\"" + esc(ov.url || b.url) + "\"></div>" +
            "<div class=\"ps-field span-2\"><label class=\"ps-label\">描述</label><input id=\"ps-bi-desc\" class=\"ps-input\" value=\"" + esc(ov.desc || b.desc || "") + "\"></div>" +
          "</div>";
        return wrapEditorDialog({
          isEntering: isEntering,
          titleHtml: "覆写历史预置卡片：" + esc(b.name),
          subtitleHtml: "自定义展示属性，随时可一键恢复为预置默认值",
          bodyHtml: bodyHtml,
          footerLeftHtml: "<button type=\"button\" class=\"btn btn-sm\" data-ps-action=\"reset-builtin\" data-ps-bi-id=\"" + esc(b.id) + "\">恢复默认</button>",
          footerRightHtml:
            "<button type=\"button\" class=\"btn btn-sm\" data-ps-action=\"cancel-builtin\">取消</button>" +
            "<button type=\"button\" class=\"btn btn-sm btn-primary\" data-ps-action=\"save-builtin\" data-ps-bi-id=\"" + esc(b.id) + "\">保存覆写</button>"
        });
      }
    }

    // 4. Docker limit rule editor
    if (state.editingLimitIdx !== null) {
      if (!state.integrationsDraft) initIntegrationsDraft();
      const d = state.integrationsDraft;
      const isNew = state.editingLimitIdx === -1;
      const r = isNew
        ? { id: "", name: "", matchType: "exact", memory: "1g", memswap: "", cpus: "", enabled: true }
        : ((d && d.docker && d.docker.limits[state.editingLimitIdx]) || {});
      const bodyHtml =
        "<div class=\"ps-form-grid\">" +
          "<div class=\"ps-field\"><label class=\"ps-label\">容器名或正则 *</label><input id=\"ps-lim-name\" class=\"ps-input\" value=\"" + esc(r.name || "") + "\" placeholder=\"如 nginx-proxy 或 ^media-.*\"></div>" +
          "<div class=\"ps-field\"><label class=\"ps-label\">匹配方式</label><select id=\"ps-lim-match\" class=\"ps-select\"><option value=\"exact\"" + (r.matchType !== "regex" ? " selected" : "") + ">精确匹配 (exact)</option><option value=\"regex\"" + (r.matchType === "regex" ? " selected" : "") + ">正则匹配 (regex)</option></select></div>" +
          "<div class=\"ps-field\"><label class=\"ps-label\">内存上限 *</label><input id=\"ps-lim-mem\" class=\"ps-input\" value=\"" + esc(r.memory || "") + "\" placeholder=\"如 512m / 2g / 4G\"></div>" +
          "<div class=\"ps-field\"><label class=\"ps-label\">Swap 上限（可选）</label><input id=\"ps-lim-swap\" class=\"ps-input\" value=\"" + esc(r.memswap || "") + "\" placeholder=\"留空 / 同内存格式 / -1 不限\"></div>" +
          "<div class=\"ps-field\"><label class=\"ps-label\">CPU 核数（可选）</label><input id=\"ps-lim-cpus\" class=\"ps-input\" value=\"" + esc(r.cpus || "") + "\" placeholder=\"如 1.5 或 2\"></div>" +
          "<div class=\"ps-field\" style=\"justify-content:flex-end\"><label class=\"ps-check\"><input id=\"ps-lim-enabled\" type=\"checkbox\"" + (r.enabled !== false ? " checked" : "") + ">启用该限额规则</label></div>" +
        "</div>";
      return wrapEditorDialog({
        isEntering: isEntering,
        titleHtml: isNew ? "新增 Docker 容器限额规则" : ("编辑限额规则：" + esc(r.name || r.id)),
        subtitleHtml: "确认后记得点击页面底部的「保存集成配置」以持久化",
        bodyHtml: bodyHtml,
        footerRightHtml:
          "<button type=\"button\" class=\"btn btn-sm\" data-ps-action=\"cancel-docker-limit\">取消</button>" +
          "<button type=\"button\" class=\"btn btn-sm btn-primary\" data-ps-action=\"save-docker-limit\">确认规则</button>"
      });
    }

    // 5. 3-2-1 Backup target editor
    if (state.editingBackupTargetIdx !== null) {
      if (!state.integrationsDraft) initIntegrationsDraft();
      const d = state.integrationsDraft;
      const isNew = state.editingBackupTargetIdx === -1;
      const bt = isNew
        ? { id: "", label: "", key: "", warnHours: (d && d.backup && d.backup.maxAgeHours) || 26, enabled: true }
        : ((d && d.backup && d.backup.targets[state.editingBackupTargetIdx]) || {});
      const bodyHtml =
        "<div class=\"ps-form-grid\">" +
          "<div class=\"ps-field\"><label class=\"ps-label\">显示名称 *</label><input id=\"ps-bt-label\" class=\"ps-input\" value=\"" + esc(bt.label || "") + "\" placeholder=\"如 Vaultwarden 加密备份 / NAS 每日增量\"></div>" +
          "<div class=\"ps-field\"><label class=\"ps-label\">JSON 键名 *</label><input id=\"ps-bt-key\" class=\"ps-input\" value=\"" + esc(bt.key || "") + "\" placeholder=\"如 vaultwarden / nas_daily / cloud_321\"></div>" +
          "<div class=\"ps-field\"><label class=\"ps-label\">过期告警阈值（小时，1–720）</label><input id=\"ps-bt-warn\" class=\"ps-input\" type=\"number\" min=\"1\" max=\"720\" value=\"" + esc(bt.warnHours || (d && d.backup && d.backup.maxAgeHours) || 26) + "\"></div>" +
          "<div class=\"ps-field\" style=\"justify-content:flex-end\"><label class=\"ps-check\"><input id=\"ps-bt-enabled\" type=\"checkbox\"" + (bt.enabled !== false ? " checked" : "") + ">启用该备份项</label></div>" +
        "</div>";
      return wrapEditorDialog({
        isEntering: isEntering,
        titleHtml: isNew ? "新增备份监控项" : ("编辑备份项：" + esc(bt.label || bt.key)),
        subtitleHtml: "映射备份 JSON 中的键名与新鲜度过期阈值",
        bodyHtml: bodyHtml,
        footerRightHtml:
          "<button type=\"button\" class=\"btn btn-sm\" data-ps-action=\"cancel-backup-target\">取消</button>" +
          "<button type=\"button\" class=\"btn btn-sm btn-primary\" data-ps-action=\"save-backup-target\">确认备份项</button>"
      });
    }

    // 6. Telemetry host editor (Local + upgraded SSH + live connectivity test)
    if (state.editingHostIdx !== null) {
      if (!state.telemetryDraft) initTelemetryDraft();
      const isNew = state.editingHostIdx === -1;
      if (!state.editingHostDraft) {
        const src = (!isNew && state.telemetryDraft.hosts[state.editingHostIdx]) ? state.telemetryDraft.hosts[state.editingHostIdx] : null;
        state.editingHostDraft = {
          id: src ? String(src.id || "") : "",
          label: src ? String(src.label || "") : "",
          type: (src && src.type === "ssh") ? "ssh" : "local",
          enabled: src ? (src.enabled !== false) : true,
          sshTarget: src ? String(src.sshTarget || "") : "",
          sshUser: src ? String(src.sshUser || "") : "",
          sshPort: (src && src.sshPort !== null && src.sshPort !== undefined && src.sshPort !== "") ? String(src.sshPort) : "",
          sshKeyPath: src ? String(src.sshKeyPath || "") : "",
          sshStrictHostKey: (src && ["default", "accept-new", "yes", "no"].includes(src.sshStrictHostKey)) ? src.sshStrictHostKey : "default",
          disksStr: src ? (Array.isArray(src.disks) ? src.disks.join(", ") : String(src.disks || "")) : "",
          gpu: src ? normalizeHostGpu(src.gpu) : false,
          winNetStream: src ? Boolean(src.winNetStream) : false
        };
      }
      const h = state.editingHostDraft;
      const isSsh = h.type === "ssh";
      const hGpuNorm = normalizeHostGpu(h.gpu);
      const strictVal = ["default", "accept-new", "yes", "no"].includes(h.sshStrictHostKey) ? h.sshStrictHostKey : "default";

      const sshSectionHtml = isSsh ? (
        "<div class=\"ps-ssh-callout\">" +
          "<div class=\"ps-ssh-callout-title\">🔑 免密 SSH 连接说明</div>" +
          "<div class=\"ps-ssh-callout-body\">" +
            "<div>后台以非交互 <code>ssh -o BatchMode=yes</code> 连接，不支持弹窗输密码：</div>" +
            "<ul>" +
              "<li><strong>方式①（推荐）：</strong>直接填本机 <code>~/.ssh/config</code> 别名（如 <code>my-homelab</code>），其余 SSH 字段留空自动继承；</li>" +
              "<li><strong>方式②（直连）：</strong>填 IP / 域名 + 用户名 + 端口 + 本机私钥路径；</li>" +
              "<li>远端 Linux 主机需已安装 <code>python3</code> 用于采集指标。</li>" +
            "</ul>" +
          "</div>" +
        "</div>" +
        "<div class=\"ps-ssh-panel\">" +
          "<div class=\"ps-ssh-panel-head\">SSH 连接参数</div>" +
          "<div class=\"ps-form-grid\">" +
            "<div class=\"ps-field span-2\"><label class=\"ps-label\">主机地址 / SSH 别名 *</label><input id=\"ps-host-ssh\" class=\"ps-input\" value=\"" + esc(h.sshTarget || "") + "\" placeholder=\"如 192.168.1.50、server.ts.net 或 ~/.ssh/config 别名\"></div>" +
            "<div class=\"ps-field\"><label class=\"ps-label\">用户名（可选）</label><input id=\"ps-host-ssh-user\" class=\"ps-input\" value=\"" + esc(h.sshUser || "") + "\" placeholder=\"留空自动沿用 ~/.ssh/config\"></div>" +
            "<div class=\"ps-field\"><label class=\"ps-label\">端口（可选，默认 22）</label><input id=\"ps-host-ssh-port\" class=\"ps-input\" type=\"number\" min=\"1\" max=\"65535\" value=\"" + esc(h.sshPort || "") + "\" placeholder=\"22\"></div>" +
            "<div class=\"ps-field span-2\"><label class=\"ps-label\">私钥路径（可选）</label><input id=\"ps-host-ssh-key\" class=\"ps-input\" value=\"" + esc(h.sshKeyPath || "") + "\" placeholder=\"如 ~/.ssh/id_ed25519 或 /data/ssh/id_ed25519\"></div>" +
            "<div class=\"ps-field span-2\"><label class=\"ps-label\">主机指纹策略</label><select id=\"ps-host-ssh-strict\" class=\"ps-select\">" +
              "<option value=\"default\"" + (strictVal === "default" ? " selected" : "") + ">沿用系统默认</option>" +
              "<option value=\"accept-new\"" + (strictVal === "accept-new" ? " selected" : "") + ">首次自动接受 (accept-new)</option>" +
              "<option value=\"yes\"" + (strictVal === "yes" ? " selected" : "") + ">严格校验 (yes)</option>" +
              "<option value=\"no\"" + (strictVal === "no" ? " selected" : "") + ">跳过校验 (no · 仅限可信内网)</option>" +
            "</select></div>" +
          "</div>" +
        "</div>"
      ) : "";

      let testFeedbackHtml = "";
      if (state.hostTesting) {
        testFeedbackHtml = "<div class=\"ps-host-test-result testing\"><div class=\"ps-host-test-head\">⏳ 正在测试主机连通性与遥测采集环境...</div></div>";
      } else if (state.hostTestResult) {
        const tr = state.hostTestResult;
        const cls = ["ok", "warn", "error"].includes(tr.status) ? tr.status : (tr.reachable ? "ok" : "error");
        const ico = cls === "ok" ? "✅" : (cls === "warn" ? "⚠️" : "❌");
        testFeedbackHtml =
          "<div class=\"ps-host-test-result " + cls + "\">" +
            "<div class=\"ps-host-test-head\">" + ico + " " + esc(tr.summary || "检测完成") + "</div>" +
            (tr.detail ? "<div class=\"ps-host-test-detail\">" + esc(tr.detail) + "</div>" : "") +
          "</div>";
      }

      const bodyHtml =
        "<div class=\"ps-form-grid\">" +
          "<div class=\"ps-field\"><label class=\"ps-label\">主机 ID *</label><input id=\"ps-host-id\" class=\"ps-input\" value=\"" + esc(h.id || "") + "\" placeholder=\"如 local / nas / vps1\"></div>" +
          "<div class=\"ps-field\"><label class=\"ps-label\">显示名称 *</label><input id=\"ps-host-label\" class=\"ps-input\" value=\"" + esc(h.label || "") + "\" placeholder=\"如 Home-NAS · Ubuntu\"></div>" +
          "<div class=\"ps-field\"><label class=\"ps-label\">采集类型</label><select id=\"ps-host-type\" class=\"ps-select\"><option value=\"local\"" + (!isSsh ? " selected" : "") + ">本机 (local)</option><option value=\"ssh\"" + (isSsh ? " selected" : "") + ">远端主机 (SSH)</option></select></div>" +
          "<div class=\"ps-field\"><label class=\"ps-label\">GPU 探测</label><select id=\"ps-host-gpu\" class=\"ps-select\"><option value=\"false\"" + (hGpuNorm === false ? " selected" : "") + ">禁用</option><option value=\"true\"" + (hGpuNorm === true ? " selected" : "") + ">NVIDIA GPU</option><option value=\"auto\"" + (hGpuNorm === "auto" ? " selected" : "") + ">自动探测</option></select></div>" +
        "</div>" +
        sshSectionHtml +
        "<div class=\"ps-form-grid\">" +
          "<div class=\"ps-field span-2\"><label class=\"ps-label\">挂载磁盘路径（逗号分隔，可选）</label><input id=\"ps-host-disks\" class=\"ps-input\" value=\"" + esc(h.disksStr || "") + "\" placeholder=\"" + (isSsh ? "/, /mnt/data" : "/, /mnt/data 或 C:, D:") + "\"></div>" +
          (!isSsh ? "<div class=\"ps-field span-2\"><label class=\"ps-check\"><input id=\"ps-host-winnet\" type=\"checkbox\"" + (h.winNetStream ? " checked" : "") + ">启用 Windows 网络吞吐流采样</label></div>" : "") +
        "</div>" +
        testFeedbackHtml;

      return wrapEditorDialog({
        isEntering: isEntering,
        wide: true,
        titleHtml: isNew ? "添加遥测主机" : ("编辑主机：" + esc(h.label || h.id)),
        subtitleHtml: isSsh ? "保存前可点击左下角「测试连通」验证免密 SSH 与 python3 采集环境" : "配置本机遥测采样磁盘与 GPU 选项，支持实时连通自检",
        bodyHtml: bodyHtml,
        footerLeftHtml: "<button type=\"button\" class=\"btn btn-sm\" data-ps-action=\"test-host-item\"" + (state.hostTesting ? " disabled" : "") + ">" + (state.hostTesting ? "⏳ 测试中..." : "🔌 测试连通") + "</button>",
        footerRightHtml:
          "<button type=\"button\" class=\"btn btn-sm\" data-ps-action=\"cancel-host-item\">取消</button>" +
          "<button type=\"button\" class=\"btn btn-sm btn-primary\" data-ps-action=\"save-host-item\">确认主机</button>"
      });
    }

    // 7. Notification channel editor
    if (state.editingChannel) {
      const ec = state.editingChannel;
      const supportedTypes = pc.getSupportedChannelTypes();
      const meta = CHANNEL_TYPE_META[ec.type] || CHANNEL_TYPE_META.webhook;
      const fields = meta.fields || ["url"];
      const cfgObj = ec.config || {};
      const typeOpts = supportedTypes.map(function (t) {
        return "<option value=\"" + esc(t) + "\"" + (ec.type === t ? " selected" : "") + ">" + esc(getChannelTypeLabel(t) + " (" + t + ")") + "</option>";
      }).join("");
      const allSvcs = (window.__portalHooks && typeof window.__portalHooks.getAllServices === "function")
        ? window.__portalHooks.getAllServices().filter(function (s) { return s && s.kind !== "bookmark"; })
        : [];
      const subAll = ec.subAll !== undefined ? Boolean(ec.subAll) : isChannelServiceGlobal(ec);
      const svcEventsMap = subAll ? {} : cloneServiceEventsMap(ec.serviceEvents || buildServiceEventsMap(ec));
      if (!subAll) {
        ec.serviceEvents = svcEventsMap;
        ec.serviceIds = Object.keys(svcEventsMap);
      }
      const scopeSummaryText = formatServiceEventsSummaryLine(svcEventsMap);
      const scopeCountText = subAll ? "全部监控项" : scopeSummaryText;
      const scopeQuery = String(state.channelScopeQuery || "");
      const scopeQueryLower = scopeQuery.trim().toLowerCase();
      const groupedSvcs = groupChannelServices(allSvcs, pc);
      let totalVisibleInSearch = 0;
      const scopeGroupsHtml = groupedSvcs.map(function (grp) {
        const grpSelected = grp.items.filter(function (s) { return Array.isArray(svcEventsMap[s.id]) && svcEventsMap[s.id].length > 0; }).length;
        const grpTotal = grp.items.length;
        let grpVisible = 0;
        const cardsHtml = grp.items.map(function (s) {
          const cardEvs = Array.isArray(svcEventsMap[s.id]) ? svcEventsMap[s.id] : [];
          const checked = cardEvs.length > 0;
          const hasDown = cardEvs.indexOf("down") >= 0;
          const hasRecovery = cardEvs.indexOf("recovery") >= 0;
          const hasResend = cardEvs.indexOf("resend") >= 0;
          const metaTxt = formatChannelServiceMeta(s);
          const searchText = [s.name || "", s.id || "", s.host || "", s.url || "", grp.label || ""].join(" ").toLowerCase();
          const match = !scopeQueryLower || searchText.includes(scopeQueryLower);
          if (match) {
            grpVisible++;
            totalVisibleInSearch++;
          }
          return "<div class=\"ps-scope-card" + (checked ? " is-selected" : "") + (match ? "" : " hidden") + "\" data-ps-scope-card-id=\"" + esc(s.id) + "\" data-ps-scope-group-id=\"" + esc(grp.id) + "\" data-ps-scope-search-text=\"" + esc(searchText) + "\">" +
            "<label class=\"ps-scope-card-head\">" +
              "<input type=\"checkbox\" class=\"ps-scope-checkbox\" data-ps-ch-svc=\"" + esc(s.id) + "\"" + (checked ? " checked" : "") + ">" +
              "<span class=\"ps-scope-card-body\">" +
                "<span class=\"ps-scope-card-name\" title=\"" + esc(s.name || s.id) + "\">" + esc(s.name || s.id) + "</span>" +
                "<span class=\"ps-scope-card-meta\" title=\"" + esc(metaTxt) + "\">" + esc(metaTxt) + "</span>" +
              "</span>" +
            "</label>" +
            "<div class=\"ps-scope-card-events\" role=\"group\" aria-label=\"" + esc(s.name || s.id) + " 触发事件\">" +
              "<button type=\"button\" class=\"ps-card-ev-pill is-down" + (hasDown ? " is-active" : "") + "\" data-ps-card-svc=\"" + esc(s.id) + "\" data-ps-card-ev=\"down\" aria-pressed=\"" + (hasDown ? "true" : "false") + "\">🔴 " + esc(i18nT("mon.evDown", null, "宕机")) + "</button>" +
              "<button type=\"button\" class=\"ps-card-ev-pill is-recovery" + (hasRecovery ? " is-active" : "") + "\" data-ps-card-svc=\"" + esc(s.id) + "\" data-ps-card-ev=\"recovery\" aria-pressed=\"" + (hasRecovery ? "true" : "false") + "\">🟢 " + esc(i18nT("mon.evRecovery", null, "恢复")) + "</button>" +
              "<button type=\"button\" class=\"ps-card-ev-pill is-resend" + (hasResend ? " is-active" : "") + "\" data-ps-card-svc=\"" + esc(s.id) + "\" data-ps-card-ev=\"resend\" aria-pressed=\"" + (hasResend ? "true" : "false") + "\">🔁 " + esc(i18nT("mon.evResend", null, "周期重发")) + "</button>" +
            "</div>" +
          "</div>";
        }).join("");
        return "<div class=\"ps-scope-group" + (grpVisible === 0 ? " hidden" : "") + "\" data-ps-scope-group=\"" + esc(grp.id) + "\">" +
          "<div class=\"ps-scope-group-head\">" +
            "<div class=\"ps-scope-group-title-wrap\">" +
              "<span class=\"ps-scope-group-title\">" + esc(grp.label) + "</span>" +
              "<span class=\"ps-scope-group-count\" data-ps-scope-group-count=\"" + esc(grp.id) + "\">" + grpSelected + " / " + grpTotal + "</span>" +
            "</div>" +
            "<div class=\"ps-scope-group-actions\">" +
              "<button type=\"button\" class=\"ps-scope-group-btn\" data-ps-ch-scope-group=\"" + esc(grp.id) + "\" data-ps-ch-scope-group-mode=\"down-recovery\">本组故障+恢复</button>" +
              "<button type=\"button\" class=\"ps-scope-group-btn\" data-ps-ch-scope-group=\"" + esc(grp.id) + "\" data-ps-ch-scope-group-mode=\"down-only\">仅故障</button>" +
              "<button type=\"button\" class=\"ps-scope-group-btn is-muted\" data-ps-ch-scope-group=\"" + esc(grp.id) + "\" data-ps-ch-scope-group-mode=\"clear\">清空本组</button>" +
            "</div>" +
          "</div>" +
          "<div class=\"ps-scope-grid\">" + cardsHtml + "</div>" +
        "</div>";
      }).join("");

      const scopeBodyHtml = subAll
        ? ("<div class=\"ps-scope-all-banner\">" +
            "<span class=\"ps-scope-all-icon\">🌐</span>" +
            "<div class=\"ps-scope-all-text\">" +
              "<div class=\"ps-scope-all-title\">当前已订阅门户内全部探活监控项（*）</div>" +
              "<div class=\"ps-scope-all-desc\">上方全局触发事件将统一覆盖现有 " + allSvcs.length + " 项监控及后续新增的自定义监控；如需为不同卡片单独配置故障 / 恢复 / 重发，请切换为「按卡片精细设置」。</div>" +
            "</div>" +
            "<button type=\"button\" class=\"btn btn-sm\" data-ps-ch-scope-mode=\"custom\">🎯 切换为按卡片设置</button>" +
          "</div>")
        : (allSvcs.length
            ? ("<div class=\"ps-scope-picker\">" +
                "<div class=\"ps-scope-toolbar\">" +
                  "<div class=\"ps-scope-search-wrap\">" +
                    "<span class=\"ps-scope-search-ico\" aria-hidden=\"true\">🔍</span>" +
                    "<input id=\"ps-ch-scope-search\" class=\"ps-input ps-scope-search-input\" type=\"search\" value=\"" + esc(scopeQuery) + "\" placeholder=\"搜索服务名、分组、主机或 ID...\">" +
                    "<button type=\"button\" class=\"ps-scope-clear-search" + (scopeQueryLower ? "" : " hidden") + "\" data-ps-ch-scope-clear-search=\"1\" aria-label=\"清空搜索\">✕</button>" +
                  "</div>" +
                  "<div class=\"ps-scope-toolbar-actions\">" +
                    "<button type=\"button\" class=\"btn btn-sm\" data-ps-ch-scope-all=\"1\" data-ps-ch-scope-preset=\"down-recovery\">全部故障+恢复</button>" +
                    "<button type=\"button\" class=\"btn btn-sm\" data-ps-ch-scope-preset=\"down-only\">全部仅故障</button>" +
                    "<button type=\"button\" class=\"btn btn-sm\" data-ps-ch-scope-clear=\"1\">清空全部</button>" +
                  "</div>" +
                "</div>" +
                "<div class=\"ps-scope-summary-bar\" data-ps-scope-summary=\"1\">" + esc(scopeSummaryText) + "</div>" +
                "<div class=\"ps-scope-groups\">" + scopeGroupsHtml + "</div>" +
                "<div class=\"ps-scope-empty-search" + (scopeQueryLower && totalVisibleInSearch === 0 ? "" : " hidden") + "\">未找到匹配的监控项，请调整搜索关键词或清空过滤。</div>" +
              "</div>")
            : "<div class=\"ps-hint\">当前暂无可勾选的探活监控项，请先开启实时探活或新增自定义监控。</div>");

      const activeEvents = normalizeChannelEvents(Array.isArray(ec.events) ? ec.events : ["down", "recovery"]);
      const eventDefs = [
        { key: "down", title: i18nT("mon.evDown", null, "宕机"), code: "down", desc: tx("监控服务探活失败或离线时立即触发推送", "Trigger immediately when a monitored service goes down"), tone: "down" },
        { key: "recovery", title: i18nT("mon.evRecovery", null, "恢复"), code: "recovery", desc: tx("离线服务恢复正常响应时发送恢复确认", "Notify when an offline service recovers"), tone: "recovery" },
        { key: "resend", title: i18nT("mon.evResend", null, "周期重发"), code: "resend", desc: tx("服务长时间保持离线状态时按周期再次提醒", "Periodically re-alert while a service remains down"), tone: "resend" }
      ];
      const eventCardsHtml = eventDefs.map(function (ev) {
        const checked = activeEvents.includes(ev.key);
        return "<label class=\"ps-event-card is-" + ev.tone + (checked ? " is-selected" : "") + "\" data-ps-ch-event-card=\"1\">" +
          "<input type=\"checkbox\" class=\"ps-event-checkbox\" data-ps-ch-event=\"" + ev.key + "\" data-ps-ch-ev=\"" + ev.key + "\"" + (checked ? " checked" : "") + ">" +
          "<span class=\"ps-event-card-top\">" +
            "<span class=\"ps-event-card-title-row\">" +
              "<span class=\"ps-event-dot is-" + ev.tone + "\"></span>" +
              "<span class=\"ps-event-title\">" + esc(ev.title) + "</span>" +
              "<span class=\"ps-event-code\">" + esc(ev.code) + "</span>" +
            "</span>" +
            "<span class=\"ps-event-check-mark\" aria-hidden=\"true\">✓</span>" +
          "</span>" +
          "<span class=\"ps-event-desc\">" + esc(ev.desc) + "</span>" +
        "</label>";
      }).join("");
      const selectedEventsCount = eventDefs.filter(function (ev) { return activeEvents.includes(ev.key); }).length;

      let headersVal = "";
      if (typeof cfgObj.headers === "string") {
        headersVal = cfgObj.headers.trim() === "{}" ? "" : cfgObj.headers;
      } else if (cfgObj.headers && typeof cfgObj.headers === "object" && Object.keys(cfgObj.headers).length > 0) {
        headersVal = JSON.stringify(cfgObj.headers);
      }
      const bodyHtml =
        (ec._fromLegacyBot ? "<div class=\"ps-hint\">安全提示：历史飞书 Bot 的 Webhook 与签名密钥在服务端脱敏存储，请重新填入 Webhook URL（及可选密钥）保存为统一渠道，随后可删除旧条目。</div>" : "") +
        "<div class=\"ps-ch-sections\">" +
          "<section class=\"ps-ch-section\">" +
            "<div class=\"ps-ch-section-head ps-ch-section-head--split\">" +
              "<div class=\"ps-ch-section-title-group\">" +
                "<div class=\"ps-ch-section-title-row\"><span class=\"ps-ch-step\">1</span><span class=\"ps-ch-section-title\">" + esc(tx("基础信息与通道连接", "Basic Info & Connection")) + "</span></div>" +
                "<div class=\"ps-ch-section-desc\">" + esc(tx("配置渠道名称、推送平台类型与连接凭据（Webhook / Token / 签名）", "Configure channel name, provider type, and credentials.")) + "</div>" +
              "</div>" +
              "<label class=\"ps-switch-pill\" title=\"" + esc(tx("停用后保留配置但不发送通知", "Keep config saved without sending alerts")) + "\">" +
                "<input id=\"ps-ch-enabled\" type=\"checkbox\"" + (ec.enabled !== false ? " checked" : "") + ">" +
                "<span class=\"ps-switch-track\" aria-hidden=\"true\"></span>" +
                "<span class=\"ps-switch-label\">" + esc(tx("启用此渠道", "Enable Channel")) + "</span>" +
              "</label>" +
            "</div>" +
            "<div class=\"ps-form-grid\">" +
              "<div class=\"ps-field\"><label class=\"ps-label\">" + esc(tx("渠道名称 *", "Channel Name *")) + "</label><input id=\"ps-ch-name\" class=\"ps-input\" value=\"" + esc(ec.name || "") + "\" placeholder=\"" + esc(tx("例如：主力告警群", "e.g. Ops Alerts")) + "\"></div>" +
              "<div class=\"ps-field\"><label class=\"ps-label\">" + esc(tx("渠道类型", "Channel Type")) + "</label><select id=\"ps-ch-type\" class=\"ps-select\"" + (ec.isNew ? "" : " disabled") + ">" + typeOpts + "</select></div>" +
              (fields.includes("url") ? "<div class=\"ps-field span-2\"><label class=\"ps-label\">Webhook / 推送地址 (URL)" + (ec.isNew ? " *" : "（留空保持原有地址）") + "</label><input id=\"ps-ch-url\" class=\"ps-input\" value=\"" + esc(cfgObj.url || "") + "\" placeholder=\"" + esc(ec.urlMasked || "https://...") + "\"></div>" : "") +
              (fields.includes("botToken") ? "<div class=\"ps-field\"><label class=\"ps-label\">Bot Token" + (ec.isNew ? " *" : "（留空保持原值）") + "</label><input id=\"ps-ch-bottoken\" class=\"ps-input\" type=\"password\" autocomplete=\"new-password\" value=\"" + esc(cfgObj.botToken || "") + "\" placeholder=\"" + (ec.hasToken ? "已配置（留空保留）" : "123456:ABC...") + "\"></div>" : "") +
              (fields.includes("chatId") ? "<div class=\"ps-field\"><label class=\"ps-label\">Chat ID *</label><input id=\"ps-ch-chatid\" class=\"ps-input\" value=\"" + esc(cfgObj.chatId || "") + "\" placeholder=\"如 -1001234567890\"></div>" : "") +
              (fields.includes("signingSecret") ? "<div class=\"ps-field\"><label class=\"ps-label\">签名密钥 (可选)</label><input id=\"ps-ch-secret\" class=\"ps-input\" type=\"password\" autocomplete=\"new-password\" value=\"" + esc(cfgObj.signingSecret || "") + "\" placeholder=\"" + (ec.hasSecret ? "已配置（留空保留）" : "留空不启用签名") + "\"></div>" : "") +
              (fields.includes("bearerToken") ? "<div class=\"ps-field\"><label class=\"ps-label\">Bearer Token / 鉴权密钥 (可选)</label><input id=\"ps-ch-bearer\" class=\"ps-input\" type=\"password\" autocomplete=\"new-password\" value=\"" + esc(cfgObj.bearerToken || "") + "\" placeholder=\"" + (ec.hasToken ? "已配置（留空保留）" : "可选") + "\"></div>" : "") +
              (fields.includes("keyword") ? "<div class=\"ps-field\"><label class=\"ps-label\">" + esc(tx("安全关键词", "Security Keyword")) + "</label><input id=\"ps-ch-keyword\" class=\"ps-input\" value=\"" + esc(cfgObj.keyword || "") + "\" placeholder=\"" + esc(tx("选填：若机器人开启安全关键词校验请填写", "Optional: enter if robot keyword verification is enabled")) + "\"></div>" : "") +
              (fields.includes("priority") ? "<div class=\"ps-field\"><label class=\"ps-label\">推送优先级 (1-5)</label><select id=\"ps-ch-priority\" class=\"ps-select\">" + [1, 2, 3, 4, 5].map(function (p) { return "<option value=\"" + p + "\"" + (Number(cfgObj.priority || 3) === p ? " selected" : "") + ">" + p + "</option>"; }).join("") + "</select></div>" : "") +
              (fields.includes("headers") ? "<div class=\"ps-field span-2\"><label class=\"ps-label\">自定义请求头 JSON（可选）</label><input id=\"ps-ch-headers\" class=\"ps-input\" value=\"" + esc(headersVal) + "\" placeholder=\"{&quot;X-Custom&quot;: &quot;value&quot;}\"></div>" : "") +
              (!ec.isNew && (ec.hasSecret || ec.hasToken) ? "<div class=\"ps-field span-2\"><div class=\"ps-checkbox-group\">" + (ec.hasSecret ? "<label class=\"ps-check\"><input id=\"ps-ch-clear-secret\" type=\"checkbox\"" + (ec.clearSecret ? " checked" : "") + ">清除已保存签名密钥</label>" : "") + (ec.hasToken ? "<label class=\"ps-check\"><input id=\"ps-ch-clear-token\" type=\"checkbox\"" + (ec.clearToken ? " checked" : "") + ">清除已保存 Token</label>" : "") + "</div></div>" : "") +
            "</div>" +
          "</section>" +
          "<section class=\"ps-ch-section\">" +
            "<div class=\"ps-ch-section-head ps-ch-section-head--split\">" +
              "<div class=\"ps-ch-section-title-group\">" +
                "<div class=\"ps-ch-section-title-row\"><span class=\"ps-ch-step\">2</span><span class=\"ps-ch-section-title\">订阅模式切换</span>" +
                  (subAll ? "<span class=\"ps-ch-mini-badge\" data-ps-event-count=\"1\">已选 " + selectedEventsCount + " / 3</span>" : "<span class=\"ps-ch-mini-badge\">每卡独立事件</span>") +
                "</div>" +
                "<div class=\"ps-ch-section-desc\">" + (subAll ? "全局模式：以下触发事件将统一作用于门户内全部监控项" : "按卡片精细模式：不再用整条渠道锁死同一组事件，直接在下方每张卡片独立开关故障 / 恢复 / 重发") + "</div>" +
              "</div>" +
              "<div class=\"ps-scope-mode-switch\" role=\"group\" aria-label=\"订阅监控范围模式\">" +
                "<input id=\"ps-ch-sub-all\" class=\"ps-sr-only\" type=\"checkbox\"" + (subAll ? " checked" : "") + ">" +
                "<button type=\"button\" class=\"ps-scope-mode-btn" + (subAll ? " active" : "") + "\" data-ps-ch-scope-mode=\"all\" aria-pressed=\"" + (subAll ? "true" : "false") + "\">🌐 全部监控项 (*)</button>" +
                "<button type=\"button\" class=\"ps-scope-mode-btn" + (!subAll ? " active" : "") + "\" data-ps-ch-scope-mode=\"custom\" aria-pressed=\"" + (!subAll ? "true" : "false") + "\">🎯 按卡片精细设置</button>" +
              "</div>" +
            "</div>" +
            (subAll
              ? ("<div class=\"ps-event-grid\">" + eventCardsHtml + "</div>")
              : "<div class=\"ps-scope-mode-tip\">🎯 已切换为按卡片精细模式：请在下方第 3 区块为每张服务卡片单独开启或关闭 <b>🔴 故障</b>、<b>🟢 恢复</b>、<b>🔁 重发</b>。</div>") +
          "</section>" +
          "<section class=\"ps-ch-section\">" +
            "<div class=\"ps-ch-section-head ps-ch-section-head--split\">" +
              "<div class=\"ps-ch-section-title-group\">" +
                "<div class=\"ps-ch-section-title-row\">" +
                  "<span class=\"ps-ch-step\">3</span>" +
                  "<span class=\"ps-ch-section-title\">" + (subAll ? "全局覆盖范围" : "按卡片精细设置") + "</span>" +
                  "<span class=\"ps-scope-count-pill\" data-ps-scope-count=\"1\">" + esc(scopeCountText) + "</span>" +
                "</div>" +
                "<div class=\"ps-ch-section-desc\">" + (subAll ? "当前渠道对全部监控项生效，无需逐项勾选" : "按门户分组独立配置每张服务卡片的触发事件，支持实时搜索、组级快捷操作与单卡胶囊开关") + "</div>" +
              "</div>" +
            "</div>" +
            scopeBodyHtml +
          "</section>" +
          (function () {
            const sysCatalog = Array.isArray(state.systemTopics) ? state.systemTopics : [];
            if (!sysCatalog.length) return "";
            const sysSubAll = ec.sysSubAll !== undefined ? Boolean(ec.sysSubAll) : isChannelSystemGlobal(ec);
            const sysGlobalEvs = normalizeSystemEventsList(Array.isArray(ec.systemGlobalEvents) ? ec.systemGlobalEvents : ["alert", "recovery"]);
            const sysEventsMap = sysSubAll ? {} : cloneSystemEventsMap(ec.systemEvents || buildSystemEventsMap(ec), false);
            if (!sysSubAll) {
              ec.systemEvents = sysEventsMap;
              ec.systemTopics = Object.keys(sysEventsMap);
            }
            const sysSummaryText = formatSystemEventsSummaryLine(sysEventsMap);
            const sysCountText = sysSubAll ? tx("全部系统通知 (*)", "All system topics (*)") : sysSummaryText;
            const sysEventDefs = [
              { key: "alert", title: getSystemEventLabel("alert"), code: "alert", desc: tx("系统任务失败、巡检异常或关键告警触发时推送", "Trigger when system jobs fail or alerts fire"), tone: "down" },
              { key: "recovery", title: getSystemEventLabel("recovery"), code: "recovery", desc: tx("异常状态恢复正常后发送恢复确认", "Notify when a system alert recovers"), tone: "recovery" },
              { key: "summary", title: getSystemEventLabel("summary"), code: "summary", desc: tx("巡检通过、定时汇总或状态摘要报告", "Periodic summaries and healthy run digests"), tone: "summary" }
            ];
            const sysGlobalCardsHtml = sysEventDefs.map(function (ev) {
              const checked = sysGlobalEvs.includes(ev.key);
              return "<label class=\"ps-event-card is-" + ev.tone + (checked ? " is-selected" : "") + "\" data-ps-sys-event-card=\"1\">" +
                "<input type=\"checkbox\" class=\"ps-event-checkbox\" data-ps-ch-sys-global-ev=\"" + ev.key + "\"" + (checked ? " checked" : "") + ">" +
                "<span class=\"ps-event-card-top\">" +
                  "<span class=\"ps-event-card-title-row\">" +
                    "<span class=\"ps-event-dot is-" + ev.tone + "\"></span>" +
                    "<span class=\"ps-event-title\">" + esc(ev.title) + "</span>" +
                    "<span class=\"ps-event-code\">" + esc(ev.code) + "</span>" +
                  "</span>" +
                  "<span class=\"ps-event-check-mark\" aria-hidden=\"true\">✓</span>" +
                "</span>" +
                "<span class=\"ps-event-desc\">" + esc(ev.desc) + "</span>" +
              "</label>";
            }).join("");
            const sysGrouped = groupSystemTopics(sysCatalog);
            const sysGroupsHtml = sysGrouped.map(function (grp) {
              const grpSelected = grp.items.filter(function (topic) { return Array.isArray(sysEventsMap[topic.id]) && sysEventsMap[topic.id].length > 0; }).length;
              const grpTotal = grp.items.length;
              const topicCardsHtml = grp.items.map(function (topic) {
                const topicEvs = Array.isArray(sysEventsMap[topic.id]) ? sysEventsMap[topic.id] : [];
                const supportedEvs = normalizeSystemEventsList(Array.isArray(topic.events) ? topic.events : ["alert", "recovery"]);
                const checked = topicEvs.length > 0;
                const pillsHtml = supportedEvs.map(function (evKey) {
                  const active = topicEvs.indexOf(evKey) >= 0;
                  const tone = evKey === "alert" ? "is-down" : (evKey === "recovery" ? "is-recovery" : "is-summary");
                  const icon = evKey === "alert" ? "🔴" : (evKey === "recovery" ? "🟢" : "📋");
                  return "<button type=\"button\" class=\"ps-card-ev-pill " + tone + (active ? " is-active" : "") + "\" data-ps-sys-topic=\"" + esc(topic.id) + "\" data-ps-sys-ev=\"" + evKey + "\" aria-pressed=\"" + (active ? "true" : "false") + "\">" + icon + " " + esc(getSystemEventLabel(evKey)) + "</button>";
                }).join("");
                return "<div class=\"ps-scope-card" + (checked ? " is-selected" : "") + "\" data-ps-sys-topic-id=\"" + esc(topic.id) + "\" data-ps-sys-group-id=\"" + esc(grp.id) + "\">" +
                  "<label class=\"ps-scope-card-head\">" +
                    "<input type=\"checkbox\" class=\"ps-scope-checkbox\" data-ps-ch-sys-topic=\"" + esc(topic.id) + "\"" + (checked ? " checked" : "") + ">" +
                    "<span class=\"ps-scope-card-body\">" +
                      "<span class=\"ps-scope-card-name\" title=\"" + esc(topic.name || topic.id) + "\">" + esc(topic.name || topic.id) + "</span>" +
                      (topic.desc ? "<span class=\"ps-sys-topic-desc\">" + esc(topic.desc) + "</span>" : "") +
                    "</span>" +
                  "</label>" +
                  "<div class=\"ps-scope-card-events\" role=\"group\" aria-label=\"" + esc((topic.name || topic.id) + " 触发事件") + "\">" + pillsHtml + "</div>" +
                "</div>";
              }).join("");
              return "<div class=\"ps-scope-group\" data-ps-sys-group=\"" + esc(grp.id) + "\">" +
                "<div class=\"ps-scope-group-head\">" +
                  "<div class=\"ps-scope-group-title-wrap\">" +
                    "<span class=\"ps-scope-group-title\">" + esc(grp.label) + "</span>" +
                    "<span class=\"ps-scope-group-count\" data-ps-sys-group-count=\"" + esc(grp.id) + "\">" + grpSelected + " / " + grpTotal + "</span>" +
                  "</div>" +
                  "<div class=\"ps-scope-group-actions\">" +
                    "<button type=\"button\" class=\"ps-scope-group-btn\" data-ps-ch-sys-group=\"" + esc(grp.id) + "\" data-ps-ch-sys-group-mode=\"all\">" + esc(tx("本组全选", "Select Group")) + "</button>" +
                    "<button type=\"button\" class=\"ps-scope-group-btn is-muted\" data-ps-ch-sys-group=\"" + esc(grp.id) + "\" data-ps-ch-sys-group-mode=\"clear\">" + esc(tx("清空本组", "Clear Group")) + "</button>" +
                  "</div>" +
                "</div>" +
                "<div class=\"ps-scope-grid\">" + topicCardsHtml + "</div>" +
              "</div>";
            }).join("");
            const sysSelectedEvCount = sysEventDefs.filter(function (ev) { return sysGlobalEvs.includes(ev.key); }).length;
            const sysBodyHtml = sysSubAll
              ? ("<div class=\"ps-event-grid\">" + sysGlobalCardsHtml + "</div>" +
                 "<div class=\"ps-scope-all-banner\">" +
                   "<span class=\"ps-scope-all-icon\">🌐</span>" +
                   "<div class=\"ps-scope-all-text\">" +
                     "<div class=\"ps-scope-all-title\">" + esc(tx("当前已订阅全部系统运维通知（*）", "Subscribed to all system notifications (*)")) + "</div>" +
                     "<div class=\"ps-scope-all-desc\">" + esc(tx("上方全局事件将统一覆盖现有 {n} 项系统运维通知；如需按主题精细筛选，请切换为「按通知项精细设置」。", "Global events apply across all {n} system topics; switch to per-topic mode to customize.", { n: sysCatalog.length })) + "</div>" +
                   "</div>" +
                   "<button type=\"button\" class=\"btn btn-sm\" data-ps-ch-sys-mode=\"custom\">" + esc(tx("🎯 切换为按通知项设置", "🎯 Per-Topic Settings")) + "</button>" +
                 "</div>")
              : ("<div class=\"ps-scope-picker\">" +
                   "<div class=\"ps-scope-toolbar\">" +
                     "<div class=\"ps-scope-summary-bar\" data-ps-sys-scope-summary=\"1\">" + esc(sysSummaryText) + "</div>" +
                     "<div class=\"ps-scope-toolbar-actions\">" +
                       "<button type=\"button\" class=\"btn btn-sm\" data-ps-ch-sys-preset=\"alert-only\">" + esc(tx("仅告警", "Alerts Only")) + "</button>" +
                       "<button type=\"button\" class=\"btn btn-sm\" data-ps-ch-sys-preset=\"all\">" + esc(tx("全选", "Select All")) + "</button>" +
                       "<button type=\"button\" class=\"btn btn-sm\" data-ps-ch-sys-clear=\"1\">" + esc(tx("清空", "Clear")) + "</button>" +
                     "</div>" +
                   "</div>" +
                   "<div class=\"ps-scope-groups\">" + sysGroupsHtml + "</div>" +
                 "</div>");
            return "<section class=\"ps-ch-section\" data-ps-sys-section=\"1\">" +
              "<div class=\"ps-ch-section-head ps-ch-section-head--split\">" +
                "<div class=\"ps-ch-section-title-group\">" +
                  "<div class=\"ps-ch-section-title-row\">" +
                    "<span class=\"ps-ch-step\">4</span>" +
                    "<span class=\"ps-ch-section-title\">" + esc(tx("系统运维通知（非服务卡片）", "System Operations Notifications (Non-Card)")) + "</span>" +
                    (sysSubAll ? "<span class=\"ps-ch-mini-badge\" data-ps-sys-event-count=\"1\">" + esc(tx("已选 {n} / 3", "{n} / 3 selected", { n: sysSelectedEvCount })) + "</span>" : "") +
                    "<span class=\"ps-scope-count-pill\" data-ps-sys-scope-count=\"1\">" + esc(sysCountText) + "</span>" +
                  "</div>" +
                  "<div class=\"ps-ch-section-desc\">" + esc(sysSubAll ? tx("全局模式：对全部系统运维事件按所选类型推送", "Global mode: push selected event types for all system topics") : tx("按分组独立配置每项系统运维通知，每项仅展示其支持的事件类型", "Configure each system topic independently by group (only supported events shown)")) + "</div>" +
                "</div>" +
                "<div class=\"ps-scope-mode-switch\" role=\"group\" aria-label=\"" + esc(tx("系统运维通知订阅模式", "System Notification Mode")) + "\">" +
                  "<input id=\"ps-ch-sys-sub-all\" class=\"ps-sr-only\" type=\"checkbox\"" + (sysSubAll ? " checked" : "") + ">" +
                  "<button type=\"button\" class=\"ps-scope-mode-btn" + (sysSubAll ? " active" : "") + "\" data-ps-ch-sys-mode=\"all\" aria-pressed=\"" + (sysSubAll ? "true" : "false") + "\">🌐 " + esc(tx("全部系统通知 (*)", "All System Topics (*)")) + "</button>" +
                  "<button type=\"button\" class=\"ps-scope-mode-btn" + (!sysSubAll ? " active" : "") + "\" data-ps-ch-sys-mode=\"custom\" aria-pressed=\"" + (!sysSubAll ? "true" : "false") + "\">🎯 " + esc(tx("按通知项精细设置", "Per-Topic Settings")) + "</button>" +
                "</div>" +
              "</div>" +
              sysBodyHtml +
            "</section>";
          })() +
        "</div>";
      return wrapEditorDialog({
        isEntering: isEntering,
        wide: true,
        titleHtml: ec.isNew ? esc(tx("新增通知渠道", "Add Notification Channel")) : (esc(tx("编辑通知渠道：", "Edit Channel: ")) + esc(ec.name)),
        subtitleHtml: esc(tx("配置告警推送目标、事件触发条件与订阅监控范围", "Configure alert target, trigger events (Down / Recovery / Resend), and scope.")),
        bodyHtml: bodyHtml,
        footerRightHtml:
          "<button type=\"button\" class=\"btn btn-sm\" data-ps-action=\"cancel-channel\">" + esc(i18nT("common.cancel", null, "取消")) + "</button>" +
          "<button type=\"button\" class=\"btn btn-sm btn-primary\" data-ps-action=\"save-channel\">" + esc(tx("保存渠道", "Save Channel")) + "</button>"
      });
    }

    // 8. Ops Console Command Editor (New / Edit Custom / Override Builtin)
    if (state.editingCommand) {
      const ed = state.editingCommand;
      const ops = getOpsConsoleCfg(cfg);
      const allCats = (Array.isArray(ops.categories) ? ops.categories.slice() : []).sort(function (a, b) { return (a.order || 0) - (b.order || 0); });
      const catOpts = allCats.map(function (c) {
        return "<option value=\"" + esc(c.id) + "\"" + (ed.cat === c.id ? " selected" : "") + ">" + esc((c.icon ? c.icon + " " : "") + (c.label || c.id)) + (c.hidden ? "（已隐藏）" : "") + "</option>";
      }).join("");
      const customShellAllowed = Boolean(rt && rt.capabilities && rt.capabilities.customShell);
      const errHtml = state.editingCommandError
        ? "<div class=\"ps-editor-error\">" + esc(state.editingCommandError) + "</div>"
        : "";
      let bodyHtml = errHtml;
      let footerLeftHtml = "";

      if (ed.isBuiltin) {
        const hiddenSet = new Set(Array.isArray(ops.hiddenBuiltinIds) ? ops.hiddenBuiltinIds : []);
        const isHidden = hiddenSet.has(ed.id);
        const hasOv = Boolean(ops.builtinOverrides && ops.builtinOverrides[ed.id]);
        bodyHtml +=
          "<div class=\"ps-cmd-readonly-box\">" +
            "<div><span class=\"ps-label\">预置指令 ID：</span><code>" + esc(ed.id) + "</code></div>" +
            (ed.origCmd ? "<div><span class=\"ps-label\">原始命令：</span><code>" + esc(ed.origCmd) + "</code></div>" : "") +
          "</div>" +
          "<div class=\"ps-form-grid\">" +
            "<div class=\"ps-field\"><label class=\"ps-label\" for=\"ps-cmd-title\">显示名称 *</label><input id=\"ps-cmd-title\" class=\"ps-input\" maxlength=\"60\" value=\"" + esc(ed.title || "") + "\" placeholder=\"" + esc(ed.origTitle || "") + "\"></div>" +
            "<div class=\"ps-field\"><label class=\"ps-label\" for=\"ps-cmd-cat\">所属分组</label><select id=\"ps-cmd-cat\" class=\"ps-select\">" + catOpts + "</select></div>" +
            "<div class=\"ps-field span-2\"><label class=\"ps-label\" for=\"ps-cmd-desc\">说明描述</label><input id=\"ps-cmd-desc\" class=\"ps-input\" maxlength=\"160\" value=\"" + esc(ed.desc || "") + "\" placeholder=\"" + esc(ed.origDesc || "") + "\"></div>" +
            "<div class=\"ps-field\"><label class=\"ps-check-inline\"><input id=\"ps-cmd-confirm\" type=\"checkbox\"" + (ed.confirm ? " checked" : "") + "> 执行前需要二次确认</label></div>" +
            "<div class=\"ps-field\"><label class=\"ps-check-inline\"><input id=\"ps-cmd-pinned\" type=\"checkbox\"" + (ed.pinned ? " checked" : "") + "> ⭐ 置顶到高频快捷</label></div>" +
          "</div>";
        footerLeftHtml =
          "<button type=\"button\" class=\"btn btn-sm\" data-ps-action=\"toggle-hide-editing-builtin\">" + (isHidden ? "👁 恢复显示" : "🙈 隐藏此预置指令") + "</button>" +
          (hasOv ? "<button type=\"button\" class=\"btn btn-sm\" data-ps-action=\"reset-editing-builtin\">↺ 恢复默认</button>" : "");
      } else {
        const isHttp = ed.kind !== "shell";
        const methodOpts = ["GET", "POST", "PUT", "DELETE"].map(function (m) {
          return "<option value=\"" + m + "\"" + ((ed.method || "POST") === m ? " selected" : "") + ">" + m + "</option>";
        }).join("");
        const shellOpts = [
          { v: "auto", l: "auto（按系统自动选择）" },
          { v: "pwsh", l: "pwsh（PowerShell）" },
          { v: "sh", l: "sh（POSIX Shell）" }
        ].map(function (s) {
          return "<option value=\"" + s.v + "\"" + ((ed.shell || "auto") === s.v ? " selected" : "") + ">" + esc(s.l) + "</option>";
        }).join("");
        bodyHtml +=
          "<div class=\"ps-cmd-kind-picker\" role=\"group\" aria-label=\"指令类型\">" +
            "<button type=\"button\" class=\"ps-kind-btn" + (isHttp ? " active" : "") + "\" data-ps-cmd-kind=\"http\">🌐 HTTP Webhook / API<span class=\"ps-kind-sub\">调用任意 HTTP/HTTPS 接口，始终可用</span></button>" +
            "<button type=\"button\" class=\"ps-kind-btn" + (!isHttp ? " active" : "") + "\" data-ps-cmd-kind=\"shell\">💻 本机 Shell 命令<span class=\"ps-kind-sub\">在宿主机流式执行命令并实时回显日志</span></button>" +
          "</div>" +
          (!isHttp && !customShellAllowed
            ? "<div class=\"ps-alert-warn\">⚠️ 当前部署未开启本机 Shell 执行权限（<code>capabilities.customShell = false</code>）。保存后如需运行本机 Shell 命令，请开启门户鉴权（非 <code>none</code> 模式）或设置环境变量 <code>PORTAL_ALLOW_CUSTOM_SHELL=1</code> 并重启服务；HTTP Webhook / API 指令不受影响。</div>"
            : "") +
          "<div class=\"ps-form-grid\">" +
            "<div class=\"ps-field\"><label class=\"ps-label\" for=\"ps-cmd-title\">指令名称 *</label><input id=\"ps-cmd-title\" class=\"ps-input\" maxlength=\"60\" value=\"" + esc(ed.title || "") + "\" placeholder=\"例如：触发 CI 部署 / 重启 Nginx\"></div>" +
            "<div class=\"ps-field\"><label class=\"ps-label\" for=\"ps-cmd-cat\">所属分组 *</label><select id=\"ps-cmd-cat\" class=\"ps-select\">" + catOpts + "</select></div>" +
            "<div class=\"ps-field\"><label class=\"ps-label\" for=\"ps-cmd-slug\">指令 ID（custom: 前缀）</label><div class=\"ps-input-prefix-wrap\"><span class=\"ps-input-prefix\">custom:</span><input id=\"ps-cmd-slug\" class=\"ps-input\" maxlength=\"48\" value=\"" + esc(ed.slug || "") + "\"" + (ed.isNew ? "" : " disabled") + " placeholder=\"留空自动生成，如 deploy-prod\"></div></div>" +
            "<div class=\"ps-field\"><label class=\"ps-label\" for=\"ps-cmd-timeout\">超时时间（5–300 秒）</label><input id=\"ps-cmd-timeout\" class=\"ps-input\" type=\"number\" min=\"5\" max=\"300\" value=\"" + esc(ed.timeoutSec != null ? ed.timeoutSec : 60) + "\"></div>" +
            "<div class=\"ps-field span-2\"><label class=\"ps-label\" for=\"ps-cmd-desc\">说明描述</label><input id=\"ps-cmd-desc\" class=\"ps-input\" maxlength=\"200\" value=\"" + esc(ed.desc || "") + "\" placeholder=\"简短说明该指令的用途与影响\"></div>" +
          "</div>" +
          (isHttp
            ? ("<div class=\"ps-form-grid\" style=\"margin-top:10px\">" +
                "<div class=\"ps-field\"><label class=\"ps-label\" for=\"ps-cmd-method\">HTTP 方法</label><select id=\"ps-cmd-method\" class=\"ps-select\">" + methodOpts + "</select></div>" +
                "<div class=\"ps-field\"><label class=\"ps-label\" for=\"ps-cmd-url\">目标 URL *</label><input id=\"ps-cmd-url\" class=\"ps-input\" value=\"" + esc(ed.url || "") + "\" placeholder=\"https://example.com/webhook\"></div>" +
                "<div class=\"ps-field span-2\"><label class=\"ps-label\" for=\"ps-cmd-headers\">可选 JSON 请求头（最多 8 项）</label><textarea id=\"ps-cmd-headers\" class=\"ps-textarea\" rows=\"3\" placeholder=\"{&quot;Authorization&quot;: &quot;Bearer ...&quot;, &quot;Content-Type&quot;: &quot;application/json&quot;}\">" + esc(ed.headersText || "") + "</textarea><div class=\"ps-hint\">留空则不附带自定义头；若某项为 <code>[REDACTED]</code> 表示保留已保存的敏感值。</div></div>" +
                "<div class=\"ps-field span-2\"><label class=\"ps-label\" for=\"ps-cmd-body\">可选请求体 Body（非 GET 时有效，≤ 8KB）</label><textarea id=\"ps-cmd-body\" class=\"ps-textarea\" rows=\"3\"" + ((ed.method || "POST") === "GET" ? " disabled placeholder=\"GET 请求不发送请求体\"" : " placeholder=\"{&quot;action&quot;:&quot;deploy&quot;}\"") + ">" + esc((ed.method || "POST") === "GET" ? "" : (ed.body || "")) + "</textarea></div>" +
              "</div>")
            : ("<div class=\"ps-form-grid\" style=\"margin-top:10px\">" +
                "<div class=\"ps-field span-2\"><label class=\"ps-label\" for=\"ps-cmd-shell-command\">Shell 命令文本 *（≤ 1000 字符）</label><textarea id=\"ps-cmd-shell-command\" class=\"ps-textarea\" rows=\"3\" maxlength=\"1000\" placeholder=\"例如：docker compose ps 或 git status -sb\">" + esc(ed.command || "") + "</textarea></div>" +
                "<div class=\"ps-field\"><label class=\"ps-label\" for=\"ps-cmd-cwd\">工作目录（可选）</label><input id=\"ps-cmd-cwd\" class=\"ps-input\" maxlength=\"260\" value=\"" + esc(ed.cwd || "") + "\" placeholder=\"留空使用门户默认目录\"></div>" +
                "<div class=\"ps-field\"><label class=\"ps-label\" for=\"ps-cmd-shell-type\">Shell 类型</label><select id=\"ps-cmd-shell-type\" class=\"ps-select\">" + shellOpts + "</select></div>" +
              "</div>")) +
          "<div class=\"ps-form-grid\" style=\"margin-top:10px\">" +
            "<div class=\"ps-field\"><label class=\"ps-check-inline\"><input id=\"ps-cmd-confirm\" type=\"checkbox\"" + (ed.confirm ? " checked" : "") + "> 执行前需要二次确认</label></div>" +
            "<div class=\"ps-field\"><label class=\"ps-check-inline\"><input id=\"ps-cmd-pinned\" type=\"checkbox\"" + (ed.pinned ? " checked" : "") + "> ⭐ 加入高频快捷置顶</label></div>" +
          "</div>";
        if (!ed.isNew) {
          footerLeftHtml = "<button type=\"button\" class=\"btn btn-sm btn-danger\" data-ps-action=\"delete-editing-command\">🗑 删除指令</button>";
        }
      }

      return wrapEditorDialog({
        isEntering: isEntering,
        wide: !ed.isBuiltin,
        titleHtml: ed.isNew ? "新增运维指令" : (ed.isBuiltin ? ("自定义预置指令：" + esc(ed.origTitle || ed.id)) : ("编辑指令：" + esc(ed.title || ed.id))),
        subtitleHtml: ed.isBuiltin ? "覆盖预置指令的标题、分组、说明或将其隐藏；随时可一键恢复默认" : "配置 HTTP Webhook / API 或本机 Shell 命令，保存后立即在控制台可用",
        bodyHtml: bodyHtml,
        footerLeftHtml: footerLeftHtml,
        footerRightHtml:
          "<button type=\"button\" class=\"btn btn-sm\" data-ps-action=\"close-editor\">取消</button>" +
          "<button type=\"button\" class=\"btn btn-sm btn-primary\" data-ps-action=\"save-command\"" + (state.busy ? " disabled" : "") + ">" + (state.busy ? "保存中..." : "💾 保存指令") + "</button>"
      });
    }

    // 9. Ops Console Categories Manager Dialog
    if (state.editingConsoleCats) {
      const list = state.editingConsoleCats;
      const errHtml = state.editingConsoleCatsError
        ? "<div class=\"ps-editor-error\">" + esc(state.editingConsoleCatsError) + "</div>"
        : "";
      const rowsHtml = list.map(function (c, idx) {
        return (
          "<div class=\"ps-ccat-row" + (c.hidden ? " is-hidden" : "") + "\" data-ps-ccat-idx=\"" + idx + "\">" +
            "<input class=\"ps-input ps-ccat-icon\" data-ps-ccat-field=\"icon\" data-ps-ccat-i=\"" + idx + "\" maxlength=\"16\" value=\"" + esc(c.icon || "") + "\" placeholder=\"图标\" title=\"图标 / Emoji\">" +
            "<input class=\"ps-input ps-ccat-label\" data-ps-ccat-field=\"label\" data-ps-ccat-i=\"" + idx + "\" maxlength=\"32\" value=\"" + esc(c.label || "") + "\" placeholder=\"分组名称 *\">" +
            "<input class=\"ps-input ps-ccat-id\" data-ps-ccat-field=\"id\" data-ps-ccat-i=\"" + idx + "\" maxlength=\"32\" value=\"" + esc(c.id || "") + "\"" + (c._isNew ? "" : " disabled") + " placeholder=\"分组 ID (如 deploy)\">" +
            "<div class=\"ps-ccat-ops\">" +
              "<button type=\"button\" class=\"btn btn-sm\" data-ps-ccat-draft-move=\"" + idx + ":-1\"" + (idx === 0 ? " disabled" : "") + " title=\"上移\">↑</button>" +
              "<button type=\"button\" class=\"btn btn-sm\" data-ps-ccat-draft-move=\"" + idx + ":1\"" + (idx === list.length - 1 ? " disabled" : "") + " title=\"下移\">↓</button>" +
              "<button type=\"button\" class=\"btn btn-sm\" data-ps-ccat-draft-toggle=\"" + idx + "\" title=\"" + (c.hidden ? "取消隐藏" : "隐藏分组") + "\">" + (c.hidden ? "🙈" : "👁") + "</button>" +
              "<button type=\"button\" class=\"btn btn-sm btn-danger\" data-ps-ccat-draft-del=\"" + idx + "\"" + (list.length <= 1 ? " disabled title=\"至少保留 1 个分类\"" : " title=\"删除分组\"") + ">🗑</button>" +
            "</div>" +
          "</div>"
        );
      }).join("");
      const bodyHtml =
        errHtml +
        "<div class=\"ps-hint\" style=\"margin-bottom:8px\">调整分类图标、名称、顺序与可见性；删除分类后，该分类下的指令将自动归入第一个分类（至少保留 1 个分类）。</div>" +
        "<div class=\"ps-ccat-list\">" + rowsHtml + "</div>" +
        "<div style=\"margin-top:10px\"><button type=\"button\" class=\"btn btn-sm\" data-ps-action=\"add-console-cat-draft\"" + (list.length >= 24 ? " disabled" : "") + ">+ 新增分类</button></div>";
      return wrapEditorDialog({
        isEntering: isEntering,
        wide: true,
        titleHtml: "📁 管理运维控制台分组",
        subtitleHtml: "共 " + list.length + " 个分类（最多 24 个）",
        bodyHtml: bodyHtml,
        footerRightHtml:
          "<button type=\"button\" class=\"btn btn-sm\" data-ps-action=\"close-editor\">取消</button>" +
          "<button type=\"button\" class=\"btn btn-sm btn-primary\" data-ps-action=\"save-console-cats\"" + (state.busy ? " disabled" : "") + ">" + (state.busy ? "保存中..." : "💾 保存分组") + "</button>"
      });
    }

    return "";
  }

  // ==========================================================================
  // Main Settings Modal Render
  // ==========================================================================
  function render() {
    const host = getHostEl();
    if (!host) return;
    const activeEditorKey = getActiveEditorKey();
    if (!state.open && !activeEditorKey) {
      host.innerHTML = "";
      state.lastRenderedTab = null;
      state.lastEditorKey = null;
      return;
    }
    const pc = getPC();
    if (!pc) return;
    const cfg = pc.get();
    const rt = pc.getRuntime();

    const hasQS = typeof host.querySelector === "function";
    const hasQSA = typeof host.querySelectorAll === "function";
    const prevEditorBodyEl = hasQS ? host.querySelector(".ps-editor-body") : null;
    const prevEditorScroll = prevEditorBodyEl ? (prevEditorBodyEl.scrollTop || 0) : 0;
    const isEditorEntering = Boolean(activeEditorKey && activeEditorKey !== state.lastEditorKey);
    const editorModalHtml = activeEditorKey ? renderActiveEditorModal(cfg, rt, isEditorEntering) : "";

    // Standalone centered editor modal mode (opened directly from Ops Console without opening full Settings)
    if (!state.open) {
      host.innerHTML = editorModalHtml;
      if (hasQS) {
        const nextEditorBodyEl = host.querySelector(".ps-editor-body");
        if (nextEditorBodyEl) {
          nextEditorBodyEl.scrollTop = (activeEditorKey && activeEditorKey === state.lastEditorKey) ? prevEditorScroll : 0;
        }
      }
      state.lastEditorKey = activeEditorKey;
      return;
    }

    const sameTab = state.lastRenderedTab === state.tab;
    const prevBodyEl = hasQS ? host.querySelector(".ps-body") : null;
    const prevContentEl = hasQS ? host.querySelector(".ps-content") : null;
    const prevSidebarEl = hasQS ? host.querySelector(".ps-sidebar") : null;
    const prevBodyScroll = prevBodyEl ? (prevBodyEl.scrollTop || 0) : 0;
    const prevContentScroll = prevContentEl ? (prevContentEl.scrollTop || 0) : 0;
    const prevSidebarScroll = prevSidebarEl ? (prevSidebarEl.scrollTop || 0) : 0;
    const prevOpenDetails = [];
    if (sameTab && hasQSA) {
      host.querySelectorAll("details").forEach(function (d, idx) {
        if (d.open) prevOpenDetails.push(idx);
      });
    }

    let bodyHtml = "";
    if (state.tab === "site") bodyHtml = renderSiteTab();
    else if (state.tab === "modules") bodyHtml = renderModulesTab();
    else if (state.tab === "cards") bodyHtml = renderCardsTab();
    else if (state.tab === "integrations") bodyHtml = renderIntegrationsTab();
    else if (state.tab === "monitor") bodyHtml = renderMonitorTab();
    else if (state.tab === "backup") bodyHtml = renderBackupTab();

    const navHtml = NAV_TABS.map(function (t) {
      return "<button type=\"button\" class=\"ps-nav-btn" + (state.tab === t.id ? " active" : "") + "\" data-ps-tab=\"" + t.id + "\"><span class=\"ps-nav-ico\">" + t.icon + "</span><span>" + esc(i18nT(t.key, null, t.label)) + "</span></button>";
    }).join("");

    host.innerHTML = (
      "<div id=\"portal-settings-backdrop\" class=\"ps-backdrop open\" role=\"presentation\">" +
        "<div class=\"ps-modal\" role=\"dialog\" aria-modal=\"true\" aria-labelledby=\"ps-dialog-title\">" +
          "<div class=\"ps-header\">" +
            "<div class=\"ps-header-left\">" +
              "<span id=\"ps-dialog-title\" class=\"ps-header-title\">" + esc(i18nT("settings.title", null, "⚙ 门户设置中心")) + "</span>" +
              "<span class=\"ps-header-badge\">" + esc(cfg.profile) + (rt && rt.standalone ? esc(i18nT("settings.standaloneBadge", null, " · 独立版")) : "") + "</span>" +
            "</div>" +
            "<div class=\"ps-row\">" +
              "<button type=\"button\" class=\"btn btn-sm\" data-ps-action=\"open-onboard\">" + esc(i18nT("settings.openOnboard", null, "✨ 引导向导")) + "</button>" +
              "<button type=\"button\" class=\"btn btn-sm\" data-ps-action=\"close-settings\" aria-label=\"" + esc(i18nT("settings.closeAria", null, "关闭设置中心")) + "\">" + esc(i18nT("settings.closeBtn", null, "✕ 关闭")) + "</button>" +
            "</div>" +
          "</div>" +
          "<div class=\"ps-body\">" +
            "<nav class=\"ps-sidebar\" aria-label=\"" + esc(i18nT("settings.sidebarAria", null, "设置分类")) + "\">" +
              navHtml +
              "<div class=\"ps-sidebar-footer\">" +
                "<div>API: " + esc(pc.getApiBase()) + "</div>" +
                "<div>" + esc(i18nT("settings.escHint", null, "按 Esc 随时关闭")) + "</div>" +
              "</div>" +
            "</nav>" +
            "<div id=\"ps-content-scroll\" class=\"ps-content\">" + bodyHtml + "</div>" +
          "</div>" +
        "</div>" +
      "</div>" +
      editorModalHtml
    );

    if (sameTab && prevOpenDetails.length && hasQSA) {
      const nextDetails = host.querySelectorAll("details");
      prevOpenDetails.forEach(function (idx) {
        if (nextDetails[idx]) nextDetails[idx].open = true;
      });
    }
    if (hasQS) {
      const nextBodyEl = host.querySelector(".ps-body");
      const nextContentEl = host.querySelector(".ps-content");
      const nextSidebarEl = host.querySelector(".ps-sidebar");
      const nextEditorBodyEl = host.querySelector(".ps-editor-body");
      if (sameTab) {
        if (nextBodyEl) nextBodyEl.scrollTop = prevBodyScroll;
        if (nextContentEl) nextContentEl.scrollTop = prevContentScroll;
      } else {
        if (nextBodyEl) nextBodyEl.scrollTop = 0;
        if (nextContentEl) nextContentEl.scrollTop = 0;
      }
      if (nextSidebarEl) nextSidebarEl.scrollTop = prevSidebarScroll;
      if (nextEditorBodyEl) {
        nextEditorBodyEl.scrollTop = (activeEditorKey && activeEditorKey === state.lastEditorKey) ? prevEditorScroll : 0;
      }
    }
    state.lastRenderedTab = state.tab;
    state.lastEditorKey = activeEditorKey;
  }

  // ==========================================================================
  // 3-Step Onboarding Wizard
  // ==========================================================================
  const ONBOARD_QUICK_BOOKMARKS = [
    { name: "GitHub", url: "https://github.com", desc: "代码托管与开源社区", icon: "emoji:🐙" },
    { name: "Cloudflare", url: "https://dash.cloudflare.com", desc: "DNS 与边缘网络控制台", icon: "emoji:☁️" },
    { name: "Docker Hub", url: "https://hub.docker.com", desc: "容器镜像仓库", icon: "emoji:🐳" },
    { name: "Tailscale", url: "https://login.tailscale.com/admin", desc: "私网组网管理后台", icon: "emoji:🔐" }
  ];

  function openOnboarding() {
    const pc = getPC();
    if (!pc) return;
    const cfg = pc.get();
    state.onboardOpen = true;
    state.onboardStep = 1;
    state.onboardPreset = "homelab-monitor";
    state.onboardSite = Object.assign({}, cfg.site);
    state.onboardBookmarks = [];
    renderOnboarding();
  }

  function closeOnboarding(dismissPersist) {
    state.onboardOpen = false;
    const host = getOnboardHostEl();
    if (host) host.innerHTML = "";
    const pc = getPC();
    if (pc) pc.applyVisuals(pc.get().site);
    if (dismissPersist && pc) {
      pc.patch({ onboarding: { dismissed: true } }).catch(function () {});
    }
  }

  function renderOnboarding() {
    const host = getOnboardHostEl();
    if (!host) return;
    if (!state.onboardOpen) { host.innerHTML = ""; return; }
    const onboardPresets = (Array.isArray(state.presets) && state.presets.length ? state.presets.map(localizePreset) : getFallbackPresets());
    if (!onboardPresets.some(function (p) { return p.id === state.onboardPreset; })) {
      state.onboardPreset = onboardPresets[0] ? onboardPresets[0].id : "homelab-monitor";
    }
    const s = state.onboardSite || {};
    let stepHtml = "";

    if (state.onboardStep === 1) {
      stepHtml = (
        "<div class=\"ps-section-title\">" + esc(tx("第 1 步：选择最适合你的使用场景", "Step 1: Choose Your Setup Preset")) + "</div>" +
        "<div class=\"ps-section-desc\">" + esc(tx("随时可在「⚙ 设置中心」中自由启停任意单个模块", "You can enable or disable any module anytime in Settings Center.")) + "</div>" +
        "<div class=\"ps-preset-grid\">" +
          onboardPresets.map(function (p) {
            const active = state.onboardPreset === p.id ? " active" : "";
            return "<div class=\"ps-preset-card" + active + "\" data-ob-preset=\"" + esc(p.id) + "\" style=\"cursor:pointer\">" +
              "<div class=\"ps-preset-head\"><span class=\"ps-preset-name\">" + esc(p.name) + "</span><span class=\"ps-tag\">" + esc(p.badge) + "</span></div>" +
              "<div class=\"ps-preset-desc\">" + esc(p.desc) + "</div>" +
            "</div>";
          }).join("") +
        "</div>"
      );
    } else if (state.onboardStep === 2) {
      stepHtml = (
        "<div class=\"ps-section-title\">" + esc(tx("第 2 步：定制站点名称与视觉风格", "Step 2: Customize Branding & Theme")) + "</div>" +
        "<div class=\"ps-section-desc\">" + esc(tx("修改会实时反映在背景页面中", "Changes preview live in the background.")) + "</div>" +
        "<div class=\"ps-form-grid\">" +
          "<div class=\"ps-field\"><label class=\"ps-label\">" + esc(tx("站点名称", "Site Title")) + "</label><input id=\"ob-title\" class=\"ps-input\" value=\"" + esc(s.title || "") + "\" placeholder=\"" + esc(tx("例如：我的导航台", "e.g. My Homelab")) + "\"></div>" +
          "<div class=\"ps-field\"><label class=\"ps-label\">Logo Emoji</label><input id=\"ob-emoji\" class=\"ps-input\" value=\"" + esc(s.logoEmoji || "") + "\" placeholder=\"🚀 / 🏠 / 🌐\" maxlength=\"8\"></div>" +
          "<div class=\"ps-field\"><div class=\"ps-label\">" + esc(tx("外观主题", "Theme")) + "</div><div class=\"ps-seg\">" +
            [["dark", tx("深色", "Dark")], ["light", tx("浅色", "Light")], ["system", tx("自动", "Auto")]].map(function (it) {
              return "<button type=\"button\" class=\"ps-seg-btn" + (s.theme === it[0] ? " active" : "") + "\" data-ob-theme=\"" + it[0] + "\">" + esc(it[1]) + "</button>";
            }).join("") +
          "</div></div>" +
          "<div class=\"ps-field\"><div class=\"ps-label\">" + esc(tx("强调色", "Accent Color")) + "</div><div class=\"ps-swatch-grid\">" +
            getAccentSwatches().map(function (sw) {
              const act = String(s.accentColor || "").toLowerCase() === sw.hex ? " active" : "";
              return "<button type=\"button\" class=\"ps-swatch" + act + "\" data-ob-accent=\"" + esc(sw.hex) + "\" style=\"background:" + esc(sw.hex) + "\"></button>";
            }).join("") +
          "</div></div>" +
        "</div>"
      );
    } else {
      const quickBtns = ONBOARD_QUICK_BOOKMARKS.map(function (q, i) {
        return "<button type=\"button\" class=\"btn btn-sm\" data-ob-quick-bm=\"" + i + "\">+ " + esc(q.name) + "</button>";
      }).join("");
      const listHtml = state.onboardBookmarks.length ? state.onboardBookmarks.map(function (b, i) {
        return "<div class=\"ps-list-item\"><div class=\"ps-list-main\"><div class=\"ps-list-title\">" + esc(b.name) + "</div><div class=\"ps-list-meta\">" + esc(b.url) + "</div></div><button type=\"button\" class=\"btn btn-sm btn-danger\" data-ob-del-bm=\"" + i + "\">" + esc(tx("移除", "Remove")) + "</button></div>";
      }).join("") : "<div class=\"ps-hint\">" + esc(tx("可点上方快捷按钮一键加入，或直接填写网址添加（也可先完成，稍后在设置中心添加）。", "Pick a template above or enter any URL (you can also finish now and add later).")) + "</div>";
      stepHtml = (
        "<div class=\"ps-section-title\">" + esc(tx("第 3 步：快速添加几个常用书签", "Step 3: Add Quick Bookmarks (Optional)")) + "</div>" +
        "<div class=\"ps-row\">" + quickBtns + "</div>" +
        "<div class=\"ps-row\">" +
          "<input id=\"ob-bm-name\" class=\"ps-input\" style=\"flex:1;min-width:120px\" placeholder=\"" + esc(tx("书签名称", "Bookmark name")) + "\">" +
          "<input id=\"ob-bm-url\" class=\"ps-input\" style=\"flex:2;min-width:180px\" placeholder=\"https://...\">" +
          "<button type=\"button\" class=\"btn btn-sm btn-primary\" data-ob-action=\"add-bm\">" + esc(i18nT("common.add", null, "添加")) + "</button>" +
        "</div>" +
        "<div class=\"ps-list\">" + listHtml + "</div>"
      );
    }

    const stepsBar = [[1, i18nT("onboard.step1", null, "1. 选场景")], [2, i18nT("onboard.step2", null, "2. 品牌与主题")], [3, i18nT("onboard.step3", null, "3. 常用书签")]].map(function (st) {
      const cls = state.onboardStep === st[0] ? " active" : (state.onboardStep > st[0] ? " done" : "");
      return "<span class=\"ps-step-pill" + cls + "\">" + esc(st[1]) + "</span>";
    }).join("");

    host.innerHTML = (
      "<div id=\"portal-onboard-backdrop\" class=\"ps-backdrop open\" role=\"presentation\">" +
        "<div class=\"ps-modal ps-onboard-modal\" role=\"dialog\" aria-modal=\"true\" aria-labelledby=\"ps-ob-title\">" +
          "<div class=\"ps-header\">" +
            "<div class=\"ps-header-left\"><span id=\"ps-ob-title\" class=\"ps-header-title\">" + esc(i18nT("onboard.title", null, "✨ 欢迎使用个人门户 · 快速初始化")) + "</span></div>" +
            "<button type=\"button\" class=\"btn btn-sm\" data-ob-action=\"skip\">" + esc(i18nT("onboard.skip", null, "跳过引导")) + "</button>" +
          "</div>" +
          "<div class=\"ps-steps-bar\">" + stepsBar + "</div>" +
          "<div class=\"ps-content\">" + stepHtml + "</div>" +
          "<div class=\"ps-onboard-footer\">" +
            "<div>" + (state.onboardStep > 1 ? "<button type=\"button\" class=\"btn btn-sm\" data-ob-action=\"prev\">" + esc(i18nT("onboard.prev", null, "← 上一步")) + "</button>" : "") + "</div>" +
            "<div class=\"ps-row\">" +
              (state.onboardStep < 3 ? "<button type=\"button\" class=\"btn btn-sm btn-primary\" data-ob-action=\"next\">" + esc(i18nT("onboard.next", null, "下一步 →")) + "</button>" : "<button type=\"button\" class=\"btn btn-sm btn-primary\" data-ob-action=\"finish\"" + (state.busy ? " disabled" : "") + ">" + esc(state.busy ? i18nT("onboard.applying", null, "正在应用...") : i18nT("onboard.finish", null, "🎉 完成并进入首页")) + "</button>") +
            "</div>" +
          "</div>" +
        "</div>" +
      "</div>"
    );
  }

  async function finishOnboarding() {
    const pc = getPC();
    if (!pc || state.busy) return;
    state.busy = true;
    renderOnboarding();
    try {
      await pc.applyPreset(state.onboardPreset, { preserveSite: true, preserveCards: true });
      const cfg = pc.get();
      const defaultGrp = (cfg.groups && cfg.groups[0] && cfg.groups[0].id) || "sovereign";
      const nextBookmarks = (cfg.cards && Array.isArray(cfg.cards.bookmarks) ? cfg.cards.bookmarks.slice() : []);
      state.onboardBookmarks.forEach(function (b, idx) {
        nextBookmarks.push({
          id: "bm-" + Date.now().toString(36) + "-" + idx,
          group: defaultGrp,
          name: b.name,
          desc: b.desc || "",
          url: b.url,
          icon: b.icon || "",
          iconBg: "linear-gradient(135deg,#0ea5e9,#6366f1)",
          badge: "",
          tags: [],
          openInNewTab: true
        });
      });
      await pc.patch({
        site: Object.assign({}, cfg.site, state.onboardSite || {}),
        cards: Object.assign({}, cfg.cards, { bookmarks: nextBookmarks }),
        onboarding: { completed: true, dismissed: false }
      });
      state.busy = false;
      closeOnboarding(false);
      toast("初始化配置已生效！");
    } catch (e) {
      state.busy = false;
      toast("保存引导配置失败：" + ((e && e.message) || "未知错误"));
      renderOnboarding();
    }
  }

  // ==========================================================================
  // Actions & Persistence Handlers
  // ==========================================================================
  function open(initialTab, opts) {
    if (!getPC()) return;
    state.open = true;
    const resolved = resolveTabId(initialTab);
    if (resolved) state.tab = resolved;
    if (opts && typeof opts === "object" && opts.subtab) {
      if (state.tab === "cards" && (opts.subtab === "catalog" || opts.subtab === "commands")) {
        state.cardsSubtab = opts.subtab;
      }
    }
    initSiteDraft();
    initTelemetryDraft();
    initIntegrationsDraft();
    render();
    if (state.tab === "modules") loadPresetsIfNeeded();
    if (state.tab === "monitor") loadChannels();
    if (state.tab === "integrations" && !state.integrationsStatus) loadIntegrationsStatus(true);
  }

  function close() {
    if (!state.open) return;
    state.open = false;
    if (state.siteDirty && getPC()) {
      getPC().applyVisuals(getPC().get().site);
    }
    state.siteDirty = false;
    state.integrationsDirty = false;
    clearAllEditors();
    render();
  }

  function openBookmarkEditor(bookmarkId) {
    const pc = getPC();
    if (!pc) return;
    const cfg = pc.get();
    const bm = (cfg.cards && cfg.cards.bookmarks || []).find(function (b) { return b.id === bookmarkId; });
    clearAllEditors();
    if (bm) {
      const parsed = parseBookmarkIconMode(bm.icon);
      state.editingBookmark = Object.assign({ isNew: false, _iconMode: parsed.mode, _iconVal: parsed.val, _iconTouched: false }, bm);
    } else {
      const defGrp = (cfg.groups && cfg.groups[0] && cfg.groups[0].id) || "sovereign";
      state.editingBookmark = { isNew: true, id: "", group: defGrp, name: "", desc: "", url: "", icon: "", iconBg: ICON_BG_PRESETS[0].bg, badge: "", tags: [], openInNewTab: true, _iconMode: "auto", _iconVal: "", _iconTouched: false };
    }
    if (!state.open) {
      open("cards");
    } else {
      state.tab = "cards";
      render();
    }
  }

  function openMonitorEditor(monitorId) {
    const pc = getPC();
    const pm = window.PortalMonitor || null;
    if (!pc || !pm || !monitorId) return;
    const allUser = typeof pm.getAllUserMonitors === "function"
      ? pm.getAllUserMonitors({ includeHidden: true })
      : (typeof pm.getCustomServices === "function" ? pm.getCustomServices({ includeHidden: true }) : []);
    const m = (Array.isArray(allUser) ? allUser : []).find(function (x) { return x && x.id === monitorId; });
    if (!m) { toast(tx("未找到对应的监控卡片", "Monitor card not found")); return; }
    const rawMon = typeof pm.getMonitor === "function" ? pm.getMonitor(monitorId) : null;
    const cfg = pc.get();
    const defGrp = (cfg.groups && cfg.groups[0] && cfg.groups[0].id) || "services";
    const parsed = parseMonitorIconMode(m.icon);
    clearAllEditors();
    state.editingMonitor = {
      id: m.id,
      name: m.name || "",
      desc: m.desc || "",
      linkUrl: (typeof m.linkUrl === "string" && m.linkUrl.trim()) ? m.linkUrl.trim() : ((m.url && m.probeUrl && m.url !== m.probeUrl) ? m.url : ""),
      url: (typeof m.probeUrl === "string" && m.probeUrl.trim()) ? m.probeUrl.trim() : ((rawMon && rawMon.url) || m.url || ""),
      type: (m.type === "tcp" || (rawMon && rawMon.type === "tcp")) ? "tcp" : "http",
      group: m.group || defGrp,
      host: m.host || "",
      hostChip: m.hostChip || "",
      auth: m.auth || "",
      tags: Array.isArray(m.tags) ? m.tags.slice() : [],
      icon: m.icon || "",
      iconBg: (typeof m.iconBg === "string" ? m.iconBg : (m.bg || "")),
      _iconMode: parsed.mode,
      _iconVal: parsed.val,
      _iconTouched: false
    };
    if (!state.open) {
      open("cards");
    } else {
      state.tab = "cards";
      render();
    }
  }

  function openChannelEditor(channelId) {
    const pc = getPC();
    if (!pc) return;
    function activateEdit(cid) {
      const found = state.channels.find(function (c) { return c && c.id === cid; });
      if (!found) return false;
      clearAllEditors();
      initEditingChannelFromItem(found);
      render();
      return true;
    }
    open("monitor");
    if (channelId) {
      if (!activateEdit(channelId)) {
        state.pendingEditChannelId = channelId;
        loadChannels().then(function () {
          if (state.pendingEditChannelId === channelId) {
            state.pendingEditChannelId = null;
            activateEdit(channelId);
          }
        }).catch(function () {});
      }
    }
  }

  function openCommandEditor(cmdIdOrNull, defaultCatId) {
    const pc = getPC();
    if (!pc) return;
    const cfg = pc.get();
    const ops = getOpsConsoleCfg(cfg);
    const allCats = (Array.isArray(ops.categories) ? ops.categories.slice() : []).sort(function (a, b) { return (a.order || 0) - (b.order || 0); });
    const validCatSet = new Set(allCats.map(function (c) { return c.id; }));
    const fallbackCat = (defaultCatId && validCatSet.has(defaultCatId))
      ? defaultCatId
      : ((allCats.find(function (c) { return !c.hidden; }) || allCats[0] || { id: "system" }).id);
    const pinnedSet = new Set(Array.isArray(ops.pinnedIds) ? ops.pinnedIds : []);
    clearAllEditors();

    if (!cmdIdOrNull) {
      state.editingCommand = {
        isNew: true,
        isBuiltin: false,
        id: "",
        slug: "",
        kind: "http",
        title: "",
        cat: fallbackCat,
        desc: "",
        method: "POST",
        url: "",
        headersText: "",
        body: "",
        command: "",
        cwd: "",
        shell: "auto",
        timeoutSec: 60,
        confirm: false,
        pinned: false
      };
      render();
      return;
    }

    const customFound = (Array.isArray(ops.customCommands) ? ops.customCommands : []).find(function (c) { return c && c.id === cmdIdOrNull; });
    if (customFound) {
      let headersText = "";
      if (customFound.headers && typeof customFound.headers === "object" && Object.keys(customFound.headers).length > 0) {
        try { headersText = JSON.stringify(customFound.headers, null, 2); } catch (_) { headersText = ""; }
      }
      state.editingCommand = {
        isNew: false,
        isBuiltin: false,
        id: customFound.id,
        slug: customFound.id.replace(/^custom:/, ""),
        kind: customFound.kind === "shell" ? "shell" : "http",
        title: customFound.title || "",
        cat: validCatSet.has(customFound.cat) ? customFound.cat : fallbackCat,
        desc: customFound.desc || "",
        method: customFound.method || "POST",
        url: customFound.url || "",
        headersText: headersText,
        body: typeof customFound.body === "string" ? customFound.body : "",
        command: customFound.command || "",
        cwd: customFound.cwd || "",
        shell: customFound.shell || "auto",
        timeoutSec: customFound.timeoutSec || 60,
        confirm: Boolean(customFound.confirm),
        pinned: pinnedSet.has(customFound.id)
      };
      render();
      return;
    }

    const builtins = getBuiltinCommandsList();
    const builtinFound = builtins.find(function (b) { return b && b.action === cmdIdOrNull; });
    if (builtinFound) {
      const ov = (ops.builtinOverrides && ops.builtinOverrides[builtinFound.action]) || {};
      const defaultBuiltCat = validCatSet.has(builtinFound.cat)
        ? builtinFound.cat
        : (builtinFound.cat === "watch" && validCatSet.has("health") ? "health" : (builtinFound.cat === "remote" && validCatSet.has("system") ? "system" : fallbackCat));
      state.editingCommand = {
        isNew: false,
        isBuiltin: true,
        id: builtinFound.action,
        origTitle: builtinFound.title || builtinFound.action,
        origDesc: builtinFound.desc || "",
        origCat: defaultBuiltCat,
        origConfirm: Boolean(builtinFound.confirm),
        origCmd: builtinFound.cmd || "",
        title: ov.title || builtinFound.title || "",
        cat: (ov.cat && validCatSet.has(ov.cat)) ? ov.cat : defaultBuiltCat,
        desc: ov.desc !== undefined ? ov.desc : (builtinFound.desc || ""),
        confirm: typeof ov.confirm === "boolean" ? ov.confirm : Boolean(builtinFound.confirm),
        pinned: pinnedSet.has(builtinFound.action)
      };
      render();
    }
  }

  function syncCommandFormToState() {
    const ed = state.editingCommand;
    if (!ed) return;
    const titleEl = document.getElementById("ps-cmd-title");
    if (titleEl) ed.title = String(titleEl.value || "");
    const catEl = document.getElementById("ps-cmd-cat");
    if (catEl) ed.cat = String(catEl.value || ed.cat);
    const descEl = document.getElementById("ps-cmd-desc");
    if (descEl) ed.desc = String(descEl.value || "");
    const confirmEl = document.getElementById("ps-cmd-confirm");
    if (confirmEl) ed.confirm = Boolean(confirmEl.checked);
    const pinnedEl = document.getElementById("ps-cmd-pinned");
    if (pinnedEl) ed.pinned = Boolean(pinnedEl.checked);
    if (!ed.isBuiltin) {
      const slugEl = document.getElementById("ps-cmd-slug");
      if (slugEl && ed.isNew) ed.slug = String(slugEl.value || "");
      const toEl = document.getElementById("ps-cmd-timeout");
      if (toEl) ed.timeoutSec = toEl.value;
      const methodEl = document.getElementById("ps-cmd-method");
      if (methodEl) ed.method = String(methodEl.value || "POST");
      const urlEl = document.getElementById("ps-cmd-url");
      if (urlEl) ed.url = String(urlEl.value || "");
      const hdrEl = document.getElementById("ps-cmd-headers");
      if (hdrEl) ed.headersText = String(hdrEl.value || "");
      const bodyEl = document.getElementById("ps-cmd-body");
      if (bodyEl && !bodyEl.disabled) ed.body = String(bodyEl.value || "");
      const cmdEl = document.getElementById("ps-cmd-shell-command");
      if (cmdEl) ed.command = String(cmdEl.value || "");
      const cwdEl = document.getElementById("ps-cmd-cwd");
      if (cwdEl) ed.cwd = String(cwdEl.value || "");
      const shEl = document.getElementById("ps-cmd-shell-type");
      if (shEl) ed.shell = String(shEl.value || "auto");
    }
  }

  function slugifyConsoleId(raw, prefix) {
    const cleaned = String(raw || "").toLowerCase().replace(/[^a-z0-9_-]+/g, "-").replace(/^[-_]+|[-_]+$/g, "");
    if (/^[a-z0-9][a-z0-9_-]{0,30}$/.test(cleaned)) return cleaned;
    return (prefix || "item") + "-" + Date.now().toString(36).slice(-6);
  }

  async function handleSaveCommand() {
    const pc = getPC();
    if (!pc || !state.editingCommand || state.busy) return;
    syncCommandFormToState();
    const ed = state.editingCommand;
    const cfg = pc.get();
    const ops = getOpsConsoleCfg(cfg);
    state.editingCommandError = "";

    const title = String(ed.title || "").trim();
    if (!title || title.length > 60) {
      state.editingCommandError = "请填写指令名称（1–60 个字符）";
      render();
      return;
    }

    const pinnedSet = new Set(Array.isArray(ops.pinnedIds) ? ops.pinnedIds : []);
    let nextPinned = Array.isArray(ops.pinnedIds) ? ops.pinnedIds.slice() : [];

    if (ed.isBuiltin) {
      const ovPatch = {};
      if (title !== ed.origTitle) ovPatch.title = title;
      const desc = String(ed.desc || "").slice(0, 160);
      if (desc !== ed.origDesc) ovPatch.desc = desc;
      if (ed.cat && ed.cat !== ed.origCat) ovPatch.cat = ed.cat;
      if (Boolean(ed.confirm) !== Boolean(ed.origConfirm)) ovPatch.confirm = Boolean(ed.confirm);
      if (ed.pinned && !pinnedSet.has(ed.id)) {
        if (nextPinned.length >= 24) { state.editingCommandError = "高频快捷最多置顶 24 条指令"; render(); return; }
        nextPinned.push(ed.id);
      } else if (!ed.pinned && pinnedSet.has(ed.id)) {
        nextPinned = nextPinned.filter(function (x) { return x !== ed.id; });
      }
      const opsPatch = { pinnedIds: nextPinned, builtinOverrides: {} };
      opsPatch.builtinOverrides[ed.id] = Object.keys(ovPatch).length > 0 ? ovPatch : null;
      state.busy = true;
      render();
      try {
        await pc.patch({ opsConsole: opsPatch });
        clearAllEditors();
        toast("预置指令配置已保存");
      } catch (err) {
        state.editingCommandError = (err && err.message) || "保存失败";
      } finally {
        state.busy = false;
        render();
      }
      return;
    }

    const rawSlug = String(ed.slug || "").trim().toLowerCase();
    const finalSlug = ed.isNew ? (rawSlug || slugifyConsoleId(title, "cmd")) : ed.id.replace(/^custom:/, "");
    if (!/^[a-z0-9][a-z0-9_-]{0,47}$/.test(finalSlug)) {
      state.editingCommandError = "指令 ID 只能包含小写字母、数字、下划线或短横线，且以字母或数字开头（≤ 48 字符）";
      render();
      return;
    }
    const fullId = "custom:" + finalSlug;
    const existingList = Array.isArray(ops.customCommands) ? ops.customCommands.slice() : [];
    if (ed.isNew && existingList.some(function (c) { return c.id === fullId; })) {
      state.editingCommandError = "指令 ID 已存在：" + fullId;
      render();
      return;
    }
    const timeoutSec = Math.round(Number(ed.timeoutSec));
    if (!Number.isInteger(timeoutSec) || timeoutSec < 5 || timeoutSec > 300) {
      state.editingCommandError = "超时时间须为 5–300 之间的整数秒";
      render();
      return;
    }
    const payloadCmd = {
      id: fullId,
      cat: ed.cat,
      title: title,
      desc: String(ed.desc || "").slice(0, 200),
      kind: ed.kind === "shell" ? "shell" : "http",
      confirm: Boolean(ed.confirm),
      timeoutSec: timeoutSec
    };
    if (payloadCmd.kind === "http") {
      const urlStr = String(ed.url || "").trim();
      if (!/^https?:\/\//i.test(urlStr)) {
        state.editingCommandError = "请输入有效的 http:// 或 https:// URL";
        render();
        return;
      }
      const method = ["GET", "POST", "PUT", "DELETE"].includes(ed.method) ? ed.method : "POST";
      payloadCmd.method = method;
      payloadCmd.url = urlStr;
      const rawHdr = String(ed.headersText || "").trim();
      if (rawHdr) {
        let parsedHdr;
        try { parsedHdr = JSON.parse(rawHdr); } catch (_) {
          state.editingCommandError = "请求头须为合法的 JSON 对象，例如 {\"Authorization\": \"Bearer ...\"}";
          render();
          return;
        }
        if (!parsedHdr || typeof parsedHdr !== "object" || Array.isArray(parsedHdr)) {
          state.editingCommandError = "请求头必须是键值对 JSON 对象";
          render();
          return;
        }
        const cleanHdr = {};
        Object.keys(parsedHdr).forEach(function (k) { cleanHdr[k] = String(parsedHdr[k] == null ? "" : parsedHdr[k]); });
        if (Object.keys(cleanHdr).length > 8) {
          state.editingCommandError = "最多支持 8 个自定义 HTTP 请求头";
          render();
          return;
        }
        if (Object.keys(cleanHdr).length > 0) payloadCmd.headers = cleanHdr;
      }
      if (method !== "GET" && typeof ed.body === "string" && ed.body.length > 0) {
        payloadCmd.body = ed.body;
      }
    } else {
      const cmdStr = String(ed.command || "");
      if (!cmdStr.trim() || cmdStr.length > 1000) {
        state.editingCommandError = "请输入 Shell 命令文本（1–1000 字符）";
        render();
        return;
      }
      payloadCmd.command = cmdStr;
      const cwdStr = String(ed.cwd || "").trim();
      if (cwdStr) payloadCmd.cwd = cwdStr.slice(0, 260);
      payloadCmd.shell = ["auto", "pwsh", "sh"].includes(ed.shell) ? ed.shell : "auto";
    }

    const nextCustom = ed.isNew
      ? existingList.concat([payloadCmd])
      : existingList.map(function (c) { return c.id === fullId ? payloadCmd : c; });
    if (ed.pinned && !pinnedSet.has(fullId)) {
      if (nextPinned.length >= 24) { state.editingCommandError = "高频快捷最多置顶 24 条指令"; render(); return; }
      nextPinned.push(fullId);
    } else if (!ed.pinned && pinnedSet.has(fullId)) {
      nextPinned = nextPinned.filter(function (x) { return x !== fullId; });
    }

    state.busy = true;
    render();
    try {
      await pc.patch({ opsConsole: { customCommands: nextCustom, pinnedIds: nextPinned } });
      clearAllEditors();
      toast(ed.isNew ? ("已新增指令：" + title) : ("已更新指令：" + title));
    } catch (err) {
      state.editingCommandError = (err && err.message) || "保存失败";
    } finally {
      state.busy = false;
      render();
    }
  }

  async function handleDeleteCustomCommand(cmdId) {
    const pc = getPC();
    if (!pc || !cmdId || state.busy) return;
    const cfg = pc.get();
    const ops = getOpsConsoleCfg(cfg);
    const nextCustom = (Array.isArray(ops.customCommands) ? ops.customCommands : []).filter(function (c) { return c && c.id !== cmdId; });
    const nextPinned = (Array.isArray(ops.pinnedIds) ? ops.pinnedIds : []).filter(function (x) { return x !== cmdId; });
    state.busy = true;
    render();
    try {
      await pc.patch({ opsConsole: { customCommands: nextCustom, pinnedIds: nextPinned } });
      if (state.editingCommand && state.editingCommand.id === cmdId) clearAllEditors();
      toast("指令已删除");
    } catch (err) {
      toast("删除指令失败：" + ((err && err.message) || "未知错误"));
    } finally {
      state.busy = false;
      render();
    }
  }

  async function handleToggleHideBuiltinCommand(cmdId) {
    const pc = getPC();
    if (!pc || !cmdId) return;
    const cfg = pc.get();
    const ops = getOpsConsoleCfg(cfg);
    const set = new Set(Array.isArray(ops.hiddenBuiltinIds) ? ops.hiddenBuiltinIds : []);
    const willHide = !set.has(cmdId);
    if (willHide) set.add(cmdId); else set.delete(cmdId);
    try {
      await pc.patch({ opsConsole: { hiddenBuiltinIds: Array.from(set) } });
      if (willHide && state.editingCommand && state.editingCommand.id === cmdId) clearAllEditors();
      toast(willHide ? "已隐藏该预置指令" : "已恢复显示该预置指令");
      render();
    } catch (err) {
      toast("操作失败：" + ((err && err.message) || "未知错误"));
    }
  }

  async function handleResetBuiltinCommand(cmdId) {
    const pc = getPC();
    if (!pc || !cmdId) return;
    const patchOv = {};
    patchOv[cmdId] = null;
    try {
      await pc.patch({ opsConsole: { builtinOverrides: patchOv } });
      if (state.editingCommand && state.editingCommand.id === cmdId) clearAllEditors();
      toast("已恢复预置指令默认设置");
      render();
    } catch (err) {
      toast("恢复默认失败：" + ((err && err.message) || "未知错误"));
    }
  }

  function openConsoleCategoriesEditor() {
    const pc = getPC();
    if (!pc) return;
    const cfg = pc.get();
    const ops = getOpsConsoleCfg(cfg);
    const cats = (Array.isArray(ops.categories) ? ops.categories.slice() : []).sort(function (a, b) { return (a.order || 0) - (b.order || 0); });
    clearAllEditors();
    state.editingConsoleCats = cats.map(function (c, i) {
      return { id: c.id, label: c.label || c.id, icon: c.icon || "", order: i, hidden: Boolean(c.hidden), _isNew: false };
    });
    state.editingConsoleCatsError = "";
    render();
  }

  function syncConsoleCatsFormToState() {
    if (!Array.isArray(state.editingConsoleCats)) return;
    const host = getHostEl();
    if (!host || typeof host.querySelectorAll !== "function") return;
    host.querySelectorAll("[data-ps-ccat-field]").forEach(function (el) {
      const idx = Number(el.getAttribute("data-ps-ccat-i"));
      const field = el.getAttribute("data-ps-ccat-field");
      if (state.editingConsoleCats[idx] && field) {
        state.editingConsoleCats[idx][field] = String(el.value || "");
      }
    });
  }

  async function handleSaveConsoleCategories() {
    const pc = getPC();
    if (!pc || !Array.isArray(state.editingConsoleCats) || state.busy) return;
    syncConsoleCatsFormToState();
    state.editingConsoleCatsError = "";
    if (state.editingConsoleCats.length === 0) {
      state.editingConsoleCatsError = "至少保留 1 个指令分类";
      render();
      return;
    }
    const seen = new Set();
    const out = [];
    for (let i = 0; i < state.editingConsoleCats.length; i++) {
      const row = state.editingConsoleCats[i];
      const label = String(row.label || "").trim();
      if (!label || label.length > 32) {
        state.editingConsoleCatsError = "第 " + (i + 1) + " 个分类名称不能为空且不超过 32 字符";
        render();
        return;
      }
      let id = String(row.id || "").trim().toLowerCase();
      if (!id && row._isNew) id = slugifyConsoleId(label, "cat");
      if (!/^[a-z0-9][a-z0-9_-]{0,31}$/.test(id) || id === "all") {
        state.editingConsoleCatsError = "分类 ID 无效（第 " + (i + 1) + " 项）：须为小写字母/数字/短横线，且不能为 all";
        render();
        return;
      }
      if (seen.has(id)) {
        state.editingConsoleCatsError = "分类 ID 重复：" + id;
        render();
        return;
      }
      seen.add(id);
      out.push({
        id: id,
        label: label,
        icon: String(row.icon || "").trim().slice(0, 16),
        order: i,
        hidden: Boolean(row.hidden)
      });
    }
    state.busy = true;
    render();
    try {
      await pc.patch({ opsConsole: { categories: out } });
      clearAllEditors();
      toast("控制台分组已保存");
    } catch (err) {
      state.editingConsoleCatsError = (err && err.message) || "保存分组失败";
    } finally {
      state.busy = false;
      render();
    }
  }

  async function deleteBookmarkById(bookmarkId) {
    const pc = getPC();
    if (!pc || !bookmarkId) return false;
    const cfg = pc.get();
    const next = (cfg.cards && Array.isArray(cfg.cards.bookmarks) ? cfg.cards.bookmarks : []).filter(function (b) { return b.id !== bookmarkId; });
    try {
      await pc.patch({ cards: Object.assign({}, cfg.cards, { bookmarks: next }) });
      toast("书签已删除");
      if (state.open) render();
      return true;
    } catch (err) {
      toast("删除书签失败：" + ((err && err.message) || "未知错误"));
      if (state.open) render();
      return false;
    }
  }

  async function handleSaveSite() {
    const pc = getPC();
    if (!pc || !state.siteDraft || state.busy) return;
    state.busy = true;
    render();
    try {
      await pc.patch({ site: state.siteDraft });
      state.siteDirty = false;
      if (window.PortalI18n && typeof window.PortalI18n.setLocale === "function" && state.siteDraft.locale) {
        window.PortalI18n.setLocale(state.siteDraft.locale, { persist: false });
      }
      toast(tx("站点与外观配置已保存", "Site & appearance settings saved"));
    } catch (e) {
      toast(tx("保存失败：", "Save failed: ") + ((e && e.message) || tx("未知错误", "Unknown error")));
    } finally {
      state.busy = false;
      render();
    }
  }

  async function handleSaveGroup() {
    const pc = getPC();
    if (!pc || !state.editingGroup) return;
    const idEl = document.getElementById("ps-grp-id");
    const lblEl = document.getElementById("ps-grp-label");
    const subEl = document.getElementById("ps-grp-sub");
    const rawId = state.editingGroup.isNew ? String((idEl && idEl.value) || "").trim() : state.editingGroup.id;
    const label = String((lblEl && lblEl.value) || "").trim();
    const subtitle = String((subEl && subEl.value) || "").trim();
    if (!/^[a-zA-Z0-9_-]{1,32}$/.test(rawId)) { toast("分组 ID 仅允许 1-32 位字母/数字/下划线/短横线"); return; }
    if (!label) { toast("请输入分组名称"); return; }
    const cfg = pc.get();
    const groups = (cfg.groups || []).slice();
    if (state.editingGroup.isNew) {
      if (groups.some(function (g) { return g.id === rawId; })) { toast("分组 ID 已存在"); return; }
      groups.push({ id: rawId, label: label, subtitle: subtitle, icon: "globe", order: groups.length, builtin: false, hidden: false });
    } else {
      const g = groups.find(function (x) { return x.id === rawId; });
      if (g) { g.label = label; g.subtitle = subtitle; }
    }
    try {
      await pc.patch({ groups: groups });
      state.editingGroup = null;
      toast("分组已保存");
      render();
    } catch (e) {
      toast("保存分组失败：" + ((e && e.message) || "未知错误"));
    }
  }

  async function handleSaveBookmark() {
    const pc = getPC();
    if (!pc || !state.editingBookmark) return;
    const name = String((document.getElementById("ps-bm-name") || {}).value || "").trim();
    const url = String((document.getElementById("ps-bm-url") || {}).value || "").trim();
    const desc = String((document.getElementById("ps-bm-desc") || {}).value || "").trim();
    const group = String((document.getElementById("ps-bm-group") || {}).value || "sovereign");
    const badge = String((document.getElementById("ps-bm-badge") || {}).value || "").trim();
    const tagsRaw = String((document.getElementById("ps-bm-tags") || {}).value || "");
    const tags = tagsRaw.split(/[,，]/).map(function (x) { return x.trim(); }).filter(Boolean).slice(0, 6);
    const openInNewTab = Boolean((document.getElementById("ps-bm-newtab") || {}).checked);
    const ivalEl = document.getElementById("ps-bm-ival");
    const icon = (!state.editingBookmark.isNew && !state.editingBookmark._iconTouched)
      ? String(state.editingBookmark.icon || "")
      : buildBookmarkIconValue(state.editingBookmark._iconMode || "auto", ivalEl ? ivalEl.value : "");
    if (!name) { toast("请输入书签名称"); return; }
    if (!/^https?:\/\//i.test(url)) { toast("网址必须以 http:// 或 https:// 开头"); return; }
    const cfg = pc.get();
    const bookmarks = (cfg.cards && Array.isArray(cfg.cards.bookmarks) ? cfg.cards.bookmarks.slice() : []);
    const item = {
      id: state.editingBookmark.isNew ? ("bm-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 6)) : state.editingBookmark.id,
      group: group,
      name: name,
      desc: desc,
      url: url,
      icon: icon,
      iconBg: state.editingBookmark.iconBg || ICON_BG_PRESETS[0].bg,
      badge: badge,
      tags: tags,
      openInNewTab: openInNewTab,
      hidden: Boolean(state.editingBookmark.hidden)
    };
    if (state.editingBookmark.isNew) {
      bookmarks.push(item);
    } else {
      const idx = bookmarks.findIndex(function (x) { return x.id === item.id; });
      if (idx >= 0) bookmarks[idx] = item; else bookmarks.push(item);
    }
    try {
      await pc.patch({ cards: Object.assign({}, cfg.cards, { bookmarks: bookmarks }) });
      state.editingBookmark = null;
      toast(tx("书签卡片已保存", "Bookmark saved"));
      render();
    } catch (e) {
      toast(tx("保存书签失败：", "Failed to save bookmark: ") + ((e && e.message) || tx("未知错误", "Unknown error")));
    }
  }

  async function toggleBookmarkHidden(bookmarkId) {
    const pc = getPC();
    if (!pc || !bookmarkId) return;
    const cfg = pc.get();
    const bookmarks = (cfg.cards && Array.isArray(cfg.cards.bookmarks) ? cfg.cards.bookmarks.slice() : []);
    let nextHidden = false;
    let found = false;
    const updated = bookmarks.map(function (b) {
      if (b && b.id === bookmarkId) {
        found = true;
        nextHidden = !Boolean(b.hidden);
        return Object.assign({}, b, { hidden: nextHidden });
      }
      return b;
    });
    if (!found) return;
    try {
      await pc.patch({ cards: Object.assign({}, cfg.cards, { bookmarks: updated }) });
      toast(nextHidden ? tx("已隐藏书签卡片", "Bookmark hidden") : tx("已显示书签卡片", "Bookmark shown"));
      render();
    } catch (e) {
      toast(tx("切换书签显隐失败：", "Failed to toggle bookmark visibility: ") + ((e && e.message) || tx("未知错误", "Unknown error")));
    }
  }

  async function moveCardInGroup(groupId, cardId, delta) {
    const pc = getPC();
    if (!pc || !groupId || !cardId || !delta) return;
    const cfg = pc.get();
    const pm = window.PortalMonitor || null;
    const userMons = (pm && typeof pm.getAllUserMonitors === "function")
      ? pm.getAllUserMonitors({ includeHidden: true })
      : ((pm && typeof pm.getCustomServices === "function") ? pm.getCustomServices({ includeHidden: true }) : []);
    const bookmarks = (cfg.cards && Array.isArray(cfg.cards.bookmarks)) ? cfg.cards.bookmarks : [];
    const rawIds = [];
    userMons.forEach(function (m) { if (m && (m.group || "services") === groupId) rawIds.push(m.id); });
    bookmarks.forEach(function (b) { if (b && (b.group || "bookmarks") === groupId) rawIds.push(b.id); });
    const cardPrefs = (window.__portalHooks && typeof window.__portalHooks.getCardPrefs === "function") ? window.__portalHooks.getCardPrefs() : null;
    const prefOrder = (cardPrefs && cardPrefs.order && Array.isArray(cardPrefs.order[groupId])) ? cardPrefs.order[groupId] : [];
    const idSet = new Set(rawIds);
    const ordered = [];
    const seen = new Set();
    prefOrder.forEach(function (id) { if (idSet.has(id) && !seen.has(id)) { seen.add(id); ordered.push(id); } });
    rawIds.forEach(function (id) { if (!seen.has(id)) { seen.add(id); ordered.push(id); } });
    const idx = ordered.indexOf(cardId);
    const targetIdx = idx + delta;
    if (idx < 0 || targetIdx < 0 || targetIdx >= ordered.length) return;
    const tmp = ordered[idx];
    ordered[idx] = ordered[targetIdx];
    ordered[targetIdx] = tmp;
    try {
      if (window.__portalHooks && typeof window.__portalHooks.persistGroupOrder === "function") {
        await window.__portalHooks.persistGroupOrder(groupId, ordered);
      } else {
        const res = await fetch("/api/actions/card-prefs", {
          method: "POST",
          headers: { "Content-Type": "application/json", "X-Portal-Action": "1" },
          body: JSON.stringify({ order: (function () { const o = {}; o[groupId] = ordered; return o; })() })
        });
        if (!res.ok) throw new Error("HTTP " + res.status);
        if (window.__portalHooks && typeof window.__portalHooks.reloadCardPrefs === "function") {
          await window.__portalHooks.reloadCardPrefs();
        }
        toast(tx("已保存卡片顺序", "Card order saved"));
      }
      render();
    } catch (e) {
      toast(tx("调整排序失败：", "Failed to reorder card: ") + ((e && e.message) || tx("未知错误", "Unknown error")));
    }
  }

  async function handleSaveMonitor() {
    const pm = window.PortalMonitor || null;
    if (!pm || typeof pm.updateMonitorCard !== "function" || !state.editingMonitor) return;
    const name = String((document.getElementById("ps-mon-name") || {}).value || "").trim();
    const group = String((document.getElementById("ps-mon-group") || {}).value || "services").trim();
    const linkUrl = String((document.getElementById("ps-mon-link-url") || {}).value || "").trim();
    let url = String((document.getElementById("ps-mon-url") || {}).value || "").trim();
    const type = ((document.getElementById("ps-mon-type") || {}).value === "tcp") ? "tcp" : "http";
    if (type === "tcp" && url && !/^tcp:\/\//i.test(url)) url = "tcp://" + url;
    const desc = String((document.getElementById("ps-mon-desc") || {}).value || "").trim();
    const host = String((document.getElementById("ps-mon-host") || {}).value || "").trim();
    const hostChip = String((document.getElementById("ps-mon-host-chip") || {}).value || "").trim();
    const auth = String((document.getElementById("ps-mon-auth") || {}).value || "").trim();
    const tagsRaw = String((document.getElementById("ps-mon-tags") || {}).value || "");
    const tags = tagsRaw.split(/[,，]/).map(function (x) { return x.trim(); }).filter(Boolean).slice(0, 20);
    const ivalEl = document.getElementById("ps-mon-ival");
    const mode = state.editingMonitor._iconMode || "auto";
    const icon = (!state.editingMonitor._iconTouched)
      ? String(state.editingMonitor.icon || "")
      : buildMonitorIconValue(mode, ivalEl ? ivalEl.value : state.editingMonitor._iconVal);
    if (!name || name.length > 80) { toast(tx("卡片标题不能为空且不超过 80 字符", "Card title is required (max 80 chars)")); return; }
    if (desc.length > 256) { toast(tx("卡片描述不能超过 256 字符", "Description must be <= 256 chars")); return; }
    if (!url || url.length > 2048) { toast(tx("后台探活地址不能为空且不超过 2048 字符", "Probe URL is required (max 2048 chars)")); return; }
    if (type === "http" && !/^https?:\/\//i.test(url)) { toast(tx("HTTP 探活地址必须以 http:// 或 https:// 开头", "HTTP probe URL must start with http:// or https://")); return; }
    if (linkUrl && (linkUrl.length > 2048 || !/^https?:\/\//i.test(linkUrl))) { toast(tx("点击访问网址必须以 http:// 或 https:// 开头（≤2048 字符）", "Click-through URL must start with http:// or https:// (max 2048 chars)")); return; }
    if (mode === "emoji" && state.editingMonitor._iconTouched && !(ivalEl && String(ivalEl.value || "").trim())) { toast(tx("请输入 Emoji 图标", "Please enter an emoji icon")); return; }
    if (mode === "url" && state.editingMonitor._iconTouched && !/^https?:\/\//i.test(String((ivalEl && ivalEl.value) || "").trim())) { toast(tx("图标图片网址必须以 http:// 或 https:// 开头", "Icon image URL must start with http:// or https://")); return; }
    const patch = {
      name: name,
      desc: desc,
      linkUrl: linkUrl,
      url: url,
      type: type,
      group: group,
      host: host,
      hostChip: hostChip,
      auth: auth,
      tags: tags,
      ...(state.editingMonitor._iconTouched && { icon }),
      ...(state.editingMonitor._bgTouched && { iconBg: String(state.editingMonitor.iconBg || "") })
    };
    state.busy = true;
    render();
    try {
      await pm.updateMonitorCard(state.editingMonitor.id, patch);
      state.editingMonitor = null;
      toast(tx("监控卡片已保存", "Monitor card saved"));
    } catch (e) {
      toast(tx("保存监控卡片失败：", "Failed to save monitor card: ") + ((e && e.message) || tx("未知错误", "Unknown error")));
    } finally {
      state.busy = false;
      render();
    }
  }

  async function handleSaveChannel() {
    const pc = getPC();
    if (!pc || !state.editingChannel) return;
    syncChannelFormToState();
    const ec = state.editingChannel;
    const name = String((document.getElementById("ps-ch-name") || {}).value || "").trim();
    const type = ec.isNew ? String((document.getElementById("ps-ch-type") || {}).value || ec.type || "webhook") : String(ec.type || "webhook");
    const enabled = Boolean((document.getElementById("ps-ch-enabled") || {}).checked);
    if (!name) { toast("请输入渠道名称"); return; }
    const hasSystemTopicsCatalog = Array.isArray(state.systemTopics) && state.systemTopics.length > 0;
    let hasSystemSub = false;
    let sysPayloadFields = null;
    if (hasSystemTopicsCatalog) {
      const sysSubAllEl = document.getElementById("ps-ch-sys-sub-all");
      const sysSubAll = sysSubAllEl ? Boolean(sysSubAllEl.checked) : Boolean(ec.sysSubAll);
      if (sysSubAll) {
        const sysEvs = [];
        const seenSys = new Set();
        document.querySelectorAll("[data-ps-ch-sys-global-ev]").forEach(function (el) {
          const evKey = el.getAttribute("data-ps-ch-sys-global-ev");
          if (el.checked && evKey && !seenSys.has(evKey)) {
            seenSys.add(evKey);
            sysEvs.push(evKey);
          }
        });
        const normalizedSysGlobal = normalizeSystemEventsList(sysEvs);
        if (normalizedSysGlobal.length === 0) {
          toast("请至少选择一种系统通知全局事件");
          return;
        }
        sysPayloadFields = {
          systemTopics: ["*"],
          systemGlobalEvents: normalizedSysGlobal
        };
        hasSystemSub = true;
      } else {
        const sysEvents = cloneSystemEventsMap(ec.systemEvents, false);
        const sysTopics = Object.keys(sysEvents);
        sysPayloadFields = {
          systemTopics: sysTopics,
          systemEvents: sysEvents
        };
        hasSystemSub = sysTopics.length > 0;
      }
    } else {
      hasSystemSub = isChannelSystemGlobal(ec) || Object.keys(buildSystemEventsMap(ec)).length > 0;
    }
    const subAllEl = document.getElementById("ps-ch-sub-all");
    const subAll = subAllEl ? Boolean(subAllEl.checked) : Boolean(ec.subAll);
    let events = [];
    let serviceIds = ["*"];
    let serviceEvents = {};
    if (subAll) {
      const seenEv = new Set();
      document.querySelectorAll("[data-ps-ch-event], [data-ps-ch-ev]").forEach(function (el) {
        const evKey = el.getAttribute("data-ps-ch-event") || el.getAttribute("data-ps-ch-ev");
        if (el.checked && evKey && !seenEv.has(evKey)) {
          seenEv.add(evKey);
          events.push(evKey);
        }
      });
      events = normalizeChannelEvents(events);
      if (events.length === 0) {
        toast("请至少选择一种全局触发事件");
        return;
      }
      serviceIds = ["*"];
      serviceEvents = {};
    } else {
      serviceEvents = cloneServiceEventsMap(ec.serviceEvents);
      serviceIds = Object.keys(serviceEvents);
      if (serviceIds.length === 0 && !hasSystemSub) {
        toast(hasSystemTopicsCatalog ? "请至少订阅一项监控卡片或系统运维通知" : "请至少为一张卡片勾选一个触发事件，或切换到「全部监控项 (*)」");
        return;
      }
      events = serviceIds.length > 0 ? computeUnionEvents(serviceEvents) : (normalizeChannelEvents(ec.events).length ? normalizeChannelEvents(ec.events) : ["down", "recovery"]);
    }
    const typeMeta = CHANNEL_TYPE_META[type] || CHANNEL_TYPE_META.webhook;
    const typeFields = Array.isArray(typeMeta.fields) ? typeMeta.fields : [];
    const config = {};
    const urlVal = String((document.getElementById("ps-ch-url") || {}).value || "").trim();
    const secretVal = String((document.getElementById("ps-ch-secret") || {}).value || "").trim();
    const botTokenVal = String((document.getElementById("ps-ch-bottoken") || {}).value || "").trim();
    const chatIdVal = String((document.getElementById("ps-ch-chatid") || {}).value || "").trim();
    const bearerVal = String((document.getElementById("ps-ch-bearer") || {}).value || "").trim();
    const kwVal = String((document.getElementById("ps-ch-keyword") || {}).value || "").trim();
    const priEl = document.getElementById("ps-ch-priority");
    const hdrRaw = String((document.getElementById("ps-ch-headers") || {}).value || "").trim();
    if (urlVal) config.url = urlVal;
    if (secretVal) config.signingSecret = secretVal;
    if (botTokenVal) config.botToken = botTokenVal;
    if (chatIdVal) config.chatId = chatIdVal;
    if (bearerVal) config.bearerToken = bearerVal;
    if (typeFields.includes("keyword")) config.keyword = kwVal;
    if (priEl) config.priority = Number(priEl.value) || 3;
    if (hdrRaw) {
      try {
        const parsedHdr = JSON.parse(hdrRaw);
        if (parsedHdr && typeof parsedHdr === "object" && !Array.isArray(parsedHdr)) config.headers = parsedHdr;
        else { toast("自定义请求头必须是 JSON 对象"); return; }
      } catch (_) {
        toast("自定义请求头 JSON 格式无效");
        return;
      }
    }
    const payload = {
      name: name,
      type: type,
      enabled: enabled,
      events: events,
      serviceIds: serviceIds,
      serviceEvents: serviceEvents,
      config: config
    };
    if (sysPayloadFields) {
      Object.assign(payload, sysPayloadFields);
    }
    const clrSec = document.getElementById("ps-ch-clear-secret");
    const clrTok = document.getElementById("ps-ch-clear-token");
    if (clrSec && clrSec.checked) payload.clearSecret = true;
    if (clrTok && clrTok.checked) payload.clearToken = true;
    try {
      if (ec.isNew) await pc.createChannel(payload);
      else await pc.updateChannel(ec.id, payload);
      state.editingChannel = null;
      toast("通知渠道已保存");
      await loadChannels();
    } catch (e) {
      toast("保存渠道失败：" + ((e && e.message) || "未知错误"));
    }
  }

  // ==========================================================================
  // Delegated Event Wiring
  // ==========================================================================
  function bindEvents() {
    document.addEventListener("click", async function (e) {
      const t = e.target;
      if (!t || typeof t.closest !== "function") return;

      if (t.closest("#btn-portal-settings")) {
        open();
        return;
      }

      // Backdrop close
      if (t.id === "portal-editor-backdrop") { closeActiveEditor(); return; }
      if (t.id === "portal-settings-backdrop") { close(); return; }
      if (t.id === "portal-onboard-backdrop") { return; }

      // Onboarding events
      const obPreset = t.closest("[data-ob-preset]");
      if (obPreset) {
        state.onboardPreset = obPreset.getAttribute("data-ob-preset");
        renderOnboarding();
        return;
      }
      const obTheme = t.closest("[data-ob-theme]");
      if (obTheme) {
        state.onboardSite.theme = obTheme.getAttribute("data-ob-theme");
        if (getPC()) getPC().applyVisuals(state.onboardSite);
        renderOnboarding();
        return;
      }
      const obAccent = t.closest("[data-ob-accent]");
      if (obAccent) {
        state.onboardSite.accentColor = obAccent.getAttribute("data-ob-accent");
        if (getPC()) getPC().applyVisuals(state.onboardSite);
        renderOnboarding();
        return;
      }
      const obQuick = t.closest("[data-ob-quick-bm]");
      if (obQuick) {
        const q = ONBOARD_QUICK_BOOKMARKS[Number(obQuick.getAttribute("data-ob-quick-bm"))];
        if (q && !state.onboardBookmarks.some(function (x) { return x.url === q.url; })) {
          state.onboardBookmarks.push(Object.assign({}, q));
          renderOnboarding();
        }
        return;
      }
      const obDel = t.closest("[data-ob-del-bm]");
      if (obDel) {
        state.onboardBookmarks.splice(Number(obDel.getAttribute("data-ob-del-bm")), 1);
        renderOnboarding();
        return;
      }
      const obAct = t.closest("[data-ob-action]");
      if (obAct) {
        const act = obAct.getAttribute("data-ob-action");
        if (act === "skip") closeOnboarding(true);
        else if (act === "prev") { state.onboardStep = Math.max(1, state.onboardStep - 1); renderOnboarding(); }
        else if (act === "next") { state.onboardStep = Math.min(3, state.onboardStep + 1); renderOnboarding(); }
        else if (act === "add-bm") {
          const n = String((document.getElementById("ob-bm-name") || {}).value || "").trim();
          const u = String((document.getElementById("ob-bm-url") || {}).value || "").trim();
          if (!n || !/^https?:\/\//i.test(u)) { toast("请输入名称与 http(s):// 网址"); return; }
          state.onboardBookmarks.push({ name: n, url: u, desc: "", icon: "" });
          renderOnboarding();
        } else if (act === "finish") {
          finishOnboarding();
        }
        return;
      }

      // Settings navigation tabs
      const navBtn = t.closest("[data-ps-tab]");
      if (navBtn) {
        const nextTab = resolveTabId(navBtn.getAttribute("data-ps-tab")) || "site";
        if (state.siteDirty && state.tab === "site" && nextTab !== "site" && getPC()) {
          getPC().applyVisuals(getPC().get().site);
          initSiteDraft();
        }
        clearAllEditors();
        state.tab = nextTab;
        render();
        if (nextTab === "modules") loadPresetsIfNeeded();
        if (nextTab === "monitor") loadChannels();
        if (nextTab === "integrations" && !state.integrationsStatus) loadIntegrationsStatus(true);
        return;
      }

      // Site tab segmented / swatch / logo mode buttons
      const accentBtn = t.closest("[data-ps-accent]");
      if (accentBtn && state.siteDraft) {
        state.siteDraft.accentColor = accentBtn.getAttribute("data-ps-accent");
        state.siteDirty = true;
        if (getPC()) getPC().applyVisuals(state.siteDraft);
        render();
        return;
      }
      const siteSet = t.closest("[data-ps-site-set]");
      if (siteSet && state.siteDraft) {
        const key = siteSet.getAttribute("data-ps-site-set").replace(/:$/, "");
        const val = siteSet.getAttribute("data-ps-val");
        state.siteDraft[key] = (key === "gridColumns" && val !== "auto") ? Number(val) : val;
        state.siteDirty = true;
        if (getPC()) getPC().applyVisuals(state.siteDraft);
        render();
        return;
      }
      const logoModeBtn = t.closest("[data-ps-logo-mode]");
      if (logoModeBtn && state.siteDraft) {
        const mode = logoModeBtn.getAttribute("data-ps-logo-mode");
        if (mode === "initials") { state.siteDraft.logoEmoji = ""; state.siteDraft.logoUrl = ""; }
        else if (mode === "emoji") { state.siteDraft.logoUrl = ""; if (!state.siteDraft.logoEmoji) state.siteDraft.logoEmoji = "🚀"; }
        else if (mode === "url") { state.siteDraft.logoEmoji = ""; if (!state.siteDraft.logoUrl) state.siteDraft.logoUrl = "/icon-192.png"; }
        state.siteDirty = true;
        if (getPC()) getPC().applyVisuals(state.siteDraft);
        render();
        return;
      }

      // Apply preset
      const presetBtn = t.closest("[data-ps-apply-preset]");
      if (presetBtn && getPC()) {
        const pid = presetBtn.getAttribute("data-ps-apply-preset");
        state.busy = true;
        render();
        try {
          await getPC().applyPreset(pid, { preserveSite: state.preservePresetData, preserveCards: state.preservePresetData });
          initSiteDraft();
          initTelemetryDraft();
          initIntegrationsDraft();
          toast("已应用预设：" + pid);
        } catch (err) {
          toast("应用预设失败：" + ((err && err.message) || "未知错误"));
        } finally {
          state.busy = false;
          render();
        }
        return;
      }

      // Group actions
      const grpMove = t.closest("[data-ps-grp-move]");
      if (grpMove && getPC()) {
        const parts = grpMove.getAttribute("data-ps-grp-move").split(":");
        const gid = parts[0], delta = Number(parts[1]);
        const cfg = getPC().get();
        const groups = (cfg.groups || []).slice().sort(function (a, b) { return (a.order || 0) - (b.order || 0); });
        const idx = groups.findIndex(function (g) { return g.id === gid; });
        const nextIdx = idx + delta;
        if (idx >= 0 && nextIdx >= 0 && nextIdx < groups.length) {
          const tmp = groups[idx]; groups[idx] = groups[nextIdx]; groups[nextIdx] = tmp;
          groups.forEach(function (g, i) { g.order = i; });
          try {
            await getPC().patch({ groups: groups });
          } catch (err) {
            toast("调整分组顺序失败：" + ((err && err.message) || "未知错误"));
            render();
            return;
          }
          render();
        }
        return;
      }
      const grpToggle = t.closest("[data-ps-grp-toggle]");
      if (grpToggle && getPC()) {
        const gid = grpToggle.getAttribute("data-ps-grp-toggle");
        const cfg = getPC().get();
        const groups = (cfg.groups || []).map(function (g) { return g.id === gid ? Object.assign({}, g, { hidden: !g.hidden }) : g; });
        try {
          await getPC().patch({ groups: groups });
        } catch (err) {
          toast("切换分组状态失败：" + ((err && err.message) || "未知错误"));
          render();
          return;
        }
        render();
        return;
      }
      const grpEdit = t.closest("[data-ps-grp-edit]");
      if (grpEdit && getPC()) {
        const gid = grpEdit.getAttribute("data-ps-grp-edit");
        const g = (getPC().get().groups || []).find(function (x) { return x.id === gid; });
        if (g) { clearAllEditors(); state.editingGroup = Object.assign({ isNew: false }, g); render(); }
        return;
      }
      const grpDel = t.closest("[data-ps-grp-del]");
      if (grpDel && getPC()) {
        const gid = grpDel.getAttribute("data-ps-grp-del");
        const cfg = getPC().get();
        const sortedGroups = (cfg.groups || []).slice().sort(function (a, b) { return (a.order || 0) - (b.order || 0); });
        const target = sortedGroups.find(function (g) { return g.id === gid; });
        if (!target) return;
        const remainingGroups = sortedGroups.filter(function (g) { return g.id !== gid; });
        if (remainingGroups.length === 0) {
          toast("至少保留一个分组，无法删除最后一个分组");
          return;
        }
        remainingGroups.forEach(function (g, idx) { g.order = idx; });
        const fallbackGroupId = remainingGroups[0].id;
        const customMonsInGroup = (window.PortalMonitor && typeof window.PortalMonitor.getCustomServices === "function")
          ? window.PortalMonitor.getCustomServices().filter(function (m) { return m && m.id && m.group === gid; })
          : [];
        try {
          for (let mi = 0; mi < customMonsInGroup.length; mi++) {
            const mon = customMonsInGroup[mi];
            const mRes = await fetch("/api/actions/monitors/" + encodeURIComponent(mon.id), {
              method: "PATCH",
              headers: { "Content-Type": "application/json", "X-Portal-Action": "1" },
              body: JSON.stringify({ group: fallbackGroupId })
            });
            const mData = await mRes.json().catch(function () { return null; });
            if (!mRes.ok || (mData && mData.ok === false)) {
              throw new Error((mData && mData.error) || ("迁移监控 " + mon.id + " 失败 (HTTP " + mRes.status + ")"));
            }
          }
          const cardsCfg = cfg.cards || { hideAllBuiltins: false, hiddenBuiltins: [], builtinOverrides: {}, bookmarks: [] };
          let migratedCount = customMonsInGroup.length;
          const nextBookmarks = (cardsCfg.bookmarks || []).map(function (b) {
            if (b && b.group === gid) {
              migratedCount++;
              return Object.assign({}, b, { group: fallbackGroupId });
            }
            return b;
          });
          const nextOverrides = {};
          Object.keys(cardsCfg.builtinOverrides || {}).forEach(function (bid) {
            const ov = cardsCfg.builtinOverrides[bid];
            if (ov && ov.group === gid) {
              migratedCount++;
              nextOverrides[bid] = Object.assign({}, ov, { group: fallbackGroupId });
            } else {
              nextOverrides[bid] = ov;
            }
          });
          await getPC().patch({
            groups: remainingGroups,
            cards: Object.assign({}, cardsCfg, { bookmarks: nextBookmarks, builtinOverrides: nextOverrides })
          });
          if (customMonsInGroup.length > 0 && window.PortalMonitor && typeof window.PortalMonitor.load === "function") {
            await window.PortalMonitor.load().catch(function () {});
          }
          toast(migratedCount > 0 ? ("分组已删除，已将 " + migratedCount + " 张卡片迁移至「" + remainingGroups[0].label + "」") : "分组已删除");
          render();
        } catch (err) {
          toast("删除分组失败：" + ((err && err.message) || "未知错误"));
          render();
          return;
        }
        return;
      }

      // Card filter & actions
      const cardsSub = t.closest("[data-ps-cards-subtab]");
      if (cardsSub) { state.cardsSubtab = cardsSub.getAttribute("data-ps-cards-subtab") === "commands" ? "commands" : "catalog"; render(); return; }

      const cmdFilterBtn = t.closest("[data-ps-cmd-filter]");
      if (cmdFilterBtn) { state.cmdFilter = cmdFilterBtn.getAttribute("data-ps-cmd-filter") || "all"; render(); return; }

      const cmdKindBtn = t.closest("[data-ps-cmd-kind]");
      if (cmdKindBtn && state.editingCommand && !state.editingCommand.isBuiltin) {
        syncCommandFormToState();
        state.editingCommand.kind = cmdKindBtn.getAttribute("data-ps-cmd-kind") === "shell" ? "shell" : "http";
        state.editingCommandError = "";
        render();
        return;
      }
      const psCmdPin = t.closest("[data-ps-cmd-pin]");
      if (psCmdPin && getPC()) {
        try {
          const r = await getPC().togglePinCommand(psCmdPin.getAttribute("data-ps-cmd-pin"));
          toast(r && r.pinned ? "已置顶到「⭐ 高频快捷」" : "已取消高频快捷置顶");
          render();
        } catch (err) { toast("操作失败：" + ((err && err.message) || "未知错误")); }
        return;
      }
      const psCmdEdit = t.closest("[data-ps-cmd-edit]");
      if (psCmdEdit) { openCommandEditor(psCmdEdit.getAttribute("data-ps-cmd-edit")); return; }
      const psCmdDel = t.closest("[data-ps-cmd-del]");
      if (psCmdDel) { await handleDeleteCustomCommand(psCmdDel.getAttribute("data-ps-cmd-del")); return; }
      const psCmdToggleHide = t.closest("[data-ps-cmd-toggle-hide]");
      if (psCmdToggleHide) { await handleToggleHideBuiltinCommand(psCmdToggleHide.getAttribute("data-ps-cmd-toggle-hide")); return; }
      const psCmdReset = t.closest("[data-ps-cmd-reset]");
      if (psCmdReset) { await handleResetBuiltinCommand(psCmdReset.getAttribute("data-ps-cmd-reset")); return; }

      // Quick console category list actions inside Settings -> Commands subtab
      const ccatMove = t.closest("[data-ps-ccat-move]");
      if (ccatMove && getPC()) {
        const parts = ccatMove.getAttribute("data-ps-ccat-move").split(":");
        const cid = parts[0];
        const delta = Number(parts[1]);
        const ops = getOpsConsoleCfg(getPC().get());
        const sorted = (ops.categories || []).slice().sort(function (a, b) { return (a.order || 0) - (b.order || 0); });
        const i = sorted.findIndex(function (x) { return x.id === cid; });
        const j = i + delta;
        if (i >= 0 && j >= 0 && j < sorted.length) {
          const tmp = sorted[i]; sorted[i] = sorted[j]; sorted[j] = tmp;
          const nextCats = sorted.map(function (c, idx) { return { id: c.id, label: c.label, icon: c.icon || "", order: idx, hidden: Boolean(c.hidden) }; });
          try { await getPC().patch({ opsConsole: { categories: nextCats } }); render(); } catch (err) { toast("排序失败：" + err.message); }
        }
        return;
      }
      const ccatToggle = t.closest("[data-ps-ccat-toggle]");
      if (ccatToggle && getPC()) {
        const cid = ccatToggle.getAttribute("data-ps-ccat-toggle");
        const ops = getOpsConsoleCfg(getPC().get());
        const nextCats = (ops.categories || []).map(function (c, idx) {
          return { id: c.id, label: c.label, icon: c.icon || "", order: Number.isFinite(Number(c.order)) ? Number(c.order) : idx, hidden: c.id === cid ? !c.hidden : Boolean(c.hidden) };
        });
        try { await getPC().patch({ opsConsole: { categories: nextCats } }); render(); } catch (err) { toast("切换显隐失败：" + err.message); }
        return;
      }
      const ccatDel = t.closest("[data-ps-ccat-del]");
      if (ccatDel && getPC()) {
        const cid = ccatDel.getAttribute("data-ps-ccat-del");
        const ops = getOpsConsoleCfg(getPC().get());
        const remain = (ops.categories || []).filter(function (c) { return c.id !== cid; });
        if (remain.length === 0) { toast("至少保留 1 个指令分类"); return; }
        const nextCats = remain.map(function (c, idx) { return { id: c.id, label: c.label, icon: c.icon || "", order: idx, hidden: Boolean(c.hidden) }; });
        try { await getPC().patch({ opsConsole: { categories: nextCats } }); toast("分类已删除"); render(); } catch (err) { toast("删除分类失败：" + err.message); }
        return;
      }

      // Console category modal draft operations
      const draftMove = t.closest("[data-ps-ccat-draft-move]");
      if (draftMove && Array.isArray(state.editingConsoleCats)) {
        syncConsoleCatsFormToState();
        const parts = draftMove.getAttribute("data-ps-ccat-draft-move").split(":");
        const i = Number(parts[0]);
        const j = i + Number(parts[1]);
        if (i >= 0 && j >= 0 && j < state.editingConsoleCats.length) {
          const tmp = state.editingConsoleCats[i]; state.editingConsoleCats[i] = state.editingConsoleCats[j]; state.editingConsoleCats[j] = tmp;
          render();
        }
        return;
      }
      const draftToggle = t.closest("[data-ps-ccat-draft-toggle]");
      if (draftToggle && Array.isArray(state.editingConsoleCats)) {
        syncConsoleCatsFormToState();
        const i = Number(draftToggle.getAttribute("data-ps-ccat-draft-toggle"));
        if (state.editingConsoleCats[i]) { state.editingConsoleCats[i].hidden = !state.editingConsoleCats[i].hidden; render(); }
        return;
      }
      const draftDel = t.closest("[data-ps-ccat-draft-del]");
      if (draftDel && Array.isArray(state.editingConsoleCats)) {
        syncConsoleCatsFormToState();
        if (state.editingConsoleCats.length <= 1) { state.editingConsoleCatsError = "至少保留 1 个指令分类"; render(); return; }
        const i = Number(draftDel.getAttribute("data-ps-ccat-draft-del"));
        state.editingConsoleCats.splice(i, 1);
        render();
        return;
      }

      const cFilter = t.closest("[data-ps-card-filter]");
      if (cFilter) { state.cardFilter = cFilter.getAttribute("data-ps-card-filter"); render(); return; }

      const bmImode = t.closest("[data-ps-bm-imode]");
      if (bmImode && state.editingBookmark) {
        state.editingBookmark._iconMode = bmImode.getAttribute("data-ps-bm-imode");
        state.editingBookmark._iconTouched = true;
        render();
        return;
      }
      const bmBg = t.closest("[data-ps-bm-bg]");
      if (bmBg && state.editingBookmark) {
        state.editingBookmark.iconBg = bmBg.getAttribute("data-ps-bm-bg");
        render();
        return;
      }
      const cardMove = t.closest("[data-ps-card-move]");
      if (cardMove) {
        const raw = String(cardMove.getAttribute("data-ps-card-move") || "");
        const lastSep = raw.lastIndexOf(":");
        const firstSep = raw.indexOf(":");
        if (firstSep > 0 && lastSep > firstSep) {
          const gid = raw.slice(0, firstSep);
          const cid = raw.slice(firstSep + 1, lastSep);
          const delta = Number(raw.slice(lastSep + 1));
          await moveCardInGroup(gid, cid, delta);
        }
        return;
      }
      const monImode = t.closest("[data-ps-mon-imode]");
      if (monImode && state.editingMonitor) {
        const nextMode = monImode.getAttribute("data-ps-mon-imode");
        state.editingMonitor._iconMode = nextMode;
        if (nextMode === "preset" && (!state.editingMonitor._iconVal || !MONITOR_ICON_PRESETS.some(function (it) { return it[0] === state.editingMonitor._iconVal; }))) {
          state.editingMonitor._iconVal = "globe";
        } else if (nextMode === "auto") {
          state.editingMonitor._iconVal = "";
        }
        state.editingMonitor._iconTouched = true;
        render();
        return;
      }
      const monBg = t.closest("[data-ps-mon-bg]");
      if (monBg && state.editingMonitor) {
        state.editingMonitor.iconBg = monBg.getAttribute("data-ps-mon-bg") || "";
        state.editingMonitor._bgTouched = true;
        render();
        return;
      }
      const bmEdit = t.closest("[data-ps-bm-edit]");
      if (bmEdit) { openBookmarkEditor(bmEdit.getAttribute("data-ps-bm-edit")); return; }
      const bmToggle = t.closest("[data-ps-bm-toggle]");
      if (bmToggle) { await toggleBookmarkHidden(bmToggle.getAttribute("data-ps-bm-toggle")); return; }
      const bmDel = t.closest("[data-ps-bm-del]");
      if (bmDel) { await deleteBookmarkById(bmDel.getAttribute("data-ps-bm-del")); return; }
      const monEdit = t.closest("[data-ps-mon-edit]");
      if (monEdit) { openMonitorEditor(monEdit.getAttribute("data-ps-mon-edit")); return; }
      const monOpen = t.closest("[data-ps-mon-open]");
      if (monOpen) {
        const id = monOpen.getAttribute("data-ps-mon-open");
        close();
        if (typeof window.__portalOpenSheet === "function") window.__portalOpenSheet(id, { tab: "monitor" });
        return;
      }
      const collabOpen = t.closest("[data-ps-collab-open]");
      if (collabOpen) {
        const id = collabOpen.getAttribute("data-ps-collab-open");
        close();
        if (typeof window.__portalOpenSheet === "function") window.__portalOpenSheet(id, { tab: "overview" });
        return;
      }
      const monToggle = t.closest("[data-ps-mon-toggle]");
      if (monToggle && window.PortalMonitor && typeof window.PortalMonitor.setMonitorHidden === "function") {
        const id = monToggle.getAttribute("data-ps-mon-toggle");
        const curHidden = monToggle.getAttribute("data-ps-mon-hidden") === "1";
        const nextHidden = !curHidden;
        try {
          await window.PortalMonitor.setMonitorHidden(id, nextHidden);
          toast(nextHidden ? tx("已隐藏卡片", "Card hidden") : tx("已显示卡片", "Card shown"));
        } catch (err) {
          toast(tx("切换卡片显隐失败：", "Failed to toggle visibility: ") + ((err && err.message) || tx("未知错误", "Unknown error")));
        }
        render();
        return;
      }
      const monDel = t.closest("[data-ps-mon-del]");
      if (monDel && window.PortalMonitor && typeof window.PortalMonitor.deleteMonitor === "function") {
        const id = monDel.getAttribute("data-ps-mon-del");
        if (!monDel.classList.contains("btn-confirming")) {
          if (monDel._confirmTimer) { clearTimeout(monDel._confirmTimer); monDel._confirmTimer = null; }
          monDel.classList.add("btn-confirming");
          monDel.textContent = tx("确认删除？", "Confirm?");
          monDel._confirmTimer = setTimeout(function () {
            monDel._confirmTimer = null;
            if (monDel.classList.contains("btn-confirming")) {
              monDel.classList.remove("btn-confirming");
              monDel.textContent = i18nT("common.delete", null, "删除");
            }
          }, 3500);
          return;
        }
        if (monDel._confirmTimer) { clearTimeout(monDel._confirmTimer); monDel._confirmTimer = null; }
        monDel.classList.remove("btn-confirming");
        try {
          await window.PortalMonitor.deleteMonitor(id);
          toast(tx("已删除卡片", "Card deleted"));
        } catch (err) {
          toast(tx("删除卡片失败：", "Failed to delete card: ") + ((err && err.message) || tx("未知错误", "Unknown error")));
        }
        render();
        return;
      }
      const biEdit = t.closest("[data-ps-bi-edit]");
      if (biEdit) { clearAllEditors(); state.editingBuiltinId = biEdit.getAttribute("data-ps-bi-edit"); render(); return; }
      const biToggle = t.closest("[data-ps-bi-toggle]");
      if (biToggle && getPC()) {
        const bid = biToggle.getAttribute("data-ps-bi-toggle");
        const cfg = getPC().get();
        const set = new Set((cfg.cards && cfg.cards.hiddenBuiltins) || []);
        const ovs = Object.assign({}, (cfg.cards && cfg.cards.builtinOverrides) || {});
        const curOv = (ovs[bid] && typeof ovs[bid] === "object") ? Object.assign({}, ovs[bid]) : null;
        const wasHidden = set.has(bid) || Boolean(curOv && curOv.hidden);
        if (wasHidden) {
          set.delete(bid);
        } else {
          set.add(bid);
        }
        if (curOv && Object.prototype.hasOwnProperty.call(curOv, "hidden")) {
          delete curOv.hidden;
          if (Object.keys(curOv).length === 0) {
            ovs[bid] = null;
          } else {
            ovs[bid] = curOv;
          }
        }
        try {
          await getPC().patch({ cards: Object.assign({}, cfg.cards, { hiddenBuiltins: Array.from(set), builtinOverrides: ovs }) });
        } catch (err) {
          toast(tx("切换预置卡片状态失败：", "Failed to toggle built-in card: ") + ((err && err.message) || tx("未知错误", "Unknown error")));
          render();
          return;
        }
        render();
        return;
      }

      // Telemetry host CRUD
      const hostToggle = t.closest("[data-ps-host-toggle]");
      if (hostToggle && state.telemetryDraft) {
        const i = Number(hostToggle.getAttribute("data-ps-host-toggle"));
        if (state.telemetryDraft.hosts[i]) {
          state.telemetryDraft.hosts[i].enabled = state.telemetryDraft.hosts[i].enabled === false;
          render();
        }
        return;
      }
      const hostEdit = t.closest("[data-ps-host-edit]");
      if (hostEdit) { openHostEditor(Number(hostEdit.getAttribute("data-ps-host-edit"))); return; }
      const hostDel = t.closest("[data-ps-host-del]");
      if (hostDel && state.telemetryDraft) {
        state.telemetryDraft.hosts.splice(Number(hostDel.getAttribute("data-ps-host-del")), 1);
        state.editingHostIdx = null;
        state.editingHostDraft = null;
        state.hostTesting = false;
        state.hostTestResult = null;
        render();
        return;
      }

      // Channel actions
      const chEdit = t.closest("[data-ps-ch-edit]");
      if (chEdit) {
        const cid = chEdit.getAttribute("data-ps-ch-edit");
        const found = state.channels.find(function (c) { return c.id === cid; });
        if (found) {
          clearAllEditors();
          initEditingChannelFromItem(found);
          render();
        }
        return;
      }
      const chDel = t.closest("[data-ps-ch-del]");
      if (chDel && getPC()) {
        const cid = chDel.getAttribute("data-ps-ch-del");
        try {
          await getPC().deleteChannel(cid);
          toast("渠道已删除");
          await loadChannels();
        } catch (err) { toast("删除失败：" + err.message); }
        return;
      }
      const chTest = t.closest("[data-ps-ch-test]");
      if (chTest && getPC()) {
        const cid = chTest.getAttribute("data-ps-ch-test");
        chTest.disabled = true;
        chTest.textContent = "发送中...";
        try {
          const r = await getPC().testChannel(cid);
          state.channelTestFeedback[cid] = (r && r.delivery) || { ok: true, detail: "测试已发送" };
          toast((r && r.delivery && r.delivery.ok) ? "测试通知发送成功" : "测试发送返回异常");
        } catch (err) {
          state.channelTestFeedback[cid] = { ok: false, detail: err.message };
          toast("测试发送失败：" + err.message);
        }
        render();
        return;
      }
      const scopeModeBtn = t.closest("[data-ps-ch-scope-mode]");
      if (scopeModeBtn && state.editingChannel) {
        const nextAll = scopeModeBtn.getAttribute("data-ps-ch-scope-mode") === "all";
        setChannelScopeMode(nextAll);
        return;
      }
      const cardEvBtn = t.closest("[data-ps-card-ev]");
      if (cardEvBtn && state.editingChannel && !state.editingChannel.subAll) {
        const sid = cardEvBtn.getAttribute("data-ps-card-svc");
        const evKey = cardEvBtn.getAttribute("data-ps-card-ev");
        if (sid && CHANNEL_EVENT_KEYS.indexOf(evKey) >= 0) {
          const map = cloneServiceEventsMap(state.editingChannel.serviceEvents);
          const cur = Array.isArray(map[sid]) ? map[sid].slice() : [];
          const pos = cur.indexOf(evKey);
          if (pos >= 0) cur.splice(pos, 1);
          else cur.push(evKey);
          const nextEvs = normalizeChannelEvents(cur);
          if (nextEvs.length > 0) map[sid] = nextEvs;
          else delete map[sid];
          state.editingChannel.serviceEvents = map;
          state.editingChannel.serviceIds = Object.keys(map);
          syncChannelScopeUiInPlace();
        }
        return;
      }
      const scopePresetBtn = t.closest("[data-ps-ch-scope-preset], [data-ps-ch-scope-all]");
      if (scopePresetBtn && state.editingChannel) {
        const preset = scopePresetBtn.getAttribute("data-ps-ch-scope-preset") || "down-recovery";
        const targetEvs = preset === "down-only" ? ["down"] : ["down", "recovery"];
        const map = cloneServiceEventsMap(state.editingChannel.serviceEvents);
        document.querySelectorAll(".ps-scope-card[data-ps-scope-card-id]").forEach(function (card) {
          const sid = card.getAttribute("data-ps-scope-card-id");
          if (sid) map[sid] = targetEvs.slice();
        });
        state.editingChannel.subAll = false;
        state.editingChannel.serviceEvents = map;
        state.editingChannel.serviceIds = Object.keys(map);
        syncChannelScopeUiInPlace();
        return;
      }
      if (t.closest("[data-ps-ch-scope-clear]") && state.editingChannel) {
        state.editingChannel.subAll = false;
        state.editingChannel.serviceEvents = {};
        state.editingChannel.serviceIds = [];
        syncChannelScopeUiInPlace();
        return;
      }
      const scopeGrpBtn = t.closest("[data-ps-ch-scope-group]");
      if (scopeGrpBtn && state.editingChannel) {
        const gid = scopeGrpBtn.getAttribute("data-ps-ch-scope-group");
        const mode = scopeGrpBtn.getAttribute("data-ps-ch-scope-group-mode") || "down-recovery";
        const grpEl = scopeGrpBtn.closest ? scopeGrpBtn.closest(".ps-scope-group") : null;
        const grpCards = grpEl && grpEl.querySelectorAll
          ? Array.from(grpEl.querySelectorAll(".ps-scope-card[data-ps-scope-card-id]"))
          : Array.from(document.querySelectorAll(".ps-scope-card[data-ps-scope-group-id=\"" + gid + "\"]"));
        const map = cloneServiceEventsMap(state.editingChannel.serviceEvents);
        grpCards.forEach(function (card) {
          const sid = card.getAttribute("data-ps-scope-card-id");
          if (!sid) return;
          if (mode === "clear") delete map[sid];
          else if (mode === "down-only") map[sid] = ["down"];
          else map[sid] = ["down", "recovery"];
        });
        state.editingChannel.subAll = false;
        state.editingChannel.serviceEvents = map;
        state.editingChannel.serviceIds = Object.keys(map);
        syncChannelScopeUiInPlace();
        return;
      }
      if (t.closest("[data-ps-ch-scope-clear-search]") && state.editingChannel) {
        const inp = document.getElementById("ps-ch-scope-search");
        if (inp) {
          inp.value = "";
          if (typeof inp.focus === "function") inp.focus();
        }
        applyChannelScopeSearchFilter("");
        return;
      }
      const sysModeBtn = t.closest("[data-ps-ch-sys-mode]");
      if (sysModeBtn && state.editingChannel) {
        const nextAll = sysModeBtn.getAttribute("data-ps-ch-sys-mode") === "all";
        setChannelSystemScopeMode(nextAll);
        return;
      }
      const sysEvBtn = t.closest("[data-ps-sys-ev]");
      if (sysEvBtn && state.editingChannel && !state.editingChannel.sysSubAll) {
        const tid = sysEvBtn.getAttribute("data-ps-sys-topic");
        const evKey = sysEvBtn.getAttribute("data-ps-sys-ev");
        const topic = tid ? getSystemTopicById(tid) : null;
        const allowed = topic && Array.isArray(topic.events) ? topic.events : SYSTEM_EVENT_KEYS;
        if (tid && allowed.indexOf(evKey) >= 0) {
          const map = cloneSystemEventsMap(state.editingChannel.systemEvents, false);
          const cur = Array.isArray(map[tid]) ? map[tid].slice() : [];
          const pos = cur.indexOf(evKey);
          if (pos >= 0) cur.splice(pos, 1);
          else cur.push(evKey);
          const nextEvs = normalizeSystemEventsList(cur, allowed);
          if (nextEvs.length > 0) map[tid] = nextEvs;
          else delete map[tid];
          state.editingChannel.systemEvents = map;
          state.editingChannel.systemTopics = Object.keys(map);
          syncChannelSystemUiInPlace();
        }
        return;
      }
      const sysPresetBtn = t.closest("[data-ps-ch-sys-preset]");
      if (sysPresetBtn && state.editingChannel) {
        const preset = sysPresetBtn.getAttribute("data-ps-ch-sys-preset") || "all";
        const map = {};
        (state.systemTopics || []).forEach(function (topic) {
          if (!topic || !topic.id) return;
          const supported = normalizeSystemEventsList(Array.isArray(topic.events) ? topic.events : ["alert", "recovery"]);
          if (preset === "alert-only") {
            if (supported.indexOf("alert") >= 0) map[topic.id] = ["alert"];
          } else if (supported.length > 0) {
            map[topic.id] = supported.slice();
          }
        });
        state.editingChannel.sysSubAll = false;
        state.editingChannel.systemEvents = map;
        state.editingChannel.systemTopics = Object.keys(map);
        syncChannelSystemUiInPlace();
        return;
      }
      if (t.closest("[data-ps-ch-sys-clear]") && state.editingChannel) {
        state.editingChannel.sysSubAll = false;
        state.editingChannel.systemEvents = {};
        state.editingChannel.systemTopics = [];
        syncChannelSystemUiInPlace();
        return;
      }
      const sysGrpBtn = t.closest("[data-ps-ch-sys-group]");
      if (sysGrpBtn && state.editingChannel) {
        const gid = sysGrpBtn.getAttribute("data-ps-ch-sys-group");
        const mode = sysGrpBtn.getAttribute("data-ps-ch-sys-group-mode") || "all";
        const grp = groupSystemTopics(state.systemTopics).find(function (g) { return g.id === gid; });
        const map = cloneSystemEventsMap(state.editingChannel.systemEvents, false);
        if (grp && Array.isArray(grp.items)) {
          grp.items.forEach(function (topic) {
            if (!topic || !topic.id) return;
            if (mode === "clear") {
              delete map[topic.id];
            } else {
              const supported = normalizeSystemEventsList(Array.isArray(topic.events) ? topic.events : ["alert", "recovery"]);
              if (supported.length > 0) map[topic.id] = supported.slice();
            }
          });
        }
        state.editingChannel.sysSubAll = false;
        state.editingChannel.systemEvents = map;
        state.editingChannel.systemTopics = Object.keys(map);
        syncChannelSystemUiInPlace();
        return;
      }


      // External Integrations: connectivity test & CRUD item buttons
      const intTestBtn = t.closest("[data-ps-int-test]");
      if (intTestBtn && getPC()) {
        const key = intTestBtn.getAttribute("data-ps-int-test");
        if (!state.integrationsDraft) initIntegrationsDraft();
        state.integrationTesting[key] = true;
        render();
        try {
          const override = state.integrationsDraft ? state.integrationsDraft[key] : undefined;
          const res = await getPC().testIntegration(key, override);
          state.integrationTestResults[key] = res || { status: "ok", reachable: true, summary: "检测完成", detail: "" };
          toast((res && res.summary) || (res && res.reachable ? "连通测试通过" : "检测完成"));
        } catch (err) {
          const msg = (err && (err.friendlyHint || err.message)) || "连通测试失败";
          state.integrationTestResults[key] = { status: "error", reachable: false, summary: "测试失败", detail: msg };
          toast("测试失败：" + msg);
        } finally {
          state.integrationTesting[key] = false;
          render();
        }
        return;
      }

      const limToggle = t.closest("[data-ps-lim-toggle]");
      if (limToggle && state.integrationsDraft) {
        const idx = Number(limToggle.getAttribute("data-ps-lim-toggle"));
        const item = state.integrationsDraft.docker.limits[idx];
        if (item) { item.enabled = item.enabled === false; state.integrationsDirty = true; render(); }
        return;
      }
      const limEdit = t.closest("[data-ps-lim-edit]");
      if (limEdit) { clearAllEditors(); state.editingLimitIdx = Number(limEdit.getAttribute("data-ps-lim-edit")); render(); return; }
      const limDel = t.closest("[data-ps-lim-del]");
      if (limDel && state.integrationsDraft) {
        state.integrationsDraft.docker.limits.splice(Number(limDel.getAttribute("data-ps-lim-del")), 1);
        state.editingLimitIdx = null;
        state.integrationsDirty = true;
        render();
        return;
      }

      const btToggle = t.closest("[data-ps-bt-toggle]");
      if (btToggle && state.integrationsDraft) {
        const idx = Number(btToggle.getAttribute("data-ps-bt-toggle"));
        const item = state.integrationsDraft.backup.targets[idx];
        if (item) { item.enabled = item.enabled === false; state.integrationsDirty = true; render(); }
        return;
      }
      const btEdit = t.closest("[data-ps-bt-edit]");
      if (btEdit) { clearAllEditors(); state.editingBackupTargetIdx = Number(btEdit.getAttribute("data-ps-bt-edit")); render(); return; }
      const btDel = t.closest("[data-ps-bt-del]");
      if (btDel && state.integrationsDraft) {
        state.integrationsDraft.backup.targets.splice(Number(btDel.getAttribute("data-ps-bt-del")), 1);
        state.editingBackupTargetIdx = null;
        state.integrationsDirty = true;
        render();
        return;
      }

      const pfxDel = t.closest("[data-ps-task-pfx-del]");
      if (pfxDel && state.integrationsDraft) {
        state.integrationsDraft.tasks.prefixes.splice(Number(pfxDel.getAttribute("data-ps-task-pfx-del")), 1);
        state.integrationsDirty = true;
        render();
        return;
      }

      // Import mode & snippet copy & extensions
      const impMode = t.closest("[data-ps-import-mode]");
      if (impMode) { state.importMode = impMode.getAttribute("data-ps-import-mode"); state.importDryRun = null; state.importPreviewRaw = ""; render(); return; }

      const snipBtn = t.closest("[data-ps-copy-snip]");
      if (snipBtn && getPC()) {
        const sn = buildDeploySnippets(getPC().get());
        const k = snipBtn.getAttribute("data-ps-copy-snip");
        copyStr(k === "docker" ? sn.dockerCmd : (k === "env" ? sn.envText : sn.nodeCmd), "部署片段已复制");
        return;
      }

      const extToggle = t.closest("[data-ps-ext-toggle]");
      if (extToggle && getPC()) {
        const idx = Number(extToggle.getAttribute("data-ps-ext-toggle"));
        const cfg = getPC().get();
        const exts = (cfg.extensions || []).slice();
        if (exts[idx]) {
          exts[idx].enabled = !exts[idx].enabled;
          try {
            await getPC().patch({ extensions: exts });
          } catch (err) {
            toast("切换扩展状态失败：" + ((err && err.message) || "未知错误"));
            render();
            return;
          }
          render();
        }
        return;
      }
      const extDel = t.closest("[data-ps-ext-del]");
      if (extDel && getPC()) {
        const idx = Number(extDel.getAttribute("data-ps-ext-del"));
        const cfg = getPC().get();
        const exts = (cfg.extensions || []).slice();
        exts.splice(idx, 1);
        try {
          await getPC().patch({ extensions: exts });
          toast("扩展已移除");
          render();
        } catch (err) {
          toast("移除扩展失败：" + ((err && err.message) || "未知错误"));
          render();
          return;
        }
        return;
      }

      // Named action buttons
      const actBtn = t.closest("[data-ps-action]");
      if (!actBtn) return;
      const action = actBtn.getAttribute("data-ps-action");
      if (action === "close-editor") { closeActiveEditor(); return; }
      if (action === "close-settings") { close(); return; }
      if (action === "open-onboard") { close(); openOnboarding(); return; }
      if (action === "save-site") { await handleSaveSite(); return; }
      if (action === "revert-site") {
        initSiteDraft();
        if (getPC()) {
          const savedSite = getPC().get().site;
          if (window.PortalI18n && typeof window.PortalI18n.setLocale === "function" && savedSite && savedSite.locale) {
            window.PortalI18n.setLocale(savedSite.locale, { persist: false, fromConfig: true });
          }
          getPC().applyVisuals(savedSite);
        }
        render();
        return;
      }
      if (action === "new-group") { clearAllEditors(); state.editingGroup = { isNew: true, id: "", label: "", subtitle: "" }; render(); return; }
      if (action === "cancel-group") { state.editingGroup = null; render(); return; }
      if (action === "save-group") { await handleSaveGroup(); return; }
      if (action === "new-bookmark") { openBookmarkEditor(null); return; }
      if (action === "new-command") { openCommandEditor(null); return; }
      if (action === "open-console-cats") { openConsoleCategoriesEditor(); return; }
      if (action === "save-command") { await handleSaveCommand(); return; }
      if (action === "delete-editing-command" && state.editingCommand && !state.editingCommand.isBuiltin) {
        await handleDeleteCustomCommand(state.editingCommand.id);
        return;
      }
      if (action === "toggle-hide-editing-builtin" && state.editingCommand && state.editingCommand.isBuiltin) {
        await handleToggleHideBuiltinCommand(state.editingCommand.id);
        return;
      }
      if (action === "reset-editing-builtin" && state.editingCommand && state.editingCommand.isBuiltin) {
        await handleResetBuiltinCommand(state.editingCommand.id);
        return;
      }
      if (action === "add-console-cat-draft" && Array.isArray(state.editingConsoleCats)) {
        syncConsoleCatsFormToState();
        if (state.editingConsoleCats.length >= 24) { state.editingConsoleCatsError = "最多支持 24 个指令分类"; render(); return; }
        state.editingConsoleCats.push({ id: "", label: "", icon: "⚡", order: state.editingConsoleCats.length, hidden: false, _isNew: true });
        render();
        return;
      }
      if (action === "save-console-cats") { await handleSaveConsoleCategories(); return; }
      if (action === "reset-all-cmd-overrides" && getPC()) {
        const ops = getOpsConsoleCfg(getPC().get());
        const nullOverrides = {};
        Object.keys(ops.builtinOverrides || {}).forEach(function (k) { nullOverrides[k] = null; });
        try {
          await getPC().patch({ opsConsole: { hiddenBuiltinIds: [], builtinOverrides: nullOverrides } });
          toast("已重置全部预置指令覆盖与隐藏设置");
          render();
        } catch (err) { toast("重置失败：" + ((err && err.message) || "未知错误")); }
        return;
      }
      if (action === "cancel-bookmark") { state.editingBookmark = null; render(); return; }
      if (action === "save-bookmark") { await handleSaveBookmark(); return; }
      if (action === "cancel-monitor") { state.editingMonitor = null; render(); return; }
      if (action === "save-monitor") { await handleSaveMonitor(); return; }
      if (action === "open-add-monitor") {
        close();
        if (window.PortalMonitor && typeof window.PortalMonitor.openAddMonitorModal === "function") {
          window.PortalMonitor.openAddMonitorModal();
        }
        return;
      }
      if (action === "cancel-builtin") { state.editingBuiltinId = null; render(); return; }
      if (action === "save-builtin" && getPC()) {
        const bid = actBtn.getAttribute("data-ps-bi-id");
        const cfg = getPC().get();
        const ovs = Object.assign({}, (cfg.cards && cfg.cards.builtinOverrides) || {});
        ovs[bid] = {
          name: String((document.getElementById("ps-bi-name") || {}).value || "").trim(),
          group: String((document.getElementById("ps-bi-group") || {}).value || "").trim(),
          url: String((document.getElementById("ps-bi-url") || {}).value || "").trim(),
          desc: String((document.getElementById("ps-bi-desc") || {}).value || "").trim()
        };
        try {
          await getPC().patch({ cards: Object.assign({}, cfg.cards, { builtinOverrides: ovs }) });
          state.editingBuiltinId = null;
          toast("内置卡片覆写已保存");
          render();
        } catch (err) {
          toast("保存覆写失败：" + ((err && err.message) || "未知错误"));
          render();
          return;
        }
        return;
      }
      if (action === "reset-builtin" && getPC()) {
        const bid = actBtn.getAttribute("data-ps-bi-id");
        try {
          const clearPatch = {};
          clearPatch[bid] = null;
          await getPC().patch({ cards: { builtinOverrides: clearPatch } });
          state.editingBuiltinId = null;
          toast("已恢复内置卡片默认属性");
          render();
        } catch (err) {
          toast("恢复默认失败：" + ((err && err.message) || "未知错误"));
          render();
          return;
        }
        return;
      }
      if (action === "new-host-item") { openHostEditor(-1); return; }
      if (action === "cancel-host-item") { closeActiveEditor(); return; }
      if (action === "test-host-item") { await handleTestHostItem(); return; }
      if (action === "save-host-item" && state.telemetryDraft) {
        const built = buildHostPayloadFromDraft(true);
        if (built.error) { toast(built.error); return; }
        if (state.editingHostIdx === -1) state.telemetryDraft.hosts.push(built.host);
        else state.telemetryDraft.hosts[state.editingHostIdx] = built.host;
        clearAllEditors();
        render();
        return;
      }
      if (action === "save-telemetry" && getPC() && state.telemetryDraft) {
        try {
          await getPC().patch({ telemetry: state.telemetryDraft });
          toast("主机遥测配置已保存");
        } catch (err) { toast("保存遥测配置失败：" + err.message); }
        render();
        return;
      }
      if (action === "new-channel") {
        clearAllEditors();
        state.channelScopeQuery = "";
        state.editingChannel = { isNew: true, name: "", type: "webhook", enabled: true, events: ["down", "recovery"], subAll: true, serviceIds: ["*"], serviceEvents: {}, _savedCustomServiceEvents: {}, sysSubAll: false, systemGlobalEvents: ["alert", "recovery"], systemTopics: [], systemEvents: {}, _savedCustomSystemEvents: {}, config: {} };
        render();
        return;
      }
      if (action === "cancel-channel") { state.editingChannel = null; render(); return; }
      if (action === "save-channel") { await handleSaveChannel(); return; }
      if (action === "export-download" && getPC()) {
        try {
          const data = await getPC().exportBundle(state.exportOpts);
          const json = JSON.stringify(data.bundle || data, null, 2);
          const blob = new Blob([json], { type: "application/json" });
          const a = document.createElement("a");
          a.href = URL.createObjectURL(blob);
          a.download = "portal-config-" + new Date().toISOString().slice(0, 10) + ".json";
          document.body.appendChild(a);
          a.click();
          setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 100);
          toast("配置包已开始下载");
        } catch (err) { toast("导出失败：" + err.message); }
        return;
      }
      if (action === "export-copy" && getPC()) {
        try {
          const opts = Object.assign({}, state.exportOpts, { includeSecrets: false });
          const data = await getPC().exportBundle(opts);
          copyStr(JSON.stringify(data.bundle || data, null, 2), "已复制脱敏配置 JSON");
        } catch (err) { toast("导出失败：" + err.message); }
        return;
      }
      if (action === "preview-import" && getPC()) {
        const ta = document.getElementById("ps-import-text");
        state.importRaw = ta ? ta.value : state.importRaw;
        state.importError = "";
        state.importDryRun = null;
        state.importPreviewRaw = "";
        let parsed = null;
        try { parsed = JSON.parse(state.importRaw); } catch (_) { state.importError = "JSON 解析失败，请检查格式。"; render(); return; }
        const bundle = (parsed && parsed.bundle) ? parsed.bundle : parsed;
        try {
          state.importDryRun = await getPC().importBundle({ bundle: bundle, mode: state.importMode, dryRun: true });
          state.importPreviewRaw = state.importRaw;
        } catch (err) {
          state.importError = "预检失败：" + ((err && err.message) || "未知错误");
        }
        render();
        return;
      }
      if (action === "confirm-import" && getPC()) {
        if (!state.importDryRun || state.importRaw !== state.importPreviewRaw) {
          state.importDryRun = null;
          state.importPreviewRaw = "";
          toast("导入内容已变化，请先重新预览导入变更 (Dry-Run)");
          render();
          return;
        }
        try {
          const parsed = JSON.parse(state.importRaw);
          const bundle = (parsed && parsed.bundle) ? parsed.bundle : parsed;
          await getPC().importBundle({ bundle: bundle, mode: state.importMode, dryRun: false });
          state.importDryRun = null;
          state.importPreviewRaw = "";
          state.importRaw = "";
          initSiteDraft();
          initTelemetryDraft();
          if (window.__portalHooks && typeof window.__portalHooks.reloadCardPrefs === "function") {
            await window.__portalHooks.reloadCardPrefs().catch(function () {});
          }
          toast("配置导入成功并已刷新");
          render();
        } catch (err) {
          state.importError = "导入失败：" + ((err && err.message) || "未知错误");
          render();
        }
        return;
      }
      if (action === "clear-import") { state.importDryRun = null; state.importPreviewRaw = ""; state.importError = ""; render(); return; }
      if (action === "new-ext") { state.addingExt = true; render(); return; }
      if (action === "cancel-ext") { state.addingExt = false; render(); return; }
      if (action === "clean-catalog" && getPC()) {
        const cfg = getPC().get();
        const ok = typeof window.confirm === "function" ? window.confirm("确认切换到纯净空白目录？将隐藏全部历史预置卡片（保留你的自定义书签与监控）。") : true;
        if (!ok) return;
        const curGroups = Array.isArray(cfg.groups) ? cfg.groups : [];
        const legacyIds = new Set(["sovereign", "ops", "collab"]);
        const allLegacyOnly = curGroups.length > 0 && curGroups.every(function (g) { return g && (g.builtin || legacyIds.has(g.id)); });
        const bms = (cfg.cards && Array.isArray(cfg.cards.bookmarks)) ? cfg.cards.bookmarks : [];
        const customMons = (window.PortalMonitor && typeof window.PortalMonitor.getCustomServices === "function") ? window.PortalMonitor.getCustomServices() : [];
        const hasCardsInLegacy = bms.some(function (b) { return b && legacyIds.has(b.group); }) || customMons.some(function (m) { return m && legacyIds.has(m.group); });
        const patchBody = { cards: Object.assign({}, cfg.cards, { hideAllBuiltins: true }) };
        if (allLegacyOnly && !hasCardsInLegacy) {
          patchBody.groups = [
            { id: "services", label: "常用服务", subtitle: "", icon: "🧩", order: 0, builtin: false, hidden: false },
            { id: "bookmarks", label: "快捷书签", subtitle: "", icon: "⭐", order: 1, builtin: false, hidden: false }
          ];
        }
        try {
          await getPC().patch(patchBody);
          state.editingBuiltinId = null;
          state.cardFilter = "all";
          toast("已切换为纯净空白目录，历史预置项已全部隐藏");
          render();
        } catch (err) {
          toast("切换失败：" + ((err && (err.friendlyHint || err.message)) || "未知错误"));
        }
        return;
      }
      if (action === "restore-builtins" && getPC()) {
        const cfg = getPC().get();
        try {
          await getPC().patch({ cards: Object.assign({}, cfg.cards, { hideAllBuiltins: false }) });
          toast("已恢复显示历史预置项");
          render();
        } catch (err) {
          toast("操作失败：" + ((err && (err.friendlyHint || err.message)) || "未知错误"));
        }
        return;
      }
      if (action === "check-integrations-env") { await loadIntegrationsStatus(false); return; }
      if (action === "revert-integrations") {
        initIntegrationsDraft();
        state.editingLimitIdx = null;
        state.editingBackupTargetIdx = null;
        render();
        return;
      }
      if (action === "save-integrations" && getPC()) {
        if (!state.integrationsDraft) initIntegrationsDraft();
        try {
          await getPC().patch({ integrations: state.integrationsDraft });
          initIntegrationsDraft();
          toast("外部集成配置已保存");
          render();
          loadIntegrationsStatus(true);
        } catch (err) {
          toast("保存集成配置失败：" + ((err && (err.friendlyHint || err.message)) || "未知错误"));
        }
        return;
      }
      if (action === "import-docker-yaml" && getPC()) {
        if (!state.integrationsDraft) initIntegrationsDraft();
        try {
          const data = await getPC().getDockerLimits();
          const yamlRules = Array.isArray(data && data.yamlRules) ? data.yamlRules : [];
          if (!yamlRules.length) {
            toast("未在 docker-limits.yaml 中找到可导入的限额规则");
            return;
          }
          const existing = state.integrationsDraft.docker.limits.slice();
          const existingNames = new Set(existing.map(function (r) { return r && r.name; }));
          let added = 0;
          yamlRules.forEach(function (r, idx) {
            if (!r || !r.name || existingNames.has(r.name) || existing.length >= 100) return;
            existingNames.add(r.name);
            existing.push({
              id: r.id || ("lim-" + Date.now().toString(36) + "-" + idx),
              name: String(r.name).trim(),
              matchType: r.matchType === "regex" ? "regex" : "exact",
              memory: String(r.memory || "").trim(),
              memswap: String(r.memswap || "").trim(),
              cpus: r.cpus != null ? String(r.cpus).trim() : "",
              enabled: r.enabled !== false
            });
            added++;
          });
          state.integrationsDraft.docker.limits = existing;
          if (added > 0) state.integrationsDirty = true;
          toast(added > 0 ? ("已导入 " + added + " 条规则（请点击「保存集成配置」生效）") : "YAML 中的规则均已存在，无新增项");
          render();
        } catch (err) {
          toast("导入 YAML 失败：" + ((err && (err.friendlyHint || err.message)) || "未知错误"));
        }
        return;
      }
      if (action === "new-docker-limit") { clearAllEditors(); state.editingLimitIdx = -1; render(); return; }
      if (action === "cancel-docker-limit") { state.editingLimitIdx = null; render(); return; }
      if (action === "save-docker-limit" && state.integrationsDraft) {
        const name = String((document.getElementById("ps-lim-name") || {}).value || "").trim();
        const matchType = String((document.getElementById("ps-lim-match") || {}).value || "exact") === "regex" ? "regex" : "exact";
        const memory = String((document.getElementById("ps-lim-mem") || {}).value || "").trim();
        const memswap = String((document.getElementById("ps-lim-swap") || {}).value || "").trim();
        const cpus = String((document.getElementById("ps-lim-cpus") || {}).value || "").trim();
        const enabled = Boolean((document.getElementById("ps-lim-enabled") || {}).checked);
        const memRe = /^[0-9]+(?:\.[0-9]+)?[kmgKMG][bB]?$/;
        if (!name || name.length > 120) { toast("容器名/正则长度需为 1–120 字符"); return; }
        if (matchType === "regex") {
          try { new RegExp(name); } catch (_) { toast("正则表达式语法无效"); return; }
        }
        if (!memRe.test(memory)) { toast("内存上限格式无效（示例：512m / 2g / 4G）"); return; }
        if (memswap && memswap !== "-1" && !memRe.test(memswap)) { toast("Swap 上限需留空、填 -1 或同内存格式（如 4g）"); return; }
        if (cpus && (!/^[0-9]+(?:\.[0-9]+)?$/.test(cpus) || Number(cpus) <= 0)) { toast("CPU 核数需为正数（如 1.5 或 2）"); return; }
        const list = state.integrationsDraft.docker.limits;
        const existing = state.editingLimitIdx >= 0 ? list[state.editingLimitIdx] : null;
        const item = {
          id: (existing && existing.id) || ("lim-" + Date.now().toString(36)),
          name: name, matchType: matchType, memory: memory, memswap: memswap, cpus: cpus, enabled: enabled
        };
        if (state.editingLimitIdx === -1) {
          if (list.length >= 100) { toast("最多配置 100 条限额规则"); return; }
          list.push(item);
        } else if (state.editingLimitIdx >= 0 && state.editingLimitIdx < list.length) {
          list[state.editingLimitIdx] = item;
        }
        state.editingLimitIdx = null;
        state.integrationsDirty = true;
        render();
        return;
      }
      if (action === "new-backup-target") { clearAllEditors(); state.editingBackupTargetIdx = -1; render(); return; }
      if (action === "cancel-backup-target") { state.editingBackupTargetIdx = null; render(); return; }
      if (action === "save-backup-target" && state.integrationsDraft) {
        const label = String((document.getElementById("ps-bt-label") || {}).value || "").trim();
        const key = String((document.getElementById("ps-bt-key") || {}).value || "").trim();
        const warnHours = Math.max(1, Math.min(720, Math.round(Number((document.getElementById("ps-bt-warn") || {}).value) || state.integrationsDraft.backup.maxAgeHours || 26)));
        const enabled = Boolean((document.getElementById("ps-bt-enabled") || {}).checked);
        if (!label || !key) { toast("请填写备份显示名称与 JSON 键名"); return; }
        if (!/^[A-Za-z0-9._-]{1,64}$/.test(key)) { toast("JSON 键名仅支持字母、数字、点、下划线与短横线"); return; }
        const list = state.integrationsDraft.backup.targets;
        const existing = state.editingBackupTargetIdx >= 0 ? list[state.editingBackupTargetIdx] : null;
        const item = {
          id: (existing && existing.id) || key,
          label: label, key: key, warnHours: warnHours, enabled: enabled
        };
        if (state.editingBackupTargetIdx === -1) {
          if (list.length >= 20) { toast("最多配置 20 个备份监控项"); return; }
          list.push(item);
        } else if (state.editingBackupTargetIdx >= 0 && state.editingBackupTargetIdx < list.length) {
          list[state.editingBackupTargetIdx] = item;
        }
        state.editingBackupTargetIdx = null;
        state.integrationsDirty = true;
        render();
        return;
      }
      if (action === "copy-backup-json-tpl") {
        copyStr(BACKUP_JSON_TEMPLATE, "10 行标准 JSON 备份模板已复制");
        return;
      }
      if (action === "add-task-prefix" && state.integrationsDraft) {
        const inp = document.getElementById("ps-int-task-prefix-input");
        const val = String((inp && inp.value) || "").trim();
        if (!/^[A-Za-z0-9_-]{1,40}$/.test(val)) { toast("任务前缀仅支持 1–40 位字母、数字、下划线与短横线"); return; }
        const list = state.integrationsDraft.tasks.prefixes;
        if (list.length >= 20) { toast("最多添加 20 个任务前缀"); return; }
        if (list.includes(val)) { toast("该前缀已存在"); return; }
        list.push(val);
        state.integrationsDirty = true;
        render();
        return;
      }
      if (action === "save-ext" && getPC()) {
        const id = String((document.getElementById("ps-ext-id") || {}).value || "").trim();
        const name = String((document.getElementById("ps-ext-name") || {}).value || "").trim() || id;
        const scriptUrl = String((document.getElementById("ps-ext-js") || {}).value || "").trim();
        const styleUrl = String((document.getElementById("ps-ext-css") || {}).value || "").trim();
        if (!/^[a-zA-Z0-9_-]{1,40}$/.test(id)) { toast("扩展 ID 格式无效"); return; }
        if (scriptUrl && !getPC().isSafeExtensionAssetPath(scriptUrl)) { toast("脚本路径必须以 /extensions/ 开头且不含 .."); return; }
        if (styleUrl && !getPC().isSafeExtensionAssetPath(styleUrl)) { toast("样式路径必须以 /extensions/ 开头且不含 .."); return; }
        const cfg = getPC().get();
        const exts = (cfg.extensions || []).slice();
        const extItem = { id: id, name: name, enabled: true, settings: {} };
        if (scriptUrl) extItem.scriptUrl = scriptUrl;
        if (styleUrl) extItem.styleUrl = styleUrl;
        exts.push(extItem);
        try {
          await getPC().patch({ extensions: exts });
          state.addingExt = false;
          toast("扩展已添加");
          render();
        } catch (err) {
          toast("添加扩展失败：" + ((err && err.message) || "未知错误"));
          render();
          return;
        }
        return;
      }
    });

    document.addEventListener("input", function (e) {
      const t = e.target;
      if (!t) return;
      if (t.hasAttribute && t.hasAttribute("data-site-field") && state.siteDraft) {
        const key = t.getAttribute("data-site-field");
        state.siteDraft[key] = t.value;
        state.siteDirty = true;
        if (getPC()) getPC().applyVisuals(state.siteDraft);
        syncSiteDirtyUi();
        return;
      }
      if (t.id === "ps-accent-picker" && state.siteDraft) {
        state.siteDraft.accentColor = t.value;
        state.siteDirty = true;
        if (getPC()) getPC().applyVisuals(state.siteDraft);
        syncSiteDirtyUi();
        return;
      }
      if (t.id === "ob-title" && state.onboardSite) {
        state.onboardSite.title = t.value;
        state.onboardSite.shortTitle = t.value.slice(0, 16);
        if (getPC()) getPC().applyVisuals(state.onboardSite);
        return;
      }
      if (t.id === "ps-ch-scope-search" && state.editingChannel) {
        applyChannelScopeSearchFilter(t.value);
        return;
      }
      if (t.id === "ob-emoji" && state.onboardSite) {
        state.onboardSite.logoEmoji = t.value;
        if (getPC()) getPC().applyVisuals(state.onboardSite);
        return;
      }
      if (t.id === "ps-import-text") {
        state.importRaw = t.value;
        if (state.importDryRun && state.importRaw !== state.importPreviewRaw) {
          state.importDryRun = null;
          state.importPreviewRaw = "";
          state.importError = "";
          const sumBox = document.querySelector(".ps-summary-box");
          if (sumBox && typeof sumBox.remove === "function") sumBox.remove();
        }
        return;
      }
      if (state.editingBookmark) {
        if (t.id === "ps-bm-name") state.editingBookmark.name = t.value;
        else if (t.id === "ps-bm-url") state.editingBookmark.url = t.value;
        else if (t.id === "ps-bm-desc") state.editingBookmark.desc = t.value;
        else if (t.id === "ps-bm-badge") state.editingBookmark.badge = t.value;
        else if (t.id === "ps-bm-tags") state.editingBookmark.tags = t.value.split(/[,，]/).map(function (x) { return x.trim(); }).filter(Boolean);
        else if (t.id === "ps-bm-ival") { state.editingBookmark._iconVal = t.value; state.editingBookmark._iconTouched = true; }
      }
      if (state.editingMonitor) {
        if (t.id === "ps-mon-name") state.editingMonitor.name = t.value;
        else if (t.id === "ps-mon-link-url") state.editingMonitor.linkUrl = t.value;
        else if (t.id === "ps-mon-url") state.editingMonitor.url = t.value;
        else if (t.id === "ps-mon-desc") state.editingMonitor.desc = t.value;
        else if (t.id === "ps-mon-host") state.editingMonitor.host = t.value;
        else if (t.id === "ps-mon-host-chip") state.editingMonitor.hostChip = t.value;
        else if (t.id === "ps-mon-auth") state.editingMonitor.auth = t.value;
        else if (t.id === "ps-mon-tags") state.editingMonitor.tags = t.value.split(/[,，]/).map(function (x) { return x.trim(); }).filter(Boolean).slice(0, 20);
        else if (t.id === "ps-mon-ival") { state.editingMonitor._iconVal = t.value; state.editingMonitor._iconTouched = true; }
      }
      if (state.editingHostIdx !== null && t.id && t.id.startsWith("ps-host-")) {
        syncHostFormToState();
        return;
      }
      if (state.integrationsDraft && t.hasAttribute) {
        if (t.hasAttribute("data-ps-int-field")) {
          const parts = t.getAttribute("data-ps-int-field").split(".");
          if (parts.length === 2 && state.integrationsDraft[parts[0]]) {
            state.integrationsDraft[parts[0]][parts[1]] = t.value;
            state.integrationsDirty = true;
          }
          return;
        }
        if (t.hasAttribute("data-ps-int-num")) {
          const parts = t.getAttribute("data-ps-int-num").split(".");
          if (parts.length === 2 && state.integrationsDraft[parts[0]]) {
            const n = Number(t.value);
            if (Number.isFinite(n)) {
              state.integrationsDraft[parts[0]][parts[1]] = Math.max(1, Math.min(720, Math.round(n)));
              state.integrationsDirty = true;
            }
          }
          return;
        }
      }
      if (t.id === "ps-cmd-search") {
        state.cmdSearch = String(t.value || "");
        render();
        const nextInp = document.getElementById("ps-cmd-search");
        if (nextInp && typeof nextInp.focus === "function") {
          nextInp.focus();
          try { nextInp.setSelectionRange(nextInp.value.length, nextInp.value.length); } catch (_) {}
        }
        return;
      }
    });

    document.addEventListener("change", async function (e) {
      const t = e.target;
      if (!t) return;
      if (t.hasAttribute && t.hasAttribute("data-site-select") && state.siteDraft) {
        const key = t.getAttribute("data-site-select");
        state.siteDraft[key] = t.value;
        state.siteDirty = true;
        if (key === "locale" && window.PortalI18n && typeof window.PortalI18n.setLocale === "function") {
          window.PortalI18n.setLocale(t.value, { persist: false });
        }
        if (getPC()) getPC().applyVisuals(state.siteDraft);
        render();
        return;
      }
      if (t.hasAttribute && t.hasAttribute("data-site-toggle") && state.siteDraft) {
        const key = t.getAttribute("data-site-toggle");
        state.siteDraft[key] = Boolean(t.checked);
        state.siteDirty = true;
        if (getPC()) getPC().applyVisuals(state.siteDraft);
        syncSiteDirtyUi();
        return;
      }
      if (t.id === "ps-preserve-preset") {
        state.preservePresetData = Boolean(t.checked);
        return;
      }
      if (t.hasAttribute && t.hasAttribute("data-ps-module") && getPC()) {
        const modKey = t.getAttribute("data-ps-module");
        const nextVal = Boolean(t.checked);
        const patchObj = { modules: {} };
        patchObj.modules[modKey] = nextVal;
        try {
          await getPC().patch(patchObj);
          toast((nextVal ? "已启用模块：" : "已关闭模块：") + modKey);
        } catch (err) {
          toast("切换失败：" + ((err && err.message) || "未知错误"));
          render();
        }
        return;
      }
      if (t.hasAttribute && t.hasAttribute("data-ps-hide-builtins") && getPC()) {
        const cfg = getPC().get();
        try {
          await getPC().patch({ cards: Object.assign({}, cfg.cards, { hideAllBuiltins: Boolean(t.checked) }) });
        } catch (err) {
          toast("更新内置卡片显隐失败：" + ((err && err.message) || "未知错误"));
          render();
          return;
        }
        render();
        return;
      }
      if (t.hasAttribute && t.hasAttribute("data-ps-hide-all-builtins-cmd") && getPC()) {
        try {
          await getPC().patch({ opsConsole: { hideAllBuiltins: Boolean(t.checked) } });
          toast(t.checked ? "已隐藏全部预置指令" : "已恢复显示预置指令");
        } catch (err) {
          toast("更新预置指令显隐失败：" + ((err && err.message) || "未知错误"));
        }
        render();
        return;
      }
      if (t.id === "ps-cmd-method" && state.editingCommand) {
        syncCommandFormToState();
        render();
        return;
      }
      if (t.id && t.id.startsWith("ps-cmd-") && state.editingCommand) {
        syncCommandFormToState();
        return;
      }
      if (t.hasAttribute && t.hasAttribute("data-ps-tel-toggle") && state.telemetryDraft) {
        state.telemetryDraft.enabled = Boolean(t.checked);
        return;
      }
      if (state.integrationsDraft && t.hasAttribute) {
        if (t.hasAttribute("data-ps-int-toggle")) {
          const parts = t.getAttribute("data-ps-int-toggle").split(".");
          if (parts.length === 2 && state.integrationsDraft[parts[0]]) {
            state.integrationsDraft[parts[0]][parts[1]] = Boolean(t.checked);
            state.integrationsDirty = true;
          }
          return;
        }
        if (t.hasAttribute("data-ps-int-select")) {
          const parts = t.getAttribute("data-ps-int-select").split(".");
          if (parts.length === 2 && state.integrationsDraft[parts[0]]) {
            state.integrationsDraft[parts[0]][parts[1]] = t.value;
            state.integrationsDirty = true;
            if (parts[0] === "backup" && parts[1] === "mode") render();
          }
          return;
        }
      }
      if (t.id === "ps-tel-interval" && state.telemetryDraft) {
        state.telemetryDraft.intervalSec = Number(t.value) || 5;
        return;
      }
      if (t.id === "ps-tel-window" && state.telemetryDraft) {
        state.telemetryDraft.windowMinutes = Number(t.value) || 15;
        return;
      }
      if (t.id === "ps-bm-group" && state.editingBookmark) {
        state.editingBookmark.group = t.value;
        return;
      }
      if (t.id === "ps-bm-newtab" && state.editingBookmark) {
        state.editingBookmark.openInNewTab = Boolean(t.checked);
        return;
      }
      if (state.editingMonitor) {
        if (t.id === "ps-mon-group") { state.editingMonitor.group = t.value; return; }
        if (t.id === "ps-mon-type") { state.editingMonitor.type = t.value === "tcp" ? "tcp" : "http"; return; }
        if (t.id === "ps-mon-ival") { state.editingMonitor._iconVal = t.value; state.editingMonitor._iconTouched = true; return; }
      }
      if (t.id === "ps-host-type" && state.editingHostIdx !== null) {
        syncHostFormToState();
        if (state.editingHostDraft) state.editingHostDraft.type = t.value === "ssh" ? "ssh" : "local";
        state.hostTestResult = null;
        render();
        return;
      }
      if (state.editingHostIdx !== null && t.id && t.id.startsWith("ps-host-")) {
        syncHostFormToState();
        return;
      }
      if (t.id === "ps-ch-type" && state.editingChannel) {
        syncChannelFormToState();
        state.editingChannel.type = t.value;
        render();
        return;
      }
      if (t.id === "ps-ch-sub-all" && state.editingChannel) {
        setChannelScopeMode(Boolean(t.checked));
        return;
      }
      if (t.id === "ps-ch-sys-sub-all" && state.editingChannel) {
        setChannelSystemScopeMode(Boolean(t.checked));
        return;
      }
      if (state.editingChannel && t.hasAttribute && t.hasAttribute("data-ps-ch-sys-topic")) {
        const tid = t.getAttribute("data-ps-ch-sys-topic");
        if (tid) {
          const topic = getSystemTopicById(tid);
          const supported = normalizeSystemEventsList(topic && Array.isArray(topic.events) ? topic.events : ["alert", "recovery"]);
          const map = cloneSystemEventsMap(state.editingChannel.systemEvents, false);
          if (t.checked) {
            const defaultPick = supported.filter(function (k) { return k === "alert" || k === "recovery"; });
            const pick = defaultPick.length ? defaultPick : supported;
            if (pick.length > 0) map[tid] = pick.slice();
          } else {
            delete map[tid];
          }
          state.editingChannel.systemEvents = map;
          state.editingChannel.systemTopics = Object.keys(map);
          syncChannelSystemUiInPlace();
        }
        return;
      }
      if (state.editingChannel && t.hasAttribute && t.hasAttribute("data-ps-ch-sys-global-ev")) {
        syncChannelFormToState();
        syncChannelSystemUiInPlace();
        return;
      }
      if (state.editingChannel && t.hasAttribute && t.hasAttribute("data-ps-ch-svc")) {
        const sid = t.getAttribute("data-ps-ch-svc");
        if (sid) {
          const map = cloneServiceEventsMap(state.editingChannel.serviceEvents);
          if (t.checked) {
            if (!Array.isArray(map[sid]) || map[sid].length === 0) map[sid] = ["down", "recovery"];
          } else {
            delete map[sid];
          }
          state.editingChannel.serviceEvents = map;
          state.editingChannel.serviceIds = Object.keys(map);
          syncChannelScopeUiInPlace();
        }
        return;
      }
      if (state.editingChannel && (t.id === "ps-ch-enabled" || t.id === "ps-ch-priority" || t.id === "ps-ch-clear-secret" || t.id === "ps-ch-clear-token" || (t.hasAttribute && (t.hasAttribute("data-ps-ch-event") || t.hasAttribute("data-ps-ch-ev"))))) {
        syncChannelFormToState();
        if (t.hasAttribute && (t.hasAttribute("data-ps-ch-event") || t.hasAttribute("data-ps-ch-ev"))) {
          syncChannelScopeUiInPlace();
        }
        return;
      }
      if (t.hasAttribute && t.hasAttribute("data-ps-exp-opt")) {
        const k = t.getAttribute("data-ps-exp-opt");
        if (k === "includeSecrets" && t.checked) {
          const ok = typeof window.confirm === "function" ? window.confirm("确认在导出包中包含明文 Webhook/Token 密钥？请勿将含密钥的文件分享给他人！") : true;
          if (!ok) { t.checked = false; return; }
        }
        state.exportOpts[k] = Boolean(t.checked);
        return;
      }
      if (t.id === "ps-import-file" && t.files && t.files[0]) {
        const file = t.files[0];
        if (typeof file.text === "function") {
          file.text().then(function (txt) {
            state.importRaw = txt;
            state.importDryRun = null;
            state.importPreviewRaw = "";
            state.importError = "";
            render();
          }).catch(function () {});
        }
      }
    });

    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape") {
        if (state.onboardOpen) {
          e.preventDefault();
          closeOnboarding(false);
        } else if (hasActiveEditor()) {
          e.preventDefault();
          closeActiveEditor();
        } else if (state.open) {
          e.preventDefault();
          close();
        }
      }
    });
  }

  function init() {
    if (state.initialized) return;
    state.initialized = true;
    bindEvents();
    const pc = getPC();
    if (!pc) return;
    pc.subscribe(function (cfg, eventType, detail) {
      if (eventType === "channels" && detail && Array.isArray(detail.items)) {
        state.channels = detail.items;
        if (state.open && state.tab === "monitor") {
          if (state.editingChannel) syncChannelFormToState();
          render();
        }
      } else if (eventType === "extensions" && state.open && state.tab === "modules") {
        render();
      } else if (eventType === "config" && state.open && !state.siteDirty) {
        initSiteDraft();
        if (!state.integrationsDirty) initIntegrationsDraft();
        if (state.tab !== "monitor" && state.tab !== "integrations") render();
      }
    });
    if (window.PortalI18n && typeof window.PortalI18n.subscribe === "function") {
      window.PortalI18n.subscribe(function () {
        if (!state.siteDirty) initSiteDraft();
        if (state.open) render();
        if (state.onboardOpen) renderOnboarding();
      });
    }
    pc.ready.then(function (cfg) {
      const rt = typeof pc.getRuntime === "function" ? pc.getRuntime() : null;
      if (rt && rt.isLegacyProfile === true) return;
      if (cfg && cfg.onboarding && !cfg.onboarding.completed && !cfg.onboarding.dismissed) {
        openOnboarding();
      }
    });
  }

  function onMonitorsChanged() {
    if (!state.open) return;
    if (state.editingMonitor && window.PortalMonitor && typeof window.PortalMonitor.getAllUserMonitors === "function") {
      const exists = window.PortalMonitor.getAllUserMonitors({ includeHidden: true }).some(function (m) { return m && m.id === state.editingMonitor.id; });
      if (!exists) state.editingMonitor = null;
    }
    if (state.tab === "cards" && !hasActiveEditor()) {
      render();
    }
  }

  window.PortalSettings = {
    init: init,
    open: open,
    close: close,
    isOpen: function () { return state.open; },
    openBookmarkEditor: openBookmarkEditor,
    openMonitorEditor: openMonitorEditor,
    deleteBookmark: deleteBookmarkById,
    onMonitorsChanged: onMonitorsChanged,
    openCommandEditor: openCommandEditor,
    openConsoleCategoriesEditor: openConsoleCategoriesEditor,
    openChannelEditor: openChannelEditor,
    openOnboarding: openOnboarding,
    closeOnboarding: closeOnboarding
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();

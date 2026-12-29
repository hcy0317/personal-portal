(function () {
  "use strict";

  const CACHE_KEY = "portal_config_cache_v1";
  const API_BASE_CACHE_KEY = "portal_api_base_v1";
  const DEFAULT_TITLE = "Personal Portal";
  const DEFAULT_SHORT_TITLE = "Portal";
  const DEFAULT_SUBTITLE = "点击卡片右上角 ⓘ 可看服务说明与专属操作";
  const DEFAULT_ACCENT = "#38BDF8";

  function i18nT(key, vars, fallback) {
    if (typeof window !== "undefined" && window.PortalI18n && typeof window.PortalI18n.t === "function") {
      return window.PortalI18n.t(key, vars);
    }
    return fallback !== undefined ? fallback : key;
  }
  function i18nTx(zh, en, vars) {
    if (typeof window !== "undefined" && window.PortalI18n && typeof window.PortalI18n.tx === "function") {
      return window.PortalI18n.tx(zh, en, vars);
    }
    return zh;
  }
  function localizeDefault(text) {
    if (typeof window !== "undefined" && window.PortalI18n && typeof window.PortalI18n.localizeDefaultText === "function") {
      return window.PortalI18n.localizeDefaultText(text);
    }
    return text;
  }

  function deepClone(obj) {
    try { return JSON.parse(JSON.stringify(obj)); } catch (_) { return obj; }
  }

  function createDefaultIntegrations() {
    return {
      beszel: {
        enabled: false,
        url: ""
      },
      docker: {
        enabled: false,
        apiUrl: "http://127.0.0.1:23750",
        dozzleUrl: "",
        limitsMode: "config",
        limitsFile: "",
        limits: []
      },
      backup: {
        enabled: false,
        mode: "disabled",
        summaryFilePath: "",
        statusUrl: "",
        maxAgeHours: 26,
        targets: []
      },
      tailscale: {
        tailnetName: "",
        tailnetLockEnabled: false
      },
      tasks: {
        enabled: false,
        prefixes: []
      },
      hindsight: {
        enabled: false,
        apiUrl: "http://127.0.0.1:8888",
        configDir: "",
        containerName: "hindsight"
      }
    };
  }

  function clampHours(val, fallback) {
    const n = Number(val);
    if (!Number.isFinite(n)) return fallback;
    return Math.max(1, Math.min(720, Math.round(n)));
  }

  function normalizeTelemetryHost(rawHost) {
    if (!rawHost || typeof rawHost !== "object") return null;
    const h = deepClone(rawHost);
    h.type = h.type === "ssh" ? "ssh" : "local";
    h.enabled = h.enabled !== false;
    h.sshTarget = typeof h.sshTarget === "string" ? h.sshTarget.trim() : "";
    h.sshUser = typeof h.sshUser === "string" ? h.sshUser.trim() : "";
    if (h.sshPort !== null && h.sshPort !== undefined && h.sshPort !== "") {
      const p = Number(h.sshPort);
      h.sshPort = (Number.isInteger(p) && p >= 1 && p <= 65535) ? p : null;
    } else {
      h.sshPort = null;
    }
    h.sshKeyPath = typeof h.sshKeyPath === "string" ? h.sshKeyPath.trim() : "";
    h.sshStrictHostKey = ["default", "accept-new", "yes", "no"].includes(h.sshStrictHostKey)
      ? h.sshStrictHostKey
      : "default";
    if (!Array.isArray(h.disks)) h.disks = [];
    return h;
  }

  function normalizeIntegrations(rawInt) {
    const out = createDefaultIntegrations();
    if (!rawInt || typeof rawInt !== "object") return out;
    if (rawInt.beszel && typeof rawInt.beszel === "object") {
      if (Object.prototype.hasOwnProperty.call(rawInt.beszel, "enabled")) out.beszel.enabled = Boolean(rawInt.beszel.enabled);
      if (typeof rawInt.beszel.url === "string") out.beszel.url = rawInt.beszel.url.trim();
    }
    if (rawInt.docker && typeof rawInt.docker === "object") {
      const d = rawInt.docker;
      if (Object.prototype.hasOwnProperty.call(d, "enabled")) out.docker.enabled = Boolean(d.enabled);
      if (typeof d.apiUrl === "string" && d.apiUrl.trim()) out.docker.apiUrl = d.apiUrl.trim();
      if (typeof d.dozzleUrl === "string") out.docker.dozzleUrl = d.dozzleUrl.trim();
      if (["auto", "config", "file", "disabled"].includes(d.limitsMode)) out.docker.limitsMode = d.limitsMode;
      if (typeof d.limitsFile === "string") out.docker.limitsFile = d.limitsFile.trim();
      if (Array.isArray(d.limits)) {
        out.docker.limits = d.limits
          .filter(function (r) { return r && typeof r === "object" && typeof r.name === "string" && r.name.trim(); })
          .slice(0, 100)
          .map(function (r, idx) {
            return {
              id: (typeof r.id === "string" && r.id.trim()) ? r.id.trim() : ("lim-" + (idx + 1)),
              name: r.name.trim().slice(0, 120),
              matchType: r.matchType === "regex" ? "regex" : "exact",
              memory: typeof r.memory === "string" ? r.memory.trim() : "",
              memswap: typeof r.memswap === "string" ? r.memswap.trim() : "",
              cpus: r.cpus != null ? String(r.cpus).trim() : "",
              enabled: r.enabled !== false
            };
          });
      }
    }
    if (rawInt.backup && typeof rawInt.backup === "object") {
      const b = rawInt.backup;
      if (Object.prototype.hasOwnProperty.call(b, "enabled")) out.backup.enabled = Boolean(b.enabled);
      if (["disabled", "file", "url"].includes(b.mode)) out.backup.mode = b.mode;
      if (typeof b.summaryFilePath === "string") out.backup.summaryFilePath = b.summaryFilePath.trim();
      if (typeof b.statusUrl === "string") out.backup.statusUrl = b.statusUrl.trim();
      if (b.maxAgeHours !== undefined) out.backup.maxAgeHours = clampHours(b.maxAgeHours, 26);
      if (Array.isArray(b.targets)) {
        out.backup.targets = b.targets
          .filter(function (t) { return t && typeof t === "object" && typeof t.key === "string" && t.key.trim(); })
          .slice(0, 20)
          .map(function (t, idx) {
            const key = t.key.trim();
            return {
              id: (typeof t.id === "string" && t.id.trim()) ? t.id.trim() : (key || "target-" + (idx + 1)),
              label: (typeof t.label === "string" && t.label.trim()) ? t.label.trim() : key,
              key: key,
              warnHours: clampHours(t.warnHours, out.backup.maxAgeHours),
              enabled: t.enabled !== false
            };
          });
      }
    }
    if (rawInt.tailscale && typeof rawInt.tailscale === "object") {
      if (typeof rawInt.tailscale.tailnetName === "string") out.tailscale.tailnetName = rawInt.tailscale.tailnetName.trim();
      if (Object.prototype.hasOwnProperty.call(rawInt.tailscale, "tailnetLockEnabled")) {
        out.tailscale.tailnetLockEnabled = Boolean(rawInt.tailscale.tailnetLockEnabled);
      }
    }
    if (rawInt.tasks && typeof rawInt.tasks === "object") {
      if (Object.prototype.hasOwnProperty.call(rawInt.tasks, "enabled")) out.tasks.enabled = Boolean(rawInt.tasks.enabled);
      if (Array.isArray(rawInt.tasks.prefixes)) {
        out.tasks.prefixes = rawInt.tasks.prefixes
          .map(function (p) { return String(p || "").trim(); })
          .filter(function (p) { return /^[A-Za-z0-9_-]{1,40}$/.test(p); })
          .slice(0, 20);
      }
    }
    if (rawInt.hindsight && typeof rawInt.hindsight === "object") {
      const hs = rawInt.hindsight;
      if (Object.prototype.hasOwnProperty.call(hs, "enabled")) out.hindsight.enabled = Boolean(hs.enabled);
      if (typeof hs.apiUrl === "string" && hs.apiUrl.trim()) out.hindsight.apiUrl = hs.apiUrl.trim();
      if (typeof hs.configDir === "string") out.hindsight.configDir = hs.configDir.trim();
      if (typeof hs.containerName === "string" && hs.containerName.trim()) out.hindsight.containerName = hs.containerName.trim();
    }
    return out;
  }

  function createDefaultOpsConsole() {
    const cats = [
      { id: "system", label: "系统维护", icon: "⚙️", order: 0, hidden: false },
      { id: "containers", label: "容器与服务", icon: "📦", order: 1, hidden: false },
      { id: "shortcuts", label: "常用脚本", icon: "⚡", order: 2, hidden: false }
    ];
    return {
      hideAllBuiltins: true,
      pinnedIds: [],
      hiddenBuiltinIds: [],
      builtinOverrides: {},
      customCommands: [],
      categories: cats
    };
  }

  function normalizeOpsConsole(rawOps) {
    const out = createDefaultOpsConsole();
    if (!rawOps || typeof rawOps !== "object") return out;
    if (Object.prototype.hasOwnProperty.call(rawOps, "hideAllBuiltins")) {
      out.hideAllBuiltins = Boolean(rawOps.hideAllBuiltins);
    }
    if (Array.isArray(rawOps.categories) && rawOps.categories.length > 0) {
      const seenCat = new Set();
      const normCats = [];
      rawOps.categories.forEach(function (c, idx) {
        if (!c || typeof c !== "object") return;
        const cid = typeof c.id === "string" ? c.id.trim() : "";
        if (!cid || !/^[a-z0-9][a-z0-9_-]{0,31}$/.test(cid) || cid === "all" || seenCat.has(cid)) return;
        seenCat.add(cid);
        normCats.push({
          id: cid,
          label: (typeof c.label === "string" && c.label.trim()) ? c.label.trim().slice(0, 32) : cid,
          icon: typeof c.icon === "string" ? c.icon.trim().slice(0, 16) : "",
          order: Number.isFinite(Number(c.order)) ? Number(c.order) : idx,
          hidden: Boolean(c.hidden)
        });
      });
      if (normCats.length > 0) out.categories = normCats.slice(0, 24);
    }
    const validCatSet = new Set(out.categories.map(function (c) { return c.id; }));
    const fallbackCatId = (out.categories[0] && out.categories[0].id) || "system";
    if (Array.isArray(rawOps.hiddenBuiltinIds)) {
      const seenH = new Set();
      out.hiddenBuiltinIds = [];
      rawOps.hiddenBuiltinIds.forEach(function (x) {
        const s = typeof x === "string" ? x.trim() : "";
        if (s && /^[a-z0-9][a-z0-9_-]*$/.test(s) && !seenH.has(s) && out.hiddenBuiltinIds.length < 100) {
          seenH.add(s);
          out.hiddenBuiltinIds.push(s);
        }
      });
    }
    if (rawOps.builtinOverrides && typeof rawOps.builtinOverrides === "object" && !Array.isArray(rawOps.builtinOverrides)) {
      const nextOv = {};
      Object.keys(rawOps.builtinOverrides).slice(0, 100).forEach(function (k) {
        if (!/^[a-z0-9][a-z0-9_-]*$/.test(k)) return;
        const v = rawOps.builtinOverrides[k];
        if (!v || typeof v !== "object" || Array.isArray(v)) return;
        const item = {};
        if (typeof v.title === "string" && v.title.trim()) item.title = v.title.trim().slice(0, 60);
        if (typeof v.desc === "string") item.desc = v.desc.slice(0, 160);
        if (typeof v.cat === "string" && validCatSet.has(v.cat)) item.cat = v.cat;
        if (typeof v.confirm === "boolean") item.confirm = v.confirm;
        if (v.order !== undefined && Number.isFinite(Number(v.order))) item.order = Number(v.order);
        if (Object.keys(item).length > 0) nextOv[k] = item;
      });
      out.builtinOverrides = nextOv;
    }
    if (Array.isArray(rawOps.customCommands)) {
      const seenCmd = new Set();
      out.customCommands = [];
      rawOps.customCommands.forEach(function (cmd) {
        if (!cmd || typeof cmd !== "object") return;
        const id = typeof cmd.id === "string" ? cmd.id.trim() : "";
        if (!/^custom:[a-z0-9][a-z0-9_-]{0,47}$/.test(id) || seenCmd.has(id) || out.customCommands.length >= 100) return;
        const kind = cmd.kind === "shell" ? "shell" : "http";
        const cat = (typeof cmd.cat === "string" && validCatSet.has(cmd.cat)) ? cmd.cat : fallbackCatId;
        const title = (typeof cmd.title === "string" && cmd.title.trim()) ? cmd.title.trim().slice(0, 60) : id;
        const desc = typeof cmd.desc === "string" ? cmd.desc.slice(0, 200) : "";
        const rawTo = Number(cmd.timeoutSec);
        const timeoutSec = (Number.isInteger(rawTo) && rawTo >= 5 && rawTo <= 300) ? rawTo : 60;
        const base = {
          id: id,
          cat: cat,
          title: title,
          desc: desc,
          kind: kind,
          confirm: Boolean(cmd.confirm),
          timeoutSec: timeoutSec
        };
        if (kind === "http") {
          const url = typeof cmd.url === "string" ? cmd.url.trim() : "";
          if (!url) return;
          base.method = ["GET", "POST", "PUT", "DELETE"].includes(cmd.method) ? cmd.method : "POST";
          base.url = url;
          if (cmd.headers && typeof cmd.headers === "object" && !Array.isArray(cmd.headers)) {
            base.headers = deepClone(cmd.headers);
          }
          if (typeof cmd.body === "string" && base.method !== "GET") {
            base.body = cmd.body;
          }
        } else {
          const command = typeof cmd.command === "string" ? cmd.command : "";
          if (!command.trim()) return;
          base.command = command.slice(0, 1000);
          if (typeof cmd.cwd === "string" && cmd.cwd.trim()) base.cwd = cmd.cwd.trim().slice(0, 260);
          base.shell = ["auto", "pwsh", "sh"].includes(cmd.shell) ? cmd.shell : "auto";
        }
        seenCmd.add(id);
        out.customCommands.push(base);
      });
    }
    if (Array.isArray(rawOps.pinnedIds)) {
      const seenPin = new Set();
      const customIdSet = new Set(out.customCommands.map(function (c) { return c.id; }));
      out.pinnedIds = [];
      rawOps.pinnedIds.forEach(function (p) {
        const s = typeof p === "string" ? p.trim() : "";
        if (!s || seenPin.has(s) || out.pinnedIds.length >= 24) return;
        if (customIdSet.has(s) || /^[a-z0-9][a-z0-9_-]*$/.test(s)) {
          seenPin.add(s);
          out.pinnedIds.push(s);
        }
      });
    }
    return out;
  }

  const PROFILE_ID_RE = /^[a-z0-9][a-z0-9_-]{0,31}$/;
  const extRegistry = new Map();
  const extListeners = new Map();
  const extHooks = new Map();
  const extModules = new Map();

  function getOverlay() {
    return (typeof window !== "undefined" && window.__PORTAL_OVERLAY__ && typeof window.__PORTAL_OVERLAY__ === "object")
      ? window.__PORTAL_OVERLAY__
      : null;
  }

  function getDefaultGroups() {
    const ov = getOverlay();
    if (ov && Array.isArray(ov.defaultGroups) && ov.defaultGroups.length > 0) {
      const normalized = ov.defaultGroups
        .filter(function (g) { return g && typeof g.id === "string" && g.id.trim(); })
        .map(function (g, idx) {
          return {
            id: String(g.id).trim(),
            label: String(g.label || g.id).trim(),
            subtitle: typeof g.subtitle === "string" ? g.subtitle : "",
            icon: typeof g.icon === "string" ? g.icon : "globe",
            order: Number.isFinite(Number(g.order)) ? Number(g.order) : idx,
            builtin: Boolean(g.builtin),
            hidden: Boolean(g.hidden)
          };
        });
      if (normalized.length > 0) return normalized;
    }
    return [
      { id: "services", label: "服务", subtitle: "", icon: "cube", order: 0, builtin: false, hidden: false },
      { id: "homelab", label: "家庭实验室", subtitle: "", icon: "home", order: 1, builtin: false, hidden: false },
      { id: "bookmarks", label: "书签", subtitle: "", icon: "star", order: 2, builtin: false, hidden: false }
    ];
  }

  function getDefaultBookmarks() {
    const ov = getOverlay();
    if (ov && Array.isArray(ov.defaultBookmarks) && ov.defaultBookmarks.length > 0) {
      return deepClone(ov.defaultBookmarks);
    }
    return [];
  }

  function createDefaultConfig() {
    return {
      version: 1,
      profile: "starter",
      updatedAt: null,
      site: {
        title: DEFAULT_TITLE,
        shortTitle: DEFAULT_SHORT_TITLE,
        subtitle: DEFAULT_SUBTITLE,
        networkBadge: "",
        logoEmoji: "🧭",
        logoUrl: "",
        faviconUrl: "/favicon.svg",
        theme: "dark",
        accentColor: DEFAULT_ACCENT,
        density: "comfortable",
        gridColumns: "auto",
        defaultMode: "portal",
        defaultView: "services",
        showHero: true,
        showSearch: true,
        locale: "auto"
      },
      modules: {
        liveProbes: false,
        telemetry: false,
        backupMatrix: false,
        controlPlaneViews: false,
        opsConsole: false,
        tailnetLock: false,
        hindsightModels: false,
        collabSites: false,
        notifications: false,
        customMonitors: false,
        cardDragReorder: true
      },
      integrations: createDefaultIntegrations(),
      groups: getDefaultGroups(),
      cards: {
        hideAllBuiltins: true,
        hiddenBuiltins: [],
        builtinOverrides: {},
        bookmarks: getDefaultBookmarks()
      },
      opsConsole: createDefaultOpsConsole(),
      telemetry: {
        enabled: false,
        intervalSec: 5,
        windowMinutes: 15,
        hosts: [{ id: "local", label: "Local", type: "local", enabled: true, gpu: "auto" }]
      },
      collab: {
        enabled: false,
        mode: "disabled",
        filePath: "",
        inlineSites: "",
        excludeDomains: []
      },
      notifications: {
        channels: []
      },
      onboarding: {
        completed: false,
        dismissed: false
      },
      extensions: []
    };
  }

  function createDefaultRuntime() {
    return {
      profile: "starter",
      authMode: "none",
      standalone: true,
      isLegacyProfile: false,
      capabilities: {
        actions: false,
        dockerOverview: false,
        tasksOverview: false,
        tailnetLock: false,
        hindsightModels: false,
        healthLogs: false,
        customShell: true
      }
    };
  }

  function normalizeConfig(raw) {
    const def = createDefaultConfig();
    if (!raw || typeof raw !== "object") return def;
    const out = deepClone(def);
    out.version = 1;
    if (typeof raw.profile === "string" && PROFILE_ID_RE.test(raw.profile.trim())) {
      out.profile = raw.profile.trim();
    }
    out.updatedAt = typeof raw.updatedAt === "string" ? raw.updatedAt : null;
    if (raw.site && typeof raw.site === "object") {
      out.site = Object.assign(out.site, raw.site);
      if (!["dark", "light", "system"].includes(out.site.theme)) out.site.theme = "dark";
      if (!["compact", "comfortable", "spacious"].includes(out.site.density)) out.site.density = "comfortable";
      if (out.site.gridColumns !== "auto" && ![2, 3, 4, "2", "3", "4"].includes(out.site.gridColumns)) {
        out.site.gridColumns = "auto";
      } else if (out.site.gridColumns !== "auto") {
        out.site.gridColumns = Number(out.site.gridColumns);
      }
      if (!/^#[0-9a-fA-F]{6}$/.test(String(out.site.accentColor || ""))) out.site.accentColor = DEFAULT_ACCENT;
      if (!["services", "console"].includes(out.site.defaultView)) out.site.defaultView = "services";
      if (!["portal", "ops"].includes(out.site.defaultMode)) out.site.defaultMode = "portal";
      out.site.showHero = out.site.showHero !== false;
      out.site.showSearch = out.site.showSearch !== false;
      if (!["auto", "zh-CN", "en-US"].includes(out.site.locale)) out.site.locale = "auto";
    }
    if (raw.modules && typeof raw.modules === "object") {
      Object.keys(out.modules).forEach(function (k) {
        if (Object.prototype.hasOwnProperty.call(raw.modules, k)) {
          out.modules[k] = Boolean(raw.modules[k]);
        }
      });
      if (typeof getExtraModules === "function") {
        getExtraModules().forEach(function (m) {
          if (m && m.key && Object.prototype.hasOwnProperty.call(raw.modules, m.key)) {
            out.modules[m.key] = Boolean(raw.modules[m.key]);
          }
        });
      }
    }
    out.integrations = normalizeIntegrations(raw.integrations);
    if (Array.isArray(raw.groups) && raw.groups.length > 0) {
      out.groups = raw.groups
        .filter(function (g) { return g && typeof g.id === "string" && g.id.trim(); })
        .map(function (g, idx) {
          return {
            id: String(g.id).trim(),
            label: String(g.label || g.id).trim(),
            subtitle: typeof g.subtitle === "string" ? g.subtitle : "",
            icon: typeof g.icon === "string" ? g.icon : "globe",
            order: Number.isFinite(Number(g.order)) ? Number(g.order) : idx,
            builtin: Boolean(g.builtin),
            hidden: Boolean(g.hidden)
          };
        });
    }
    if (raw.cards && typeof raw.cards === "object") {
      out.cards.hideAllBuiltins = Boolean(raw.cards.hideAllBuiltins);
      out.cards.hiddenBuiltins = Array.isArray(raw.cards.hiddenBuiltins)
        ? raw.cards.hiddenBuiltins.map(String).filter(Boolean)
        : [];
      out.cards.builtinOverrides = (raw.cards.builtinOverrides && typeof raw.cards.builtinOverrides === "object" && !Array.isArray(raw.cards.builtinOverrides))
        ? deepClone(raw.cards.builtinOverrides)
        : {};
      out.cards.bookmarks = Array.isArray(raw.cards.bookmarks)
        ? raw.cards.bookmarks.filter(function (b) { return b && typeof b === "object" && b.id && b.url; }).map(function (b) {
            return {
              id: String(b.id),
              group: String(b.group || (out.groups[0] && out.groups[0].id) || "services"),
              name: String(b.name || b.id),
              desc: String(b.desc || ""),
              url: String(b.url),
              icon: typeof b.icon === "string" ? b.icon : "",
              iconBg: typeof b.iconBg === "string" ? b.iconBg : "",
              badge: typeof b.badge === "string" ? b.badge : "",
              tags: Array.isArray(b.tags) ? b.tags.map(String).filter(Boolean) : [],
              hidden: b.hidden === true,
              openInNewTab: b.openInNewTab !== false
            };
          })
        : [];
    }
    out.opsConsole = normalizeOpsConsole(raw.opsConsole);
    if (raw.telemetry && typeof raw.telemetry === "object") {
      out.telemetry.enabled = raw.telemetry.enabled !== false;
      const iv = Number(raw.telemetry.intervalSec);
      out.telemetry.intervalSec = [3, 5, 10, 15, 30, 60].includes(iv) ? iv : 5;
      const wm = Number(raw.telemetry.windowMinutes);
      out.telemetry.windowMinutes = [5, 15, 60].includes(wm) ? wm : 15;
      out.telemetry.hosts = Array.isArray(raw.telemetry.hosts)
        ? raw.telemetry.hosts.map(normalizeTelemetryHost).filter(Boolean)
        : [];
    }
    if (raw.collab && typeof raw.collab === "object") {
      out.collab = Object.assign(out.collab, deepClone(raw.collab));
      out.collab.enabled = out.collab.enabled !== false;
      if (!Array.isArray(out.collab.excludeDomains)) out.collab.excludeDomains = [];
    }
    if (raw.notifications && typeof raw.notifications === "object") {
      out.notifications.channels = Array.isArray(raw.notifications.channels) ? deepClone(raw.notifications.channels) : [];
    }
    if (raw.onboarding && typeof raw.onboarding === "object") {
      out.onboarding.completed = Boolean(raw.onboarding.completed);
      out.onboarding.dismissed = Boolean(raw.onboarding.dismissed);
    }
    if (Array.isArray(raw.extensions)) {
      out.extensions = raw.extensions.filter(function (x) { return x && typeof x.id === "string" && x.id.trim(); }).map(function (x) {
        const item = {
          id: String(x.id).trim(),
          name: String(x.name || x.id).trim(),
          enabled: x.enabled !== false,
          settings: (x.settings && typeof x.settings === "object") ? deepClone(x.settings) : {}
        };
        if (typeof x.scriptUrl === "string" && x.scriptUrl.trim()) item.scriptUrl = x.scriptUrl.trim();
        if (typeof x.styleUrl === "string" && x.styleUrl.trim()) item.styleUrl = x.styleUrl.trim();
        return item;
      });
    }
    return out;
  }

  function isSafeUrl(url, allowDataImg) {
    if (typeof url !== "string") return false;
    const v = url.trim();
    if (!v || v.length > 1024 || /[\s"'<>`]/.test(v)) return false;
    if (/^https?:\/\//i.test(v)) return true;
    if (v.startsWith("/") && !v.startsWith("//")) return true;
    if (allowDataImg && /^data:image\/(png|jpeg|jpg|webp|gif|x-icon);base64,[A-Za-z0-9+/=]+$/i.test(v)) return true;
    return false;
  }

  function isSafeExtensionAssetPath(url) {
    if (typeof url !== "string") return false;
    const v = url.trim();
    if (!v || v.length > 260) return false;
    if (!v.startsWith("/extensions/")) return false;
    if (v.includes("..") || v.includes("\\") || /[\s"'<>`?#]/.test(v)) return false;
    return /^\/extensions\/[A-Za-z0-9._\/-]+$/.test(v);
  }

  function hexToRgb(hex) {
    const m = /^#([0-9a-fA-F]{6})$/.exec(String(hex || "").trim());
    if (!m) return null;
    const n = parseInt(m[1], 16);
    return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
  }

  function extractHost(url) {
    try { return new URL(url).host; } catch (_) { return String(url || ""); }
  }

  function sanitizeBg(raw) {
    if (typeof raw !== "string") return "";
    const v = raw.trim();
    if (!v || v.length > 160 || /[;{}<>"'`]/.test(v)) return "";
    if (/^(#[0-9a-fA-F]{3,8}|linear-gradient\([0-9a-zA-Z#(),.%\s-]+\)|rgb\([0-9,%\s.]+\)|rgba\([0-9,%\s.]+\))$/.test(v)) {
      return v;
    }
    return "";
  }

  function readCache() {
    try {
      const raw = localStorage.getItem(CACHE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      return normalizeConfig(parsed);
    } catch (_) {
      return null;
    }
  }

  function writeCache(cfg) {
    try { localStorage.setItem(CACHE_KEY, JSON.stringify(cfg)); } catch (_) {}
  }

  function readCachedApiBase() {
    try {
      const v = localStorage.getItem(API_BASE_CACHE_KEY);
      return (v === "/api/portal" || v === "/api/actions/portal") ? v : null;
    } catch (_) {
      return null;
    }
  }

  function writeCachedApiBase(base) {
    if (base !== "/api/portal" && base !== "/api/actions/portal") return;
    try { localStorage.setItem(API_BASE_CACHE_KEY, base); } catch (_) {}
  }

  function mergeRuntime(rawRuntime) {
    const base = createDefaultRuntime();
    if (!rawRuntime || typeof rawRuntime !== "object") return base;
    const merged = Object.assign(base, rawRuntime);
    merged.isLegacyProfile = Boolean(rawRuntime.isLegacyProfile);
    if (rawRuntime.capabilities && typeof rawRuntime.capabilities === "object") {
      merged.capabilities = Object.assign(createDefaultRuntime().capabilities, rawRuntime.capabilities);
    }
    return merged;
  }

  const initialBootstrap = (typeof window !== "undefined" && window.__PORTAL_BOOTSTRAP__ && typeof window.__PORTAL_BOOTSTRAP__ === "object")
    ? window.__PORTAL_BOOTSTRAP__
    : null;
  const hasBootstrapConfig = Boolean(initialBootstrap && initialBootstrap.config && typeof initialBootstrap.config === "object");
  const initialCachedConfig = hasBootstrapConfig ? null : readCache();
  const cachedApiBase = readCachedApiBase();
  const bootstrapStandalone = Boolean(initialBootstrap && initialBootstrap.runtime && initialBootstrap.runtime.standalone === true);

  const state = {
    config: hasBootstrapConfig ? normalizeConfig(initialBootstrap.config) : (initialCachedConfig || createDefaultConfig()),
    runtime: hasBootstrapConfig ? mergeRuntime(initialBootstrap.runtime) : createDefaultRuntime(),
    persisted: hasBootstrapConfig ? Boolean(initialBootstrap.persisted) : false,
    bootstrapped: hasBootstrapConfig,
    apiBase: bootstrapStandalone ? "/api/portal" : (cachedApiBase || "/api/portal"),
    apiDetected: bootstrapStandalone,
    loaded: false,
    subscribers: new Set(),
    channels: [],
    supportedChannelTypes: ["webhook", "feishu", "slack", "discord", "telegram", "ntfy", "bark", "wecom", "dingtalk"],
    defaultFaviconHref: null,
    defaultManifestHref: null,
    defaultBrandMarkText: null,
    defaultFeishuBtnHref: null,
    defaultFeishuBtnHtml: null,
    defaultFeishuBtnTitle: null,
    themeMediaQuery: null,
    appliedDefaultView: false
  };

  function notify(eventType, detail) {
    const snap = getConfig();
    state.subscribers.forEach(function (fn) {
      try { fn(snap, eventType || "config", detail); } catch (_) {}
    });
  }

  function getConfig() {
    return deepClone(state.config);
  }

  function getRuntime() {
    return deepClone(state.runtime);
  }

  function getApiBase() {
    return state.apiBase;
  }

  function isModuleEnabled(key) {
    if (!key) return true;
    const mods = state.config && state.config.modules;
    if (!mods || !Object.prototype.hasOwnProperty.call(mods, key)) return true;
    return Boolean(mods[key]);
  }

  function resolveEffectiveTheme(themeSetting) {
    if (themeSetting === "light") return "light";
    if (themeSetting === "dark") return "dark";
    if (themeSetting === "system" && typeof window !== "undefined" && typeof window.matchMedia === "function") {
      try {
        return window.matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark";
      } catch (_) {}
    }
    return "dark";
  }

  function ensureSystemThemeListener() {
    if (state.themeMediaQuery || typeof window === "undefined" || typeof window.matchMedia !== "function") return;
    try {
      const mq = window.matchMedia("(prefers-color-scheme: light)");
      state.themeMediaQuery = mq;
      const handler = function () {
        if (state.config && state.config.site && state.config.site.theme === "system") {
          applyVisuals(state.config.site);
        }
      };
      if (typeof mq.addEventListener === "function") mq.addEventListener("change", handler);
      else if (typeof mq.addListener === "function") mq.addListener(handler);
    } catch (_) {}
  }

  function applyVisuals(siteInput) {
    const site = Object.assign({}, state.config.site, siteInput || {});
    const root = document.documentElement;
    if (!root) return;

    // 0. Locale sync (does not trigger backend PATCH)
    if (typeof window !== "undefined" && window.PortalI18n && typeof window.PortalI18n.syncFromConfig === "function" && site.locale) {
      window.PortalI18n.syncFromConfig(site.locale);
    }

    // 1. Document title & apple-mobile-web-app-title
    if (site.title) {
      document.title = String(site.title);
    }
    const appleTitle = document.querySelector("meta[name='apple-mobile-web-app-title']");
    if (appleTitle && (site.shortTitle || site.title)) {
      appleTitle.setAttribute("content", String(site.shortTitle || site.title));
    }

    // 2. Greeting & clock-line subtitle
    if (window.__portalHooks && typeof window.__portalHooks.updateClock === "function") {
      window.__portalHooks.updateClock(site);
    } else {
      const greetEl = document.getElementById("greeting");
      if (greetEl && site.title && site.title !== DEFAULT_TITLE) {
        greetEl.textContent = String(site.title);
      }
    }

    const isLegacyProfile = Boolean(state.runtime && state.runtime.isLegacyProfile);

    // 3. Brand mark (logoUrl / logoEmoji / initials, XSS-safe DOM APIs)
    const brandMark = document.querySelector(".brand-mark");
    if (brandMark) {
      if (state.defaultBrandMarkText === null) {
        state.defaultBrandMarkText = String(brandMark.textContent || "").trim();
      }
      brandMark.textContent = "";
      brandMark.classList.remove("has-logo-img", "has-logo-emoji");
      if (site.logoUrl && isSafeUrl(site.logoUrl, true)) {
        const img = document.createElement("img");
        img.className = "brand-logo-img";
        img.src = site.logoUrl.trim();
        img.alt = String(site.shortTitle || site.title || "Logo");
        img.onerror = function () {
          brandMark.classList.remove("has-logo-img");
          brandMark.textContent = deriveInitials(site);
        };
        brandMark.classList.add("has-logo-img");
        brandMark.appendChild(img);
      } else if (site.logoEmoji && String(site.logoEmoji).trim()) {
        brandMark.classList.add("has-logo-emoji");
        brandMark.textContent = String(site.logoEmoji).trim().slice(0, 8);
      } else if (isLegacyProfile && state.defaultBrandMarkText) {
        brandMark.textContent = state.defaultBrandMarkText;
      } else {
        brandMark.textContent = deriveInitials(site);
      }
    }

    // 4. Network badge
    const netPill = document.querySelector(".net-pill");
    if (netPill) {
      const badgeText = String(site.networkBadge || "").trim();
      if (badgeText) {
        netPill.textContent = badgeText;
        netPill.classList.remove("hidden");
      } else {
        netPill.textContent = "";
        netPill.classList.add("hidden");
      }
    }

    // 5. Theme (dark / light / system)
    if (site.theme === "system") ensureSystemThemeListener();
    const effectiveTheme = resolveEffectiveTheme(site.theme);
    root.setAttribute("data-theme", effectiveTheme);
    const themeLabel = document.getElementById("theme-label");
    if (themeLabel) themeLabel.textContent = effectiveTheme === "dark" ? i18nT("topbar.themeLight", null, "浅色磨砂") : i18nT("topbar.themeDark", null, "深色极光");
    try { localStorage.setItem("portal_theme", effectiveTheme); } catch (_) {}

    // 6. Accent color
    const rgb = hexToRgb(site.accentColor);
    if (rgb) {
      root.style.setProperty("--accent", site.accentColor);
      root.style.setProperty("--accent-bg", "rgba(" + rgb.r + ", " + rgb.g + ", " + rgb.b + ", " + (effectiveTheme === "light" ? "0.12" : "0.18") + ")");
      root.style.setProperty("--accent-border", "rgba(" + rgb.r + ", " + rgb.g + ", " + rgb.b + ", " + (effectiveTheme === "light" ? "0.36" : "0.44") + ")");
      root.style.setProperty("--accent-rgb", rgb.r + ", " + rgb.g + ", " + rgb.b);
    }

    // 7. Density & Grid Columns
    root.setAttribute("data-density", site.density || "comfortable");
    root.setAttribute("data-cols", String(site.gridColumns || "auto"));

    // 8. Search box & Hero visibility
    const searchBox = document.querySelector(".search-box");
    if (searchBox) searchBox.classList.toggle("hidden", site.showSearch === false);
    const heroEl = document.querySelector(".hero");
    if (heroEl) {
      const anyHeroModule = isModuleEnabled("liveProbes") || isModuleEnabled("telemetry") || isModuleEnabled("backupMatrix");
      heroEl.classList.toggle("hidden", site.showHero === false || !anyHeroModule);
    }

    // 9. Dynamic manifest link (only rewrite when non-default title or standalone)
    const manifestLink = document.querySelector("link[rel='manifest']");
    if (manifestLink) {
      if (state.defaultManifestHref === null) {
        state.defaultManifestHref = manifestLink.getAttribute("href") || "./manifest.webmanifest";
      }
      const isCustomBrand = (site.title && site.title !== DEFAULT_TITLE) || (site.shortTitle && site.shortTitle !== DEFAULT_SHORT_TITLE);
      if (isCustomBrand || (!isLegacyProfile && state.runtime && state.runtime.standalone)) {
        const targetHref = state.apiBase + "/manifest.webmanifest";
        if (manifestLink.getAttribute("href") !== targetHref) {
          manifestLink.setAttribute("href", targetHref);
        }
      } else if (state.defaultManifestHref) {
        manifestLink.setAttribute("href", state.defaultManifestHref);
      }
    }

    // 10. Dynamic favicon
    const iconLink = document.querySelector("link[rel='icon']");
    if (iconLink) {
      if (state.defaultFaviconHref === null) {
        state.defaultFaviconHref = iconLink.getAttribute("href") || "";
      }
      if (site.faviconUrl && isSafeUrl(site.faviconUrl, true)) {
        iconLink.setAttribute("href", site.faviconUrl.trim());
      } else if (!isLegacyProfile && (site.logoEmoji || (site.title && site.title !== DEFAULT_TITLE))) {
        iconLink.setAttribute("href", buildSvgFaviconDataUri(site));
      } else if (state.defaultFaviconHref) {
        iconLink.setAttribute("href", state.defaultFaviconHref);
      }
    }
  }

  function escXml(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c];
    });
  }

  function buildSvgFaviconDataUri(site) {
    const s = site || {};
    const emoji = typeof s.logoEmoji === "string" ? s.logoEmoji.trim() : "";
    const rawText = emoji || String(s.shortTitle || s.title || "P").trim().slice(0, 2) || "P";
    const accent = /^#[0-9a-fA-F]{6}$/.test(String(s.accentColor || "")) ? String(s.accentColor) : DEFAULT_ACCENT;
    const fontSize = emoji ? 36 : (rawText.length <= 1 ? 34 : 26);
    const svg = "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 64 64\">" +
      "<rect width=\"64\" height=\"64\" rx=\"16\" fill=\"" + escXml(accent) + "\"/>" +
      "<text x=\"32\" y=\"34\" text-anchor=\"middle\" dominant-baseline=\"central\" font-family=\"system-ui,-apple-system,sans-serif\" font-weight=\"700\" font-size=\"" + fontSize + "\" fill=\"#ffffff\">" + escXml(rawText) + "</text>" +
      "</svg>";
    return "data:image/svg+xml," + encodeURIComponent(svg);
  }

  function deriveInitials(site) {
    const src = String((site && (site.shortTitle || site.title)) || "P").trim();
    if (/^[A-Za-z0-9]+/.test(src)) return src.slice(0, 2).toUpperCase();
    return src.slice(0, 2) || "P";
  }

  function toggleEl(el, hide) {
    if (el && el.classList) el.classList.toggle("hidden", Boolean(hide));
  }

  function applyModuleVisibility() {
    const m = state.config.modules;
    const site = state.config.site;
    const anyHeroModule = Boolean(m.liveProbes || m.telemetry || m.backupMatrix);

    toggleEl(document.querySelector(".hero"), site.showHero === false || !anyHeroModule);
    const feishuBtn = document.getElementById("btn-feishu-settings");
    toggleEl(feishuBtn, !m.notifications);
    if (feishuBtn) {
      let badge = feishuBtn.querySelector("#feishu-bot-badge");
      if (!badge) {
        badge = document.createElement("span");
        badge.id = "feishu-bot-badge";
        badge.className = "chip hidden";
      }
      feishuBtn.textContent = i18nT("topbar.channels", null, "🔔 通知渠道") + " ";
      feishuBtn.appendChild(badge);
      feishuBtn.setAttribute("href", "#portal-settings-notifications");
      feishuBtn.setAttribute("title", i18nT("topbar.channelsTitle", null, "管理统一告警通知渠道"));
      if (!feishuBtn._portalNotifClickBound && typeof feishuBtn.addEventListener === "function") {
        feishuBtn._portalNotifClickBound = true;
        feishuBtn.addEventListener("click", function (ev) {
          if (ev && typeof ev.preventDefault === "function") ev.preventDefault();
          if (window.PortalSettings && typeof window.PortalSettings.open === "function") {
            window.PortalSettings.open("notifications");
          }
        });
      }
    }
    const hasActions = Boolean(state.runtime && state.runtime.capabilities && state.runtime.capabilities.actions !== false);
    toggleEl(document.getElementById("btn-run-health"), !m.opsConsole || !hasActions);
    toggleEl(document.getElementById("exec-pill"), !m.opsConsole);
    toggleEl(document.getElementById("btn-refresh"), !m.liveProbes && !m.telemetry && !m.backupMatrix);

    // Mode bar / console switch button
    const consoleBtn = document.querySelector(".seg-btn[data-view='console']");
    toggleEl(consoleBtn, !m.opsConsole);
    if (!m.opsConsole && window.__portalHooks && typeof window.__portalHooks.getActiveView === "function" && window.__portalHooks.getActiveView() === "console") {
      if (typeof window.__portalHooks.switchView === "function") window.__portalHooks.switchView("services");
    }

    // Hero sub-regions
    const heroTopLeft = document.querySelector(".hero-top-left");
    toggleEl(heroTopLeft, !m.liveProbes && !m.backupMatrix);
    toggleEl(document.getElementById("hero-controls-bar"), !m.telemetry && !m.liveProbes);
    toggleEl(document.getElementById("global-mute-banner"), (!m.liveProbes && !m.notifications) ? true : undefined);
    toggleEl(document.getElementById("telemetry"), !m.telemetry && !m.backupMatrix);
    if (!m.telemetry) toggleEl(document.getElementById("host-detail-panel"), true);
    toggleEl(document.getElementById("alerts"), !m.liveProbes && !m.backupMatrix);

    // Ops console drawer & dock
    if (!m.opsConsole) {
      const drawer = document.getElementById("runner-drawer");
      if (drawer) drawer.classList.remove("open", "dock-open", "dock-max");
      toggleEl(drawer, true);
      toggleEl(document.getElementById("portal-dock-fab"), true);
    } else {
      toggleEl(document.getElementById("runner-drawer"), false);
      toggleEl(document.getElementById("portal-dock-fab"), false);
    }

    if ((state.loaded || state.bootstrapped) && window.__portalHooks && typeof window.__portalHooks.syncAll === "function") {
      window.__portalHooks.syncAll();
    }
  }

  function getVisibleGroups(allSvcs) {
    const svcs = Array.isArray(allSvcs) ? allSvcs : [];
    const countByGroup = {};
    svcs.forEach(function (s) {
      if (!s || !s.group) return;
      countByGroup[s.group] = (countByGroup[s.group] || 0) + 1;
    });
    const cfgGroups = (Array.isArray(state.config.groups) && state.config.groups.length > 0) ? state.config.groups.slice() : getDefaultGroups();
    cfgGroups.sort(function (a, b) { return (a.order || 0) - (b.order || 0); });
    const result = [];
    const configuredIds = new Set();
    const seen = new Set();
    cfgGroups.forEach(function (g) {
      if (g && g.id) configuredIds.add(g.id);
      if (!g || !g.id || g.hidden) return;
      if (g.id === "collab" && (!isModuleEnabled("collabSites") || !countByGroup[g.id])) return;
      // Hide empty builtin groups when all builtins are hidden and no cards belong to it
      if (g.builtin && !countByGroup[g.id] && state.config.cards && state.config.cards.hideAllBuiltins) return;
      seen.add(g.id);
      result.push({
        id: g.id,
        label: localizeDefault(g.label || g.id),
        subtitle: localizeDefault(g.subtitle || ""),
        title: localizeDefault(g.subtitle || g.label || g.id),
        icon: g.icon || "globe",
        order: g.order || 0,
        builtin: Boolean(g.builtin),
        hidden: false
      });
    });
    // Fallback only for unknown groups not declared in config.groups
    Object.keys(countByGroup).forEach(function (gid) {
      if (seen.has(gid) || configuredIds.has(gid)) return;
      if (gid === "collab" && !isModuleEnabled("collabSites")) return;
      seen.add(gid);
      result.push({
        id: gid,
        label: gid,
        subtitle: "",
        title: gid,
        icon: "globe",
        order: 999,
        builtin: false,
        hidden: false
      });
    });
    return result;
  }

  function mergeServices(builtins, customMonitors, collabServices) {
    const cardsCfg = state.config.cards || { hideAllBuiltins: false, hiddenBuiltins: [], builtinOverrides: {}, bookmarks: [] };
    const hiddenSet = new Set(Array.isArray(cardsCfg.hiddenBuiltins) ? cardsCfg.hiddenBuiltins : []);
    const overrides = (cardsCfg.builtinOverrides && typeof cardsCfg.builtinOverrides === "object") ? cardsCfg.builtinOverrides : {};
    const out = [];
    const seen = new Set();

    // 1. Builtin services
    if (!cardsCfg.hideAllBuiltins && Array.isArray(builtins)) {
      builtins.forEach(function (svc) {
        if (!svc || !svc.id) return;
        if (hiddenSet.has(svc.id)) return;
        const ov = overrides[svc.id];
        if (ov && ov.hidden) return;
        const merged = ov ? Object.assign({}, svc) : svc;
        if (ov) {
          if (ov.group) merged.group = String(ov.group);
          if (ov.name) merged.name = String(ov.name);
          if (ov.desc !== undefined && ov.desc !== "") merged.desc = String(ov.desc);
          if (ov.url) {
            merged.url = String(ov.url);
            merged.host = extractHost(ov.url);
          }
          if (ov.icon) merged.icon = String(ov.icon);
          if (ov.iconBg) {
            const sbg = sanitizeBg(ov.iconBg);
            if (sbg) merged.bg = sbg;
          }
        }
        seen.add(merged.id);
        out.push(merged);
      });
    }

    // 2. Monitors precede bookmarks, as in the settings reorder controls.
    if ((isModuleEnabled("liveProbes") || isModuleEnabled("customMonitors")) && Array.isArray(customMonitors)) {
      customMonitors.forEach(function (cm) {
        if (!cm || !cm.id || seen.has(cm.id)) return;
        seen.add(cm.id);
        out.push(cm);
      });
    }

    // 3. Bookmarks (never probed)
    const fallbackGroups = getDefaultGroups();
    const defaultGroupId = (state.config.groups && state.config.groups[0] && state.config.groups[0].id) || (fallbackGroups[0] && fallbackGroups[0].id) || "services";
    if (Array.isArray(cardsCfg.bookmarks)) {
      cardsCfg.bookmarks.forEach(function (bm) {
        if (!bm || bm.hidden === true || !bm.id || !bm.url || seen.has(bm.id)) return;
        seen.add(bm.id);
        const sbg = sanitizeBg(bm.iconBg) || "linear-gradient(135deg,#0ea5e9,#6366f1)";
        out.push({
          id: bm.id,
          group: bm.group || defaultGroupId,
          name: bm.name || bm.id,
          hostChip: bm.badge || "",
          auth: "",
          url: bm.url,
          host: extractHost(bm.url),
          icon: bm.icon || "globe",
          bg: sbg,
          desc: localizeDefault(bm.desc || ""),
          detail: localizeDefault(bm.desc || "") || i18nTx("自定义快捷书签卡片", "Custom shortcut bookmark card"),
          tip: i18nTx("书签卡片不参与实时探活，可在右侧抽屉或「⚙ 设置中心」中随时编辑、移动分组或删除。", "Bookmark cards are not probed. Edit, move, or delete them anytime in the drawer or Settings Center."),
          actions: [],
          cli: "",
          kind: "bookmark",
          isCustomBookmark: true,
          badge: bm.badge || "",
          tags: Array.isArray(bm.tags) ? bm.tags : [],
          openInNewTab: bm.openInNewTab !== false
        });
      });
    }

    // 4. Collab services
    if (isModuleEnabled("collabSites") && Array.isArray(collabServices)) {
      collabServices.forEach(function (cs) {
        if (!cs || !cs.id || seen.has(cs.id)) return;
        seen.add(cs.id);
        out.push(cs);
      });
    }

    return out;
  }

  function getConsoleCategories(includeHidden) {
    const ops = (state.config && state.config.opsConsole) || createDefaultOpsConsole();
    const cats = Array.isArray(ops.categories) ? ops.categories.slice() : [];
    cats.sort(function (a, b) { return (a.order || 0) - (b.order || 0); });
    return cats.filter(function (c) { return c && c.id && (includeHidden || !c.hidden); }).map(function (c) {
      return {
        id: c.id,
        label: localizeDefault(c.label || c.id),
        icon: c.icon || "",
        order: Number.isFinite(Number(c.order)) ? Number(c.order) : 0,
        hidden: Boolean(c.hidden)
      };
    });
  }

  function getMergedCommands(builtinCommands) {
    const builtins = Array.isArray(builtinCommands)
      ? builtinCommands
      : (typeof window !== "undefined" && window.__portalHooks && typeof window.__portalHooks.getBuiltinCommands === "function"
          ? window.__portalHooks.getBuiltinCommands()
          : []);
    const ops = (state.config && state.config.opsConsole) || createDefaultOpsConsole();
    const caps = (state.runtime && state.runtime.capabilities) || {};
    const allCats = getConsoleCategories(true);
    const visibleCats = allCats.filter(function (c) { return !c.hidden; });
    const allCatIds = new Set(allCats.map(function (c) { return c.id; }));
    const visibleCatIds = new Set(visibleCats.map(function (c) { return c.id; }));
    const fallbackCatId = (visibleCats[0] && visibleCats[0].id) || (allCats[0] && allCats[0].id) || "system";

    function resolveCat(rawCat, isExplicit) {
      if (typeof rawCat === "string" && allCatIds.has(rawCat)) return rawCat;
      if (!isExplicit) {
        if (rawCat === "watch" && allCatIds.has("health")) return "health";
        if (rawCat === "remote" && allCatIds.has("system")) return "system";
      }
      return fallbackCatId;
    }

    const pinnedList = Array.isArray(ops.pinnedIds) ? ops.pinnedIds : [];
    const pinnedRank = new Map();
    pinnedList.forEach(function (id, idx) { pinnedRank.set(id, idx); });
    const hiddenSet = new Set(Array.isArray(ops.hiddenBuiltinIds) ? ops.hiddenBuiltinIds : []);
    const overrides = (ops.builtinOverrides && typeof ops.builtinOverrides === "object") ? ops.builtinOverrides : {};
    const out = [];
    const seen = new Set();

    // 1. Built-in commands (only when enabled & runtime supports host actions)
    if (!ops.hideAllBuiltins && caps.actions !== false) {
      builtins.forEach(function (item, idx) {
        if (!item || !item.action) return;
        const id = String(item.action);
        if (hiddenSet.has(id) || seen.has(id)) return;
        const ov = overrides[id] && typeof overrides[id] === "object" ? overrides[id] : null;
        const cat = resolveCat(ov && ov.cat ? ov.cat : item.cat, Boolean(ov && ov.cat));
        if (!visibleCatIds.has(cat)) return;
        seen.add(id);
        const entry = Object.assign({}, item, {
          id: id,
          action: id,
          cat: cat,
          title: (ov && ov.title) ? ov.title : item.title,
          desc: (ov && ov.desc !== undefined) ? ov.desc : (item.desc || ""),
          confirm: (ov && typeof ov.confirm === "boolean") ? ov.confirm : Boolean(item.confirm),
          order: (ov && Number.isFinite(Number(ov.order))) ? Number(ov.order) : idx,
          builtinIdx: idx,
          isCustom: false,
          isPinned: pinnedRank.has(id),
          pinnedOrder: pinnedRank.has(id) ? pinnedRank.get(id) : 9999,
          hasOverride: Boolean(ov && Object.keys(ov).length > 0),
          kind: "builtin",
          origCat: item.cat,
          origTitle: item.title,
          origDesc: item.desc || "",
          origConfirm: Boolean(item.confirm)
        });
        out.push(entry);
      });
    }

    // 2. Custom commands (always available when opsConsole module is enabled)
    const customList = Array.isArray(ops.customCommands) ? ops.customCommands : [];
    customList.forEach(function (cmd, idx) {
      if (!cmd || !cmd.id || seen.has(cmd.id)) return;
      const cat = resolveCat(cmd.cat, true);
      if (!visibleCatIds.has(cat)) return;
      seen.add(cmd.id);
      const isHttp = cmd.kind === "http";
      const previewCmd = isHttp
        ? ((cmd.method || "POST") + " " + (cmd.url || ""))
        : (cmd.command || "");
      out.push({
        id: cmd.id,
        action: cmd.id,
        cat: cat,
        title: cmd.title || cmd.id,
        desc: cmd.desc || "",
        cmd: previewCmd,
        kind: isHttp ? "http" : "shell",
        method: isHttp ? (cmd.method || "POST") : undefined,
        url: isHttp ? (cmd.url || "") : undefined,
        headers: isHttp && cmd.headers ? deepClone(cmd.headers) : undefined,
        body: isHttp && typeof cmd.body === "string" ? cmd.body : undefined,
        command: !isHttp ? (cmd.command || "") : undefined,
        cwd: !isHttp ? (cmd.cwd || "") : undefined,
        shell: !isHttp ? (cmd.shell || "auto") : undefined,
        timeoutSec: cmd.timeoutSec || 60,
        confirm: Boolean(cmd.confirm),
        order: 10000 + idx,
        isCustom: true,
        isPinned: pinnedRank.has(cmd.id),
        pinnedOrder: pinnedRank.has(cmd.id) ? pinnedRank.get(cmd.id) : 9999,
        hasOverride: false
      });
    });

    out.sort(function (a, b) { return (a.order || 0) - (b.order || 0); });
    return out;
  }

  async function togglePinCommand(cmdId) {
    const id = typeof cmdId === "string" ? cmdId.trim() : "";
    if (!id) throw new Error(i18nTx("无效指令 ID", "Invalid command ID"));
    const ops = (state.config && state.config.opsConsole) || createDefaultOpsConsole();
    const current = Array.isArray(ops.pinnedIds) ? ops.pinnedIds.slice() : [];
    const idx = current.indexOf(id);
    let pinned = false;
    if (idx >= 0) {
      current.splice(idx, 1);
      pinned = false;
    } else {
      if (current.length >= 24) throw new Error(i18nTx("高频快捷最多置顶 24 条指令", "You can pin up to 24 quick commands"));
      current.push(id);
      pinned = true;
    }
    await patch({ opsConsole: { pinnedIds: current } });
    return { pinned: pinned, pinnedIds: current };
  }

  async function fetchJson(url, opts) {
    const res = await fetch(url, opts);
    const text = await res.text();
    let data = null;
    try { data = text ? JSON.parse(text) : null; } catch (_) { data = null; }
    return { res: res, data: data };
  }

  async function apiRequest(subPath, opts) {
    const method = (opts && opts.method) || "GET";
    const headers = Object.assign({}, (opts && opts.headers) || {});
    if (method !== "GET" && method !== "HEAD") {
      headers["X-Portal-Action"] = "1";
      if (opts && opts.body !== undefined && !headers["Content-Type"]) {
        headers["Content-Type"] = "application/json";
      }
    }
    const fetchOpts = {
      method: method,
      headers: headers,
      cache: "no-store"
    };
    if (opts && opts.body !== undefined) {
      fetchOpts.body = typeof opts.body === "string" ? opts.body : JSON.stringify(opts.body);
    }
    const url = state.apiBase + subPath;
    const r = await fetchJson(url, fetchOpts);
    if (!r.res.ok || !r.data || r.data.ok === false) {
      const serverMsg = r.data && (r.data.error || r.data.message);
      const hint404 = i18nTx("后端尚未加载最新配置接口（HTTP 404），请重启门户后端进程后刷新重试", "Backend config API not loaded (HTTP 404). Please restart the portal server and retry.");
      const isGeneric404 = r.res.status === 404 && (!serverMsg || /^not\s*found$/i.test(String(serverMsg).trim()));
      const msg = isGeneric404 ? hint404 : (serverMsg || ("HTTP " + r.res.status));
      const err = new Error(msg);
      err.status = r.res.status;
      err.data = r.data;
      if (r.res.status === 404) err.friendlyHint = hint404;
      throw err;
    }
    return r.data;
  }

  function applyIncomingConfig(rawConfig, runtime, persisted, source) {
    state.config = normalizeConfig(rawConfig);
    if (runtime && typeof runtime === "object") {
      state.runtime = mergeRuntime(runtime);
    }
    if (typeof persisted === "boolean") state.persisted = persisted;
    writeCache(state.config);
    applyVisuals(state.config.site);
    applyModuleVisibility();
    loadConfiguredExtensions(state.config.extensions);
    if (!state.appliedDefaultView && state.config.site.defaultView === "console" && isModuleEnabled("opsConsole")) {
      state.appliedDefaultView = true;
      if (window.__portalHooks && typeof window.__portalHooks.switchView === "function") {
        window.__portalHooks.switchView("console");
      }
    }
    notify("config", { source: source || "reload", config: getConfig(), runtime: getRuntime() });
    return getConfig();
  }

  async function probeAndLoadConfig() {
    let candidates;
    if (state.apiDetected) {
      candidates = [state.apiBase];
    } else {
      const cached = readCachedApiBase();
      candidates = cached === "/api/actions/portal"
        ? ["/api/actions/portal", "/api/portal"]
        : ["/api/portal", "/api/actions/portal"];
    }
    const ts = Date.now();
    for (let i = 0; i < candidates.length; i++) {
      const base = candidates[i];
      try {
        const r = await fetchJson(base + "/config?t=" + ts, { cache: "no-store" });
        if (r.res.ok && r.data && r.data.ok && r.data.config) {
          state.apiBase = base;
          state.apiDetected = true;
          writeCachedApiBase(base);
          state.loaded = true;
          return applyIncomingConfig(r.data.config, r.data.runtime, Boolean(r.data.persisted), "load");
        }
      } catch (_) {}
    }
    state.loaded = true;
    applyVisuals(state.config.site);
    applyModuleVisibility();
    notify("config", { source: "fallback", config: getConfig(), runtime: getRuntime() });
    return getConfig();
  }

  async function reload() {
    return probeAndLoadConfig();
  }

  async function patch(partial) {
    const data = await apiRequest("/config", { method: "PATCH", body: partial || {} });
    return applyIncomingConfig(data.config, data.runtime, true, "patch");
  }

  async function saveFull(full) {
    const data = await apiRequest("/config", { method: "PUT", body: full || {} });
    return applyIncomingConfig(data.config, data.runtime, true, "save");
  }

  async function applyPreset(presetId, opts) {
    const body = Object.assign({ presetId: presetId }, opts || {});
    const data = await apiRequest("/presets", { method: "POST", body: body });
    return applyIncomingConfig(data.config, data.runtime, true, "preset");
  }

  async function getPresets() {
    return apiRequest("/presets?t=" + Date.now(), { method: "GET" });
  }

  async function exportBundle(opts) {
    const o = opts || {};
    const qs = new URLSearchParams({
      includeMonitors: o.includeMonitors === false ? "0" : "1",
      includeCardPrefs: o.includeCardPrefs === false ? "0" : "1",
      includeChannels: o.includeChannels === false ? "0" : "1",
      includeSecrets: o.includeSecrets === true ? "1" : "0",
      download: o.download === true ? "1" : "0"
    });
    const reqOpts = { method: "GET" };
    if (o.includeSecrets === true) {
      reqOpts.headers = { "X-Portal-Action": "1" };
    }
    return apiRequest("/config/export?" + qs.toString(), reqOpts);
  }

  async function importBundle(payload) {
    const data = await apiRequest("/config/import", { method: "POST", body: payload || {} });
    if (!payload || !payload.dryRun) {
      if (data.config) applyIncomingConfig(data.config, data.runtime, true, "import");
    }
    return data;
  }

  async function listChannels() {
    const data = await apiRequest("/channels?t=" + Date.now(), { method: "GET" });
    if (Array.isArray(data.items)) state.channels = data.items;
    if (Array.isArray(data.supportedTypes)) state.supportedChannelTypes = data.supportedTypes;
    if (Array.isArray(data.systemTopics)) state.systemTopics = data.systemTopics;
    return data;
  }

  async function createChannel(body) {
    return apiRequest("/channels", { method: "POST", body: body || {} });
  }

  async function updateChannel(id, body) {
    return apiRequest("/channels/" + encodeURIComponent(id), { method: "PUT", body: body || {} });
  }

  async function deleteChannel(id) {
    return apiRequest("/channels/" + encodeURIComponent(id), { method: "DELETE" });
  }

  async function testChannel(id) {
    return apiRequest("/channels/" + encodeURIComponent(id) + "/test", { method: "POST", body: {} });
  }

  async function getIntegrationsStatus() {
    return apiRequest("/integrations/status?t=" + Date.now(), { method: "GET" });
  }

  async function testIntegration(integration, override) {
    const body = { integration: String(integration || "") };
    if (override !== undefined) body.override = override;
    return apiRequest("/integrations/test", { method: "POST", body: body });
  }

  async function testTelemetryHost(host) {
    return apiRequest("/telemetry/test-host", {
      method: "POST",
      body: { host: host || {} }
    });
  }

  async function getDockerLimits() {
    return apiRequest("/docker-limits?t=" + Date.now(), { method: "GET" });
  }

  async function getBackupStatus() {
    return apiRequest("/backup-status?t=" + Date.now(), { method: "GET" });
  }


  function onSseEvent(type, payload) {
    if (type === "portal:config" && payload && payload.config) {
      applyIncomingConfig(payload.config, payload.runtime, true, "sse");
    } else if (type === "portal:channels" && payload) {
      if (Array.isArray(payload.items)) state.channels = payload.items;
      notify("channels", { items: deepClone(state.channels), updatedAt: payload.updatedAt || null });
    }
  }

  function subscribe(fn) {
    if (typeof fn !== "function") return function () {};
    state.subscribers.add(fn);
    return function () { state.subscribers.delete(fn); };
  }

  // ==========================================================================
  // PortalExtensions Registry (Same-Origin /extensions/... loader & slot mount)
  // ==========================================================================
  const loadedScripts = new Set();
  const loadedStyles = new Set();
  const initializedExts = new Set();

  function onExtensionEvent(event, fn) {
    if (typeof event !== "string" || !event.trim() || typeof fn !== "function") return function () {};
    const key = event.trim();
    let set = extListeners.get(key);
    if (!set) { set = new Set(); extListeners.set(key, set); }
    set.add(fn);
    return function () {
      const cur = extListeners.get(key);
      if (cur) {
        cur.delete(fn);
        if (cur.size === 0) extListeners.delete(key);
      }
    };
  }

  function emitExtensionEvent(event, payload) {
    if (typeof event !== "string" || !event.trim()) return;
    const set = extListeners.get(event.trim());
    if (!set || set.size === 0) return;
    Array.from(set).forEach(function (fn) {
      try {
        fn(payload);
      } catch (err) {
        if (typeof console !== "undefined" && console.warn) {
          console.warn("[PortalExtensions] listener failed for", event, err);
        }
      }
    });
  }

  function registerHook(name, fn) {
    if (typeof name !== "string" || !name.trim() || typeof fn !== "function") return function () {};
    const key = name.trim();
    let list = extHooks.get(key);
    if (!list) { list = []; extHooks.set(key, list); }
    list.push(fn);
    return function () {
      const cur = extHooks.get(key);
      if (!cur) return;
      const idx = cur.indexOf(fn);
      if (idx >= 0) cur.splice(idx, 1);
      if (cur.length === 0) extHooks.delete(key);
    };
  }

  function getHooks(name) {
    if (typeof name !== "string" || !name.trim()) return [];
    const list = extHooks.get(name.trim());
    return list ? list.slice() : [];
  }

  function renderCardExtra(svc) {
    const hooks = getHooks("cardExtra");
    if (hooks.length === 0) return "";
    const parts = [];
    hooks.forEach(function (fn) {
      try {
        const html = fn(svc);
        if (typeof html === "string" && html) parts.push(html);
      } catch (err) {
        if (typeof console !== "undefined" && console.warn) {
          console.warn("[PortalExtensions] cardExtra hook failed", err);
        }
      }
    });
    return parts.join("");
  }

  function renderSheetActions(svc) {
    const hooks = getHooks("sheetActions");
    if (hooks.length === 0) return "";
    const parts = [];
    hooks.forEach(function (fn) {
      try {
        const html = fn(svc);
        if (typeof html === "string" && html) parts.push(html);
      } catch (err) {
        if (typeof console !== "undefined" && console.warn) {
          console.warn("[PortalExtensions] sheetActions hook failed", err);
        }
      }
    });
    return parts.join("");
  }

  function getSheetTabs(svc) {
    const hooks = getHooks("sheetTabs");
    if (hooks.length === 0) return [];
    const out = [];
    const seen = new Set();
    hooks.forEach(function (fn) {
      try {
        const res = fn(svc);
        const items = Array.isArray(res) ? res : (res && typeof res === "object" ? [res] : []);
        items.forEach(function (tab) {
          if (!tab || typeof tab !== "object" || typeof tab.id !== "string") return;
          const id = tab.id.trim();
          if (!id || seen.has(id)) return;
          seen.add(id);
          out.push(Object.assign({}, tab, { id: id }));
        });
      } catch (err) {
        if (typeof console !== "undefined" && console.warn) {
          console.warn("[PortalExtensions] sheetTabs hook failed", err);
        }
      }
    });
    return out;
  }

  function renderHeroWidget(ctx) {
    const hooks = getHooks("heroWidget");
    if (hooks.length === 0) return "";
    const parts = [];
    hooks.forEach(function (fn) {
      try {
        const html = fn(ctx);
        if (typeof html === "string" && html) parts.push(html);
      } catch (err) {
        if (typeof console !== "undefined" && console.warn) {
          console.warn("[PortalExtensions] heroWidget hook failed", err);
        }
      }
    });
    return parts.join("");
  }

  function getStaleThresholdMs(defaultMs) {
    const hooks = getHooks("staleThresholdMs");
    let current = defaultMs;
    hooks.forEach(function (fn) {
      try {
        const next = fn(current);
        if (typeof next === "number" && Number.isFinite(next) && next > 0) {
          current = next;
        }
      } catch (err) {
        if (typeof console !== "undefined" && console.warn) {
          console.warn("[PortalExtensions] staleThresholdMs hook failed", err);
        }
      }
    });
    return current;
  }

  function registerModule(def) {
    if (!def || typeof def !== "object" || typeof def.key !== "string" || !def.key.trim()) return false;
    const key = def.key.trim();
    extModules.set(key, Object.assign({}, def, { key: key }));
    notify("extensions", { module: key });
    return true;
  }

  function getExtraModules() {
    const out = [];
    const seen = new Set();
    extModules.forEach(function (mod) {
      if (!mod || !mod.key || seen.has(mod.key)) return;
      seen.add(mod.key);
      out.push(Object.assign({}, mod));
    });
    getHooks("moduleDefs").forEach(function (fn) {
      try {
        const res = fn();
        const items = Array.isArray(res) ? res : (res && typeof res === "object" ? [res] : []);
        items.forEach(function (mod) {
          if (!mod || typeof mod !== "object" || typeof mod.key !== "string") return;
          const key = mod.key.trim();
          if (!key || seen.has(key)) return;
          seen.add(key);
          out.push(Object.assign({}, mod, { key: key }));
        });
      } catch (err) {
        if (typeof console !== "undefined" && console.warn) {
          console.warn("[PortalExtensions] moduleDefs hook failed", err);
        }
      }
    });
    return out;
  }

  function loadConfiguredExtensions(extensions) {
    if (!Array.isArray(extensions) || typeof document === "undefined" || !document.head) return;
    extensions.forEach(function (ext) {
      if (!ext || !ext.enabled) return;
      if (ext.styleUrl && isSafeExtensionAssetPath(ext.styleUrl) && !loadedStyles.has(ext.styleUrl)) {
        loadedStyles.add(ext.styleUrl);
        const link = document.createElement("link");
        link.rel = "stylesheet";
        link.href = ext.styleUrl;
        link.setAttribute("data-portal-ext", ext.id || "");
        document.head.appendChild(link);
      }
      if (ext.scriptUrl && isSafeExtensionAssetPath(ext.scriptUrl) && !loadedScripts.has(ext.scriptUrl)) {
        loadedScripts.add(ext.scriptUrl);
        const script = document.createElement("script");
        script.defer = true;
        script.src = ext.scriptUrl;
        script.setAttribute("data-portal-ext", ext.id || "");
        document.head.appendChild(script);
      }
    });
  }

  function runExtensionInit(ext) {
    if (!ext || !ext.id || ext.enabled === false || typeof ext.init !== "function" || initializedExts.has(ext.id)) return;
    const cfgExts = (state.config && Array.isArray(state.config.extensions)) ? state.config.extensions : [];
    const cfgEntry = cfgExts.find(function (x) { return x && x.id === ext.id; });
    if (cfgEntry && cfgEntry.enabled === false) return;
    initializedExts.add(ext.id);
    try {
      ext.init({
        config: getConfig(),
        runtime: getRuntime(),
        settings: deepClone((cfgEntry && cfgEntry.settings) || {}),
        apiBase: state.apiBase
      });
    } catch (err) {
      if (typeof console !== "undefined" && console.warn) {
        console.warn("[PortalExtensions] init failed for", ext.id, err);
      }
    }
  }

  const PortalExtensions = {
    isSafePath: isSafeExtensionAssetPath,
    loadFromConfig: loadConfiguredExtensions,
    on: onExtensionEvent,
    emit: emitExtensionEvent,
    registerHook: registerHook,
    getHooks: getHooks,
    renderCardExtra: renderCardExtra,
    renderSheetActions: renderSheetActions,
    getSheetTabs: getSheetTabs,
    renderHeroWidget: renderHeroWidget,
    getStaleThresholdMs: getStaleThresholdMs,
    registerModule: registerModule,
    getExtraModules: getExtraModules,
    register: function (ext) {
      if (!ext || typeof ext !== "object" || typeof ext.id !== "string" || !ext.id.trim()) {
        return false;
      }
      const id = ext.id.trim();
      const entry = Object.assign({ name: id, version: "1.0.0", slots: [] }, ext, { id: id });
      extRegistry.set(id, entry);
      notify("extensions", { id: id });
      if (entry.enabled !== false && typeof entry.init === "function") {
        readyPromise.then(function () { runExtensionInit(entry); });
      }
      return true;
    },
    list: function () {
      return Array.from(extRegistry.values()).map(function (e) { return Object.assign({}, e); });
    },
    get: function (id) {
      return extRegistry.get(String(id || "")) || null;
    },
    mountSlot: function (slot, container, extraCtx) {
      if (!slot || !container) return 0;
      const cfgExts = (state.config && Array.isArray(state.config.extensions)) ? state.config.extensions : [];
      const disabledSet = new Set(cfgExts.filter(function (x) { return x && x.enabled === false; }).map(function (x) { return x.id; }));
      const settingsById = {};
      cfgExts.forEach(function (x) { if (x && x.id) settingsById[x.id] = x.settings || {}; });
      let mounted = 0;
      extRegistry.forEach(function (ext) {
        if (!ext || disabledSet.has(ext.id)) return;
        const supportsSlot = !Array.isArray(ext.slots) || ext.slots.length === 0 || ext.slots.includes(slot);
        if (!supportsSlot || typeof ext.mount !== "function") return;
        try {
          ext.mount(slot, container, Object.assign({
            config: getConfig(),
            runtime: getRuntime(),
            settings: deepClone(settingsById[ext.id] || {}),
            apiBase: state.apiBase
          }, extraCtx || {}));
          mounted++;
        } catch (err) {
          if (typeof console !== "undefined" && console.warn) {
            console.warn("[PortalExtensions] mount failed for", ext.id, slot, err);
          }
        }
      });
      return mounted;
    }
  };

  // Apply cached visuals immediately to prevent flash
  if ((hasBootstrapConfig || initialCachedConfig) && typeof document !== "undefined" && document.documentElement) {
    applyVisuals(state.config.site);
  }

  let readyResolve = null;
  const readyPromise = new Promise(function (resolve) { readyResolve = resolve; });

  function boot() {
    if (state.bootstrapped) {
      state.loaded = true;
      if (state.apiDetected) writeCachedApiBase(state.apiBase);
      const cfg = applyIncomingConfig(state.config, state.runtime, state.persisted, "bootstrap");
      if (readyResolve) readyResolve(cfg);
      return;
    }
    if (initialCachedConfig) {
      applyVisuals(state.config.site);
      applyModuleVisibility();
    }
    probeAndLoadConfig().then(function (cfg) {
      if (readyResolve) readyResolve(cfg);
    }, function () {
      if (readyResolve) readyResolve(getConfig());
    });
  }

  if (typeof window !== "undefined" && window.PortalI18n && typeof window.PortalI18n.subscribe === "function") {
    window.PortalI18n.subscribe(function () {
      const site = (state.config && state.config.site) || {};
      const effectiveTheme = resolveEffectiveTheme(site.theme);
      const themeLabel = document.getElementById("theme-label");
      if (themeLabel) themeLabel.textContent = effectiveTheme === "dark" ? i18nT("topbar.themeLight", null, "浅色磨砂") : i18nT("topbar.themeDark", null, "深色极光");
      const feishuBtn = document.getElementById("btn-feishu-settings");
      if (feishuBtn) {
        const badge = feishuBtn.querySelector("#feishu-bot-badge");
        feishuBtn.textContent = i18nT("topbar.channels", null, "🔔 通知渠道") + " ";
        if (badge) feishuBtn.appendChild(badge);
        feishuBtn.setAttribute("title", i18nT("topbar.channelsTitle", null, "管理统一告警通知渠道"));
      }
    });
  }

  window.PortalExtensions = PortalExtensions;
  window.PortalConfig = {
    ready: readyPromise,
    get: getConfig,
    getRuntime: getRuntime,
    getApiBase: getApiBase,
    isModuleEnabled: isModuleEnabled,
    getVisibleGroups: getVisibleGroups,
    mergeServices: mergeServices,
    normalizeOpsConsole: normalizeOpsConsole,
    getConsoleCategories: getConsoleCategories,
    getMergedCommands: getMergedCommands,
    togglePinCommand: togglePinCommand,
    reload: reload,
    patch: patch,
    saveFull: saveFull,
    applyPreset: applyPreset,
    getPresets: getPresets,
    exportBundle: exportBundle,
    importBundle: importBundle,
    subscribe: subscribe,
    applyVisuals: applyVisuals,
    applyModuleVisibility: applyModuleVisibility,
    onSseEvent: onSseEvent,
    listChannels: listChannels,
    createChannel: createChannel,
    updateChannel: updateChannel,
    deleteChannel: deleteChannel,
    testChannel: testChannel,
    getIntegrationsStatus: getIntegrationsStatus,
    testIntegration: testIntegration,
    testTelemetryHost: testTelemetryHost,
    getDockerLimits: getDockerLimits,
    getBackupStatus: getBackupStatus,

    getLastChannels: function () { return deepClone(state.channels); },
    getSupportedChannelTypes: function () { return state.supportedChannelTypes.slice(); },
    isSafeUrl: isSafeUrl,
    isSafeExtensionAssetPath: isSafeExtensionAssetPath,
    DEFAULT_TITLE: DEFAULT_TITLE,
    DEFAULT_SHORT_TITLE: DEFAULT_SHORT_TITLE,
    DEFAULT_SUBTITLE: DEFAULT_SUBTITLE
  };

  if (typeof document !== "undefined") {
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", boot);
    } else {
      boot();
    }
  } else {
    if (readyResolve) readyResolve(getConfig());
  }
})();

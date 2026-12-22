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

  const MAX_CACHED_JOBS = 30;

  const state = {
    mode: "idle", // "idle" | "mini" | "open" | "max"
    userCollapsed: false,
    activeJob: null,
    historyCount: 0,
    offsets: new Map(), // jobId -> nextOffset
    outputs: new Map(), // jobId -> accumulated output string
    startedAtMs: new Map(), // jobId -> local wall-clock start estimate
    followTail: true,
    hasUnreadOutput: false,
    tickTimer: null,
    initialized: false
  };

  function getDrawer() { return document.getElementById("runner-drawer"); }
  function getOutEl() { return document.getElementById("term-out"); }
  function getFabEl() {
    let el = document.getElementById("portal-dock-fab");
    if (!el && document.body) {
      el = document.createElement("div");
      el.id = "portal-dock-fab";
      el.className = "dock-fab";
      document.body.appendChild(el);
    }
    return el;
  }
  function getFollowBtn() { return document.getElementById("btn-term-follow"); }
  function isEnabled() {
    return !(window.PortalConfig && typeof window.PortalConfig.isModuleEnabled === "function" && !window.PortalConfig.isModuleEnabled("opsConsole"));
  }

  function isNearBottom(el) {
    if (!el) return true;
    const gap = (el.scrollHeight || 0) - (el.scrollTop || 0) - (el.clientHeight || 0);
    return gap <= 36;
  }

  function updateFollowBtn() {
    const btn = getFollowBtn();
    if (!btn) return;
    const show = !state.followTail && state.hasUnreadOutput && (state.mode === "open" || state.mode === "max");
    btn.classList.toggle("hidden", !show);
  }

  function formatElapsed(job) {
    if (!job) return "0.0s";
    if (job.status === "running") {
      const base = state.startedAtMs.get(job.id);
      if (base != null) {
        const ms = Math.max(0, Date.now() - base);
        return (ms / 1000).toFixed(1) + "s";
      }
    }
    return ((Number(job.durationMs) || 0) / 1000).toFixed(1) + "s";
  }

  function syncTickTimer() {
    const needTick = Boolean(state.activeJob && state.activeJob.status === "running");
    if (needTick && !state.tickTimer) {
      state.tickTimer = setInterval(function () {
        if (!state.activeJob || state.activeJob.status !== "running") {
          clearInterval(state.tickTimer);
          state.tickTimer = null;
          return;
        }
        const sec = formatElapsed(state.activeJob);
        const meta = document.getElementById("term-meta");
        if (meta && state.activeJob.id) {
          meta.textContent = "#" + state.activeJob.id + " · " + sec + (state.activeJob.actor ? " · " + state.activeJob.actor : "");
        }
        const fabTimer = document.getElementById("dock-fab-timer");
        if (fabTimer) fabTimer.textContent = sec;
      }, 500);
    } else if (!needTick && state.tickTimer) {
      clearInterval(state.tickTimer);
      state.tickTimer = null;
    }
  }

  function renderFab() {
    const fab = getFabEl();
    if (!fab) return;
    if (!isEnabled()) {
      fab.classList.add("hidden");
      return;
    }
    if (state.mode === "open" || state.mode === "max") {
      fab.classList.add("hidden");
      return;
    }
    fab.classList.remove("hidden");
    const job = state.activeJob;
    if (state.mode === "mini" && job) {
      const isRunning = job.status === "running";
      const dotHtml = isRunning
        ? "<span class=\"dock-spinner\" aria-hidden=\"true\"></span>"
        : "<span class=\"dock-status-dot " + esc(job.status || "failed") + "\"></span>";
      const stopBtn = (isRunning && job.cancellable !== false)
        ? "<button class=\"dock-fab-btn danger\" type=\"button\" data-dock-action=\"stop\" title=\"" + esc(t("dock.stopTitle", null, "终止当前任务")) + "\">" + esc(t("dock.stop", null, "■ 终止")) + "</button>"
        : "";
      fab.innerHTML =
        "<button class=\"dock-fab-main\" type=\"button\" data-dock-action=\"expand\" title=\"" + esc(t("dock.expandTitle", null, "展开执行终端")) + "\">" +
          dotHtml +
          "<span class=\"dock-fab-title\">" + esc(job.title || job.actionId || t("dock.taskFallback", null, "任务")) + "</span>" +
          "<span id=\"dock-fab-timer\" class=\"dock-fab-timer\">" + esc(formatElapsed(job)) + "</span>" +
        "</button>" +
        stopBtn +
        "<button class=\"dock-fab-btn\" type=\"button\" data-dock-action=\"expand\">" + esc(t("dock.expand", null, "⤢ 展开")) + "</button>";
      return;
    }
    const countBadge = state.historyCount > 0 ? ("<span class=\"dock-fab-count\">" + state.historyCount + "</span>") : "";
    fab.innerHTML =
      "<button class=\"dock-fab-main\" type=\"button\" data-dock-action=\"expand\" title=\"" + esc(t("dock.openTitle", null, "打开浮动指令执行台")) + "\">" +
        "<span>" + esc(t("dock.console", null, "⚡ 执行台")) + "</span>" + countBadge +
      "</button>";
  }

  function applyDrawerClasses() {
    const drawer = getDrawer();
    if (!drawer) return;
    if (!isEnabled()) {
      drawer.classList.remove("open", "dock-max");
      drawer.classList.add("hidden");
      renderFab();
      return;
    }
    drawer.classList.remove("hidden");
    const expanded = state.mode === "open" || state.mode === "max";
    drawer.classList.toggle("open", expanded);
    drawer.classList.toggle("dock-max", state.mode === "max");
    const minBtn = document.getElementById("btn-dock-min");
    if (minBtn) {
      minBtn.textContent = t("dock.minimize", null, "— 最小化");
      minBtn.title = t("dock.minimizeTitle", null, "最小化到右下角胶囊（后台继续运行）");
    }
    const maxBtn = document.getElementById("btn-dock-max");
    if (maxBtn) {
      maxBtn.textContent = state.mode === "max" ? t("dock.restore", null, "❐ 还原") : t("dock.widescreen", null, "⤢ 宽屏");
      maxBtn.title = t("dock.widescreenTitle", null, "切换宽屏输出视图");
    }
    renderFab();
    updateFollowBtn();
  }

  function setMode(nextMode, opts) {
    state.mode = nextMode;
    if (opts && typeof opts.userCollapsed === "boolean") {
      state.userCollapsed = opts.userCollapsed;
    }
    applyDrawerClasses();
    if (nextMode === "open" || nextMode === "max") {
      const pre = getOutEl();
      if (pre && state.followTail) pre.scrollTop = pre.scrollHeight;
      state.hasUnreadOutput = false;
      updateFollowBtn();
    }
  }

  function ensureControls() {
    const drawer = getDrawer();
    if (!drawer) return;
    const headControls = drawer.querySelector(".term-head .controls");
    if (headControls && !document.getElementById("btn-dock-min")) {
      const minBtn = document.createElement("button");
      minBtn.id = "btn-dock-min";
      minBtn.className = "btn btn-sm";
      minBtn.type = "button";
      minBtn.textContent = t("dock.minimize", null, "— 最小化");
      minBtn.title = t("dock.minimizeTitle", null, "最小化到右下角胶囊（后台继续运行）");
      const maxBtn = document.createElement("button");
      maxBtn.id = "btn-dock-max";
      maxBtn.className = "btn btn-sm";
      maxBtn.type = "button";
      maxBtn.textContent = t("dock.widescreen", null, "⤢ 宽屏");
      maxBtn.title = t("dock.widescreenTitle", null, "切换宽屏输出视图");
      const closeBtn = document.getElementById("btn-close-term");
      if (closeBtn && closeBtn.parentNode === headControls) {
        headControls.insertBefore(maxBtn, closeBtn);
        headControls.insertBefore(minBtn, closeBtn);
      } else {
        headControls.appendChild(maxBtn);
        headControls.appendChild(minBtn);
      }
      minBtn.addEventListener("click", function () { minimize(); });
      maxBtn.addEventListener("click", function () { toggleMaximize(); });
    }

    const pre = getOutEl();
    if (pre && !pre.dataset.dockScrollWired) {
      pre.dataset.dockScrollWired = "1";
      pre.addEventListener("scroll", function () {
        const atBottom = isNearBottom(pre);
        state.followTail = atBottom;
        if (atBottom) state.hasUnreadOutput = false;
        updateFollowBtn();
      });
    }

    const followBtn = getFollowBtn();
    if (followBtn && !followBtn.dataset.dockWired) {
      followBtn.dataset.dockWired = "1";
      followBtn.addEventListener("click", function () {
        const out = getOutEl();
        if (out) out.scrollTop = out.scrollHeight;
        state.followTail = true;
        state.hasUnreadOutput = false;
        updateFollowBtn();
      });
    }

    const fab = getFabEl();
    if (fab && !fab.dataset.dockWired) {
      fab.dataset.dockWired = "1";
      fab.addEventListener("click", function (e) {
        const btn = e.target && e.target.closest ? e.target.closest("[data-dock-action]") : null;
        if (!btn) return;
        const act = btn.getAttribute("data-dock-action");
        if (act === "expand") {
          expand();
        } else if (act === "stop") {
          const stopBtn = document.getElementById("btn-stop-job");
          if (stopBtn && typeof stopBtn.click === "function") stopBtn.click();
        }
      });
    }
  }

  function shouldShowExpanded() {
    return !state.userCollapsed && (state.mode === "open" || state.mode === "max");
  }

  function onJobStart(actionId) {
    state.userCollapsed = false;
    state.followTail = true;
    state.hasUnreadOutput = false;
    state.activeJob = { id: "", actionId: actionId, title: actionId, status: "running", cancellable: false, durationMs: 0 };
    setMode(state.mode === "max" ? "max" : "open", { userCollapsed: false });
  }

  function touchJobCacheOrder(id, text, nextOff) {
    state.outputs.delete(id);
    state.outputs.set(id, text);
    state.offsets.delete(id);
    state.offsets.set(id, nextOff);
    evictOldJobs(id);
  }

  function evictOldJobs(protectedId) {
    if (state.outputs.size <= MAX_CACHED_JOBS && state.offsets.size <= MAX_CACHED_JOBS) return;
    const activeId = state.activeJob ? state.activeJob.id : null;
    const keys = Array.from(state.outputs.keys());
    for (let i = 0; i < keys.length && state.outputs.size > MAX_CACHED_JOBS; i++) {
      const k = keys[i];
      if (k === protectedId || k === activeId || state.startedAtMs.has(k)) continue;
      state.outputs.delete(k);
      state.offsets.delete(k);
    }
    if (state.offsets.size > MAX_CACHED_JOBS) {
      const offKeys = Array.from(state.offsets.keys());
      for (let i = 0; i < offKeys.length && state.offsets.size > MAX_CACHED_JOBS; i++) {
        const k = offKeys[i];
        if (k === protectedId || k === activeId || state.startedAtMs.has(k) || state.outputs.has(k)) continue;
        state.offsets.delete(k);
      }
    }
  }

  function mergeOutput(job) {
    if (!job || !job.id) return "";
    const id = job.id;
    let text = state.outputs.get(id) || "";
    if (typeof job.output === "string") {
      text = job.output;
      touchJobCacheOrder(id, text, text.length);
      return text;
    }
    if (typeof job.outputDelta === "string") {
      const expected = state.offsets.get(id) || 0;
      const offset = Number(job.outputOffset);
      const resetFromStart = !Number.isFinite(offset) || offset === 0;
      if (resetFromStart) {
        text = job.outputDelta;
      } else if (offset === expected) {
        text += job.outputDelta;
      } else if (offset > expected) {
        text += job.outputDelta;
      } else if (offset + job.outputDelta.length > expected) {
        text += job.outputDelta.slice(expected - offset);
      }
      const nextOff = Number(job.nextOffset);
      const resolvedOff = resetFromStart
        ? (Number.isFinite(nextOff) ? nextOff : text.length)
        : Math.max(expected, Number.isFinite(nextOff) ? nextOff : text.length);
      touchJobCacheOrder(id, text, resolvedOff);
      return text;
    }
    return text;
  }

  function writeOutputSmart(text, jobStatus) {
    const pre = getOutEl();
    if (!pre) return;
    const waitText = t("term.waitingOutput", null, "⏳ 任务已启动，等待脚本输出...");
    const nextStr = text || (jobStatus === "running" ? waitText : t("term.noOutput", null, "(无输出)"));
    const prevStr = pre.textContent || "";
    if (prevStr === nextStr) return;
    const wasNearBottom = state.followTail || isNearBottom(pre);
    const prevScrollTop = pre.scrollTop;
    if (nextStr.startsWith(prevStr) && prevStr.length > 0 && prevStr !== waitText && prevStr !== "⏳ 任务已启动，等待脚本输出..." && prevStr !== "⏳ Job started, waiting for output...") {
      pre.appendChild(document.createTextNode(nextStr.slice(prevStr.length)));
    } else {
      pre.textContent = nextStr;
    }
    if (wasNearBottom) {
      pre.scrollTop = pre.scrollHeight;
      state.followTail = true;
      state.hasUnreadOutput = false;
    } else {
      pre.scrollTop = prevScrollTop;
      state.hasUnreadOutput = true;
    }
    updateFollowBtn();
  }

  function syncJob(job, opts) {
    if (!job) return;
    ensureControls();
    const merged = mergeOutput(job);
    const normalized = Object.assign({}, job, { output: merged });
    if (job.id && job.status === "running" && !state.startedAtMs.has(job.id)) {
      state.startedAtMs.set(job.id, Date.now() - (Number(job.durationMs) || 0));
    }
    if (job.id && job.status !== "running") {
      state.startedAtMs.delete(job.id);
      evictOldJobs(job.id);
    }
    state.activeJob = normalized;
    const forceOpen = Boolean(opts && opts.forceOpen);
    if (forceOpen) {
      state.userCollapsed = false;
      setMode(state.mode === "max" ? "max" : "open", { userCollapsed: false });
    } else if (state.userCollapsed) {
      state.mode = "mini";
      applyDrawerClasses();
    } else if (state.mode === "idle") {
      // Background hydrated job: stay non-intrusive mini pill unless user expanded
      state.mode = "mini";
      applyDrawerClasses();
    } else {
      applyDrawerClasses();
    }
    writeOutputSmart(merged, normalized.status);
    syncTickTimer();
    return normalized;
  }

  function applySseUpdate(payload) {
    if (!payload || !payload.id) return null;
    const merged = mergeOutput(payload);
    if (state.activeJob && state.activeJob.id === payload.id) {
      const updated = Object.assign({}, state.activeJob, payload, { output: merged });
      syncJob(updated, { forceOpen: false });
      return updated;
    }
    return Object.assign({}, payload, { output: merged });
  }

  function minimize() {
    state.userCollapsed = true;
    setMode(state.activeJob ? "mini" : "idle", { userCollapsed: true });
  }

  function closeToIdle() {
    state.userCollapsed = true;
    if (state.activeJob && state.activeJob.status === "running") {
      setMode("mini", { userCollapsed: true });
    } else {
      setMode("idle", { userCollapsed: true });
    }
  }

  function expand() {
    state.userCollapsed = false;
    setMode(state.mode === "max" ? "max" : "open", { userCollapsed: false });
  }

  function toggleMaximize() {
    state.userCollapsed = false;
    setMode(state.mode === "max" ? "open" : "max", { userCollapsed: false });
  }

  function syncHistory(count) {
    state.historyCount = Number(count) || 0;
    renderFab();
  }

  function getOffset(jobId) {
    return state.offsets.get(jobId) || 0;
  }

  function getOutput(jobId) {
    return state.outputs.get(jobId) || "";
  }

  function init() {
    if (state.initialized) return;
    state.initialized = true;
    ensureControls();
    applyDrawerClasses();
    if (window.PortalConfig && typeof window.PortalConfig.subscribe === "function") {
      window.PortalConfig.subscribe(function (_cfg, eventType) {
        if (eventType === "config") applyDrawerClasses();
      });
    }
    if (window.PortalI18n && typeof window.PortalI18n.subscribe === "function") {
      window.PortalI18n.subscribe(function () {
        applyDrawerClasses();
      });
    }
  }

  window.PortalDock = {
    init: init,
    shouldShowExpanded: shouldShowExpanded,
    onJobStart: onJobStart,
    mergeOutput: mergeOutput,
    syncJob: syncJob,
    applySseUpdate: applySseUpdate,
    syncHistory: syncHistory,
    getOffset: getOffset,
    getOutput: getOutput,
    minimize: minimize,
    closeToIdle: closeToIdle,
    expand: expand,
    toggleMaximize: toggleMaximize,
    setMode: setMode,
    getState: function () {
      return {
        mode: state.mode,
        userCollapsed: state.userCollapsed,
        followTail: state.followTail,
        hasUnreadOutput: state.hasUnreadOutput,
        historyCount: state.historyCount,
        cachedJobs: state.outputs.size,
        maxCachedJobs: MAX_CACHED_JOBS,
        activeJobId: state.activeJob ? state.activeJob.id : null
      };
    }
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();

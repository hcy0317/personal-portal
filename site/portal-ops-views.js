(function () {
  "use strict";

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c];
    });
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

  function fmtTime(iso) {
    if (!iso) return tx("暂未记录", "Not recorded");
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

  function isTaskFailed(t) {
    if (!t || t.enabled === false) return false;
    if (String(t.state || "").toLowerCase() === "running") return false;
    if (t.lastResult == null || t.lastResult === "") return false;
    const rc = Number(t.lastResult);
    if (!Number.isFinite(rc)) return false;
    return ![0, 0x41300, 0x41301, 0x41303].includes(rc);
  }

  function inferTaskAction(_taskName) {
    return null;
  }

  const state = {
    activeView: null, // "containers" | "tasks" | "incidents" | null
    docker: { loading: false, data: null, error: null, filterProject: "all", filterState: "all", query: "" },
    tasks: { loading: false, data: null, watch: null, error: null, filterState: "all", query: "" },
    incidents: { loading: false, items: [], error: null, filterStatus: "all", filterTier: "all" },
    dockerSearchTimer: null,
    initialized: false
  };

  function getPane() { return document.getElementById("pane-ops-views"); }
  function toast(msg) { if (typeof window.showToast === "function") window.showToast(msg); }
  function isEnabled() {
    return !(window.PortalConfig && typeof window.PortalConfig.isModuleEnabled === "function" && !window.PortalConfig.isModuleEnabled("controlPlaneViews"));
  }

  async function loadDocker(fresh) {
    if (!isEnabled()) return;
    state.docker.loading = true;
    if (!state.docker.data) state.docker.error = null;
    render();
    try {
      const url = "/api/actions/docker-overview?t=" + Date.now() + (fresh ? "&fresh=1" : "");
      const res = await fetch(url, { cache: "no-store" });
      const data = await res.json().catch(function () { return null; });
      if (!res.ok || !data || !data.ok) throw new Error((data && data.error) || ("HTTP " + res.status));
      state.docker.data = data;
      state.docker.error = null;
    } catch (e) {
      state.docker.error = e.message || tx("无法读取 Docker 概览", "Failed to load Docker overview");
    } finally {
      state.docker.loading = false;
      render();
    }
  }

  async function loadTasks(fresh) {
    if (!isEnabled()) return;
    state.tasks.loading = true;
    if (!state.tasks.data) state.tasks.error = null;
    render();
    try {
      const ts = Date.now();
      const freshParam = fresh ? "&fresh=1" : "";
      const [tRes, wRes] = await Promise.allSettled([
        fetch("/api/actions/tasks-overview?t=" + ts + freshParam, { cache: "no-store" }).then(function (r) { return r.json().then(function (d) { return { ok: r.ok, status: r.status, data: d }; }); }),
        fetch("/api/actions/service-watch?t=" + ts + freshParam, { cache: "no-store" }).then(function (r) { return r.json().then(function (d) { return { ok: r.ok, status: r.status, data: d }; }); })
      ]);
      if (tRes.status === "fulfilled" && tRes.value.ok && tRes.value.data && tRes.value.data.ok) {
        state.tasks.data = tRes.value.data;
        state.tasks.error = null;
      } else {
        const errMsg = (tRes.status === "fulfilled" && tRes.value.data && tRes.value.data.error) || tx("无法读取计划任务概览", "Failed to load scheduled tasks overview");
        state.tasks.error = errMsg;
      }
      if (wRes.status === "fulfilled" && wRes.value.ok && wRes.value.data && wRes.value.data.ok) {
        state.tasks.watch = wRes.value.data;
      }
    } catch (e) {
      state.tasks.error = e.message || tx("读取失败", "Load failed");
    } finally {
      state.tasks.loading = false;
      render();
    }
  }

  async function loadIncidents(fresh) {
    if (!isEnabled()) return;
    state.incidents.loading = true;
    if (state.incidents.items.length === 0) state.incidents.error = null;
    render();
    try {
      const url = "/api/actions/monitors/incidents?limit=50&t=" + Date.now() + (fresh ? "&fresh=1" : "");
      const res = await fetch(url, { cache: "no-store" });
      const data = await res.json().catch(function () { return null; });
      if (!res.ok || !data || !data.ok) throw new Error((data && data.error) || ("HTTP " + res.status));
      state.incidents.items = Array.isArray(data.items) ? data.items : [];
      state.incidents.error = null;
    } catch (e) {
      state.incidents.error = e.message || tx("无法读取告警事件", "Failed to load incidents");
    } finally {
      state.incidents.loading = false;
      render();
    }
  }

  async function probeAllAsync(btn) {
    if (btn) { btn.disabled = true; btn.textContent = tx("触发中...", "Triggering..."); }
    try {
      const res = await fetch("/api/actions/monitors/probe-all?async=1", {
        method: "POST",
        headers: { "X-Portal-Action": "1" }
      });
      const data = await res.json().catch(function () { return null; });
      if (!res.ok && res.status !== 202) throw new Error((data && data.error) || ("HTTP " + res.status));
      toast(tx("已触发全量异步探活，结果将通过 SSE 实时更新", "Full async probe triggered; results will stream via SSE"));
    } catch (e) {
      toast(tx("全量探活触发失败：", "Failed to trigger full probe: ") + (e.message || tx("网络异常", "Network error")));
    } finally {
      if (btn) { btn.disabled = false; btn.textContent = tx("⚡ 全量探活", "⚡ Probe All"); }
    }
  }

  function buildStaleBanner(errMsg, refreshTarget) {
    if (!errMsg) return "";
    return "<div class=\"ops-stale-banner\">" +
      "<span>" + esc(tx("⚠ 刷新失败（当前展示陈旧缓存快照）：", "⚠ Refresh failed (showing cached snapshot): ")) + esc(errMsg) + "</span>" +
      "<button class=\"btn btn-sm\" type=\"button\" data-ops-refresh=\"" + esc(refreshTarget) + "\">" + esc(tx("↻ 重试", "↻ Retry")) + "</button>" +
    "</div>";
  }

  function buildDockerRowsHtml(d) {
    const list = Array.isArray(d && d.containers) ? d.containers : [];
    const q = state.docker.query.trim().toLowerCase();
    const filtered = list.filter(function (c) {
      if (state.docker.filterProject !== "all" && (c.project || "(standalone)") !== state.docker.filterProject) return false;
      if (state.docker.filterState === "running" && c.state !== "running") return false;
      if (state.docker.filterState === "issue" && c.state === "running" && c.health !== "unhealthy" && !c.hasLimitDrift) return false;
      if (state.docker.filterState === "drift" && !c.hasLimitDrift) return false;
      if (q) {
        const hay = [c.name, c.image, c.project, c.status, c.shortId].join(" ").toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    if (filtered.length === 0) {
      return "<tr><td colspan=\"7\" class=\"ops-empty\">" + esc(tx("无匹配容器", "No matching containers")) + "</td></tr>";
    }
    return filtered.map(function (c) {
      const running = c.state === "running";
      const stateChip = running ? "<span class=\"chip oidc\">" + esc(tx("运行中", "Running")) + "</span>" : "<span class=\"chip down\">" + esc(c.state || "stopped") + "</span>";
      const healthChip = c.health === "healthy" ? "<span class=\"chip oidc\">healthy</span>"
        : (c.health === "unhealthy" ? "<span class=\"chip down\">unhealthy</span>"
          : ((c.health && c.health !== "none") ? "<span class=\"chip warn\">" + esc(c.health) + "</span>" : "<span class=\"status-muted-chip\">" + esc(tx("无探针", "No Probe")) + "</span>"));
      const driftChip = c.hasLimitDrift ? "<span class=\"chip warn\">" + esc(tx("限额漂移", "Limit Drift")) + "</span>" : "<span class=\"chip\">" + esc(tx("已受控", "Managed")) + "</span>";
      const portsText = Array.isArray(c.ports) ? c.ports.slice(0, 3).join(", ") : String(c.ports || "");
      return "<tr>" +
        "<td><b>" + esc(c.name) + "</b><div class=\"ops-mono\" style=\"color:var(--text-dim)\">" + esc(c.shortId || "") + "</div></td>" +
        "<td>" + esc(c.project || "standalone") + "</td>" +
        "<td class=\"ops-mono\" style=\"max-width:220px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap\" title=\"" + esc(c.image || "") + "\">" + esc(c.image || "") + "</td>" +
        "<td>" + stateChip + " " + healthChip + "</td>" +
        "<td>" + driftChip + "</td>" +
        "<td class=\"ops-mono\" style=\"color:var(--text-soft)\">" + esc(portsText || tx("内部网络", "Internal")) + "</td>" +
        "<td><a class=\"btn btn-sm\" href=\"/logs/\" target=\"_blank\" rel=\"noopener\">" + esc(tx("日志 ↗", "Logs ↗")) + "</a></td>" +
      "</tr>";
    }).join("");
  }

  function renderDockerView() {
    const d = state.docker.data;
    if (state.docker.loading && !d) {
      return "<div class=\"ops-view-wrap\"><div class=\"ops-toolbar\"><span class=\"shimmer-pill\">" + esc(tx("正在采集 Docker 容器概览...", "Collecting Docker container overview...")) + "</span></div></div>";
    }
    if (state.docker.error && !d) {
      return "<div class=\"ops-view-wrap\"><div class=\"ops-toolbar\"><span style=\"color:var(--err)\">" + esc(state.docker.error) + "</span><button class=\"btn btn-sm\" type=\"button\" data-ops-refresh=\"containers\">" + esc(tx("↻ 重试", "↻ Retry")) + "</button></div></div>";
    }
    const sum = (d && d.summary) || { total: 0, running: 0, stopped: 0, unhealthy: 0, restarting: 0, limitDrift: 0 };
    const projects = Array.isArray(d && d.projects) ? d.projects : [];
    const projOpts = ["<option value=\"all\">" + esc(tx("全部项目", "All Projects")) + " (" + projects.length + ")</option>"].concat(projects.map(function (p) {
      const name = typeof p === "string" ? p : (p && p.name ? p.name : String(p));
      return "<option value=\"" + esc(name) + "\"" + (state.docker.filterProject === name ? " selected" : "") + ">" + esc(name) + "</option>";
    })).join("");

    const rowsHtml = buildDockerRowsHtml(d);
    const staleBanner = buildStaleBanner(state.docker.error, "containers");
    const engineCls = state.docker.error ? "warn" : (d && d.engineUp === false ? "err" : "ok");
    const engineTxt = state.docker.error ? tx("刷新失败（陈旧）", "Refresh Failed (Stale)") : (d && d.engineUp === false ? tx("离线", "Offline") : tx("在线", "Online"));

    return "<div class=\"ops-view-wrap\">" +
      staleBanner +
      "<div class=\"ops-kpi-row\">" +
        "<div class=\"ops-kpi-card\"><span class=\"ops-kpi-label\">" + esc(tx("Docker 引擎", "Docker Engine")) + "</span><span class=\"ops-kpi-val " + engineCls + "\">" + esc(engineTxt) + "</span></div>" +
        "<div class=\"ops-kpi-card\"><span class=\"ops-kpi-label\">" + esc(tx("运行中 / 总数", "Running / Total")) + "</span><span class=\"ops-kpi-val ok\">" + sum.running + " / " + sum.total + "</span></div>" +
        "<div class=\"ops-kpi-card\"><span class=\"ops-kpi-label\">" + esc(tx("已停止", "Stopped")) + "</span><span class=\"ops-kpi-val " + (sum.stopped > 0 ? "warn" : "") + "\">" + sum.stopped + "</span></div>" +
        "<div class=\"ops-kpi-card\"><span class=\"ops-kpi-label\">" + esc(tx("不健康 / 重启中", "Unhealthy / Restarting")) + "</span><span class=\"ops-kpi-val " + ((sum.unhealthy + sum.restarting) > 0 ? "err" : "") + "\">" + (sum.unhealthy + sum.restarting) + "</span></div>" +
        "<div class=\"ops-kpi-card\"><span class=\"ops-kpi-label\">" + esc(tx("内存限额漂移", "Limit Drift")) + "</span><span class=\"ops-kpi-val " + (sum.limitDrift > 0 ? "warn" : "ok") + "\">" + sum.limitDrift + "</span></div>" +
      "</div>" +
      "<div class=\"ops-toolbar\">" +
        "<div class=\"ops-toolbar-group\">" +
          "<input id=\"ops-docker-q\" class=\"sheet-input\" style=\"width:200px\" type=\"search\" placeholder=\"" + esc(tx("筛选容器名或镜像...", "Filter container or image...")) + "\" value=\"" + esc(state.docker.query) + "\">" +
          "<select id=\"ops-docker-project\" class=\"ctrl-select\">" + projOpts + "</select>" +
          "<button class=\"sub-pill" + (state.docker.filterState === "all" ? " active" : "") + "\" type=\"button\" data-docker-state=\"all\">" + esc(tx("全部", "All")) + "</button>" +
          "<button class=\"sub-pill" + (state.docker.filterState === "running" ? " active" : "") + "\" type=\"button\" data-docker-state=\"running\">" + esc(tx("运行中", "Running")) + "</button>" +
          "<button class=\"sub-pill" + (state.docker.filterState === "issue" ? " active" : "") + "\" type=\"button\" data-docker-state=\"issue\">" + esc(tx("异常/漂移", "Issues / Drift")) + "</button>" +
          "<button class=\"sub-pill" + (state.docker.filterState === "drift" ? " active" : "") + "\" type=\"button\" data-docker-state=\"drift\">" + esc(tx("限额漂移", "Limit Drift")) + "</button>" +
        "</div>" +
        "<div class=\"ops-toolbar-group\">" +
          "<button class=\"btn btn-sm btn-primary\" type=\"button\" data-run=\"limits\" data-confirm=\"0\">" + esc(tx("▶ 一键补齐限额", "▶ Apply Limits")) + "</button>" +
          "<a class=\"btn btn-sm\" href=\"/logs/\" target=\"_blank\" rel=\"noopener\">" + esc(tx("打开 Dozzle ↗", "Open Dozzle ↗")) + "</a>" +
          "<button class=\"btn btn-sm\" type=\"button\" data-ops-refresh=\"containers\">" + esc(tx("↻ 刷新", "↻ Refresh")) + "</button>" +
        "</div>" +
      "</div>" +
      "<div class=\"ops-table-wrap\"><table class=\"ops-table\"><thead><tr><th>" + esc(tx("容器", "Container")) + "</th><th>" + esc(tx("Compose 项目", "Compose Project")) + "</th><th>" + esc(tx("镜像", "Image")) + "</th><th>" + esc(tx("状态与健康", "State & Health")) + "</th><th>" + esc(tx("内存限额", "Memory Limit")) + "</th><th>" + esc(tx("端口映射", "Ports")) + "</th><th>" + esc(tx("操作", "Actions")) + "</th></tr></thead><tbody id=\"ops-docker-tbody\">" + rowsHtml + "</tbody></table></div>" +
    "</div>";
  }

  function renderTasksView() {
    const d = state.tasks.data;
    const w = state.tasks.watch;
    if (state.tasks.loading && !d) {
      return "<div class=\"ops-view-wrap\"><div class=\"ops-toolbar\"><span class=\"shimmer-pill\">" + esc(tx("正在读取计划任务与探活摘要...", "Loading scheduled tasks and probe summary...")) + "</span></div></div>";
    }
    if (state.tasks.error && !d) {
      return "<div class=\"ops-view-wrap\"><div class=\"ops-toolbar\"><span style=\"color:var(--err)\">" + esc(state.tasks.error) + "</span><button class=\"btn btn-sm\" type=\"button\" data-ops-refresh=\"tasks\">" + esc(tx("↻ 重试", "↻ Retry")) + "</button></div></div>";
    }
    const sum = (d && d.summary) || { total: 0, running: 0, ready: 0, disabled: 0, failed: 0 };
    const list = Array.isArray(d && d.tasks) ? d.tasks : [];
    const filtered = list.filter(function (t) {
      const failed = isTaskFailed(t);
      if (state.tasks.filterState === "failed" && !failed) return false;
      if (state.tasks.filterState === "running" && String(t.state).toLowerCase() !== "running") return false;
      if (state.tasks.filterState === "disabled" && t.enabled !== false) return false;
      return true;
    });

    const watchBanner = w ? (
      "<div class=\"ops-toolbar\">" +
        "<div class=\"ops-toolbar-group\">" +
          "<span class=\"chip " + (w.faultCount > 0 ? "down" : (w.stale ? "warn" : "oidc")) + "\">Service Watch</span>" +
          "<span>" + esc(tx("健康 {h} / {t} · 故障 {f} · 更新于 {u}", "Healthy {h} / {t} · Faults {f} · Updated {u}", { h: w.healthy, t: w.total, f: w.faultCount, u: fmtTime(w.updatedAt) })) + (w.stale ? esc(tx("（快照偏旧）", " (Stale)")) : "") + "</span>" +
        "</div>" +
        "<button class=\"btn btn-sm btn-primary\" type=\"button\" data-run=\"service_watch\" data-confirm=\"0\">" + esc(tx("▶ 立即执行服务探活", "▶ Run Service Watch")) + "</button>" +
      "</div>"
    ) : "";

    const rowsHtml = filtered.length === 0
      ? "<tr><td colspan=\"7\" class=\"ops-empty\">" + esc(tx("无匹配计划任务", "No matching scheduled tasks")) + "</td></tr>"
      : filtered.map(function (t) {
          const isRunning = String(t.state).toLowerCase() === "running";
          const isDisabled = t.enabled === false || String(t.state).toLowerCase() === "disabled";
          const failed = isTaskFailed(t);
          const stChip = isRunning ? "<span class=\"chip oidc\">" + esc(tx("运行中", "Running")) + "</span>" : (isDisabled ? "<span class=\"chip paused\">" + esc(tx("已停用", "Disabled")) + "</span>" : "<span class=\"chip\">" + esc(tx("就绪", "Ready")) + "</span>");
          const rcChip = "<span class=\"chip " + (failed ? "down" : "oidc") + "\">" + esc(t.lastResultHex || (!failed ? "0x0" : String(t.lastResult))) + "</span>";
          const act = inferTaskAction(t.name);
          const actHtml = act ? ("<button class=\"btn btn-sm\" type=\"button\" data-run=\"" + esc(act.id) + "\" data-confirm=\"" + (act.confirm ? "1" : "0") + "\">▶ " + esc(act.label) + "</button>") : "<span class=\"status-muted-chip\">" + esc(tx("受管", "Managed")) + "</span>";
          return "<tr>" +
            "<td><b>" + esc(t.name) + "</b></td>" +
            "<td>" + esc(t.group || "Scheduled") + "</td>" +
            "<td>" + stChip + "</td>" +
            "<td class=\"ops-mono\">" + esc(t.intervalIso || tx("计划触发", "Scheduled")) + "</td>" +
            "<td class=\"ops-mono\">" + esc(fmtTime(t.lastRunAt)) + "</td>" +
            "<td class=\"ops-mono\">" + esc(fmtTime(t.nextRunAt)) + "</td>" +
            "<td>" + rcChip + " " + actHtml + "</td>" +
          "</tr>";
        }).join("");

    return "<div class=\"ops-view-wrap\">" +
      buildStaleBanner(state.tasks.error, "tasks") +
      watchBanner +
      "<div class=\"ops-kpi-row\">" +
        "<div class=\"ops-kpi-card\"><span class=\"ops-kpi-label\">" + esc(tx("计划任务总数", "Total Tasks")) + "</span><span class=\"ops-kpi-val\">" + sum.total + "</span></div>" +
        "<div class=\"ops-kpi-card\"><span class=\"ops-kpi-label\">" + esc(tx("就绪", "Ready")) + "</span><span class=\"ops-kpi-val ok\">" + sum.ready + "</span></div>" +
        "<div class=\"ops-kpi-card\"><span class=\"ops-kpi-label\">" + esc(tx("运行中", "Running")) + "</span><span class=\"ops-kpi-val\">" + sum.running + "</span></div>" +
        "<div class=\"ops-kpi-card\"><span class=\"ops-kpi-label\">" + esc(tx("上次失败", "Last Failed")) + "</span><span class=\"ops-kpi-val " + (sum.failed > 0 ? "err" : "ok") + "\">" + sum.failed + "</span></div>" +
        "<div class=\"ops-kpi-card\"><span class=\"ops-kpi-label\">" + esc(tx("已停用", "Disabled")) + "</span><span class=\"ops-kpi-val " + (sum.disabled > 0 ? "warn" : "") + "\">" + sum.disabled + "</span></div>" +
      "</div>" +
      "<div class=\"ops-toolbar\">" +
        "<div class=\"ops-toolbar-group\">" +
          "<button class=\"sub-pill" + (state.tasks.filterState === "all" ? " active" : "") + "\" type=\"button\" data-task-state=\"all\">" + esc(tx("全部", "All")) + "</button>" +
          "<button class=\"sub-pill" + (state.tasks.filterState === "failed" ? " active" : "") + "\" type=\"button\" data-task-state=\"failed\">" + esc(tx("异常失败", "Failed")) + "</button>" +
          "<button class=\"sub-pill" + (state.tasks.filterState === "running" ? " active" : "") + "\" type=\"button\" data-task-state=\"running\">" + esc(tx("运行中", "Running")) + "</button>" +
          "<button class=\"sub-pill" + (state.tasks.filterState === "disabled" ? " active" : "") + "\" type=\"button\" data-task-state=\"disabled\">" + esc(tx("已停用", "Disabled")) + "</button>" +
        "</div>" +
        "<button class=\"btn btn-sm\" type=\"button\" data-ops-refresh=\"tasks\">" + esc(tx("↻ 刷新", "↻ Refresh")) + "</button>" +
      "</div>" +
      "<div class=\"ops-table-wrap\"><table class=\"ops-table\"><thead><tr><th>" + esc(tx("任务名称", "Task Name")) + "</th><th>" + esc(tx("分组", "Group")) + "</th><th>" + esc(tx("状态", "State")) + "</th><th>" + esc(tx("周期", "Schedule")) + "</th><th>" + esc(tx("上次执行", "Last Run")) + "</th><th>" + esc(tx("下次计划", "Next Run")) + "</th><th>" + esc(tx("退出码与操作", "Exit & Actions")) + "</th></tr></thead><tbody>" + rowsHtml + "</tbody></table></div>" +
    "</div>";
  }

  function renderIncidentsView() {
    const items = state.incidents.items;
    if (state.incidents.loading && items.length === 0) {
      return "<div class=\"ops-view-wrap\"><div class=\"ops-toolbar\"><span class=\"shimmer-pill\">" + esc(tx("正在加载监控告警事件时间线...", "Loading alert incidents timeline...")) + "</span></div></div>";
    }
    if (state.incidents.error && items.length === 0) {
      return "<div class=\"ops-view-wrap\"><div class=\"ops-toolbar\"><span style=\"color:var(--err)\">" + esc(state.incidents.error) + "</span><button class=\"btn btn-sm\" type=\"button\" data-ops-refresh=\"incidents\">" + esc(tx("↻ 重试", "↻ Retry")) + "</button></div></div>";
    }
    const openCount = items.filter(function (x) { return !x.resolvedAt; }).length;
    const resolvedCount = items.length - openCount;
    const notifiedCount = items.filter(function (x) { return Boolean(x.notifiedAt); }).length;
    const filtered = items.filter(function (inc) {
      if (state.incidents.filterStatus === "open" && inc.resolvedAt) return false;
      if (state.incidents.filterStatus === "resolved" && !inc.resolvedAt) return false;
      if (state.incidents.filterTier !== "all" && inc.tier !== state.incidents.filterTier) return false;
      return true;
    });

    const rowsHtml = filtered.length === 0
      ? "<tr><td colspan=\"7\" class=\"ops-empty\">" + esc(tx("当前筛选条件下无告警事件记录", "No incident records match the current filter")) + "</td></tr>"
      : filtered.map(function (inc) {
          const isOpen = !inc.resolvedAt;
          const stChip = isOpen ? "<span class=\"chip down\">" + esc(tx("故障中", "Open")) + "</span>" : "<span class=\"chip oidc\">" + esc(tx("已恢复", "Resolved")) + "</span>";
          const tierChip = inc.tier === "collab" ? "<span class=\"chip collab\">" + esc(tx("共享", "Shared")) + "</span>" : (inc.tier === "custom" ? "<span class=\"chip custom\">" + esc(tx("自定义", "Custom")) + "</span>" : "<span class=\"chip\">" + esc(tx("核心", "Core")) + "</span>");
          const notifyTxt = inc.notifiedAt ? (tx("已推送", "Notified") + (inc.resendCount ? " (+" + inc.resendCount + ")" : "")) : tx("未推送", "Not sent");
          return "<tr>" +
            "<td>" + stChip + "</td>" +
            "<td><b>" + esc(inc.name || inc.monitorId) + "</b><div class=\"ops-mono\" style=\"color:var(--text-dim)\">" + esc(inc.host || "") + "</div></td>" +
            "<td>" + tierChip + "</td>" +
            "<td style=\"max-width:260px;color:var(--text-soft)\">" + esc(inc.error || ("HTTP " + (inc.status || ""))) + "</td>" +
            "<td class=\"ops-mono\">" + esc(fmtTime(inc.startedAt)) + (inc.resolvedAt ? ("<div style=\"color:var(--ok)\">→ " + esc(fmtTime(inc.resolvedAt)) + "</div>") : "") + "</td>" +
            "<td class=\"ops-mono\">" + esc(fmtDuration(inc.durationSec)) + "</td>" +
            "<td><span class=\"chip\">" + esc(notifyTxt) + "</span> <button class=\"btn btn-sm\" type=\"button\" data-info=\"" + esc(inc.monitorId) + "\">" + esc(tx("详情", "Details")) + "</button></td>" +
          "</tr>";
        }).join("");

    return "<div class=\"ops-view-wrap\">" +
      buildStaleBanner(state.incidents.error, "incidents") +
      "<div class=\"ops-kpi-row\">" +
        "<div class=\"ops-kpi-card\"><span class=\"ops-kpi-label\">" + esc(tx("近期事件总数", "Total Incidents")) + "</span><span class=\"ops-kpi-val\">" + items.length + "</span></div>" +
        "<div class=\"ops-kpi-card\"><span class=\"ops-kpi-label\">" + esc(tx("进行中故障", "Active Faults")) + "</span><span class=\"ops-kpi-val " + (openCount > 0 ? "err" : "ok") + "\">" + openCount + "</span></div>" +
        "<div class=\"ops-kpi-card\"><span class=\"ops-kpi-label\">" + esc(tx("已恢复", "Resolved")) + "</span><span class=\"ops-kpi-val ok\">" + resolvedCount + "</span></div>" +
        "<div class=\"ops-kpi-card\"><span class=\"ops-kpi-label\">" + esc(tx("已推通知", "Notified")) + "</span><span class=\"ops-kpi-val\">" + notifiedCount + "</span></div>" +
      "</div>" +
      "<div class=\"ops-toolbar\">" +
        "<div class=\"ops-toolbar-group\">" +
          "<button class=\"sub-pill" + (state.incidents.filterStatus === "all" ? " active" : "") + "\" type=\"button\" data-inc-status=\"all\">" + esc(tx("全部", "All")) + "</button>" +
          "<button class=\"sub-pill" + (state.incidents.filterStatus === "open" ? " active" : "") + "\" type=\"button\" data-inc-status=\"open\">" + esc(tx("故障中", "Open")) + "</button>" +
          "<button class=\"sub-pill" + (state.incidents.filterStatus === "resolved" ? " active" : "") + "\" type=\"button\" data-inc-status=\"resolved\">" + esc(tx("已恢复", "Resolved")) + "</button>" +
          "<select id=\"ops-inc-tier\" class=\"ctrl-select\">" +
            "<option value=\"all\"" + (state.incidents.filterTier === "all" ? " selected" : "") + ">" + esc(tx("全部层级", "All Tiers")) + "</option>" +
            "<option value=\"core\"" + (state.incidents.filterTier === "core" ? " selected" : "") + ">" + esc(tx("核心服务", "Core Services")) + "</option>" +
            "<option value=\"collab\"" + (state.incidents.filterTier === "collab" ? " selected" : "") + ">" + esc(tx("共享服务", "Shared Services")) + "</option>" +
            "<option value=\"custom\"" + (state.incidents.filterTier === "custom" ? " selected" : "") + ">" + esc(tx("自定义监控", "Custom Monitors")) + "</option>" +
          "</select>" +
        "</div>" +
        "<div class=\"ops-toolbar-group\">" +
          "<button class=\"btn btn-sm btn-primary\" type=\"button\" data-ops-probe-all=\"1\">" + esc(tx("⚡ 全量探活", "⚡ Probe All")) + "</button>" +
          "<button class=\"btn btn-sm\" type=\"button\" data-ops-refresh=\"incidents\">" + esc(tx("↻ 刷新", "↻ Refresh")) + "</button>" +
        "</div>" +
      "</div>" +
      "<div class=\"ops-table-wrap\"><table class=\"ops-table\"><thead><tr><th>" + esc(tx("状态", "Status")) + "</th><th>" + esc(tx("服务与主机", "Service & Host")) + "</th><th>" + esc(tx("层级", "Tier")) + "</th><th>" + esc(tx("故障原因", "Reason")) + "</th><th>" + esc(tx("起止时间", "Time Range")) + "</th><th>" + esc(tx("持续时长", "Duration")) + "</th><th>" + esc(tx("通知与详情", "Notification & Details")) + "</th></tr></thead><tbody>" + rowsHtml + "</tbody></table></div>" +
    "</div>";
  }

  function render() {
    const pane = getPane();
    if (!pane) return;
    if (!state.activeView) {
      pane.classList.add("hidden");
      return;
    }
    pane.classList.remove("hidden");
    if (state.activeView === "containers") pane.innerHTML = renderDockerView();
    else if (state.activeView === "tasks") pane.innerHTML = renderTasksView();
    else if (state.activeView === "incidents") pane.innerHTML = renderIncidentsView();
  }

  function activate(viewName) {
    if (!isEnabled()) {
      state.activeView = null;
      const pane = getPane();
      if (pane) { pane.classList.add("hidden"); pane.innerHTML = ""; }
      return;
    }
    const valid = viewName === "containers" || viewName === "tasks" || viewName === "incidents";
    state.activeView = valid ? viewName : null;
    render();
    if (viewName === "containers") loadDocker();
    else if (viewName === "tasks") loadTasks();
    else if (viewName === "incidents") loadIncidents();
  }

  function onOverviewUpdated(kind) {
    if (!isEnabled() || !state.activeView) return;
    if (state.activeView === "containers" && kind === "docker") loadDocker();
    else if (state.activeView === "tasks" && (kind === "tasks" || kind === "service-watch")) loadTasks();
    else if (state.activeView === "incidents" && kind === "incidents") loadIncidents();
  }

  function init() {
    if (state.initialized) return;
    state.initialized = true;
    document.addEventListener("click", function (e) {
      const refBtn = e.target && e.target.closest ? e.target.closest("[data-ops-refresh]") : null;
      if (refBtn) {
        const target = refBtn.getAttribute("data-ops-refresh");
        if (target === "containers") loadDocker(true);
        else if (target === "tasks") loadTasks(true);
        else if (target === "incidents") loadIncidents(true);
        return;
      }
      const dsBtn = e.target && e.target.closest ? e.target.closest("[data-docker-state]") : null;
      if (dsBtn) {
        state.docker.filterState = dsBtn.getAttribute("data-docker-state") || "all";
        render();
        return;
      }
      const tsBtn = e.target && e.target.closest ? e.target.closest("[data-task-state]") : null;
      if (tsBtn) {
        state.tasks.filterState = tsBtn.getAttribute("data-task-state") || "all";
        render();
        return;
      }
      const isBtn = e.target && e.target.closest ? e.target.closest("[data-inc-status]") : null;
      if (isBtn) {
        state.incidents.filterStatus = isBtn.getAttribute("data-inc-status") || "all";
        render();
        return;
      }
      const probeAllBtn = e.target && e.target.closest ? e.target.closest("[data-ops-probe-all]") : null;
      if (probeAllBtn) {
        probeAllAsync(probeAllBtn);
        return;
      }
    });
    document.addEventListener("change", function (e) {
      if (e.target && e.target.id === "ops-docker-project") {
        state.docker.filterProject = e.target.value || "all";
        render();
      } else if (e.target && e.target.id === "ops-inc-tier") {
        state.incidents.filterTier = e.target.value || "all";
        render();
      }
    });
    if (window.PortalI18n && typeof window.PortalI18n.subscribe === "function") {
      window.PortalI18n.subscribe(function () {
        if (state.activeView) render();
      });
    }
    document.addEventListener("input", function (e) {
      if (e.target && e.target.id === "ops-docker-q") {
        state.docker.query = e.target.value || "";
        const applyDockerSearch = function () {
          const tbody = document.getElementById("ops-docker-tbody");
          if (tbody && state.docker.data) {
            tbody.innerHTML = buildDockerRowsHtml(state.docker.data);
          } else {
            render();
          }
        };
        if (typeof clearTimeout === "function") clearTimeout(state.dockerSearchTimer);
        if (typeof setTimeout === "function") {
          state.dockerSearchTimer = setTimeout(applyDockerSearch, 100);
        } else {
          applyDockerSearch();
        }
      }
    });
  }

  window.PortalOpsViews = {
    init: init,
    activate: activate,
    onOverviewUpdated: onOverviewUpdated,
    loadDocker: loadDocker,
    loadTasks: loadTasks,
    loadIncidents: loadIncidents,
    fmtDuration: fmtDuration,
    isTaskFailed: isTaskFailed,
    getState: function () { return { activeView: state.activeView }; }
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();

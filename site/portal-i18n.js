(function () {
  "use strict";

  const STORAGE_KEY = "portal_locale_v1";
  const VALID_MODES = ["auto", "zh-CN", "en-US"];

  const DICT = {
    "zh-CN": {
      // Common
      "common.all": "全部",
      "common.save": "保存",
      "common.saving": "保存中...",
      "common.cancel": "取消",
      "common.close": "关闭",
      "common.delete": "删除",
      "common.edit": "编辑",
      "common.add": "添加",
      "common.refresh": "↻ 刷新",
      "common.retry": "↻ 重试",
      "common.copy": "复制",
      "common.copied": "已复制",
      "common.revert": "还原",
      "common.enabled": "已启用",
      "common.disabled": "已停用",
      "common.unconfigured": "未配置",
      "common.online": "在线",
      "common.offline": "离线",
      "common.unknown": "未知",
      "common.loading": "加载中...",
      "common.collecting": "采集中",
      "common.collectingEllipsis": "采集中...",
      "common.notReported": "暂未上报",
      "common.networkError": "网络异常",
      "common.running": "运行中",
      "common.ready": "就绪",
      "common.normal": "正常",
      "common.warn": "偏高",
      "common.alert": "告警",
      "common.stale": "陈旧",
      "common.error": "异常",
      "common.missing": "缺失",
      "common.justNow": "刚刚",
      "common.inProgress": "进行中",
      "common.notRecorded": "暂未记录",

      // Topbar & Navigation
      "topbar.subtitle": "自托管个人导航 · 实时探活 · 可执行运维控制台",
      "topbar.defaultSubtitle": "点击卡片右上角 ⓘ 可看服务说明与专属操作",
      "topbar.searchPlaceholder": "检索服务或指令...",
      "topbar.searchOpsViewPlaceholder": "当前为独立台账视图，请使用下方台账搜索框",
      "topbar.runHealth": "▶ 一键巡检",
      "topbar.refresh": "实时刷新",
      "topbar.refreshTitle": "实时探测服务可达性并刷新状态",
      "topbar.channels": "🔔 通知渠道",
      "topbar.channelsTitle": "管理统一告警通知渠道",
      "topbar.themeLight": "浅色磨砂",
      "topbar.themeDark": "深色极光",
      "topbar.themeTitle": "切换浅色 / 深色主题",
      "topbar.langToggle": "🌐 中文",
      "topbar.langToggleTitle": "当前：简体中文（点击切换为 English）",
      "topbar.langToggleAria": "切换界面语言为 English",
      "topbar.settings": "⚙ 设置",
      "topbar.settingsTitle": "打开门户设置中心",
      "topbar.execChecking": "执行器检测中...",
      "topbar.execOnline": "执行器在线 · {count} 项",
      "topbar.execOnlineTitle": "执行器已连通，运行中任务：{running}",
      "topbar.execError": "执行器异常 ({status})",
      "topbar.execErrorTitle": "执行器返回异常",
      "topbar.execOffline": "执行器不可达",
      "topbar.execOfflineTitle": "请检查门户后端服务与执行器状态",

      // Greetings
      "greeting.lateNight": "夜深了",
      "greeting.morning": "上午好",
      "greeting.noon": "中午好",
      "greeting.afternoon": "下午好",
      "greeting.evening": "晚上好",

      // Hero & Workspace Tabs
      "hero.ariaLabel": "全链路健康状态",
      "hero.loadingSnapshot": "正在读取全链路巡检快照...",
      "hero.probingAll": "正在实时探测全部服务可达性...",
      "nav.workspaceAria": "工作区切换",
      "nav.services": "服务工作台",
      "nav.console": "运维控制台",
      "nav.opsViewsAria": "控制平面视图",
      "nav.allCount": "全部 ({count})",
      "nav.collabCount": "共享服务 ({count})",
      "nav.containers": "容器概览",
      "nav.tasks": "计划任务",
      "nav.incidents": "告警事件",
      "nav.addMonitor": "+ 新增监控",
      "nav.allCommands": "全部指令",

      // Empty state & Cards
      "empty.welcomeTitle": "欢迎使用 Personal Portal",
      "empty.welcomeDesc": "还没有配置任何服务卡片或书签。点击下方快捷入口，几秒即可添加服务卡片、自定义探活监控、主机遥测或运维指令。",
      "empty.addCards": "+ 添加服务与书签",
      "empty.telemetryNotif": "🔔 主机遥测与通知",
      "empty.choosePreset": "🧩 选择场景预设",
      "card.bookmarkBadge": "书签",
      "card.directBadge": "直连",
      "card.customBadge": "自定义",
      "card.probingTitle": "正在实时探活...",
      "card.infoBookmarkTitle": "查看或编辑书签",
      "card.infoServiceTitle": "查看服务说明、监控策略与快捷操作",
      "card.resetOrder": "恢复默认排序",
      "card.resetOrderTitle": "恢复该分组默认卡片顺序",
      "card.resettingOrder": "恢复中...",

      // Terminal Drawer & Dock
      "term.title": "指令执行终端",
      "term.ready": "就绪",
      "term.stopJob": "■ 终止任务",
      "term.copyOut": "复制输出",
      "term.collapse": "收起",
      "term.newOutput": "↓ 新输出",
      "term.waitingOutput": "⏳ 任务已启动，等待脚本输出...",
      "term.noOutput": "(无输出)",
      "term.submitting": "提交中...",
      "term.connecting": "⏳ 正在连接指令执行器并启动任务...",
      "term.loadingHistory": "⏳ 正在加载历史任务输出...",
      "term.running": "执行中...",
      "term.succeeded": "成功 (exit 0)",
      "term.warning": "巡检完成 · 有待处理项",
      "term.timedOut": "超时终止 (exit 124)",
      "term.cancelled": "已手动终止",
      "term.failed": "失败 (exit {code})",
      "term.rejected": "拒绝 ({status})",
      "term.connFailed": "连接失败",
      "term.connLost": "连接中断",
      "dock.stop": "■ 终止",
      "dock.stopTitle": "终止当前任务",
      "dock.expand": "⤢ 展开",
      "dock.expandTitle": "展开执行终端",
      "dock.openTitle": "打开浮动指令执行台",
      "dock.console": "⚡ 执行台",
      "dock.taskFallback": "任务",
      "dock.restore": "❐ 还原",
      "dock.widescreen": "⤢ 宽屏",
      "dock.widescreenTitle": "切换宽屏输出视图",
      "dock.minimize": "— 最小化",
      "dock.minimizeTitle": "最小化到右下角胶囊（后台继续运行）",

      // Charts, Telemetry & Backup 3-2-1
      "charts.sseLive": "实时",
      "charts.sseReconnecting": "重连中",
      "charts.ssePolling": "轮询",
      "charts.sseConnecting": "连接中",
      "charts.sseTitle": "SSE 实时推送通道状态",
      "charts.sampleIntervalAria": "采样频率",
      "charts.windowAria": "波形时间窗",
      "charts.intervalLabel": "每 {sec}s",
      "charts.intervalIdleLabel": "每 {sec}s (节能 {eff}s)",
      "charts.intervalTitle": "主机指标采样频率（当前配置 {sec}s；无浏览器打开时后台自动降频节能）",
      "charts.intervalTitleIdle": "主机指标采样频率（已配置 {sec}s；空闲节能实际 {eff}s，无浏览器打开时后台自动降频）",
      "charts.intervalTitleEff": "主机指标采样频率（已配置 {sec}s，实际 {eff}s；无浏览器打开时后台自动降频节能）",
      "charts.alertsOn": "🔔 告警开",
      "charts.mutedForever": "🔕 永久静音",
      "charts.mutedForeverBanner": "全局告警通知已永久静音（监控探活仍在后台运行）",
      "charts.mutedUntil": "🔕 静音至 {time}",
      "charts.mutedUntilBanner": "全局告警通知静音中，将于 {time} 自动恢复",
      "charts.resumeAlerts": "恢复告警",
      "charts.muteResumeItem": "🔔 恢复告警（开启）",
      "charts.mute30m": "🔕 静音 30 分钟",
      "charts.mute2h": "🔕 静音 2 小时",
      "charts.mute8h": "🔕 静音 8 小时",
      "charts.muteForeverItem": "⛔ 永久静音",
      "charts.hostOnline": "在线",
      "charts.hostStale": "延迟",
      "charts.hostOffline": "探针离线",
      "charts.netTitle": "实时网络吞吐",
      "charts.beszelTitle": "在 Beszel 中查看历史曲线",
      "charts.expandChart": "展开波形 ▾",
      "charts.collapseChart": "收起 ▴",
      "charts.collapsePanel": "收起面板",
      "charts.cpuUsage": "CPU 使用率",
      "charts.memUsage": "内存占用",
      "charts.gpuUtilTemp": "GPU 利用率 / 温度",
      "charts.gpuUtil": "GPU 利用率 (%)",
      "charts.gpuUtilShort": "GPU 利用率",
      "charts.gpuTemp": "GPU 温度 (°C)",
      "charts.gpuTempShort": "GPU 温度",
      "charts.vramUsage": "显存占用",
      "charts.vramShort": "显存",
      "charts.noGpu": "无独显",
      "charts.netThroughput": "网络吞吐",
      "charts.netRx": "下行接收 (↓ RX)",
      "charts.netTx": "上行发送 (↑ TX)",
      "charts.nicLabel": "网卡",
      "charts.nicTitle": "活跃网卡",
      "charts.diskDetails": "磁盘容量明细",
      "charts.diskEmpty": "暂未上报磁盘数据",
      "charts.diskUsed": "已用",
      "charts.diskFree": "可用",
      "charts.diskTotal": "总容量",
      "charts.current": "当前",
      "charts.avg": "均值",
      "charts.peak": "峰值",
      "charts.uptimePrefix": "运行",
      "charts.memPrefix": "内存",
      "charts.sampledSpan": "已采 {span}",
      "charts.localHost": "Local · 本机主机",
      "backup.title": "3-2-1 备份状态",
      "backup.shortTitle": "3-2-1 备份",
      "backup.reading": "读取中",
      "backup.readingDesc": "正在读取备份状态摘要...",
      "backup.notConnected": "未接入",
      "backup.notConnectedDesc": "尚未配置备份状态源，支持 Restic / Borg / rclone 或自定义 JSON 摘要",
      "backup.configure": "⚙ 配置备份接入",
      "backup.editTargets": "⚙ 编辑备份目标",
      "backup.pendingTargets": "待配置目标",
      "backup.noTargetsDesc": "已启用备份状态源，但尚未配置或检测到任何备份目标",
      "backup.unnamedTarget": "未命名目标",
      "backup.localJson": "本地 JSON",
      "backup.httpJson": "HTTP JSON",
      "backup.apiUnavailable": "备份状态接口不可用",
      "backup.readFailed": "读取备份状态失败",
      "backup.allOk": "全部正常",
      "backup.attention": "需关注",
      "backup.summaryLine": "{ok}/{total} 正常 · {src}{upd}",
      "backup.hoursAgo": "{h}h 前",
      "backup.threshold": "阈值 {h}h",
      "backup.updated": "更新 {time}",
      "backup.updatedAt": "更新于 {time}",
      "backup.liveRead": "实时读取",
      "backup.source": "来源：{src} · {upd}",

      // Monitor Drawer & Add Modal
      "mon.stateUp": "在线",
      "mon.statePending": "重试确认中",
      "mon.stateDown": "不可达",
      "mon.statePaused": "已暂停",
      "mon.stateMaintenance": "维护中",
      "mon.stateUnknown": "待探测",
      "mon.badgePending": "重试中",
      "mon.badgeCollabDown": "暂不可达",
      "mon.badgeWaiting": "待检",
      "mon.evDown": "宕机",
      "mon.evRecovery": "恢复",
      "mon.evResend": "周期重发",
      "mon.evAlert": "告警",
      "mon.evSummary": "摘要",
      "mon.evDownShort": "故障",
      "mon.evRecoveryShort": "恢复",
      "mon.evResendShort": "重发",
      "mon.evTest": "测试",
      "mon.probeNow": "⚡ 立即探测",
      "mon.probing": "探测中...",
      "mon.uptime24h": "24h 可用率",
      "mon.uptime24hTitle": "24 小时可用率",
      "mon.avgLatency": "平均延迟",
      "mon.p95Latency": "P95 延迟",
      "mon.hbHeader": "近 60 次心跳与延迟曲线（{state}）",
      "mon.hbSyncTitle": "实时心跳与延迟趋势",
      "mon.hbSyncing": "正在同步监控引擎数据...",
      "mon.noLatencyData": "暂无延迟采样数据",
      "mon.manageChannels": "⚙ 管理通知渠道",
      "mon.channelsHeader": "告警通知渠道",
      "mon.configuredChannels": "已配置渠道（{enabled}/{total} 已启用）",
      "mon.savePolicy": "💾 保存策略",
      "mon.sendTestAlert": "🔔 发送测试通知",
      "mon.sending": "发送中...",
      "mon.recentIncidents": "近期故障事件记录",
      "mon.noRecentIncidents": "近期无故障告警记录",
      "mon.addTitle": "+ 新增自定义监控",
      "mon.addAria": "新增自定义监控",
      "mon.createAndProbe": "创建并开始探测",
      "mon.creating": "创建中...",
      "mon.deleteCustom": "🗑 删除自定义监控",
      "mon.confirmDelete": "再次点击确认删除",
      "mon.channelsBadge": "{count} 个渠道",

      // Settings Center
      "settings.title": "⚙ 门户设置中心",
      "settings.standaloneBadge": " · 独立版",
      "settings.openOnboard": "✨ 引导向导",
      "settings.closeBtn": "✕ 关闭",
      "settings.closeAria": "关闭设置中心",
      "settings.sidebarAria": "设置分类",
      "settings.escHint": "按 Esc 随时关闭",
      "settings.tab.site": "站点与外观",
      "settings.tab.modules": "功能模块与预设",
      "settings.tab.cards": "分组与卡片",
      "settings.tab.integrations": "外部集成与接入",
      "settings.tab.monitor": "遥测与统一通知",
      "settings.tab.backup": "导入导出与分享部署",
      "settings.locale.label": "界面语言 / Language",
      "settings.locale.auto": "跟随浏览器 (Auto)",
      "settings.locale.zhCN": "简体中文 (zh-CN)",
      "settings.locale.enUS": "English (en-US)",
      "settings.site.identityTitle": "站点身份与品牌",
      "settings.site.identityDesc": "定制页面标题、副标题、Logo 与网络标识，修改后实时预览",
      "settings.site.themeTitle": "主题与视觉排版",
      "settings.site.themeDesc": "极光暗色 / 磨砂浅色双主题，自由调节强调色、语言、密度与网格列数",
      "settings.site.saveBtn": "💾 保存站点与外观",
      "settings.site.dirtyHint": "✨ 已开启实时预览，点击右侧保存使修改持久化",
      "settings.site.cleanHint": "所有外观改动均可即时在背景预览",

      // Presets
      "preset.starter.name": "默认门户",
      "preset.starter.badge": "默认",
      "preset.starter.desc": "简洁实用的个人门户起步配置，包含服务分组与书签卡片。",
      "preset.minimal-nav.name": "极简导航",
      "preset.minimal-nav.badge": "轻量",
      "preset.minimal-nav.desc": "纯粹的个人/团队导航首页，仅保留分组、书签、搜索与外观定制，零后台探测负担。",
      "preset.homelab-monitor.name": "Homelab 监控",
      "preset.homelab-monitor.badge": "推荐",
      "preset.homelab-monitor.desc": "导航 + 服务探活 + 自定义 HTTP/TCP 监控 + 主机遥测波形 + 通用告警通知渠道。",
      "preset.full-ops.name": "全功能运维",
      "preset.full-ops.badge": "完整",
      "preset.full-ops.desc": "开启控制平面视图、运维指令终端、备份矩阵、主机遥测与完整多渠道告警。",

      // Channels (9 types)
      "channel.type.webhook": "通用 Webhook",
      "channel.type.feishu": "飞书机器人",
      "channel.type.slack": "Slack Webhook",
      "channel.type.discord": "Discord Webhook",
      "channel.type.telegram": "Telegram Bot",
      "channel.type.ntfy": "ntfy 推送",
      "channel.type.bark": "Bark (iOS)",
      "channel.type.wecom": "企业微信机器人",
      "channel.type.dingtalk": "钉钉机器人",
      "channel.short.webhook": "Webhook",
      "channel.short.feishu": "飞书",
      "channel.short.slack": "Slack",
      "channel.short.discord": "Discord",
      "channel.short.telegram": "Telegram",
      "channel.short.ntfy": "ntfy",
      "channel.short.bark": "Bark",
      "channel.short.wecom": "企微",
      "channel.short.dingtalk": "钉钉",

      // Onboarding
      "onboard.title": "✨ 欢迎使用个人门户 · 快速初始化",
      "onboard.skip": "跳过引导",
      "onboard.step1": "1. 选场景",
      "onboard.step2": "2. 品牌与主题",
      "onboard.step3": "3. 常用书签",
      "onboard.prev": "← 上一步",
      "onboard.next": "下一步 →",
      "onboard.finish": "🎉 完成并进入首页",
      "onboard.applying": "正在应用..."
    },

    "en-US": {
      // Common
      "common.all": "All",
      "common.save": "Save",
      "common.saving": "Saving...",
      "common.cancel": "Cancel",
      "common.close": "Close",
      "common.delete": "Delete",
      "common.edit": "Edit",
      "common.add": "Add",
      "common.refresh": "↻ Refresh",
      "common.retry": "↻ Retry",
      "common.copy": "Copy",
      "common.copied": "Copied",
      "common.revert": "Revert",
      "common.enabled": "Enabled",
      "common.disabled": "Disabled",
      "common.unconfigured": "Unconfigured",
      "common.online": "Online",
      "common.offline": "Offline",
      "common.unknown": "Unknown",
      "common.loading": "Loading...",
      "common.collecting": "Collecting",
      "common.collectingEllipsis": "Collecting...",
      "common.notReported": "No Data",
      "common.networkError": "Network error",
      "common.running": "Running",
      "common.ready": "Ready",
      "common.normal": "Healthy",
      "common.warn": "High",
      "common.alert": "Alert",
      "common.stale": "Stale",
      "common.error": "Error",
      "common.missing": "Missing",
      "common.justNow": "Just now",
      "common.inProgress": "Ongoing",
      "common.notRecorded": "Not recorded",

      // Topbar & Navigation
      "topbar.subtitle": "Self-hosted navigation · Live probes · Ops console",
      "topbar.defaultSubtitle": "Click ⓘ on any card for service details & actions",
      "topbar.searchPlaceholder": "Search services or commands...",
      "topbar.searchOpsViewPlaceholder": "Use the view filter below for this table",
      "topbar.runHealth": "▶ Health Check",
      "topbar.refresh": "Refresh",
      "topbar.refreshTitle": "Probe service reachability and refresh status",
      "topbar.channels": "🔔 Channels",
      "topbar.channelsTitle": "Manage alert notification channels",
      "topbar.themeLight": "Light Frosted",
      "topbar.themeDark": "Dark Aurora",
      "topbar.themeTitle": "Toggle light / dark theme",
      "topbar.langToggle": "🌐 EN",
      "topbar.langToggleTitle": "Current: English (Click to switch to 简体中文)",
      "topbar.langToggleAria": "Switch interface language to Simplified Chinese",
      "topbar.settings": "⚙ Settings",
      "topbar.settingsTitle": "Open Portal Settings Center",
      "topbar.execChecking": "Checking executor...",
      "topbar.execOnline": "Executor Online · {count}",
      "topbar.execOnlineTitle": "Executor connected, running jobs: {running}",
      "topbar.execError": "Executor Error ({status})",
      "topbar.execErrorTitle": "Executor returned an error",
      "topbar.execOffline": "Executor Offline",
      "topbar.execOfflineTitle": "Please check the portal backend and executor status",

      // Greetings
      "greeting.lateNight": "Late Night",
      "greeting.morning": "Good Morning",
      "greeting.noon": "Good Noon",
      "greeting.afternoon": "Good Afternoon",
      "greeting.evening": "Good Evening",

      // Hero & Workspace Tabs
      "hero.ariaLabel": "End-to-end health status",
      "hero.loadingSnapshot": "Loading health snapshot...",
      "hero.probingAll": "Probing service reachability...",
      "nav.workspaceAria": "Workspace switcher",
      "nav.services": "Services",
      "nav.console": "Ops Console",
      "nav.opsViewsAria": "Control plane views",
      "nav.allCount": "All ({count})",
      "nav.collabCount": "Shared ({count})",
      "nav.containers": "Containers",
      "nav.tasks": "Scheduled Tasks",
      "nav.incidents": "Incidents",
      "nav.addMonitor": "+ Add Monitor",
      "nav.allCommands": "All Commands",

      // Empty state & Cards
      "empty.welcomeTitle": "Welcome to Personal Portal",
      "empty.welcomeDesc": "No service cards or bookmarks configured yet. Use the quick actions below to add cards, custom probes, host telemetry, or ops commands in seconds.",
      "empty.addCards": "+ Add Services & Bookmarks",
      "empty.telemetryNotif": "🔔 Telemetry & Channels",
      "empty.choosePreset": "🧩 Choose Preset",
      "card.bookmarkBadge": "Bookmark",
      "card.directBadge": "Direct",
      "card.customBadge": "Custom",
      "card.probingTitle": "Probing live status...",
      "card.infoBookmarkTitle": "View or edit bookmark",
      "card.infoServiceTitle": "View service details, monitor policy & quick actions",
      "card.resetOrder": "Reset Order",
      "card.resetOrderTitle": "Restore default card order for this group",
      "card.resettingOrder": "Resetting...",

      // Terminal Drawer & Dock
      "term.title": "Command Runner",
      "term.ready": "Ready",
      "term.stopJob": "■ Stop Job",
      "term.copyOut": "Copy Output",
      "term.collapse": "Collapse",
      "term.newOutput": "↓ New Output",
      "term.waitingOutput": "⏳ Job started, waiting for output...",
      "term.noOutput": "(no output)",
      "term.submitting": "Submitting...",
      "term.connecting": "⏳ Connecting to command runner...",
      "term.loadingHistory": "⏳ Loading job output history...",
      "term.running": "Running...",
      "term.succeeded": "Succeeded (exit 0)",
      "term.warning": "Check Done · Warnings",
      "term.timedOut": "Timed Out (exit 124)",
      "term.cancelled": "Cancelled",
      "term.failed": "Failed (exit {code})",
      "term.rejected": "Rejected ({status})",
      "term.connFailed": "Connection Failed",
      "term.connLost": "Disconnected",
      "dock.stop": "■ Stop",
      "dock.stopTitle": "Stop running job",
      "dock.expand": "⤢ Expand",
      "dock.expandTitle": "Expand command terminal",
      "dock.openTitle": "Open floating command runner",
      "dock.console": "⚡ Runner",
      "dock.taskFallback": "Job",
      "dock.restore": "❐ Restore",
      "dock.widescreen": "⤢ Wide",
      "dock.widescreenTitle": "Toggle widescreen output",
      "dock.minimize": "— Minimize",
      "dock.minimizeTitle": "Minimize to corner dock (keeps running in background)",

      // Charts, Telemetry & Backup 3-2-1
      "charts.sseLive": "Live",
      "charts.sseReconnecting": "Reconnecting",
      "charts.ssePolling": "Polling",
      "charts.sseConnecting": "Connecting",
      "charts.sseTitle": "SSE live stream status",
      "charts.sampleIntervalAria": "Sampling interval",
      "charts.windowAria": "Chart time window",
      "charts.intervalLabel": "Every {sec}s",
      "charts.intervalIdleLabel": "Every {sec}s (Idle {eff}s)",
      "charts.intervalTitle": "Host telemetry sampling interval (configured {sec}s; auto-throttles when idle)",
      "charts.intervalTitleIdle": "Host telemetry sampling interval (configured {sec}s; idle power-save active at {eff}s)",
      "charts.intervalTitleEff": "Host telemetry sampling interval (configured {sec}s, effective {eff}s)",
      "charts.alertsOn": "🔔 Alerts On",
      "charts.mutedForever": "🔕 Muted Forever",
      "charts.mutedForeverBanner": "Global alert notifications are muted indefinitely (probes continue in background)",
      "charts.mutedUntil": "🔕 Muted until {time}",
      "charts.mutedUntilBanner": "Global alert notifications muted; auto-resumes at {time}",
      "charts.resumeAlerts": "Resume Alerts",
      "charts.muteResumeItem": "🔔 Resume Alerts (On)",
      "charts.mute30m": "🔕 Mute 30 min",
      "charts.mute2h": "🔕 Mute 2 hours",
      "charts.mute8h": "🔕 Mute 8 hours",
      "charts.muteForeverItem": "⛔ Mute Indefinitely",
      "charts.hostOnline": "Online",
      "charts.hostStale": "Stale",
      "charts.hostOffline": "Offline",
      "charts.netTitle": "Live network throughput",
      "charts.beszelTitle": "View historical charts in Beszel",
      "charts.expandChart": "Expand Charts ▾",
      "charts.collapseChart": "Collapse ▴",
      "charts.collapsePanel": "Collapse Panel",
      "charts.cpuUsage": "CPU Usage",
      "charts.memUsage": "Memory Usage",
      "charts.gpuUtilTemp": "GPU Utilization / Temp",
      "charts.gpuUtil": "GPU Util (%)",
      "charts.gpuUtilShort": "GPU Util",
      "charts.gpuTemp": "GPU Temp (°C)",
      "charts.gpuTempShort": "GPU Temp",
      "charts.vramUsage": "VRAM Usage",
      "charts.vramShort": "VRAM",
      "charts.noGpu": "No dGPU",
      "charts.netThroughput": "Network Throughput",
      "charts.netRx": "Download (↓ RX)",
      "charts.netTx": "Upload (↑ TX)",
      "charts.nicLabel": "NIC",
      "charts.nicTitle": "Active network interfaces",
      "charts.diskDetails": "Disk Storage Details",
      "charts.diskEmpty": "No disk data reported yet",
      "charts.diskUsed": "Used",
      "charts.diskFree": "Free",
      "charts.diskTotal": "Total",
      "charts.current": "Cur",
      "charts.avg": "Avg",
      "charts.peak": "Peak",
      "charts.uptimePrefix": "Up",
      "charts.memPrefix": "RAM",
      "charts.sampledSpan": "{span} sampled",
      "charts.localHost": "Local Host",
      "backup.title": "3-2-1 Backup Status",
      "backup.shortTitle": "3-2-1 Backup",
      "backup.reading": "Loading",
      "backup.readingDesc": "Reading backup status summary...",
      "backup.notConnected": "Not Connected",
      "backup.notConnectedDesc": "No backup source configured yet. Supports Restic, Borg, rclone, or custom JSON summary.",
      "backup.configure": "⚙ Configure Backup",
      "backup.editTargets": "⚙ Edit Backup Targets",
      "backup.pendingTargets": "No Targets",
      "backup.noTargetsDesc": "Backup source enabled, but no backup targets have been configured or detected yet.",
      "backup.unnamedTarget": "Unnamed Target",
      "backup.localJson": "Local JSON",
      "backup.httpJson": "HTTP JSON",
      "backup.apiUnavailable": "Backup status API unavailable",
      "backup.readFailed": "Failed to read backup status",
      "backup.allOk": "All Healthy",
      "backup.attention": "Attention",
      "backup.summaryLine": "{ok}/{total} healthy · {src}{upd}",
      "backup.hoursAgo": "{h}h ago",
      "backup.threshold": "Max {h}h",
      "backup.updated": "Updated {time}",
      "backup.updatedAt": "Updated {time}",
      "backup.liveRead": "Live",
      "backup.source": "Source: {src} · {upd}",

      // Monitor Drawer & Add Modal
      "mon.stateUp": "Online",
      "mon.statePending": "Retrying",
      "mon.stateDown": "Unreachable",
      "mon.statePaused": "Paused",
      "mon.stateMaintenance": "Maintenance",
      "mon.stateUnknown": "Pending",
      "mon.badgePending": "Retrying",
      "mon.badgeCollabDown": "Unreachable",
      "mon.badgeWaiting": "Pending",
      "mon.evDown": "Down",
      "mon.evRecovery": "Recovery",
      "mon.evResend": "Resend",
      "mon.evAlert": "Alert",
      "mon.evSummary": "Summary",
      "mon.evDownShort": "Down",
      "mon.evRecoveryShort": "Recovery",
      "mon.evResendShort": "Resend",
      "mon.evTest": "Test",
      "mon.probeNow": "⚡ Probe Now",
      "mon.probing": "Probing...",
      "mon.uptime24h": "24h Uptime",
      "mon.uptime24hTitle": "24-hour uptime",
      "mon.avgLatency": "Avg Latency",
      "mon.p95Latency": "P95 Latency",
      "mon.hbHeader": "Last 60 Heartbeats & Latency ({state})",
      "mon.hbSyncTitle": "Live Heartbeat & Latency Trend",
      "mon.hbSyncing": "Syncing monitor engine data...",
      "mon.noLatencyData": "No latency samples yet",
      "mon.manageChannels": "⚙ Manage Channels",
      "mon.channelsHeader": "Alert Notification Channels",
      "mon.configuredChannels": "Configured Channels ({enabled}/{total} enabled)",
      "mon.savePolicy": "💾 Save Policy",
      "mon.sendTestAlert": "🔔 Send Test Alert",
      "mon.sending": "Sending...",
      "mon.recentIncidents": "Recent Incident History",
      "mon.noRecentIncidents": "No recent incidents recorded",
      "mon.addTitle": "+ Add Custom Monitor",
      "mon.addAria": "Add Custom Monitor",
      "mon.createAndProbe": "Create & Start Probing",
      "mon.creating": "Creating...",
      "mon.deleteCustom": "🗑 Delete Custom Monitor",
      "mon.confirmDelete": "Click again to confirm",
      "mon.channelsBadge": "{count} active",

      // Settings Center
      "settings.title": "⚙ Portal Settings Center",
      "settings.standaloneBadge": " · Standalone",
      "settings.openOnboard": "✨ Setup Wizard",
      "settings.closeBtn": "✕ Close",
      "settings.closeAria": "Close Settings Center",
      "settings.sidebarAria": "Settings sections",
      "settings.escHint": "Press Esc to close",
      "settings.tab.site": "Site & Appearance",
      "settings.tab.modules": "Modules & Presets",
      "settings.tab.cards": "Groups & Cards",
      "settings.tab.integrations": "Integrations",
      "settings.tab.monitor": "Telemetry & Alerts",
      "settings.tab.backup": "Import / Export & Deploy",
      "settings.locale.label": "Interface Language / 语言",
      "settings.locale.auto": "Follow Browser (Auto)",
      "settings.locale.zhCN": "简体中文 (zh-CN)",
      "settings.locale.enUS": "English (en-US)",
      "settings.site.identityTitle": "Site Identity & Branding",
      "settings.site.identityDesc": "Customize title, subtitle, logo, and network badge with live preview",
      "settings.site.themeTitle": "Theme, Language & Layout",
      "settings.site.themeDesc": "Aurora Dark / Frosted Light themes, accent color, language, density, and grid columns",
      "settings.site.saveBtn": "💾 Save Site & Appearance",
      "settings.site.dirtyHint": "✨ Live preview active — click Save on the right to persist",
      "settings.site.cleanHint": "All visual changes preview live in the background",

      // Presets
      "preset.starter.name": "Starter Portal",
      "preset.starter.badge": "Default",
      "preset.starter.desc": "Clean starter layout with service groups and bookmark cards.",
      "preset.minimal-nav.name": "Minimal Navigation",
      "preset.minimal-nav.badge": "Light",
      "preset.minimal-nav.desc": "Pure personal/team dashboard with groups, bookmarks, search, and theming — zero background probing.",
      "preset.homelab-monitor.name": "Homelab Monitor",
      "preset.homelab-monitor.badge": "Recommended",
      "preset.homelab-monitor.desc": "Dashboard + live probes + custom HTTP/TCP monitors + host telemetry charts + alert channels.",
      "preset.full-ops.name": "Full Ops Suite",
      "preset.full-ops.badge": "Complete",
      "preset.full-ops.desc": "Enables control plane views, ops command runner, backup matrix, telemetry, and multi-channel alerts.",

      // Channels (9 types)
      "channel.type.webhook": "Generic Webhook",
      "channel.type.feishu": "Feishu / Lark Bot",
      "channel.type.slack": "Slack Webhook",
      "channel.type.discord": "Discord Webhook",
      "channel.type.telegram": "Telegram Bot",
      "channel.type.ntfy": "ntfy Push",
      "channel.type.bark": "Bark (iOS)",
      "channel.type.wecom": "WeCom Bot",
      "channel.type.dingtalk": "DingTalk Bot",
      "channel.short.webhook": "Webhook",
      "channel.short.feishu": "Feishu",
      "channel.short.slack": "Slack",
      "channel.short.discord": "Discord",
      "channel.short.telegram": "Telegram",
      "channel.short.ntfy": "ntfy",
      "channel.short.bark": "Bark",
      "channel.short.wecom": "WeCom",
      "channel.short.dingtalk": "DingTalk",

      // Onboarding
      "onboard.title": "✨ Welcome to Personal Portal · Quick Setup",
      "onboard.skip": "Skip Wizard",
      "onboard.step1": "1. Choose Preset",
      "onboard.step2": "2. Brand & Theme",
      "onboard.step3": "3. Quick Bookmarks",
      "onboard.prev": "← Back",
      "onboard.next": "Next →",
      "onboard.finish": "🎉 Finish & Launch",
      "onboard.applying": "Applying..."
    }
  };

  // Starter default Chinese text -> graceful English display without mutating user-saved config
  const DEFAULT_TEXT_EN_MAP = {
    "服务": "Services",
    "家庭实验室": "Homelab",
    "书签": "Bookmarks",
    "共享服务": "Shared Services",
    "个人自托管导航与服务状态总览": "Self-hosted navigation & service observability dashboard",
    "我的服务与书签": "My services & bookmarks",
    "点击卡片右上角 ⓘ 可看服务说明与专属操作": "Click ⓘ on any card for service details & actions",
    "自托管个人导航 · 实时探活 · 可执行运维控制台": "Self-hosted navigation · Live probes · Ops console",
    "示例站点": "Example site",
    "Web 文档": "Web docs",
    "自定义快捷书签卡片": "Custom shortcut bookmark card",
    "自定义快捷书签": "Custom shortcut bookmark",
    "系统维护": "System Maintenance",
    "容器与服务": "Containers & Services",
    "常用脚本": "Quick Scripts",
    "Local · 本机主机": "Local Host"
  };

  function normalizeMode(raw) {
    if (raw === "auto" || raw === "zh-CN" || raw === "en-US") return raw;
    if (typeof raw === "string") {
      const s = raw.trim().toLowerCase();
      if (s === "auto") return "auto";
      if (s === "en" || s.indexOf("en-") === 0) return "en-US";
      if (s === "zh" || s.indexOf("zh-") === 0) return "zh-CN";
    }
    return "auto";
  }

  function detectBrowserLocale() {
    try {
      if (typeof navigator !== "undefined" && navigator) {
        const raw = navigator.language || (Array.isArray(navigator.languages) && navigator.languages[0]) || "";
        if (typeof raw === "string" && /^en\b/i.test(raw.trim())) return "en-US";
      }
    } catch (_) {}
    return "zh-CN";
  }

  function readStoredMode() {
    try {
      if (typeof localStorage !== "undefined" && localStorage) {
        const v = localStorage.getItem(STORAGE_KEY);
        if (v && VALID_MODES.indexOf(v) >= 0) return v;
      }
    } catch (_) {}
    return null;
  }

  function writeStoredMode(val) {
    try {
      if (typeof localStorage !== "undefined" && localStorage) {
        localStorage.setItem(STORAGE_KEY, val);
      }
    } catch (_) {}
  }

  function readConfigLocale() {
    try {
      if (typeof window !== "undefined" && window.PortalConfig && typeof window.PortalConfig.get === "function") {
        const cfg = window.PortalConfig.get();
        if (cfg && cfg.site && typeof cfg.site.locale === "string") {
          return normalizeMode(cfg.site.locale);
        }
      }
    } catch (_) {}
    return null;
  }

  function resolveLocaleFromPriority(cfgLocale, storedMode) {
    if (cfgLocale === "zh-CN" || cfgLocale === "en-US") return cfgLocale;
    if (storedMode === "zh-CN" || storedMode === "en-US") return storedMode;
    return detectBrowserLocale();
  }

  const listeners = new Set();
  let currentMode = "auto";
  let currentLocale = "zh-CN";
  let lastConfigLocale = null;
  let userExplicitOverride = false;
  let toggleBound = false;

  function initState() {
    const cfgLoc = readConfigLocale();
    const stored = readStoredMode();
    if (cfgLoc === "zh-CN" || cfgLoc === "en-US") {
      currentMode = cfgLoc;
      currentLocale = cfgLoc;
      lastConfigLocale = cfgLoc;
    } else if (stored === "zh-CN" || stored === "en-US") {
      currentMode = stored;
      currentLocale = stored;
    } else {
      currentMode = "auto";
      currentLocale = detectBrowserLocale();
    }
    syncHtmlLang();
  }

  function syncHtmlLang() {
    try {
      if (typeof document !== "undefined" && document.documentElement) {
        document.documentElement.lang = currentLocale;
        if (typeof document.documentElement.setAttribute === "function") {
          document.documentElement.setAttribute("lang", currentLocale);
        }
      }
    } catch (_) {}
  }

  function interpolate(str, vars) {
    if (!vars || typeof vars !== "object") return String(str);
    return String(str).replace(/\{([a-zA-Z0-9_.-]+)\}/g, function (match, name) {
      if (Object.prototype.hasOwnProperty.call(vars, name) && vars[name] !== undefined && vars[name] !== null) {
        return String(vars[name]);
      }
      return match;
    });
  }

  function t(key, vars, fallback) {
    try {
      const k = String(key == null ? "" : key);
      const table = DICT[currentLocale] || DICT["zh-CN"];
      const fallbackTable = DICT["zh-CN"];
      let raw;
      if (table && Object.prototype.hasOwnProperty.call(table, k)) {
        raw = table[k];
      } else if (fallbackTable && Object.prototype.hasOwnProperty.call(fallbackTable, k)) {
        raw = fallbackTable[k];
      } else {
        raw = fallback !== undefined && fallback !== null ? String(fallback) : k;
      }
      return interpolate(raw, vars);
    } catch (_) {
      return fallback !== undefined && fallback !== null ? String(fallback) : String(key == null ? "" : key);
    }
  }

  function tx(zhText, enText, vars) {
    try {
      const tpl = currentLocale === "en-US" ? (enText != null ? enText : zhText) : zhText;
      return interpolate(tpl == null ? "" : tpl, vars);
    } catch (_) {
      return String(zhText == null ? "" : zhText);
    }
  }

  function getLocale() {
    return currentLocale;
  }

  function getMode() {
    return currentMode;
  }

  function isEn() {
    return currentLocale === "en-US";
  }

  function localizeDefaultText(text) {
    if (typeof text !== "string" || !text) return text;
    if (currentLocale !== "en-US") return text;
    const trimmed = text.trim();
    if (Object.prototype.hasOwnProperty.call(DEFAULT_TEXT_EN_MAP, trimmed)) {
      return DEFAULT_TEXT_EN_MAP[trimmed];
    }
    return text;
  }

  function updateLangToggleButton(root) {
    try {
      const scope = root || (typeof document !== "undefined" ? document : null);
      if (!scope) return;
      const btn = typeof scope.getElementById === "function"
        ? scope.getElementById("btn-lang-toggle")
        : (typeof scope.querySelector === "function" ? scope.querySelector("#btn-lang-toggle") : null);
      if (!btn) return;
      btn.textContent = t("topbar.langToggle");
      const titleText = t("topbar.langToggleTitle");
      const ariaText = t("topbar.langToggleAria");
      if (typeof btn.setAttribute === "function") {
        btn.setAttribute("title", titleText);
        btn.setAttribute("aria-label", ariaText);
        btn.setAttribute("data-locale", currentLocale);
      }
      btn.title = titleText;
    } catch (_) {}
  }

  function applyDom(root) {
    try {
      const scope = root || (typeof document !== "undefined" ? document : null);
      if (!scope || typeof scope.querySelectorAll !== "function") return;
      syncHtmlLang();
      const textEls = scope.querySelectorAll("[data-i18n]");
      for (let i = 0; i < textEls.length; i++) {
        const el = textEls[i];
        const key = el.getAttribute("data-i18n");
        if (key) el.textContent = t(key);
      }
      const phEls = scope.querySelectorAll("[data-i18n-placeholder]");
      for (let i = 0; i < phEls.length; i++) {
        const el = phEls[i];
        const key = el.getAttribute("data-i18n-placeholder");
        if (key) {
          const val = t(key);
          el.setAttribute("placeholder", val);
          el.placeholder = val;
        }
      }
      const titleEls = scope.querySelectorAll("[data-i18n-title]");
      for (let i = 0; i < titleEls.length; i++) {
        const el = titleEls[i];
        const key = el.getAttribute("data-i18n-title");
        if (key) {
          const val = t(key);
          el.setAttribute("title", val);
          el.title = val;
        }
      }
      const ariaEls = scope.querySelectorAll("[data-i18n-aria-label]");
      for (let i = 0; i < ariaEls.length; i++) {
        const el = ariaEls[i];
        const key = el.getAttribute("data-i18n-aria-label");
        if (key) {
          el.setAttribute("aria-label", t(key));
        }
      }
      updateLangToggleButton(scope);
    } catch (_) {}
  }

  function notify() {
    listeners.forEach(function (fn) {
      try {
        fn(currentLocale, currentMode);
      } catch (_) {}
    });
  }

  function setLocale(modeOrLocale, opts) {
    const options = opts && typeof opts === "object" ? opts : {};
    const nextMode = normalizeMode(modeOrLocale);
    const nextLocale = nextMode === "auto" ? detectBrowserLocale() : nextMode;
    const changed = nextMode !== currentMode || nextLocale !== currentLocale;
    currentMode = nextMode;
    currentLocale = nextLocale;
    if (options.fromConfig !== true) {
      userExplicitOverride = true;
      writeStoredMode(nextMode);
    }
    syncHtmlLang();
    applyDom();
    if (changed || options.forceNotify) {
      notify();
    }
    if (options.persist !== false && options.fromConfig !== true) {
      try {
        if (typeof window !== "undefined" && window.PortalConfig && typeof window.PortalConfig.patch === "function") {
          const p = window.PortalConfig.patch({ site: { locale: nextMode } });
          if (p && typeof p.then === "function") {
            p.then(function () {
              lastConfigLocale = nextMode;
            }, function () { /* silently ignore backend persistence errors */ });
          }
        }
      } catch (_) {}
    }
    return currentLocale;
  }

  function syncFromConfig(configLocale) {
    if (configLocale === undefined || configLocale === null) return currentLocale;
    const cfgMode = normalizeMode(configLocale);
    // Preserve local toggle if backend config has not changed since last sync
    if (userExplicitOverride && lastConfigLocale !== null && cfgMode === lastConfigLocale) {
      return currentLocale;
    }
    lastConfigLocale = cfgMode;
    userExplicitOverride = false;
    const stored = readStoredMode();
    const nextLocale = resolveLocaleFromPriority(cfgMode, stored);
    const changed = cfgMode !== currentMode || nextLocale !== currentLocale;
    currentMode = cfgMode;
    currentLocale = nextLocale;
    syncHtmlLang();
    if (changed) {
      applyDom();
      notify();
    } else {
      updateLangToggleButton();
    }
    return currentLocale;
  }

  function toggleLocale() {
    const next = currentLocale === "en-US" ? "zh-CN" : "en-US";
    return setLocale(next, { persist: true });
  }

  function subscribe(fn) {
    if (typeof fn !== "function") return function () {};
    listeners.add(fn);
    return function unsubscribe() {
      listeners.delete(fn);
    };
  }

  function bindToggleButton() {
    if (toggleBound) return;
    try {
      if (typeof document === "undefined") return;
      const btn = document.getElementById("btn-lang-toggle");
      if (!btn || typeof btn.addEventListener !== "function") return;
      toggleBound = true;
      btn.addEventListener("click", function (ev) {
        if (ev && typeof ev.preventDefault === "function") ev.preventDefault();
        toggleLocale();
      });
    } catch (_) {}
  }

  function onDomReady() {
    bindToggleButton();
    applyDom();
  }

  initState();

  const api = {
    t: t,
    tx: tx,
    getLocale: getLocale,
    getMode: getMode,
    isEn: isEn,
    setLocale: setLocale,
    syncFromConfig: syncFromConfig,
    toggleLocale: toggleLocale,
    applyDom: applyDom,
    subscribe: subscribe,
    localizeDefaultText: localizeDefaultText,
    DICT: DICT
  };

  if (typeof window !== "undefined") {
    window.PortalI18n = api;
  }

  if (typeof document !== "undefined") {
    if (document.readyState === "loading" && typeof document.addEventListener === "function") {
      document.addEventListener("DOMContentLoaded", onDomReady);
    } else {
      onDomReady();
    }
  }
})();

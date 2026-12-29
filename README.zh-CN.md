<div align="center">

[English](./README.md) | **简体中文**

<!-- Hero Banner (16:9 Dark Aurora) -->
<img src="./docs/hero-banner.jpg" alt="Personal Portal Banner" width="100%" />

# 🧭 Personal Portal

**零依赖、零耦合、全可视化自托管导航与 Homelab 运维门户**

纯 **Node.js 22 原生能力** 驱动 · 零 `npm install` · 零外部数据库 · 原生 **EN / 中文** 双语切换 · 单 JSON 目录即刻启停、脱敏分享与跨机迁移

[![Node.js](https://img.shields.io/badge/Node.js-%3E%3D22-339933?style=flat-square&logo=node.js&logoColor=white)](#quick-start) [![Zero Dependencies](https://img.shields.io/badge/Dependencies-0%20npm%20packages-0EA5E9?style=flat-square)](#architecture) [![Docker Alpine](https://img.shields.io/badge/Docker-node%3A22--alpine%20%C2%B7%20192m-2496ED?style=flat-square&logo=docker&logoColor=white)](#quick-start) [![i18n](https://img.shields.io/badge/i18n-EN%20%2F%20%E4%B8%AD%E6%96%87-EC4899?style=flat-square)](#i18n) [![Alert Channels](https://img.shields.io/badge/Alert%20Channels-9%20Built--in-F97316?style=flat-square)](#notifications) [![Auth Modes](https://img.shields.io/badge/Auth%20Modes-4%20Strategies-8B5CF6?style=flat-square)](#auth-proxy) [![Real-Time](https://img.shields.io/badge/Real--Time-SSE%20Push-10B981?style=flat-square)](#architecture) [![License: MITNC-1.0](https://img.shields.io/badge/License-MITNC--1.0-f59e0b?style=flat-square)](./LICENSE)

[🚀 30 秒启动](#quick-start) · [🌐 中英双语](#i18n) · [✨ 核心亮点](#highlights) · [🔌 按需集成](#integrations) · [🔔 按卡告警](#notifications) · [⚡ 运维台与遥测](#ops-telemetry) · [🔐 鉴权与反代](#auth-proxy) · [📦 配置与 API](#config-api) · [🧩 插件开发](#extensions) · [📄 开源协议](#license)

</div>

---

## 💡 为什么做 Personal Portal？

大多数自托管仪表盘要么**必须手改 YAML 并重启容器**，要么**强绑定特定监控栈/数据库**，换一台机器或分享给朋友几乎等于推倒重来。Personal Portal 从底层坚持 **「零个人基建假设」** —— 核心仅依赖 Node.js 22 内置模块，所有外部工具默认关闭、按需插拔，原生内置 **中英双语实时切换**，全部配置在浏览器可视化完成并通过 SSE 秒级同步。

| 维度 | 传统 YAML / 硬编码仪表盘 | 🧭 Personal Portal |
| :--- | :--- | :--- |
| **依赖与体积** | 依赖数百个 npm 包或独立 SQLite / Redis / Postgres | **纯 Node.js >= 22 内置模块**，零 `npm install`，`node:22-alpine` 镜像默认内存限额 **`192m`** |
| **日常维护** | 改个图标、加个书签要 SSH 上机改配置文件并重启 | **6 大居中弹窗化 `⚙ 设置中心`**，全部编辑在页面内实时生效，SSE 自动同步至所有标签页 |
| **中英双语体验** | 界面语言硬编码或需重新编译前端语言包 | **内置 EN / 中文双语 i18n**：顶栏一键 **`🌐 中/EN`** 实时切换、自动检测浏览器语言并持久化 `site.locale` |
| **外部栈耦合** | 没装 Docker / Beszel / Tailscale 就满屏报错或残缺 | **零外部前提**：核心自带探活、本机/SSH 遥测与统一通知；5 项外部集成全部默认关闭、按需接入 |
| **告警粒度** | 只能全局轰炸或逐个外部监控工具分开配 Webhook | **9 种通知渠道统一托管**，支持全局 `*` 模式与**按每张服务卡片独立勾选 `故障 / 恢复 / 重发`** |
| **排障与运维** | 导航页只看不能动，排查还得另开终端或脚本工具 | 内置**可编辑运维指令控制台**（HTTP Webhook + 受控流式 Shell + 浮动执行 Dock + `⭐ 高频快捷`） |
| **分享与迁移** | 密钥与配置混写在一起，分享模板前要手动删敏感信息 | 密钥隔离于 `channels.json`，**默认脱敏导出** + **Dry-Run 预览** + **失败逆序回滚的原子导入** |

---

<a id="quick-start"></a>

## 🚀 30 秒极速启动

克隆仓库后，任选 **原生 Node.js** 或 **Docker Compose** 方式一键启动。

```bash
git clone https://github.com/hcy0317/personal-portal.git && cd personal-portal
```

### 方式 A：原生 Node.js 22 直接运行（零安装）

要求本机已安装 **Node.js >= 22.0.0**。默认监听 `127.0.0.1:8080`，运行档位 `starter`，无需预先安装任何依赖（支持 `node server.mjs`、`npm start` 与 `npm test`）。

**Linux / macOS：**

```bash
mkdir -p ./data

# 可选：复制一份通用 Homelab 示例配置（不复制则会弹出首次 3 步引导向导）
cp portal.config.example.json ./data/portal-config.json

# 快速启动（默认 127.0.0.1:8080，或使用 npm start）
PORTAL_HOST=127.0.0.1 PORTAL_PORT=8080 PORTAL_DATA_DIR=./data PORTAL_PROFILE=starter PORTAL_AUTH_MODE=none node server.mjs
```

**Windows PowerShell：**

```powershell
New-Item -ItemType Directory -Force ./data | Out-Null

# 可选：预置通用 Homelab 示例配置
Copy-Item portal.config.example.json ./data/portal-config.json

$env:PORTAL_HOST = "127.0.0.1"
$env:PORTAL_PORT = "8080"
$env:PORTAL_DATA_DIR = "./data"
$env:PORTAL_PROFILE = "starter"
$env:PORTAL_AUTH_MODE = "none"
node server.mjs
```

### 方式 B：Docker Compose 一键运行（推荐）

镜像基于 `node:22-alpine` 并以非 root `node`（`1000:1000`）用户运行，默认仅绑定宿主机回环 **`127.0.0.1:8080`**，数据持久化至命名卷 **`portal_data:/data`**，默认内存上限 **`192m`**。

```bash
# 1. 按需复制环境变量模板（首次体验可直接跳过，使用默认安全配置）
cp .env.example .env

# 2. 构建并后台启动
docker compose up -d --build

# 3. 验证服务状态与健康检查
docker compose ps
curl -fsS http://127.0.0.1:8080/api/actions/health
```

> **💡 数据持久化与 Bind Mount 说明**：
> - `compose.yml` 默认挂载命名卷 `portal_data:/data`，在 Linux 上自动继承 `node (1000:1000)` 权限，零权限报错。
> - 如需改为宿主机目录 `./data`（方便直接预置配置或编写前端插件），请先执行 `mkdir -p ./data && chown -R 1000:1000 ./data`，再将 `compose.yml` 中的 `portal_data:/data` 切换为 `./data:/data`。
> - 若需局域网直连或跨机反代接入，请在 `.env` 中设置 `PORTAL_BIND_IP=0.0.0.0` 并务必启用 `PORTAL_AUTH_MODE=header` 或 `tailscale`。

### ✨ 首次 3 步引导向导（Onboarding）

以空白数据目录首次打开 `http://127.0.0.1:8080` 时，自动弹出零门槛 3 步初始化向导：

1. **选择场景预设**：在 `minimal-nav`（极简导航）/ `homelab-monitor`（家庭实验室监控）/ `full-ops`（完整运维）中一键选型；
2. **定制站点品牌与语言**：填写站点名称、副标题、Emoji / Logo、主题强调色与界面语言（`auto` / `zh-CN` / `en-US`），动态同步 PWA Manifest；
3. **添加首批书签**：点选常见自托管服务或填入自定义网址，保存即刻进入门户主页。

---

<a id="i18n"></a>

## 🌐 原生中英双语 i18n（EN / 中文）

内置**零依赖前端国际化运行时**（`site/portal-i18n.js`），完整覆盖服务导航卡片、Hero 状态条、遥测波形图、运维控制台、浮动执行 Dock、首次引导向导与 6 大设置中心标签页：

- **顶部一键 `🌐 中/EN` 实时切换**：点击顶栏语言切换按钮即可在英文与简体中文间无刷新即时切换，所有界面文案、提示、弹窗与状态标签秒级重绘，不丢失当前页面状态；
- **自动检测浏览器语言**：默认配置为 `site.locale: "auto"`，首次访问时自动依据 `navigator.language` 匹配中文或英文界面，开箱即契合全球自托管用户习惯；
- **`site.locale` 持久化与多端同步**：支持在 `portal-config.json` 中持久化 `"auto"` / `"zh-CN"` / `"en-US"`（可通过顶栏按钮或 `⚙ 设置中心 -> 🎨 站点与外观` 修改），通过 SSE 实时同步到所有已打开的浏览器标签页，并动态同步至 `/manifest.webmanifest` 的 `lang` 字段。

---

<a id="architecture"></a>

## 🏗️ 架构全景

```mermaid
flowchart LR
  Browser["浏览器 / PWA 客户端<br/>(原生 ES Modules · 中英实时切换)"] <-->|HTTP + SSE 实时推送| Server["server.mjs<br/>(Node.js >= 22 · 零 npm 依赖)"]
  Server --> Router["action-runner.mjs<br/>API 路由 · 受控运维执行 · 守卫"]
  Server --> Monitor["monitor-engine.mjs<br/>HTTP / TCP 服务探活"]
  Server --> Telemetry["telemetry-collector.mjs<br/>本机 / SSH 遥测采集"]
  Server --> Notify["portal-channels.mjs<br/>9 种告警渠道 · 按卡独立订阅"]
  Server --> Ext["portal-integrations.mjs<br/>5 项可选可插拔外部集成"]
  Server <--> Data[("data/<br/>单目录 JSON 配置 · 凭据隔离 · 图标缓存")]
```

前后端收敛为**单端口轻量服务**，零构建产物依赖、零数据库守护进程，所有状态集中落盘在 `PORTAL_DATA_DIR`。

<div align="center">
  <img src="./docs/architecture.jpg" alt="Personal Portal 单端口零依赖架构全景图" width="100%" />
</div>

| 层级 | 核心职责 | 关键设计要点 |
| :--- | :--- | :--- |
| **🖥️ 浏览器前端 UI** | 服务导航卡片、6 Tab 居中弹窗设置、实时波形与磁盘明细、运维台与浮动 Dock、双语 `site/portal-i18n.js`、同源插件 | 纯原生静态资源（零打包构建）、动态 PWA Manifest、顶栏 `🌐 中/EN` 实时切换、SSE 毫秒级热同步 |
| **⚙️ Node.js 22 单端口核心** | 4 模式鉴权与 CSRF 守卫、配置引擎、HTTP/TCP 探活、本机/SSH 遥测、9 渠道按卡告警、自定义 HTTP/Shell 流式执行器 | 纯 `node:http` 与内置模块（零 `npm install`）、同时兼容 `/api/portal/*` · `/api/actions/portal/*` · `/portal/*` 三路前缀 |
| **💾 本地数据 & 🔌 可选集成** | `portal-config.json`（脱敏主配置）、`channels.json`（密钥隔离）、`monitors.json`、`extensions/` | 外部集成（Docker 限额 / 3-2-1 备份 / Beszel / Tailscale / 计划任务）默认全关，按需开启并支持保存前实时连通测试 |

---

<a id="highlights"></a>

## ✨ 核心亮点与 6 大 `⚙ 设置中心`

点击页面右上角 **`⚙ 设置中心`** 即可打开全居中弹窗化配置台。所有 **7 类二级编辑器**（分组、书签、自定义监控、运维指令、遥测主机、通知渠道、备份项/限额规则）均采用**居中弹窗交互**，保存重绘时**精准保持列表滚动位置**，并通过 SSE 实时推送至所有打开的页面。

| Tab 区块 | 核心配置与能力 | 亮点体验 |
| :--- | :--- | :--- |
| **1. 🎨 站点与外观** | 站点标题/短标题/副标题、网络徽章、Logo/SVG Favicon、深/浅/跟随系统主题、强调色、卡片密度、网格列数、Hero 与搜索框开关、默认视图、**界面语言（`site.locale`）** | 修改即时预览，`/manifest.webmanifest` 同步动态生成 PWA 元信息与 `lang` |
| **2. 🧩 功能模块与预设** | **9 项核心独立模块开关** + **3 套通用场景预设**（`minimal-nav` / `homelab-monitor` / `full-ops`，另含默认 `starter`） | 切换预设时可选择**保留已有站点外观与自定义卡片**，进退自如 |
| **3. 🗂 分组与卡片 & 运维指令** | 分组/书签/监控完整 CRUD、隐藏或一键清空预置项进入纯净目录；运维控制台支持自定义分组、`⭐ 高频快捷` 置顶、自定义 `HTTP Webhook` 与本机 `Shell` | 首页支持长按拖拽排序；运维任务支持浮动 Dock 实时流式输出与随时取消 |
| **4. 🔌 外部集成与接入** | 一键环境自检 + **5 大外部集成**独立开关、参数配置、实时 **「⚡ 测试连通」** 与「没装也能用」折叠接入指南 | Docker 限额内置 **4 模式可视化编辑器**；3-2-1 备份内置 **10 行通用 JSON 模板** |
| **5. 🔔 遥测与统一通知** | 免 Beszel 本机/SSH 遥测主机管理 + 保存前实时 **「🔌 测试连通」**；**9 种通知渠道**统一配置与一键测试推送 | 波形图带彩色图例、Y/X 轴刻度、悬停读数浮标与多列磁盘卡片；告警支持**按卡独立事件开关** |
| **6. 📦 导入导出与分享部署** | 一键导出配置包（默认 `includeSecrets=0` 脱敏）、`Dry-Run` 预览 + `merge`/`replace` 原子导入（失败逆序回滚）、部署片段生成、前端插件管理 | `includeSecrets=1` 强制 `X-Portal-Action: 1` + CSRF 校验；同源 `/extensions/...` 沙箱加载 |

### 🎯 3 套场景预设 × 9 项独立模块开关

除一键套用预设外，9 项核心功能模块均可在 `⚙ 设置中心 -> 🧩 功能模块与预设` 中逐项开关：

| 模块键名 | 功能说明 | `minimal-nav` 极简导航 | `homelab-monitor` 家庭实验室 | `full-ops` 完整运维 |
| :--- | :--- | :---: | :---: | :---: |
| `cardDragReorder` | 分组内卡片长按拖拽自定义排序 | ✅ | ✅ | ✅ |
| `liveProbes` | 卡片实时在线圆点、延迟角标与 Hero 状态条 | — | ✅ | ✅ |
| `telemetry` | 免 Beszel 本机 / SSH 主机实时指标与波形图 | — | ✅ | ✅ |
| `customMonitors` | 自定义 HTTP / TCP 探活监控卡片与心跳历史 | — | ✅ | ✅ |
| `notifications` | 9 渠道统一通知中心与按卡片独立触发事件 | — | ✅ | ✅ |
| `opsConsole` | 运维指令控制台（HTTP Webhook / Shell / 浮动 Dock） | — | — | ✅ |
| `backupMatrix` | 3-2-1 备份矩阵卡片与新鲜度过期高亮 | — | — | ✅ |
| `controlPlaneViews` | 控制平面子视图（容器概览 / 计划任务 / 告警事件） | — | — | ✅ |
| `collabSites` | 外部共享服务站点清单发现 | — | — | ✅ |

---

<a id="integrations"></a>

## 🔌 外部集成按需插拔矩阵（没装也能用！）

> **💡 零个人基建假设**：以下 5 项外部集成在默认 `starter` 档位下**全部关闭**。没有安装 Beszel、Docker、Tailscale 或任何外部备份脚本时，门户不报错、不占位，核心导航、内置探活、本机/SSH 遥测与统一通知依然完整可用。

| 外部集成 | 未安装时的默认表现 | 已安装时如何接入 | 一键自检与专属能力 |
| :--- | :--- | :--- | :--- |
| **📊 Beszel** | 完全关闭；可直接使用内置零依赖「本机 + SSH 遥测」替代 | 填入 Beszel Hub 地址（支持内网地址或同源反代路径）并开启 | 实时探测 `/api/collections/systems/records` 接口可达性与主机数 |
| **🐳 Docker 只读代理 & 自动限额** | 容器概览与限额视图自动隐藏，不触碰宿主机 Docker Socket | 部署同机只读代理（如 `tecnativa/docker-socket-proxy` 或附带 `Caddyfile.docker-ro`）监听 `127.0.0.1:23750`，可选填 Dozzle 日志地址 | 自动检测运行中容器数；内置 **4 模式容器限额可视化编辑器**：`auto`（UI 优先 + YAML 兜底）/ `config`（仅 UI 规则）/ `file`（仅外部 YAML）/ `disabled`（关闭） |
| **🛡️ 3-2-1 备份监控** | 数据源模式默认 `disabled`，首页不展示备份卡片 | 任选 **本地 JSON 文件** 或 **HTTP(S) JSON URL**，配置过期告警阈值（1–720 小时）与最多 20 条自定义备份监控项 | 实时校验 JSON 可读性与过期状态，自动高亮超期或异常备份条目 |
| **🔐 Tailscale 与访问鉴权** | 完全独立；局域网直连、反代 Header 与 Cloudflare Access 均原生支持 | 配合 `PORTAL_AUTH_MODE=tailscale` 使用，可选填 Tailnet 名称 | 自动检测本机 `tailscale` CLI 可用性与当前鉴权模式 |
| **🗓️ Windows 计划任务** | 非 Windows 宿主机自动禁用并隐藏，零兼容性噪音 | 在 Windows 宿主机开启并填写自定义任务名前缀列表（如 `backup`、`sync`） | 自动校验宿主机平台并按前缀过滤展示定时任务状态 |

<details>
<summary><b>📄 展开查看：10 行通用 3-2-1 备份 JSON 协议模板（适配 Restic / Borg / Kopia / rclone / NAS 脚本）</b></summary>

在任意备份脚本执行完毕时，将如下 10 行标准 JSON 写入本地文件（如 `/var/lib/portal/backup-status.json`）或内部 HTTP(S) 接口即可零代码接入，自动计算新鲜度并触发过期高亮：

```json
{
  "updatedAt": "2026-04-12T03:00:00Z",
  "ok": true,
  "targets": {
    "primary":     { "ageHours": 2.5, "status": "ok", "detail": "restic snapshot ok" },
    "nas_daily":   { "ageHours": 6.5, "status": "ok", "detail": "borg 128GB synced" },
    "offsite_321": { "ageHours": 14,  "status": "ok", "detail": "rclone encrypted copy" }
  }
}
```

- **字段兼容说明**：顶层时间戳支持 `updatedAt` / `checked_at` / `updated_at`；`targets` 下每个条目支持 `ageHours`（或 `age_hours`）、`status`（`ok` / `warn` / `error` / `unknown`）与 `detail`；同时兼容传统平铺 `*_age_hours` 键名（位于根节点、`backup` 或 `backups` 下）。
- **HTTP URL 模式安全**：远程 JSON 接口不会跟随重定向，默认拒绝回环地址防 SSRF（同机服务可设 `PORTAL_ALLOW_LOOPBACK_WEBHOOK=1` 或使用同源主机）。

</details>

---

<a id="notifications"></a>

## 🔔 统一通知中心 & 按卡片独立触发事件

内置 **9 种主流通知渠道**，支持独立启用/停用与一键 **「测试推送」**，告警状态变化时毫秒级分发。

### 📬 9 种开箱即用通知渠道

| 渠道类型 | 标识符 | 关键配置项 | 特色能力 |
| :--- | :--- | :--- | :--- |
| **通用 Webhook** | `webhook` | `url`、`bearerToken`、自定义 `headers` | 适配自建自动化流水线、n8n、Home Assistant |
| **飞书机器人** | `feishu` | `url`、可选 `signingSecret` | 支持 HMAC-SHA256 签名校验与富文本卡片 |
| **Slack** | `slack` | Incoming Webhook `url` | 开箱即用区块告警排版 |
| **Discord** | `discord` | Webhook `url` | 彩色状态条 Embed 消息推送 |
| **Telegram** | `telegram` | `botToken`、`chatId` | 支持个人私聊、运维群组与频道推送 |
| **ntfy** | `ntfy` | 主题 `url`、`bearerToken`、`priority` | 极简自托管 / 官方端到端推送，支持优先级 |
| **Bark** | `bark` | 设备推送 `url` | iOS 原生强提醒，支持自定义分组与图标 |
| **企业微信** | `wecom` | 群机器人 `url` | Markdown 格式故障/恢复通知 |
| **钉钉机器人** | `dingtalk` | `url`、可选 `signingSecret` / `keyword` | 同时支持加签密钥与自定义关键词校验 |

### 🎯 按每张卡片独立控制 `故障 / 恢复 / 重发`

每条通知渠道均支持两种订阅粒度：
- **🌐 全局 `*` 模式**：监听所有监控卡片，统一按渠道默认的 `down` / `recovery` / `resend` 事件推送。
- **🎚️ 按卡片独立开关模式（`serviceEvents`）**：为不同重要等级的服务精细编排通知策略，杜绝告警疲劳！

| 示例监控卡片 | 🔴 故障 (`down`) | 🟢 恢复 (`recovery`) | 🔁 重发 (`resend`) | 典型策略说明 |
| :--- | :---: | :---: | :---: | :--- |
| **核心网关 / 密码库** | ✅ | ✅ | ✅ | 核心业务不可用立即报警、持续提醒、恢复通知 |
| **媒体库 / 下载机** | ✅ | ✅ | — | 仅在宕机与恢复时各通知一次，不重复打扰 |
| **测试环境沙箱** | ✅ | — | — | 只感知异常，忽略恢复与周期重发 |

**三处入口无缝直改，实时双向同步：**
1. **设置中心矩阵**：`⚙ 设置中心 -> 🔔 遥测与统一通知` 中按分组以 **2 列网格** 批量勾选每张卡片的 `🔴 故障 / 🟢 恢复 / 🔁 重发`；
2. **服务卡片详情抽屉**：点击首页任意监控卡片，在详情抽屉中直接切换该卡片绑定的渠道与事件；
3. **新增自定义监控弹窗**：创建新的 HTTP / TCP 监控时一站式指定通知渠道与触发事件。

> **🔒 密钥隔离与 SSRF 防护**：
> - 所有渠道的 `url`、`signingSecret`、`botToken`、`bearerToken`、`headers` 均独立存储于 `channels.json`，主配置 `portal-config.json` 仅保留脱敏摘要；对外导出默认以 `[REDACTED]` 掩码替代。
> - 后端默认拦截指向 `127.0.0.1` / `::1` 等回环地址的通知请求以防范 SSRF；若自托管 `ntfy` 或 Webhook 接收端与门户同机运行，显式设置 `PORTAL_ALLOW_LOOPBACK_WEBHOOK=1` 即可放行。

---

<a id="ops-telemetry"></a>

## ⚡ 可编辑运维指令控制台 & 零依赖 SSH 遥测

### ⚡ 可编辑运维指令控制台

在 `⚙ 设置中心 -> 🗂 分组与卡片` 中可直接管理运维指令分类与自定义指令，无需修改任何后端代码：

- **高度自由组织**：支持自定义分类排序与显隐、一键隐藏或清空预置指令进入纯净控制台、任意指令一键加入 **`⭐ 高频快捷`** 置顶区。
- **浮动执行终端 Dock**：执行指令后在页面底部悬浮显示实时流式日志（SSE 推送），支持随时 **中止 / 取消运行中任务**、自定义超时时间与高危指令二次确认。
- **双执行类型与分级安全策略**：

| 指令类型 | 适用场景 | 安全与默认策略 |
| :--- | :--- | :--- |
| **🌐 HTTP Webhook** | 触发远程 CI/CD、Portainer Webhook、Home Assistant、NAS API | **始终可用**；请求头中的敏感密钥在脱敏导出时自动掩码 |
| **💻 本机 Shell** | 执行宿主机维护脚本、服务重启、磁盘清理、日志采集 | 受 **`PORTAL_ALLOW_CUSTOM_SHELL`** 保护：已启用鉴权或仅监听回环地址时默认允许；**未鉴权且监听全网卡时自动禁用**；可通过环境变量显式设 `1`（强制允许）或 `0`（强制禁用） |

### 📈 免 Beszel 本机 / SSH 主机遥测

无需在目标机器安装任何 Agent 或数据库即可采集实时 **CPU、内存、磁盘、网络吞吐**（可选 NVIDIA GPU 探测 `auto` / `true` / `false`）：

- **本机直采**：基于 Node.js 22 原生系统接口零依赖采集，开启即看。
- **远端 Linux SSH 免密双接入**：
  - **方式 1（别名模式）**：直接复用宿主机 `~/.ssh/config` 中的主机别名；
  - **方式 2（结构化表单）**：在弹窗内直接填写目标主机与结构化参数——`sshUser`、`sshPort`、`sshKeyPath`、`sshStrictHostKey`（`default` / `accept-new` / `yes` / `no`）。
- **保存前实时「🔌 测试连通」**：点击测试即通过非交互 `BatchMode` 校验免密连通性与远端 `python3` 环境，并针对主机名解析失败、未知指纹、密钥权限拒接等场景给出精准诊断提示。
- **高可读性实时可视化**：可配置 **3–60 秒**采样间隔与 **5 / 15 / 60 分钟**时间窗；展开波形图配备**彩色图例、Y/X 轴刻度、鼠标悬停精确读数浮标**，以及**多列磁盘容量明细卡片**。

> **💡 容器内 SSH 遥测提示**：`node:22-alpine` 基础镜像默认不含 `ssh` 客户端。若需在容器内采集远端主机，请在自定义 Dockerfile 中安装 `openssh-client` 并将专用只读监测私钥挂载为 `~/.ssh:/home/node/.ssh:ro`（权限 `600`）；仅监测本机无需任何额外操作。

---

<a id="auth-proxy"></a>

## 🔐 4 种鉴权模式与 5 套反代配方

### 🛡️ 4 种鉴权模式选型对比

| 鉴权模式 (`PORTAL_AUTH_MODE`) | 适用场景 | 行为与安全边界 |
| :--- | :--- | :--- |
| `none`（默认） | 本机试用、隔离内网或由外部零信任网关完全接管访问控制 | 关闭内置鉴权；非回环地址监听时启动日志会打印显著安全警告，**严禁直接暴露公网** |
| `loopback` | 仅本机浏览器或 SSH 端口转发访问 | 仅放行本机直连回环（`127.0.0.1` / `::1` 且无代理转发头），**非回环请求拦截整站与所有接口并返回 `403`** |
| `header` | 前置 Cloudflare Access、Authentik、Authelia、OAuth2-Proxy 等认证网关 | **直接读取 `PORTAL_AUTH_HEADER` 身份头**（搭配 `PORTAL_AUTH_ALLOW_USERS` 白名单），**必须**通过网络隔离（仅绑定 `127.0.0.1` 或内网 Docker 网络）防止客户端直连伪造身份头；`PORTAL_TRUST_PROXY=1` 仅控制反代 `X-Forwarded-Host`/`Proto` 同源 Origin（CSRF）校验，不控制身份头读取 |
| `tailscale` | 通过 Tailscale Serve 发布到私有 Tailnet | 校验 Tailscale 注入的 `Tailscale-User-Login` 请求头，需配合 `PORTAL_OWNER_LOGIN` 指定允许登录的成员邮箱（逗号分隔） |

### 🌐 5 套开箱即用反代与认证网关配方

以下配置均假设门户监听 `127.0.0.1:8080`，外部域名为 `portal.your-domain.example.com`：

<details>
<summary><b>1. Caddy（自动 HTTPS + SSE 零缓冲透传）</b></summary>

```caddyfile
portal.your-domain.example.com {
    reverse_proxy 127.0.0.1:8080 {
        flush_interval -1
    }
}
```

> `flush_interval -1` 确保 `/api/portal/events` 与 `/api/actions/events` 的 SSE 事件流零延迟推送；配合 `.env` 设置 `PORTAL_TRUST_PROXY=1` 或 `PORTAL_PUBLIC_ORIGIN=https://portal.your-domain.example.com`。

</details>

<details>
<summary><b>2. Nginx（完整 SSE 长连接与禁用缓冲配置）</b></summary>

```nginx
server {
    listen 443 ssl http2;
    server_name portal.your-domain.example.com;

    location / {
        proxy_pass http://127.0.0.1:8080;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header Connection "";
        proxy_buffering off;
        proxy_cache off;
        proxy_read_timeout 3600s;
    }
}
```

</details>

<details>
<summary><b>3. Cloudflare Access（配合 Cloudflare Tunnel 零公网端口）</b></summary>

在 Cloudflare Zero Trust 中为 `portal.your-domain.example.com` 配置 Access Policy 并将 Tunnel 指向 `http://127.0.0.1:8080`，随后在 `.env` 中启用：

```dotenv
PORTAL_AUTH_MODE=header
PORTAL_AUTH_HEADER=Cf-Access-Authenticated-User-Email
PORTAL_AUTH_ALLOW_USERS=alice@example.com
PORTAL_TRUST_PROXY=1
PORTAL_PUBLIC_ORIGIN=https://portal.your-domain.example.com
```

</details>

<details>
<summary><b>4. Authentik / Authelia（Forward Auth 统一身份网关）</b></summary>

以 Caddy + Authentik 为例（若使用 Authelia，将拷贝头改为 `Remote-User` / `Remote-Email`）：

```caddyfile
portal.your-domain.example.com {
    forward_auth http://authentik-server:9000 {
        uri /outpost.goauthentik.io/auth/caddy
        copy_headers X-Authentik-Username X-Authentik-Email
    }
    reverse_proxy 127.0.0.1:8080 {
        flush_interval -1
    }
}
```

对应 `.env` 配置：

```dotenv
PORTAL_AUTH_MODE=header
# Authentik 使用 X-Authentik-Email 或 X-Authentik-Username；Authelia 使用 Remote-User
PORTAL_AUTH_HEADER=X-Authentik-Email
PORTAL_AUTH_ALLOW_USERS=alice@example.com,bob@example.com
PORTAL_TRUST_PROXY=1
PORTAL_PUBLIC_ORIGIN=https://portal.your-domain.example.com
```

</details>

<details>
<summary><b>5. Tailscale Serve（私有 Tailnet 自动 HTTPS）</b></summary>

```bash
tailscale serve --bg http://127.0.0.1:8080
```

对应 `.env` 配置：

```dotenv
PORTAL_HOST=127.0.0.1
PORTAL_AUTH_MODE=tailscale
PORTAL_OWNER_LOGIN=alice@example.com
PORTAL_TRUST_PROXY=1
```

</details>

---

<a id="config-api"></a>

## 📦 配置迁移、环境变量与 API 契约速查

### 📤 脱敏导出 & 原子导入（Dry-Run + 失败逆序回滚）

所有写操作及含密钥导出均受 CSRF 保护，需携带请求头 **`X-Portal-Action: 1`** 并满足同源 Origin 校验：

```bash
# 1. 默认脱敏导出（includeSecrets=0，自动剥离渠道密钥与 Webhook 认证头，可安全分享）
curl -fsS "http://127.0.0.1:8080/api/portal/config/export?download=1" -o portal-template.json

# 2. 完整灾备导出（includeSecrets=1 必须携带 X-Portal-Action: 1 且通过 Origin 校验，请加密保管）
curl -fsS "http://127.0.0.1:8080/api/portal/config/export?includeSecrets=1&download=1" \
  -H "X-Portal-Action: 1" \
  -o portal-full-backup.json

# 3. 导入前 Dry-Run 预检（支持 mode: merge 合并 | replace 整库替换；正式写入失败会自动逆序回滚）
curl -fsS -X POST "http://127.0.0.1:8080/api/portal/config/import" \
  -H "Content-Type: application/json" \
  -H "X-Portal-Action: 1" \
  -d '{"bundle": <导出文件的 bundle 对象>, "mode": "merge", "dryRun": true}'
```

> **🔀 3 路路由前缀全兼容**：规范路径为 **`/api/portal/*`**，同时完整兼容 **`/api/actions/portal/*`** 与 **`/portal/*`**（适配反代剥离前缀场景）。

<details>
<summary><b>⚙️ 展开查看：完整环境变量速查表（与 <code>.env.example</code> 逐字对齐）</b></summary>

| 变量名 | 默认值 | 说明 |
| :--- | :--- | :--- |
| `PORTAL_HOST` | `127.0.0.1`（Docker 内覆写为 `0.0.0.0`） | Node 服务监听网卡地址；容器模式由 `PORTAL_BIND_IP` 控制宿主机暴露面 |
| `PORTAL_BIND_IP` | `127.0.0.1` | `compose.yml` 宿主机端口绑定地址；对外开放请改 `0.0.0.0` 并开启鉴权 |
| `PORTAL_PORT` | `8080` | 服务监听端口（Compose 中同时映射宿主机端口） |
| `PORTAL_DATA_DIR` | `./data`（容器 `/data`） | 持久化目录，存放 `portal-config.json`、`channels.json`、`monitors.json`、`card-prefs.json` 与 `extensions/` |
| `PORTAL_PROFILE` | `starter` | 初始化档位：`starter`（推荐空白起步）\| `custom` |
| `PORTAL_BG_DAEMONS` | `1` | 是否启用后台实时探活与遥测采集守护任务（`1` 启用 / `0` 关闭） |
| `PORTAL_HEALTH_LOGS_DIR` | `${PORTAL_DATA_DIR}/logs` | 自定义健康与备份摘要日志目录 |
| `PORTAL_AUTH_MODE` | `none` | 访问鉴权模式：`none` \| `loopback` \| `header` \| `tailscale` |
| `PORTAL_AUTH_HEADER` | `Remote-User` | `header` 模式下读取身份的 HTTP 请求头名（如 `Cf-Access-Authenticated-User-Email`、`X-Authentik-Email`） |
| `PORTAL_AUTH_ALLOW_USERS` | 空 | `header` 模式下允许访问与写入的用户/邮箱白名单（逗号分隔，大小写不敏感；留空放行所有非空身份） |
| `PORTAL_AUTH_ALLOW_LOOPBACK` | `0` | `header` 模式下是否允许无代理头的本机直连回环免头通行（`1` 允许 / `0` 禁止） |
| `PORTAL_OWNER_LOGIN` | 空 | `tailscale` 模式下允许访问与写入的 Tailscale 登录邮箱（逗号分隔） |
| `PORTAL_PUBLIC_ORIGIN` | 空 | 对外规范 Origin（含协议与域名，无末尾斜杠，如 `https://portal.your-domain.example.com`） |
| `PORTAL_ALLOWED_ORIGINS` | 空 | 额外允许发起写请求的 Origin 白名单（逗号分隔） |
| `PORTAL_TRUST_PROXY` | `0` | 是否信任反代透传的 `X-Forwarded-Host` / `X-Forwarded-Proto` 用于**同源 Origin（CSRF）校验**（不控制 `header` 鉴权头读取） |
| `PORTAL_ALLOW_LOOPBACK_WEBHOOK` | `0` | 是否允许通知渠道与远程备份 JSON 请求 `127.0.0.1` 回环地址（默认禁用以防 SSRF；同机 `ntfy` 可设为 `1`） |
| `PORTAL_ALLOW_CUSTOM_SHELL` | 自动 | 是否允许运维指令控制台执行自定义本机 Shell（已鉴权或回环监听默认允许；未鉴权全网卡自动禁用；可显式设 `1` / `0`） |

</details>

<details>
<summary><b>📡 展开查看：核心 API 契约速查表（<code>/api/portal/*</code> · <code>/api/actions/portal/*</code> · <code>/portal/*</code> 全兼容）</b></summary>

| 方法与路径 | 说明 | 安全要求 |
| :--- | :--- | :--- |
| `GET /api/actions/health` | 进程健康检查（返回档位、探活/遥测健康度、运行任务数与运行时长） | 免鉴权探针 |
| `GET /api/portal/config` | 读取当前生效的 `PortalConfigV1`（含 `site.locale`）及运行时能力声明 | 遵循 `PORTAL_AUTH_MODE` |
| `PUT / PATCH /api/portal/config` | 全量替换或增量更新门户配置（含站点外观、语言、分组、书签、运维控制台、外部集成等） | 需 `X-Portal-Action: 1` + CSRF |
| `GET /api/portal/config/export` | 导出配置包（支持 `includeMonitors` / `includeCardPrefs` / `includeChannels` / `includeSecrets` / `download`） | `includeSecrets=1` 强制 `X-Portal-Action: 1` + CSRF |
| `POST /api/portal/config/import` | 导入配置包（`mode: merge \| replace`、`dryRun: true \| false`，失败自动逆序回滚） | 需 `X-Portal-Action: 1` + CSRF |
| `GET / POST /api/portal/presets` | 查询或应用 3 套场景预设（可选保留站点外观与自定义卡片） | `POST` 需 `X-Portal-Action: 1` + CSRF |
| `GET / POST / PUT / DELETE /api/portal/channels` | 统一管理 9 种通知渠道，支持全局 `*` 或按卡独立 `serviceEvents` | 写操作需 `X-Portal-Action: 1` + CSRF |
| `POST /api/portal/channels/:id/test` | 对指定通知渠道发起真实测试推送并即时返回结果 | 需 `X-Portal-Action: 1` + CSRF |
| `GET /api/portal/integrations/status` | 一键执行外部集成环境自检 | 遵循 `PORTAL_AUTH_MODE` |
| `POST /api/portal/integrations/test` | 对单项外部集成执行实时连通测试（Beszel / Docker / 备份 / Tailscale / 计划任务） | 需 `X-Portal-Action: 1` + CSRF |
| `GET /api/portal/docker-limits` | 读取 Docker 自动限额规则（支持 4 模式与 YAML 合并计算） | 遵循 `PORTAL_AUTH_MODE` |
| `GET /api/portal/backup-status` | 读取并评估 3-2-1 备份 JSON 新鲜度与各项状态 | 遵循 `PORTAL_AUTH_MODE` |
| `POST /api/portal/telemetry/test-host` | 测试本机或远端 SSH 主机免密连通性与 `python3` 环境 | 需 `X-Portal-Action: 1` + CSRF |
| `GET /api/portal/events`（兼容 `/api/actions/events`） | SSE 实时事件推送流（`portal:config`、`portal:channels`、监控与遥测状态、任务流） | 遵循 `PORTAL_AUTH_MODE` |
| `GET /manifest.webmanifest` | 根据当前站点标题、短标题、主题色与 `site.locale` 动态生成的 PWA Manifest | 遵循 `PORTAL_AUTH_MODE` |

</details>

---

<a id="extensions"></a>

## 🧩 3 分钟编写前端插件 & 目录结构

Personal Portal 内置**安全同源前端插件机制**，无需重新打包镜像或修改源码即可向门户注入自定义组件或主题样式。

> **🔒 路径白名单安全约束**：`scriptUrl` 与 `styleUrl` **仅允许以 `/extensions/` 开头的同源相对路径**，服务端严格禁止路径穿越（`..`、隐藏段）且仅放行 `.js` / `.css` / `.svg` / `.png` 静态后缀，杜绝外链脚本注入。

### 1. 在数据目录 `extensions/` 下放入脚本与样式

```js
// ./data/extensions/hello-banner.js
(function () {
  if (!window.PortalExtensions || typeof window.PortalExtensions.register !== "function") return;
  window.PortalExtensions.register({
    id: "hello-banner",
    name: "维护公告条",
    init(ctx) {
      const msg = (ctx && ctx.settings && ctx.settings.message) || "欢迎来到 Homelab Portal";
      const bar = document.createElement("div");
      bar.className = "ext-hello-banner";
      bar.textContent = msg;
      document.body.prepend(bar);
    }
  });
})();
```

```css
/* ./data/extensions/hello-banner.css */
.ext-hello-banner {
  margin: 0 auto 14px;
  max-width: 1200px;
  padding: 8px 14px;
  border-radius: 10px;
  font-size: 13px;
  background: var(--accent-bg, rgba(56, 189, 248, 0.14));
  border: 1px solid var(--accent-border, rgba(56, 189, 248, 0.35));
  color: var(--text, #f1f5ff);
}
```

### 2. 在设置中心或配置中启用

打开 `⚙ 设置中心 -> 📦 导入导出与分享部署` 添加扩展条目，或在 `portal-config.json` 中写入（保存刷新即生效）：

```json
{
  "extensions": [
    {
      "id": "hello-banner",
      "name": "维护公告条",
      "enabled": true,
      "scriptUrl": "/extensions/hello-banner.js",
      "styleUrl": "/extensions/hello-banner.css",
      "settings": { "message": "维护预告：本周日 03:00 例行加密快照备份" }
    }
  ]
}
```

### 🗂️ 项目与数据目录结构

```text
personal-portal/
├── server.mjs                   # 独立单端口 HTTP 入口（静态站点 + 3 路 API + 动态 Manifest + 扩展托管）
├── action-runner.mjs            # 路由分发、SSE 总线、运维指令流式执行器与后台守护编排
├── portal-runtime.mjs           # 运行时档位、4 种鉴权检查器、CSRF & Origin 安全守卫
├── portal-config.mjs            # PortalConfigV1 校验、场景预设、脱敏导出与原子回滚导入
├── portal-channels.mjs          # 9 种通知渠道管理、按卡片独立 serviceEvents 与 SSRF 校验
├── portal-integrations.mjs      # 外部集成自检、Docker 4 模式限额解析、3-2-1 备份评估与 SSH 连通测试
├── monitor-engine.mjs           # 内置 HTTP / TCP 探活引擎与状态机
├── telemetry-collector.mjs      # 零依赖本机 & 远端 SSH 遥测采集器
├── system-overview.mjs          # 容器概览、计划任务与运行摘要采集
├── collab-portal.mjs            # 可选外部共享服务站点清单解析
├── card-prefs.mjs               # 卡片排序持久化与原子落盘工具
├── favicon-cache.mjs            # 站点图标自动探测与本地缓存
├── win-net-stream.py            # Windows 本机网卡速率实时采集辅助脚本
├── Caddyfile.docker-ro          # 可选只读 Docker 代理 Caddy 参考配置
├── Dockerfile                   # node:22-alpine 零依赖非 root 镜像
├── compose.yml                  # 开箱即用 Docker Compose（默认 127.0.0.1:8080 + portal_data:/data）
├── package.json                 # Node >= 22 原生脚本入口（npm start / npm test，零第三方依赖）
├── .env.example                 # 完整环境变量中文模板
├── portal.config.example.json   # 通用 Homelab 示例配置
├── LICENSE                      # MIT + NO CLAUDE 协议（MITNC-1.0）
├── README.md                    # 英文主说明文档
├── README.zh-CN.md              # 简体中文说明文档
├── docs/
│   ├── hero-banner.jpg          # 项目主视觉横幅
│   └── architecture.jpg         # 单端口零依赖架构全景图
├── site/                        # 零构建静态前端
│   ├── index.html               # 门户主界面、导航卡片网格与顶部状态栏
│   ├── portal-i18n.js           # 中英双语 i18n 运行时、浏览器语言自动检测与 🌐 中/EN 实时切换
│   ├── portal-config.js         # 客户端配置状态、SSE 热同步与扩展注册表
│   ├── portal-settings.js       # 6 Tab 居中弹窗设置中心与 7 类二级编辑器
│   ├── portal-settings.css      # 设置中心弹窗与表单样式
│   ├── portal-charts.js         # 实时遥测波形图、悬停浮标与多列磁盘卡片
│   ├── portal-monitor.js        # 服务详情抽屉与自定义 HTTP / TCP 监控界面
│   ├── portal-ops-views.js      # 控制平面子视图（容器概览 / 计划任务 / 告警事件）
│   ├── portal-dock.js           # 浮动 SSE 流式运维指令终端 Dock
│   ├── portal-ui.css            # 核心玻璃拟态 UI 与深/浅主题样式变量
│   └── manifest.webmanifest     # 默认 PWA 清单（含 favicon.svg 与 PWA 图标资源）
└── tests/                       # 零依赖 Node.js 原生测试套件
    ├── test-config-runtime.mjs  # 配置校验、预设、4 种鉴权、CSRF 与原子回滚测试
    ├── test-channels.mjs        # 9 种通知渠道、按卡独立 serviceEvents 与 SSRF 防护测试
    ├── test-integrations-ops.mjs# 外部集成、Docker 限额、3-2-1 备份、SSH 遥测与运维执行测试
    ├── test-server-e2e.mjs      # 端到端 HTTP/SSE 服务、前端 VM 渲染与隐私清理回归测试
    └── support/                 # 测试夹具、浏览器 VM、HTML/SSE 辅助与隐私扫描器

PORTAL_DATA_DIR/                 # 运行时持久化目录（容器内 /data）
├── portal-config.json           # 主配置（不含敏感密钥）
├── channels.json                # 9 种通知渠道完整配置与密钥（隔离存储）
├── monitors.json                # 自定义 HTTP / TCP 监控项与策略
├── card-prefs.json              # 分组内卡片拖拽排序
├── favicons/                    # 本地缓存的站点图标
└── extensions/                  # 用户自定义同源前端插件（/extensions/...）
```

> **✅ 自动化验证**：内置纯 Node.js 原生测试套件，直接运行 `npm test` 即可验证鉴权边界、CSRF/SSRF、配置原子导入回滚、9 渠道按卡事件、SSH 遥测、外部集成、双语前端渲染与隐私基线。

---

<a id="acknowledgements"></a>

## 🙏 致谢

感谢与 Personal Portal 协同工作的优秀开源自托管与运维生态项目：

- **[Node.js](https://nodejs.org/)** —— 提供原生 HTTP/SSE 运行时、内置测试框架与零依赖底座。
- **[Beszel](https://beszel.dev/)** —— 轻量级服务器资源监控中心，为系统遥测卡片提供集成支持。
- **[Tailscale](https://tailscale.com/)** —— 私有组网与基于身份的 Serve 接入方案。
- **[Caddy](https://caddyserver.com/)** 与 **[Nginx](https://nginx.org/)** —— 反向代理与 SSE 流式转发部署生态。
- **[DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness)** —— 工程开发与自动化协作支持。

---

<a id="license"></a>

## 📄 开源协议

本项目采用 **MIT + NO CLAUDE License (MITNC-1.0)**（SPDX 标识：`LicenseRef-MITNC-1.0`）许可，完整法律条款请参阅 [`./LICENSE`](./LICENSE)。

| 适用范围 | 条款摘要 |
| :--- | :--- |
| **✅ 除排除方外的全部个人与组织（含个人、学术、自托管与商业用途）** | 授予完整的 MIT 风格自由：可自由使用、复制、修改、合并、发布、分发、再许可及销售本软件或其副本（须保留版权声明与协议文本）。 |
| **🚫 排除方限制（Section 2）** | 对 **Anthropic, PBC** 及其关联方、抓取器/爬虫、训练管线与 Claude 相关模型产品（Excluded Party）保留全部权利，并明确声明拒绝其文本与数据挖掘（TDM）使用。 |

---

<div align="center">

<sub>专为热爱简洁、可控与隐私优先的自托管玩家构建 · Built for clean, self-contained Homelabs</sub>

[![](https://img.shields.io/badge/powered_by-dsh-4D6BFE?style=flat-square&logo=deepseek&logoColor=white)](https://github.com/deepseek-ai/deepseek-harness)

</div>

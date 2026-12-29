<div align="center">

**English** | [简体中文](./README.zh-CN.md)

<!-- Hero Banner (16:9 Dark Aurora) -->
<img src="./docs/hero-banner.jpg" alt="Personal Portal Banner" width="100%" />

# 🧭 Personal Portal

**Zero-Dependency, Zero-Coupling, Fully Visual Self-Hosted Dashboard & Homelab Ops Portal**

Powered purely by **native Node.js 22** · Zero `npm install` · Zero external databases · Bilingual **EN / 中文** UI · Portable single-JSON data directory

[![Node.js](https://img.shields.io/badge/Node.js-%3E%3D22-339933?style=flat-square&logo=node.js&logoColor=white)](#quick-start) [![Zero Dependencies](https://img.shields.io/badge/Dependencies-0%20npm%20packages-0EA5E9?style=flat-square)](#architecture) [![Docker Alpine](https://img.shields.io/badge/Docker-node%3A22--alpine%20%C2%B7%20192m-2496ED?style=flat-square&logo=docker&logoColor=white)](#quick-start) [![i18n](https://img.shields.io/badge/i18n-EN%20%2F%20%E4%B8%AD%E6%96%87-EC4899?style=flat-square)](#i18n) [![Alert Channels](https://img.shields.io/badge/Alert%20Channels-9%20Built--in-F97316?style=flat-square)](#notifications) [![Auth Modes](https://img.shields.io/badge/Auth%20Modes-4%20Strategies-8B5CF6?style=flat-square)](#auth-proxy) [![Real-Time](https://img.shields.io/badge/Real--Time-SSE%20Push-10B981?style=flat-square)](#architecture) [![License: MITNC-1.0](https://img.shields.io/badge/License-MITNC--1.0-f59e0b?style=flat-square)](./LICENSE)

[🚀 30s Quick Start](#quick-start) · [🌐 Bilingual i18n](#i18n) · [✨ Highlights](#highlights) · [🔌 Integrations](#integrations) · [🔔 Per-Card Alerts](#notifications) · [⚡ Ops & Telemetry](#ops-telemetry) · [🔐 Auth & Reverse Proxy](#auth-proxy) · [📦 Config & API](#config-api) · [🧩 Extensions](#extensions) · [📄 License](#license)

</div>

---

## 💡 Why Personal Portal?

Most self-hosted dashboards either force you to **hand-edit YAML files and restart containers** or **lock you into a specific monitoring stack and database**, making machine migration or template sharing painful. Personal Portal is engineered from the ground up with **Zero Infrastructure Assumptions** — its core relies exclusively on built-in Node.js 22 modules, keeps every external integration opt-in, ships with native bilingual **EN / 中文** switching, and lets you configure everything visually in the browser with sub-second SSE sync.

| Dimension | Traditional YAML / Hardcoded Dashboards | 🧭 Personal Portal |
| :--- | :--- | :--- |
| **Dependencies & Footprint** | Hundreds of npm packages or dedicated SQLite / Redis / Postgres | **Pure Node.js >= 22 built-in modules**, zero `npm install`, `node:22-alpine` image with default **`192m`** memory cap |
| **Daily Maintenance** | SSH into the host to edit config files and restart containers for every icon or link | **6-tab centered modal `⚙ Settings Center`** with live browser editing and automatic SSE sync across open tabs |
| **Bilingual Experience** | Hardcoded single-language UI or static build-time translation bundles | **Built-in EN / 中文 i18n**: topbar one-click **`🌐 中/EN`** instant switch, automatic browser locale detection & persisted `site.locale` |
| **External Stack Coupling** | Broken widgets and error noise if Docker / Beszel / Tailscale are not installed | **Zero external prerequisites**: built-in probes, local/SSH telemetry & alerts; all 5 external integrations stay off until enabled |
| **Alert Granularity** | All-or-nothing global broadcasts or fragmented webhooks across separate tools | **9 built-in notification channels** with global `*` mode or **per-card `Down / Recovery / Resend` switches** |
| **Troubleshooting & Ops** | Read-only bookmark walls requiring a separate terminal for routine tasks | Built-in **editable Ops Console** (HTTP Webhooks + guarded streaming Shell + floating execution Dock + `⭐ Quick Shortcuts`) |
| **Sharing & Migration** | Secrets mixed into main config files, requiring manual redaction before sharing | Secrets isolated in `channels.json`, **redacted export by default** + **Dry-Run preview** + **atomic import with reverse rollback** |

---

<a id="quick-start"></a>

## 🚀 30-Second Quick Start

Clone the repository and launch with either **native Node.js 22** or **Docker Compose**.

```bash
git clone https://github.com/hcy0317/personal-portal.git && cd personal-portal
```

### Option A: Native Node.js 22 (Zero Install)

Requires **Node.js >= 22.0.0**. Listens on `127.0.0.1:8080` by default under the `starter` profile — no `npm install` needed (`node server.mjs`, `npm start`, and `npm test` work immediately).

**Linux / macOS:**

```bash
mkdir -p ./data

# Optional: seed with a generic Homelab example config (skip to launch the 3-step onboarding wizard)
cp portal.config.example.json ./data/portal-config.json

# Start immediately (defaults to 127.0.0.1:8080, or run `npm start`)
PORTAL_HOST=127.0.0.1 PORTAL_PORT=8080 PORTAL_DATA_DIR=./data PORTAL_PROFILE=starter PORTAL_AUTH_MODE=none node server.mjs
```

**Windows PowerShell:**

```powershell
New-Item -ItemType Directory -Force ./data | Out-Null

# Optional: seed with a generic Homelab example config
Copy-Item portal.config.example.json ./data/portal-config.json

$env:PORTAL_HOST = "127.0.0.1"
$env:PORTAL_PORT = "8080"
$env:PORTAL_DATA_DIR = "./data"
$env:PORTAL_PROFILE = "starter"
$env:PORTAL_AUTH_MODE = "none"
node server.mjs
```

### Option B: Docker Compose (Recommended)

Runs on `node:22-alpine` as non-root user `node` (`1000:1000`), binds only to host loopback **`127.0.0.1:8080`** by default, persists state to named volume **`portal_data:/data`**, and enforces a **`192m`** memory limit.

```bash
# 1. Optional: copy the environment template (skip for safe loopback defaults)
cp .env.example .env

# 2. Build and start in detached mode
docker compose up -d --build

# 3. Verify container status and health endpoint
docker compose ps
curl -fsS http://127.0.0.1:8080/api/actions/health
```

> **💡 Persistence & Bind Mount Notes**:
> - `compose.yml` defaults to the named volume `portal_data:/data`, which automatically inherits `node (1000:1000)` ownership on Linux without permission errors.
> - To switch to a host directory `./data` (handy for pre-seeding configs or authoring extensions), run `mkdir -p ./data && chown -R 1000:1000 ./data` first, then replace `portal_data:/data` with `./data:/data` in `compose.yml`.
> - For direct LAN access or cross-host reverse proxy access, set `PORTAL_BIND_IP=0.0.0.0` in `.env` and enable `PORTAL_AUTH_MODE=header` or `tailscale`.

### ✨ First-Run 3-Step Onboarding Wizard

Opening `http://127.0.0.1:8080` against a fresh data directory launches a guided 3-step setup:

1. **Pick a Scenario Preset**: Choose between `minimal-nav` (Minimal Navigation), `homelab-monitor` (Homelab Monitor), or `full-ops` (Full Ops).
2. **Customize Brand & Locale**: Set site title, subtitle, emoji/logo, accent color, and preferred UI language (`auto` / `en-US` / `zh-CN`), synced dynamically to PWA Manifest.
3. **Add Initial Bookmarks**: Select common self-hosted apps or enter custom URLs, then save to jump straight into your portal.

---

<a id="i18n"></a>

## 🌐 Native Bilingual i18n (EN / 中文)

Personal Portal ships with a **zero-dependency runtime i18n engine** (`site/portal-i18n.js`) covering navigation cards, Hero status bars, telemetry charts, Ops Console, floating execution Dock, onboarding wizard, and all 6 tabs of the Settings Center:

- **One-Click Topbar Switch (`🌐 中/EN`)**: Toggle between English and Simplified Chinese live from the top bar — every visible label, tooltip, modal, and status indicator re-renders instantaneously without losing state.
- **Automatic Browser Language Detection**: Defaults to `site.locale: "auto"`, detecting `navigator.language` on first visit so international users land in English and Chinese browsers land in Simplified Chinese automatically.
- **Persistent `site.locale` & Multi-Tab Sync**: Supports `"auto"`, `"en-US"`, and `"zh-CN"` in `portal-config.json` (editable via the topbar button or `⚙ Settings -> 🎨 Site & Appearance`), synchronized across open browser tabs via SSE and reflected in the dynamic `/manifest.webmanifest` `lang` field.

---

<a id="architecture"></a>

## 🏗️ Architecture Overview

```mermaid
flowchart LR
  Browser["Browser / PWA Client<br/>(Native ES Modules · i18n EN/ZH)"] <-->|HTTP + SSE Live Push| Server["server.mjs<br/>(Node.js >= 22 · Zero npm deps)"]
  Server --> Router["action-runner.mjs<br/>API · Controlled Ops · Guardrails"]
  Server --> Monitor["monitor-engine.mjs<br/>HTTP / TCP Probing"]
  Server --> Telemetry["telemetry-collector.mjs<br/>Local / SSH Metrics"]
  Server --> Notify["portal-channels.mjs<br/>9 Alert Channels · Per-Card Rules"]
  Server --> Ext["portal-integrations.mjs<br/>5 Optional Pluggable Connectors"]
  Server <--> Data[("data/<br/>Single-JSON Config · Channels · Favicons")]
```

Frontend and backend converge into a **single-port lightweight service** with zero build artifacts and zero database daemons. All persistent state lives cleanly inside `PORTAL_DATA_DIR`.

<div align="center">
  <img src="./docs/architecture.jpg" alt="Personal Portal Single-Port Zero-Dependency Architecture" width="100%" />
</div>

| Layer | Responsibilities | Key Design Highlights |
| :--- | :--- | :--- |
| **🖥️ Browser Frontend UI** | Service cards, 6-tab modal Settings, live charts & disk breakdowns, Ops Console & floating Dock, bilingual `site/portal-i18n.js`, same-origin extensions | Pure native static assets (zero bundler), dynamic PWA Manifest, instant `🌐 中/EN` switching, sub-second SSE hot sync |
| **⚙️ Node.js 22 Single-Port Core** | 4-mode auth & CSRF guard, config engine, HTTP/TCP probe engine, local/SSH telemetry, 9-channel per-card alerting, custom HTTP/Shell streaming runner | Pure `node:http` & built-in stdlib (zero `npm install`), full compatibility across `/api/portal/*`, `/api/actions/portal/*`, and `/portal/*` |
| **💾 Local Data & 🔌 Opt-In Integrations** | `portal-config.json` (redacted main config), `channels.json` (isolated secrets), `monitors.json`, `extensions/` | All 5 external integrations (Docker limits / 3-2-1 backup / Beszel / Tailscale / scheduled tasks) default to off with pre-save connectivity tests |

---

<a id="highlights"></a>

## ✨ Core Highlights & 6-Tab `⚙ Settings Center`

Click **`⚙ Settings`** in the top-right corner to open the centered modal workspace. All **7 secondary editors** (Groups, Bookmarks, Custom Monitors, Ops Commands, Telemetry Hosts, Notification Channels, and Backup/Limit Rules) open in centered modals, **preserve list scroll position on save**, and broadcast updates live via SSE.

| Settings Tab | Capabilities | Standout Experience |
| :--- | :--- | :--- |
| **1. 🎨 Site & Appearance** | Title / short title / subtitle, network badge, logo / SVG favicon, Dark / Light / System theme, accent color, card density, grid columns, Hero & search toggles, default view, **UI language (`site.locale`)** | Instant live preview; `/manifest.webmanifest` updates PWA metadata and `lang` dynamically |
| **2. 🧩 Modules & Presets** | **9 core independent module toggles** + **3 scenario presets** (`minimal-nav` / `homelab-monitor` / `full-ops`, plus default `starter`) | Preserve existing site branding and custom cards when switching presets |
| **3. 🗂 Groups, Cards & Ops Commands** | Full CRUD for groups, bookmarks, and monitors; hide or clear presets; customizable Ops categories, `⭐ Quick Shortcuts` pinning, custom `HTTP Webhook` & local `Shell` commands | Long-press drag-and-drop card reordering on homepage; floating Dock with live SSE log streaming & cancellation |
| **4. 🔌 Integrations & Setup** | One-click environment self-check + **5 external integrations** with individual toggles, live **⚡ Test Connection**, and collapsible zero-dependency guides | Visual **4-mode Docker memory limit editor**; **10-line universal 3-2-1 backup JSON schema** |
| **5. 🔔 Telemetry & Notifications** | Agentless local/SSH host telemetry with pre-save **🔌 Test Connection**; **9 notification channels** with one-click test push | Multi-series charts with color legends, Y/X axes, hover readouts & disk cards; **per-card alert event toggles** |
| **6. 📦 Import / Export & Deployment** | One-click config bundle export (`includeSecrets=0` redacted by default), `Dry-Run` preview + `merge` / `replace` atomic import (reverse rollback on failure), deployment snippets, extension manager | `includeSecrets=1` requires `X-Portal-Action: 1` + CSRF validation; same-origin `/extensions/...` sandboxed loader |

### 🎯 3 Scenario Presets × 9 Independent Module Toggles

Every core module can be toggled independently inside `⚙ Settings -> 🧩 Modules & Presets` (in addition to applying presets):

| Module Key | Description | `minimal-nav` | `homelab-monitor` | `full-ops` |
| :--- | :--- | :---: | :---: | :---: |
| `cardDragReorder` | Long-press drag-and-drop card reordering within groups | ✅ | ✅ | ✅ |
| `liveProbes` | Real-time online status dots, latency badges & Hero summary bar | — | ✅ | ✅ |
| `telemetry` | Agentless local / SSH host metrics & real-time waveform charts | — | ✅ | ✅ |
| `customMonitors` | Custom HTTP / TCP probe cards & heartbeat history | — | ✅ | ✅ |
| `notifications` | 9-channel unified alerting & per-card event triggers | — | ✅ | ✅ |
| `opsConsole` | Ops command console (HTTP Webhook / Shell / floating Dock) | — | — | ✅ |
| `backupMatrix` | 3-2-1 backup freshness matrix & stale alerts | — | — | ✅ |
| `controlPlaneViews` | Control plane sub-views (containers / scheduled tasks / alert events) | — | — | ✅ |
| `collabSites` | Optional external shared service directory discovery | — | — | ✅ |

---

<a id="integrations"></a>

## 🔌 Opt-In External Integrations (Works Without Any of Them!)

> **💡 Zero Infrastructure Assumptions**: All 5 integrations below are **disabled by default** in the `starter` profile. Without Beszel, Docker, Tailscale, or external backup scripts, the portal runs cleanly with zero error noise — navigation, built-in probes, local/SSH telemetry, and unified alerting all work out of the box.

| Integration | Default When Absent | How to Connect When Installed | Self-Check & Capabilities |
| :--- | :--- | :--- | :--- |
| **📊 Beszel** | Completely off; use built-in agentless Local + SSH telemetry instead | Enter Beszel Hub URL (LAN address or same-origin reverse proxy path) and enable | Probes `/api/collections/systems/records` reachability and host count |
| **🐳 Docker Read-Only Proxy & Auto Limits** | Container overview & limit views stay hidden; host Docker socket is untouched | Deploy a local read-only proxy (e.g. `tecnativa/docker-socket-proxy` or bundled `Caddyfile.docker-ro`) on `127.0.0.1:23750`; optionally add Dozzle URL | Detects running containers; visual **4-mode container limit editor**: `auto` (UI + YAML fallback) / `config` (UI only) / `file` (YAML only) / `disabled` |
| **🛡️ 3-2-1 Backup Monitor** | Data source defaults to `disabled`; no backup card rendered | Pick a **local JSON file** or **HTTP(S) JSON URL**, configure stale threshold (1–720h) and up to 20 custom targets | Live JSON validation & freshness scoring with automatic stale/error highlighting |
| **🔐 Tailscale & Auth** | Completely independent; LAN, Header Auth, and Cloudflare Access work natively | Pair with `PORTAL_AUTH_MODE=tailscale` and optionally specify your Tailnet name | Detects local `tailscale` CLI status and active auth strategy |
| **🗓️ Windows Scheduled Tasks** | Automatically disabled & hidden on Linux/macOS with zero noise | Enable on Windows hosts and configure task name prefixes (e.g. `backup`, `sync`) | Verifies host OS and filters scheduled task statuses by prefix |

<details>
<summary><b>📄 Click to expand: 10-Line Universal 3-2-1 Backup JSON Schema (Restic / Borg / Kopia / rclone / NAS scripts)</b></summary>

Write this 10-line JSON payload to a local file (e.g. `/var/lib/portal/backup-status.json`) or internal HTTP(S) endpoint at the end of any backup job to integrate with zero glue code:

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

- **Field Compatibility**: Top-level timestamp accepts `updatedAt` / `checked_at` / `updated_at`; each target accepts `ageHours` (or `age_hours`), `status` (`ok` / `warn` / `error` / `unknown`), and `detail`; flat `*_age_hours` keys (at root or under `backup` / `backups`) are also supported.
- **HTTP URL Security**: Remote JSON fetches disable redirects and block loopback addresses by default against SSRF (set `PORTAL_ALLOW_LOOPBACK_WEBHOOK=1` for same-host endpoints).

</details>

---

<a id="notifications"></a>

## 🔔 Unified Notification Center & Per-Card Event Triggers

Includes **9 built-in notification channels** with individual toggles, one-click **Test Push**, and sub-second alert dispatch on state transitions.

### 📬 9 Out-of-the-Box Notification Channels

| Channel | Type ID | Key Settings | Highlights |
| :--- | :--- | :--- | :--- |
| **Generic Webhook** | `webhook` | `url`, `bearerToken`, custom `headers` | Integrates with custom pipelines, n8n, Home Assistant |
| **Feishu / Lark Bot** | `feishu` | `url`, optional `signingSecret` | HMAC-SHA256 signature verification & rich interactive cards |
| **Slack** | `slack` | Incoming Webhook `url` | Structured block-kit alert formatting |
| **Discord** | `discord` | Webhook `url` | Color-coded status Embed messages |
| **Telegram** | `telegram` | `botToken`, `chatId` | Direct messages, ops groups, and broadcast channels |
| **ntfy** | `ntfy` | Topic `url`, `bearerToken`, `priority` | Lightweight self-hosted or public push with priority levels |
| **Bark** | `bark` | Device push `url` | Native iOS critical alerts with custom group & icon |
| **WeCom (Enterprise WeChat)** | `wecom` | Group bot `url` | Markdown down/recovery notifications |
| **DingTalk Bot** | `dingtalk` | `url`, optional `signingSecret` / `keyword` | Supports both HMAC signing and custom keyword verification |

### 🎯 Per-Card Control Over `Down / Recovery / Resend`

Each notification channel supports two subscription modes:
- **🌐 Global `*` Mode**: Subscribes to all monitored cards using the channel default `down` / `recovery` / `resend` flags.
- **🎚️ Per-Card Mode (`serviceEvents`)**: Fine-tune alert noise per service tier to eliminate alert fatigue:

| Example Service Card | 🔴 Down (`down`) | 🟢 Recovery (`recovery`) | 🔁 Resend (`resend`) | Typical Policy |
| :--- | :---: | :---: | :---: | :--- |
| **Core Gateway / Password Vault** | ✅ | ✅ | ✅ | Alert immediately, keep reminding until recovered, confirm recovery |
| **Media Server / Downloader** | ✅ | ✅ | — | Notify once on outage and once on recovery — no repeated pings |
| **Staging / Sandbox** | ✅ | — | — | Signal outages only; suppress recovery & reminder pings |

**Three synchronized editing entry points:**
1. **Settings Center Matrix**: Batch-toggle `🔴 Down / 🟢 Recovery / 🔁 Resend` in a clean **2-column grouped grid** under `⚙ Settings -> 🔔 Telemetry & Notifications`.
2. **Service Detail Drawer**: Click any monitored card on the homepage to toggle its bound channels and events inline.
3. **New Custom Monitor Modal**: Bind channels and trigger events immediately when creating a new HTTP / TCP monitor.

> **🔒 Secret Isolation & SSRF Protection**:
> - All channel credentials (`url`, `signingSecret`, `botToken`, `bearerToken`, `headers`) are isolated in `channels.json`; `portal-config.json` stores only redacted summaries, and exports mask secrets with `[REDACTED]` by default.
> - Loopback targets (`127.0.0.1` / `::1`) are blocked by default to prevent SSRF; set `PORTAL_ALLOW_LOOPBACK_WEBHOOK=1` explicitly when pushing to a same-host `ntfy` or webhook receiver.

---

<a id="ops-telemetry"></a>

## ⚡ Editable Ops Console & Agentless SSH Telemetry

### ⚡ Editable Ops Command Console

Manage ops categories and custom commands directly inside `⚙ Settings -> 🗂 Groups, Cards & Ops Commands` without touching backend code:

- **Flexible Organization**: Reorder/hide categories, clear preset commands for a clean slate, and pin frequent actions to **`⭐ Quick Shortcuts`**.
- **Floating Execution Dock**: Displays real-time SSE streaming logs at the bottom of the screen with **one-click cancel/abort**, custom timeouts, and confirmation prompts for destructive commands.
- **Dual Execution Types & Tiered Safety**:

| Command Type | Use Cases | Security & Default Policy |
| :--- | :--- | :--- |
| **🌐 HTTP Webhook** | Trigger CI/CD, Portainer webhooks, Home Assistant, NAS APIs | **Always enabled**; sensitive request headers are automatically masked on redacted exports |
| **💻 Local Shell** | Maintenance scripts, service restarts, disk cleanup, log collection | Guarded by **`PORTAL_ALLOW_CUSTOM_SHELL`**: allowed by default when auth is enabled or listening on loopback only; **automatically disabled when unauthenticated on `0.0.0.0`**; override explicitly with `1` or `0` |

### 📈 Agentless Local / SSH Host Telemetry

Collect real-time **CPU, memory, disk, and network throughput** (plus optional NVIDIA GPU detection `auto` / `true` / `false`) without installing any agent or time-series database on target hosts:

- **Native Local Collection**: Zero-dependency host sampling via Node.js 22 native OS APIs.
- **Dual Passwordless Linux SSH Modes**:
  - **Mode 1 (SSH Alias)**: Reuse host aliases straight from `~/.ssh/config`.
  - **Mode 2 (Structured Form)**: Configure `sshUser`, `sshPort`, `sshKeyPath`, and `sshStrictHostKey` (`default` / `accept-new` / `yes` / `no`) directly in the modal.
- **Pre-Save `🔌 Test Connection`**: Runs non-interactive `BatchMode` verification of SSH auth and remote `python3` availability with clear diagnostics for DNS failures, unknown host keys, or key permission issues.
- **Rich Live Visualizations**: Configurable **3–60s** sampling interval and **5 / 15 / 60 min** time windows; expandable waveform charts feature **color legends, Y/X ticks, hover inspection cursors**, and **multi-column disk breakdown cards**.

> **💡 Container SSH Telemetry Tip**: The `node:22-alpine` base image does not include an `ssh` binary. To sample remote hosts from inside Docker, install `openssh-client` in a custom image and mount a dedicated read-only monitoring key at `~/.ssh:/home/node/.ssh:ro` (mode `600`). Local host sampling works out of the box.

---

<a id="auth-proxy"></a>

## 🔐 4 Auth Strategies & 5 Reverse Proxy Recipes

### 🛡️ Auth Mode Comparison

| Auth Mode (`PORTAL_AUTH_MODE`) | Best For | Behavior & Security Boundary |
| :--- | :--- | :--- |
| `none` (default) | Local evaluation, isolated LAN, or external zero-trust gateway taking full control | Disables built-in auth; prints a prominent security warning on startup if bound to a non-loopback address — **never expose directly to the public internet** |
| `loopback` | Local browser or SSH port-forwarding only | Permits direct loopback connections (`127.0.0.1` / `::1` with no proxy forwarding headers); **rejects all non-loopback requests with `403`** |
| `header` | Behind Cloudflare Access, Authentik, Authelia, OAuth2-Proxy, etc. | **Reads `PORTAL_AUTH_HEADER` directly** (paired with `PORTAL_AUTH_ALLOW_USERS` allowlist); **must** be network-isolated (bind `127.0.0.1` or private Docker network) to prevent header spoofing. `PORTAL_TRUST_PROXY=1` governs `X-Forwarded-Host`/`Proto` same-origin CSRF checks, not identity header trust |
| `tailscale` | Publishing to a private Tailnet via Tailscale Serve | Validates the `Tailscale-User-Login` header injected by Tailscale Serve against `PORTAL_OWNER_LOGIN` (comma-separated emails) |

### 🌐 5 Ready-to-Use Reverse Proxy & Auth Gateway Recipes

All snippets assume the portal listens on `127.0.0.1:8080` and is served at `portal.your-domain.example.com`:

<details>
<summary><b>1. Caddy (Automatic HTTPS + Zero-Buffering SSE)</b></summary>

```caddyfile
portal.your-domain.example.com {
    reverse_proxy 127.0.0.1:8080 {
        flush_interval -1
    }
}
```

> `flush_interval -1` guarantees zero-delay SSE streaming on `/api/portal/events` and `/api/actions/events`. Set `PORTAL_TRUST_PROXY=1` or `PORTAL_PUBLIC_ORIGIN=https://portal.your-domain.example.com` in `.env`.

</details>

<details>
<summary><b>2. Nginx (Long-Lived SSE + Buffering Disabled)</b></summary>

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
<summary><b>3. Cloudflare Access (Zero Open Ports via Cloudflare Tunnel)</b></summary>

Create an Access Policy for `portal.your-domain.example.com` in Cloudflare Zero Trust pointing your Tunnel to `http://127.0.0.1:8080`, then set in `.env`:

```dotenv
PORTAL_AUTH_MODE=header
PORTAL_AUTH_HEADER=Cf-Access-Authenticated-User-Email
PORTAL_AUTH_ALLOW_USERS=alice@example.com
PORTAL_TRUST_PROXY=1
PORTAL_PUBLIC_ORIGIN=https://portal.your-domain.example.com
```

</details>

<details>
<summary><b>4. Authentik / Authelia (Forward Auth Identity Gateway)</b></summary>

Example using Caddy + Authentik (for Authelia, copy `Remote-User` / `Remote-Email` instead):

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

Matching `.env` configuration:

```dotenv
PORTAL_AUTH_MODE=header
# Authentik: X-Authentik-Email or X-Authentik-Username; Authelia: Remote-User
PORTAL_AUTH_HEADER=X-Authentik-Email
PORTAL_AUTH_ALLOW_USERS=alice@example.com,bob@example.com
PORTAL_TRUST_PROXY=1
PORTAL_PUBLIC_ORIGIN=https://portal.your-domain.example.com
```

</details>

<details>
<summary><b>5. Tailscale Serve (Automatic Private Tailnet HTTPS)</b></summary>

```bash
tailscale serve --bg http://127.0.0.1:8080
```

Matching `.env` configuration:

```dotenv
PORTAL_HOST=127.0.0.1
PORTAL_AUTH_MODE=tailscale
PORTAL_OWNER_LOGIN=alice@example.com
PORTAL_TRUST_PROXY=1
```

</details>

---

<a id="config-api"></a>

## 📦 Config Migration, Environment Variables & API Reference

### 📤 Redacted Export & Atomic Import (Dry-Run + Reverse Rollback)

All mutating endpoints and secret-bearing exports enforce CSRF protection via **`X-Portal-Action: 1`** plus same-origin validation:

```bash
# 1. Redacted export by default (includeSecrets=0 strips channel secrets & webhook auth headers; safe to share)
curl -fsS "http://127.0.0.1:8080/api/portal/config/export?download=1" -o portal-template.json

# 2. Full backup export (includeSecrets=1 requires X-Portal-Action: 1 + Origin check; store encrypted)
curl -fsS "http://127.0.0.1:8080/api/portal/config/export?includeSecrets=1&download=1" \
  -H "X-Portal-Action: 1" \
  -o portal-full-backup.json

# 3. Dry-Run preflight before importing (supports mode: merge | replace; failed commits roll back in reverse order)
curl -fsS -X POST "http://127.0.0.1:8080/api/portal/config/import" \
  -H "Content-Type: application/json" \
  -H "X-Portal-Action: 1" \
  -d '{"bundle": <exported bundle object>, "mode": "merge", "dryRun": true}'
```

> **🔀 Triple Route Prefix Compatibility**: Canonical endpoints live at **`/api/portal/*`**, with full compatibility aliases at **`/api/actions/portal/*`** and **`/portal/*`** for prefix-stripping reverse proxies.

<details>
<summary><b>⚙️ Click to expand: Complete Environment Variables Reference (aligned with <code>.env.example</code>)</b></summary>

| Variable | Default | Description |
| :--- | :--- | :--- |
| `PORTAL_HOST` | `127.0.0.1` (`0.0.0.0` in Docker) | Bind interface for Node.js server; in Docker, control host exposure via `PORTAL_BIND_IP` |
| `PORTAL_BIND_IP` | `127.0.0.1` | Host bind IP in `compose.yml`; set to `0.0.0.0` with auth enabled for LAN/proxy access |
| `PORTAL_PORT` | `8080` | Server listening port (also mapped to host port in Compose) |
| `PORTAL_DATA_DIR` | `./data` (`/data` in Docker) | Persistent state directory (`portal-config.json`, `channels.json`, `monitors.json`, `card-prefs.json`, `extensions/`) |
| `PORTAL_PROFILE` | `starter` | Bootstrap profile: `starter` (recommended clean start) \| `custom` |
| `PORTAL_BG_DAEMONS` | `1` | Enable background live probes & telemetry sampling (`1` on / `0` off) |
| `PORTAL_HEALTH_LOGS_DIR` | `${PORTAL_DATA_DIR}/logs` | Optional directory for health & backup summary logs |
| `PORTAL_AUTH_MODE` | `none` | Authentication mode: `none` \| `loopback` \| `header` \| `tailscale` |
| `PORTAL_AUTH_HEADER` | `Remote-User` | Identity HTTP header in `header` mode (e.g. `Cf-Access-Authenticated-User-Email`, `X-Authentik-Email`) |
| `PORTAL_AUTH_ALLOW_USERS` | Empty | Comma-separated case-insensitive user/email allowlist in `header` mode (empty allows any non-empty identity) |
| `PORTAL_AUTH_ALLOW_LOOPBACK` | `0` | Allow direct headerless loopback access in `header` mode (`1` allow / `0` deny) |
| `PORTAL_OWNER_LOGIN` | Empty | Comma-separated allowed Tailscale login emails in `tailscale` mode |
| `PORTAL_PUBLIC_ORIGIN` | Empty | Canonical public Origin (scheme + host, no trailing slash, e.g. `https://portal.your-domain.example.com`) |
| `PORTAL_ALLOWED_ORIGINS` | Empty | Additional comma-separated Origin allowlist for mutating requests |
| `PORTAL_TRUST_PROXY` | `0` | Trust `X-Forwarded-Host` / `X-Forwarded-Proto` for **same-origin CSRF checks** (does not govern `header` auth) |
| `PORTAL_ALLOW_LOOPBACK_WEBHOOK` | `0` | Allow notification channels & remote backup JSON fetches to hit `127.0.0.1` (blocked by default for SSRF safety; set `1` for same-host `ntfy`) |
| `PORTAL_ALLOW_CUSTOM_SHELL` | Auto | Allow custom local Shell commands in Ops Console (auto-enabled with auth or loopback-only bind; auto-disabled when unauthenticated on all interfaces; override with `1` / `0`) |

</details>

<details>
<summary><b>📡 Click to expand: Core API Contract Cheat Sheet (<code>/api/portal/*</code> · <code>/api/actions/portal/*</code> · <code>/portal/*</code>)</b></summary>

| Method & Path | Description | Security |
| :--- | :--- | :--- |
| `GET /api/actions/health` | Process health probe (profile, probe/telemetry health, active jobs, uptime) | Unauthenticated health check |
| `GET /api/portal/config` | Read active `PortalConfigV1` (including `site.locale`) and runtime capabilities | Enforces `PORTAL_AUTH_MODE` |
| `PUT / PATCH /api/portal/config` | Full replace or incremental patch of portal config (site, locale, groups, cards, ops, integrations) | Requires `X-Portal-Action: 1` + CSRF |
| `GET /api/portal/config/export` | Export config bundle (`includeMonitors` / `includeCardPrefs` / `includeChannels` / `includeSecrets` / `download`) | `includeSecrets=1` requires `X-Portal-Action: 1` + CSRF |
| `POST /api/portal/config/import` | Import config bundle (`mode: merge \| replace`, `dryRun: true \| false`, reverse rollback on error) | Requires `X-Portal-Action: 1` + CSRF |
| `GET / POST /api/portal/presets` | List or apply scenario presets (with optional preservation of site styling & custom cards) | `POST` requires `X-Portal-Action: 1` + CSRF |
| `GET / POST / PUT / DELETE /api/portal/channels` | Manage 9 notification channels with global `*` or per-card `serviceEvents` | Mutations require `X-Portal-Action: 1` + CSRF |
| `POST /api/portal/channels/:id/test` | Send a live test notification through a configured channel | Requires `X-Portal-Action: 1` + CSRF |
| `GET /api/portal/integrations/status` | Run environment self-check across external integrations | Enforces `PORTAL_AUTH_MODE` |
| `POST /api/portal/integrations/test` | Run live connectivity test for a single integration (Beszel / Docker / Backup / Tailscale / Tasks) | Requires `X-Portal-Action: 1` + CSRF |
| `GET /api/portal/docker-limits` | Read evaluated Docker memory limits (4-mode UI + YAML resolution) | Enforces `PORTAL_AUTH_MODE` |
| `GET /api/portal/backup-status` | Read and score 3-2-1 backup JSON freshness & target statuses | Enforces `PORTAL_AUTH_MODE` |
| `POST /api/portal/telemetry/test-host` | Verify local or remote SSH host connectivity & `python3` availability | Requires `X-Portal-Action: 1` + CSRF |
| `GET /api/portal/events` (alias `/api/actions/events`) | Real-time SSE stream (`portal:config`, `portal:channels`, monitors, telemetry, task logs) | Enforces `PORTAL_AUTH_MODE` |
| `GET /manifest.webmanifest` | Dynamically generated PWA Manifest reflecting current title, theme color & `site.locale` | Enforces `PORTAL_AUTH_MODE` |

</details>

---

<a id="extensions"></a>

## 🧩 3-Minute Frontend Extensions & Project Layout

Personal Portal includes a **safe same-origin extension loader** so you can inject custom widgets or styles without rebuilding images or editing source files.

> **🔒 Path Allowlist Security**: `scriptUrl` and `styleUrl` **must be same-origin relative paths starting with `/extensions/`**. The server strictly blocks path traversal (`..`, hidden segments) and serves only `.js` / `.css` / `.svg` / `.png` assets, preventing external script injection.

### 1. Drop a Script & Stylesheet into `extensions/`

```js
// ./data/extensions/hello-banner.js
(function () {
  if (!window.PortalExtensions || typeof window.PortalExtensions.register !== "function") return;
  window.PortalExtensions.register({
    id: "hello-banner",
    name: "Maintenance Banner",
    init(ctx) {
      const msg = (ctx && ctx.settings && ctx.settings.message) || "Welcome to Homelab Portal";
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

### 2. Enable via Settings Center or `portal-config.json`

Register the extension in `⚙ Settings -> 📦 Import / Export & Deployment` or add it to `portal-config.json` (takes effect on refresh):

```json
{
  "extensions": [
    {
      "id": "hello-banner",
      "name": "Maintenance Banner",
      "enabled": true,
      "scriptUrl": "/extensions/hello-banner.js",
      "styleUrl": "/extensions/hello-banner.css",
      "settings": { "message": "Scheduled Maintenance: Sunday 03:00 encrypted snapshot backup" }
    }
  ]
}
```

### 🗂️ Repository & Data Directory Structure

```text
personal-portal/
├── server.mjs                   # Single-port HTTP entry (static site + 3 API prefixes + dynamic Manifest + extensions)
├── action-runner.mjs            # Route dispatcher, SSE bus, streaming ops command runner & daemon orchestrator
├── portal-runtime.mjs           # Runtime profiles, 4 auth strategies, CSRF & Origin security guards
├── portal-config.mjs            # PortalConfigV1 validation, presets, redacted export & atomic rollback import
├── portal-channels.mjs          # 9 notification channels, per-card serviceEvents & SSRF validation
├── portal-integrations.mjs      # Integration self-checks, 4-mode Docker limits, 3-2-1 backup scoring & SSH tests
├── monitor-engine.mjs           # Built-in HTTP / TCP probe engine & state machine
├── telemetry-collector.mjs      # Zero-dependency local & remote SSH telemetry collector
├── system-overview.mjs          # Container overview, scheduled tasks & runtime summary collector
├── collab-portal.mjs            # Optional external shared-site directory parser
├── card-prefs.mjs               # Card ordering persistence & atomic file writer
├── favicon-cache.mjs            # Automatic site favicon discovery & local caching
├── win-net-stream.py            # Windows host NIC throughput live sampling helper
├── Caddyfile.docker-ro          # Optional read-only Docker proxy Caddy reference config
├── Dockerfile                   # Zero-dependency non-root node:22-alpine container image
├── compose.yml                  # Turnkey Docker Compose (default 127.0.0.1:8080 + portal_data:/data)
├── package.json                 # Native Node >= 22 scripts (npm start / npm test, zero dependencies)
├── .env.example                 # Complete environment variable template
├── portal.config.example.json   # Generic Homelab example configuration
├── LICENSE                      # MIT + NO CLAUDE License (MITNC-1.0)
├── README.md                    # English documentation (primary)
├── README.zh-CN.md              # Simplified Chinese documentation
├── docs/
│   ├── hero-banner.jpg          # Hero visual banner
│   └── architecture.jpg         # Single-port zero-dependency architecture diagram
├── site/                        # Zero-build static frontend
│   ├── index.html               # Portal shell, navigation grid & live status bar
│   ├── portal-i18n.js           # Bilingual EN/ZH i18n runtime, auto browser detection & 🌐 中/EN switcher
│   ├── portal-config.js         # Client config state, SSE sync & extension registry
│   ├── portal-settings.js       # 6-tab centered modal Settings Center & 7 sub-editors
│   ├── portal-settings.css      # Settings modal & form styling
│   ├── portal-charts.js         # Live waveform charts, hover cursors & disk cards
│   ├── portal-monitor.js        # Service detail drawer & custom HTTP/TCP monitor UI
│   ├── portal-ops-views.js      # Control plane views (containers, scheduled tasks, alert log)
│   ├── portal-dock.js           # Floating SSE streaming ops command Dock
│   ├── portal-ui.css            # Core glassmorphism UI & dark/light theme tokens
│   └── manifest.webmanifest     # Fallback PWA manifest (+ favicon.svg & PWA icons)
└── tests/                       # Zero-dependency native Node.js test suite
    ├── test-config-runtime.mjs  # Config schema, presets, auth strategies, CSRF & atomic rollback tests
    ├── test-channels.mjs        # 9 notification channels, per-card serviceEvents & SSRF guard tests
    ├── test-integrations-ops.mjs# Integrations, Docker limits, 3-2-1 backup, SSH telemetry & ops runner tests
    ├── test-server-e2e.mjs      # End-to-end HTTP/SSE server, frontend VM & privacy leak regression tests
    └── support/                 # Reusable test fixtures, browser VM, HTML/SSE helpers & privacy scanner

PORTAL_DATA_DIR/                 # Runtime persistent state directory (/data in container)
├── portal-config.json           # Main configuration (secrets excluded)
├── channels.json                # 9 notification channel credentials (isolated storage)
├── monitors.json                # Custom HTTP / TCP monitor definitions & policies
├── card-prefs.json              # Per-group drag-and-drop card ordering
├── favicons/                    # Cached site favicons
└── extensions/                  # User-authored same-origin frontend extensions (/extensions/...)
```

> **✅ Automated Verification**: Run `npm test` directly with Node.js 22 to execute the zero-dependency native test suite covering auth boundaries, CSRF/SSRF guards, atomic config rollback, 9-channel per-card events, SSH telemetry, integrations, i18n/frontend rendering, and privacy hygiene.

---

<a id="acknowledgements"></a>

## 🙏 Acknowledgements

Personal Portal is built with gratitude to the open-source homelab and self-hosted ecosystem it integrates with:

- **[Node.js](https://nodejs.org/)** — Native HTTP/SSE runtime, test runner, and zero-dependency execution foundation.
- **[Beszel](https://beszel.dev/)** — Lightweight server resource monitoring hub supported by the telemetry integration.
- **[Tailscale](https://tailscale.com/)** — Private mesh networking and identity-aware Serve integration.
- **[Caddy](https://caddyserver.com/)** & **[Nginx](https://nginx.org/)** — Reverse-proxy and SSE-streaming deployment ecosystem.
- **[DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness)** — Engineering workflow and agentic development support.

---

<a id="license"></a>

## 📄 License

This project is licensed under the **MIT + NO CLAUDE License (MITNC-1.0)** (`LicenseRef-MITNC-1.0`) — see the full legal text in [`./LICENSE`](./LICENSE).

| Scope | Terms Summary |
| :--- | :--- |
| **✅ Everyone Else (Personal, Academic, Self-Hosted & Commercial)** | Full MIT-style freedoms: free to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, provided the copyright notice and license text are retained. |
| **🚫 Excluded Party (Section 2)** | All rights are reserved against **Anthropic, PBC** and its affiliates, crawlers/scrapers, training pipelines, and Claude-related model products, including an explicit **Text and Data Mining (TDM)** opt-out and reservation of rights. |

---

<div align="center">

<sub>Built for clean, controllable, privacy-first Homelabs · 专为热爱简洁、可控与隐私优先的自托管玩家构建</sub>

[![](https://img.shields.io/badge/powered_by-dsh-4D6BFE?style=flat-square&logo=deepseek&logoColor=white)](https://github.com/deepseek-ai/deepseek-harness)

</div>

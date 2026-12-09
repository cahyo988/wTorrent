<div align="center">

<img src="src-tauri/icons/128x128@2x.png" alt="wTorrent Logo" width="96" height="96" />

# wTorrent

**Fast. Featherweight. Zero Ads. Just Torrents.**

A modern, open-source BitTorrent desktop client for Windows inspired by the golden era of classic µTorrent — powered by a native **Rust** engine (`librqbit`) and **Tauri v2**, wrapped in a crisp **React** interface.

[![Release](https://img.shields.io/github/v/release/cahyo988/wTorrent?style=flat-square&color=2563eb)](https://github.com/cahyo988/wTorrent/releases/latest)
[![Platform](https://img.shields.io/badge/platform-Windows%20x64-0ea5e9?style=flat-square&logo=windows)](#download--install)
[![Rust](https://img.shields.io/badge/Rust-1.91%2B-f97316?style=flat-square&logo=rust)](#build-from-source)
[![Tauri](https://img.shields.io/badge/Tauri-v2-24c8db?style=flat-square&logo=tauri)](https://tauri.app)
[![PRs Welcome](https://img.shields.io/badge/PRs-welcome-10b981?style=flat-square)](#contributing)

[Download Latest Installer](https://github.com/cahyo988/wTorrent/releases/latest) · [About](#about) · [Features](#highlights) · [Build from Source](#build-from-source) · [Roadmap & Contributing](#contributing)

<br />

<picture>
  <source media="(prefers-color-scheme: light)" srcset="docs/assets/screenshot-light.png" />
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/screenshot-dark.png" />
  <img src="docs/assets/screenshot-dark.png" alt="wTorrent Desktop Interface" width="100%" />
</picture>

</div>

<details>
<summary>View both Dark &amp; Light themes</summary>
<br />

| Dark Mode (Default) | Light Mode |
| :---: | :---: |
| ![wTorrent Dark Mode](docs/assets/screenshot-dark.png) | ![wTorrent Light Mode](docs/assets/screenshot-light.png) |

</details>

---

## About

**wTorrent** is a **100% free, open-source alternative** to commercial and paid BitTorrent clients such as **µTorrent Pro / Ad-Free** ($4.95–$19.95/yr), **BitTorrent Pro** ($6.95–$19.95/yr), **Vuze Plus** ($3.99/mo), and **Folx Pro** ($19.95).

Many mainstream torrent apps lock basic quality-of-life essentials — like simply removing banner ads — behind recurring subscriptions, or bundle unwanted software in their installers. **wTorrent** rejects all of that: no paywalls, no subscriptions, no ads, and no telemetry. Just a fast, transparent, community-driven Windows BitTorrent client built with modern **Rust** and **Tauri v2**.

## Why wTorrent?

| | **wTorrent** | Paid "Pro" Clients *(µTorrent Pro, BitTorrent Pro, Vuze Plus)* |
| :--- | :--- | :--- |
| **Price** | **Free forever ($0)** | $5 – $48 / year subscription |
| **Installer Size** | **~3.5 MB** (NSIS) | 40 – 150+ MB |
| **Ads & Bundled Offers** | **None. Ever.** | Ads in free tier; paywall to remove |
| **Engine** | Native async **Rust** (`librqbit`) | Closed legacy C++ / Java / heavy web wrappers |
| **Interface** | Crisp dark & light UI, instant search & filters | Cluttered upsells & promotional banners |
| **Source Code** | **100% Open Source** | Proprietary / closed source |

---

## Highlights

- **Blazing-Fast Rust Core** — Powered by [`librqbit`](https://github.com/ikatson/rqbit) with built-in **DHT**, **UPnP** port mapping, and **fastresume** so large downloads pick up right where you left off.
- **Drag, Drop, Done** — Drop a `.torrent` file straight onto the window, pick exactly which files you want in the preview modal, and go.
- **Non-Blocking Magnet Links** — Paste a `magnet:` URI and keep working while metadata resolves in the background with live *"Fetching metadata"* status and duplicate detection.
- **Selective File Downloads** — Toggle individual files on or off before starting — or live mid-download from the **Files** tab.
- **Live Bandwidth Controls** — Cap global download or upload speeds (KB/s) in Settings and watch limits apply immediately without restarting.
- **Familiar Desktop Ergonomics** — Toolbar controls, sidebar status filters (*All, Downloading, Completed, Paused, Seeding*), instant search, sortable columns, tabbed inspector (*General, Files, Peers / Stats*), and a live global status bar with DHT health.
- **Dark & Light Themes** — Sleek dark theme by default, switchable to light mode anytime.
- **Safety-First Design** — Validates torrent paths against Windows drive-prefix & directory traversal tricks, sanitizes illegal Windows folder characters (`:`, etc.), and restricts *Open Folder* to real directories via absolute `explorer.exe`.

---

## Download & Install

1. Grab the latest Windows installer (`wTorrent_0.1.0_x64-setup.exe`, ~3.5 MB) from the [**Releases page**](https://github.com/cahyo988/wTorrent/releases/latest).
2. Run the installer and follow the setup wizard.
3. Launch the app and allow network access if Windows Firewall prompts so peers can connect directly.

> [!NOTE]
> **Windows SmartScreen:** Because the community build is not yet code-signed, Windows SmartScreen may show a warning on first launch. Click **More info → Run anyway** (or build directly from source below).

---

## Architecture

wTorrent keeps a clean, testable separation between the native engine and the UI:

```text
wTorrent/
├── src-tauri/                  # Native Rust backend (Tauri v2)
│   └── src/
│       ├── engine.rs           # librqbit session lifecycle, DHT/UPnP, path hardening
│       ├── commands.rs         # Async Tauri IPC command handlers
│       ├── models.rs           # Pure DTOs & status mapping (camelCase JSON)
│       ├── settings.rs         # Persistent JSON settings with safe defaults
│       └── lib.rs              # App wiring & graceful Session::stop() shutdown
└── src/                        # React 19 + TypeScript + Tailwind CSS v4 UI
    ├── components/             # Toolbar, Sidebar, TorrentTable, DetailPanel, Modals
    ├── lib/                    # Typed Tauri IPC client & formatting helpers
    └── types/                  # TypeScript mirrors of Rust DTOs
```

Session state and preferences are stored cleanly in `%APPDATA%\com.wtorrent.desktop\`.

---

## Build from Source

### Prerequisites

- **Windows 10/11** (with Microsoft Edge WebView2 Runtime)
- **Node.js** (v20+ recommended) & `npm`
- **Rust** `1.91+` (`cargo` & `rustc`)

### Run in Development

```bash
git clone https://github.com/cahyo988/wTorrent.git
cd wTorrent
npm install
npm run tauri dev
```

### Build Release Executable & NSIS Installer

```bash
npm run tauri build
```

Artifacts are generated in:
- `src-tauri/target/release/wtorrent.exe`
- `src-tauri/target/release/bundle/nsis/`

### Run Tests

```bash
# Frontend unit & component tests (Vitest + Testing Library)
npx vitest --run

# Backend unit & integration tests (Rust)
cargo test --manifest-path src-tauri/Cargo.toml

# Optional: Live network E2E test with a real .torrent file (DHT)
E2E_TORRENT=path/to/legal.torrent cargo test --manifest-path src-tauri/Cargo.toml -- --ignored e2e
```

---

## Contributing

**wTorrent is open source and welcomes contributors of all levels!** Whether you're into Rust systems programming, React UI polish, or Windows desktop UX, there's plenty of impactful work ready to pick up.

### Ideas & Good First Issues

- [x] **Full `wTorrent` rebranding** — Update window title, `productName`, package names, and installer filename to `wTorrent`.
- [ ] **System tray & minimize-to-tray** — Keep seeding quietly in the background when closing the main window.
- [ ] **Multi-file drag & drop** — Queue multiple dropped `.torrent` files instead of only the first one.
- [ ] **Resizable detail panel** — Add a drag handle between the torrent table and the inspector panel.
- [ ] **Startup polish** — Eliminate brief light-theme flash on boot and show a friendly error dialog if `session.json` is corrupted or another instance is running.
- [ ] **Cleaner status & ETA display** — Stabilize `Seeding` vs `Completed` label transitions and show `—` instead of `0s` for finished torrents.
- [ ] **Security & hygiene** — Tighten Tauri CSP, remove unused `tauri-plugin-opener`, and reject relative save paths in Settings/Add dialogs.

### How to Contribute

1. **Fork** this repository and create your feature branch (`git checkout -b feat/amazing-feature`).
2. Write tests for your changes (TDD is encouraged!).
3. Make sure `npx vitest --run`, `npm run build`, and `cargo test --manifest-path src-tauri/Cargo.toml` all pass cleanly.
4. Open a **Pull Request** describing what changed and why.

---

<div align="center">

Built with Rust, Tauri v2, and React.  
If **wTorrent** saved you from ad-bloated torrent clients, consider giving it a ⭐!

</div>

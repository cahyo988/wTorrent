# Torrent Desktop Application Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a lightweight, ad-free Windows desktop BitTorrent client modeled after classic uTorrent using Tauri v2, `librqbit` (Rust), and React/TypeScript.

**Architecture:** A Tauri v2 desktop app where the Rust backend (`src-tauri/`) owns a persistent `Arc<librqbit::Session>` and JSON `SettingsStore` under `%APPDATA%`, exposing typed IPC commands for torrent lifecycle, file selection, and settings. The React + TypeScript + Tailwind frontend (`src/`) polls live torrent snapshots every 1 second and renders a classic uTorrent layout (top toolbar, left status sidebar, main torrent table, bottom detail tabs, and status bar) with English UI and default dark theme.

**Tech Stack:** Rust 1.91 (`x86_64-pc-windows-msvc`), Tauri v2 (`tauri`, `tauri-plugin-dialog`, `tauri-plugin-opener`), `librqbit` 9.x, Tokio, Serde; React 19, TypeScript, Vite, Tailwind CSS, Lucide React, Vitest, React Testing Library.

**Spec:** `docs/superpowers/specs/2026-11-30-torrent-desktop-design.md`

## Global Constraints

- Target OS: Windows `x86_64` (`x86_64-pc-windows-msvc`) with WebView2.
- UI Language: English only (standard BitTorrent terms: `All`, `Downloading`, `Completed`, `Paused`, `Seeding`, `Add .torrent`, `Add Magnet`, `Pause`, `Resume`, `Remove`, `Open Folder`, `Settings`, `Name`, `Size`, `Progress`, `Status`, `Down Speed`, `Up Speed`, `ETA`, `Peers`).
- Default Theme: Dark mode, toggleable to Light mode in Settings.
- Close Behavior: Clicking window close (`X`) quits the app directly after gracefully shutting down `librqbit::Session` (no system tray, no background daemon).
- Adding Torrents: In-app only (toolbar buttons and drag-and-drop `.torrent` files); no OS file/protocol association.
- Delete Safety: *"Also delete downloaded files from disk"* checkbox in Remove dialog MUST default to unchecked (`false`).
- Persistence: `librqbit` session persistence and `settings.json` stored in Tauri's standard app data directory (`%APPDATA%`).

## Review Focus

1. **Malformed magnet URI or corrupt/missing `.torrent` file:** Backend must return a clear, actionable error string to the UI without panicking or leaving a broken torrent entry. *(Pinned in Task 3)*
2. **Missing or corrupt `settings.json` on startup:** Settings loader must fall back to default values (`Downloads` folder, dark theme, unlimited speeds) without crashing app startup. *(Pinned in Task 2)*
3. **Remove torrent dialog file-deletion safety:** Checkbox *"Also delete downloaded files from disk"* must default to `false` and only pass `deleteFiles: true` when explicitly checked. *(Pinned in Task 6)*
4. **Zero-byte / metadata-pending torrents and unknown speed/ETA:** Formatting and DTO mapping must never divide by zero, emit `NaN`, or panic when `total_bytes == 0` or `download_speed == 0`. *(Pinned in Tasks 2 & 4)*
5. **Graceful session shutdown on window close:** Closing the main window must invoke `session.stop()` so `librqbit` flushes persistence state cleanly before process exit. *(Pinned in Task 3)*

---

## File Structure

- `package.json`, `vite.config.ts`, `tsconfig.json`, `vitest.config.ts`, `index.html`: Frontend build, Tailwind, and Vitest configuration.
- `src-tauri/Cargo.toml`, `src-tauri/tauri.conf.json`, `src-tauri/build.rs`, `src-tauri/capabilities/default.json`: Tauri v2 backend manifest, capabilities, and Windows bundle config.
- `src-tauri/src/main.rs`, `src-tauri/src/lib.rs`: Tauri app bootstrap, managed state setup, graceful shutdown hook, and command registration.
- `src-tauri/src/settings.rs`: `AppSettings` struct and `SettingsStore` JSON persistence with default fallback.
- `src-tauri/src/models.rs`: Serializable IPC DTOs (`TorrentSummary`, `TorrentDetails`, `TorrentFileInfo`, `TorrentStatus`, `GlobalStats`, `TorrentPreview`) and pure mapping helpers.
- `src-tauri/src/engine.rs`: `TorrentEngine` wrapping `Arc<librqbit::Session>`, validation, previewing `.torrent` files, adding/pausing/resuming/deleting torrents, updating file selection, and stopping session cleanly.
- `src-tauri/src/commands.rs`: Thin `#[tauri::command]` handlers delegating to `TorrentEngine`, `SettingsStore`, and Explorer opener.
- `src/types/torrent.ts`: TypeScript types mirroring Rust IPC DTOs.
- `src/lib/format.ts`: Pure formatters (`formatBytes`, `formatSpeed`, `formatEta`, `formatProgress`) and `filterTorrents`.
- `src/lib/tauri.ts`: Typed `invoke` wrapper (`torrentApi`) for all backend IPC commands.
- `src/components/Toolbar.tsx`: Top action toolbar.
- `src/components/Sidebar.tsx`: Left status filter list with counts + search input.
- `src/components/TorrentTable.tsx`: Main uTorrent-style sortable/selectable table + right-click context menu.
- `src/components/DetailPanel.tsx`: Bottom tabbed panel (`General`, `Files`, `Peers / Stats`).
- `src/components/StatusBar.tsx`: Bottom global speed, active count, and DHT status bar.
- `src/components/AddTorrentModal.tsx`: `.torrent` preview & file-selection + save folder modal.
- `src/components/AddMagnetModal.tsx`: Magnet URI input + save folder modal.
- `src/components/RemoveTorrentModal.tsx`: Confirmation modal with unchecked-by-default delete-files option.
- `src/components/SettingsModal.tsx`: Default download directory, Dark/Light theme, and speed limits modal.
- `src/App.tsx`, `src/main.tsx`, `src/index.css`: Root layout, polling loop, drag-and-drop handler, theme synchronization.

---

### Task 1: Project Scaffolding & Tooling Setup

**Files:**
- Create: `.gitignore`, `package.json`, `tsconfig.json`, `vite.config.ts`, `vitest.config.ts`, `index.html`, `src/main.tsx`, `src/App.tsx`, `src/index.css`, `src/test/setup.ts`
- Create: `src-tauri/Cargo.toml`, `src-tauri/build.rs`, `src-tauri/tauri.conf.json`, `src-tauri/capabilities/default.json`, `src-tauri/src/main.rs`, `src-tauri/src/lib.rs`, `src-tauri/icons/icon.ico` (and `32x32.png`, `128x128.png`)
- Test: `src/App.test.tsx`

**Interfaces:**
- Produces: Working Vite + React + Tailwind + Vitest frontend and compilable Tauri v2 + `librqbit` Rust backend workspace.

- [ ] **Step 1: Initialize Git repository and `.gitignore`**

Run `git init` in `E:\Project\Torrent` and create `.gitignore` excluding `node_modules/`, `dist/`, `src-tauri/target/`, and `.DS_Store`.

- [ ] **Step 2: Scaffold frontend (`package.json`, Vite, Tailwind, TypeScript, Vitest)**

Create `package.json` with dependencies `react`, `react-dom`, `lucide-react`, `@tauri-apps/api`, `@tauri-apps/plugin-dialog`, `@tauri-apps/plugin-opener` and devDependencies `vite`, `@vitejs/plugin-react`, `typescript`, `tailwindcss`, `@tailwindcss/vite`, `@tauri-apps/cli`, `vitest`, `jsdom`, `@testing-library/react`, `@testing-library/jest-dom`, `@testing-library/user-event`, `@types/react`, `@types/react-dom`.
Run: `npm install`
Expected: Exit code 0, `node_modules/` populated.

- [ ] **Step 3: Scaffold Tauri v2 backend (`src-tauri/`)**

Create `src-tauri/Cargo.toml` with `tauri = "2"`, `tauri-plugin-dialog = "2"`, `tauri-plugin-opener = "2"`, `librqbit = "9"`, `tokio = { version = "1", features = ["full"] }`, `serde = { version = "1", features = ["derive"] }`, `serde_json = "1"`, `anyhow = "1"`, `dirs = "6"` (and `tempfile = "3"` under `[dev-dependencies]`).
Create `src-tauri/tauri.conf.json` (window title `"Torrent"`, default size `1180x760`, min size `900x560`, NSIS bundle target), `src-tauri/capabilities/default.json` (granting `core:default`, `dialog:default`, `opener:default`), `src-tauri/build.rs`, minimal icons, `src-tauri/src/main.rs`, and `src-tauri/src/lib.rs`.

- [ ] **Step 4: Write smoke test and verify both toolchains compile**

Create `src/App.test.tsx` asserting `<App />` renders without crashing.
Run: `npm test -- --run` and `cargo check --manifest-path src-tauri/Cargo.toml`
Expected: Vitest PASS (1 test) and `cargo check` exits 0 with zero errors.

- [ ] **Step 5: Commit**

```bash
git add -A
git commit -m "chore: scaffold Tauri v2 + librqbit + React desktop app"
```

---

### Task 2: Rust Settings Store & Domain Models

**Files:**
- Create: `src-tauri/src/settings.rs`
- Create: `src-tauri/src/models.rs`
- Modify: `src-tauri/src/lib.rs` (declare `pub mod settings; pub mod models;`)

**Interfaces:**
- Produces in `settings.rs`:
  - `pub struct AppSettings { pub default_download_dir: String, pub theme: String, pub download_limit_kbps: Option<u64>, pub upload_limit_kbps: Option<u64> }`
  - `pub struct SettingsStore` with `new(path: PathBuf) -> Self`, `load(&self) -> AppSettings`, `save(&self, settings: &AppSettings) -> Result<(), String>`
- Produces in `models.rs`:
  - `pub enum TorrentStatus { Downloading, Seeding, Paused, Completed, Checking, Error }`
  - `pub struct TorrentSummary { pub id: usize, pub name: String, pub info_hash: String, pub total_bytes: u64, pub downloaded_bytes: u64, pub uploaded_bytes: u64, pub progress: f64, pub status: TorrentStatus, pub download_speed_bps: u64, pub upload_speed_bps: u64, pub eta_seconds: Option<u64>, pub peers_connected: usize, pub peers_seen: usize, pub save_path: String, pub error: Option<String> }`
  - `pub struct TorrentFileInfo { pub index: usize, pub name: String, pub length: u64, pub downloaded_bytes: u64, pub progress: f64, pub included: bool }`
  - `pub struct TorrentDetails { pub summary: TorrentSummary, pub files: Vec<TorrentFileInfo> }`
  - `pub struct TorrentPreviewFile { pub index: usize, pub name: String, pub length: u64 }`
  - `pub struct TorrentPreview { pub name: String, pub info_hash: String, pub total_bytes: u64, pub files: Vec<TorrentPreviewFile> }`
  - `pub struct GlobalStats { pub download_speed_bps: u64, pub upload_speed_bps: u64, pub active_count: usize, pub total_count: usize, pub dht_enabled: bool }`
  - `pub struct TorrentListResponse { pub torrents: Vec<TorrentSummary>, pub global: GlobalStats }`
  - Pure helpers: `compute_progress(downloaded: u64, total: u64) -> f64`, `compute_eta(remaining_bytes: u64, speed_bps: u64) -> Option<u64>`, `derive_status(is_paused: bool, is_finished: bool, has_error: bool, is_initializing: bool, upload_speed_bps: u64) -> TorrentStatus`

- [ ] **Step 1: Write failing unit tests in `settings.rs` and `models.rs`**

In `src-tauri/src/settings.rs` (`#[cfg(test)]`):
- `test_load_missing_file_returns_defaults`: verifies missing `settings.json` returns `theme == "dark"`, `download_limit_kbps == None`, `upload_limit_kbps == None`, non-empty `default_download_dir`.
- `test_load_corrupt_json_falls_back_to_defaults`: writes `"{not valid json"` to temp file, verifies `load()` returns defaults without panicking.
- `test_save_and_reload_roundtrip`: saves custom settings (`theme: "light"`, `download_limit_kbps: Some(500)`) and verifies `load()` matches.

In `src-tauri/src/models.rs` (`#[cfg(test)]`):
- `test_compute_progress_handles_zero_total_and_clamps`: `compute_progress(0, 0) == 0.0`, `compute_progress(50, 100) == 50.0`, `compute_progress(150, 100) == 100.0`.
- `test_compute_eta_handles_zero_speed_and_zero_remaining`: `compute_eta(1000, 0) == None`, `compute_eta(0, 500) == Some(0)`, `compute_eta(1000, 250) == Some(4)`.
- `test_derive_status_priority`: error > paused > checking > finished(seeding vs completed) > downloading.

- [ ] **Step 2: Run `cargo test` to verify they fail**

Run: `cargo test --manifest-path src-tauri/Cargo.toml`
Expected: FAIL (modules/functions not implemented).

- [ ] **Step 3: Implement `settings.rs` and `models.rs`**

Implement `SettingsStore` (creating parent directories on `save`, normalizing invalid `theme` values back to `"dark"`) and all DTO structs (with `#[serde(rename_all = "camelCase")]` on all IPC structs and enums so TypeScript receives idiomatic `camelCase`) + pure helper functions in `models.rs`. Export both modules from `src-tauri/src/lib.rs`.

- [ ] **Step 4: Run `cargo test` to verify all unit tests pass**

Run: `cargo test --manifest-path src-tauri/Cargo.toml`
Expected: PASS (all 6+ unit tests green).

- [ ] **Step 5: Commit**

```bash
git add src-tauri/src/settings.rs src-tauri/src/models.rs src-tauri/src/lib.rs
git commit -m "feat(backend): add settings store and torrent domain models"
```

---

### Task 3: Rust `librqbit` Engine Service & Tauri IPC Commands

**Files:**
- Create: `src-tauri/src/engine.rs`
- Create: `src-tauri/src/commands.rs`
- Modify: `src-tauri/src/lib.rs` (wire managed `AppState`, register IPC commands, hook `WindowEvent::CloseRequested` to `engine.shutdown()`)

**Interfaces:**
- Consumes: `settings::{AppSettings, SettingsStore}`, `models::*`
- Produces in `engine.rs`:
  - `pub struct TorrentEngine` with:
    - `pub async fn new(default_output_dir: PathBuf, persistence_dir: PathBuf, settings: &AppSettings) -> Result<Self, String>`
    - `pub fn preview_torrent_file(&self, path: &str) -> Result<TorrentPreview, String>` (parses `.torrent` bytes via `librqbit` without adding to session)
    - `pub async fn add_torrent_file(&self, path: &str, output_folder: Option<String>, only_files: Option<Vec<usize>>) -> Result<TorrentSummary, String>`
    - `pub async fn add_magnet(&self, uri: &str, output_folder: Option<String>) -> Result<TorrentSummary, String>`
    - `pub fn list_torrents(&self) -> TorrentListResponse`
    - `pub fn get_torrent_details(&self, id: usize) -> Result<TorrentDetails, String>`
    - `pub async fn pause_torrent(&self, id: usize) -> Result<(), String>`
    - `pub async fn resume_torrent(&self, id: usize) -> Result<(), String>`
    - `pub async fn delete_torrent(&self, id: usize, delete_files: bool) -> Result<(), String>`
    - `pub async fn update_only_files(&self, id: usize, file_indices: Vec<usize>) -> Result<(), String>`
    - `pub async fn shutdown(&self)` (calls `session.stop().await`)
- Produces in `commands.rs` (all `#[tauri::command]`):
  - `preview_torrent_file(path: String)`
  - `add_torrent_file(path: String, output_folder: Option<String>, only_files: Option<Vec<usize>>)`
  - `add_magnet(uri: String, output_folder: Option<String>)`
  - `list_torrents()`
  - `get_torrent_details(id: usize)`
  - `pause_torrent(id: usize)`
  - `resume_torrent(id: usize)`
  - `delete_torrent(id: usize, delete_files: bool)`
  - `update_only_files(id: usize, file_indices: Vec<usize>)`
  - `open_folder(path: String)` (opens directory in Windows Explorer via `explorer.exe` after verifying path exists)
  - `get_settings()` / `save_settings(settings: AppSettings)`

- [ ] **Step 1: Write failing unit tests in `engine.rs`**

In `src-tauri/src/engine.rs` (`#[cfg(test)]`):
- `test_validate_magnet_uri_rejects_empty_and_non_magnet`: rejects `""`, `"http://example.com"`, `"magnet:invalid"` with descriptive error; accepts `"magnet:?xt=urn:btih:0123456789abcdef0123456789abcdef01234567"`.
- `test_preview_missing_or_corrupt_torrent_file_returns_err`: nonexistent path and corrupt bytes file both return `Err(...)` cleanly.
- `test_engine_init_list_unknown_id_and_shutdown`: creates `TorrentEngine` in a `TempDir` with DHT disabled for fast offline test, asserts `list_torrents().torrents.is_empty()`, asserts `get_torrent_details(999)` returns `Err`, asserts `delete_torrent(999, false)` returns `Err`, and calls `engine.shutdown().await` cleanly.

- [ ] **Step 2: Run `cargo test` to verify tests fail**

Run: `cargo test --manifest-path src-tauri/Cargo.toml`
Expected: FAIL (`engine` not implemented).

- [ ] **Step 3: Implement `engine.rs`, `commands.rs`, and wire `lib.rs`**

Implement `TorrentEngine` using `librqbit::Session::new_with_opts` with `SessionPersistenceConfig::Json { folder: Some(persistence_dir) }`, DHT enabled in production, and speed limits mapped from `AppSettings`.
Map `librqbit` stats into `TorrentSummary`, `TorrentDetails`, and `GlobalStats`.
Register all 12 commands in `lib.rs` and attach a window close handler that stops the `librqbit::Session` cleanly before exiting.

- [ ] **Step 4: Run `cargo test` and `cargo check` to verify pass**

Run: `cargo test --manifest-path src-tauri/Cargo.toml`
Expected: PASS (all settings, models, and engine tests green).

- [ ] **Step 5: Commit**

```bash
git add src-tauri/src/engine.rs src-tauri/src/commands.rs src-tauri/src/lib.rs
git commit -m "feat(backend): integrate librqbit engine and Tauri IPC commands"
```

---

### Task 4: Frontend Types, Formatting Utilities & Tauri API Client

**Files:**
- Create: `src/types/torrent.ts`
- Create: `src/lib/format.ts`
- Create: `src/lib/tauri.ts`
- Test: `src/lib/format.test.ts`

**Interfaces:**
- Consumes: Rust IPC command names and JSON schemas from Tasks 2 & 3.
- Produces:
  - `src/types/torrent.ts`: `TorrentStatus`, `TorrentSummary`, `TorrentFileInfo`, `TorrentDetails`, `TorrentPreview`, `GlobalStats`, `TorrentListResponse`, `AppSettings`, `StatusFilter` (`'all' | 'downloading' | 'completed' | 'paused' | 'seeding'`).
  - `src/lib/format.ts`: `formatBytes(bytes: number): string`, `formatSpeed(bps: number): string`, `formatEta(seconds: number | null): string`, `formatProgress(progress: number): string`, `filterTorrents(torrents: TorrentSummary[], filter: StatusFilter, query: string): TorrentSummary[]`, `countByFilter(torrents: TorrentSummary[]): Record<StatusFilter, number>`.
  - `src/lib/tauri.ts`: `torrentApi` object with typed async methods for all 12 IPC commands + `pickTorrentFile(): Promise<string | null>` and `pickDownloadFolder(defaultPath?: string): Promise<string | null>` using `@tauri-apps/plugin-dialog`.

- [ ] **Step 1: Write failing unit tests in `src/lib/format.test.ts`**

Tests:
- `formatBytes`: `0` -> `"0 B"`, `1024` -> `"1.0 KB"`, `1048576` -> `"1.00 MB"`, `1073741824` -> `"1.00 GB"`, negative/NaN -> `"0 B"`.
- `formatSpeed`: `0` -> `"0 B/s"`, `2048` -> `"2.0 KB/s"`.
- `formatEta`: `null` -> `"∞"`, `0` -> `"0s"`, `65` -> `"1m 5s"`, `3661` -> `"1h 1m"`.
- `filterTorrents` & `countByFilter`: filters by status (`downloading`, `completed`, `paused`, `seeding`, `all`) and case-insensitive name search.

- [ ] **Step 2: Run Vitest to verify tests fail**

Run: `npm test -- --run src/lib/format.test.ts`
Expected: FAIL (module not found).

- [ ] **Step 3: Implement `src/types/torrent.ts`, `src/lib/format.ts`, and `src/lib/tauri.ts`**

Implement exact TypeScript types matching Rust `serde` serialization (`snake_case` field names or consistent `camelCase` — use `#[serde(rename_all = "camelCase")]` in Rust `models.rs` and `settings.rs` so TypeScript uses idiomatic `camelCase`), pure formatting functions, and `torrentApi`.

- [ ] **Step 4: Run Vitest to verify tests pass**

Run: `npm test -- --run`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/types/torrent.ts src/lib/format.ts src/lib/format.test.ts src/lib/tauri.ts
git commit -m "feat(frontend): add torrent types, formatting helpers, and Tauri API client"
```

---

### Task 5: Core uTorrent-Style Main UI (Toolbar, Sidebar, Torrent Table, Status Bar)

**Files:**
- Create: `src/components/Toolbar.tsx`
- Create: `src/components/Sidebar.tsx`
- Create: `src/components/TorrentTable.tsx`
- Create: `src/components/StatusBar.tsx`
- Test: `src/components/TorrentTable.test.tsx`

**Interfaces:**
- Consumes: `src/types/torrent.ts`, `src/lib/format.ts`
- Produces:
  - `Toolbar({ selectedTorrent, onAddFile, onAddMagnet, onPause, onResume, onRemove, onOpenFolder, onOpenSettings })`
  - `Sidebar({ activeFilter, counts, searchQuery, onFilterChange, onSearchChange })`
  - `TorrentTable({ torrents, selectedId, onSelect, onPause, onResume, onRemove, onOpenFolder })`
  - `StatusBar({ global })`

- [ ] **Step 1: Write failing component tests in `src/components/TorrentTable.test.tsx`**

Tests:
- Renders empty state message when `torrents` is empty.
- Renders torrent rows with Name, formatted Size, Progress percentage, Status badge, Down/Up speeds, ETA, and Peers.
- Clicking a row calls `onSelect(torrent.id)`.
- Right-clicking a row opens context menu with Pause/Resume, Open Folder, and Remove actions.

- [ ] **Step 2: Run Vitest to verify tests fail**

Run: `npm test -- --run src/components/TorrentTable.test.tsx`
Expected: FAIL.

- [ ] **Step 3: Implement `Toolbar.tsx`, `Sidebar.tsx`, `TorrentTable.tsx`, and `StatusBar.tsx`**

Style cleanly with Tailwind CSS supporting both Dark (default) and Light themes (`dark:` classes controlled by root class). Keep dense, crisp desktop proportions inspired by classic uTorrent/qBittorrent.

- [ ] **Step 4: Run Vitest to verify tests pass**

Run: `npm test -- --run`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/components/Toolbar.tsx src/components/Sidebar.tsx src/components/TorrentTable.tsx src/components/StatusBar.tsx src/components/TorrentTable.test.tsx
git commit -m "feat(ui): add toolbar, sidebar filters, torrent table, and status bar"
```

---

### Task 6: Detail Panel, Modals, Full App Wiring & End-to-End Verification

**Files:**
- Create: `src/components/DetailPanel.tsx`
- Create: `src/components/AddTorrentModal.tsx`
- Create: `src/components/AddMagnetModal.tsx`
- Create: `src/components/RemoveTorrentModal.tsx`
- Create: `src/components/SettingsModal.tsx`
- Modify: `src/App.tsx`, `src/App.test.tsx`
- Test: `src/components/RemoveTorrentModal.test.tsx`

**Interfaces:**
- Consumes: `src/lib/tauri.ts`, `src/lib/format.ts`, all Task 5 components.
- Produces: Complete interactive desktop application in `src/App.tsx` with 1s polling loop, Tauri drag-and-drop `.torrent` listener, theme syncing, detail tabs (`General`, `Files` with per-file checkboxes, `Peers / Stats`), and all 4 modals.

- [ ] **Step 1: Write failing tests in `src/components/RemoveTorrentModal.test.tsx`**

Tests:
- Renders torrent name and confirmation prompt.
- Checkbox *"Also delete downloaded files from disk"* is **unchecked by default**.
- Clicking Remove without checking calls `onConfirm(false)`.
- Checking the box and clicking Remove calls `onConfirm(true)`.

- [ ] **Step 2: Run Vitest to verify tests fail**

Run: `npm test -- --run src/components/RemoveTorrentModal.test.tsx`
Expected: FAIL.

- [ ] **Step 3: Implement `DetailPanel.tsx`, all 4 modals, and wire `src/App.tsx`**

Implement:
- `DetailPanel.tsx`: Tabs `General` (info hash, save path, downloaded/uploaded, error banner), `Files` (list with per-file progress bar + checkbox triggering `torrentApi.updateOnlyFiles`, preventing empty selection with a helpful inline warning), `Peers / Stats`.
- `AddTorrentModal.tsx`: Displays previewed `.torrent` name, total size, selectable file checklist (Select All / Deselect All), and output folder picker.
- `AddMagnetModal.tsx`: Magnet URI textarea with inline validation + output folder picker.
- `RemoveTorrentModal.tsx`: Confirmation dialog with unchecked-by-default delete-files checkbox.
- `SettingsModal.tsx`: Default download folder picker, Dark/Light theme selector, optional download/upload speed limits (KB/s).
- `src/App.tsx`: Loads settings on mount, applies dark/light class to `document.documentElement`, polls `listTorrents()` every 1000ms (and `getTorrentDetails(selectedId)` when a torrent is selected), handles Tauri `tauri://drag-drop` events for `.torrent` files, shows toast notifications on errors.

- [ ] **Step 4: Run full verification suite (Rust tests + Frontend tests + Production build)**

Run:
1. `cargo test --manifest-path src-tauri/Cargo.toml` -> Expected: PASS
2. `npm test -- --run` -> Expected: PASS
3. `npm run build` -> Expected: PASS (clean TypeScript + Vite production bundle)
4. `cargo check --manifest-path src-tauri/Cargo.toml` -> Expected: PASS with 0 errors

- [ ] **Step 5: Commit**

```bash
git add src/components/ src/App.tsx src/App.test.tsx
git commit -m "feat(ui): complete detail panel, modals, and full app wiring"
```

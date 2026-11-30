# Desain Aplikasi Desktop Torrent (Tauri + `librqbit`)

**Tanggal:** 2026-11-30  
**Status:** Siap direview untuk persetujuan pengguna

---

## 1. Tujuan & Alasan (Intent & Why)

Membangun aplikasi desktop Windows seperti uTorrent yang bersih, ringan, tanpa iklan, dan fokus murni untuk mengunduh file torrent sehari-hari.

Pengguna ingin aplikasi yang langsung enak dipakai untuk mengunduh torrent (`.torrent` maupun `magnet:` link) dengan pemakaian memori rendah dan performa kencang khas aplikasi native, tanpa bloat atau fitur tambahan yang tidak perlu.

---

## 2. Goals, Non-Goals, dan Anti-Goals

### Goals
- Mengunduh file torrent secara stabil melalui protokol BitTorrent penuh (TCP, DHT, tracker, `magnet:` link, dan file `.torrent`).
- Tampilan desktop yang familiar seperti uTorrent klasik namun modern dan bersih (daftar torrent utama, filter status di kiri, panel detail di bawah, toolbar di atas).
- Kontrol penuh atas setiap unduhan: tambah (`.torrent` / magnet / drag-and-drop), pilih folder simpan, pilih file tertentu di dalam torrent, pause, resume, hapus (dari daftar saja atau beserta file di disk), dan buka folder tujuan di Windows Explorer.
- Daftar unduhan dan progresnya tersimpan otomatis (persistent) sehingga tetap ada saat aplikasi ditutup dan dibuka kembali.
- Ringan secara memori dan ukuran binary berkat backend Rust native + WebView2 bawaan Windows.

### Non-Goals
- Fitur RSS feed downloader, scheduler otomatis, remote Web UI, streaming video built-in, atau fitur pembuatan file `.torrent` baru.
- Integrasi cloud, akun pengguna, atau iklan/rekomendasi konten.
- Minimize to system tray / background daemon saat jendela ditutup (ditentukan: klik `X` langsung keluar dengan shutdown sesi yang rapi).
- Integrasi OS-level seperti asosiasi file `.torrent` di Windows Explorer atau handler protokol `magnet:` dari browser (ditentukan: penambahan torrent dilakukan di dalam aplikasi melalui tombol toolbar dan drag-and-drop).
- Dukungan lintas-OS (macOS/Linux) untuk tahap awal — fokus utama adalah Windows (x86_64).

### Anti-Goals (Kegagalan meski secara teknis berjalan)
- UI lag atau freeze saat mengunduh dengan kecepatan tinggi.
- Aplikasi meminta konfigurasi rumit sebelum pengguna bisa mengunduh torrent pertamanya.
- Data unduhan hilang saat aplikasi ditutup dan dibuka ulang.

---

## 3. Batasan Lingkungan (Constraints)

- **OS Target:** Windows (x86_64, `x86_64-pc-windows-msvc`), WebView2 sudah terpasang.
- **Toolchain tersedia:** Rust 1.91.0 (`cargo` + `rustc`), Node.js v24.11.0 + npm 11.6.1.
- **Workspace:** `E:\Project\Torrent` (proyek baru dari nol).

---

## 4. Pendekatan yang Dipertimbangkan (Approaches)

1. **Electron + WebTorrent (Node.js + React)**
   - *Trade-off:* Cepat dibangun dan minim masalah kompilasi native, tetapi konsumsi RAM lebih tinggi (~100–150 MB) dan ukuran bundle besar karena menyertakan Chromium.
2. **Tauri v2 + `librqbit` (Rust + React/TypeScript) — Dipilih Pengguna**
   - *Trade-off:* Sangat ringan (RAM kecil, binary kecil), engine BitTorrent native Rust (`librqbit`) kencang dan sudah mendukung DHT, magnet link, seleksi file, serta persistence bawaan. Waktu kompilasi Rust pertama lebih lama, namun hasil akhirnya paling sesuai untuk aplikasi downloader harian yang ringan.
3. **Python (PySide6 + `libtorrent`)**
   - *Trade-off:* Engine `libtorrent` sangat matang, tetapi paket pre-built untuk Python 3.12 di Windows sering bermasalah dan styling UI membutuhkan upaya lebih besar.

---

## 5. Desain Fungsional & Pengalaman Pengguna

> **Catatan:** Item yang diberi tanda *(usulan default)* adalah keputusan desain yang diusulkan untuk kelengkapan; pengguna dapat mengubahnya sebelum implementasi.

### 5.1 Bahasa & Tata Letak Utama (Layout)
- **Bahasa UI:** Bahasa Inggris (konsisten dengan istilah BitTorrent standar seperti uTorrent: *Downloading, Seeding, Paused, Completed, Peers, ETA*).
- **Struktur uTorrent klasik yang bersih:**
  - **Toolbar Atas:** Tombol `Add .torrent`, `Add Magnet`, `Pause`, `Resume`, `Remove`, `Open Folder`, dan `Settings`.
  - **Sidebar Kiri:** Filter status (`All`, `Downloading`, `Completed`, `Paused`, `Seeding`) dengan jumlah item di masing-masing kategori, serta kotak pencarian cepat berdasarkan nama torrent *(usulan default)*.
  - **Tabel Daftar Torrent (Tengah):** Kolom `Name`, `Size`, `Progress` (progress bar + persen), `Status`, `Down Speed`, `Up Speed`, `ETA`, dan `Peers`. Mendukung klik kanan (context menu) untuk aksi cepat *(usulan default)*.
  - **Panel Detail (Bawah):** Muncul saat sebuah torrent dipilih, berisi tab:
    - **General:** Info hash, folder penyimpanan, total terunduh/terunggah, status/pesan error.
    - **Files:** Daftar file dalam torrent dengan ukuran, progres masing-masing file, dan checkbox untuk memilih/membatalkan file tertentu yang ingin diunduh.
    - **Peers / Stats:** Jumlah peer aktif, koneksi, dan statistik sesi.
  - **Status Bar (Paling Bawah):** Kecepatan unduh & unggah global, jumlah torrent aktif, serta indikator status DHT.

### 5.2 Alur Tambah Torrent (In-App)
- **Dari File `.torrent`:** Klik tombol `Add .torrent` atau drag-and-drop file `.torrent` ke jendela aplikasi. Muncul dialog untuk memilih folder tujuan (default: folder Downloads pengguna) dan memilih file mana saja yang akan diunduh sebelum mulai.
- **Dari Magnet Link:** Klik `Add Magnet`, tempel tautan `magnet:?xt=...`, pilih folder tujuan, lalu mulai. Setelah metadata diterima, pengguna tetap bisa mengubah pilihan file di tab `Files`.

### 5.3 Manajemen Unduhan, Perilaku Tutup, & Persistence
- **Pause / Resume:** Dapat dilakukan per torrent.
- **Remove Torrent:** Menampilkan dialog konfirmasi dengan opsi checkbox *"Also delete downloaded files from disk"* (default: tidak dicentang, demi keamanan data pengguna *(usulan default)*).
- **Close Behavior:** Klik tombol `X` langsung menutup aplikasi dan menghentikan `librqbit::Session` secara rapi (tanpa minimize ke system tray).
- **Persistence & Distribusi:** Menggunakan mekanisme persistence bawaan `librqbit` serta file konfigurasi JSON di direktori data aplikasi standar Tauri (`%APPDATA%`), sehingga daftar torrent, status pause, dan progres otomatis dimuat kembali saat aplikasi dibuka. Format distribusi menggunakan build standar Tauri v2 Windows (menghasilkan `.exe` siap pakai dan installer NSIS lewat `tauri build`) *(keputusan builder)*.

### 5.4 Pengaturan (Settings) *(usulan default)*
- Folder unduhan default (dengan tombol pilih folder).
- Tema tampilan: Gelap / Terang (default: Gelap).
- Batas kecepatan unduh & unggah global (opsional, default: tidak dibatasi).

---

## 6. Arsitektur Teknis

```
+----------------------------------------------------------+
|  Frontend (React + TypeScript + Vite + Tailwind CSS)     |
|  - Toolbar, Sidebar Filter, Torrent Table, Detail Tabs   |
|  - Add Torrent / Magnet Modal, Settings Modal            |
|  - Tauri IPC (invoke) + polling/event update tiap 1 dtk  |
+---------------------------+------------------------------+
                            | Tauri v2 IPC
+---------------------------v------------------------------+
|  Backend (Rust / src-tauri)                              |
|  - AppState: Arc<librqbit::Session> + SettingsStore      |
|  - Commands: add_torrent_file, add_magnet, list_torrents |
|    get_torrent_details, pause, resume, delete,           |
|    update_only_files, open_folder, get/save_settings     |
|  - Persistence: librqbit session persistence + JSON cfg  |
+----------------------------------------------------------+
```

### Kontrak IPC Utama
- `add_torrent_file(path, output_folder, only_files?)` -> menambahkan torrent dari file lokal.
- `add_magnet(uri, output_folder)` -> menambahkan torrent dari magnet link.
- `list_torrents()` -> mengembalikan daftar ringkas semua torrent beserta statistik live (progres, speed, ETA, peers, status).
- `get_torrent_details(id)` -> mengembalikan detail lengkap termasuk daftar file dan progres per file.
- `pause_torrent(id)` / `resume_torrent(id)` -> menjeda atau melanjutkan torrent.
- `delete_torrent(id, delete_files)` -> menghapus torrent dari sesi (dan opsional menghapus file di disk).
- `update_only_files(id, file_indices)` -> memperbarui daftar file yang dipilih untuk diunduh.
- `open_folder(path)` -> membuka folder penyimpanan di Windows Explorer.
- `get_settings()` / `save_settings(settings)` -> membaca dan menyimpan konfigurasi aplikasi.

---

## 7. Yang Diserahkan ke Implementer (Left to the Builder)

- Pemilihan versi crate `librqbit` dan dependensi Tauri v2 yang kompatibel bersih dengan Rust 1.91 MSVC.
- Pilihan mekanisme pembaruan live UI (polling 1 detik dari frontend vs Tauri event emitter dari background task Rust).
- Detail styling visual (palet warna, tipografi, ikon SVG/Lucide, ukuran panel yang bisa di-resize).
- Struktur folder internal komponen React dan modul Rust.
- Strategi pengujian: unit test Rust untuk konversi state/settings/formatting, unit test frontend (Vitest) untuk helper & komponen utama, serta verifikasi end-to-end dengan torrent legal open-source (mis. file ISO Linux atau Big Buck Bunny).

# ExtraiFrame

**Turn videos into visual context for AI.**

[![MIT License](https://img.shields.io/badge/license-MIT-black.svg)](LICENSE)
[![Windows](https://img.shields.io/badge/platform-Windows-111111.svg)](#installation-end-user--windows)
[![100% Local & Offline](https://img.shields.io/badge/processing-100%25%20local%20%26%20offline-222222.svg)](#privacy--security)

> Ler em Português: [README.md](README.md)

**ExtraiFrame** is a free, open-source, **100% local and offline** desktop application designed to turn video recordings (especially software UIs, workflows, bugs, and demos) into **structured visual context packages** ready for any AI tool such as **Antigravity, Codex, Claude, ChatGPT, and Gemini**.

Unlike generic frame extractors, ExtraiFrame focuses on software UI workflows: detecting meaningful visual state transitions locally, removing redundant frames, and organizing chronological screenshots, timestamps, annotations, and editable AI instructions into clean packages without leaking personal host paths.

---

## Key Features

- **Video Import & Integrated Player**: Supports MP4, MOV, MKV, AVI, and WebM (multi-file picker and drag & drop), real technical metadata via FFprobe, interactive timeline, frame-by-frame stepping, `In`/`Out` range selection, automatic local proxy generation for WebView2-incompatible formats, and manual frame capture.
- **Native Screen Recording (Windows)**: Full screen (multi-monitor), specific window (captured via Windows DWM compositor bounds to avoid black frames on Chromium/Electron apps), or visual click-and-drag region selection on a live desktop preview; real **start, pause, resume, and stop** controls with lossless segment concatenation, live TopBar chronometer, and automatic import.
- **Smart Extraction for AI (100% Local)**: Constant-memory O(1) Rust visual analysis combining 64-bit `dHash`, noise-gated MAD, and an `8×5` regional SSIM grid tuned to detect subtle UI changes (modals, menus, toasts, error messages), with 7 editable profiles and redundancy reduction metrics.
- **Classic Extraction Modes**: Full (VFR-safe), time interval, exact frame count, and selected range, with pre-extraction disk/frame estimates, high-volume confirmation, real-time progress, and safe cancellation.
- **Virtualized Frame Gallery**: Responsive grid and list views powered by `@tanstack/react-virtual`, disk thumbnails, multi-select (`Ctrl+Click`, `Shift+Click`), non-destructive discard and restore, full-resolution lightbox zoom, side-by-side A/B comparison (`Δt`), important markers, and inline descriptions/notes.
- **AI Context Builder**: Dedicated workspace with 9 editable local templates (`pt-BR` and `en-US`), **export language independent from UI language**, live preview (`contexto.md`, `instrucoes.txt`, `manifesto.json`), clipboard copy, and structured exports (`README.md`, `contexto.md`, `instrucoes.txt`, `manifesto.json`, optional `mosaico.jpg`, and `frames/`) to a folder, dev project folder, or ZIP archive.
- **Mosaics (Contact Sheets) & Advanced Exports**: Configurable contact sheets with automatic multi-sheet splitting, numbering, timestamps, and descriptions; conventional exports in `PNG`, `JPG`, `WebP`, `ZIP`, and **chronological PDF 1.4** with proportional resizing and custom token-based naming.
- **Desktop-Grade UX**: Minimalist light/dark monochrome UI, bilingual (`pt-BR` default and `en-US`), and keyboard shortcuts.

---

## Installation (End User — Windows)

No manual setup of FFmpeg, FFprobe, Rust, Node.js, or `PATH` is required:

1. Visit [GitHub Releases](https://github.com/fastupsolucoes/extrai-frame/releases).
2. Download the Windows installer **`ExtraiFrame_<version>_x64-setup.exe`**.
3. Run the installer (creates Start Menu/Desktop shortcuts and uninstaller).
4. Launch **ExtraiFrame** — `ffmpeg.exe` and `ffprobe.exe` are bundled inside the application and work 100% offline.

---

## Privacy & Security

- **Zero cloud, zero accounts, zero telemetry**: your videos and frames never leave your computer.
- **No host path leakage**: exported context files (`README.md`, `contexto.md`, `instrucoes.txt`, `manifesto.json`, and `PDF`) contain only relative paths (`frames/...`) and the base video filename.
- **Read-only source preservation**: imported video files are never modified.
- **Safe process execution**: FFmpeg/FFprobe are always invoked via `Command::new` with explicit arguments (never a shell), under minimal Tauri capabilities.

See [SECURITY.md](SECURITY.md) for details.

---

## Building from Source

### Prerequisites

- **Node.js** 20+
- **Rust / Cargo** 1.77.2+ (`stable-x86_64-pc-windows-msvc`)
- **Visual Studio Build Tools (C++ MSVC)** on Windows
- **FFmpeg & FFprobe** installed locally (or placed in `src-tauri/binaries/`)

### Development & Verification

```powershell
npm.cmd install
npm.cmd run typecheck
npm.cmd run lint
npm.cmd run test
npm.cmd run build

cargo fmt --manifest-path src-tauri/Cargo.toml --check
cargo clippy --manifest-path src-tauri/Cargo.toml --all-targets -- -D warnings
cargo test --manifest-path src-tauri/Cargo.toml

npm.cmd run tauri:dev
```

### Building the Standalone Windows NSIS Installer

```powershell
powershell -ExecutionPolicy Bypass -File scripts/prepare-windows-binaries.ps1
npm.cmd run tauri:build
# Or fully offline variant (embeds WebView2 offline installer):
npm.cmd run tauri:build:offline
```

Output `.exe` installer: `src-tauri/target/release/bundle/nsis/`.

---

## License

ExtraiFrame's own source code is licensed under the [MIT License](LICENSE).
Bundled third-party components (including FFmpeg and FFprobe) are governed by their respective licenses documented in [THIRD_PARTY_LICENSES.md](THIRD_PARTY_LICENSES.md).

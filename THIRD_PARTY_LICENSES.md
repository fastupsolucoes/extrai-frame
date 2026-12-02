# Third-Party Licenses & Redistribution Notices — ExtraiFrame

The ExtraiFrame source code itself is licensed under the **MIT License** (see `LICENSE`).
Binary distributions of ExtraiFrame include and rely on open-source software components listed below. All respective copyrights, licenses, and redistribution obligations are preserved in full.

---

## 1. Bundled Media Binaries: FFmpeg & FFprobe

ExtraiFrame bundles standalone `ffmpeg.exe` and `ffprobe.exe` executables inside its Windows installer (`binaries/`) so end users can run the application 100% offline without installing external dependencies.

- **Project**: FFmpeg (`ffmpeg`, `ffprobe`)
- **Homepage & Source Code**: https://ffmpeg.org/ — https://git.ffmpeg.org/ffmpeg.git
- **Windows Prebuilt Distribution (Development / Release Packaging)**: Gyan.dev FFmpeg Builds (`https://www.gyan.dev/ffmpeg/builds/`) or BtbN FFmpeg Builds (`https://github.com/BtbN/FFmpeg-Builds`)
- **License**:
  - FFmpeg core is licensed under **GNU LGPL v2.1+**; builds compiled with `--enable-gpl` / `--enable-version3` (such as `libx264`, `libx265`) are distributed under **GNU GPL v3.0**.
  - **Important for Release Maintainers**:
    - ExtraiFrame invokes `ffmpeg.exe` and `ffprobe.exe` strictly as separate standalone child processes (`std::process::Command::new`), without static or dynamic library linking into the ExtraiFrame Rust binary.
    - When distributing a release installer containing a GPL-licensed build of FFmpeg/FFprobe, include the corresponding GNU GPL v3.0 license text and the exact build configuration / source code reference (written automatically by `scripts/prepare-windows-binaries.ps1` into `binaries/FFMPEG_BUILD_INFO.txt`) alongside the installer and in the installed directory, or use an LGPL-only build if GPL components are not required.
  - Full GNU GPL v3.0 text: https://www.gnu.org/licenses/gpl-3.0.txt
  - Full GNU LGPL v2.1 text: https://www.gnu.org/licenses/old-licenses/lgpl-2.1.txt

---

## 2. Core Rust Backend Crates

| Crate | License | Repository |
|---|---|---|
| `tauri` / `tauri-build` / `tauri-plugin-dialog` | MIT OR Apache-2.0 | https://github.com/tauri-apps/tauri |
| `serde` / `serde_json` | MIT OR Apache-2.0 | https://github.com/serde-rs/serde |
| `image` | MIT OR Apache-2.0 | https://github.com/image-rs/image |
| `zip` | MIT | https://github.com/zip-rs/zip2 |
| `thiserror` | MIT OR Apache-2.0 | https://github.com/dtolnay/thiserror |
| `uuid` | MIT OR Apache-2.0 | https://github.com/uuid-rs/uuid |
| `which` | MIT | https://github.com/harryfei/which-rs |

---

## 3. Core Frontend JavaScript / TypeScript Packages

| Package | License | Repository |
|---|---|---|
| `react` / `react-dom` | MIT | https://github.com/facebook/react |
| `vite` | MIT | https://github.com/vitejs/vite |
| `tailwindcss` | MIT | https://github.com/tailwindlabs/tailwindcss |
| `@radix-ui/react-dialog` / `react-slot` / `react-tooltip` | MIT | https://github.com/radix-ui/primitives |
| `@tanstack/react-virtual` | MIT | https://github.com/TanStack/virtual |
| `lucide-react` | ISC | https://github.com/lucide-icons/lucide |
| `i18next` / `react-i18next` | MIT | https://github.com/i18next/i18next |
| `clsx` / `tailwind-merge` / `class-variance-authority` | MIT / Apache-2.0 | npm registry |

---

## 4. Platform Runtime

- **Microsoft Edge WebView2 Runtime**: Proprietary runtime provided by Microsoft Corporation on Windows (`https://developer.microsoft.com/en-us/microsoft-edge/webview2/`). ExtraiFrame uses the system WebView2 runtime via Tauri 2.

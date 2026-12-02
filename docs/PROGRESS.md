# Progresso do Desenvolvimento — ExtraiFrame

Última atualização: 2026-12-02

## Estado Atual

- **Etapa 1 — Fundação**: **Concluída e validada integralmente** (frontend + backend Rust/Tauri 2 + FFmpeg/FFprobe reais)
- **Etapa em andamento**: **Etapa 2 — Importação e Reprodução**
- **Branch**: `main`

## Diagnóstico do Ambiente Local

Verificado em 2026-12-02 na máquina Windows de desenvolvimento:

| Ferramenta | Status | Versão |
|---|---|---|
| Node.js | Instalado | `v26.13.0` |
| npm | Instalado | `11.20.0` (via `npm.cmd`) |
| Git | Instalado | `2.55.0.windows.4` |
| WebView2 Runtime | Instalado | `158.0.4370.45` |
| Rust / Cargo (`rustup`) | Instalado | `1.100.1` (`stable-x86_64-pc-windows-msvc`) |
| Visual Studio 2022 Build Tools (MSVC) | Instalado | `C:\Program Files (x86)\Microsoft Visual Studio\2022\BuildTools` |
| FFmpeg / FFprobe (`Gyan.FFmpeg`) | Instalado | `9.1-full_build` |

## Etapas Concluídas

### Etapa 1 — Fundação *(Concluída)*
- Documentação permanente (`AGENTS.md`, `docs/*`) e `.gitignore` completo.
- Frontend React 19 + Vite 6 + TypeScript strict + Tailwind CSS v4 + Radix UI + i18next (`pt-BR` e `en-US` com paridade validada) + tema claro/escuro/sistema.
- Shell desktop minimalista (TopBar, Sidebar, WorkspaceView, InspectorPanel, StatusBar, SettingsView, HelpDialog) com atalhos de teclado.
- Abstração `ProcessingEngine` desacoplada do Tauri.
- Backend Tauri 2 + Rust com capacidades mínimas, configuração NSIS standalone, validação de caminhos/extensões (`path_guard.rs`), descoberta segura de binários FFmpeg/FFprobe (`ffmpeg.rs`) e leitura de metadados reais (`probe.rs`).
- Verificações aprovadas:
  - `npm.cmd run typecheck` (0 erros)
  - `npm.cmd run lint` (0 erros, 0 warnings)
  - `npm.cmd run test` (7/7 testes Vitest)
  - `npm.cmd run build` (bundle `dist/` gerado)
  - `cargo fmt --check`, `cargo check`, `cargo clippy --all-targets -- -D warnings` (0 warnings)
  - `cargo test` (9/9 testes, incluindo vídeo MP4 gerado localmente com `ffmpeg` e inspecionado via `ffprobe`)
  - `cargo build` (binário desktop `extrai-frame.exe` compilado com sucesso)

## Em Andamento

### Etapa 2 — Importação e Reprodução
- Seleção nativa de múltiplos vídeos e drag & drop.
- Validação de formatos (MP4, MOV, MKV, AVI, WebM) e metadados reais via FFprobe.
- Player de vídeo integrado com timeline, quadro a quadro, velocidade, intervalo in/out, volume, zoom e proxy local automático quando necessário.
- Captura manual de frames via FFmpeg com marcadores clicáveis na linha do tempo.

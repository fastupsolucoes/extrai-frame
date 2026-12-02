# Progresso do Desenvolvimento — ExtraiFrame

Última atualização: 2026-12-02

## Estado Atual

- **Etapa atual**: Etapa 1 — Fundação *(Frontend verificado; backend Rust/Tauri aguardando instalação de Rust, MSVC Build Tools e FFmpeg na máquina local para compilação e testes nativos)*
- **Branch**: `main`

## Diagnóstico do Ambiente Local

Verificado em 2026-12-02 na máquina Windows de desenvolvimento:

| Ferramenta | Status | Observação |
|---|---|---|
| Node.js | Instalado (`v26.13.0`) | Pronto |
| npm | Instalado (`11.20.0`) | Usar `npm.cmd` no PowerShell devido à ExecutionPolicy |
| Git | Instalado (`2.55.0.windows.4`) | Repositório conectado a `fastupsolucoes/extrai-frame` |
| WebView2 Runtime | Instalado (`158.0.4370.45`) | Pronto para Tauri 2 no Windows |
| WinGet | Disponível | Pode instalar Rustup, VS Build Tools e FFmpeg |
| Rust / Cargo (`rustc`, `cargo`, `rustup`) | **Ausente** | Bloqueia compilação e `cargo test` em `src-tauri/` |
| Visual Studio C++ Build Tools (MSVC) | **Ausente** | Linker obrigatório para Rust/Tauri 2 no Windows |
| FFmpeg / FFprobe | **Ausente no PATH** | Necessário para teste de execução real de probe/extração |

## Concluído e Verificado (Etapa 1)

- Repositório verificado e `LICENSE` MIT preservada na raiz.
- `.gitignore` configurado para mídias locais, segredos, artefatos de build, caches e diretórios temporários.
- Documentação permanente criada: `AGENTS.md`, `docs/PROJECT_CONTEXT.md`, `docs/ARCHITECTURE.md`, `docs/IMPLEMENTATION_PLAN.md`, `docs/DECISIONS.md`, `docs/PROGRESS.md`.
- Frontend configurado com React 19, Vite 6, TypeScript (`strict: true`), Tailwind CSS v4, Radix UI, Lucide, i18next, ESLint 9 e Vitest 3.
- Identidade visual desktop minimalista monocromática (tema claro, escuro e sistema com persistência local).
- Internacionalização completa (`pt-BR` padrão e `en-US`) sem strings hardcoded nos componentes e com idioma do contexto exportado independente do idioma da UI.
- Shell desktop estruturado (TopBar, Sidebar, WorkspaceView, InspectorPanel, StatusBar, SettingsView, HelpDialog) com atalhos de teclado (`Ctrl+B`, `Ctrl+I`, `Ctrl+,`, `Ctrl+Shift+T`).
- Abstração `ProcessingEngine` (`src/engine/`) desacoplada do Tauri, pronta para testes e futura versão web.
- Backend Tauri 2 + Rust estruturado (`src-tauri/`) com:
  - `capabilities/default.json` mínimo (`core:default`).
  - `security/path_guard.rs`: validação estrita de extensões de vídeo e caminhos de binários.
  - `engine/ffmpeg.rs`: descoberta em 3 níveis (custom -> bundled -> PATH) e execução segura sem shell (`Command::new` + `CREATE_NO_WINDOW`).
  - `engine/probe.rs`: inspeção real via `ffprobe` com parsing estruturado de metadados técnicos.
  - Comandos IPC `check_media_tools` e `probe_video`, mais testes unitários Rust prontos para execução.

## Verificações Executadas

| Verificação | Resultado | Detalhe |
|---|---|---|
| `npm.cmd run typecheck` | Passou | 0 erros (`tsc --noEmit`) |
| `npm.cmd run lint` | Passou | 0 erros, 0 warnings (`eslint .`) |
| `npm.cmd run test` | Passou | 3 arquivos, 7/7 testes passando (Vitest) |
| `npm.cmd run build` | Passou | Bundle de produção Vite gerado em `dist/` |
| `cargo test --manifest-path src-tauri/Cargo.toml` | **Pendente** | `cargo`/`rustc` e MSVC Build Tools não instalados no ambiente |
| `npm.cmd run tauri:dev` | **Pendente** | Aguardando toolchain Rust + MSVC + FFmpeg |

## Pendências e Limitações Conhecidas

1. Instalar **Rustup** (`Rustlang.Rustup`), **Visual Studio 2022 Build Tools** com workload Desktop C++ (`Microsoft.VisualStudio.2022.BuildTools`) e **FFmpeg** (`Gyan.FFmpeg`) para habilitar compilação do `src-tauri`, execução de `cargo test` e validação integrada do app desktop.
2. Após compilar o backend Rust pela primeira vez, validar `check_media_tools` e `probe_video` com um vídeo local real e encerrar formalmente o aceite completo da Etapa 1 antes de iniciar a Etapa 2.

## Próximas Atividades

1. Instalar pré-requisitos nativos no Windows e executar `cargo check`, `cargo test` e `npm.cmd run tauri:dev`.
2. Iniciar **Etapa 2 — Importação e Reprodução** (diálogo nativo + drag & drop de múltiplos vídeos, validação real via `probe_video`, player integrado com timeline, quadro a quadro, proxy local quando necessário e captura manual).

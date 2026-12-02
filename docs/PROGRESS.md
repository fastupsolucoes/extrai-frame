# Progresso do Desenvolvimento — ExtraiFrame

Última atualização: 2026-12-02

## Estado Atual

- **Etapa 1 — Fundação**: **Concluída e validada integralmente**
- **Etapa 2 — Importação e Reprodução**: **Concluída e validada integralmente**
- **Próxima etapa**: **Etapa 3 — Motor de Extração**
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
- Frontend React 19 + Vite 6 + TypeScript strict + Tailwind CSS v4 + Radix UI + i18next (`pt-BR` e `en-US`) + tema claro/escuro/sistema.
- Shell desktop minimalista (TopBar, Sidebar, WorkspaceView, InspectorPanel, StatusBar, SettingsView, HelpDialog) com atalhos de teclado.
- Abstração `ProcessingEngine`, backend Tauri 2 + Rust com capacidades mínimas, empacotamento NSIS standalone e descoberta/probe seguros de FFmpeg/FFprobe.

### Etapa 2 — Importação e Reprodução *(Concluída)*
- **Importação real de vídeos**: diálogo nativo (`tauri-plugin-dialog` com permissão mínima `dialog:allow-open`), suporte a múltiplos arquivos e drag & drop global da janela Tauri com overlay visual.
- **Validação e Metadados FFprobe**: verificação de extensões (MP4, MOV, MKV, AVI, WebM), tratamento explícito de arquivos corrompidos ou sem faixa de vídeo e exibição real de nome, tamanho, duração, resolução, FPS, codec, formato e modo de reprodução.
- **Player integrado e Timeline**: reprodução/pausa (`Space`), velocidades (`0.25x` a `2x`), linha do tempo com scrubbing, navegação quadro a quadro (`,`/`.`), salto `-5s`/`+5s` (setas), marcação de intervalo `In`/`Out` (`I`/`O`), volume/mudo (`M`), visualização ampliada e marcadores clicáveis de frames capturados.
- **Proxy local seguro**: geração automática de proxy MP4 H.264 (`yuv420p`, `+faststart`) em `%TEMP%/extraiframe/<session_id>/proxies/` somente para formatos incompatíveis com WebView2, preservando o vídeo original intacto e limpando a sessão ao encerrar o app.
- **Captura manual de frames**: extração via FFmpeg (`C` ou botão dedicado) salvando PNG em resolução original + miniatura JPEG em disco servida por `assetProtocol` com escopo dinâmico restrito (ADR-009).

## Verificações Executadas (Etapa 2)

| Verificação | Resultado | Detalhe |
|---|---|---|
| `npm.cmd run typecheck` | Passou | 0 erros (`tsc --noEmit`) |
| `npm.cmd run lint` | Passou | 0 erros, 0 warnings (`eslint .`) |
| `npm.cmd run test` | Passou | 4 suites, 11/11 testes (Vitest) |
| `npm.cmd run build` | Passou | Bundle de produção Vite gerado em `dist/` |
| `cargo fmt --check` | Passou | Formatação Rust padronizada |
| `cargo clippy --all-targets -- -D warnings` | Passou | 0 warnings |
| `cargo test` | Passou | 14/14 testes Rust (incluindo probe real e captura real PNG + miniatura com vídeo gerado por FFmpeg 9.1) |
| `cargo build` | Passou | Binário desktop `extrai-frame.exe` compilado |

## Próximas Atividades

1. **Etapa 3 — Motor de Extração**: implementar extração completa, por intervalo, por quantidade e por trecho (`In`/`Out`) em background no Rust, com emissão de eventos de progresso, cancelamento limpo e geração de miniaturas em disco.
2. **Etapa 4 — Extração Inteligente para IA**: algoritmos perceptuais/estruturais locais em Rust otimizados para mudanças em interfaces de software.

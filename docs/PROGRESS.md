# Progresso do Desenvolvimento — ExtraiFrame

Última atualização: 2026-12-02

## Estado Atual

- **Etapa 1 — Fundação**: **Concluída e validada integralmente**
- **Etapa 2 — Importação e Reprodução**: **Concluída e validada integralmente**
- **Etapa 3 — Motor de Extração**: **Concluída e validada integralmente**
- **Etapa 4 — Extração Inteligente para IA**: **Concluída e validada integralmente**
- **Etapa 5 — Galeria de Frames**: **Concluída e validada integralmente**
- **Etapa 6 — Contexto para IA *(Marco do MVP)***: **Concluída e validada integralmente**
- **Etapa 7 — Exportações Avançadas e Mosaicos**: **Concluída e validada integralmente**
- **Etapa 8 — Gravação de Tela (Windows)**: **Concluída e validada integralmente**
- **Etapa 9 — Validação, Open-Source e Distribuição Standalone (`.exe`)**: **Concluída e validada integralmente (v0.1.0 pronta para Release)**
- **Próxima ação**: **Revisão final do mantenedor e autorização explícita para `git push` / publicação no GitHub Releases**
- **Branch**: `main`

## Diagnóstico do Ambiente Local

| Ferramenta | Status | Versão |
|---|---|---|
| Node.js / npm | Instalado | `v26.13.0` / `11.20.0` (`npm.cmd`) |
| Git | Instalado | `2.55.0.windows.4` |
| WebView2 Runtime | Instalado | `158.0.4370.45` |
| Rust / Cargo (`rustup`) | Instalado | `1.100.1` (`stable-x86_64-pc-windows-msvc`) |
| Visual Studio 2022 Build Tools (MSVC) | Instalado | `C:\Program Files (x86)\Microsoft Visual Studio\2022\BuildTools` |
| FFmpeg / FFprobe (`Gyan.FFmpeg`) | Instalado | `9.1-full_build` |

## Etapas Concluídas

### Etapa 1 — Fundação *(Concluída)*
- Documentação permanente (`AGENTS.md`, `docs/*`), `.gitignore`, React 19 + Vite 6 + TypeScript strict + Tailwind CSS v4 + i18next (`pt-BR`/`en-US`) + tema claro/escuro/sistema + shell desktop + Tauri 2 + FFmpeg/FFprobe seguros + empacotamento NSIS standalone.

### Etapa 2 — Importação e Reprodução *(Concluída)*
- Importação nativa de múltiplos vídeos e drag & drop, validação e metadados reais via FFprobe, player integrado com timeline, quadro a quadro, intervalo `In`/`Out`, proxy local automático em sessão temporária e captura manual de frames com marcadores clicáveis.

### Etapa 3 — Motor de Extração *(Concluída)*
- Extração completa (com suporte a VFR), por intervalo, por quantidade e por trecho selecionado; resolução proporcional e qualidade (`PNG`, `JPG`, `WebP`); estimativa pré-extração com confirmação para alto volume; progresso real com tempo decorrido/ETA, cancelamento seguro e limpeza de temporários.

### Etapa 4 — Extração Inteligente para IA *(Concluída)*
- Análise visual local em Rust em streaming O(1) (`160×90` gray + `dHash` 64-bit + MAD filtrado + grade regional `8×5` com SSIM local), remoção de duplicados, filtro opcional de frames escuros, 7 perfis ajustáveis e estatísticas reais de redução de redundância.

### Etapa 5 — Galeria de Frames *(Concluída)*
- **Virtualização real** em grade responsiva e lista com `@tanstack/react-virtual` (ADR-012) servindo miniaturas em disco via `assetProtocol`.
- **Curadoria não destrutiva**: seleção individual e múltipla (`Ctrl+Click`, `Shift+Click`, selecionar todos), descarte sem alterar vídeo original/arquivos em disco e restauração individual, em lote ou total.
- **Inspeção e comparação**: modal de ampliação em resolução original (`FrameLightboxDialog`) com navegação por setas, zoom 100%/ajustar e edição inline; modal de comparação lado a lado (`FrameCompareDialog`) com slots A/B, troca de lados e `Δt`.
- **Organização e anotações**: ordenação (cronológica crescente/decrescente, relevância visual, importantes primeiro), filtros (ativos/descartados/todos, origem, importantes, anotados, busca por texto), marcação de importantes e editor lateral de descrições individuais e observações pronto para a Etapa 6.

### Etapa 6 — Contexto para IA *(Marco do MVP — Concluída)*
- **Workspace dedicado (`AiContextWorkspace`)**: edição de título, objetivo, descrição geral, instruções para a IA e informações complementares com 9 modelos locais editáveis em `pt-BR` e `en-US` (Análise de interface, Relatório de bug, Replicação de funcionalidade, Melhorias de design, Análise de UX, Documentação de sistema, Análise de fluxo, Criação de tutorial e Personalizado).
- **Idioma independente**: alternância direta entre `pt-BR` e `en-US` para o contexto exportado sem alterar o idioma da interface, com pré-visualização em tempo real em abas (`contexto.md`, `instrucoes.txt`, `manifesto.json`).
- **Curadoria final no pacote**: inclusão/exclusão de frames, filtro rápido de importantes, reordenação manual com reset cronológico, limite máximo de imagens, estimativa de tamanho e edição sincronizada de descrições/observações.
- **Exportação segura e privada em Rust (`context_export.rs`, ADR-013)**: geração de `README.md`, `contexto.md`, `instrucoes.txt`, `manifesto.json` e `frames/` apenas com caminhos relativos (zero caminhos absolutos do host), suporte a pasta de contexto, pasta de projeto, pacote ZIP (`zip` crate), Markdown isolado, JSON isolado, cópia de instruções para clipboard, conversão/redimensionamento opcional (`PNG`/`JPG`/`WebP`, `original`/`1080p`/`720p`/`480p`), sanitização de nomes contra path traversal/nomes reservados Windows e diálogo de confirmação antes de sobrescrever destinos existentes.

### Etapa 7 — Exportações Avançadas e Mosaicos *(Concluída)*
- **Gerador de Mosaicos (`MosaicsWorkspace` + `mosaic.rs` + `bitmap_font.rs`, ADR-014)**: pré-visualização visual paginada em tempo real; colunas (`1–6`), limite de imagens por folha com divisão automática em múltiplas folhas (`mosaico_01`, `mosaico_02`...), largura legível por célula (`320`–`800px`), espaçamento, margens, fundo customizável, toggles de cabeçalho/numeração/timestamps/descrições, formatos `JPG`/`PNG`/`WebP` e exportação como imagem única, pasta ou ZIP. Inclui também toggle opcional para embutir `mosaico.jpg` diretamente no pacote de **Contexto para IA**.
- **Exportação Convencional e PDF (`ExportsWorkspace` + `conventional_export.rs` + `pdf_export.rs`)**: exportação em pasta (`PNG`, `JPG`, `WebP`), pacote `ZIP` e documento `PDF 1.4` nativo (1 frame paisagem ou 2 frames retrato A4 por página com cabeçalho técnico sem caminhos do host, timestamps e observações), redimensionamento proporcional, nomenclatura customizada com tokens (`{prefix}`, `{video}`, `{index}`, `{timestamp}`, `{source}`), pré-visualização instantânea dos nomes e confirmação explícita de sobrescrita.

### Etapa 8 — Gravação de Tela (Windows) *(Concluída)*
- **Captura nativa Windows (`screen_capture.rs`, ADR-015)**: enumeração Win32 de monitores conectados e janelas visíveis, captura instantânea de prévia do desktop e gravação segmentada segura via FFmpeg `gdigrab` (tela inteira/monitor, janela específica via DWM sem tela preta em apps Chromium/Electron, e região selecionada com arraste interativo e presets).
- **Controles completos e importação automática (`ScreenRecorderDialog` + `TopBar`)**: iniciar, pausar, retomar, finalizar (concatenação lossless de segmentos em MP4 H.264) e cancelar/descartar; cronômetro em tempo real e indicador ativo persistente na barra superior; importação automática do vídeo gravado para a sessão ativa e encerramento seguro ao sair do aplicativo.

### Etapa 9 — Validação, Open-Source e Distribuição Standalone *(Concluída — v0.1.0)*
- **Documentação open-source e comunidade**: `README.md` (`pt-BR`), `README.en.md` (`en-US`), `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`, `SECURITY.md`, `CHANGELOG.md`, `ROADMAP.md`, `THIRD_PARTY_LICENSES.md` e templates de Issue/PR em `.github/`.
- **CI/CD GitHub Actions**: `.github/workflows/ci.yml` (typecheck, lint, testes frontend/Rust, `fmt`, `clippy`) e `.github/workflows/release-windows.yml` (empacotamento Windows NSIS standalone + SHA-256).
- **Empacotamento Standalone Windows (ADR-016)**: `scripts/prepare-windows-binaries.ps1`, `tauri.conf.json` (NSIS LZMA bilíngue, atalhos, desinstalador, `LICENSE`, `THIRD_PARTY_LICENSES.md`, `binaries/ffmpeg.exe`, `binaries/ffprobe.exe` e `binaries/FFMPEG_BUILD_INFO.txt`) e variante totalmente offline `src-tauri/tauri.offline.conf.json` (`npm.cmd run tauri:build:offline`).
- **Instalador gerado e validado**: `src-tauri/target/release/bundle/nsis/ExtraiFrame_0.1.0_x64-setup.exe` (`123,75 MiB`, SHA-256 `e6900ceb9baa54ecc00d1ca37ac3401d1b87f5d21e8d97a4b5efa7b354770ee6`), com validação real de execução dos binários embutidos sem FFmpeg/FFprobe no `PATH`.

## Verificações Executadas (Etapa 9 — Release v0.1.0)

| Verificação | Resultado | Detalhe |
|---|---|---|
| `cargo fmt --check` | Passou | Formatação Rust consistente |
| `cargo clippy --all-targets -- -D warnings` | Passou | 0 warnings |
| `cargo test --manifest-path src-tauri/Cargo.toml` | Passou | 36/36 testes Rust (incluindo prioridade de binários embutidos e execução real sem FFmpeg no `PATH`) |
| `npm.cmd run typecheck` | Passou | 0 erros (`tsc --noEmit`) |
| `npm.cmd run lint` | Passou | 0 erros, 0 warnings (`eslint .`) |
| `npm.cmd run test` | Passou | 6 suites, 22/22 testes Vitest (paridade 100% `pt-BR`/`en-US` e todos os fluxos ponta a ponta) |
| `npm.cmd run tauri:build` | Passou | Instalador standalone `ExtraiFrame_0.1.0_x64-setup.exe` (123,75 MiB) + `SHA256SUMS.txt` gerados |

## Próximas Atividades

1. Testar a instalação do `.exe` gerado (`ExtraiFrame_0.1.0_x64-setup.exe`), se desejar também em uma VM/máquina Windows limpa, e autorizar o `git push` + publicação da tag `v0.1.0` no GitHub Releases.

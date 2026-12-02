# Progresso do Desenvolvimento — ExtraiFrame

Última atualização: 2026-12-02

## Estado Atual

- **Etapa 1 — Fundação**: **Concluída e validada integralmente**
- **Etapa 2 — Importação e Reprodução**: **Concluída e validada integralmente**
- **Etapa 3 — Motor de Extração**: **Concluída e validada integralmente**
- **Próxima etapa**: **Etapa 4 — Extração Inteligente para IA**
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
- Documentação permanente (`AGENTS.md`, `docs/*`), `.gitignore`, React 19 + Vite 6 + TypeScript strict + Tailwind CSS v4 + i18next (`pt-BR`/`en-US`) + tema claro/escuro/sistema + shell desktop + Tauri 2 + FFmpeg/FFprobe seguros.

### Etapa 2 — Importação e Reprodução *(Concluída)*
- Importação nativa de múltiplos vídeos e drag & drop, validação e metadados reais via FFprobe, player integrado com timeline, quadro a quadro, intervalo `In`/`Out`, proxy local automático em sessão temporária e captura manual de frames com marcadores clicáveis.

### Etapa 3 — Motor de Extração *(Concluída)*
- **Métodos reais via FFmpeg**: extração completa (todos os frames com suporte a VFR), por intervalo de tempo, por quantidade de imagens e por trecho selecionado (`In`/`Out` com submodos intervalo, quantidade e todos).
- **Resolução e qualidade**: redimensionamento proporcional sem upscaling (`original`, `1080p`, `720p`, `480p`), formatos `PNG`, `JPG` (`mjpeg -strict unofficial`) e `WebP` (`libwebp`) com controle de qualidade.
- **Estimativa prévia**: cálculo de quantidade estimada de frames, espaço em disco temporário e dimensões de saída antes de iniciar, com alerta e diálogo de confirmação obrigatória para extração completa ou alto volume.
- **Execução assíncrona, progresso e cancelamento**: eventos `extraction://progress` em tempo real (barra de progresso, frames processados, tempo decorrido e ETA), cancelamento seguro encerrando o processo FFmpeg e removendo imediatamente os arquivos temporários parciais, geração simultânea de miniaturas em disco (`filter_complex split=2`) e carregamento progressivo na interface (sem Base64 nem carga integral na RAM).

## Verificações Executadas (Etapa 3)

| Verificação | Resultado | Detalhe |
|---|---|---|
| `npm.cmd run typecheck` | Passou | 0 erros (`tsc --noEmit`) |
| `npm.cmd run lint` | Passou | 0 erros, 0 warnings (`eslint .`) |
| `npm.cmd run test` | Passou | 4 suites, 12/12 testes Vitest (incluindo confirmação de extração completa e execução assíncrona) |
| `npm.cmd run build` | Passou | Bundle de produção Vite gerado em `dist/` |
| `cargo fmt --check` | Passou | Formatação Rust padronizada |
| `cargo clippy --all-targets -- -D warnings` | Passou | 0 warnings |
| `cargo test` | Passou | 20/20 testes Rust cobrindo MP4 (H.264), WebM (VP9 720p→480p), MKV (480p 25fps), MKV VFR real (10fps→30fps), PNG/JPG/WebP, caminhos com espaços/acentos, cancelamento durante processamento e limpeza de temporários |
| `cargo build` | Passou | Binário desktop `extrai-frame.exe` compilado |

## Próximas Atividades

1. **Etapa 4 — Extração Inteligente para IA**: heurísticas visuais locais em Rust (hash perceptual, comparação de regiões/luminosidade/estrutura voltada para mudanças de UI), remoção de duplicados, filtro opcional de frames escuros, perfis predefinidos ajustáveis e testes com gravações/sequências simulando interfaces de software.

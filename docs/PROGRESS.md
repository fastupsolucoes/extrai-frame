# Progresso do Desenvolvimento — ExtraiFrame

Última atualização: 2026-12-02

## Estado Atual

- **Etapa 1 — Fundação**: **Concluída e validada integralmente**
- **Etapa 2 — Importação e Reprodução**: **Concluída e validada integralmente**
- **Etapa 3 — Motor de Extração**: **Concluída e validada integralmente**
- **Etapa 4 — Extração Inteligente para IA**: **Concluída e validada integralmente**
- **Próxima etapa**: **Etapa 5 — Galeria de Frames**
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
- Extração completa (com suporte a VFR), por intervalo, por quantidade e por trecho selecionado; configuração de resolução proporcional e qualidade (`PNG`, `JPG`, `WebP`); estimativa pré-extração com confirmação para alto volume; progresso real com tempo decorrido/ETA, cancelamento seguro e limpeza de temporários.

### Etapa 4 — Extração Inteligente para IA *(Concluída)*
- **Análise visual local em Rust (`smart_vision.rs`)**: streaming em baixa resolução (`160×90` grayscale, O(1) de RAM) combinando `dHash` 64-bit, diferença global filtrada contra ruído de compressão, grade regional `8×5` com SSIM local (especializada em detectar modais, menus, notificações, formulários e mensagens de erro), remoção de duplicados por limite de similaridade e filtro opcional de frames escuros (ADR-011).
- **7 Perfis configuráveis**: *Interfaces e sistemas* (padrão), *Identificação de bugs*, *Tutoriais*, *Vídeos gerais*, *Contexto compacto para IA*, *Contexto detalhado para IA* e *Personalizado* (qualquer ajuste manual alterna automaticamente para personalizado mantendo todos os parâmetros editáveis).
- **Interface e transparência**: método **Inteligente para IA** como padrão recomendado, fase `Analisando mudanças visuais` no progresso e na barra de status, resumo estatístico real de redução de redundância, preservação de capturas manuais e indicação clara de heurísticas visuais locais.

## Verificações Executadas (Etapa 4)

| Verificação | Resultado | Detalhe |
|---|---|---|
| `npm.cmd run typecheck` | Passou | 0 erros (`tsc --noEmit`) |
| `npm.cmd run lint` | Passou | 0 erros, 0 warnings (`eslint .`) |
| `npm.cmd run test` | Passou | 4 suites, 13/13 testes Vitest (incluindo padrão Inteligente, troca de perfis e resumo de redução) |
| `npm.cmd run build` | Passou | Bundle de produção Vite gerado em `dist/` |
| `cargo fmt --check` | Passou | Formatação Rust padronizada |
| `cargo clippy --all-targets -- -D warnings` | Passou | 0 warnings |
| `cargo test` | Passou | 25/25 testes Rust (incluindo simulação real de vídeo de interface UI com tela base → modal → toast de erro → troca de página, filtro de frames escuros, cap `max_frames` cronológico e cancelamento na fase de análise) |
| `cargo build` | Passou | Binário desktop `extrai-frame.exe` compilado |

## Próximas Atividades

1. **Etapa 5 — Galeria de Frames**: visualização em grade e lista virtualizada, seleção individual/múltipla, descarte não destrutivo e restauração, comparação lado a lado, ampliação, ordenação, filtros, marcação de importantes, descrições individuais e observações.

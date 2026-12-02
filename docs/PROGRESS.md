# Progresso do Desenvolvimento — ExtraiFrame

Última atualização: 2026-12-02

## Estado Atual

- **Etapa 1 — Fundação**: **Concluída e validada integralmente**
- **Etapa 2 — Importação e Reprodução**: **Concluída e validada integralmente**
- **Etapa 3 — Motor de Extração**: **Concluída e validada integralmente**
- **Etapa 4 — Extração Inteligente para IA**: **Concluída e validada integralmente**
- **Etapa 5 — Galeria de Frames**: **Concluída e validada integralmente**
- **Etapa 6 — Contexto para IA *(Marco do MVP)***: **Concluída e validada integralmente**
- **Próxima etapa**: **Etapa 7 — Exportações Avançadas e Mosaicos**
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

## Verificações Executadas (Etapa 6)

| Verificação | Resultado | Detalhe |
|---|---|---|
| `cargo fmt --check` | Passou | Formatação Rust consistente |
| `cargo clippy --all-targets -- -D warnings` | Passou | 0 warnings |
| `cargo test --manifest-path src-tauri/Cargo.toml` | Passou | 27/27 testes Rust (incluindo sanitização de slugs, exportação pasta/ZIP em `pt-BR` e `en-US`, guarda de sobrescrita e verificação de zero vazamento de caminhos do host) |
| `cargo build --manifest-path src-tauri/Cargo.toml` | Passou | Binário desktop compilado |
| `npm.cmd run typecheck` | Passou | 0 erros (`tsc --noEmit`) |
| `npm.cmd run lint` | Passou | 0 erros, 0 warnings (`eslint .`) |
| `npm.cmd run test` | Passou | 5 suites, 18/18 testes Vitest (incluindo templates, privacidade das pré-visualizações e fluxo completo da Etapa 6 com sobrescrita) |
| `npm.cmd run build` | Passou | Bundle de produção Vite gerado em `dist/` |

## Próximas Atividades

1. **Etapa 7 — Exportações Avançadas e Mosaicos**: gerador de mosaicos (Contact Sheets) configurável (colunas, imagens por mosaico, resolução legível, espaçamento, margens, fundo, numeração, timestamps, descrições e divisão automática em múltiplos mosaicos) e exportações convencionais em JPG, PNG, WebP, ZIP e PDF com redimensionamento proporcional e nomenclatura customizada.

# Progresso do Desenvolvimento — ExtraiFrame

Última atualização: 2026-12-02

## Estado Atual

- **Etapa 1 — Fundação**: **Concluída e validada integralmente**
- **Etapa 2 — Importação e Reprodução**: **Concluída e validada integralmente**
- **Etapa 3 — Motor de Extração**: **Concluída e validada integralmente**
- **Etapa 4 — Extração Inteligente para IA**: **Concluída e validada integralmente**
- **Etapa 5 — Galeria de Frames**: **Concluída e validada integralmente**
- **Próxima etapa**: **Etapa 6 — Contexto para IA *(Marco do MVP)***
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

## Verificações Executadas (Etapa 5)

| Verificação | Resultado | Detalhe |
|---|---|---|
| `npm.cmd run typecheck` | Passou | 0 erros (`tsc --noEmit`) |
| `npm.cmd run lint` | Passou | 0 erros, 0 warnings (`eslint .`) |
| `npm.cmd run test` | Passou | 4 suites, 14/14 testes Vitest (incluindo fluxo completo da Galeria: anotações, lista, comparação lado a lado, descarte e restauração) |
| `npm.cmd run build` | Passou | Bundle de produção Vite gerado em `dist/` |
| Backend Rust (Etapa 4, inalterado) | Válido | 25/25 testes Rust + 0 warnings Clippy |

## Próximas Atividades

1. **Etapa 6 — Contexto para IA *(Marco do MVP)***: workspace dedicado com título, objetivo, descrição geral, instruções editáveis com 9 modelos locais, idioma independente do contexto exportado, ordem dos frames, estrutura organizada (`README.md`, `contexto.md`, `instrucoes.txt`, `manifesto.json`, `frames/` sem caminhos absolutos do host), exportação para pasta, pacote ZIP, Markdown/JSON, cópia de instruções para área de transferência e exportação direta para pasta de projeto.

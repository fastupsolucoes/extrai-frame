# AGENTS.md — Guia de Contexto para Agentes de IA no ExtraiFrame

Este documento é a referência primária para qualquer agente de IA (Antigravity, Codex, Claude, etc.) que trabalhe neste repositório.

## 1. Sobre o Projeto

- **Nome**: ExtraiFrame (manter exatamente igual em todos os idiomas)
- **Slogan**: Transforme vídeos em contexto para IA
- **Repositório**: `https://github.com/fastupsolucoes/extrai-frame`
- **Licença**: MIT (preservar `LICENSE` na raiz)
- **Natureza**: Aplicativo desktop gratuito, open-source, 100% local e offline.
- **Objetivo**: Transformar gravações de vídeo (especialmente interfaces, fluxos e bugs de software) em pacotes de contexto visual estruturado (frames relevantes, timestamps, descrições, instruções, Markdown, JSON, mosaicos, ZIP) prontos para uso em qualquer ferramenta de IA.

## 2. Documentação Permanente

Consulte sempre os arquivos em `docs/` antes de tomar decisões ou iniciar uma nova etapa:

- `docs/PROJECT_CONTEXT.md` — Visão de produto, requisitos, restrições e não-objetivos.
- `docs/ARCHITECTURE.md` — Arquitetura do sistema, separação de camadas, IPC Tauri, segurança e abstração de motor.
- `docs/IMPLEMENTATION_PLAN.md` — Plano incremental em 9 etapas e critérios de aceite.
- `docs/DECISIONS.md` — Registro de decisões técnicas (ADRs) com justificativas e trade-offs.
- `docs/PROGRESS.md` — Estado atual, etapas concluídas, limitações, ambiente e próximos passos.

## 3. Regras Obrigatórias de Desenvolvimento

1. **Privacidade e Offline-first**:
   - Nenhum envio de arquivos para servidores externos.
   - Nenhuma telemetria, analytics, login ou banco remoto.
   - Nenhuma integração com APIs pagas ou APIs diretas de IA.
   - Nenhuma importação de links externos (YouTube, Instagram, TikTok, etc.).
   - Nunca incluir caminhos absolutos do sistema do usuário ou dados pessoais nos arquivos de contexto exportados.

2. **Segurança**:
   - Executar FFmpeg/FFprobe sempre via argumentos explícitos (`Command::new`), **nunca** via shell (`cmd /c`, `sh -c`).
   - Validar extensões, existência e caminhos de arquivos no backend Rust.
   - Nunca expor execução arbitrária de comandos do sistema ao frontend.
   - Manter permissões do Tauri (`capabilities/default.json`) estritamente mínimas.
   - Preservar sempre o arquivo de vídeo original intacto (read-only).

3. **Qualidade e Verificação**:
   - Não simular funcionalidades apresentando-as como prontas.
   - Não usar dados fictícios para esconder falhas ou ausências de implementação.
   - Não declarar etapas concluídas sem rodar testes, lint, typecheck e verificação de build correspondentes.
   - Não realizar `git push` sem autorização explícita do mantenedor.

4. **Internacionalização (i18n)**:
   - Idioma padrão: `pt-BR`. Idioma alternativo: `en-US`.
   - **Proibido** texto de interface hardcoded em componentes React. Toda string visível deve vir de `src/i18n/locales/{pt-BR,en-US}/*.json`.
   - O idioma do contexto exportado deve ser configurável independentemente do idioma da UI.

5. **Design e UX**:
   - Aparência de software desktop profissional, minimalista e funcional (preto, branco e tons de cinza; tema claro e escuro).
   - Evitar excesso de cards, gradientes chamativos, ícones decorativos, bordas excessivamente arredondadas e textos prolixos.
   - Priorizar densidade de informação bem organizada, atalhos de teclado e responsividade entre resoluções de monitor.

6. **Desempenho**:
   - Processamento assíncrono em background no Rust com eventos de progresso e suporte a cancelamento.
   - Nunca carregar todos os frames em memória simultaneamente; nunca usar Base64 para imagens grandes.
   - Usar miniaturas em disco + virtualização na galeria.

7. **Organização de Código**:
   - TypeScript rigoroso (`strict: true`, sem `any` desnecessário).
   - Componentes focados e pequenos; lógica de processamento isolada atrás da interface `ProcessingEngine` (`src/engine/`).
   - Manter `docs/PROGRESS.md` e `docs/DECISIONS.md` atualizados ao concluir cada etapa.

8. **Distribuição Standalone (Usuário Final Windows)**:
   - O usuário final deve baixar e executar **apenas o instalador `.exe` (NSIS)**, sem precisar instalar FFmpeg, FFprobe, Rust, Node.js ou configurar variáveis de ambiente/PATH.
   - Empacotar FFmpeg e FFprobe junto ao aplicativo e utilizá-los preferencialmente a partir do diretório interno da instalação (sem depender do PATH).
   - Configurar o instalador NSIS com atalhos, desinstalador, tratamento automático do WebView2 e avaliação de opção de instalador totalmente offline.
   - Respeitar integralmente licenças e obrigações de redistribuição das dependências (ex.: aviso de licença e referência de código-fonte do FFmpeg).
   - Validar o instalador em ambiente Windows limpo antes da publicação na Etapa 9.

## 4. Comandos Principais (Windows PowerShell)

> Nota: Caso a ExecutionPolicy do PowerShell bloqueie `npm.ps1`, utilize `npm.cmd`.

- `npm.cmd run dev` — Servidor de desenvolvimento Vite (frontend).
- `npm.cmd run build` — Build de produção do frontend.
- `npm.cmd run typecheck` — Verificação estática de tipos TypeScript (`tsc --noEmit`).
- `npm.cmd run lint` — Verificação de lint (ESLint).
- `npm.cmd run test` — Testes unitários do frontend (Vitest).
- `npm.cmd run tauri:dev` — Execução integrada Tauri 2 + Vite (requer Rust + MSVC Build Tools).
- `npm.cmd run tauri:build` — Build do aplicativo desktop e instalador Windows.
- `cargo test --manifest-path src-tauri/Cargo.toml` — Testes unitários do backend Rust.

# Plano de Implementação Incremental — ExtraiFrame

O desenvolvimento segue 9 etapas incrementais. Cada etapa deve deixar o aplicativo em estado compilável, testado e documentado antes de avançar.

## Etapa 1 — Fundação *(Concluída e validada)*
- [x] Verificação do ambiente e inventário de ferramentas
- [x] Criação do `.gitignore` e documentação permanente (`AGENTS.md`, `docs/*`)
- [x] Configuração do frontend (React 19, Vite, TypeScript strict, Tailwind CSS, Vitest, ESLint)
- [x] Configuração do backend Tauri 2 + Rust com capacidades mínimas e empacotamento NSIS standalone
- [x] Identidade visual minimalista (tema claro e escuro com persistência local)
- [x] Internacionalização completa com `i18next` (`pt-BR` padrão e `en-US`, sem textos hardcoded)
- [x] Shell desktop com barra superior, menu lateral, área principal, inspector e barra inferior
- [x] Abstração `ProcessingEngine` + integração real de detecção e probe com FFmpeg e FFprobe no Rust
- [x] Validação nativa completa (`cargo fmt`, `cargo check`, `cargo clippy`, `cargo test` com vídeo real gerado via FFmpeg, `cargo build`)

## Etapa 2 — Importação e Reprodução *(Concluída e validada)*
- [x] Seleção de arquivos locais via diálogo nativo (`tauri-plugin-dialog`) e drag & drop (múltiplos vídeos)
- [x] Validação de formatos (MP4, MOV, MKV, AVI, WebM) e detecção de arquivos corrompidos/incompatíveis
- [x] Leitura e exibição de metadados técnicos reais via FFprobe (nome, tamanho, duração, resolução, FPS, codec, formato)
- [x] Player de vídeo integrado: play/pause, velocidade, timeline interativa, quadro a quadro, avanço/retrocesso, intervalo in/out, volume/mudo, visualização ampliada
- [x] Estratégia de proxy local automático em sessão temporária para formatos incompatíveis com WebView2 (sem alterar o original, com limpeza ao encerrar)
- [x] Captura manual de frames via FFmpeg (PNG em resolução original + miniatura JPEG em disco) com marcadores clicáveis na linha do tempo

## Etapa 3 — Motor de Extração
- Extração completa, por intervalo, por quantidade e por trecho (in/out)
- Execução assíncrona em background com emissão de progresso Rust -> React
- Cancelamento limpo de operações em andamento
- Gerenciamento de diretório temporário por sessão e geração de miniaturas em disco

## Etapa 4 — Extração Inteligente para IA
- Algoritmos locais em Rust (sem APIs externas): hash perceptual (dHash/pHash), comparação de luminosidade/regiões, diferença estrutural voltada para mudanças em UI (modais, menus, formulários, notificações, erros)
- Remoção de frames duplicados e filtro opcional de frames escuros
- Perfis configuráveis: Interfaces e sistemas, Identificação de bugs, Tutoriais, Vídeos gerais, Contexto compacto para IA, Contexto detalhado para IA, Personalizado
- Preservação garantida de frames capturados manualmente
- Testes automatizados com sequências sintéticas simulando mudanças de interface

## Etapa 5 — Galeria de Frames
- Visualização em grade e lista com virtualização (`@tanstack/react-virtual`)
- Miniaturas sob demanda, numeração cronológica e timestamps
- Seleção individual/múltipla, selecionar todos, descarte não destrutivo e restauração
- Comparação lado a lado, ampliação, ordenação, filtros, marcação de importantes
- Edição de descrições individuais e observações por frame

## Etapa 6 — Contexto para IA *(Marco do MVP)*
- Workspace dedicado **Contexto para IA** com título, objetivo, descrição geral, instruções e informações complementares
- Templates locais editáveis de instruções (análise de interface, bugs, reprodução, design, UX, documentação, fluxos, tutoriais, personalizado)
- Seletor independente do idioma do contexto exportado (`pt-BR` / `en-US`)
- Geração estruturada: `README.md`, `contexto.md`, `instrucoes.txt`, `manifesto.json`, `frames/` (somente caminhos relativos, sem vazamento de caminhos do host)
- Exportação para pasta, pacote ZIP, cópia de instruções para clipboard e exportação direta para pasta de projeto
- Estimativa de tamanho, limite de imagens, resolução e qualidade

## Etapa 7 — Exportações Avançadas e Mosaicos
- Gerador de Mosaicos (Contact Sheets) configurável (colunas, imagens por mosaico, resolução legível, espaçamento, margens, fundo, numeração, timestamps, descrições, divisão automática em múltiplos mosaicos)
- Exportação convencional em JPG, PNG, WebP, ZIP e PDF com redimensionamento proporcional e nomenclatura customizada

## Etapa 8 — Gravação de Tela (Windows)
- Captura nativa no Windows (tela inteira, janela específica, região selecionada) usando backend nativo/FFmpeg `gdigrab` ou Windows Graphics Capture
- Controles de iniciar, pausar, retomar e finalizar, cronômetro e indicador ativo
- Importação automática do vídeo gravado para o fluxo principal

## Etapa 9 — Validação, Open-Source e Distribuição
- Documentação open-source completa (`README.md`, `README.en.md`, `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`, `SECURITY.md`, `CHANGELOG.md`, `ROADMAP.md`, `THIRD_PARTY_LICENSES.md`, templates de issues/PR)
- GitHub Actions (CI para lint, typecheck, testes frontend/Rust e build Windows)
- Testes de desempenho com vídeos grandes, revisão de segurança e revisão visual
- Empacotamento Windows standalone via instalador NSIS (`.exe`) com:
  - FFmpeg e FFprobe embutidos e priorizados sem depender do PATH
  - Atalhos (Menu Iniciar / Área de Trabalho) e desinstalador
  - Verificação/instalação automática do WebView2 e avaliação de opção totalmente offline
  - Verificação de integridade (SHA-256) dos binários distribuídos e cumprimento das licenças de terceiros
- Validação do instalador `.exe` em ambiente Windows limpo (sem ferramentas de desenvolvimento e sem FFmpeg previamente instalado), operando 100% offline
- Preparação para publicação no GitHub Releases

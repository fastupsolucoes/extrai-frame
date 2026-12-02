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

## Etapa 3 — Motor de Extração *(Concluída e validada)*
- [x] Extração completa (todos os frames com suporte a VFR), por intervalo, por quantidade e por trecho selecionado (`In`/`Out` com submodos intervalo/quantidade/todos)
- [x] Configuração de resolução proporcional (`original`, `1080p`, `720p`, `480p`), formato (`PNG`, `JPG`, `WebP`) e qualidade
- [x] Estimativa pré-extração de frames e espaço em disco com confirmação obrigatória para extração completa e alto volume
- [x] Execução assíncrona em background no Rust com barra de progresso real, contagem de frames, tempo decorrido e ETA (`extraction://progress`)
- [x] Cancelamento seguro com encerramento do processo FFmpeg e limpeza imediata dos arquivos temporários parciais
- [x] Geração simultânea de miniaturas em disco (`filter_complex split=2`) e carregamento progressivo na interface sem sobrecarregar memória
- [x] Validação automatizada com múltiplos formatos (MP4, WebM VP9, MKV), VFR, caminhos com espaços/acentos, cancelamento e limpeza de temporários

## Etapa 4 — Extração Inteligente para IA *(Concluída e validada)*
- [x] Algoritmos visuais locais em Rust em streaming O(1) de memória (sem APIs externas): hash perceptual `dHash` 64-bit, diferença global filtrada contra ruído de compressão, análise em grade regional `8×5` com SSIM local (otimizada para modais, menus, formulários, notificações e mensagens de erro)
- [x] Remoção de frames duplicados configurável (`similarityThreshold`) e filtro opcional de frames escuros
- [x] 7 perfis predefinidos totalmente ajustáveis: Interfaces e sistemas, Identificação de bugs, Tutoriais, Vídeos gerais, Contexto compacto para IA, Contexto detalhado para IA e Personalizado
- [x] Método **Inteligente para IA** como padrão recomendado da interface, com preservação garantida de capturas manuais e estatísticas reais de redução de redundância
- [x] Testes unitários e de integração com gravação sintética de interface UI (tela base → modal → toast de erro → troca de página) e cancelamento na fase de análise

## Etapa 5 — Galeria de Frames *(Concluída e validada)*
- [x] Visualização em grade e lista com virtualização real (`@tanstack/react-virtual`) e colunas responsivas via `ResizeObserver`
- [x] Miniaturas em disco sob demanda, numeração cronológica estável (`#001`..`#N`) e timestamps precisos
- [x] Seleção individual e múltipla (`Ctrl+Click`, `Shift+Click`, checkboxes, selecionar todos, limpar seleção)
- [x] Descarte não destrutivo da seleção e restauração individual, em lote ou total (preservando o vídeo original e arquivos em disco)
- [x] Comparação lado a lado em alta resolução (`FrameCompareDialog`) com seletor de slots A/B, troca de lados e `Δt`
- [x] Ampliação em alta resolução (`FrameLightboxDialog`) com navegação por teclado (`ArrowLeft`/`ArrowRight`), zoom 100%/ajustar e edição inline
- [x] Ordenação (cronológica crescente/decrescente, relevância visual, importantes primeiro), filtros (ativos/descartados/todos, origem, importantes, anotados, busca por texto), marcação de importantes, descrições individuais e observações

## Etapa 6 — Contexto para IA *(Marco do MVP — Concluída e validada)*
- [x] Workspace dedicado **Contexto para IA** com título, objetivo, descrição geral, instruções, informações complementares e pré-visualização em tempo real (`contexto.md`, `instrucoes.txt`, `manifesto.json`)
- [x] 9 templates locais editáveis de instruções em `pt-BR` e `en-US` (análise de interface, bugs, reprodução, design, UX, documentação, fluxos, tutoriais, personalizado)
- [x] Seletor independente do idioma do contexto exportado (`pt-BR` / `en-US`) sem alterar o idioma da interface
- [x] Curadoria final de frames no pacote: inclusão/exclusão individual, filtro rápido de importantes, reordenação manual com retorno à ordem cronológica, limite máximo de imagens e edição inline de descrições/observações
- [x] Geração estruturada em Rust (`context_export.rs`): `README.md`, `contexto.md`, `instrucoes.txt`, `manifesto.json`, `frames/` usando apenas caminhos relativos e bloqueando vazamento de caminhos absolutos do host
- [x] Exportação para pasta, pasta de projeto de desenvolvimento, pacote ZIP (`zip` crate), Markdown isolado, JSON isolado e cópia de instruções para clipboard, com confirmação explícita antes de sobrescrever destinos existentes
- [x] Estimativa de tamanho do pacote, configuração de resolução (`original`, `1080p`, `720p`, `480p`), formato (`PNG`, `JPG`, `WebP`) e qualidade

## Etapa 7 — Exportações Avançadas e Mosaicos *(Concluída e validada)*
- [x] Gerador de Mosaicos (Contact Sheets) nativo em Rust (`mosaic.rs` + `bitmap_font.rs`) e workspace `MosaicsWorkspace` com pré-visualização visual paginada em tempo real
- [x] Parâmetros completos de mosaico: colunas (1–6), máximo de imagens por folha com divisão automática em múltiplos mosaicos (`mosaico_01`, `mosaico_02`...), largura legível por célula (`320px`/`480px`/`640px`/`800px`), espaçamento, margens externas, cor de fundo (presets + seletor hex), cabeçalho, numeração `#001`, timestamps, descrições individuais, formatos (`JPG`, `PNG`, `WebP`) e exportação como imagem única, pasta ou pacote ZIP
- [x] Integração opcional de `mosaico.jpg` diretamente dentro do pacote de **Contexto para IA**
- [x] Exportação convencional (`ExportsWorkspace` + `conventional_export.rs` + `pdf_export.rs`) em pasta de imagens (`PNG`, `JPG`, `WebP`), pacote `ZIP` e documento `PDF 1.4` cronológico (1 frame paisagem ou 2 frames retrato A4 por página, com cabeçalho técnico sem caminhos do host, timestamps e notas)
- [x] Redimensionamento proporcional (`original`, `1080p`, `720p`, `480p`), controle de qualidade, nomenclatura customizada com tokens (`{prefix}`, `{video}`, `{index}`, `{timestamp}`, `{source}`), pré-visualização instantânea dos nomes e confirmação antes de sobrescrever destinos existentes

## Etapa 8 — Gravação de Tela (Windows) *(Concluída e validada)*
- [x] Enumeração nativa Win32 (sem dependências extras) de monitores conectados e janelas visíveis + captura de prévia do desktop para seleção visual da área de gravação (`screen_capture.rs`)
- [x] Três modos de captura via FFmpeg `gdigrab` (tela inteira / monitor específico / todos os monitores, janela específica via bounding box do compositor DWM evitando tela preta em apps Chromium/Electron, e região selecionada com arraste interativo na prévia, coordenadas numéricas e presets rápidos)
- [x] Gravação segmentada com controles reais de **iniciar**, **pausar**, **retomar**, **finalizar** (concatenação lossless em MP4 H.264 `yuv420p` `+faststart`) e **cancelar/descartar**, além de cronômetro em tempo real e indicador ativo permanente na barra superior (`TopBar`)
- [x] Importação automática do vídeo gravado para a sessão ativa do ExtraiFrame (aba Vídeos com metadados FFprobe e player prontos) e limpeza segura de processos/temporários ao cancelar ou encerrar o app

## Etapa 9 — Validação, Open-Source e Distribuição *(Concluída e validada)*
- [x] Documentação open-source completa na raiz (`README.md`, `README.en.md`, `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`, `SECURITY.md`, `CHANGELOG.md`, `ROADMAP.md`, `THIRD_PARTY_LICENSES.md` e templates de Issue/PR em `.github/`)
- [x] Workflows de GitHub Actions (`.github/workflows/ci.yml` para verificação contínua e `.github/workflows/release-windows.yml` para geração de instalador Windows + SHA-256)
- [x] Revisão de segurança, privacidade e testes automatizados (36/36 Rust + 22/22 Vitest + Clippy `-D warnings` + ESLint + TypeScript strict)
- [x] Empacotamento Windows standalone via instalador NSIS (`.exe`) com:
  - [x] Script reprodutível `scripts/prepare-windows-binaries.ps1` com `ffmpeg.exe` e `ffprobe.exe` embutidos e priorizados sobre o PATH
  - [x] Atalhos (Menu Iniciar / Área de Trabalho), desinstalador (`uninstall.exe`), seletor bilíngue (`PortugueseBR`/`English`) e compressão LZMA
  - [x] Tratamento automático do WebView2 (`downloadBootstrapper`) e variante configurável totalmente offline (`src-tauri/tauri.offline.conf.json` + `npm.cmd run tauri:build:offline`)
  - [x] Verificação de integridade SHA-256 dos binários e do instalador `.exe` (`SHA256SUMS.txt`) e inclusão de `LICENSE`, `THIRD_PARTY_LICENSES.md` e `binaries/FFMPEG_BUILD_INFO.txt`
- [x] Geração real do instalador `ExtraiFrame_0.1.0_x64-setup.exe` (123,75 MiB) e validação da resolução/execução dos binários embutidos sem FFmpeg/FFprobe no `PATH`
- [x] Preparação completa para publicação no GitHub Releases (commits locais prontos; push aguardando autorização do mantenedor)

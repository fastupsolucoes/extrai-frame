# Registro de Decisões Arquiteturais (ADRs) — ExtraiFrame

## ADR-001: Stack Base — Tauri 2 + Rust + React + Vite + TypeScript + Tailwind CSS
- **Data**: 2026-12-02
- **Status**: Aceita
- **Contexto**: O aplicativo precisa de baixo consumo de memória, execução nativa de FFmpeg/FFprobe, processamento rápido de imagens offline, empacotamento leve no Windows e possibilidade futura de Linux, macOS e versão web.
- **Decisão**: Utilizar Tauri 2 com backend em Rust e frontend em React + TypeScript strict + Vite + Tailwind CSS + componentes primitivos leves inspirados no Shadcn/UI (Radix/lucide-react + `class-variance-authority` + `tailwind-merge`).
- **Consequências**: Binário final significativamente menor que Electron, segurança forte por isolamento IPC e capacidade de executar algoritmos de visão computacional em Rust nativo sem travar a UI. Exige Rust + MSVC Build Tools no ambiente de desenvolvimento Windows.

## ADR-002: Abstração `ProcessingEngine` no Frontend
- **Data**: 2026-12-02
- **Status**: Aceita
- **Contexto**: A arquitetura deve suportar futuramente uma versão web além do desktop, além de manter testabilidade isolada da UI sem depender do runtime Tauri durante testes unitários.
- **Decisão**: Isolar toda comunicação com o motor local atrás da interface `ProcessingEngine` (`src/engine/ProcessingEngine.ts`), com implementação inicial `TauriProcessingEngine`. Quando executado fora do WebView Tauri (ex.: preview em navegador via `vite dev`), o adaptador identifica explicitamente o modo navegador e informa a indisponibilidade do motor desktop sem simular resultados falsos.
- **Consequências**: UI completamente desacoplada do IPC Tauri; testes unitários rápidos com mocks explícitos; caminho limpo para futuro `WebProcessingEngine`.

## ADR-003: Execução Segura de FFmpeg e FFprobe Sem Shell
- **Data**: 2026-12-02
- **Status**: Aceita
- **Contexto**: Execução de processos externos a partir de caminhos fornecidos pelo usuário é vetor clássico de command injection e falhas com caracteres especiais em caminhos Windows.
- **Decisão**: Invocar FFmpeg e FFprobe exclusivamente via `std::process::Command::new(binary)` passando cada argumento separadamente, nunca via `cmd /c` ou shell. Validar caminhos e extensões permitidas (`mp4`, `mov`, `mkv`, `avi`, `webm`) antes da invocação. Aplicar flag `CREATE_NO_WINDOW` no Windows.
- **Consequências**: Elimina injeção de comandos por shell e evita abertura indesejada de janelas de terminal durante o uso do aplicativo.

## ADR-004: Descoberta Flexível de FFmpeg/FFprobe (Custom -> Bundled -> PATH)
- **Data**: 2026-12-02
- **Status**: Aceita
- **Contexto**: Usuários em desenvolvimento podem ter FFmpeg no PATH ou em diretório local, enquanto usuários finais receberão binários empacotados no instalador (respeitando licenças LGPL/GPL).
- **Decisão**: Implementar resolução em três níveis: (1) caminho configurado manualmente pelo usuário nas Configurações, (2) diretório bundled/sidecar ao lado do executável, (3) `PATH` do sistema. O status real de ambos os binários e suas versões são exibidos nas Configurações e na barra de status.
- **Consequências**: Facilita desenvolvimento local e prepara empacotamento limpo na Etapa 9 sem hardcode de caminhos.

## ADR-005: Internacionalização Centralizada com `i18next` e Idioma Independente de Exportação
- **Data**: 2026-12-02
- **Status**: Aceita
- **Contexto**: O aplicativo deve suportar `pt-BR` (padrão) e `en-US` sem reiniciar, proibir strings fixas nos componentes e permitir que o idioma do contexto exportado difira do idioma da interface.
- **Decisão**: Usar `i18next` + `react-i18next` com namespaces organizados em `src/i18n/locales/pt-BR/` e `src/i18n/locales/en-US/`. Armazenar `uiLanguage` e `exportLanguage` separadamente nas preferências locais (`localStorage` na Etapa 1, persistido em arquivo local nas etapas seguintes).
- **Consequências**: Troca instantânea de idioma, fácil contribuição de novos idiomas pela comunidade e flexibilidade para usuários brasileiros exportarem contexto em inglês (ou vice-versa) para modelos de IA.

## ADR-006: Estética Desktop Minimalista Monocromática
- **Data**: 2026-12-02
- **Status**: Aceita
- **Contexto**: O aplicativo deve parecer uma ferramenta desktop profissional real de edição/engenharia, evitando estética genérica com gradientes, cards excessivos e bordas muito arredondadas.
- **Decisão**: Utilizar tokens semânticos em CSS variables (preto, branco e escala de cinza neutra para temas claro e escuro), bordas sutis de `1px`, raio reduzido (`4px`–`6px`), tipografia limpa (`Inter` / sistema + `JetBrains Mono` / monospace para timestamps e dados técnicos) e layout em painéis estruturados com separadores finos.
- **Consequências**: Alta legibilidade, baixa fadiga visual e foco total no vídeo e nos frames extraídos.

## ADR-007: Gerenciador de Pacotes `npm` (via `npm.cmd` no Windows)
- **Data**: 2026-12-02
- **Status**: Aceita
- **Contexto**: O ambiente atual possui Node.js v26.13.0 e npm 11.20.0 pré-instalados, sem `pnpm` instalado.
- **Decisão**: Utilizar `npm` com `package-lock.json` versionado para garantir reprodutibilidade imediata sem exigir ferramentas extras.
- **Consequências**: Setup mais simples para novos contribuidores e CI padrão do GitHub Actions.

## ADR-008: Distribuição Standalone via Instalador NSIS com FFmpeg/FFprobe Embutidos
- **Data**: 2026-12-02
- **Status**: Aceita
- **Contexto**: Usuários finais no Windows não devem precisar instalar FFmpeg, FFprobe, Rust, Node.js ou configurar variáveis de ambiente/PATH. Todas as funcionalidades devem operar 100% offline após a instalação.
- **Decisão**: Empacotar o aplicativo Windows com instalador NSIS (`.exe`) do Tauri 2 contendo `ffmpeg.exe` e `ffprobe.exe` internos (priorizados sobre o PATH), atalhos, desinstalador, licença de terceiros e configuração explícita de verificação/instalação do WebView2 (`webviewInstallMode`), avaliando também a oferta de variante com instalador offline do WebView2 para ambientes sem internet.
- **Consequências**: Aumenta o tamanho do instalador `.exe`, mas elimina completamente fricção de instalação, problemas de PATH e incompatibilidades de versão do FFmpeg. Requer validação em máquina Windows limpa na Etapa 9 e conformidade rigorosa com a licença do build FFmpeg redistribuído (preferencialmente build LGPL ou documentação completa de redistribuição).

## ADR-009: Escopo Dinâmico de `assetProtocol` e Proxy Local para Reprodução
- **Data**: 2026-12-02
- **Status**: Aceita
- **Contexto**: O player `<video>` no WebView2 precisa ler arquivos de vídeo locais e miniaturas de frames em disco sem Base64 em memória, mas abrir `assetProtocol.scope` para todo o sistema de arquivos violaria o princípio de privilégio mínimo. Além disso, containers como MKV, AVI, MOV e codecs como HEVC/ProRes/10-bit falham ou perdem seek preciso no Chromium/WebView2.
- **Decisão**: Manter `assetProtocol.scope: []` vazio na configuração estática do Tauri e autorizar dinamicamente apenas (a) o diretório temporário isolado da sessão (`%TEMP%/extraiframe/<session_id>/`) e (b) cada arquivo de vídeo explicitamente validado por `path_guard` após seleção/drop do usuário. Para formatos incompatíveis com o WebView2, gerar automaticamente um proxy MP4 H.264 (`yuv420p`, `+faststart`) dentro da pasta temporária da sessão, preservando o arquivo original 100% intacto e removendo a pasta ao encerrar o aplicativo.
- **Consequências**: Mantém segurança rígida, zero Base64 em memória, reprodução fluida com seek preciso em qualquer formato suportado e limpeza automática de temporários ao sair.

## ADR-010: Extração Assíncrona em Passagem Única com `filter_complex split=2` e Suporte VFR
- **Data**: 2026-12-02
- **Status**: Aceita
- **Contexto**: Extrair centenas ou milhares de frames e suas miniaturas em duas passagens separadas dobraria o I/O de disco; além disso, gravações de tela frequentemente possuem taxa de quadros variável (VFR), e vídeos grandes não podem carregar imagens em memória RAM ou travar a UI.
- **Decisão**: Utilizar um único pipeline FFmpeg com `-filter_complex "...showinfo,split=2[out_full][out_small];[out_small]scale='min(480,iw)':-2[out_thumb]"` (usando `-fps_mode passthrough` para extração completa/VFR, `-c:v libwebp` para WebP estático e `-c:v mjpeg -strict unofficial` para compatibilidade com vídeos TV-range `yuv420p` no FFmpeg 9+). O `stderr` do `showinfo` é lido em streaming por thread dedicada para emitir progresso real, timestamps exatos (`pts_time`) e ETA, enquanto o controle de cancelamento (`AtomicBool`) encerra o processo filho imediatamente e apaga o diretório temporário do job cancelado. Para extração por quantidade (`<= 80` frames), usar fast-seek distribuído com margem de fim de arquivo proporcional ao FPS para garantir contagem exata inclusive em WebM/VFR.
- **Consequências**: Consumo de memória constante O(1) para imagens, metade do I/O em disco, timestamps fiéis em VFR, cancelamento imediato sem lixo residual e compatibilidade validada com FFmpeg 9.1.

## ADR-011: Análise Visual Local Orientada a Interfaces em Streaming (`160×90` Gray + Grade `8×5` + dHash)
- **Data**: 2026-12-02
- **Status**: Aceita
- **Contexto**: Detectores tradicionais de corte de cena cinematográfica falham em gravações de software porque modais, menus, notificações toast e mensagens de erro alteram frequentemente menos de 5–10% da tela. Além disso, o processamento deve ser 100% local/offline, rápido, de baixíssimo consumo de RAM e cancelável.
- **Decisão**: Implementar em Rust (`smart_vision.rs`) um pipeline em duas etapas: (1) streaming FFmpeg `rawvideo gray 160×90` (~14,4 KB por amostra em um único buffer reutilizável, O(1) de memória) combinando `dHash` 64-bit, MAD global com filtro de ruído de compressão, grade regional `8×5` (40 regiões) com SSIM local para destacar mudanças localizadas (top-2 regiões mais alteradas), detecção opcional de frames escuros e seleção cronológica preservando cobertura (primeiro + último + maiores impactos quando exceder `max_frames`); (2) extração em alta resolução + miniaturas JPEG em disco somente dos timestamps selecionados.
- **Consequências**: Detecta tanto trocas completas de página quanto pequenas alterações de UI (toasts, erros, menus, modais) usando < 1 MB de RAM na análise, sem dependências externas pesadas e sem prometer compreensão semântica de IA.

## ADR-012: Galeria Virtualizada com `@tanstack/react-virtual` e Curadoria Não Destrutiva
- **Data**: 2026-12-02
- **Status**: Aceita
- **Contexto**: Sessões de extração podem produzir centenas ou milhares de frames. Renderizar todos os nós DOM simultaneamente degrada a responsividade, e exclusões definitivas acidentais prejudicam o fluxo de curadoria do contexto para IA.
- **Decisão**: Utilizar `@tanstack/react-virtual` para virtualizar tanto a grade responsiva (por linhas de 1–4 colunas observadas com `ResizeObserver`) quanto a visualização em lista, exibindo apenas miniaturas leves em disco na galeria e carregando a imagem em resolução original apenas nos modais de ampliação (`FrameLightboxDialog`) e comparação lado a lado (`FrameCompareDialog`). Modelar o descarte como flag não destrutiva `discarded: boolean` em `SessionFrame`, permitindo filtrar descartados e restaurá-los a qualquer momento, mantendo o vídeo original intacto.
- **Consequências**: UI fluida mesmo com grande volume de frames, baixo consumo de memória e curadoria segura de frames, descrições e observações que alimentam diretamente a Etapa 6 (Contexto para IA).

## ADR-013: Pacote de Contexto para IA sem Caminhos Absolutos, Idioma Independente e Exportação Atômica/ZIP em Rust
- **Data**: 2026-12-02
- **Status**: Aceita
- **Contexto**: O principal diferencial do ExtraiFrame é produzir pacotes de contexto visual estruturado prontos para qualquer ferramenta de IA (Antigravity, Codex, Claude, ChatGPT, Gemini). Esses pacotes frequentemente são compartilhados ou colados em repositórios/prompts e não podem vazar diretórios locais ou nome de usuário do sistema; além disso, o usuário pode operar a UI em `pt-BR` enquanto gera contexto em `en-US` (ou vice-versa), e nunca deve sobrescrever pastas/arquivos acidentalmente.
- **Decisão**: Implementar o gerador de pacotes no backend Rust (`src-tauri/src/engine/context_export.rs`) usando `zip` (deflate para texto e `Stored` para imagens já comprimidas) e FFmpeg seguro para redimensionamento/conversão opcional de frames. Produzir sempre uma estrutura padronizada (`README.md`, `contexto.md`, `instrucoes.txt`, `manifesto.json` schema `1.0`, `frames/frame_NNN_HH-MM-SS.<ext>`) referenciando exclusivamente caminhos relativos (`frames/...`) e apenas o nome base do vídeo original. Exigir confirmação explícita no frontend quando o backend retornar `TARGET_ALREADY_EXISTS:<path>`, sanitizar slugs de pasta contra traversal e nomes reservados do Windows (`CON`, `PRN`, `NUL`, etc.) e manter o seletor de idioma do contexto (`preferences.exportLanguage`) desacoplado do `i18next` da interface, acompanhado por 9 modelos locais editáveis em `pt-BR` e `en-US`.
- **Consequências**: Privacidade verificada em testes automatizados (frontend e Rust) com zero vazamento de caminhos absolutos, proteção contra perda acidental de dados na exportação, flexibilidade bilíngue e conclusão do marco de MVP do produto.

## ADR-014: Renderizador Nativo de Mosaicos com Fonte Bitmap Embutida e Gerador PDF 1.4 em Rust Puro
- **Data**: 2026-12-02
- **Status**: Aceita
- **Contexto**: A Etapa 7 exige geração de mosaicos (contact sheets) legíveis em múltiplas folhas e exportação convencional incluindo PDF cronológico, mantendo 100% de operação offline, binário leve, zero dependência de fontes do sistema operacional ou de ferramentas externas adicionais e compatibilidade com acentuação em português (`pt-BR`).
- **Decisão**: Utilizar o crate `image` (`png`, `jpeg`, `webp`) no backend Rust aliado a um renderizador próprio de fonte bitmap escalável (`bitmap_font.rs`) com suporte completo a ASCII e diacríticos latinos do português para desenhar cabeçalhos, numeração `#001`, timestamps e descrições diretamente nos mosaicos (`mosaic.rs`), preservando qualidade controlada em JPEG nativo e WebP (via FFmpeg `libwebp` com fallback nativo). Para exportação em PDF (`pdf_export.rs`), implementar um escritor PDF 1.4 compacto em Rust puro que embute cada frame como XObject JPEG (`/Filter /DCTDecode`) com texto `Helvetica`/`Helvetica-Bold` em `WinAnsiEncoding` (suporte nativo a acentuação Windows-1252) e zero caminhos absolutos do host.
- **Consequências**: Geração ultrarrápida, determinística entre sistemas operacionais (Windows, Linux, macOS), sem bloat de dependências ou licenças de fontes externas, arquivos PDF compactos compatíveis com qualquer leitor e ferramenta de IA, e testes automatizados verificando integridade de PDF, divisão multipágina de mosaicos e privacidade.

## ADR-015: Gravação de Tela Windows Segmentada via Win32 FFI + FFmpeg `gdigrab` com Concatenação Lossless
- **Data**: 2026-12-02
- **Status**: Aceita
- **Contexto**: A Etapa 8 exige gravação local de tela no Windows (tela inteira, janela específica ou região) com pausa, retomada, cronômetro, indicador ativo e importação automática, sem introduzir dependências pesadas nem sofrer com o clássico problema de tela preta do `gdigrab -i title=` em aplicativos acelerados por GPU (Chrome, Edge, Electron, VS Code, WebView2).
- **Decisão**: Utilizar FFI direto e enxuto para `user32.dll` (`GetSystemMetrics`, `EnumDisplayMonitors`, `GetMonitorInfoW`, `EnumWindows`, `GetWindowRect`) para enumerar monitores e janelas visíveis no Windows, aliado a uma prévia instantânea do desktop via FFmpeg `gdigrab` que permite selecionar visualmente qualquer região por arraste ou presets. Capturar todos os modos (inclusive janelas específicas via seu bounding rect no desktop DWM) com `-f gdigrab -offset_x ... -offset_y ... -video_size ... -i desktop`, normalizando dimensões pares (`yuv420p`). Modelar pausa/retomada como segmentos MP4 independentes encerrados graciosamente via `"q\n"` no `stdin` do FFmpeg e concatenados de forma instantânea sem re-encode (`-f concat -safe 0 -c copy -movflags +faststart`) ao finalizar, importando o arquivo final automaticamente na sessão.
- **Consequências**: Pausa e retomada 100% confiáveis sem dessincronização, captura fiel de aplicativos modernos (Chromium/Electron/WebView2) sem tela preta, zero crates pesados de captura, encerramento limpo ao fechar o app e compatibilidade direta com o FFmpeg já empacotado no instalador standalone.

## ADR-016: Pipeline Reprodutível de Empacotamento Standalone Windows (NSIS + SHA-256 + Variante Offline WebView2)
- **Data**: 2026-12-02
- **Status**: Aceita
- **Contexto**: O repositório Git não deve versionar executáveis pesados (`ffmpeg.exe`/`ffprobe.exe`, ~150 MB), mas o instalador `.exe` entregue ao usuário final no Windows deve conter esses binários embutidos, priorizados sem depender do `PATH`, com conformidade de licenças e opção de instalação offline completa (incluindo WebView2).
- **Decisão**: Manter `src-tauri/binaries/*.exe` e `FFMPEG_BUILD_INFO.txt` fora do Git (`.gitignore`) e fornecer o script determinístico `scripts/prepare-windows-binaries.ps1` (usado tanto localmente quanto em `.github/workflows/release-windows.yml`) que posiciona `ffmpeg.exe` e `ffprobe.exe` em `src-tauri/binaries/`, grava seus hashes SHA-256 e a saída completa de `ffmpeg -version` (referência de build/licença/código-fonte) em `binaries/FFMPEG_BUILD_INFO.txt`. Configurar `tauri.conf.json` com mapeamento explícito de `bundle.resources` (`binaries/*`, `LICENSE` e `THIRD_PARTY_LICENSES.md`), instalador NSIS LZMA bilíngue (`PortugueseBR`/`English`), `downloadBootstrapper` como padrão e `src-tauri/tauri.offline.conf.json` (`offlineInstaller`, comando `npm.cmd run tauri:build:offline`) para ambientes sem internet.
- **Consequências**: Repositório Git leve e limpo, build reproduzível localmente e no GitHub Actions, instalador `.exe` autocontido (`ExtraiFrame_0.1.0_x64-setup.exe`, 123,75 MiB) validado operando sem FFmpeg/FFprobe no `PATH` e conformidade transparente com licenças MIT e FFmpeg.

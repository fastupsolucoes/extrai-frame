# Changelog

Todas as mudanças notáveis do **ExtraiFrame** são documentadas neste arquivo.

O formato é baseado em [Keep a Changelog](https://keepachangelog.com/pt-BR/1.1.0/) e o projeto adota [Versionamento Semântico](https://semver.org/lang/pt-BR/).

## [0.1.0] — 2026-12-02

Primeira versão completa do **ExtraiFrame** para Windows, 100% local e offline.

### Adicionado

- **Fundação Desktop & i18n**: aplicativo Tauri 2 + Rust + React 19 + TypeScript strict + Tailwind CSS v4, tema claro/escuro/sistema, interface bilíngue (`pt-BR` padrão e `en-US`) e detecção local de FFmpeg/FFprobe priorizando binários embutidos.
- **Importação e Player Integrado**: importação múltipla via diálogo nativo e drag & drop (`MP4`, `MOV`, `MKV`, `AVI`, `WebM`), leitura de metadados reais via FFprobe, player com velocidade, quadro a quadro, intervalo `In`/`Out`, proxy local automático em sessão temporária e captura manual de frames com marcadores clicáveis.
- **Motor de Extração Assíncrona**: extração completa (com suporte a VFR), por intervalo, por quantidade e por trecho selecionado; resolução proporcional (`original`, `1080p`, `720p`, `480p`), formatos (`PNG`, `JPG`, `WebP`), estimativa prévia com confirmação para alto volume, progresso real com ETA, cancelamento seguro e miniaturas em disco geradas em passagem única.
- **Extração Inteligente para IA**: análise visual 100% local em Rust em memória constante (`160×90` gray + `dHash` 64-bit + MAD filtrado + grade regional `8×5` com SSIM local) voltada a interfaces de software, remoção de duplicados, filtro opcional de frames escuros e 7 perfis editáveis.
- **Galeria Virtualizada**: visualização em grade e lista com `@tanstack/react-virtual`, seleção múltipla, descarte não destrutivo e restauração, ampliação em resolução original, comparação lado a lado (`Δt`), filtros, ordenação, marcação de importantes e editor de descrições/observações.
- **Contexto para IA**: workspace dedicado com 9 modelos editáveis (`pt-BR`/`en-US`), seletor independente do idioma do contexto exportado, pré-visualização em tempo real (`contexto.md`, `instrucoes.txt`, `manifesto.json`), cópia para clipboard e exportação privada (sem caminhos absolutos do host) em pasta, pasta de projeto, pacote ZIP, Markdown ou JSON, com inclusão opcional de `mosaico.jpg`.
- **Mosaicos (Contact Sheets) e Exportações Avançadas**: gerador de mosaicos configurável com divisão automática em múltiplas folhas, fonte bitmap embutida com acentuação em português, e exportação convencional em `PNG`, `JPG`, `WebP`, `ZIP` e documento `PDF 1.4` nativo com nomenclatura customizada.
- **Gravação de Tela (Windows)**: captura nativa de tela inteira (multi-monitor), janela específica (via compositor DWM) ou região selecionada interativamente na prévia do desktop, com pausa/retomada segmentada, concatenação lossless, cronômetro ativo na barra superior e importação automática.
- **Distribuição Standalone Windows**: empacotamento NSIS (`.exe`) com FFmpeg e FFprobe embutidos, atalhos, desinstalador, tratamento automático do WebView2, opção de build offline (`tauri:build:offline`) e documentação open-source completa.

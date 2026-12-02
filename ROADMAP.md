# Roadmap — ExtraiFrame

Este documento descreve a evolução concluída na v0.1.0 e as direções futuras planejadas para o **ExtraiFrame**, mantendo os princípios de software gratuito, open-source, 100% local e offline.

## Concluído — v0.1.0 (Windows Standalone)

- [x] **Etapa 1**: Fundação Tauri 2 + Rust + React 19 + i18n (`pt-BR`/`en-US`) + tema claro/escuro
- [x] **Etapa 2**: Importação múltipla, metadados FFprobe, player integrado, proxy local e captura manual
- [x] **Etapa 3**: Motor de extração assíncrono (Completa/VFR, Intervalo, Quantidade, Trecho) com progresso e cancelamento
- [x] **Etapa 4**: Extração Inteligente para IA 100% local (`dHash` + grade regional `8×5` + SSIM) com 7 perfis
- [x] **Etapa 5**: Galeria virtualizada (grade/lista), descarte não destrutivo, ampliação e comparação lado a lado
- [x] **Etapa 6**: Workspace **Contexto para IA** com 9 modelos, idioma independente, pré-visualização e exportação sem caminhos do host
- [x] **Etapa 7**: Mosaicos (Contact Sheets) multipágina e exportações em PNG, JPG, WebP, ZIP e PDF 1.4 nativo
- [x] **Etapa 8**: Gravação de tela nativa no Windows (tela inteira, janela, região) com pausa/retomada e importação automática
- [x] **Etapa 9**: Documentação open-source, CI/CD GitHub Actions e instalador Windows standalone `.exe` (NSIS)

## Próximas Versões (Pós-v0.1.0)

### v0.2.0 — Produtividade e Curadoria
- Anotações visuais simples sobre frames (setas, retângulos de destaque e ofuscamento/blur local de dados sensíveis como senhas ou tokens antes de exportar para IA).
- Salvamento e reabertura de projetos/sessões locais (`.extraiframe.json` leve apontando para o vídeo e anotações).
- Perfis personalizados persistentes criados pelo usuário para extração inteligente e mosaicos.

### v0.3.0 — Multiplataforma
- Suporte nativo para **Linux** (AppImage / `.deb` + gravação via PipeWire/X11).
- Suporte nativo para **macOS** (`.dmg` universal + captura via ScreenCaptureKit).

### Futuro (Exploração)
- Versão Web experimental com `ffmpeg.wasm` reutilizando a interface `ProcessingEngine` sem alterar o fluxo principal.
- Exportação em lote para múltiplos vídeos na mesma sessão.

## Fora do Escopo (Princípios Permanentes)

- Importação de vídeos por links externos (YouTube, Instagram, TikTok, etc.).
- Envio de arquivos para servidores externos, contas, login, telemetria ou anúncios.
- Integração direta com APIs pagas de modelos de IA (o ExtraiFrame permanece agnóstico a qualquer ferramenta de IA).

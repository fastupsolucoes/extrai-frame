# ExtraiFrame

**Transforme vídeos em contexto visual para inteligência artificial.**

[![Licença MIT](https://img.shields.io/badge/license-MIT-black.svg)](LICENSE)
[![Plataforma Windows](https://img.shields.io/badge/platform-Windows-111111.svg)](#instalação-usuário-final-windows)
[![100% Local e Offline](https://img.shields.io/badge/processing-100%25%20local%20%26%20offline-222222.svg)](#privacidade-e-segurança)

> Read in English: [README.en.md](README.en.md)

O **ExtraiFrame** é um aplicativo desktop gratuito, open-source, **100% local e offline**, especializado em transformar gravações de vídeo (especialmente interfaces, fluxos, bugs e demonstrações de software) em **pacotes organizados de contexto visual** prontos para ferramentas de inteligência artificial como **Antigravity, Codex, Claude, ChatGPT e Gemini**.

Diferente de extratores convencionais de frames, o ExtraiFrame foca na curadoria inteligente de mudanças visuais relevantes em software — removendo duplicados localmente, destacando estados de interface (modais, menus, toasts, mensagens de erro) e estruturando imagens, timestamps, anotações e instruções em arquivos prontos para anexar ou colar em qualquer IA.

---

## Principais Recursos

- **Importação e Player Integrado**: MP4, MOV, MKV, AVI e WebM (múltiplos arquivos e drag & drop), metadados reais via FFprobe, player com timeline, navegação quadro a quadro, intervalo `In`/`Out`, proxy local automático para formatos incompatíveis com WebView2 e captura manual de frames.
- **Gravação de Tela (Windows)**: captura nativa de tela inteira (multi-monitor), janela específica (via compositor DWM, evitando tela preta em apps Chromium/Electron) ou região selecionada por arraste na prévia; controles reais de **iniciar, pausar, retomar e finalizar**, cronômetro ativo na barra superior e importação automática.
- **Extração Inteligente para IA (100% local)**: análise visual em Rust em streaming O(1) de memória combinando `dHash` 64-bit, diferença global filtrada e grade regional `8×5` com SSIM local para detectar mudanças pequenas em interfaces, com 7 perfis ajustáveis e estatísticas reais de redução de redundância.
- **Métodos Clássicos de Extração**: completa (com suporte a FPS variável / VFR), por intervalo de tempo, por quantidade exata de imagens e por trecho selecionado, com estimativa prévia de espaço em disco, progresso em tempo real e cancelamento seguro.
- **Galeria Virtualizada**: visualização em grade responsiva e lista com `@tanstack/react-virtual`, miniaturas em disco, seleção múltipla (`Ctrl+Click`, `Shift+Click`), descarte não destrutivo e restauração, ampliação em resolução original, comparação lado a lado com `Δt`, marcação de importantes e editor de descrições/observações.
- **Contexto para IA**: workspace dedicado com 9 modelos locais editáveis (`pt-BR` e `en-US`), **idioma do contexto independente do idioma da interface**, pré-visualização em tempo real (`contexto.md`, `instrucoes.txt`, `manifesto.json`), cópia para clipboard e exportação estruturada (`README.md`, `contexto.md`, `instrucoes.txt`, `manifesto.json`, `mosaico.jpg` opcional e `frames/`) em pasta, pasta de projeto ou pacote ZIP.
- **Mosaicos (Contact Sheets) e Exportações Avançadas**: geração de mosaicos configuráveis com divisão automática em múltiplas folhas, numeração, timestamps e descrições; exportação em `PNG`, `JPG`, `WebP`, `ZIP` e **PDF 1.4 cronológico** com redimensionamento proporcional e nomenclatura customizada.
- **Interface Desktop Profissional**: tema claro e escuro, bilíngue (`pt-BR` padrão e `en-US`) e atalhos de teclado.

---

## Instalação (Usuário Final — Windows)

Você **não precisa instalar** FFmpeg, FFprobe, Rust, Node.js nem configurar `PATH`:

1. Acesse a página de [GitHub Releases](https://github.com/fastupsolucoes/extrai-frame/releases).
2. Baixe o instalador Windows **`ExtraiFrame_<versão>_x64-setup.exe`**.
3. Execute o instalador e siga os passos (atalhos e desinstalador criados automaticamente).
4. Abra o **ExtraiFrame** — `ffmpeg.exe` e `ffprobe.exe` já vêm embutidos e todas as funções operam 100% offline após a instalação.

> **WebView2**: O Windows 10/11 normalmente já inclui o Microsoft Edge WebView2. Caso não esteja presente, o instalador trata automaticamente sua obtenção (e também disponibilizamos configuração para gerar variante de instalador totalmente offline com WebView2 embutido).

---

## Privacidade e Segurança

- **Zero nuvem e zero telemetria**: nenhum vídeo, frame, texto ou métrica sai do seu computador.
- **Zero vazamento de caminhos**: os arquivos de contexto exportados (`README.md`, `contexto.md`, `instrucoes.txt`, `manifesto.json` e `PDF`) utilizam apenas caminhos relativos (`frames/...`) e o nome base do vídeo — nunca diretórios locais ou nome de usuário.
- **Arquivo original intocado**: o vídeo importado é tratado exclusivamente em modo leitura.
- **Execução segura**: FFmpeg e FFprobe são invocados exclusivamente via `Command::new` com argumentos explícitos (nunca via shell), e as permissões Tauri seguem privilégio mínimo.

Consulte [SECURITY.md](SECURITY.md) para detalhes completos.

---

## Desenvolvimento Local (A partir do Código-Fonte)

### Pré-requisitos

- **Node.js** 20+ (`npm.cmd` no Windows caso o PowerShell restrinja scripts)
- **Rust / Cargo** 1.77.2+ (`stable-x86_64-pc-windows-msvc`)
- **Visual Studio Build Tools (C++ MSVC)** no Windows
- **FFmpeg e FFprobe** instalados localmente para desenvolvimento (ou posicionados em `src-tauri/binaries/`)

### Comandos principais

```powershell
# Instalar dependências do frontend
npm.cmd install

# Verificações de qualidade do frontend
npm.cmd run typecheck
npm.cmd run lint
npm.cmd run test
npm.cmd run build

# Verificações de qualidade do backend Rust
cargo fmt --manifest-path src-tauri/Cargo.toml --check
cargo clippy --manifest-path src-tauri/Cargo.toml --all-targets -- -D warnings
cargo test --manifest-path src-tauri/Cargo.toml

# Executar o aplicativo desktop em desenvolvimento
npm.cmd run tauri:dev
```

### Gerar o Instalador Standalone Windows (`.exe`)

1. Prepare os binários `ffmpeg.exe` e `ffprobe.exe` dentro de `src-tauri/binaries/` (com cálculo de SHA-256):

```powershell
powershell -ExecutionPolicy Bypass -File scripts/prepare-windows-binaries.ps1
```

2. Compile o instalador NSIS standalone:

```powershell
# Instalador padrão (FFmpeg/FFprobe embutidos + bootstrapper WebView2)
npm.cmd run tauri:build

# Variante totalmente offline (inclui instalador offline do WebView2)
npm.cmd run tauri:build:offline
```

O instalador `.exe` será gerado em `src-tauri/target/release/bundle/nsis/`.

---

## Documentação

- [Arquitetura](docs/ARCHITECTURE.md)
- [Contexto do Produto](docs/PROJECT_CONTEXT.md)
- [Decisões Técnicas (ADRs)](docs/DECISIONS.md)
- [Plano de Implementação](docs/IMPLEMENTATION_PLAN.md)
- [Progresso](docs/PROGRESS.md)
- [Roadmap](ROADMAP.md)
- [Changelog](CHANGELOG.md)
- [Como Contribuir](CONTRIBUTING.md)
- [Licenças de Terceiros](THIRD_PARTY_LICENSES.md)

---

## Licença

O código-fonte próprio do **ExtraiFrame** é distribuído sob a [Licença MIT](LICENSE).
Os binários redistribuídos de terceiros (incluindo FFmpeg e FFprobe) mantêm suas respectivas licenças e avisos de código-fonte descritos em [THIRD_PARTY_LICENSES.md](THIRD_PARTY_LICENSES.md).

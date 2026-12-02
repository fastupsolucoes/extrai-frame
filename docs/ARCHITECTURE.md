# Arquitetura do Sistema — ExtraiFrame

## 1. Visão Arquitetural

O ExtraiFrame utiliza arquitetura desktop híbrida baseada em **Tauri 2 (Rust)** no backend local e **React + TypeScript + Vite + Tailwind CSS** no frontend, comunicando-se exclusivamente por IPC tipado (`invoke` e `events`).

```
+-------------------------------------------------------------------+
|                     Frontend (React + TS)                         |
|  UI Shell / Features / Stores / i18next / Theme / Virtual Gallery |
+-------------------------------------------------------------------+
                                 |
                    ProcessingEngine (Interface)
                    /                         \
      TauriProcessingEngine          (Futuro: WebProcessingEngine)
               |
        IPC Tauri (invoke / events)
               |
+-------------------------------------------------------------------+
|                     Backend Local (Rust / Tauri 2)                |
|  Commands -> Security/PathGuard -> Engine (FFmpeg/FFprobe/Vision) |
|  -> Session Temp Manager -> Context & Export Generators           |
+-------------------------------------------------------------------+
                                 |
                 Processos Locais Isolados (sem shell)
                  FFmpeg / FFprobe (sistema ou bundled)
```

## 2. Separação de Camadas e Diretórios

```
extrai-frame/
├── docs/                        # Documentação permanente e contexto
├── src/                         # Frontend React + TypeScript
│   ├── app/                     # Raiz da aplicação e provedores
│   ├── components/
│   │   ├── ui/                  # Primitivos de interface (padrão Shadcn/UI)
│   │   └── layout/              # TopBar, Sidebar, Inspector, StatusBar, Shell
│   ├── engine/                  # Abstração do motor de processamento
│   │   ├── types.ts             # Contratos tipados compartilhados
│   │   ├── ProcessingEngine.ts  # Interface agnóstica de plataforma
│   │   ├── TauriProcessingEngine.ts # Implementação Tauri 2 via IPC
│   │   ├── environment.ts       # Detecção runtime Tauri vs navegador
│   │   └── index.ts             # Factory / singleton do motor ativo
│   ├── features/                # Módulos orientados a domínio
│   │   ├── videos/              # Importação e lista de vídeos
│   │   ├── extraction/          # Métodos, perfis e parâmetros de extração
│   │   ├── gallery/             # Galeria de frames e revisão
│   │   ├── ai-context/          # Gerador de contexto para IA (core)
│   │   ├── mosaic/              # Mosaicos / Contact Sheets
│   │   ├── exports/             # Exportações convencionais
│   │   └── settings/            # Idioma, tema, FFmpeg e preferências
│   ├── i18n/                    # Configuração i18next e arquivos de tradução
│   │   └── locales/
│   │       ├── pt-BR/           # Português brasileiro (padrão)
│   │       └── en-US/           # Inglês americano
│   ├── stores/                  # Estado de aplicação (tema, workspace, UI)
│   ├── styles/                  # CSS global e design tokens (claro/escuro)
│   └── lib/                     # Utilitários puros (cn, formatação, etc.)
└── src-tauri/                   # Backend Rust / Tauri 2
    ├── capabilities/            # Permissões restritas do Tauri 2
    ├── binaries/                # Local opcional para binários bundled FFmpeg
    ├── icons/                   # Ícones do aplicativo
    └── src/
        ├── lib.rs               # Registro de comandos e bootstrap Tauri
        ├── main.rs              # Entrypoint binário Windows
        ├── types.rs             # Structs Serde para contratos IPC
        ├── commands/            # Handlers Tauri finos (sem lógica pesada)
        ├── engine/              # Integração FFmpeg/FFprobe e algoritmos visuais
        ├── security/            # Validação de caminhos, extensões e argumentos
        └── workspace/           # Gestão de diretórios temporários e limpeza
```

## 3. Abstração do Motor (`ProcessingEngine`)

Toda comunicação do frontend com operações de mídia, sistema de arquivos e processamento passa pela interface `ProcessingEngine`:

- `checkMediaTools(customFfmpegPath?, customFfprobePath?)`: verifica disponibilidade e versão de FFmpeg e FFprobe.
- `probeVideo(filePath)`: valida arquivo e retorna metadados técnicos reais via FFprobe.
- Futuras operações (Etapas 2–8): geração de proxy, extração de frames com progresso/cancelamento, análise visual inteligente, geração de mosaico, exportação de contexto/ZIP/PDF, gravação de tela.

Essa abstração evita acoplamento direto dos componentes React às APIs do Tauri, viabilizando testes unitários isolados e futura implementação web (`WebProcessingEngine` usando WebCodecs/FFmpeg.wasm) sem reescrever a interface.

## 4. Integração Segura com FFmpeg e FFprobe e Empacotamento Standalone

- **Experiência zero-setup para o usuário final**:
  - O instalador Windows (`.exe` gerado via NSIS pelo Tauri 2) deve distribuir `ffmpeg.exe` e `ffprobe.exe` internamente junto ao aplicativo, criar atalhos e desinstalador, e garantir disponibilidade do Microsoft Edge WebView2 (`webviewInstallMode` configurado no Tauri, avaliando empacotamento com bootstrapper vs instalador offline completo).
  - O usuário final não precisa instalar FFmpeg, FFprobe, Rust, Node.js ou alterar `PATH`.
  - Redistribuição acompanhada de arquivo de licenças de terceiros (`THIRD_PARTY_LICENSES.md` / licença aplicável do build FFmpeg redistribuído e verificação de integridade SHA-256 no pipeline de empacotamento).
- **Descoberta de binários** (em ordem de prioridade):
  1. Caminho customizado configurado explicitamente pelo usuário nas Configurações (opcional, validado como executável existente).
  2. **Binários internos empacotados junto ao aplicativo** (padrão prioritário na versão instalada: diretório de recursos/`binaries` do executável).
  3. Executáveis no `PATH` do sistema (`ffmpeg`, `ffprobe`) — apenas fallback útil em desenvolvimento local.
- **Execução segura**:
  - Uso exclusivo de `std::process::Command::new(binary_path).args([...])`.
  - Nunca invocar interpretadores de shell (`cmd`, `powershell`, `sh`).
  - No Windows, aplicar `CREATE_NO_WINDOW` (`0x08000000`) para evitar janelas de console piscando.
  - Validação estrita de extensões suportadas (`mp4`, `mov`, `mkv`, `avi`, `webm`) e verificação de arquivo regular existente antes do `ffprobe`.

## 5. Modelo de Desempenho e Memória

- Frames extraídos serão gravados em diretório temporário isolado por sessão (`%TEMP%/extraiframe/<session_id>/`).
- Para exibição na UI, serão geradas miniaturas leves (ex.: WebP/JPEG reduzido) servidas via protocolo de arquivo local seguro do Tauri (`convertFileSrc` / asset protocol), nunca Base64 em memória JS.
- Operações demoradas rodam em tasks/threads assíncronas no Rust com tokens de cancelamento (`AtomicBool` + encerramento do processo filho FFmpeg) e emissão de eventos de progresso.
- Ao encerrar a sessão ou aplicativo, arquivos temporários órfãos são limpos de forma segura.

## 6. Segurança e Permissões Tauri 2

- `capabilities/default.json` concede apenas permissões mínimas necessárias (janela principal e futuramente diálogo de arquivos e asset scope restrito aos diretórios de sessão).
- Nenhuma permissão de shell irrestrita (`tauri-plugin-shell` com allowlist aberta não é usada; binários são gerenciados diretamente pelo Rust com validação rígida).
- Exportações verificam sobrescrita e sanitizam nomes de arquivos contra path traversal (`..`, separadores inválidos, nomes reservados do Windows).
- Arquivos de contexto exportados armazenam apenas caminhos relativos (`frames/frame_001_00-00-00.png`) e metadados técnicos do vídeo, omitindo caminhos absolutos locais do computador.

## 7. Design System e Interface Desktop

- Paleta estritamente neutra: preto, branco e escala de cinza de alto contraste (tema claro e tema escuro), com cor de status discreta apenas para alertas/erros reais.
- Layout inspirado em ferramentas desktop de mídia e desenvolvimento:
  - **Barra Superior (40px)**: Identidade, ações rápidas (Importar vídeo, Gravar tela), alternador rápido de tema/idioma, Configurações e Ajuda.
  - **Menu Lateral (208px, recolhível)**: Vídeos, Extrair frames, Galeria, Contexto para IA, Mosaicos, Exportações.
  - **Área Principal**: Conteúdo produtivo do módulo ativo.
  - **Painel Lateral Direito (Inspector, 288px, recolhível)**: Parâmetros de extração, método, perfil, sensibilidade e ações de processamento.
  - **Barra Inferior (28px)**: Status do motor FFmpeg/FFprobe, progresso, contagem de frames e informações de sessão.

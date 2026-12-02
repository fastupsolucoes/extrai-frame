# Progresso do Desenvolvimento — ExtraiFrame

Última atualização: 2026-12-02

## Estado Atual

- **Etapa atual**: Etapa 1 — Fundação *(Em conclusão: frontend verificado; Rust, Cargo, FFmpeg e FFprobe instalados e crates Tauri 2 baixados; aguardando instalação elevada do Visual Studio 2022 Build Tools para obter `link.exe` e concluir compilação/testes nativos)*
- **Branch**: `main`

## Diagnóstico do Ambiente Local

Atualizado em 2026-12-02 na máquina Windows de desenvolvimento:

| Ferramenta | Status | Observação |
|---|---|---|
| Node.js | Instalado (`v26.13.0`) | Pronto |
| npm | Instalado (`11.20.0`) | Usar `npm.cmd` no PowerShell devido à ExecutionPolicy |
| Git | Instalado (`2.55.0.windows.4`) | Repositório conectado a `fastupsolucoes/extrai-frame` |
| WebView2 Runtime | Instalado (`158.0.4370.45`) | Pronto para Tauri 2 no Windows |
| Rust / Cargo (`rustc`, `cargo`, `rustup`) | **Instalado (`1.100.1`)** | Toolchain `stable-x86_64-pc-windows-msvc` configurada |
| FFmpeg / FFprobe (`Gyan.FFmpeg`) | **Instalado (`9.1`)** | Disponível no PATH do usuário (`ffmpeg.exe`, `ffprobe.exe`) |
| Visual Studio 2022 C++ Build Tools (MSVC) | **Pendente (requer UAC/Admin)** | O terminal do agente roda sem privilégios de Administrador e o Windows bloqueia UAC (`ERROR_NOT_SUPPORTED` / exit `1602`) |

## Concluído e Verificado (Etapa 1)

- Repositório verificado e `LICENSE` MIT preservada na raiz.
- `.gitignore` configurado para mídias locais, segredos, artefatos de build, caches e diretórios temporários.
- Documentação permanente criada e atualizada com requisitos de distribuição standalone NSIS + FFmpeg/FFprobe embutidos + WebView2 (`AGENTS.md`, `docs/*`).
- Frontend verificado: `typecheck` (0 erros), `lint` (0 erros/0 warnings), `vitest` (7/7 testes) e `vite build` (`dist/` gerado).
- Backend Tauri 2 + Rust configurado com:
  - `tauri.conf.json` pronto para instalador Windows **NSIS** (`PortugueseBR` e `English`, `webviewInstallMode`, `resources: ["binaries/*"]`).
  - `engine/ffmpeg.rs` priorizando binários internos do aplicativo sobre o `PATH` (com override opcional manual).
  - `cargo fmt --check` validado (exit 0) e `src-tauri/Cargo.lock` resolvido (412 crates baixados).

## Verificações Executadas

| Verificação | Resultado | Detalhe |
|---|---|---|
| `npm.cmd run typecheck` | Passou | 0 erros (`tsc --noEmit`) |
| `npm.cmd run lint` | Passou | 0 erros, 0 warnings (`eslint .`) |
| `npm.cmd run test` | Passou | 3 arquivos, 7/7 testes passando (Vitest) |
| `npm.cmd run build` | Passou | Bundle de produção Vite gerado em `dist/` |
| `cargo fmt --check` | Passou | Formatação Rust padronizada |
| `cargo check` | **Bloqueado por MSVC** | `error: linker 'link.exe' not found` |
| `cargo test` / `cargo clippy` / `tauri dev` | **Pendente** | Executar imediatamente após instalação do Visual Studio 2022 Build Tools |

## Próximas Atividades (Imediatas)

1. Instalar **Visual Studio 2022 Build Tools** (`Microsoft.VisualStudio.Workload.VCTools`) em PowerShell elevado como Administrador.
2. Executar `cargo test`, `cargo clippy`, `cargo check`, compilar e rodar o aplicativo Tauri 2, testar `check_media_tools` e `probe_video` com vídeo de teste gerado via `ffmpeg`, e validar visualmente tema claro/escuro e troca de idioma.
3. Concluir formalmente a Etapa 1 e iniciar imediatamente a **Etapa 2 — Importação e Reprodução**.

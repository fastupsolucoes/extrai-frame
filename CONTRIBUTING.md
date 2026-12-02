# Como Contribuir com o ExtraiFrame

Obrigado pelo interesse em contribuir com o **ExtraiFrame**! Todas as contribuições que mantenham o projeto gratuito, open-source, 100% local e offline são bem-vindas.

## Princípios Obrigatórios do Projeto

Antes de abrir uma Issue ou Pull Request, verifique se sua proposta respeita os pilares do ExtraiFrame:

1. **Privacidade e Offline-First**: nunca introduza telemetria, analytics, chamadas de rede em tempo de execução, contas/login ou envio de arquivos a servidores externos.
2. **Sem Vazamento de Caminhos**: arquivos exportados (`README.md`, `contexto.md`, `instrucoes.txt`, `manifesto.json`, `PDF`) nunca devem incluir caminhos absolutos do host do usuário.
3. **Execução Segura**: invoque FFmpeg/FFprobe sempre por `Command::new` com argumentos explícitos — **nunca** via shell (`cmd /c`, `sh -c`).
4. **Internacionalização (i18n)**: nenhum texto visível hardcoded em componentes React. Toda string deve existir em `src/i18n/locales/pt-BR/common.json` e `src/i18n/locales/en-US/common.json` com 100% de paridade.
5. **Estética Desktop Profissional**: mantenha o padrão minimalista monocromático (preto, branco e tons de cinza, temas claro e escuro) e alta legibilidade.
6. **Fora de Escopo**: não aceitamos PRs para download/importação de links externos (YouTube, TikTok, etc.) nem integrações diretas com APIs pagas de IA.

## Fluxo de Contribuição

1. Faça um fork do repositório e crie uma branch descritiva a partir da `main`:
   ```bash
   git checkout -b feat/minha-melhoria
   ```
2. Leia `AGENTS.md` e `docs/ARCHITECTURE.md` para entender a separação entre UI (`src/`) e motor nativo (`src-tauri/`).
3. Implemente sua alteração com testes automatizados correspondentes.
4. Execute todas as verificações obrigatórias antes de abrir o PR:
   ```powershell
   npm.cmd run typecheck
   npm.cmd run lint
   npm.cmd run test
   npm.cmd run build
   cargo fmt --manifest-path src-tauri/Cargo.toml --check
   cargo clippy --manifest-path src-tauri/Cargo.toml --all-targets -- -D warnings
   cargo test --manifest-path src-tauri/Cargo.toml
   ```
5. Abra um Pull Request descrevendo claramente o problema resolvido, as decisões tomadas e os testes executados.

## Padrão de Commits

Utilizamos mensagens claras no formato Conventional Commits:
- `feat(escopo): descrição objetiva`
- `fix(escopo): descrição objetiva`
- `docs(escopo): descrição objetiva`
- `refactor(escopo): descrição objetiva`
- `test(escopo): descrição objetiva`

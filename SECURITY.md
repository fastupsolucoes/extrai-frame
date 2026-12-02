# Política de Segurança — ExtraiFrame

## Modelo de Segurança do Projeto

O **ExtraiFrame** foi projetado desde a fundação para máxima privacidade e superfície de ataque mínima:

- **100% local e offline**: nenhum tráfego de rede é iniciado pelo aplicativo em tempo de execução.
- **Execução segura de processos**: `ffmpeg` e `ffprobe` são sempre executados via `std::process::Command::new` com argumentos explícitos (nunca via shell `cmd /c` ou `sh -c`) e com `CREATE_NO_WINDOW` no Windows.
- **Validação no backend Rust**: caminhos, extensões, nomes de arquivos exportados e slugs de pastas são validados contra path traversal (`..`) e nomes reservados do Windows (`CON`, `PRN`, `NUL`, etc.).
- **Permissões mínimas Tauri 2**: `src-tauri/capabilities/default.json` autoriza estritamente `core:default`, `dialog:allow-open` e `dialog:allow-save`. O `assetProtocol` mantém escopo estático vazio (`[]`) e autoriza dinamicamente apenas arquivos validados e o diretório temporário da sessão.
- **Privacidade nos artefatos exportados**: testes automatizados verificam que nenhum caminho absoluto do sistema ou nome de usuário é gravado nos arquivos de contexto (`README.md`, `contexto.md`, `instrucoes.txt`, `manifesto.json`, `PDF`).

## Como Reportar uma Vulnerabilidade

Se você identificar uma falha de segurança (por exemplo, injeção de argumentos, path traversal, vazamento de caminhos do host ou vulnerabilidade em dependência):

1. **Não** abra uma Issue pública expondo o exploit antes da correção.
2. Utilize o recurso **Private Vulnerability Reporting** (Security Advisories) do repositório no GitHub:
   `https://github.com/fastupsolucoes/extrai-frame/security/advisories/new`
3. Inclua:
   - Descrição clara do problema e impacto.
   - Passos mínimos para reprodução.
   - Versão do ExtraiFrame e sistema operacional.
   - Sugestão de correção (opcional).

## Versões Suportadas

| Versão | Suporte de Segurança |
|---|---|
| `0.1.x` | Ativo |

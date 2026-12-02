# Contexto do Projeto — ExtraiFrame

## 1. Visão Geral

**ExtraiFrame** é um aplicativo desktop open-source (licença MIT), gratuito, 100% local e offline, projetado para transformar gravações de vídeo em **contexto visual estruturado para ferramentas de inteligência artificial** (como Antigravity, Codex, Claude, ChatGPT e Gemini).

Diferente de extratores convencionais de frames, o ExtraiFrame foca no fluxo de trabalho de quem precisa explicar uma interface, fluxo de uso, funcionalidade ou bug para uma IA a partir de um vídeo:

1. Importar vídeo local (ou gravar a tela em etapa posterior).
2. Inspecionar metadados técnicos reais via FFprobe.
3. Escolher método e perfil de extração (com destaque para **Extração Inteligente para IA**).
4. Extrair frames de forma assíncrona, removendo redundâncias localmente.
5. Revisar, comparar, filtrar e anotar frames na galeria.
6. Montar um pacote de **Contexto para IA** com objetivo, instruções editáveis, ordem cronológica, timestamps e observações.
7. Exportar de forma independente de plataforma (pasta estruturada, ZIP, Markdown, JSON, PDF, mosaicos/contact sheets ou imagens).

## 2. Identidade

- **Nome**: ExtraiFrame
- **Slogan**: Transforme vídeos em contexto para IA.
- **Plataforma inicial**: Windows (arquitetura preparada para futuro suporte a Linux, macOS e versão web).
- **Distribuição**: GitHub Releases, com instalador único Windows `.exe` (NSIS) contendo atalhos, desinstalador, FFmpeg e FFprobe embutidos e verificação/instalação automática do WebView2 (com avaliação de variante 100% offline), sem exigir nenhuma instalação manual ou configuração de PATH pelo usuário final.
- **Idiomas**: Português brasileiro (`pt-BR`, padrão) e Inglês americano (`en-US`).

## 3. Requisitos Inegociáveis

- **100% Local e Offline**: Zero chamadas externas, zero nuvem, zero telemetria, zero contas/login.
- **Privacidade**: Vídeos e frames nunca saem da máquina do usuário; arquivos exportados não vazam caminhos absolutos nem dados pessoais do host.
- **Preservação do Original**: O arquivo de vídeo importado nunca é modificado.
- **Sem Escopo Fora da Proposta**:
  - Não importar vídeos por URL externa (YouTube, Instagram, TikTok, etc.).
  - Não integrar diretamente com APIs de modelos de IA.
  - Não implementar versão web, anúncios, CLI, MCP server, watcher de pastas, aceleração GPU dedicada, Linux/macOS ou sistema de plugins no MVP (apenas manter a arquitetura limpa para viabilizá-los no futuro).

## 4. Público-Alvo e Casos de Uso

- Desenvolvedores demonstrando bugs de interface ou fluxos de sistema para assistentes de código.
- Designers e PMs documentando experiências de uso e melhorias visuais.
- Criadores de tutoriais e documentação técnica passo a passo.
- QA reportando regressões visuais com sequência cronológica legível.

## 5. Funcionalidades Planejadas

- **Importação**: Seleção local, drag & drop, múltiplos vídeos, MP4/MOV/MKV/AVI/WebM, validação, metadados via FFprobe.
- **Player Integrado**: Reprodução, velocidade, timeline, quadro a quadro, seleção de intervalo (in/out), captura manual, marcadores de frames extraídos, volume, zoom e estratégia de proxy local quando formato não for nativamente suportado pelo WebView.
- **Métodos de Extração**: Completa, Por Intervalo, Por Quantidade, Por Trecho, Manual e **Inteligente para IA** (heurísticas visuais locais voltadas para interfaces e software).
- **Perfis de Extração**: Interfaces e sistemas, Identificação de bugs, Tutoriais, Vídeos gerais, Contexto compacto para IA, Contexto detalhado para IA e Personalizado.
- **Galeria Profissional**: Grade/lista, virtualização, miniaturas, seleção múltipla, descarte não destrutivo e restauração, comparação lado a lado, ampliação, filtros, marcação de importantes, descrições e observações.
- **Contexto para IA (Core)**: Título, objetivo, descrição, instruções (com templates locais editáveis), seleção e ordenação de frames, exportação em pasta estruturada (`README.md`, `contexto.md`, `instrucoes.txt`, `manifesto.json`, `mosaico.jpg`, `frames/`), ZIP, Markdown, JSON, PDF, área de transferência ou direto para pasta de projeto.
- **Mosaicos (Contact Sheets)** e **Exportação Convencional** (JPG, PNG, WebP, ZIP, PDF).
- **Gravação de Tela** (Etapa 8, priorizando Windows).

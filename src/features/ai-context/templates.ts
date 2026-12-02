import type { SupportedLanguage } from "@/i18n";

export type ContextTemplateId =
  | "uiAnalysis"
  | "bugReport"
  | "featureReplication"
  | "designImprovements"
  | "uxAnalysis"
  | "systemDocs"
  | "flowAnalysis"
  | "tutorialCreation"
  | "custom";

export interface ContextTemplateContent {
  objective: string;
  instructions: string;
}

export const CONTEXT_TEMPLATE_IDS: readonly ContextTemplateId[] = [
  "uiAnalysis",
  "bugReport",
  "featureReplication",
  "designImprovements",
  "uxAnalysis",
  "systemDocs",
  "flowAnalysis",
  "tutorialCreation",
  "custom",
];

const TEMPLATES_PT_BR: Record<ContextTemplateId, ContextTemplateContent> = {
  uiAnalysis: {
    objective:
      "Analisar detalhadamente a interface exibida nos frames cronológicos, seus componentes, estados e hierarquia visual.",
    instructions:
      "Observe os frames em ordem cronológica.\n1. Descreva a estrutura de layout, componentes principais e mudanças de estado entre cada tela.\n2. Aponte inconsistências visuais, alinhamentos, contraste ou problemas de legibilidade.\n3. Liste recomendações objetivas e priorizadas de ajuste.",
  },
  bugReport: {
    objective:
      "Identificar o bug demonstrado na sequência de frames, reconstruir os passos de reprodução e propor hipóteses técnicas de correção.",
    instructions:
      "Analise a sequência cronológica de frames dando atenção especial aos frames marcados como [IMPORTANTE] e às observações.\n1. Descreva exatamente o comportamento esperado versus o comportamento observado.\n2. Reconstrua o passo a passo de reprodução usando os timestamps.\n3. Indique as causas técnicas mais prováveis e sugira correções diretas.",
  },
  featureReplication: {
    objective:
      "Compreender e reproduzir a funcionalidade demonstrada nos frames com fidelidade de comportamento, estados e interações.",
    instructions:
      "Use os frames cronológicos como especificação visual.\n1. Mapeie todas as telas, controles, entradas de dados e transições de estado.\n2. Liste os requisitos funcionais e estados de borda (carregamento, vazio, erro, confirmação).\n3. Proponha a estrutura de componentes e a implementação necessária para reproduzir este fluxo.",
  },
  designImprovements: {
    objective:
      "Avaliar o design visual da interface apresentada e propor melhorias concretas de estética, clareza e hierarquia.",
    instructions:
      "Revise os frames anexados avaliando tipografia, espaçamento, contraste, densidade de informação e consistência visual.\n1. Destaque o que funciona bem e deve ser mantido.\n2. Identifique ruídos visuais, excessos ou elementos sem hierarquia clara.\n3. Sugira melhorias práticas e aplicáveis sem aumentar complexidade desnecessária.",
  },
  uxAnalysis: {
    objective:
      "Analisar a experiência do usuário (UX) ao longo do fluxo gravado, identificando pontos de fricção e oportunidades de simplificação.",
    instructions:
      "Acompanhe a jornada do usuário frame a frame.\n1. Identifique etapas redundantes, cliques excessivos, falta de feedback ou ambiguidades.\n2. Avalie a clareza de rótulos, mensagens e estados de transição.\n3. Proponha um fluxo otimizado priorizando produtividade e clareza.",
  },
  systemDocs: {
    objective:
      "Gerar documentação técnica e funcional clara sobre o sistema e os fluxos demonstrados nos frames.",
    instructions:
      "Com base nos frames cronológicos e nas anotações:\n1. Redija uma visão geral do módulo e seu propósito.\n2. Documente cada tela, campo, ação e resultado esperado referenciando os frames.\n3. Organize o resultado em Markdown limpo pronto para documentação interna ou pública.",
  },
  flowAnalysis: {
    objective:
      "Mapear o fluxo completo de navegação, decisões e transições entre telas exibido na gravação.",
    instructions:
      "Examine a sequência de telas e descreva o fluxo ponta a ponta.\n1. Liste cada etapa em ordem cronológica com gatilho (ação do usuário) e resultado (mudança na interface).\n2. Identifique desvios, loops, confirmações ou pontos de bloqueio.\n3. Se útil, resuma o fluxo em formato estruturado ou diagrama Mermaid.",
  },
  tutorialCreation: {
    objective:
      "Transformar a sequência de frames em um tutorial passo a passo didático e fácil de acompanhar.",
    instructions:
      "Crie um guia passo a passo usando os frames cronológicos como ilustrações.\n1. Divida o procedimento em passos numerados curtos e claros.\n2. Referencie o frame correspondente em cada etapa (usando os caminhos relativos em frames/).\n3. Inclua dicas rápidas e pré-requisitos quando aplicável.",
  },
  custom: {
    objective: "",
    instructions: "",
  },
};

const TEMPLATES_EN_US: Record<ContextTemplateId, ContextTemplateContent> = {
  uiAnalysis: {
    objective:
      "Analyze the user interface shown across the chronological frames, including layout structure, components, and state transitions.",
    instructions:
      "Inspect the frames in chronological order.\n1. Describe the layout structure, key UI components, and visual state transitions.\n2. Identify visual inconsistencies, alignment issues, contrast gaps, or readability problems.\n3. Provide concrete, prioritized recommendations.",
  },
  bugReport: {
    objective:
      "Identify the bug demonstrated across the chronological frames, reconstruct reproduction steps, and propose likely technical fixes.",
    instructions:
      "Review the frames chronologically, paying close attention to frames marked [IMPORTANT] and attached notes.\n1. Contrast expected vs. observed behavior.\n2. Reconstruct exact reproduction steps referencing timestamps.\n3. Identify probable root causes and suggest actionable fixes.",
  },
  featureReplication: {
    objective:
      "Understand and replicate the demonstrated feature accurately across all UI states and interactions.",
    instructions:
      "Treat the chronological frames as a visual specification.\n1. Map all screens, controls, inputs, and state transitions.\n2. Enumerate functional requirements and edge states (loading, empty, error, confirmation).\n3. Propose the component architecture and implementation steps to replicate this feature.",
  },
  designImprovements: {
    objective:
      "Evaluate the visual design shown in the frames and suggest practical improvements to clarity, spacing, and visual hierarchy.",
    instructions:
      "Review typography, spacing, contrast, information density, and visual consistency across the frames.\n1. Highlight strengths worth keeping.\n2. Point out clutter, weak hierarchy, or inconsistent styling.\n3. Suggest pragmatic, actionable refinements.",
  },
  uxAnalysis: {
    objective:
      "Evaluate the user experience (UX) across the recorded workflow, spotting friction points and opportunities to simplify.",
    instructions:
      "Follow the user journey frame by frame.\n1. Spot redundant steps, excessive clicks, missing feedback, or unclear affordances.\n2. Evaluate labels, microcopy, and transition clarity.\n3. Recommend a streamlined flow focused on user productivity.",
  },
  systemDocs: {
    objective:
      "Produce clear functional and technical documentation for the system and workflows shown in the frames.",
    instructions:
      "Using the chronological frames and annotations:\n1. Summarize the module and its purpose.\n2. Document each screen, input, action, and outcome referencing the frames.\n3. Output clean Markdown ready for repository or team documentation.",
  },
  flowAnalysis: {
    objective:
      "Map the end-to-end navigation flow, user triggers, decisions, and state transitions captured in the recording.",
    instructions:
      "Trace the sequence chronologically from start to finish.\n1. List each step with user trigger and resulting UI change.\n2. Highlight branches, confirmations, errors, or bottlenecks.\n3. Summarize the flow cleanly (optionally with a Mermaid diagram).",
  },
  tutorialCreation: {
    objective:
      "Turn the chronological frame sequence into a clear, step-by-step tutorial.",
    instructions:
      "Write a concise, easy-to-follow guide using the frames as visual references.\n1. Break the process into numbered, actionable steps.\n2. Reference the corresponding relative frame path (`frames/...`) at each step.\n3. Add short tips or prerequisites where helpful.",
  },
  custom: {
    objective: "",
    instructions: "",
  },
};

export function getContextTemplate(
  id: ContextTemplateId,
  language: SupportedLanguage
): ContextTemplateContent {
  return language === "en-US" ? TEMPLATES_EN_US[id] : TEMPLATES_PT_BR[id];
}
